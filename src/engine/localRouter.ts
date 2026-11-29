import type {
  BranchSimulationOutput,
  ExecutionMode,
  LocalNanoStatus,
  PiiRedactionEntry,
  RoutingPreference,
  SimulationRequestPayload,
} from "../types/decision.ts";
import {
  buildDeterministicBaseline,
  CloudSimulatorError,
  runCloudSimulation,
} from "./cloudSimulator.ts";
import { sanitizeDecisionInputs } from "./piiSanitizer.ts";

/**
 * Runtime type declarations for Chrome's Built-in AI Prompt API (Gemini Nano).
 * Supports both the modern global `window.LanguageModel` spec and legacy `window.ai.languageModel`.
 */
interface ChromeLanguageModelSession {
  prompt(input: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelStatic {
  availability?: () => Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  capabilities?: () => Promise<{ available: "readily" | "after-download" | "no" }>;
  create(options?: {
    systemPrompt?: string;
    signal?: AbortSignal;
  }): Promise<ChromeLanguageModelSession>;
}

interface WindowWithPromptApi extends Window {
  LanguageModel?: ChromeLanguageModelStatic;
  ai?: {
    languageModel?: ChromeLanguageModelStatic;
  };
}

export async function detectLocalNanoAvailability(): Promise<LocalNanoStatus> {
  if (typeof window === "undefined") {
    return {
      supported: false,
      availability: "unsupported",
      apiSurface: "none",
      reason: "Non-browser execution environment.",
    };
  }

  const win = window as WindowWithPromptApi;
  const surface = win.LanguageModel
    ? ("LanguageModel" as const)
    : win.ai?.languageModel
      ? ("ai.languageModel" as const)
      : ("none" as const);

  const api = win.LanguageModel ?? win.ai?.languageModel;
  if (!api) {
    return {
      supported: false,
      availability: "unsupported",
      apiSurface: "none",
      reason:
        "Browser Prompt API (window.LanguageModel) not detected. Expected in sandboxed/non-Nano browsers; routing falls back to Cloud Gemini.",
    };
  }

  try {
    if (typeof api.availability === "function") {
      const status = await api.availability();
      return {
        supported: status === "available",
        availability: status,
        apiSurface: surface,
        reason:
          status === "available"
            ? "On-device Gemini Nano model is ready for local inference."
            : `Chrome Prompt API reported availability="${status}". Routing falls back to Cloud Gemini.`,
      };
    }

    if (typeof api.capabilities === "function") {
      const caps = await api.capabilities();
      const mapped =
        caps.available === "readily"
          ? "available"
          : caps.available === "after-download"
            ? "downloadable"
            : "unavailable";
      return {
        supported: mapped === "available",
        availability: mapped,
        apiSurface: surface,
        reason:
          mapped === "available"
            ? "Legacy window.ai.languageModel ready for local inference."
            : `Legacy Prompt API reported available="${caps.available}".`,
      };
    }
  } catch (err) {
    return {
      supported: false,
      availability: "unavailable",
      apiSurface: surface,
      reason:
        err instanceof Error
          ? `Prompt API probe failed: ${err.message}`
          : "Prompt API probe failed.",
    };
  }

  return {
    supported: false,
    availability: "unavailable",
    apiSurface: surface,
    reason: "Prompt API surface found without availability/capabilities check.",
  };
}

function extractJsonBlock(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function tryLocalNanoInference(
  payload: SimulationRequestPayload,
  signal?: AbortSignal
): Promise<{ output: BranchSimulationOutput; latencyMs: number; modelNote: string }> {
  const win = window as WindowWithPromptApi;
  const api = win.LanguageModel ?? win.ai?.languageModel;
  if (!api) {
    throw new Error("Local Prompt API unavailable");
  }

  const startedAt = performance.now();
  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 12000);
  const onAbort = () => timeoutController.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  let session: ChromeLanguageModelSession | null = null;
  try {
    session = await api.create({
      systemPrompt:
        "You are MoreRoad's on-device decision simulator. Respond ONLY with valid JSON containing keys: summary (string), estimatedCostUsd (number), estimatedDays (integer), confidenceScore (0-100), reversibilityScore (0-100), riskLevel (low|moderate|high|critical), rollbackCostNote (string), tradeOffs (array of {dimension, upside, downside, weight}), checkpoints (array of {phase, dayOffset, milestone, successSignal, failureTrigger}).",
      signal: timeoutController.signal,
    });

    const prompt = [
      `Decision: ${payload.rootTitle}`,
      `Context: ${payload.sanitizedScenario}`,
      `Parent: ${payload.sanitizedParentSummary}`,
      `Branch "${payload.branchName}" Hypothesis: ${payload.sanitizedHypothesis}`,
      `Constraints: ${payload.constraints.timeHorizonDays}d max, $${payload.constraints.budgetCapUsd} cap, risk=${payload.constraints.riskTolerance}.`,
      `Return pure JSON only.`,
    ].join("\n");

    const raw = await session.prompt(prompt, { signal: timeoutController.signal });
    const parsed = extractJsonBlock(raw) as Partial<BranchSimulationOutput>;

    if (
      !parsed ||
      typeof parsed.summary !== "string" ||
      typeof parsed.estimatedCostUsd !== "number" ||
      typeof parsed.estimatedDays !== "number" ||
      !Array.isArray(parsed.tradeOffs) ||
      !Array.isArray(parsed.checkpoints)
    ) {
      throw new Error("Local Gemini Nano returned incomplete JSON structure.");
    }

    const output: BranchSimulationOutput = {
      summary: parsed.summary,
      estimatedCostUsd: Math.max(0, Math.round(parsed.estimatedCostUsd)),
      estimatedDays: Math.max(1, Math.round(parsed.estimatedDays)),
      confidenceScore: Math.min(99, Math.max(5, Math.round(parsed.confidenceScore ?? 65))),
      reversibilityScore: Math.min(
        100,
        Math.max(0, Math.round(parsed.reversibilityScore ?? 55))
      ),
      riskLevel:
        parsed.riskLevel === "low" ||
        parsed.riskLevel === "moderate" ||
        parsed.riskLevel === "high" ||
        parsed.riskLevel === "critical"
          ? parsed.riskLevel
          : "moderate",
      rollbackCostNote:
        typeof parsed.rollbackCostNote === "string"
          ? parsed.rollbackCostNote
          : "Rollback requires reverting branch-level changes.",
      tradeOffs: parsed.tradeOffs,
      checkpoints: parsed.checkpoints,
    };

    return {
      output,
      latencyMs: Math.round(performance.now() - startedAt),
      modelNote: "On-Device Gemini Nano (Chrome Prompt API)",
    };
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onAbort);
    session?.destroy?.();
  }
}

export interface HybridRouteInput {
  rootTitle: string;
  rawScenario: string;
  rawParentSummary: string;
  branchName: string;
  rawHypothesis: string;
  constraints: SimulationRequestPayload["constraints"];
  routingPreference: RoutingPreference;
  signal?: AbortSignal;
}

export interface HybridRouteResult {
  output: BranchSimulationOutput;
  executionMode: ExecutionMode;
  latencyMs: number;
  modelNote: string;
  redactions: PiiRedactionEntry[];
  totalRedacted: number;
  sanitizedScenario: string;
  sanitizedHypothesis: string;
  nanoStatus: LocalNanoStatus;
  fallbackReason?: string;
}

/**
 * Hybrid Execution Router:
 * 1. Runs local PII/secret sanitization before any inference payload is built.
 * 2. Probes Chrome's on-device LanguageModel (Gemini Nano) when routingPreference === "auto-hybrid".
 * 3. Deterministically falls back to Cloud Gemini (/api/simulate) if Nano is unavailable,
 *    unsupported (e.g. AI Studio sandbox), or times out.
 * 4. Supports explicit Deterministic Offline baseline mode ("deterministic-fallback").
 */
export async function routeDecisionSimulation(
  input: HybridRouteInput
): Promise<HybridRouteResult> {
  const sanitized = sanitizeDecisionInputs(
    {
      scenario: input.rawScenario,
      hypothesis: input.rawHypothesis,
      parentSummary: input.rawParentSummary,
      nonNegotiables: input.constraints.nonNegotiables,
    },
    { redactFinancialFigures: input.constraints.redactFinancialFigures }
  );

  const payload: SimulationRequestPayload = {
    rootTitle: input.rootTitle,
    sanitizedScenario: sanitized.sanitizedScenario,
    sanitizedParentSummary: sanitized.sanitizedParentSummary,
    branchName: input.branchName,
    sanitizedHypothesis: sanitized.sanitizedHypothesis,
    constraints: {
      ...input.constraints,
      nonNegotiables: sanitized.sanitizedNonNegotiables,
    },
  };

  const nanoStatus = await detectLocalNanoAvailability();

  if (input.routingPreference === "deterministic-only") {
    const baseline = buildDeterministicBaseline(payload);
    return {
      output: baseline.output,
      executionMode: baseline.executionMode,
      latencyMs: baseline.latencyMs,
      modelNote: baseline.modelNote,
      redactions: sanitized.redactions,
      totalRedacted: sanitized.totalRedacted,
      sanitizedScenario: sanitized.sanitizedScenario,
      sanitizedHypothesis: sanitized.sanitizedHypothesis,
      nanoStatus,
    };
  }

  let fallbackReason: string | undefined;

  if (input.routingPreference === "auto-hybrid" && nanoStatus.supported) {
    try {
      const localRes = await tryLocalNanoInference(payload, input.signal);
      return {
        output: localRes.output,
        executionMode: "local-nano",
        latencyMs: localRes.latencyMs,
        modelNote: localRes.modelNote,
        redactions: sanitized.redactions,
        totalRedacted: sanitized.totalRedacted,
        sanitizedScenario: sanitized.sanitizedScenario,
        sanitizedHypothesis: sanitized.sanitizedHypothesis,
        nanoStatus,
      };
    } catch (err) {
      if (input.signal?.aborted) {
        throw err;
      }
      fallbackReason =
        err instanceof Error
          ? `Local Nano fallback (${err.message})`
          : "Local Nano inference timed out or failed";
    }
  } else if (input.routingPreference === "auto-hybrid") {
    fallbackReason = nanoStatus.reason;
  }

  // Deterministic fallback to Cloud Gemini tier
  try {
    const cloudRes = await runCloudSimulation(payload, input.signal);
    return {
      output: cloudRes.output,
      executionMode: cloudRes.executionMode,
      latencyMs: cloudRes.latencyMs,
      modelNote: fallbackReason
        ? `${cloudRes.modelNote} — Fallback from Nano`
        : cloudRes.modelNote,
      redactions: sanitized.redactions,
      totalRedacted: sanitized.totalRedacted,
      sanitizedScenario: sanitized.sanitizedScenario,
      sanitizedHypothesis: sanitized.sanitizedHypothesis,
      nanoStatus,
      fallbackReason,
    };
  } catch (err) {
    if (
      input.routingPreference === "auto-hybrid" &&
      !input.signal?.aborted &&
      !(err instanceof CloudSimulatorError && err.code === "USER_ABORTED")
    ) {
      const baseline = buildDeterministicBaseline(payload);
      const errMessage =
        err instanceof Error ? err.message : "Cloud simulation unavailable";
      return {
        output: baseline.output,
        executionMode: baseline.executionMode,
        latencyMs: baseline.latencyMs,
        modelNote: `${baseline.modelNote} (Local Fallback)`,
        redactions: sanitized.redactions,
        totalRedacted: sanitized.totalRedacted,
        sanitizedScenario: sanitized.sanitizedScenario,
        sanitizedHypothesis: sanitized.sanitizedHypothesis,
        nanoStatus,
        fallbackReason: errMessage,
      };
    }
    throw err;
  }
}

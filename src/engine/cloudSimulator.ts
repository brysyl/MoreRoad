import {
  DEFAULT_CLOUD_GEMINI_MODEL,
  getCloudGeminiModelDisplayName,
  getInitialClientCloudStatus,
  resolveClientApiBaseUrl,
  resolveClientCloudModel,
  resolveClientGeminiApiKey,
  type SupportedCloudGeminiModel,
} from "../config/cloudModels.ts";
import type {
  BranchComparisonSynthesis,
  BranchSimulationOutput,
  CloudGeminiStatus,
  DecisionBranch,
  ExecutionMode,
  RiskLevel,
  SimulationRequestPayload,
} from "../types/decision.ts";

export interface CloudSimulationResult {
  output: BranchSimulationOutput;
  executionMode: ExecutionMode;
  latencyMs: number;
  modelNote: string;
}

export class CloudSimulatorError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = "CLOUD_SIM_ERROR", statusCode = 500) {
    super(message);
    this.name = "CloudSimulatorError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

let preferDirectClientOverApi = false;

function isValidOutputShape(data: unknown): data is BranchSimulationOutput {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.summary === "string" &&
    typeof obj.estimatedCostUsd === "number" &&
    typeof obj.estimatedDays === "number" &&
    typeof obj.confidenceScore === "number" &&
    typeof obj.reversibilityScore === "number" &&
    typeof obj.riskLevel === "string" &&
    Array.isArray(obj.tradeOffs) &&
    Array.isArray(obj.checkpoints)
  );
}

function normalizeRiskLevel(value: unknown): RiskLevel {
  if (
    value === "low" ||
    value === "moderate" ||
    value === "high" ||
    value === "critical"
  ) {
    return value;
  }
  return "moderate";
}

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num =
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function validateAndNormalizeSimulation(raw: unknown): BranchSimulationOutput {
  if (!raw || typeof raw !== "object") {
    throw new CloudSimulatorError(
      "Model returned non-object simulation JSON.",
      "MALFORMED_RESPONSE",
      502
    );
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.summary !== "string" || obj.summary.trim().length < 5) {
    throw new CloudSimulatorError(
      "Model output missing valid branch summary.",
      "MALFORMED_RESPONSE",
      502
    );
  }

  const rawTradeOffs = Array.isArray(obj.tradeOffs) ? obj.tradeOffs : [];
  const tradeOffs = rawTradeOffs
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .slice(0, 6)
    .map((item) => ({
      dimension:
        typeof item.dimension === "string" && item.dimension.trim()
          ? item.dimension.trim()
          : "Execution",
      upside:
        typeof item.upside === "string" && item.upside.trim()
          ? item.upside.trim()
          : "Advances primary objective",
      downside:
        typeof item.downside === "string" && item.downside.trim()
          ? item.downside.trim()
          : "Requires coordination overhead",
      weight: clampInt(item.weight, 1, 10, 5),
    }));

  const rawCheckpoints = Array.isArray(obj.checkpoints) ? obj.checkpoints : [];
  const checkpoints = rawCheckpoints
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .slice(0, 6)
    .map((item, index) => ({
      phase:
        typeof item.phase === "string" && item.phase.trim()
          ? item.phase.trim()
          : `Phase ${index + 1}`,
      dayOffset: clampInt(item.dayOffset, 1, 3650, (index + 1) * 14),
      milestone:
        typeof item.milestone === "string" && item.milestone.trim()
          ? item.milestone.trim()
          : "Verification gate",
      successSignal:
        typeof item.successSignal === "string" && item.successSignal.trim()
          ? item.successSignal.trim()
          : "Metrics meet target baseline",
      failureTrigger:
        typeof item.failureTrigger === "string" && item.failureTrigger.trim()
          ? item.failureTrigger.trim()
          : "Budget or latency exceeds threshold",
    }))
    .sort((a, b) => a.dayOffset - b.dayOffset);

  return {
    summary: obj.summary.trim(),
    estimatedCostUsd: Math.max(
      0,
      typeof obj.estimatedCostUsd === "number" &&
        Number.isFinite(obj.estimatedCostUsd)
        ? Math.round(obj.estimatedCostUsd)
        : 0
    ),
    estimatedDays: clampInt(obj.estimatedDays, 1, 3650, 30),
    confidenceScore: clampInt(obj.confidenceScore, 5, 99, 68),
    reversibilityScore: clampInt(obj.reversibilityScore, 0, 100, 55),
    riskLevel: normalizeRiskLevel(obj.riskLevel),
    rollbackCostNote:
      typeof obj.rollbackCostNote === "string" && obj.rollbackCostNote.trim()
        ? obj.rollbackCostNote.trim()
        : "Revert requires draining staged resources and restoring prior configuration.",
    tradeOffs:
      tradeOffs.length > 0
        ? tradeOffs
        : [
            {
              dimension: "Delivery Speed",
              upside: "Structured staged rollout",
              downside: "Parallel verification overhead",
              weight: 7,
            },
          ],
    checkpoints,
  };
}

function resolveApiEndpoint(
  path: "/api/health" | "/api/simulate" | "/api/compare"
): string {
  const apiConfig = resolveClientApiBaseUrl();
  if (apiConfig.error) {
    throw new CloudSimulatorError(apiConfig.error, "INVALID_API_URL", 400);
  }
  return apiConfig.baseUrl ? `${apiConfig.baseUrl}${path}` : path;
}

function isJsonContentType(response: Response): boolean {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  return contentType.includes("application/json");
}

function mapDirectClientError(err: unknown): CloudSimulatorError {
  if (err instanceof CloudSimulatorError) {
    return err;
  }
  if (err instanceof DOMException && err.name === "AbortError") {
    return new CloudSimulatorError(
      "Direct Cloud Gemini simulation was aborted or timed out.",
      "TIMEOUT",
      408
    );
  }
  const message =
    err instanceof Error ? err.message : "Unknown direct Gemini API failure.";
  if (message.includes("API_KEY_INVALID") || message.includes("400")) {
    return new CloudSimulatorError(
      "VITE_GEMINI_API_KEY appears invalid. Verify your browser API key configuration.",
      "API_KEY_INVALID",
      400
    );
  }
  if (message.includes("PERMISSION_DENIED") || message.includes("403")) {
    return new CloudSimulatorError(
      "Gemini API permission denied for VITE_GEMINI_API_KEY (check HTTP referrer restrictions).",
      "PERMISSION_DENIED",
      403
    );
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return new CloudSimulatorError(
      "Gemini API rate or quota limit reached. Falling back to deterministic local engine.",
      "RESOURCE_EXHAUSTED",
      429
    );
  }
  if (message.includes("NOT_FOUND") || message.includes("404")) {
    return new CloudSimulatorError(
      `Configured VITE_GEMINI_CLOUD_MODEL returned 404 NOT_FOUND: ${message}`,
      "UNSUPPORTED_MODEL",
      404
    );
  }
  return new CloudSimulatorError(message, "UPSTREAM_GEMINI_ERROR", 502);
}

function resolveDirectModelOrThrow(): SupportedCloudGeminiModel {
  const validation = resolveClientCloudModel();
  if (!validation.valid) {
    throw new CloudSimulatorError(validation.error, "UNSUPPORTED_MODEL", 400);
  }
  return validation.model;
}

async function runDirectBrowserSimulation(
  payload: SimulationRequestPayload,
  apiKey: string,
  signal?: AbortSignal
): Promise<CloudSimulationResult> {
  const startedAt = performance.now();
  const model = resolveDirectModelOrThrow();

  try {
    const { GoogleGenAI, Type } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });

    const simulationSchema = {
      type: Type.OBJECT,
      properties: {
        summary: {
          type: Type.STRING,
          description:
            "Concise executive engineering assessment of this decision branch trajectory (2-3 sentences).",
        },
        estimatedCostUsd: {
          type: Type.NUMBER,
          description:
            "Realistic estimated implementation and transition cost in USD.",
        },
        estimatedDays: {
          type: Type.INTEGER,
          description:
            "Realistic calendar days required to reach operational commitment.",
        },
        confidenceScore: {
          type: Type.INTEGER,
          description: "Calibrated confidence score from 0 to 100.",
        },
        reversibilityScore: {
          type: Type.INTEGER,
          description:
            "How easily this path can be rolled back after execution begins (0 = irreversible, 100 = instant rollback).",
        },
        riskLevel: {
          type: Type.STRING,
          description: 'Exactly one of: "low", "moderate", "high", "critical".',
        },
        rollbackCostNote: {
          type: Type.STRING,
          description:
            "Specific blast radius and cost to revert if checkpoints fail.",
        },
        tradeOffs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dimension: { type: Type.STRING },
              upside: { type: Type.STRING },
              downside: { type: Type.STRING },
              weight: { type: Type.INTEGER },
            },
            required: ["dimension", "upside", "downside", "weight"],
          },
        },
        checkpoints: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              phase: { type: Type.STRING },
              dayOffset: { type: Type.INTEGER },
              milestone: { type: Type.STRING },
              successSignal: { type: Type.STRING },
              failureTrigger: { type: Type.STRING },
            },
            required: [
              "phase",
              "dayOffset",
              "milestone",
              "successSignal",
              "failureTrigger",
            ],
          },
        },
      },
      required: [
        "summary",
        "estimatedCostUsd",
        "estimatedDays",
        "confidenceScore",
        "reversibilityScore",
        "riskLevel",
        "rollbackCostNote",
        "tradeOffs",
        "checkpoints",
      ],
    };

    const prompt = [
      `Decision Title: ${payload.rootTitle}`,
      `Sanitized Scenario Context:\n${payload.sanitizedScenario}`,
      `Parent Branch Baseline:\n${payload.sanitizedParentSummary}`,
      `Proposed Branch Name: ${payload.branchName}`,
      `Branch Hypothesis to Simulate:\n${payload.sanitizedHypothesis}`,
      `Constraints:`,
      `- Time Horizon Cap: ${payload.constraints.timeHorizonDays} days`,
      `- Budget Cap: $${payload.constraints.budgetCapUsd}`,
      `- Risk Tolerance: ${payload.constraints.riskTolerance}`,
      `- Non-Negotiables: ${payload.constraints.nonNegotiables.join("; ") || "None specified"}`,
      `Simulate this branch pre-commitment. Be candid about realistic cost, days, reversibility, 3-4 trade-offs, and 3-4 concrete checkpoints with explicit failure triggers. Preserve any [REDACTED_*] tokens verbatim if referenced.`,
    ].join("\n\n");

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          "You are MoreRoad's Pre-Commitment Reality Router. Output rigorous, realistic systems-architecture and strategic decision simulations in strict JSON. Never invent fake precision; calibrate cost, days, and reversibility realistically against the scenario.",
        responseMimeType: "application/json",
        responseSchema: simulationSchema,
        abortSignal: signal,
      },
    });

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      throw new CloudSimulatorError(
        "Direct Gemini returned an empty simulation payload.",
        "EMPTY_MODEL_OUTPUT",
        502
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new CloudSimulatorError(
        "Failed to parse structured JSON from direct Gemini simulation response.",
        "MALFORMED_RESPONSE",
        502
      );
    }

    const output = validateAndNormalizeSimulation(parsed);
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      output,
      executionMode: "cloud-gemini",
      latencyMs,
      modelNote: `Cloud Gemini (${model} · Direct Client)`,
    };
  } catch (err) {
    throw mapDirectClientError(err);
  }
}

async function runDirectBrowserComparison(
  params: {
    rootTitle: string;
    sanitizedScenario: string;
    branchA: DecisionBranch;
    branchB: DecisionBranch;
  },
  apiKey: string,
  signal?: AbortSignal
): Promise<BranchComparisonSynthesis> {
  const startedAt = performance.now();
  const model = resolveDirectModelOrThrow();

  const summarize = (b: DecisionBranch) =>
    [
      `Branch ID: ${b.id} (${b.name})`,
      `Hypothesis: ${b.hypothesis}`,
      `Cost: $${b.estimatedCostUsd}, Days: ${b.estimatedDays}d, Confidence: ${b.confidenceScore}%, Reversibility: ${b.reversibilityScore}/100, Risk: ${b.riskLevel}`,
      `Hard Violations: ${b.violations.filter((v) => v.severity === "hard").length}`,
      `Summary: ${b.summary}`,
    ].join("\n");

  try {
    const { GoogleGenAI, Type } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });

    const compareSchema = {
      type: Type.OBJECT,
      properties: {
        winnerBranchId: { type: Type.STRING },
        verdictSummary: { type: Type.STRING },
        keyDifferentiators: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        recommendedNextAction: { type: Type.STRING },
      },
      required: [
        "winnerBranchId",
        "verdictSummary",
        "keyDifferentiators",
        "recommendedNextAction",
      ],
    };

    const prompt = [
      `Decision Title: ${params.rootTitle}`,
      `Scenario: ${params.sanitizedScenario}`,
      `--- BRANCH A ---\n${summarize(params.branchA)}`,
      `--- BRANCH B ---\n${summarize(params.branchB)}`,
      `Compare Branch A vs Branch B strictly on trade-offs, reversibility, constraint compliance, and execution risk. Choose the stronger branchId ("${params.branchA.id}" or "${params.branchB.id}").`,
    ].join("\n\n");

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          "You are a Principal Systems Architect comparing two pre-commitment decision branches. Output strict JSON matching the schema.",
        responseMimeType: "application/json",
        responseSchema: compareSchema,
        abortSignal: signal,
      },
    });

    const rawText = (response.text ?? "").trim();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const latencyMs = Math.round(performance.now() - startedAt);

    const winnerBranchId =
      parsed.winnerBranchId === params.branchA.id ||
      parsed.winnerBranchId === params.branchB.id
        ? parsed.winnerBranchId
        : params.branchA.id;

    return {
      winnerBranchId,
      verdictSummary:
        typeof parsed.verdictSummary === "string"
          ? parsed.verdictSummary
          : "Comparison synthesis completed.",
      keyDifferentiators: Array.isArray(parsed.keyDifferentiators)
        ? parsed.keyDifferentiators.filter(
            (x): x is string => typeof x === "string"
          )
        : [],
      recommendedNextAction:
        typeof parsed.recommendedNextAction === "string"
          ? parsed.recommendedNextAction
          : "Validate primary checkpoint before merging.",
      executionMode: "cloud-gemini",
      latencyMs,
      modelName: model,
    };
  } catch (err) {
    throw mapDirectClientError(err);
  }
}

function buildDirectClientActiveStatus(checkedAt: string): CloudGeminiStatus {
  const modelValidation = resolveClientCloudModel();
  if (!modelValidation.valid) {
    return {
      supported: false,
      status: "error",
      model: modelValidation.rawModel,
      configuredVia: "VITE_GEMINI_CLOUD_MODEL",
      endpointMode: "direct-client",
      errorCode: "INVALID_MODEL",
      sdkReady: false,
      reason: modelValidation.error,
      checkedAt,
    };
  }

  return {
    supported: true,
    status: "active",
    model: modelValidation.model,
    modelDisplayName: modelValidation.displayName,
    configuredVia:
      modelValidation.source === "env" ? "VITE_GEMINI_CLOUD_MODEL" : "default",
    endpointMode: "direct-client",
    sdkReady: true,
    reason: `Cloud Gemini active directly via browser SDK using ${modelValidation.displayName} (${modelValidation.model}).`,
    checkedAt,
  };
}

export async function detectCloudGeminiReadiness(
  signal?: AbortSignal
): Promise<CloudGeminiStatus> {
  const checkedAt = new Date().toISOString();
  const initialClientStatus = getInitialClientCloudStatus();
  const apiConfig = resolveClientApiBaseUrl();
  const directApiKey = resolveClientGeminiApiKey();

  if (initialClientStatus.status === "error") {
    return {
      ...initialClientStatus,
      checkedAt,
    };
  }

  if (apiConfig.error) {
    if (directApiKey) {
      preferDirectClientOverApi = true;
      return buildDirectClientActiveStatus(checkedAt);
    }
    return {
      supported: false,
      status: "error",
      model: initialClientStatus.model,
      modelDisplayName: initialClientStatus.modelDisplayName,
      configuredVia: initialClientStatus.configuredVia,
      endpointMode: "remote-api",
      errorCode: "API_UNREACHABLE",
      sdkReady: false,
      reason: apiConfig.error,
      checkedAt,
    };
  }

  try {
    const response = await fetch(resolveApiEndpoint("/api/health"), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });

    const data = isJsonContentType(response)
      ? ((await response.json().catch(() => null)) as {
          ok?: boolean;
          cloudGeminiConfigured?: boolean;
          cloudGemini?: Partial<CloudGeminiStatus>;
        } | null)
      : null;

    // Static hosting (e.g. Firebase Hosting moreroad.web.app) without a running Express
    // backend rewrites /api/* to index.html (200 text/html) or returns 404.
    // When VITE_GEMINI_API_KEY is available, activate direct browser Gemini calls.
    if (!response.ok || !data || data.ok !== true) {
      if (directApiKey) {
        preferDirectClientOverApi = true;
        return buildDirectClientActiveStatus(checkedAt);
      }

      preferDirectClientOverApi = false;
      const hasRemote = apiConfig.endpointMode === "remote-api";
      return {
        supported: false,
        status: "offline",
        model: initialClientStatus.model,
        modelDisplayName: initialClientStatus.modelDisplayName,
        configuredVia: initialClientStatus.configuredVia,
        endpointMode: hasRemote ? "remote-api" : "static-local",
        endpointOrigin: apiConfig.endpointOrigin,
        errorCode: "API_UNREACHABLE",
        sdkReady: false,
        reason: hasRemote
          ? `Remote Cloud API (${apiConfig.endpointOrigin}) returned HTTP ${response.status} or non-JSON response and no VITE_GEMINI_API_KEY is configured. Deterministic local guardrails remain active.`
          : "Static host detected without /api server or VITE_GEMINI_API_KEY. Set VITE_GEMINI_API_KEY (or VITE_API_BASE_URL) for Cloud Gemini, or continue with Deterministic Local Engine.",
        checkedAt,
      };
    }

    const cg = data.cloudGemini;
    if (cg && typeof cg.status === "string" && typeof cg.model === "string") {
      const normalizedStatus =
        cg.status === "active" ||
        cg.status === "unconfigured" ||
        cg.status === "offline" ||
        cg.status === "error" ||
        cg.status === "checking"
          ? cg.status
          : "error";

      if (normalizedStatus === "unconfigured" && directApiKey) {
        preferDirectClientOverApi = true;
        return buildDirectClientActiveStatus(checkedAt);
      }

      preferDirectClientOverApi = false;
      return {
        supported: Boolean(cg.supported && cg.sdkReady),
        status: normalizedStatus,
        model: cg.model,
        modelDisplayName:
          typeof cg.modelDisplayName === "string"
            ? cg.modelDisplayName
            : getCloudGeminiModelDisplayName(cg.model),
        configuredVia: cg.configuredVia,
        endpointMode: apiConfig.endpointMode,
        endpointOrigin: apiConfig.endpointOrigin,
        errorCode: cg.errorCode,
        sdkReady: Boolean(cg.sdkReady),
        reason:
          typeof cg.reason === "string"
            ? apiConfig.endpointOrigin
              ? `${cg.reason} Connected via ${apiConfig.endpointOrigin}.`
              : cg.reason
            : "Cloud Gemini readiness status verified.",
        checkedAt: typeof cg.checkedAt === "string" ? cg.checkedAt : checkedAt,
      };
    }

    if (!data.cloudGeminiConfigured && directApiKey) {
      preferDirectClientOverApi = true;
      return buildDirectClientActiveStatus(checkedAt);
    }

    preferDirectClientOverApi = false;
    return {
      supported: Boolean(data.cloudGeminiConfigured),
      status: data.cloudGeminiConfigured ? "active" : "unconfigured",
      model: DEFAULT_CLOUD_GEMINI_MODEL,
      modelDisplayName: getCloudGeminiModelDisplayName(
        DEFAULT_CLOUD_GEMINI_MODEL
      ),
      configuredVia: "default",
      endpointMode: apiConfig.endpointMode,
      endpointOrigin: apiConfig.endpointOrigin,
      errorCode: data.cloudGeminiConfigured ? undefined : "MISSING_API_KEY",
      sdkReady: Boolean(data.cloudGeminiConfigured),
      reason: data.cloudGeminiConfigured
        ? `Cloud Gemini fallback active using ${DEFAULT_CLOUD_GEMINI_MODEL}.`
        : "Missing GEMINI_API_KEY environment variable. Configure it in Settings > Secrets.",
      checkedAt,
    };
  } catch (err) {
    if (directApiKey) {
      preferDirectClientOverApi = true;
      return buildDirectClientActiveStatus(checkedAt);
    }

    preferDirectClientOverApi = false;
    const hasRemote = apiConfig.endpointMode === "remote-api";
    return {
      supported: false,
      status: "offline",
      model: initialClientStatus.model,
      modelDisplayName: initialClientStatus.modelDisplayName,
      configuredVia: initialClientStatus.configuredVia,
      endpointMode: hasRemote ? "remote-api" : "static-local",
      endpointOrigin: apiConfig.endpointOrigin,
      errorCode: "API_UNREACHABLE",
      sdkReady: false,
      reason:
        err instanceof Error
          ? `Cloud API endpoint unreachable (${err.message}). Deterministic local guardrails remain active.`
          : "Cloud API endpoint unreachable. Deterministic local guardrails remain active.",
      checkedAt,
    };
  }
}

export async function runCloudSimulation(
  payload: SimulationRequestPayload,
  signal?: AbortSignal
): Promise<CloudSimulationResult> {
  const directApiKey = resolveClientGeminiApiKey();

  if (preferDirectClientOverApi && directApiKey) {
    return runDirectBrowserSimulation(payload, directApiKey, signal);
  }

  const startedAt = performance.now();
  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 30000);

  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    const response = await fetch(resolveApiEndpoint("/api/simulate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: timeoutController.signal,
    });

    if (!isJsonContentType(response) || response.status === 404) {
      if (directApiKey) {
        preferDirectClientOverApi = true;
        return await runDirectBrowserSimulation(payload, directApiKey, signal);
      }
      throw new CloudSimulatorError(
        "Cloud simulation backend (/api/simulate) is unavailable on this static host.",
        "API_UNREACHABLE",
        response.status || 404
      );
    }

    const data = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!response.ok) {
      const errMessage =
        typeof data?.error === "string"
          ? data.error
          : `Cloud Gemini request failed with status ${response.status}.`;
      const errCode = typeof data?.code === "string" ? data.code : "HTTP_ERROR";
      if (
        directApiKey &&
        (errCode === "MISSING_API_KEY" || response.status >= 502)
      ) {
        preferDirectClientOverApi = true;
        return await runDirectBrowserSimulation(payload, directApiKey, signal);
      }
      throw new CloudSimulatorError(errMessage, errCode, response.status);
    }

    if (!isValidOutputShape(data)) {
      throw new CloudSimulatorError(
        "Malformed JSON structure received from cloud simulation endpoint.",
        "MALFORMED_RESPONSE",
        502
      );
    }

    const totalLatency = Math.round(performance.now() - startedAt);
    const serverLatency =
      typeof (data as unknown as Record<string, unknown>).latencyMs === "number"
        ? ((data as unknown as Record<string, unknown>).latencyMs as number)
        : totalLatency;
    const modelName =
      typeof (data as unknown as Record<string, unknown>).modelName === "string"
        ? ((data as unknown as Record<string, unknown>).modelName as string)
        : DEFAULT_CLOUD_GEMINI_MODEL;

    return {
      output: {
        summary: data.summary,
        estimatedCostUsd: data.estimatedCostUsd,
        estimatedDays: data.estimatedDays,
        confidenceScore: data.confidenceScore,
        reversibilityScore: data.reversibilityScore,
        riskLevel: data.riskLevel,
        rollbackCostNote: data.rollbackCostNote,
        tradeOffs: data.tradeOffs,
        checkpoints: data.checkpoints,
      },
      executionMode: "cloud-gemini",
      latencyMs: serverLatency,
      modelNote: `Cloud Gemini (${modelName})`,
    };
  } catch (err) {
    if (err instanceof CloudSimulatorError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new CloudSimulatorError(
        signal?.aborted
          ? "Simulation was aborted by user."
          : "Cloud simulation timed out after 30 seconds.",
        signal?.aborted ? "USER_ABORTED" : "TIMEOUT",
        408
      );
    }
    if (directApiKey && !signal?.aborted) {
      preferDirectClientOverApi = true;
      return runDirectBrowserSimulation(payload, directApiKey, signal);
    }
    throw new CloudSimulatorError(
      err instanceof Error
        ? err.message
        : "Network error reaching simulation server.",
      "API_UNREACHABLE",
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

export async function runCloudBranchComparison(
  params: {
    rootTitle: string;
    sanitizedScenario: string;
    branchA: DecisionBranch;
    branchB: DecisionBranch;
  },
  signal?: AbortSignal
): Promise<BranchComparisonSynthesis> {
  const directApiKey = resolveClientGeminiApiKey();

  if (preferDirectClientOverApi && directApiKey) {
    return runDirectBrowserComparison(params, directApiKey, signal);
  }

  try {
    const response = await fetch(resolveApiEndpoint("/api/compare"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal,
    });

    if (!isJsonContentType(response) || response.status === 404) {
      if (directApiKey) {
        preferDirectClientOverApi = true;
        return await runDirectBrowserComparison(params, directApiKey, signal);
      }
      throw new CloudSimulatorError(
        "Cloud comparison backend (/api/compare) is unavailable on this static host.",
        "API_UNREACHABLE",
        response.status || 404
      );
    }

    const data = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!response.ok || !data || typeof data.verdictSummary !== "string") {
      throw new CloudSimulatorError(
        typeof data?.error === "string"
          ? data.error
          : `Comparison endpoint failed with status ${response.status}.`,
        typeof data?.code === "string" ? data.code : "COMPARE_ERROR",
        response.status
      );
    }

    return data as unknown as BranchComparisonSynthesis;
  } catch (err) {
    if (
      directApiKey &&
      !signal?.aborted &&
      !(err instanceof CloudSimulatorError && err.statusCode === 400)
    ) {
      preferDirectClientOverApi = true;
      return runDirectBrowserComparison(params, directApiKey, signal);
    }
    throw err;
  }
}

/**
 * Deterministic baseline projector used when the user selects Deterministic Offline
 * mode or as graceful fallback when no API key/server is available or a request fails.
 */
export function buildDeterministicBaseline(
  payload: SimulationRequestPayload
): CloudSimulationResult {
  const startedAt = performance.now();
  const hyp = payload.sanitizedHypothesis.toLowerCase();

  const isIncremental =
    hyp.includes("canary") ||
    hyp.includes("phased") ||
    hyp.includes("pilot") ||
    hyp.includes("shadow") ||
    hyp.includes("gradual") ||
    hyp.includes("feature flag");

  const isAggressive =
    hyp.includes("rewrite") ||
    hyp.includes("big bang") ||
    hyp.includes("cutover") ||
    hyp.includes("all-in") ||
    hyp.includes("immediate");

  const costFactor = isIncremental ? 0.62 : isAggressive ? 1.15 : 0.78;
  const timeFactor = isIncremental ? 0.72 : isAggressive ? 1.08 : 0.82;

  const estimatedCostUsd = Math.max(
    500,
    Math.round(payload.constraints.budgetCapUsd * costFactor)
  );
  const estimatedDays = Math.max(
    3,
    Math.round(payload.constraints.timeHorizonDays * timeFactor)
  );

  const reversibilityScore = isIncremental ? 84 : isAggressive ? 26 : 61;
  const riskLevel: RiskLevel = isIncremental
    ? "low"
    : isAggressive
      ? "high"
      : "moderate";
  const confidenceScore = isIncremental ? 79 : isAggressive ? 54 : 68;

  const thirdDay = Math.max(1, Math.round(estimatedDays * 0.25));
  const midDay = Math.max(thirdDay + 1, Math.round(estimatedDays * 0.6));

  const output: BranchSimulationOutput = {
    summary: `Deterministic structural projection for "${payload.branchName}": estimates $${estimatedCostUsd.toLocaleString("en-US")} over ${estimatedDays} days with ${reversibilityScore}/100 reversibility under ${payload.constraints.riskTolerance} guardrails.`,
    estimatedCostUsd,
    estimatedDays,
    confidenceScore,
    reversibilityScore,
    riskLevel,
    rollbackCostNote: isIncremental
      ? "Traffic or scope can be reverted via feature flag or routing weight reset within minutes."
      : "Reverting after cutover requires schema/state reconciliation and manual stakeholder rollback.",
    tradeOffs: [
      {
        dimension: "Execution Velocity",
        upside: isAggressive
          ? "Compresses transition window by eliminating dual-run period"
          : "Protects production stability through staged validation gates",
        downside: isAggressive
          ? "High blast radius if assumptions break under live load"
          : "Requires temporary parallel maintenance and coordination",
        weight: 8,
      },
      {
        dimension: "Reversibility & Blast Radius",
        upside: `Reversibility index ${reversibilityScore}/100 preserves exit optionality`,
        downside: "Early instrumentation overhead before full value realization",
        weight: 9,
      },
      {
        dimension: "Resource Utilization",
        upside: `Targets $${estimatedCostUsd.toLocaleString("en-US")} against $${payload.constraints.budgetCapUsd.toLocaleString("en-US")} cap`,
        downside: "Unforeseen integration edge cases can expand contingency burn",
        weight: 7,
      },
    ],
    checkpoints: [
      {
        phase: "01. Pre-Flight & Isolation",
        dayOffset: thirdDay,
        milestone: "Complete dry-run validation and rollback drill",
        successSignal: "Zero blocking invariant violations under synthetic load",
        failureTrigger: "Dry-run latency or cost variance exceeds +15%",
      },
      {
        phase: "02. Controlled Exposure",
        dayOffset: midDay,
        milestone: "Execute bounded production slice and audit telemetry",
        successSignal: "Primary KPIs hold steady within non-negotiable guardrails",
        failureTrigger:
          "Error budget burn > 2x baseline or stakeholder escalation",
      },
      {
        phase: "03. Commitment Gate",
        dayOffset: estimatedDays,
        milestone: "Final promotion review or deterministic rollback",
        successSignal: "All checkpoints green; branch eligible for main merge",
        failureTrigger: "Unresolved hard constraint breach triggers abort",
      },
    ],
  };

  return {
    output,
    executionMode: "deterministic-fallback",
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    modelNote: "Deterministic Local Projection Engine (Offline Baseline)",
  };
}

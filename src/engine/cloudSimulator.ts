import {
  DEFAULT_CLOUD_GEMINI_MODEL,
  getCloudGeminiModelDisplayName,
  getInitialClientCloudStatus,
  resolveClientApiBaseUrl,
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

function resolveApiEndpoint(path: "/api/health" | "/api/simulate" | "/api/compare"): string {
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

export async function detectCloudGeminiReadiness(
  signal?: AbortSignal
): Promise<CloudGeminiStatus> {
  const checkedAt = new Date().toISOString();
  const initialClientStatus = getInitialClientCloudStatus();
  const apiConfig = resolveClientApiBaseUrl();

  if (initialClientStatus.status === "error") {
    return {
      ...initialClientStatus,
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

    // Static hosting (e.g. Firebase Hosting moreroad.web.app) without VITE_API_BASE_URL
    // rewrites unknown /api/* paths to index.html (200 text/html) or returns 404.
    if (!response.ok || !data || data.ok !== true) {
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
          ? `Remote Cloud API (${apiConfig.endpointOrigin}) returned HTTP ${response.status} or non-JSON response. Deterministic local guardrails remain active.`
          : "Cloud simulation API (/api/health) is not mounted on this static host. Deterministic local guardrails remain active; set VITE_API_BASE_URL to connect a remote Express Cloud Gemini backend.",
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

    if (!isJsonContentType(response)) {
      throw new CloudSimulatorError(
        "Cloud simulation backend (/api/simulate) is unavailable on this static host.",
        "API_UNREACHABLE",
        response.status || 404
      );
    }

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;

    if (!response.ok) {
      const errMessage =
        typeof data?.error === "string"
          ? data.error
          : `Cloud Gemini request failed with status ${response.status}.`;
      const errCode = typeof data?.code === "string" ? data.code : "HTTP_ERROR";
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
    throw new CloudSimulatorError(
      err instanceof Error ? err.message : "Network error reaching simulation server.",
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
  const response = await fetch(resolveApiEndpoint("/api/compare"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal,
  });

  if (!isJsonContentType(response)) {
    throw new CloudSimulatorError(
      "Cloud comparison backend (/api/compare) is unavailable on this static host.",
      "API_UNREACHABLE",
      response.status || 404
    );
  }

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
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
}

/**
 * Deterministic baseline projector used strictly when the user selects
 * Deterministic Offline mode or explicitly triggers offline baseline fallback.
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
        failureTrigger: "Error budget burn > 2x baseline or stakeholder escalation",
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

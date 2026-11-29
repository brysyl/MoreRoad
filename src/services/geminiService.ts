import { GoogleGenAI, Type, type GenerateContentResponse } from "@google/genai";
import {
  CLOUD_GEMINI_ENV_VARS,
  validateCloudGeminiModel,
  type SupportedCloudGeminiModel,
} from "../config/cloudModels.ts";
import type {
  BranchComparisonSynthesis,
  BranchSimulationOutput,
  CloudGeminiStatus,
  DecisionBranch,
  RiskLevel,
  SimulationRequestPayload,
} from "../types/decision.ts";

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = "GEMINI_ERROR") {
    super(message);
    this.name = "GeminiServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function readServerModelEnv(): {
  rawValue: string | undefined;
  envVarName: "GEMINI_CLOUD_MODEL" | "GEMINI_MODEL";
} {
  const primary = process.env[CLOUD_GEMINI_ENV_VARS.model]?.trim();
  if (primary && primary.length > 0) {
    return {
      rawValue: primary,
      envVarName: CLOUD_GEMINI_ENV_VARS.model,
    };
  }
  const alias = process.env[CLOUD_GEMINI_ENV_VARS.fallbackModelAlias]?.trim();
  if (alias && alias.length > 0) {
    return {
      rawValue: alias,
      envVarName: CLOUD_GEMINI_ENV_VARS.fallbackModelAlias,
    };
  }
  return {
    rawValue: undefined,
    envVarName: CLOUD_GEMINI_ENV_VARS.model,
  };
}

export function resolveConfiguredCloudModel(): SupportedCloudGeminiModel {
  const { rawValue, envVarName } = readServerModelEnv();
  const validation = validateCloudGeminiModel(rawValue, envVarName);
  if (!validation.valid) {
    throw new GeminiServiceError(validation.error, 500, "UNSUPPORTED_MODEL");
  }
  return validation.model;
}

export function getCloudGeminiReadiness(): CloudGeminiStatus {
  const checkedAt = new Date().toISOString();
  const { rawValue, envVarName } = readServerModelEnv();
  const validation = validateCloudGeminiModel(rawValue, envVarName);

  if (!validation.valid) {
    return {
      supported: false,
      status: "error",
      model: validation.rawModel,
      configuredVia: envVarName,
      errorCode: "INVALID_MODEL",
      sdkReady: false,
      reason: validation.error,
      checkedAt,
    };
  }

  const configuredVia =
    validation.source === "env" ? envVarName : "default";

  const apiKey = process.env[CLOUD_GEMINI_ENV_VARS.apiKey]?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return {
      supported: false,
      status: "unconfigured",
      model: validation.model,
      modelDisplayName: validation.displayName,
      configuredVia,
      errorCode: "MISSING_API_KEY",
      sdkReady: false,
      reason: `Missing ${CLOUD_GEMINI_ENV_VARS.apiKey} environment variable. Configure ${CLOUD_GEMINI_ENV_VARS.apiKey} in AI Studio Settings > Secrets (or .env) to enable Cloud Gemini (${validation.displayName}).`,
      checkedAt,
    };
  }

  try {
    new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    return {
      supported: true,
      status: "active",
      model: validation.model,
      modelDisplayName: validation.displayName,
      configuredVia,
      sdkReady: true,
      reason: `Cloud Gemini fallback active using ${validation.displayName} (${validation.model}).`,
      checkedAt,
    };
  } catch (err) {
    return {
      supported: false,
      status: "error",
      model: validation.model,
      modelDisplayName: validation.displayName,
      configuredVia,
      errorCode: "SDK_ERROR",
      sdkReady: false,
      reason:
        err instanceof Error
          ? `GoogleGenAI SDK initialization failed: ${err.message}`
          : "GoogleGenAI SDK initialization failed.",
      checkedAt,
    };
  }
}

function createGeminiClient(): { ai: GoogleGenAI; model: SupportedCloudGeminiModel } {
  const model = resolveConfiguredCloudModel();
  const apiKey = process.env[CLOUD_GEMINI_ENV_VARS.apiKey]?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new GeminiServiceError(
      `Missing ${CLOUD_GEMINI_ENV_VARS.apiKey} environment variable. Configure it in AI Studio Settings > Secrets or use Deterministic Offline mode.`,
      503,
      "MISSING_API_KEY"
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  return { ai, model };
}

const SIMULATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description:
        "Concise executive engineering assessment of this decision branch trajectory (2-3 sentences).",
    },
    estimatedCostUsd: {
      type: Type.NUMBER,
      description: "Realistic estimated implementation and transition cost in USD.",
    },
    estimatedDays: {
      type: Type.INTEGER,
      description: "Realistic calendar days required to reach operational commitment.",
    },
    confidenceScore: {
      type: Type.INTEGER,
      description: "Calibrated confidence score from 0 to 100.",
    },
    reversibilityScore: {
      type: Type.INTEGER,
      description:
        "How easily this path can be rolled back after execution begins (0 = irreversible one-way door, 100 = instant zero-cost rollback).",
    },
    riskLevel: {
      type: Type.STRING,
      description: 'Exactly one of: "low", "moderate", "high", "critical".',
    },
    rollbackCostNote: {
      type: Type.STRING,
      description: "Specific blast radius and cost to revert if checkpoints fail.",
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

const COMPARE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    winnerBranchId: {
      type: Type.STRING,
      description: "ID of the recommended branch given current constraints.",
    },
    verdictSummary: {
      type: Type.STRING,
      description: "Sharp 2-3 sentence comparison verdict referencing hard trade-offs.",
    },
    keyDifferentiators: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-4 concrete differences between the two branches.",
    },
    recommendedNextAction: {
      type: Type.STRING,
      description: "Single actionable verification step before merging.",
    },
  },
  required: [
    "winnerBranchId",
    "verdictSummary",
    "keyDifferentiators",
    "recommendedNextAction",
  ],
};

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

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function validateAndNormalizeSimulation(raw: unknown): BranchSimulationOutput {
  if (!raw || typeof raw !== "object") {
    throw new GeminiServiceError(
      "Model returned non-object simulation JSON.",
      502,
      "MALFORMED_MODEL_OUTPUT"
    );
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.summary !== "string" || obj.summary.trim().length < 5) {
    throw new GeminiServiceError(
      "Model output missing valid branch summary.",
      502,
      "MALFORMED_MODEL_OUTPUT"
    );
  }

  const rawTradeOffs = Array.isArray(obj.tradeOffs) ? obj.tradeOffs : [];
  const tradeOffs = rawTradeOffs
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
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
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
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
      typeof obj.estimatedCostUsd === "number" && Number.isFinite(obj.estimatedCostUsd)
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

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET");
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

function mapSdkError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }
  const message = err instanceof Error ? err.message : "Unknown Gemini API failure";
  if (message.includes("API_KEY_INVALID") || message.includes("400")) {
    return new GeminiServiceError(
      "Gemini API key appears invalid. Verify GEMINI_API_KEY in Settings > Secrets.",
      400,
      "API_KEY_INVALID"
    );
  }
  if (message.includes("PERMISSION_DENIED") || message.includes("403")) {
    return new GeminiServiceError(
      "Gemini API permission denied. Check key permissions in Settings > Secrets.",
      403,
      "PERMISSION_DENIED"
    );
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return new GeminiServiceError(
      "Gemini API rate or quota limit reached. Retry shortly or use Deterministic Offline mode.",
      429,
      "RESOURCE_EXHAUSTED"
    );
  }
  return new GeminiServiceError(message, 502, "UPSTREAM_GEMINI_ERROR");
}

export async function simulateBranchWithGemini(
  payload: SimulationRequestPayload
): Promise<{ output: BranchSimulationOutput; modelName: string; latencyMs: number }> {
  const startedAt = performance.now();
  const { ai, model } = createGeminiClient();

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
    `Simulate this branch pre-commitment. Be candid about realistic cost, days, reversibility (two-way door vs one-way door), 3-4 trade-offs, and 3-4 concrete checkpoints with explicit failure triggers. Preserve any [REDACTED_*] tokens verbatim if referenced.`,
  ].join("\n\n");

  try {
    const response: GenerateContentResponse = await withRetry(() =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            "You are MoreRoad's Pre-Commitment Reality Router. Output rigorous, realistic systems-architecture and strategic decision simulations in strict JSON. Never invent fake precision; calibrate cost, days, and reversibility realistically against the scenario.",
          responseMimeType: "application/json",
          responseSchema: SIMULATION_RESPONSE_SCHEMA,
        },
      })
    );

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      throw new GeminiServiceError(
        "Gemini returned an empty simulation payload.",
        502,
        "EMPTY_MODEL_OUTPUT"
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new GeminiServiceError(
        "Failed to parse structured JSON from Gemini simulation response.",
        502,
        "JSON_PARSE_ERROR"
      );
    }

    const output = validateAndNormalizeSimulation(parsed);
    const latencyMs = Math.round(performance.now() - startedAt);
    return { output, modelName: model, latencyMs };
  } catch (err) {
    throw mapSdkError(err);
  }
}

export async function compareBranchesWithGemini(params: {
  rootTitle: string;
  sanitizedScenario: string;
  branchA: DecisionBranch;
  branchB: DecisionBranch;
}): Promise<BranchComparisonSynthesis> {
  const startedAt = performance.now();
  const { ai, model } = createGeminiClient();

  const summarize = (b: DecisionBranch) =>
    [
      `Branch ID: ${b.id} (${b.name})`,
      `Hypothesis: ${b.hypothesis}`,
      `Cost: $${b.estimatedCostUsd}, Days: ${b.estimatedDays}d, Confidence: ${b.confidenceScore}%, Reversibility: ${b.reversibilityScore}/100, Risk: ${b.riskLevel}`,
      `Hard Violations: ${b.violations.filter((v) => v.severity === "hard").length}`,
      `Summary: ${b.summary}`,
    ].join("\n");

  const prompt = [
    `Decision Title: ${params.rootTitle}`,
    `Scenario: ${params.sanitizedScenario}`,
    `--- BRANCH A ---\n${summarize(params.branchA)}`,
    `--- BRANCH B ---\n${summarize(params.branchB)}`,
    `Compare Branch A vs Branch B strictly on trade-offs, reversibility, constraint compliance, and execution risk. Choose the stronger branchId ("${params.branchA.id}" or "${params.branchB.id}").`,
  ].join("\n\n");

  try {
    const response: GenerateContentResponse = await withRetry(() =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            "You are a Principal Systems Architect comparing two pre-commitment decision branches. Output strict JSON matching the schema.",
          responseMimeType: "application/json",
          responseSchema: COMPARE_RESPONSE_SCHEMA,
        },
      })
    );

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
        ? parsed.keyDifferentiators.filter((x): x is string => typeof x === "string")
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
    throw mapSdkError(err);
  }
}

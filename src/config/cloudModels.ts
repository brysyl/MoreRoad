import type { CloudGeminiStatus } from "../types/decision.ts";

export const SUPPORTED_CLOUD_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon",
] as const;

export type SupportedCloudGeminiModel =
  (typeof SUPPORTED_CLOUD_GEMINI_MODELS)[number];

export interface CloudGeminiModelSpec {
  id: SupportedCloudGeminiModel;
  displayName: string;
  tier: "flash" | "lite" | "pro" | "deep-reasoning" | "argon";
}

export const CLOUD_GEMINI_MODEL_SPECS: Record<
  SupportedCloudGeminiModel,
  CloudGeminiModelSpec
> = {
  "gemini-4-hydrogen": {
    id: "gemini-4-hydrogen",
    displayName: "Gemini 4 Hydrogen",
    tier: "flash",
  },
  "gemini-3.1-flash-lite": {
    id: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    tier: "lite",
  },
  "gemini-4-neon": {
    id: "gemini-4-neon",
    displayName: "Gemini 4 Neon",
    tier: "pro",
  },
  "gemini-4-carbon": {
    id: "gemini-4-carbon",
    displayName: "Gemini 4 Carbon",
    tier: "deep-reasoning",
  },
  "gemini-4-argon": {
    id: "gemini-4-argon",
    displayName: "Gemini 4 Argon",
    tier: "argon",
  },
};

export const CLOUD_GEMINI_ENV_VARS = {
  apiKey: "GEMINI_API_KEY",
  model: "GEMINI_CLOUD_MODEL",
  fallbackModelAlias: "GEMINI_MODEL",
  clientDisplayModel: "VITE_GEMINI_CLOUD_MODEL",
  apiBaseUrl: "VITE_API_BASE_URL",
} as const;

export const DEFAULT_CLOUD_GEMINI_MODEL: SupportedCloudGeminiModel =
  "gemini-4-hydrogen";

export const FAST_CLOUD_GEMINI_MODEL: SupportedCloudGeminiModel =
  "gemini-3.1-flash-lite";

export function isSupportedCloudGeminiModel(
  modelId: string
): modelId is SupportedCloudGeminiModel {
  return (SUPPORTED_CLOUD_GEMINI_MODELS as readonly string[]).includes(
    modelId
  );
}

const CLOUD_GEMINI_ALIAS_MAP: Record<string, SupportedCloudGeminiModel> = {
  "gemini-4": "gemini-4-hydrogen",
  "gemini-4-flash": "gemini-4-hydrogen",
  "gemini-flash": "gemini-4-hydrogen",
  "gemini-hydrogen": "gemini-4-hydrogen",
  "gemini-4-hydrogen": "gemini-4-hydrogen",
  "gemini-lite": "gemini-3.1-flash-lite",
  "flash-lite": "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite": "gemini-3.1-flash-lite",
  "gemini-neon": "gemini-4-neon",
  "gemini-4-neon": "gemini-4-neon",
  "gemini-carbon": "gemini-4-carbon",
  "gemini-4-carbon": "gemini-4-carbon",
  "gemini-argon": "gemini-4-argon",
  "gemini-4-argon": "gemini-4-argon",
};

/**
 * Normalizes outer whitespace, optional `models/` resource prefix, casing/spacing,
 * and `Gemin` -> `Gemini` naming typos into canonical Gemini model identifiers,
 * without masking genuinely unsupported or deprecated models.
 */
export function normalizeCloudGeminiModelInput(rawValue: string): string {
  let normalized = rawValue.trim().toLowerCase();
  if (normalized.startsWith("models/")) {
    normalized = normalized.slice("models/".length).trim();
  }
  normalized = normalized.replace(/[\s_]+/g, "-");
  if (normalized.startsWith("gemin-")) {
    normalized = `gemini-${normalized.slice("gemin-".length)}`;
  } else if (normalized === "gemin") {
    normalized = "gemini";
  }
  return CLOUD_GEMINI_ALIAS_MAP[normalized] ?? normalized;
}

export type CloudGeminiModelValidationResult =
  | {
      valid: true;
      model: SupportedCloudGeminiModel;
      displayName: string;
      source: "env" | "default";
    }
  | {
      valid: false;
      rawModel: string;
      error: string;
    };

export function validateCloudGeminiModel(
  rawValue: string | undefined | null,
  envVarName: string = CLOUD_GEMINI_ENV_VARS.model
): CloudGeminiModelValidationResult {
  const trimmed = rawValue?.trim() ?? "";
  if (trimmed.length === 0) {
    return {
      valid: true,
      model: DEFAULT_CLOUD_GEMINI_MODEL,
      displayName:
        CLOUD_GEMINI_MODEL_SPECS[DEFAULT_CLOUD_GEMINI_MODEL].displayName,
      source: "default",
    };
  }

  const normalized = normalizeCloudGeminiModelInput(trimmed);
  if (isSupportedCloudGeminiModel(normalized)) {
    return {
      valid: true,
      model: normalized,
      displayName: CLOUD_GEMINI_MODEL_SPECS[normalized].displayName,
      source: "env",
    };
  }

  return {
    valid: false,
    rawModel: trimmed,
    error: `Configured ${envVarName} "${trimmed}" is invalid or unsupported. Valid Gemini models: ${SUPPORTED_CLOUD_GEMINI_MODELS.join(", ")}.`,
  };
}

export function getCloudGeminiModelDisplayName(modelId: string): string {
  const normalized = normalizeCloudGeminiModelInput(modelId);
  if (isSupportedCloudGeminiModel(normalized)) {
    return CLOUD_GEMINI_MODEL_SPECS[normalized].displayName;
  }
  return modelId;
}

function readClientViteModelEnv(): string | undefined {
  try {
    const meta = import.meta as unknown as {
      env?: Record<string, string | undefined>;
    };
    return meta?.env?.VITE_GEMINI_CLOUD_MODEL;
  } catch {
    return undefined;
  }
}

export function getInitialClientCloudStatus(): CloudGeminiStatus {
  const viteModel = readClientViteModelEnv();
  const validation = validateCloudGeminiModel(
    viteModel,
    CLOUD_GEMINI_ENV_VARS.clientDisplayModel
  );

  if (!validation.valid) {
    return {
      supported: false,
      status: "error",
      model: validation.rawModel,
      configuredVia: "VITE_GEMINI_CLOUD_MODEL",
      errorCode: "INVALID_MODEL",
      sdkReady: false,
      reason: validation.error,
      checkedAt: null,
    };
  }

  return {
    supported: false,
    status: "checking",
    model: validation.model,
    modelDisplayName: validation.displayName,
    configuredVia:
      validation.source === "env" ? "VITE_GEMINI_CLOUD_MODEL" : "default",
    sdkReady: false,
    reason: `Verifying server ${CLOUD_GEMINI_ENV_VARS.apiKey} and ${CLOUD_GEMINI_ENV_VARS.model} (${validation.displayName})...`,
    checkedAt: null,
  };
}

import type { CloudGeminiStatus } from "../types/decision.ts";

export const SUPPORTED_CLOUD_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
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
  "gemini-3.8-flash": {
    id: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash",
    tier: "flash",
  },
  "gemini-3.5-flash-lite": {
    id: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    tier: "lite",
  },
  "gemini-3.1-flash-lite": {
    id: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    tier: "lite",
  },
};

export const CLOUD_GEMINI_ENV_VARS = {
  apiKey: "GEMINI_API_KEY",
  model: "GEMINI_CLOUD_MODEL",
  fallbackModelAlias: "GEMINI_MODEL",
  clientApiKey: "VITE_GEMINI_API_KEY",
  clientDisplayModel: "VITE_GEMINI_CLOUD_MODEL",
  apiBaseUrl: "VITE_API_BASE_URL",
} as const;

export const DEFAULT_CLOUD_GEMINI_MODEL: SupportedCloudGeminiModel =
  "gemini-4-hydrogen";

export const FAST_CLOUD_GEMINI_MODEL: SupportedCloudGeminiModel =
  "gemini-3.5-flash-lite";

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
  "gemini-neon": "gemini-4-neon",
  "gemini-4-neon": "gemini-4-neon",
  "gemini-carbon": "gemini-4-carbon",
  "gemini-4-carbon": "gemini-4-carbon",
  "gemini-argon": "gemini-4-argon",
  "gemini-4-argon": "gemini-4-argon",
  "gemini-3.8-flash": "gemini-3.8-flash",
  "gemini-3.5-flash-lite": "gemini-3.5-flash-lite",
  "gemini-lite": "gemini-3.1-flash-lite",
  "flash-lite": "gemini-3.1-flash-lite",
  "gemini-3.1-flash-lite": "gemini-3.1-flash-lite",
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

function readClientViteEnv(
  key: "VITE_GEMINI_CLOUD_MODEL" | "VITE_API_BASE_URL" | "VITE_GEMINI_API_KEY"
): string | undefined {
  if (key === "VITE_API_BASE_URL") {
    return import.meta.env ? import.meta.env.VITE_API_BASE_URL : undefined;
  }
  if (key === "VITE_GEMINI_API_KEY") {
    return import.meta.env ? import.meta.env.VITE_GEMINI_API_KEY : undefined;
  }
  return import.meta.env ? import.meta.env.VITE_GEMINI_CLOUD_MODEL : undefined;
}

export function resolveClientGeminiApiKey(): string | null {
  const raw = readClientViteEnv("VITE_GEMINI_API_KEY")?.trim() ?? "";
  if (!raw || raw === "MY_GEMINI_API_KEY") {
    return null;
  }
  return raw;
}

export function resolveClientCloudModel(): CloudGeminiModelValidationResult {
  return validateCloudGeminiModel(
    readClientViteEnv("VITE_GEMINI_CLOUD_MODEL"),
    CLOUD_GEMINI_ENV_VARS.clientDisplayModel
  );
}

export interface ClientApiBaseUrlResult {
  baseUrl: string;
  endpointMode: "same-origin" | "remote-api";
  endpointOrigin?: string;
  error: string | null;
}

export function resolveClientApiBaseUrl(): ClientApiBaseUrlResult {
  const raw = readClientViteEnv("VITE_API_BASE_URL")?.trim() ?? "";
  if (raw.length === 0) {
    return {
      baseUrl: "",
      endpointMode: "same-origin",
      error: null,
    };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        baseUrl: "",
        endpointMode: "remote-api",
        error: `Configured VITE_API_BASE_URL "${raw}" must use https:// or http://.`,
      };
    }
    const cleanBase = raw.replace(/\/+$/, "");
    return {
      baseUrl: cleanBase,
      endpointMode: "remote-api",
      endpointOrigin: parsed.origin,
      error: null,
    };
  } catch {
    return {
      baseUrl: "",
      endpointMode: "remote-api",
      error: `Configured VITE_API_BASE_URL "${raw}" is not a valid URL.`,
    };
  }
}

export function getInitialClientCloudStatus(): CloudGeminiStatus {
  const apiConfig = resolveClientApiBaseUrl();
  const validation = resolveClientCloudModel();
  const hasDirectKey = Boolean(resolveClientGeminiApiKey());

  if (apiConfig.error && !hasDirectKey) {
    return {
      supported: false,
      status: "error",
      model: validation.valid ? validation.model : validation.rawModel,
      modelDisplayName: validation.valid ? validation.displayName : undefined,
      configuredVia:
        validation.valid && validation.source === "env"
          ? "VITE_GEMINI_CLOUD_MODEL"
          : "default",
      endpointMode: "remote-api",
      errorCode: "API_UNREACHABLE",
      sdkReady: false,
      reason: apiConfig.error,
      checkedAt: null,
    };
  }

  if (!validation.valid) {
    return {
      supported: false,
      status: "error",
      model: validation.rawModel,
      configuredVia: "VITE_GEMINI_CLOUD_MODEL",
      endpointMode: apiConfig.endpointMode,
      endpointOrigin: apiConfig.endpointOrigin,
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
    endpointMode: apiConfig.endpointMode,
    endpointOrigin: apiConfig.endpointOrigin,
    sdkReady: false,
    reason: apiConfig.endpointOrigin
      ? `Verifying remote Cloud Gemini API (${apiConfig.endpointOrigin}) for ${validation.displayName}...`
      : hasDirectKey
        ? `Verifying Cloud Gemini availability (${validation.displayName})...`
        : `Verifying server ${CLOUD_GEMINI_ENV_VARS.apiKey} and ${CLOUD_GEMINI_ENV_VARS.model} (${validation.displayName})...`,
    checkedAt: null,
  };
}

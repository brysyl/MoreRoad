export type ExecutionMode = "local-nano" | "cloud-gemini" | "deterministic-fallback";

export type RoutingPreference = "auto-hybrid" | "cloud-only" | "deterministic-only";

export type BranchStatus = "main" | "active" | "merged" | "archived";

export type RiskTolerance = "conservative" | "balanced" | "aggressive";

export type RiskLevel = "low" | "moderate" | "high" | "critical";

export type PiiCategory =
  | "email"
  | "phone"
  | "api_key"
  | "bearer_token"
  | "ssn_or_tax_id"
  | "payment_card"
  | "financial_figure";

export interface PiiRedactionEntry {
  id: string;
  category: PiiCategory;
  placeholder: string;
  count: number;
  maskedPreview: string;
}

export interface SanitizationOptions {
  redactFinancialFigures: boolean;
}

export interface SanitizationResult {
  sanitizedText: string;
  redactions: PiiRedactionEntry[];
  totalRedacted: number;
  originalLength: number;
  sanitizedLength: number;
}

export interface DecisionConstraints {
  timeHorizonDays: number;
  budgetCapUsd: number;
  riskTolerance: RiskTolerance;
  nonNegotiables: string[];
  redactFinancialFigures: boolean;
}

export type ViolationSeverity = "hard" | "warning";

export interface ConstraintViolation {
  code:
    | "BUDGET_EXCEEDED"
    | "BUDGET_NEAR_CAP"
    | "HORIZON_EXCEEDED"
    | "HORIZON_NEAR_LIMIT"
    | "RISK_TOLERANCE_BREACH"
    | "REVERSIBILITY_BELOW_FLOOR"
    | "NON_NEGOTIABLE_CONFLICT"
    | "MISSING_CHECKPOINTS";
  severity: ViolationSeverity;
  field: "budgetCapUsd" | "timeHorizonDays" | "riskTolerance" | "nonNegotiables" | "checkpoints";
  message: string;
  actualValue: string;
  limitValue: string;
}

export interface TradeOffMetric {
  dimension: string;
  upside: string;
  downside: string;
  weight: number; // 1 to 10
}

export interface TrajectoryCheckpoint {
  phase: string;
  dayOffset: number;
  milestone: string;
  successSignal: string;
  failureTrigger: string;
}

export interface BranchSimulationOutput {
  summary: string;
  estimatedCostUsd: number;
  estimatedDays: number;
  confidenceScore: number; // 0-100
  reversibilityScore: number; // 0-100 (100 = effortlessly reversible)
  riskLevel: RiskLevel;
  rollbackCostNote: string;
  tradeOffs: TradeOffMetric[];
  checkpoints: TrajectoryCheckpoint[];
}

export interface BranchComparisonSynthesis {
  winnerBranchId: string;
  verdictSummary: string;
  keyDifferentiators: string[];
  recommendedNextAction: string;
  executionMode: ExecutionMode;
  latencyMs: number;
  modelName: string;
}

export interface DecisionBranch {
  id: string;
  parentId: string | null;
  name: string;
  hypothesis: string;
  commitHash: string;
  status: BranchStatus;
  createdAt: string;
  updatedAt: string;
  estimatedCostUsd: number;
  estimatedDays: number;
  confidenceScore: number;
  reversibilityScore: number;
  riskLevel: RiskLevel;
  rollbackCostNote: string;
  summary: string;
  tradeOffs: TradeOffMetric[];
  checkpoints: TrajectoryCheckpoint[];
  violations: ConstraintViolation[];
  executionMode: ExecutionMode;
  latencyMs: number;
  redactionCount: number;
  modelNote: string;
  mergedFromBranchId?: string;
}

export interface CommitHistoryEntry {
  id: string;
  commitHash: string;
  action: "init" | "branch" | "simulate" | "merge" | "archive" | "constraints_updated";
  branchId: string;
  branchName: string;
  message: string;
  timestamp: string;
  executionMode?: ExecutionMode;
  redactionCount: number;
}

export interface LocalNanoStatus {
  supported: boolean;
  availability: "available" | "downloadable" | "downloading" | "unavailable" | "unsupported";
  apiSurface: "LanguageModel" | "ai.languageModel" | "none";
  reason: string;
}

export interface CloudGeminiStatus {
  supported: boolean;
  status: "active" | "checking" | "unconfigured" | "offline" | "error";
  model: string;
  modelDisplayName?: string;
  configuredVia?: "GEMINI_CLOUD_MODEL" | "GEMINI_MODEL" | "VITE_GEMINI_CLOUD_MODEL" | "default";
  endpointMode?: "same-origin" | "remote-api" | "direct-client" | "static-local";
  endpointOrigin?: string;
  errorCode?: "INVALID_MODEL" | "MISSING_API_KEY" | "API_UNREACHABLE" | "SDK_ERROR";
  sdkReady: boolean;
  reason: string;
  checkedAt: string | null;
}

export interface HybridTelemetrySnapshot {
  lastExecutionMode: ExecutionMode;
  lastLatencyMs: number;
  lastRedactionCount: number;
  lastRedactions: PiiRedactionEntry[];
  lastModelNote: string;
  nanoStatus: LocalNanoStatus;
  cloudStatus: CloudGeminiStatus;
  routingPreference: RoutingPreference;
}

export interface DecisionTreeState {
  projectId: string;
  rootTitle: string;
  scenario: string;
  constraints: DecisionConstraints;
  branches: Record<string, DecisionBranch>;
  branchOrder: string[];
  activeBranchId: string;
  compareBranchIds: [string | null, string | null];
  commitHistory: CommitHistoryEntry[];
  telemetry: HybridTelemetrySnapshot;
}

export interface SimulationRequestPayload {
  rootTitle: string;
  sanitizedScenario: string;
  sanitizedParentSummary: string;
  branchName: string;
  sanitizedHypothesis: string;
  constraints: DecisionConstraints;
}

export type CrossBranchConflictCode =
  | "MUTUALLY_EXCLUSIVE_BUDGET"
  | "INDIVIDUAL_BUDGET_BREACH"
  | "CONTRADICTING_TIME_HORIZONS"
  | "INCOMPATIBLE_RISK_POSTURE"
  | "GUARDRAIL_PARITY_CONFLICT";

export interface CrossBranchConflict {
  id: string;
  code: CrossBranchConflictCode;
  severity: ViolationSeverity;
  field: "budgetCapUsd" | "timeHorizonDays" | "riskTolerance" | "nonNegotiables";
  title: string;
  description: string;
  branchAValue: string;
  branchBValue: string;
  limitValue: string;
  resolutionHint: string;
}

export interface BranchConstraintComparison {
  branchAId: string;
  branchBId: string;
  hasHardConflicts: boolean;
  hardConflictCount: number;
  warningConflictCount: number;
  conflicts: CrossBranchConflict[];
  combinedCostUsd: number;
  horizonSpreadDays: number;
  reversibilitySpread: number;
  mergeBlockedReason: string | null;
}

export interface PersistenceStatus {
  backend: "indexeddb" | "memory-only";
  isHydrated: boolean;
  isSaving: boolean;
  lastSavedAt: string | null;
  lastSavedBytes: number;
  error: string | null;
}


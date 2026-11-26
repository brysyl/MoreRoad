import type { DecisionConstraints, RiskLevel } from "./decision.ts";

export interface DecisionPreset {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  scenario: string;
  constraints: DecisionConstraints;
  starterBranchName: string;
  starterHypothesis: string;
  metricsSummary: string;
}

export type PreviewBranchId =
  | "main"
  | "feat/aggressive-expansion"
  | "fix/capital-preservation";

export interface PreviewBranchNode {
  id: PreviewBranchId;
  name: string;
  commitHash: string;
  parentId: PreviewBranchId | null;
  statusLabel: string;
  reversibilityScore: number;
  constraintPassed: boolean;
  constraintLabel: string;
  constraintDetail: string;
  projected90DayDelta: string;
  costUsd: number;
  timelineDays: number;
  riskLevel: RiskLevel;
  summary: string;
  tradeOffHighlight: string;
}

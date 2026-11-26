import type {
  BranchConstraintComparison,
  BranchSimulationOutput,
  ConstraintViolation,
  CrossBranchConflict,
  DecisionBranch,
  DecisionConstraints,
  RiskLevel,
  RiskTolerance,
} from "../types/decision.ts";

const RISK_RANK: Record<RiskLevel, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  critical: 4,
};

const MAX_ALLOWED_RISK: Record<RiskTolerance, RiskLevel> = {
  conservative: "moderate",
  balanced: "high",
  aggressive: "critical",
};

const MIN_REVERSIBILITY_FLOOR: Record<RiskTolerance, number> = {
  conservative: 55,
  balanced: 35,
  aggressive: 15,
};

const NEGATION_PATTERNS = [
  "violate",
  "breach",
  "bypass",
  "skip",
  "sacrifice",
  "abandon",
  "drop",
  "eliminate",
  "without",
  "ignore",
];

function formatUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/**
 * Deterministic guardrail evaluator.
 * Hard math, budget/time caps, risk tolerance ceilings, reversibility floors,
 * and non-negotiable conflict checks run strictly in TypeScript—never delegated to LLM prose.
 */
export function evaluateBranchConstraints(
  draft: Pick<
    BranchSimulationOutput,
    | "estimatedCostUsd"
    | "estimatedDays"
    | "riskLevel"
    | "reversibilityScore"
    | "summary"
    | "tradeOffs"
    | "checkpoints"
  >,
  hypothesis: string,
  constraints: DecisionConstraints
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  // 1. Budget cap validation
  if (constraints.budgetCapUsd > 0) {
    if (draft.estimatedCostUsd > constraints.budgetCapUsd) {
      const overage = draft.estimatedCostUsd - constraints.budgetCapUsd;
      violations.push({
        code: "BUDGET_EXCEEDED",
        severity: "hard",
        field: "budgetCapUsd",
        message: `Projected cost exceeds budget cap by ${formatUsd(overage)}.`,
        actualValue: formatUsd(draft.estimatedCostUsd),
        limitValue: formatUsd(constraints.budgetCapUsd),
      });
    } else if (draft.estimatedCostUsd >= constraints.budgetCapUsd * 0.88) {
      const utilizationPct = Math.round(
        (draft.estimatedCostUsd / constraints.budgetCapUsd) * 100
      );
      violations.push({
        code: "BUDGET_NEAR_CAP",
        severity: "warning",
        field: "budgetCapUsd",
        message: `Budget utilization is ${utilizationPct}% of cap, leaving narrow contingency margin.`,
        actualValue: formatUsd(draft.estimatedCostUsd),
        limitValue: formatUsd(constraints.budgetCapUsd),
      });
    }
  }

  // 2. Time horizon validation
  if (constraints.timeHorizonDays > 0) {
    if (draft.estimatedDays > constraints.timeHorizonDays) {
      const deltaDays = Math.round(draft.estimatedDays - constraints.timeHorizonDays);
      violations.push({
        code: "HORIZON_EXCEEDED",
        severity: "hard",
        field: "timeHorizonDays",
        message: `Estimated execution window exceeds horizon by ${deltaDays} days.`,
        actualValue: `${Math.round(draft.estimatedDays)}d`,
        limitValue: `${Math.round(constraints.timeHorizonDays)}d`,
      });
    } else if (draft.estimatedDays >= constraints.timeHorizonDays * 0.9) {
      violations.push({
        code: "HORIZON_NEAR_LIMIT",
        severity: "warning",
        field: "timeHorizonDays",
        message: `Schedule consumes >=90% of available time horizon with minimal slip buffer.`,
        actualValue: `${Math.round(draft.estimatedDays)}d`,
        limitValue: `${Math.round(constraints.timeHorizonDays)}d`,
      });
    }
  }

  // 3. Risk tolerance ceiling check
  const maxAllowed = MAX_ALLOWED_RISK[constraints.riskTolerance];
  if (RISK_RANK[draft.riskLevel] > RISK_RANK[maxAllowed]) {
    violations.push({
      code: "RISK_TOLERANCE_BREACH",
      severity: "hard",
      field: "riskTolerance",
      message: `Branch risk profile (${draft.riskLevel}) exceeds ${constraints.riskTolerance} ceiling (${maxAllowed}).`,
      actualValue: draft.riskLevel,
      limitValue: `<= ${maxAllowed}`,
    });
  }

  // 4. Reversibility floor check
  const reversibilityFloor = MIN_REVERSIBILITY_FLOOR[constraints.riskTolerance];
  if (draft.reversibilityScore < reversibilityFloor) {
    violations.push({
      code: "REVERSIBILITY_BELOW_FLOOR",
      severity:
        draft.reversibilityScore < reversibilityFloor - 15 ? "hard" : "warning",
      field: "riskTolerance",
      message: `Reversibility score (${draft.reversibilityScore}/100) is below the ${constraints.riskTolerance} floor (${reversibilityFloor}/100).`,
      actualValue: `${Math.round(draft.reversibilityScore)}/100`,
      limitValue: `>= ${reversibilityFloor}/100`,
    });
  }

  // 5. Non-negotiable invariant scan (deterministic keyword + negation proximity check)
  const corpus = [
    hypothesis,
    draft.summary,
    ...draft.tradeOffs.map((t) => `${t.dimension} ${t.downside}`),
  ]
    .join(" ")
    .toLowerCase();

  for (const rawRule of constraints.nonNegotiables) {
    const rule = rawRule.trim();
    if (!rule) continue;

    // Extract meaningful tokens (>= 4 chars) from the non-negotiable phrase
    const tokens = rule
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !["must", "never", "zero", "keep", "with"].includes(t));

    if (tokens.length === 0) continue;

    // Check if hypothesis/downsides pair a negation verb near a non-negotiable token
    const sentences = corpus.split(/[.;!?]+/);
    const conflictingSentence = sentences.find((sentence) => {
      const hasToken = tokens.some((tok) => sentence.includes(tok));
      const hasNegation = NEGATION_PATTERNS.some((neg) => sentence.includes(neg));
      return hasToken && hasNegation;
    });

    if (conflictingSentence) {
      violations.push({
        code: "NON_NEGOTIABLE_CONFLICT",
        severity: "hard",
        field: "nonNegotiables",
        message: `Potential conflict detected against non-negotiable invariant "${rule}".`,
        actualValue: "Conflict signal",
        limitValue: rule,
      });
    }
  }

  // 6. Trajectory checkpoint completeness check
  if (draft.checkpoints.length < 2) {
    violations.push({
      code: "MISSING_CHECKPOINTS",
      severity: "warning",
      field: "checkpoints",
      message: "Branch defines fewer than 2 measurable checkpoints for rollback gating.",
      actualValue: `${draft.checkpoints.length} checkpoints`,
      limitValue: ">= 2 checkpoints",
    });
  }

  return violations;
}

export function hasHardViolations(violations: ConstraintViolation[]): boolean {
  return violations.some((v) => v.severity === "hard");
}

export function summarizeConstraintHealth(violations: ConstraintViolation[]): {
  hardCount: number;
  warningCount: number;
  label: string;
} {
  const hardCount = violations.filter((v) => v.severity === "hard").length;
  const warningCount = violations.filter((v) => v.severity === "warning").length;

  if (hardCount > 0) {
    return {
      hardCount,
      warningCount,
      label: `${hardCount} hard violation${hardCount > 1 ? "s" : ""}`,
    };
  }
  if (warningCount > 0) {
    return {
      hardCount,
      warningCount,
      label: `${warningCount} warning${warningCount > 1 ? "s" : ""}`,
    };
  }
  return {
    hardCount: 0,
    warningCount: 0,
    label: "All constraints satisfied",
  };
}

/**
 * Deterministic cross-branch constraint comparator.
 * Compares two selected decision branches against shared guardrails to detect
 * mutually exclusive budget allocations, contradicting time horizons,
 * incompatible risk postures, and non-negotiable invariant conflicts.
 */
export function compareBranchConstraints(
  branchA: DecisionBranch,
  branchB: DecisionBranch,
  constraints: DecisionConstraints
): BranchConstraintComparison {
  const conflicts: CrossBranchConflict[] = [];
  const combinedCostUsd = branchA.estimatedCostUsd + branchB.estimatedCostUsd;
  const horizonSpreadDays = Math.abs(
    branchA.estimatedDays - branchB.estimatedDays
  );
  const reversibilitySpread = Math.abs(
    branchA.reversibilityScore - branchB.reversibilityScore
  );

  if (branchA.id === branchB.id) {
    return {
      branchAId: branchA.id,
      branchBId: branchB.id,
      hasHardConflicts: false,
      hardConflictCount: 0,
      warningConflictCount: 0,
      conflicts: [],
      combinedCostUsd: branchA.estimatedCostUsd,
      horizonSpreadDays: 0,
      reversibilitySpread: 0,
      mergeBlockedReason: null,
    };
  }

  // 1. Individual & mutually exclusive budget allocation conflicts
  if (constraints.budgetCapUsd > 0) {
    const aExceeds = branchA.estimatedCostUsd > constraints.budgetCapUsd;
    const bExceeds = branchB.estimatedCostUsd > constraints.budgetCapUsd;

    if (aExceeds || bExceeds) {
      conflicts.push({
        id: "conflict-individual-budget",
        code: "INDIVIDUAL_BUDGET_BREACH",
        severity: "hard",
        field: "budgetCapUsd",
        title: "Budget Cap Breach Across Compared Branches",
        description: `${aExceeds && bExceeds ? "Both branches exceed" : aExceeds ? `${branchA.name} exceeds` : `${branchB.name} exceeds`} the global ${formatUsd(constraints.budgetCapUsd)} budget cap.`,
        branchAValue: formatUsd(branchA.estimatedCostUsd),
        branchBValue: formatUsd(branchB.estimatedCostUsd),
        limitValue: `<= ${formatUsd(constraints.budgetCapUsd)}`,
        resolutionHint:
          "Raise the global Budget Cap or archive/re-scope the over-budget branch before merging.",
      });
    }

    if (combinedCostUsd > constraints.budgetCapUsd) {
      conflicts.push({
        id: "conflict-mutually-exclusive-budget",
        code: "MUTUALLY_EXCLUSIVE_BUDGET",
        severity: "hard",
        field: "budgetCapUsd",
        title: "Mutually Exclusive Budget Allocation",
        description: `Combined resource allocation (${formatUsd(combinedCostUsd)}) exceeds the ${formatUsd(constraints.budgetCapUsd)} cap by ${formatUsd(combinedCostUsd - constraints.budgetCapUsd)}. These two branches cannot be co-funded or merged together under current capital guardrails.`,
        branchAValue: formatUsd(branchA.estimatedCostUsd),
        branchBValue: formatUsd(branchB.estimatedCostUsd),
        limitValue: `Combined <= ${formatUsd(constraints.budgetCapUsd)}`,
        resolutionHint:
          "Promote only one mutually exclusive path (archive the competing branch) or expand Budget Cap to cover both.",
      });
    }
  }

  // 2. Contradicting time horizons
  if (constraints.timeHorizonDays > 0) {
    const aOverHorizon = branchA.estimatedDays > constraints.timeHorizonDays;
    const bOverHorizon = branchB.estimatedDays > constraints.timeHorizonDays;
    const severeSpreadThreshold = Math.max(
      14,
      Math.round(constraints.timeHorizonDays * 0.45)
    );
    const moderateSpreadThreshold = Math.max(
      7,
      Math.round(constraints.timeHorizonDays * 0.25)
    );

    if (aOverHorizon || bOverHorizon) {
      conflicts.push({
        id: "conflict-horizon-breach",
        code: "CONTRADICTING_TIME_HORIZONS",
        severity: "hard",
        field: "timeHorizonDays",
        title: "Contradicting Time Horizons (Cap Breach)",
        description: `${aOverHorizon && bOverHorizon ? "Both branches breach" : aOverHorizon ? `${branchA.name} breaches` : `${branchB.name} breaches`} the ${constraints.timeHorizonDays}d commitment horizon with a ${horizonSpreadDays}d schedule spread.`,
        branchAValue: `${branchA.estimatedDays}d`,
        branchBValue: `${branchB.estimatedDays}d`,
        limitValue: `<= ${constraints.timeHorizonDays}d`,
        resolutionHint:
          "Extend the Time Horizon constraint or discard the branch exceeding the delivery deadline.",
      });
    } else if (horizonSpreadDays >= severeSpreadThreshold) {
      conflicts.push({
        id: "conflict-horizon-divergence",
        code: "CONTRADICTING_TIME_HORIZONS",
        severity: "hard",
        field: "timeHorizonDays",
        title: "Incompatible Execution Window Divergence",
        description: `Branch timelines diverge by ${horizonSpreadDays} days (>=45% of your ${constraints.timeHorizonDays}d horizon), creating conflicting milestone freeze windows.`,
        branchAValue: `${branchA.estimatedDays}d`,
        branchBValue: `${branchB.estimatedDays}d`,
        limitValue: `Spread < ${severeSpreadThreshold}d`,
        resolutionHint:
          "Reconcile milestone cadence by spawning a child branch or narrowing the compared pair.",
      });
    } else if (horizonSpreadDays >= moderateSpreadThreshold) {
      conflicts.push({
        id: "conflict-horizon-drift",
        code: "CONTRADICTING_TIME_HORIZONS",
        severity: "warning",
        field: "timeHorizonDays",
        title: "Schedule Window Drift",
        description: `Execution windows differ by ${horizonSpreadDays} days; verify downstream dependency cutovers before committing.`,
        branchAValue: `${branchA.estimatedDays}d`,
        branchBValue: `${branchB.estimatedDays}d`,
        limitValue: `<= ${constraints.timeHorizonDays}d`,
        resolutionHint: "Align checkpoint dates prior to final promotion.",
      });
    }
  }

  // 3. Incompatible risk & reversibility posture
  const maxAllowed = MAX_ALLOWED_RISK[constraints.riskTolerance];
  const reversibilityFloor = MIN_REVERSIBILITY_FLOOR[constraints.riskTolerance];
  const aRiskBreach =
    RISK_RANK[branchA.riskLevel] > RISK_RANK[maxAllowed] ||
    branchA.reversibilityScore < reversibilityFloor;
  const bRiskBreach =
    RISK_RANK[branchB.riskLevel] > RISK_RANK[maxAllowed] ||
    branchB.reversibilityScore < reversibilityFloor;
  const riskRankDelta = Math.abs(
    RISK_RANK[branchA.riskLevel] - RISK_RANK[branchB.riskLevel]
  );

  if (aRiskBreach || bRiskBreach || (riskRankDelta >= 2 && reversibilitySpread >= 45)) {
    conflicts.push({
      id: "conflict-risk-posture",
      code: "INCOMPATIBLE_RISK_POSTURE",
      severity: aRiskBreach || bRiskBreach ? "hard" : "warning",
      field: "riskTolerance",
      title: "Incompatible Risk & Reversibility Posture",
      description:
        aRiskBreach || bRiskBreach
          ? `One or more compared branches violate the ${constraints.riskTolerance} ceiling (max ${maxAllowed}, reversibility >= ${reversibilityFloor}/100).`
          : `Branches span opposing commitment doors (reversibility spread ${reversibilitySpread} pts, risk delta ${riskRankDelta} tiers).`,
      branchAValue: `${branchA.riskLevel} · Rev ${branchA.reversibilityScore}/100`,
      branchBValue: `${branchB.riskLevel} · Rev ${branchB.reversibilityScore}/100`,
      limitValue: `<= ${maxAllowed} · Rev >= ${reversibilityFloor}`,
      resolutionHint:
        "Adjust Risk Tolerance or select/fork a branch that preserves acceptable rollback optionality.",
    });
  }

  // 4. Non-negotiable invariant parity conflict
  const aNonNegViolations = branchA.violations.filter(
    (v) => v.code === "NON_NEGOTIABLE_CONFLICT"
  );
  const bNonNegViolations = branchB.violations.filter(
    (v) => v.code === "NON_NEGOTIABLE_CONFLICT"
  );
  if (aNonNegViolations.length > 0 || bNonNegViolations.length > 0) {
    conflicts.push({
      id: "conflict-non-negotiables",
      code: "GUARDRAIL_PARITY_CONFLICT",
      severity: "hard",
      field: "nonNegotiables",
      title: "Non-Negotiable Invariant Conflict",
      description: `Hard invariant breach detected in ${aNonNegViolations.length > 0 && bNonNegViolations.length > 0 ? "both branches" : aNonNegViolations.length > 0 ? branchA.name : branchB.name}.`,
      branchAValue:
        aNonNegViolations.length > 0
          ? `${aNonNegViolations.length} breach(es)`
          : "Compliant",
      branchBValue:
        bNonNegViolations.length > 0
          ? `${bNonNegViolations.length} breach(es)`
          : "Compliant",
      limitValue: "0 invariant breaches",
      resolutionHint:
        "Revise the violating hypothesis or update non-negotiable invariants.",
    });
  }

  const hardConflictCount = conflicts.filter(
    (c) => c.severity === "hard"
  ).length;
  const warningConflictCount = conflicts.filter(
    (c) => c.severity === "warning"
  ).length;
  const hasHardConflicts = hardConflictCount > 0;

  return {
    branchAId: branchA.id,
    branchBId: branchB.id,
    hasHardConflicts,
    hardConflictCount,
    warningConflictCount,
    conflicts,
    combinedCostUsd,
    horizonSpreadDays,
    reversibilitySpread,
    mergeBlockedReason: hasHardConflicts
      ? `${hardConflictCount} hard cross-branch conflict${hardConflictCount > 1 ? "s" : ""} must be resolved before merging.`
      : null,
  };
}


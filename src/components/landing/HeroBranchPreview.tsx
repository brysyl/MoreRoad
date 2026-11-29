import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Cpu,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Play,
} from "lucide-react";
import {
  evaluateBranchConstraints,
  hasHardViolations,
} from "../../engine/constraints.ts";
import { routeDecisionSimulation } from "../../engine/localRouter.ts";
import type {
  CloudGeminiStatus,
  DecisionConstraints,
  ExecutionMode,
  LocalNanoStatus,
} from "../../types/decision.ts";
import type {
  PreviewBranchId,
  PreviewBranchNode,
} from "../../types/landing.ts";

interface HeroBranchPreviewProps {
  nanoStatus: LocalNanoStatus;
  cloudStatus: CloudGeminiStatus;
  hasSavedWorkspace: boolean;
  onEnterApp: () => void;
}

const SANDBOX_CONSTRAINTS: DecisionConstraints = {
  timeHorizonDays: 90,
  budgetCapUsd: 95000,
  riskTolerance: "balanced",
  nonNegotiables: [
    "Preserve 12-month runway floor",
    "Zero irreversible lock-in",
  ],
  redactFinancialFigures: false,
};

const INITIAL_PREVIEW_BRANCHES: Record<PreviewBranchId, PreviewBranchNode> = {
  main: {
    id: "main",
    name: "main",
    commitHash: "9c41a08",
    parentId: null,
    statusLabel: "Baseline Root",
    reversibilityScore: 95,
    constraintPassed: true,
    constraintLabel: "PASSED · All Guardrails Verified",
    constraintDetail: "Within $95,000 cap and 90-day Q3 commitment gate.",
    projected90DayDelta: "+$0 net burn change · 18 mo runway",
    costUsd: 18000,
    timelineDays: 14,
    riskLevel: "low",
    summary:
      "Maintain current single-market cadence while holding $240,000 liquidity reserve untouched.",
    tradeOffHighlight:
      "Preserves full optionality, but misses Q3 enterprise regional compliance window.",
  },
  "feat/aggressive-expansion": {
    id: "feat/aggressive-expansion",
    name: "feat/aggressive-expansion",
    commitHash: "e72f19b",
    parentId: "main",
    statusLabel: "Blocked by Guardrails",
    reversibilityScore: 22,
    constraintPassed: false,
    constraintLabel: "BLOCKED · 4 Hard Violations",
    constraintDetail:
      "Exceeds $95,000 budget cap by $47,000, exceeds 90d horizon by 18d, and breaches reversibility floor.",
    projected90DayDelta: "-$142,000 cash · 11.4 mo runway (-6.6 mo)",
    costUsd: 142000,
    timelineDays: 108,
    riskLevel: "critical",
    summary:
      "Simultaneous 3-region entity setup, upfront annual lease commitments, and 4 dedicated hires without rollback triggers.",
    tradeOffHighlight:
      "One-way door commitment: unwinding signed leases costs 78% of deployed capital.",
  },
  "fix/capital-preservation": {
    id: "fix/capital-preservation",
    name: "fix/capital-preservation",
    commitHash: "4b8d3e1",
    parentId: "main",
    statusLabel: "Eligible for Merge",
    reversibilityScore: 86,
    constraintPassed: true,
    constraintLabel: "PASSED · All Guardrails Verified",
    constraintDetail:
      "Fits $95,000 cap ($64,000 est.) and closes within 58-day execution window.",
    projected90DayDelta: "+$48,000 ARR pipeline · 16.8 mo runway",
    costUsd: 64000,
    timelineDays: 58,
    riskLevel: "moderate",
    summary:
      "Staged partner-led regional pilot using feature-flagged multi-tenant isolation before entity lock-in.",
    tradeOffHighlight:
      "Two-way door: exit triggers at Day 21 and Day 42 cap downside exposure to $19,500.",
  },
};

const ORDERED_PREVIEW_IDS: PreviewBranchId[] = [
  "main",
  "feat/aggressive-expansion",
  "fix/capital-preservation",
];

export function HeroBranchPreview({
  nanoStatus,
  cloudStatus,
  hasSavedWorkspace,
  onEnterApp,
}: HeroBranchPreviewProps) {
  const [branches, setBranches] = useState<
    Record<PreviewBranchId, PreviewBranchNode>
  >(INITIAL_PREVIEW_BRANCHES);
  const [selectedId, setSelectedId] = useState<PreviewBranchId>(
    "fix/capital-preservation"
  );
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [lastLiveRun, setLastLiveRun] = useState<{
    branchId: PreviewBranchId;
    executionMode: ExecutionMode;
    latencyMs: number;
    modelNote: string;
  } | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);

  const activeNode = branches[selectedId];

  // Deterministic guardrail verification evaluated directly from constraints.ts
  const activeViolations = useMemo(() => {
    const draft = {
      estimatedCostUsd: activeNode.costUsd,
      estimatedDays: activeNode.timelineDays,
      riskLevel: activeNode.riskLevel,
      reversibilityScore: activeNode.reversibilityScore,
      summary: activeNode.summary,
      tradeOffs: [
        {
          dimension: "Capital & Reversibility",
          upside: activeNode.projected90DayDelta,
          downside: activeNode.tradeOffHighlight,
          weight: 8,
        },
      ],
      checkpoints: [
        {
          phase: "01. Gate",
          dayOffset: Math.max(7, Math.round(activeNode.timelineDays * 0.35)),
          milestone: "Initial checkpoint",
          successSignal: "Within cap",
          failureTrigger: "Burn breach",
        },
        {
          phase: "02. Promotion",
          dayOffset: activeNode.timelineDays,
          milestone: "Final promotion",
          successSignal: "All guardrails green",
          failureTrigger: "Hard violation",
        },
      ],
    };
    return evaluateBranchConstraints(
      draft,
      activeNode.summary,
      SANDBOX_CONSTRAINTS
    );
  }, [activeNode]);

  const hardViolationsCount = activeViolations.filter(
    (v) => v.severity === "hard"
  ).length;
  const isConstraintPassed = !hasHardViolations(activeViolations);

  const handleSelectBranch = (id: PreviewBranchId) => {
    setEvalError(null);
    setSelectedId(id);
  };

  const handleRunLiveEvaluation = async () => {
    if (
      !nanoStatus.supported &&
      (cloudStatus.status === "error" || cloudStatus.status === "unconfigured")
    ) {
      setEvalError(cloudStatus.reason);
      return;
    }

    evalAbortRef.current?.abort();
    const controller = new AbortController();
    evalAbortRef.current = controller;

    setIsEvaluating(true);
    setEvalError(null);

    try {
      const target = branches[selectedId];
      const result = await routeDecisionSimulation({
        rootTitle: "Q3 Regional Expansion & Treasury Allocation",
        rawScenario:
          "Evaluate expanding into European enterprise accounts with $95,000 cap and 90-day execution horizon. Treasury contact: finance@moreroad.dev.",
        rawParentSummary: branches.main.summary,
        branchName: target.name,
        rawHypothesis: target.summary,
        constraints: SANDBOX_CONSTRAINTS,
        routingPreference: "auto-hybrid",
        signal: controller.signal,
      });

      const computedViolations = evaluateBranchConstraints(
        result.output,
        result.sanitizedHypothesis,
        SANDBOX_CONSTRAINTS
      );
      const passed = !hasHardViolations(computedViolations);
      const hardCount = computedViolations.filter(
        (v) => v.severity === "hard"
      ).length;

      setBranches((prev) => ({
        ...prev,
        [selectedId]: {
          ...prev[selectedId],
          costUsd: result.output.estimatedCostUsd,
          timelineDays: result.output.estimatedDays,
          reversibilityScore: result.output.reversibilityScore,
          riskLevel: result.output.riskLevel,
          summary: result.output.summary,
          tradeOffHighlight:
            result.output.rollbackCostNote ||
            prev[selectedId].tradeOffHighlight,
          constraintPassed: passed,
          statusLabel: passed
            ? selectedId === "main"
              ? "Baseline Root"
              : "Eligible for Merge"
            : "Blocked by Guardrails",
          constraintLabel: passed
            ? "PASSED · All Guardrails Verified"
            : `BLOCKED · ${hardCount} Hard Violation${hardCount > 1 ? "s" : ""}`,
          constraintDetail: passed
            ? `Verified within $${SANDBOX_CONSTRAINTS.budgetCapUsd.toLocaleString("en-US")} cap and ${SANDBOX_CONSTRAINTS.timeHorizonDays}d horizon.`
            : computedViolations.map((v) => v.message).join(" "),
        },
      }));

      setLastLiveRun({
        branchId: selectedId,
        executionMode: result.executionMode,
        latencyMs: result.latencyMs,
        modelNote: result.modelNote,
      });
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : "Live cloud evaluation failed."
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const renderRuntimeBadge = () => {
    if (nanoStatus.supported) {
      return (
        <>
          <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span className="text-emerald-400">
            Runtime: On-Device Gemini Nano (active · {nanoStatus.apiSurface})
          </span>
        </>
      );
    }

    if (cloudStatus.supported && cloudStatus.status === "active") {
      const transportTag =
        cloudStatus.endpointMode === "remote-api"
          ? " · Remote API"
          : cloudStatus.endpointMode === "direct-client"
            ? " · Direct Client"
            : "";
      return (
        <>
          <Cloud className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span className="text-zinc-300">
            Runtime:{" "}
            <span className="text-emerald-400">
              Cloud Gemini Fallback (active · {cloudStatus.modelDisplayName ?? "Gemini 4"} · {cloudStatus.model}
              {transportTag})
            </span>
          </span>
        </>
      );
    }

    if (cloudStatus.status === "checking") {
      return (
        <>
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-cyan-400"
            aria-hidden="true"
          />
          <span className="text-zinc-300">
            Runtime:{" "}
            <span className="text-cyan-400">
              Cloud Gemini Fallback (verifying {cloudStatus.model}...)
            </span>
          </span>
        </>
      );
    }

    if (cloudStatus.status === "unconfigured") {
      return (
        <>
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span className="text-zinc-300">
            Runtime:{" "}
            <span className="text-amber-400">
              Cloud Gemini Fallback (Set GEMINI_API_KEY or VITE_GEMINI_API_KEY)
            </span>
          </span>
        </>
      );
    }

    if (cloudStatus.status === "offline") {
      return (
        <>
          <Cpu className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          <span className="text-zinc-300">
            Runtime:{" "}
            <span className="text-cyan-400">
              {cloudStatus.endpointMode === "remote-api"
                ? "Deterministic Local Engine (Remote API unreachable · Local Mode)"
                : "Deterministic Local Engine (Offline · Set VITE_GEMINI_API_KEY for Cloud)"}
            </span>
          </span>
        </>
      );
    }

    return (
      <>
        <AlertTriangle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
        <span className="text-zinc-300">
          Runtime:{" "}
          <span className="text-red-400">
            Cloud Gemini Fallback (Config Error: {cloudStatus.model || "invalid model"})
          </span>
        </span>
      </>
    );
  };

  return (
    <section
      id="top"
      aria-label="MoreRoad introduction and interactive branch preview"
      className="relative overflow-hidden border-b border-zinc-800"
    >
      {/* Subtle engineering grid & radial depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(6,182,212,0.10),transparent_55%),linear-gradient(to_right,rgba(39,39,42,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(39,39,42,0.22)_1px,transparent_1px)] bg-[size:100%_100%,48px_48px,48px_48px]"
      />

      <div className="relative mx-auto max-w-[1440px] px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        {/* Runtime & Hackathon Telemetry Strip */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4 text-xs text-zinc-400">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono font-semibold text-cyan-400">
              #BuildHybridAI 2026
            </span>
            <span className="text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span>Pre-Commitment Reality Router</span>
            {hasSavedWorkspace && (
              <>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-emerald-400">
                  IndexedDB workspace session ready
                </span>
              </>
            )}
          </div>

          <div
            className="flex items-center gap-2 font-mono text-xs"
            title={nanoStatus.supported ? nanoStatus.reason : cloudStatus.reason}
          >
            {renderRuntimeBadge()}
          </div>
        </div>

        {/* Hero 2-Column Split */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
          {/* Left Copy Column */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <h1 className="font-display text-4xl font-bold tracking-tight text-zinc-100 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08] [text-wrap:balance]">
                Git Branching for High-Stakes Decisions.
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
                Fork real-world paths before committing capital, time, or
                reputation. Sanitize PII locally on-device, simulate second-order
                trajectories in the cloud, and merge only reversible,
                constraint-verified outcomes.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                >
                  <span>Fork Your First Decision</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <a
                  href="#interactive-sandbox"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-medium text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                >
                  <span>Try Interactive Branch Diff</span>
                  <ArrowDown className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-zinc-800 pt-6 text-xs">
              <div>
                <p className="text-zinc-500">Edge Privacy</p>
                <p className="mt-1 font-mono font-semibold text-emerald-400">
                  0 raw PII bytes sent
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Guardrail Engine</p>
                <p className="mt-1 font-mono font-semibold text-zinc-100">
                  100% deterministic TS
                </p>
              </div>
              <div>
                <p className="text-zinc-500">State Persistence</p>
                <p className="mt-1 font-mono font-semibold text-cyan-400">
                  IndexedDB immutable log
                </p>
              </div>
            </div>
          </div>

          {/* Right Interactive Live Branch Preview Widget */}
          <div
            id="interactive-sandbox"
            className="lg:col-span-6 flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/75"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs">
                <GitBranch className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <span className="font-mono font-semibold text-zinc-100">
                  live-branch-sandbox
                </span>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-zinc-400">Click any branch node</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                  Cap: $95,000 · Horizon: 90d
                </span>
                <button
                  type="button"
                  onClick={handleRunLiveEvaluation}
                  disabled={isEvaluating}
                  className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {isEvaluating ? (
                    <Loader2
                      className="h-3 w-3 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Play className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{isEvaluating ? "Evaluating..." : "Run Cloud Eval"}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 p-5 space-y-4">
              {evalError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/40 bg-red-950/35 px-3 py-2 text-xs text-red-200 flex items-center gap-2"
                >
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 text-red-400"
                    aria-hidden="true"
                  />
                  <span>{evalError}</span>
                </div>
              )}

              {/* Clickable Mini-Git Branch Graph */}
              <div
                role="tablist"
                aria-label="Interactive preview decision branches"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {ORDERED_PREVIEW_IDS.map((id) => {
                  const node = branches[id];
                  const isSelected = selectedId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleSelectBranch(id)}
                      className={`rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        isSelected
                          ? "border-cyan-500/70 bg-zinc-950"
                          : "border-zinc-800 bg-zinc-950/50 hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-zinc-100 truncate">
                          <GitCommitHorizontal
                            className={`h-3.5 w-3.5 shrink-0 ${
                              node.constraintPassed
                                ? "text-emerald-400"
                                : "text-amber-400"
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{node.name}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                        <span>{node.commitHash}</span>
                        <span
                          className={
                            node.constraintPassed
                              ? "text-emerald-400"
                              : "text-amber-400"
                          }
                        >
                          Rev {node.reversibilityScore}/100
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Branch Telemetry & Constraint Readout */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 pb-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-cyan-300">
                      {activeNode.name}{" "}
                      <span className="text-zinc-500 font-normal">
                        ({activeNode.commitHash})
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {isConstraintPassed
                        ? selectedId === "main"
                          ? "Baseline Root"
                          : "Eligible for Merge"
                        : "Blocked by Guardrails"}
                      {lastLiveRun?.branchId === selectedId && (
                        <span className="ml-2 font-mono text-cyan-400">
                          · {lastLiveRun.executionMode} ({lastLiveRun.latencyMs}ms)
                        </span>
                      )}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                      isConstraintPassed ? "text-emerald-400" : "text-amber-400"
                    }`}
                  >
                    {isConstraintPassed ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isConstraintPassed
                        ? "PASSED · All Guardrails Verified"
                        : `BLOCKED · ${hardViolationsCount} Hard Violation${hardViolationsCount > 1 ? "s" : ""}`}
                    </span>
                  </span>
                </div>

                {/* Real-time Score & 90-Day Delta Grid */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-zinc-800/90 bg-zinc-900/60 p-3">
                    <p className="text-[11px] text-zinc-500">
                      Reversibility Score
                    </p>
                    <p
                      className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                        activeNode.reversibilityScore >= 60
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      {activeNode.reversibilityScore}/100
                    </p>
                  </div>

                  <div className="rounded-md border border-zinc-800/90 bg-zinc-900/60 p-3">
                    <p className="text-[11px] text-zinc-500">
                      Est. Cost · Horizon
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100">
                      ${activeNode.costUsd.toLocaleString("en-US")} ·{" "}
                      {activeNode.timelineDays}d
                    </p>
                  </div>

                  <div className="rounded-md border border-zinc-800/90 bg-zinc-900/60 p-3">
                    <p className="text-[11px] text-zinc-500">
                      Projected 90-Day Delta
                    </p>
                    <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-cyan-300">
                      {activeNode.projected90DayDelta}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <p className="text-zinc-200 leading-relaxed">
                    {activeNode.summary}
                  </p>
                  <p className="text-zinc-400 leading-relaxed">
                    <span className="font-medium text-zinc-300">
                      Constraint Check:
                    </span>{" "}
                    {isConstraintPassed
                      ? activeNode.constraintDetail
                      : activeViolations.map((v) => v.message).join(" ")}
                  </p>
                  <p className="text-zinc-400 leading-relaxed">
                    <span className="font-medium text-zinc-300">
                      Trade-Off Signal:
                    </span>{" "}
                    {activeNode.tradeOffHighlight}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

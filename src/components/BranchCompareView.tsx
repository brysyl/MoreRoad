import {
  AlertOctagon,
  AlertTriangle,
  Archive,
  CheckCircle2,
  GitCompare,
  Loader2,
  Sparkles,
} from "lucide-react";
import { hasHardViolations } from "../engine/constraints.ts";
import { useDecisionStore } from "../store/DecisionContext.tsx";
import type { DecisionBranch } from "../types/decision.ts";

export function BranchCompareView() {
  const {
    state,
    setComparePair,
    comparisonConstraintAudit,
    getMergeEligibility,
    archiveBranch,
    isComparing,
    compareError,
    comparisonSynthesis,
    runBranchComparisonSynthesis,
    mergeBranch,
  } = useDecisionStore();

  const allBranches = state.branchOrder
    .map((id) => state.branches[id])
    .filter((b): b is DecisionBranch => Boolean(b));

  const [idA, idB] = state.compareBranchIds;
  const branchA = idA ? state.branches[idA] : null;
  const branchB = idB ? state.branches[idB] : null;

  const eligibilityA = branchA ? getMergeEligibility(branchA.id) : null;
  const eligibilityB = branchB ? getMergeEligibility(branchB.id) : null;

  const formatDeltaUsd = (a: number, b: number) => {
    const diff = b - a;
    const prefix = diff > 0 ? "+" : diff < 0 ? "-" : "";
    return `${prefix}$${Math.abs(diff).toLocaleString("en-US")}`;
  };

  const formatDeltaNum = (a: number, b: number, suffix = "") => {
    const diff = b - a;
    const prefix = diff > 0 ? "+" : "";
    return `${prefix}${diff}${suffix}`;
  };

  return (
    <section
      aria-label="Side-by-side branch comparison"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-6 py-4">
        <div className="flex items-center gap-3">
          <GitCompare className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <div>
            <h1 className="font-display text-base font-semibold text-zinc-100">
              Side-by-Side Branch Diff
            </h1>
            <p className="text-xs text-zinc-400">
              Compare cost, horizon, reversibility, and cross-branch hard constraint conflicts before merging.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select Branch A"
            value={idA ?? ""}
            onChange={(e) => setComparePair([e.target.value || null, idB])}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">Select Branch A...</option>
            {allBranches.map((b) => (
              <option key={b.id} value={b.id}>
                A: {b.name} ({b.commitHash})
              </option>
            ))}
          </select>

          <span className="text-xs font-mono text-zinc-500">vs</span>

          <select
            aria-label="Select Branch B"
            value={idB ?? ""}
            onChange={(e) => setComparePair([idA, e.target.value || null])}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">Select Branch B...</option>
            {allBranches.map((b) => (
              <option key={b.id} value={b.id}>
                B: {b.name} ({b.commitHash})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!branchA || !branchB || isComparing}
            onClick={runBranchComparisonSynthesis}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            {isComparing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isComparing ? "Synthesizing Verdict..." : "Synthesize Diff Verdict"}
            </span>
          </button>
        </div>
      </div>

      {/* Cross-Branch Hard Constraint Conflict Guardrail Panel */}
      {branchA && branchB && comparisonConstraintAudit && (
        <div
          role={comparisonConstraintAudit.hasHardConflicts ? "alert" : "status"}
          className={`rounded-xl border p-5 text-xs space-y-3 ${
            comparisonConstraintAudit.hasHardConflicts
              ? "border-red-500/45 bg-red-950/25"
              : comparisonConstraintAudit.warningConflictCount > 0
                ? "border-amber-500/35 bg-amber-950/20"
                : "border-emerald-500/30 bg-emerald-950/15"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {comparisonConstraintAudit.hasHardConflicts ? (
                <AlertOctagon className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
              ) : comparisonConstraintAudit.warningConflictCount > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-100">
                  {comparisonConstraintAudit.hasHardConflicts
                    ? "Merge Prevented: Cross-Branch Hard Constraint Conflicts"
                    : comparisonConstraintAudit.warningConflictCount > 0
                      ? "Cross-Branch Guardrail Warnings"
                      : "Cross-Branch Guardrails Compatible"}
                </h2>
                <p className="text-xs text-zinc-400">
                  Combined Allocation:{" "}
                  <span className="font-mono tabular-nums text-zinc-200">
                    ${comparisonConstraintAudit.combinedCostUsd.toLocaleString("en-US")}
                  </span>{" "}
                  · Schedule Spread:{" "}
                  <span className="font-mono tabular-nums text-zinc-200">
                    {comparisonConstraintAudit.horizonSpreadDays}d
                  </span>{" "}
                  · Reversibility Spread:{" "}
                  <span className="font-mono tabular-nums text-zinc-200">
                    {comparisonConstraintAudit.reversibilitySpread} pts
                  </span>
                </p>
              </div>
            </div>

            {comparisonConstraintAudit.hasHardConflicts && (
              <div className="flex flex-wrap items-center gap-2">
                {branchA.status === "active" && (
                  <button
                    type="button"
                    onClick={() => archiveBranch(branchA.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Archive {branchA.name}</span>
                  </button>
                )}
                {branchB.status === "active" && (
                  <button
                    type="button"
                    onClick={() => archiveBranch(branchB.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Archive {branchB.name}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setComparePair([branchA.id, null])}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
                >
                  Clear Diff Pair
                </button>
              </div>
            )}
          </div>

          {comparisonConstraintAudit.conflicts.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {comparisonConstraintAudit.conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className={`rounded-lg border p-3.5 ${
                    conflict.severity === "hard"
                      ? "border-red-500/35 bg-zinc-950/85 text-red-100"
                      : "border-amber-500/35 bg-zinc-950/85 text-amber-100"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold">
                      {conflict.severity.toUpperCase()} · {conflict.code}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                      Limit: {conflict.limitValue}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-zinc-100">{conflict.title}</p>
                  <p className="mt-1 text-zinc-300 leading-relaxed">
                    {conflict.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-400">
                    <span>
                      A: <span className="text-zinc-200">{conflict.branchAValue}</span>
                    </span>
                    <span>
                      B: <span className="text-zinc-200">{conflict.branchBValue}</span>
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-cyan-300">
                    Resolution: {conflict.resolutionHint}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {compareError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-950/35 px-5 py-3.5 text-xs text-red-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{compareError}</span>
        </div>
      )}

      {comparisonSynthesis && (
        <div className="rounded-xl border border-cyan-500/35 bg-zinc-900 p-5 text-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold text-zinc-100">
                Recommended Path:{" "}
                <span className="font-mono text-emerald-400">
                  {state.branches[comparisonSynthesis.winnerBranchId]?.name ??
                    comparisonSynthesis.winnerBranchId}
                </span>
              </span>
            </div>
            <span className="font-mono text-zinc-400">
              {comparisonSynthesis.executionMode} · {comparisonSynthesis.modelName} ·{" "}
              {comparisonSynthesis.latencyMs}ms
            </span>
          </div>

          <p className="text-zinc-300 leading-relaxed">
            {comparisonSynthesis.verdictSummary}
          </p>

          {comparisonSynthesis.keyDifferentiators.length > 0 && (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {comparisonSynthesis.keyDifferentiators.map((diff, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-zinc-300"
                >
                  {diff}
                </li>
              ))}
            </ul>
          )}

          <p className="text-cyan-300">
            <span className="font-semibold">Next Gate:</span>{" "}
            {comparisonSynthesis.recommendedNextAction}
          </p>
        </div>
      )}

      {!branchA || !branchB ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-6 py-12 text-center text-xs text-zinc-400">
          Select two branches above (or click +Diff on any two nodes in the Decision Tree) to inspect side-by-side metrics and hard constraint conflicts.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 bg-zinc-950 text-zinc-400">
              <tr>
                <th className="px-5 py-3 font-medium">Dimension</th>
                <th className="px-5 py-3 font-medium">
                  Branch A · <span className="font-mono text-zinc-100">{branchA.name}</span>
                </th>
                <th className="px-5 py-3 font-medium">
                  Branch B · <span className="font-mono text-zinc-100">{branchB.name}</span>
                </th>
                <th className="px-5 py-3 font-medium text-right">Delta (B - A)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300">Estimated Cost</td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-zinc-100">
                  ${branchA.estimatedCostUsd.toLocaleString("en-US")}
                </td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-zinc-100">
                  ${branchB.estimatedCostUsd.toLocaleString("en-US")}
                </td>
                <td className="px-5 py-3.5 text-right font-mono tabular-nums text-zinc-300">
                  {formatDeltaUsd(branchA.estimatedCostUsd, branchB.estimatedCostUsd)}
                </td>
              </tr>

              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300">Execution Window</td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-zinc-100">
                  {branchA.estimatedDays}d
                </td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-zinc-100">
                  {branchB.estimatedDays}d
                </td>
                <td className="px-5 py-3.5 text-right font-mono tabular-nums text-zinc-300">
                  {formatDeltaNum(branchA.estimatedDays, branchB.estimatedDays, "d")}
                </td>
              </tr>

              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300">
                  Reversibility Score
                </td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-emerald-400">
                  {branchA.reversibilityScore}/100
                </td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-emerald-400">
                  {branchB.reversibilityScore}/100
                </td>
                <td className="px-5 py-3.5 text-right font-mono tabular-nums text-zinc-300">
                  {formatDeltaNum(branchA.reversibilityScore, branchB.reversibilityScore)}
                </td>
              </tr>

              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300">Confidence Weight</td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-cyan-300">
                  {branchA.confidenceScore}%
                </td>
                <td className="px-5 py-3.5 font-mono tabular-nums text-cyan-300">
                  {branchB.confidenceScore}%
                </td>
                <td className="px-5 py-3.5 text-right font-mono tabular-nums text-zinc-300">
                  {formatDeltaNum(branchA.confidenceScore, branchB.confidenceScore, "%")}
                </td>
              </tr>

              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300">
                  Deterministic Guardrails
                </td>
                <td className="px-5 py-3.5">
                  {hasHardViolations(branchA.violations) ? (
                    <span className="inline-flex items-center gap-1.5 text-red-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {branchA.violations.filter((v) => v.severity === "hard").length}{" "}
                        hard violation(s)
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Passed</span>
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  {hasHardViolations(branchB.violations) ? (
                    <span className="inline-flex items-center gap-1.5 text-red-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {branchB.violations.filter((v) => v.severity === "hard").length}{" "}
                        hard violation(s)
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Passed</span>
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right font-mono text-zinc-400">
                  {branchB.violations.length - branchA.violations.length} total issues
                </td>
              </tr>

              <tr>
                <td className="px-5 py-3.5 font-medium text-zinc-300 align-top">
                  Summary &amp; Merge Gate
                </td>
                <td className="px-5 py-3.5 text-zinc-300 align-top space-y-3">
                  <p className="leading-relaxed">{branchA.summary}</p>
                  {branchA.status === "active" && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!eligibilityA?.eligible}
                        onClick={() =>
                          mergeBranch(
                            branchA.id,
                            `Merged ${branchA.name} after diff vs ${branchB.name}`
                          )
                        }
                        className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-40"
                      >
                        {eligibilityA?.eligible
                          ? `Promote ${branchA.name}`
                          : `Merge Blocked (${branchA.name})`}
                      </button>
                      {!eligibilityA?.eligible && eligibilityA?.reasons[0] && (
                        <p className="text-[11px] text-red-300">
                          {eligibilityA.reasons[0]}
                        </p>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-5 py-3.5 text-zinc-300 align-top space-y-3">
                  <p className="leading-relaxed">{branchB.summary}</p>
                  {branchB.status === "active" && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!eligibilityB?.eligible}
                        onClick={() =>
                          mergeBranch(
                            branchB.id,
                            `Merged ${branchB.name} after diff vs ${branchA.name}`
                          )
                        }
                        className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-40"
                      >
                        {eligibilityB?.eligible
                          ? `Promote ${branchB.name}`
                          : `Merge Blocked (${branchB.name})`}
                      </button>
                      {!eligibilityB?.eligible && eligibilityB?.reasons[0] && (
                        <p className="text-[11px] text-red-300">
                          {eligibilityB.reasons[0]}
                        </p>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-5 py-3.5" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

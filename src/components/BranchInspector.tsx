import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Archive,
  CheckCircle2,
  GitBranchPlus,
  GitMerge,
} from "lucide-react";
import { useDecisionStore } from "../store/DecisionContext.tsx";

interface BranchInspectorProps {
  onSpawnChild: (parentId: string) => void;
}

export function BranchInspector({ onSpawnChild }: BranchInspectorProps) {
  const { state, getMergeEligibility, mergeBranch, archiveBranch } =
    useDecisionStore();
  const branch = state.branches[state.activeBranchId];
  const [mergeMessage, setMergeMessage] = useState("");
  const [mergeFeedback, setMergeFeedback] = useState<string | null>(null);

  if (!branch) {
    return (
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-xs text-zinc-400">
        Select a branch in the decision tree to inspect its trajectory and guardrails.
      </section>
    );
  }

  const canMerge = branch.status === "active";
  const eligibility = getMergeEligibility(branch.id);

  const handleMerge = () => {
    setMergeFeedback(null);
    const result = mergeBranch(
      branch.id,
      mergeMessage.trim() || `Promote ${branch.name} (${branch.commitHash}) to main`
    );
    if (!result.ok && result.error) {
      setMergeFeedback(result.error);
      return;
    }
    setMergeMessage("");
  };

  return (
    <section
      aria-label="Active branch inspector"
      className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-mono text-zinc-500">{branch.commitHash}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-cyan-400">{branch.executionMode}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{branch.latencyMs}ms</span>
          </div>
          <h2 className="mt-1 font-display text-base font-semibold text-zinc-100 truncate">
            {branch.name}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {branch.status !== "archived" && (
            <button
              type="button"
              onClick={() => onSpawnChild(branch.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors whitespace-nowrap shrink-0"
            >
              <GitBranchPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fork</span>
            </button>
          )}
          {branch.status === "active" && (
            <button
              type="button"
              onClick={() => archiveBranch(branch.id)}
              title="Archive branch"
              aria-label={`Archive ${branch.name}`}
              className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5 p-5 text-xs">
        <div>
          <p className="font-medium text-zinc-400 mb-1">Hypothesis</p>
          <p className="text-zinc-200 leading-relaxed">{branch.hypothesis}</p>
        </div>

        {/* Quantitative Metrics Strip */}
        <div className="grid grid-cols-4 divide-x divide-zinc-800 rounded-lg border border-zinc-800 bg-zinc-950">
          <div className="p-3">
            <p className="text-[11px] text-zinc-500">Est. Cost</p>
            <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100">
              ${branch.estimatedCostUsd.toLocaleString("en-US")}
            </p>
          </div>
          <div className="p-3">
            <p className="text-[11px] text-zinc-500">Timeline</p>
            <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100">
              {branch.estimatedDays}d
            </p>
          </div>
          <div className="p-3">
            <p className="text-[11px] text-zinc-500">Reversible</p>
            <p
              className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                branch.reversibilityScore >= 60
                  ? "text-emerald-400"
                  : branch.reversibilityScore >= 35
                    ? "text-amber-400"
                    : "text-red-400"
              }`}
            >
              {branch.reversibilityScore}/100
            </p>
          </div>
          <div className="p-3">
            <p className="text-[11px] text-zinc-500">Risk Profile</p>
            <p
              className={`mt-1 font-mono text-sm font-semibold capitalize ${
                branch.riskLevel === "low"
                  ? "text-emerald-400"
                  : branch.riskLevel === "moderate"
                    ? "text-cyan-300"
                    : branch.riskLevel === "high"
                      ? "text-amber-400"
                      : "text-red-400"
              }`}
            >
              {branch.riskLevel}
            </p>
          </div>
        </div>

        <div>
          <p className="font-medium text-zinc-400 mb-1">Simulation Assessment</p>
          <p className="text-zinc-300 leading-relaxed">{branch.summary}</p>
          <p className="mt-2 text-zinc-400">
            <span className="font-medium text-zinc-300">Rollback Blast Radius:</span>{" "}
            {branch.rollbackCostNote}
          </p>
        </div>

        {/* Deterministic Constraint Guardrail Audit */}
        <div className="border-t border-zinc-800 pt-4">
          <h3 className="font-medium text-zinc-200 mb-2.5">
            Deterministic Guardrail Audit
          </h3>
          {branch.violations.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3 py-2.5 text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Zero hard violations or warnings against active budget, horizon, risk, and invariant rules.
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {branch.violations.map((v, i) => (
                <div
                  key={`${v.code}-${i}`}
                  className={`rounded-lg border px-3 py-2.5 ${
                    v.severity === "hard"
                      ? "border-red-500/40 bg-red-950/30 text-red-200"
                      : "border-amber-500/35 bg-amber-950/25 text-amber-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold">
                      {v.severity === "hard" ? (
                        <AlertOctagon className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      )}
                      <span>
                        {v.severity.toUpperCase()} · {v.code}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px]">
                      {v.actualValue} vs {v.limitValue}
                    </span>
                  </div>
                  <p className="mt-1 text-xs opacity-90">{v.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Trade-off Matrix */}
        {branch.tradeOffs.length > 0 && (
          <div className="border-t border-zinc-800 pt-4">
            <h3 className="font-medium text-zinc-200 mb-2.5">Trade-Off Matrix</h3>
            <div className="overflow-hidden rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-950 text-zinc-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Dimension</th>
                    <th className="px-3 py-2 font-medium">Upside</th>
                    <th className="px-3 py-2 font-medium">Downside</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 bg-zinc-900">
                  {branch.tradeOffs.map((t, idx) => (
                    <tr key={`${t.dimension}-${idx}`}>
                      <td className="px-3 py-2 font-medium text-zinc-200 align-top">
                        {t.dimension}
                        <span className="block font-mono text-[10px] text-zinc-500 tabular-nums">
                          wt {t.weight}/10
                        </span>
                      </td>
                      <td className="px-3 py-2 text-emerald-300/90 align-top">
                        {t.upside}
                      </td>
                      <td className="px-3 py-2 text-amber-300/90 align-top">
                        {t.downside}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Trajectory Checkpoints */}
        {branch.checkpoints.length > 0 && (
          <div className="border-t border-zinc-800 pt-4">
            <h3 className="font-medium text-zinc-200 mb-2.5">
              Trajectory Checkpoints
            </h3>
            <ol className="space-y-2.5">
              {branch.checkpoints.map((cp, idx) => (
                <li
                  key={`${cp.phase}-${idx}`}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">{cp.phase}</span>
                    <span className="font-mono tabular-nums text-cyan-400">
                      Day {cp.dayOffset}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-300">{cp.milestone}</p>
                  <div className="mt-2 grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
                    <p className="text-emerald-400">Pass: {cp.successSignal}</p>
                    <p className="text-red-400">Abort: {cp.failureTrigger}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Merge / Promote Gate */}
        {canMerge && (
          <div className="border-t border-zinc-800 pt-4 space-y-3">
            <h3 className="font-medium text-zinc-200">
              Promote &amp; Merge into Main
            </h3>

            {!eligibility.eligible && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-950/30 p-3 space-y-1.5 text-red-200"
              >
                <p className="font-semibold text-red-100 flex items-center gap-1.5">
                  <AlertOctagon className="h-3.5 w-3.5 text-red-400 shrink-0" aria-hidden="true" />
                  <span>Merge Prevented Until Discrepancies Are Resolved</span>
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[11px] text-red-200/90">
                  {eligibility.reasons.map((reason, i) => (
                    <li key={i}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}

            {mergeFeedback && (
              <p role="alert" className="text-xs text-red-400">
                {mergeFeedback}
              </p>
            )}

            <input
              type="text"
              value={mergeMessage}
              onChange={(e) => setMergeMessage(e.target.value)}
              placeholder={`Commit message: Promote ${branch.name} to main`}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />

            <button
              type="button"
              onClick={handleMerge}
              disabled={!eligibility.eligible}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-40"
            >
              <GitMerge className="h-4 w-4" aria-hidden="true" />
              <span>
                {eligibility.eligible
                  ? "Merge Branch to Main"
                  : "Resolve Discrepancies to Unlock Merge"}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

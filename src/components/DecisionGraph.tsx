import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  GitBranchPlus,
  GitMerge,
  Archive,
} from "lucide-react";
import { summarizeConstraintHealth } from "../engine/constraints.ts";
import { useDecisionStore } from "../store/DecisionContext.tsx";
import type { DecisionBranch } from "../types/decision.ts";

interface DecisionGraphProps {
  onSpawnFromBranch: (parentId: string) => void;
  onOpenCompare: () => void;
}

export function DecisionGraph({
  onSpawnFromBranch,
  onOpenCompare,
}: DecisionGraphProps) {
  const { state, selectBranch, setComparePair, comparisonConstraintAudit } =
    useDecisionStore();
  const branches = state.branchOrder
    .map((id) => state.branches[id])
    .filter((b): b is DecisionBranch => Boolean(b));

  const [compareA, compareB] = state.compareBranchIds;

  const toggleCompareSlot = (branchId: string) => {
    if (compareA === branchId) {
      setComparePair([compareB, null]);
      return;
    }
    if (compareB === branchId) {
      setComparePair([compareA, null]);
      return;
    }
    if (!compareA) {
      setComparePair([branchId, compareB]);
      return;
    }
    setComparePair([compareA, branchId]);
  };

  // Compute DAG lane coordinates for SVG commit graph
  const nodeSpacingY = 82;
  const svgHeight = Math.max(220, branches.length * nodeSpacingY + 32);

  const branchIndexMap = new Map<string, number>();
  branches.forEach((b, idx) => branchIndexMap.set(b.id, idx));

  const getLaneX = (b: DecisionBranch, idx: number): number => {
    if (b.status === "main") return 28;
    if (b.status === "merged") return 56;
    return idx % 2 === 0 ? 72 : 96;
  };

  return (
    <section
      aria-label="Decision branch graph"
      className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-100">
            Decision Tree &amp; Branch Graph
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Select a commit node to inspect or assign A / B for side-by-side diff.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCompare}
          disabled={!compareA || !compareB}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            comparisonConstraintAudit?.hasHardConflicts
              ? "border-red-500/45 bg-red-950/40 text-red-200 hover:bg-red-950/60"
              : "border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
          }`}
        >
          {comparisonConstraintAudit?.hasHardConflicts
            ? `Inspect ${comparisonConstraintAudit.hardConflictCount} Conflict${comparisonConstraintAudit.hardConflictCount > 1 ? "s" : ""}`
            : `Diff Selected (${compareA && compareB ? "2/2" : "Select 2"})`}
        </button>
      </div>

      <div className="relative p-4 space-y-2">
        <div className="flex gap-3">
          {/* Git DAG SVG Rail */}
          <svg
            width="116"
            height={svgHeight}
            aria-hidden="true"
            className="hidden sm:block shrink-0 select-none"
          >
            {/* Main vertical trunk */}
            <line
              x1="28"
              y1="36"
              x2="28"
              y2={Math.max(36, (branches.length - 1) * nodeSpacingY + 36)}
              stroke="#27272a"
              strokeWidth="2"
            />

            {branches.map((branch, idx) => {
              const cx = getLaneX(branch, idx);
              const cy = idx * nodeSpacingY + 36;
              const parentIdx = branch.parentId
                ? branchIndexMap.get(branch.parentId) ?? 0
                : 0;
              const parentBranch = branches[parentIdx];
              const px = parentBranch ? getLaneX(parentBranch, parentIdx) : 28;
              const py = parentIdx * nodeSpacingY + 36;

              const isSelected = branch.id === state.activeBranchId;
              const hasHard = branch.violations.some((v) => v.severity === "hard");

              const strokeColor =
                branch.status === "main"
                  ? "#06b6d4"
                  : branch.status === "merged"
                    ? "#10b981"
                    : hasHard
                      ? "#f59e0b"
                      : "#38bdf8";

              return (
                <g key={branch.id}>
                  {branch.parentId && (
                    <path
                      d={`M ${px} ${py} C ${px} ${py + 36}, ${cx} ${cy - 36}, ${cx} ${cy}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeOpacity={branch.status === "archived" ? 0.3 : 0.65}
                      strokeWidth="2"
                    />
                  )}
                  {branch.status === "merged" && (
                    <path
                      d={`M ${cx} ${cy} C ${cx} ${cy + 20}, 28 ${cy + 20}, 28 ${cy + 36}`}
                      fill="none"
                      stroke="#10b981"
                      strokeDasharray="3 3"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 7 : 5}
                    fill={isSelected ? strokeColor : "#09090b"}
                    stroke={strokeColor}
                    strokeWidth="2.5"
                  />
                </g>
              );
            })}
          </svg>

          {/* Commit Node List */}
          <div className="flex-1 space-y-2.5 min-w-0">
            {branches.map((branch) => {
              const isSelected = branch.id === state.activeBranchId;
              const health = summarizeConstraintHealth(branch.violations);
              const isCompareA = compareA === branch.id;
              const isCompareB = compareB === branch.id;

              return (
                <div
                  key={branch.id}
                  onClick={() => selectBranch(branch.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectBranch(branch.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`group rounded-lg border p-3.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    isSelected
                      ? "border-cyan-500/70 bg-zinc-950"
                      : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-950"
                  } ${branch.status === "archived" ? "opacity-55" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {branch.status === "merged" ? (
                          <GitMerge
                            className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : branch.status === "archived" ? (
                          <Archive
                            className="h-3.5 w-3.5 shrink-0 text-zinc-500"
                            aria-hidden="true"
                          />
                        ) : (
                          <GitBranch
                            className="h-3.5 w-3.5 shrink-0 text-cyan-400"
                            aria-hidden="true"
                          />
                        )}
                        <span className="font-mono text-xs font-semibold text-zinc-100 truncate">
                          {branch.name}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                        <span className="font-mono text-zinc-500">
                          {branch.commitHash}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          ${branch.estimatedCostUsd.toLocaleString("en-US")}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {branch.estimatedDays}d
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Rev {branch.reversibilityScore}/100
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCompareSlot(branch.id)}
                        className={`rounded px-2 py-1 text-[11px] font-mono font-medium transition-colors ${
                          isCompareA || isCompareB
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                            : "bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200"
                        }`}
                        title="Assign branch to Compare Diff"
                      >
                        {isCompareA ? "Diff A" : isCompareB ? "Diff B" : "+Diff"}
                      </button>

                      {branch.status !== "archived" && (
                        <button
                          type="button"
                          onClick={() => onSpawnFromBranch(branch.id)}
                          aria-label={`Spawn child branch from ${branch.name}`}
                          className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:border-zinc-700 hover:text-cyan-300 transition-colors"
                        >
                          <GitBranchPlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5">
                      {health.hardCount > 0 ? (
                        <>
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-amber-400"
                            aria-hidden="true"
                          />
                          <span className="text-amber-300 font-medium">
                            {health.label}
                          </span>
                        </>
                      ) : health.warningCount > 0 ? (
                        <>
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-amber-400"
                            aria-hidden="true"
                          />
                          <span className="text-amber-200">{health.label}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-emerald-400"
                            aria-hidden="true"
                          />
                          <span className="text-emerald-400">
                            Constraints nominal
                          </span>
                        </>
                      )}
                    </span>

                    <span className="font-mono text-zinc-500">
                      {branch.status === "main"
                        ? "ROOT MAIN"
                        : branch.status === "merged"
                          ? "MERGED"
                          : branch.executionMode}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

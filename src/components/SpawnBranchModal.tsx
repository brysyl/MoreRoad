import React, { useEffect, useState } from "react";
import { AlertTriangle, GitBranchPlus, Loader2, ShieldAlert, X } from "lucide-react";
import { sanitizeTextLocally } from "../engine/piiSanitizer.ts";
import { useDecisionStore } from "../store/DecisionContext.tsx";

interface SpawnBranchModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultParentId?: string;
  initialBranchName?: string;
  initialHypothesis?: string;
}

export function SpawnBranchModal({
  isOpen,
  onClose,
  defaultParentId,
  initialBranchName = "",
  initialHypothesis = "",
}: SpawnBranchModalProps) {
  const {
    state,
    isSimulating,
    simError,
    clearSimError,
    abortSimulation,
    spawnAndSimulateBranch,
  } = useDecisionStore();

  const [parentId, setParentId] = useState(
    defaultParentId ?? state.activeBranchId
  );
  const [branchName, setBranchName] = useState(initialBranchName);
  const [hypothesis, setHypothesis] = useState(initialHypothesis);

  useEffect(() => {
    if (isOpen) {
      setParentId(defaultParentId ?? state.activeBranchId);
      setBranchName(initialBranchName);
      setHypothesis(initialHypothesis);
      clearSimError();
    }
  }, [
    isOpen,
    defaultParentId,
    initialBranchName,
    initialHypothesis,
    state.activeBranchId,
    clearSimError,
  ]);

  if (!isOpen) return null;

  const livePiiPreview = sanitizeTextLocally(hypothesis, {
    redactFinancialFigures: state.constraints.redactFinancialFigures,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await spawnAndSimulateBranch({
      parentId,
      name: branchName,
      hypothesis,
    });
    if (ok) {
      setBranchName("");
      setHypothesis("");
      onClose();
    }
  };

  const handleOfflineBaselineFallback = async () => {
    const ok = await spawnAndSimulateBranch({
      parentId,
      name: branchName,
      hypothesis,
      forceRouting: "deterministic-only",
    });
    if (ok) {
      setBranchName("");
      setHypothesis("");
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spawn-branch-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <GitBranchPlus className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h2
              id="spawn-branch-title"
              className="font-display text-base font-semibold text-zinc-100"
            >
              Spawn &amp; Simulate Decision Branch
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isSimulating) abortSimulation();
              onClose();
            }}
            aria-label="Close spawn branch dialog"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 text-sm">
          {simError && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-950/40 p-3.5 text-xs text-red-200 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-red-400 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-red-100">
                    Simulation Error ({simError.code})
                  </p>
                  <p className="mt-0.5 text-red-200/90">{simError.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-6">
                <button
                  type="button"
                  disabled={isSimulating || !branchName.trim() || !hypothesis.trim()}
                  onClick={handleOfflineBaselineFallback}
                  className="rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors disabled:opacity-50"
                >
                  Run Deterministic Offline Baseline
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="spawn-parent-select"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Base Commit / Parent Branch
              </label>
              <select
                id="spawn-parent-select"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                disabled={isSimulating}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 focus:border-cyan-500 focus:outline-none"
              >
                {state.branchOrder.map((id) => {
                  const b = state.branches[id];
                  if (!b || b.status === "archived") return null;
                  return (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.commitHash})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label
                htmlFor="spawn-branch-name"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Branch Name
              </label>
              <input
                id="spawn-branch-name"
                type="text"
                required
                disabled={isSimulating}
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="feat/shadow-region-pilot"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="spawn-hypothesis"
                className="block text-xs font-medium text-zinc-300"
              >
                Decision Hypothesis &amp; Execution Strategy
              </label>
              {livePiiPreview.totalRedacted > 0 && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-mono">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {livePiiPreview.totalRedacted} PII item
                    {livePiiPreview.totalRedacted > 1 ? "s" : ""} will be redacted locally
                  </span>
                </span>
              )}
            </div>
            <textarea
              id="spawn-hypothesis"
              rows={4}
              required
              disabled={isSimulating}
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="Describe the proposed architecture, rollout sequence, vendor trade-offs, or reversibility mechanism..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-400 flex items-center justify-between">
            <span>
              Active Route:{" "}
              <span className="font-mono text-cyan-300">
                {state.telemetry.routingPreference}
              </span>
            </span>
            <span className="font-mono text-zinc-500">
              Guardrails: {state.constraints.timeHorizonDays}d · $
              {state.constraints.budgetCapUsd.toLocaleString("en-US")}
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {isSimulating ? (
              <button
                type="button"
                onClick={abortSimulation}
                className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-900/50 transition-colors"
              >
                Abort Run
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
              >
                Cancel
              </button>
            )}

            <button
              type="submit"
              disabled={isSimulating || !branchName.trim() || !hypothesis.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors disabled:opacity-50"
            >
              {isSimulating && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {isSimulating ? "Simulating Trajectory..." : "Simulate & Branch"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

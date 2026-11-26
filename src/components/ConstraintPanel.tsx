import React, { useEffect, useState } from "react";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { sanitizeTextLocally } from "../engine/piiSanitizer.ts";
import { useDecisionStore } from "../store/DecisionContext.tsx";
import type { RiskTolerance } from "../types/decision.ts";

export function ConstraintPanel() {
  const { state, updateScenarioAndConstraints } = useDecisionStore();
  const activeBranch = state.branches[state.activeBranchId];

  const [rootTitle, setRootTitle] = useState(state.rootTitle);
  const [scenario, setScenario] = useState(state.scenario);
  const [timeHorizonDays, setTimeHorizonDays] = useState(
    state.constraints.timeHorizonDays
  );
  const [budgetCapUsd, setBudgetCapUsd] = useState(
    state.constraints.budgetCapUsd
  );
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>(
    state.constraints.riskTolerance
  );
  const [nonNegotiables, setNonNegotiables] = useState<string[]>(
    state.constraints.nonNegotiables
  );
  const [redactFinancialFigures, setRedactFinancialFigures] = useState(
    state.constraints.redactFinancialFigures
  );
  const [newRule, setNewRule] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setRootTitle(state.rootTitle);
    setScenario(state.scenario);
    setTimeHorizonDays(state.constraints.timeHorizonDays);
    setBudgetCapUsd(state.constraints.budgetCapUsd);
    setRiskTolerance(state.constraints.riskTolerance);
    setNonNegotiables(state.constraints.nonNegotiables);
    setRedactFinancialFigures(state.constraints.redactFinancialFigures);
  }, [state.projectId, state.rootTitle, state.scenario, state.constraints]);

  const piiCheck = sanitizeTextLocally(scenario, { redactFinancialFigures });

  const isDirty =
    rootTitle !== state.rootTitle ||
    scenario !== state.scenario ||
    timeHorizonDays !== state.constraints.timeHorizonDays ||
    budgetCapUsd !== state.constraints.budgetCapUsd ||
    riskTolerance !== state.constraints.riskTolerance ||
    redactFinancialFigures !== state.constraints.redactFinancialFigures ||
    JSON.stringify(nonNegotiables) !==
      JSON.stringify(state.constraints.nonNegotiables);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    updateScenarioAndConstraints({
      rootTitle: rootTitle.trim() || state.rootTitle,
      scenario,
      constraints: {
        timeHorizonDays: Math.max(1, timeHorizonDays),
        budgetCapUsd: Math.max(0, budgetCapUsd),
        riskTolerance,
        nonNegotiables,
        redactFinancialFigures,
      },
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleAddRule = () => {
    const trimmed = newRule.trim();
    if (!trimmed) return;
    setNonNegotiables((prev) => [...prev, trimmed]);
    setNewRule("");
  };

  const handleRemoveRule = (index: number) => {
    setNonNegotiables((prev) => prev.filter((_, i) => i !== index));
  };

  const reversibilityPct = activeBranch?.reversibilityScore ?? 0;
  const confidencePct = activeBranch?.confidenceScore ?? 0;

  return (
    <aside
      aria-label="Constraint and trajectory configuration"
      className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900"
    >
      <div className="border-b border-zinc-800 px-5 py-4">
        <h2 className="font-display text-sm font-semibold text-zinc-100">
          Scenario &amp; Deterministic Guardrails
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Hard math and invariant checks execute deterministically across all branches.
        </p>
      </div>

      <form onSubmit={handleApply} className="space-y-5 p-5 text-xs">
        <div>
          <label
            htmlFor="root-title-input"
            className="block font-medium text-zinc-300 mb-1.5"
          >
            Decision Root Title
          </label>
          <input
            id="root-title-input"
            type="text"
            value={rootTitle}
            onChange={(e) => setRootTitle(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="scenario-textarea"
              className="font-medium text-zinc-300"
            >
              Scenario Context
            </label>
            <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                {piiCheck.totalRedacted} PII masked
              </span>
            </span>
          </div>
          <textarea
            id="scenario-textarea"
            rows={4}
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs leading-relaxed text-zinc-100 focus:border-cyan-500 focus:outline-none"
          />
          <label className="mt-2 flex items-center gap-2 text-zinc-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={redactFinancialFigures}
              onChange={(e) => setRedactFinancialFigures(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 accent-cyan-500"
            />
            <span>Redact currency/financial figures before cloud routing</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-zinc-800 pt-4">
          <div>
            <label
              htmlFor="constraint-horizon"
              className="block font-medium text-zinc-300 mb-1.5"
            >
              Time Horizon (Days)
            </label>
            <input
              id="constraint-horizon"
              type="number"
              min={1}
              max={3650}
              value={timeHorizonDays}
              onChange={(e) => setTimeHorizonDays(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono tabular-nums text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="constraint-budget"
              className="block font-medium text-zinc-300 mb-1.5"
            >
              Budget Cap (USD)
            </label>
            <input
              id="constraint-budget"
              type="number"
              min={0}
              step={500}
              value={budgetCapUsd}
              onChange={(e) => setBudgetCapUsd(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono tabular-nums text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block font-medium text-zinc-300 mb-1.5">
            Risk Tolerance Ceiling
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            {(["conservative", "balanced", "aggressive"] as RiskTolerance[]).map(
              (tol) => (
                <button
                  key={tol}
                  type="button"
                  onClick={() => setRiskTolerance(tol)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium capitalize transition-colors ${
                    riskTolerance === tol
                      ? "bg-zinc-800 text-cyan-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tol}
                </button>
              )
            )}
          </div>
        </div>

        <div>
          <span className="block font-medium text-zinc-300 mb-1.5">
            Non-Negotiable Invariants
          </span>
          <ul className="space-y-1.5 mb-2">
            {nonNegotiables.map((rule, idx) => (
              <li
                key={`${rule}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-zinc-300"
              >
                <span className="truncate">{rule}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveRule(idx)}
                  aria-label={`Remove non-negotiable ${rule}`}
                  className="text-zinc-500 hover:text-red-400 transition-colors shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          <div className="flex gap-2">
            <input
              type="text"
              value={newRule}
              onChange={(e) => setNewRule(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddRule();
                }
              }}
              placeholder="Add invariant rule..."
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddRule}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={!isDirty}
          className="w-full rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 transition-colors disabled:opacity-45"
        >
          {savedNotice
            ? "Guardrails Re-evaluated Across Tree"
            : isDirty
              ? "Apply & Re-evaluate Constraints"
              : "Guardrails Synced"}
        </button>
      </form>

      {activeBranch && (
        <div className="border-t border-zinc-800 px-5 py-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-300">
              Active Branch Trajectory Readout
            </span>
            <span className="font-mono text-zinc-400">{activeBranch.name}</span>
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-400">Reversibility (Two-Way Door)</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {reversibilityPct}/100
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-950">
                <div
                  className={`h-full transition-all duration-200 ${
                    reversibilityPct >= 60
                      ? "bg-emerald-500"
                      : reversibilityPct >= 35
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                  style={{ width: `${reversibilityPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-400">Model Confidence Weight</span>
                <span className="font-mono tabular-nums text-cyan-400">
                  {confidencePct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-950">
                <div
                  className="h-full bg-cyan-500 transition-all duration-200"
                  style={{ width: `${confidencePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

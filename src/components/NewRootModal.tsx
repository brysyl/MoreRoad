import React, { useState } from "react";
import { FolderPlus, X } from "lucide-react";
import { useDecisionStore } from "../store/DecisionContext.tsx";
import type { RiskTolerance } from "../types/decision.ts";

interface NewRootModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NewRootModal({ isOpen, onClose }: NewRootModalProps) {
  const { createNewRootDecision } = useDecisionStore();
  const [rootTitle, setRootTitle] = useState("");
  const [scenario, setScenario] = useState("");
  const [timeHorizonDays, setTimeHorizonDays] = useState(90);
  const [budgetCapUsd, setBudgetCapUsd] = useState(50000);
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>("balanced");
  const [nonNegotiableInput, setNonNegotiableInput] = useState(
    "Zero customer data loss, Maintain uptime SLA"
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rootTitle.trim() || !scenario.trim()) return;
    const nonNegotiables = nonNegotiableInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    createNewRootDecision({
      rootTitle: rootTitle.trim(),
      scenario: scenario.trim(),
      constraints: {
        timeHorizonDays: Math.max(1, timeHorizonDays),
        budgetCapUsd: Math.max(0, budgetCapUsd),
        riskTolerance,
        nonNegotiables,
        redactFinancialFigures: false,
      },
    });
    setRootTitle("");
    setScenario("");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-root-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h2
              id="new-root-title"
              className="font-display text-base font-semibold text-zinc-100"
            >
              Initialize New Decision Tree
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new decision dialog"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 text-sm">
          <div>
            <label
              htmlFor="new-root-name"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Decision Title
            </label>
            <input
              id="new-root-name"
              type="text"
              required
              value={rootTitle}
              onChange={(e) => setRootTitle(e.target.value)}
              placeholder="e.g. Series A Pricing Tier Restructure"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="new-root-scenario"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Baseline Scenario &amp; Context
            </label>
            <textarea
              id="new-root-scenario"
              rows={3}
              required
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              placeholder="Describe constraints, stakeholders, and current state. Any PII (emails, phones, API keys) will be redacted locally before cloud inference."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-root-horizon"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Time Horizon (Days)
              </label>
              <input
                id="new-root-horizon"
                type="number"
                min={1}
                max={3650}
                value={timeHorizonDays}
                onChange={(e) => setTimeHorizonDays(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs tabular-nums text-zinc-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-root-budget"
                className="block text-xs font-medium text-zinc-300 mb-1.5"
              >
                Budget Cap (USD)
              </label>
              <input
                id="new-root-budget"
                type="number"
                min={0}
                step={500}
                value={budgetCapUsd}
                onChange={(e) => setBudgetCapUsd(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs tabular-nums text-zinc-100 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-300 mb-1.5">
              Risk Tolerance
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
              {(["conservative", "balanced", "aggressive"] as RiskTolerance[]).map(
                (level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setRiskTolerance(level)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      riskTolerance === level
                        ? "bg-zinc-800 text-cyan-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {level}
                  </button>
                )
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="new-root-nonneg"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Non-Negotiables (comma-separated)
            </label>
            <input
              id="new-root-nonneg"
              type="text"
              value={nonNegotiableInput}
              onChange={(e) => setNonNegotiableInput(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors"
            >
              Initialize Root
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

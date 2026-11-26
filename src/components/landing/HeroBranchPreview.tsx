import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Cloud,
  GitBranch,
  GitCommitHorizontal,
} from "lucide-react";
import type { LocalNanoStatus } from "../../types/decision.ts";
import type {
  PreviewBranchId,
  PreviewBranchNode,
} from "../../types/landing.ts";

interface HeroBranchPreviewProps {
  nanoStatus: LocalNanoStatus;
  hasSavedWorkspace: boolean;
  onEnterApp: () => void;
}

const PREVIEW_BRANCHES: Record<PreviewBranchId, PreviewBranchNode> = {
  main: {
    id: "main",
    name: "main",
    commitHash: "9c41a08",
    parentId: null,
    statusLabel: "Baseline Root",
    reversibilityScore: 95,
    constraintPassed: true,
    constraintLabel: "PASSED · Baseline Nominal",
    constraintDetail: "Within $120k reserve floor and 90-day Q3 commitment gate.",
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
    constraintLabel: "BLOCKED · 2 Hard Violations",
    constraintDetail:
      "Exceeds $95,000 budget cap by $47,000 and breaches 35/100 reversibility floor.",
    projected90DayDelta: "-$142,000 cash · 11.4 mo runway (-6.6 mo)",
    costUsd: 142000,
    timelineDays: 108,
    riskLevel: "critical",
    summary:
      "Simultaneous 3-region entity setup, upfront annual lease commitments, and 4 dedicated hires.",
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
  hasSavedWorkspace,
  onEnterApp,
}: HeroBranchPreviewProps) {
  const [selectedId, setSelectedId] = useState<PreviewBranchId>(
    "fix/capital-preservation"
  );
  const activeNode = PREVIEW_BRANCHES[selectedId];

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
            title={nanoStatus.reason}
          >
            {nanoStatus.supported ? (
              <>
                <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-400">
                  On-Device Prompt API Ready ({nanoStatus.apiSurface})
                </span>
              </>
            ) : (
              <>
                <Cloud className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span className="text-zinc-300">
                  Runtime:{" "}
                  <span className="text-cyan-400">
                    Cloud Gemini Fallback ({nanoStatus.availability})
                  </span>
                </span>
              </>
            )}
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
              <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                Cap: $95,000 · Horizon: 90d
              </span>
            </div>

            <div className="flex-1 p-5 space-y-4">
              {/* Clickable Mini-Git Branch Graph */}
              <div
                role="tablist"
                aria-label="Interactive preview decision branches"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {ORDERED_PREVIEW_IDS.map((id) => {
                  const node = PREVIEW_BRANCHES[id];
                  const isSelected = selectedId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedId(id)}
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
                      {activeNode.statusLabel}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                      activeNode.constraintPassed
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  >
                    {activeNode.constraintPassed ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{activeNode.constraintLabel}</span>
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
                    {activeNode.constraintDetail}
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

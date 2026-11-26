import { ArrowRight } from "lucide-react";
import type { DecisionPreset } from "../../types/landing.ts";

interface ScenarioTemplatesProps {
  onSelectPreset: (preset: DecisionPreset) => void;
}

export const SCENARIO_PRESETS: DecisionPreset[] = [
  {
    id: "preset-infra-pivot",
    category: "Engineering · Systems",
    title: "Infrastructure & Stack Pivot",
    subtitle:
      "Migrate live multi-tenant billing services from monolith workers to event-driven edge queues without breaching enterprise SLA.",
    scenario:
      "Migrate core billing webhook pipeline from single-region AWS ECS to active-active workers within 45 days. On-call lead: ops@northstar-cloud.io (+1-206-555-0183). Must preserve zero invoice loss and automated rollback under load.",
    constraints: {
      timeHorizonDays: 45,
      budgetCapUsd: 38000,
      riskTolerance: "conservative",
      nonNegotiables: [
        "Zero customer invoice loss",
        "Maintain 99.95% uptime SLA",
        "Automated 5-minute rollback",
      ],
      redactFinancialFigures: false,
    },
    starterBranchName: "feat/shadow-queue-canary",
    starterHypothesis:
      "Mirror 100% of webhook payloads into a shadow worker queue for 14 days before shifting 10% -> 50% -> 100% live billing traffic.",
    metricsSummary: "Cap $38,000 · Horizon 45d · Conservative",
  },
  {
    id: "preset-capital-split",
    category: "Finance · Treasury",
    title: "Capital Allocation & Runway Split",
    subtitle:
      "Allocate $180,000 discretionary Q4 liquidity between core AI product velocity and an 18-month treasury reserve buffer.",
    scenario:
      "Board approved $180,000 Q4 deployment pool. CFO contact: treasury@helix-labs.co. Decide between hiring 2 senior ML engineers immediately vs. funding contractor burst sprints while keeping 18-month cash runway intact.",
    constraints: {
      timeHorizonDays: 90,
      budgetCapUsd: 180000,
      riskTolerance: "balanced",
      nonNegotiables: [
        "Preserve 18-month runway floor",
        "Avoid irreversible fixed payroll lock-in",
      ],
      redactFinancialFigures: true,
    },
    starterBranchName: "fix/modular-contractor-tranche",
    starterHypothesis:
      "Deploy $75,000 into a 60-day milestone-gated contractor pod while holding $105,000 in liquid T-bills until Series A signal metrics clear.",
    metricsSummary: "Cap $180,000 · Horizon 90d · Balanced",
  },
  {
    id: "preset-gtm-commitment",
    category: "Revenue · Strategy",
    title: "Go-To-Market Channel Commitment",
    subtitle:
      "Choose between an outbound enterprise SDR automation sprint and a 12-month exclusive channel reseller agreement.",
    scenario:
      "Need $400,000 net-new ARR within 75 days. VP Sales: alex.rivera@kestrel-ai.com. Evaluate direct technical founder-led outbound pods vs. signing an exclusive 12-month EMEA channel reseller lock-in.",
    constraints: {
      timeHorizonDays: 75,
      budgetCapUsd: 65000,
      riskTolerance: "balanced",
      nonNegotiables: [
        "No exclusive 12-month channel lock-in",
        "Keep gross margin above 76%",
      ],
      redactFinancialFigures: false,
    },
    starterBranchName: "feat/founder-outbound-pod",
    starterHypothesis:
      "Run a 45-day dual-track pilot with 15 target security teams using usage-based pilot contracts, deferring reseller exclusivity until Q2.",
    metricsSummary: "Cap $65,000 · Horizon 75d · Balanced",
  },
];

export function ScenarioTemplates({ onSelectPreset }: ScenarioTemplatesProps) {
  return (
    <section
      aria-label="Interactive decision template launcher"
      className="border-b border-zinc-800 bg-zinc-950"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-16 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium text-cyan-400">
              Decision Templates
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl [text-wrap:balance]">
              Start From a Real Fork
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              Load a pre-configured decision tree with realistic constraints,
              embedded PII test strings, and starter branch hypotheses directly
              into the workspace.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className="group flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-left transition-colors hover:border-cyan-500/60 hover:bg-zinc-900 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="font-mono text-zinc-400">
                    {preset.category}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-lg font-semibold text-zinc-100 group-hover:text-cyan-300 transition-colors">
                  {preset.title}
                </h3>

                <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                  {preset.subtitle}
                </p>
              </div>

              <div className="mt-6 border-t border-zinc-800/90 pt-4 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono tabular-nums text-zinc-400">
                  {preset.metricsSummary}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-cyan-400 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                  <span>Fork</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

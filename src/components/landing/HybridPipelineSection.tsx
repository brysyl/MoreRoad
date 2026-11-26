import { useState } from "react";
import { Cloud, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { sanitizeTextLocally } from "../../engine/piiSanitizer.ts";

const SAMPLE_INPUT_DEFAULT =
  "Migrate billing webhook queue with lead SRE maria.chen@acme-prod.io (+1-415-555-0148) using token sk-live-98a7f6c5d4e3b2a1 within $45,000 Q3 budget.";

export function HybridPipelineSection() {
  const [sampleInput, setSampleInput] = useState(SAMPLE_INPUT_DEFAULT);
  const [redactMoney, setRedactMoney] = useState(true);

  const sanitized = sanitizeTextLocally(sampleInput, {
    redactFinancialFigures: redactMoney,
  });

  return (
    <section
      id="architecture"
      aria-label="Three-step hybrid execution pipeline"
      className="border-b border-zinc-800 bg-zinc-950"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-cyan-400">
            Hybrid Architecture
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl [text-wrap:balance]">
            How MoreRoad Routes Reality
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Sensitive context is scrubbed locally in your browser and checked
            against hard deterministic math before any cloud inference burst
            executes.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Step 01: Wider featured card with live before/after PII sanitizer */}
          <article
            id="hybrid-privacy"
            className="lg:col-span-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-emerald-400">
                  01. Local PII Sanitizer (On-Device Edge)
                </span>
                <ShieldCheck
                  className="h-4 w-4 text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-display text-lg font-semibold text-zinc-100">
                Scrubs Identifiers Before Any Packet Leaves Your Machine
              </h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                Emails, phone numbers, API tokens, tax IDs, and optional
                financial figures are replaced locally with deterministic
                placeholders while preserving structural semantics.
              </p>
            </div>

            <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-xs">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="pipeline-pii-input"
                  className="font-mono text-[11px] text-zinc-400"
                >
                  Live Browser Input (Edit to test redaction)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={redactMoney}
                    onChange={(e) => setRedactMoney(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  <span>Mask currency</span>
                </label>
              </div>
              <textarea
                id="pipeline-pii-input"
                rows={2}
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
                className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-[11px] leading-relaxed text-zinc-200 focus:border-emerald-500 focus:outline-none"
              />

              <div className="border-t border-zinc-800 pt-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[11px] text-zinc-400">
                    Outbound Sanitized Payload
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-emerald-400">
                    {sanitized.totalRedacted} items redacted locally
                  </span>
                </div>
                <p className="rounded-md border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 font-mono text-[11px] leading-relaxed text-emerald-200">
                  {sanitized.sanitizedText}
                </p>
              </div>
            </div>
          </article>

          {/* Step 02: Deterministic Constraint Gate */}
          <article
            id="determinism"
            className="lg:col-span-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-amber-400">
                  02. Deterministic Constraint Gate
                </span>
                <SlidersHorizontal
                  className="h-4 w-4 text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-display text-lg font-semibold text-zinc-100">
                Hard Math Verified in Pure TypeScript
              </h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                Never trusts LLM prose for budget caps, runway floors, or
                delivery deadlines. Contradicting branches are blocked from
                merging before capital is committed.
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 font-mono text-[11px] space-y-2">
              <div className="flex justify-between text-zinc-400">
                <span>BUDGET_CAP</span>
                <span className="tabular-nums text-emerald-400">
                  $34.5k &lt;= $45k
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>TIME_HORIZON</span>
                <span className="tabular-nums text-emerald-400">
                  44d &lt;= 60d
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>REVERSIBILITY</span>
                <span className="tabular-nums text-amber-400">
                  18/100 (BLOCKED)
                </span>
              </div>
            </div>
          </article>

          {/* Step 03: Cloud Trajectory Burst */}
          <article className="lg:col-span-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-cyan-400">
                  03. Cloud Trajectory Burst
                </span>
                <Cloud className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-zinc-100">
                Structured Gemini Simulation Schemas
              </h3>
              <p className="text-xs leading-relaxed text-zinc-400">
                When on-device Gemini Nano is unavailable or timed out, routes
                the anonymized graph to Gemini with strict JSON schemas for
                trade-off weights and abort triggers.
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 font-mono text-[11px] text-zinc-300 space-y-1.5">
              <p className="text-cyan-400">{"{"}</p>
              <p className="pl-3">reversibilityScore: 82,</p>
              <p className="pl-3">confidenceScore: 84,</p>
              <p className="pl-3">checkpoints: [Day 14, Day 28],</p>
              <p className="pl-3">executionMode: &quot;cloud-gemini&quot;</p>
              <p className="text-cyan-400">{"}"}</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

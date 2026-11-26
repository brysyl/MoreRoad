import { CheckCircle2, XCircle } from "lucide-react";

interface MatrixRow {
  dimension: string;
  standardChat: string;
  moreRoad: string;
}

const MATRIX_ROWS: MatrixRow[] = [
  {
    dimension: "PII Exposure",
    standardChat: "Raw emails, keys, and financial figures sent directly to cloud endpoints.",
    moreRoad:
      "Scrubbed locally in-browser before network serialization; audit log retained on device.",
  },
  {
    dimension: "Branch Versioning",
    standardChat: "Linear chat history; editing assumptions overwrites or fragments context.",
    moreRoad:
      "Immutable Git-style DAG with commit hashes, side-by-side diffs, and gated merges.",
  },
  {
    dimension: "Math & Constraint Enforcement",
    standardChat: "Probabilistic LLM prose silently hallucinates or ignores budget/runway caps.",
    moreRoad:
      "Deterministic TypeScript guardrails evaluate hard limits and block conflicting merges.",
  },
  {
    dimension: "Reversibility Scoring",
    standardChat: "Generic pros/cons lists without rollback blast-radius quantification.",
    moreRoad:
      "Explicit 0–100 two-way door score, rollback cost note, and timed abort triggers.",
  },
  {
    dimension: "Offline / Local Fallback",
    standardChat: "Hard failure whenever remote API keys or connectivity are unavailable.",
    moreRoad:
      "Probes Chrome LanguageModel (Gemini Nano), falls back to Cloud Gemini or deterministic offline rules.",
  },
];

export function ComparisonMatrix() {
  return (
    <section
      aria-label="Hybrid runtime and privacy guarantee comparison"
      className="border-b border-zinc-800 bg-zinc-950"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-16 lg:py-20">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-emerald-400">
            Architecture Matrix
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl [text-wrap:balance]">
            Hybrid Runtime &amp; Privacy Guarantee
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Why pre-commitment decision engineering requires local redaction,
            immutable branching, and deterministic code guardrails.
          </p>
        </div>

        <div className="mt-10 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/50">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-zinc-800 bg-zinc-900 text-zinc-400">
              <tr>
                <th className="px-6 py-4 font-medium w-[22%]">Capability</th>
                <th className="px-6 py-4 font-medium w-[39%]">
                  Standard AI Chat
                </th>
                <th className="px-6 py-4 font-medium text-cyan-300 w-[39%]">
                  MoreRoad Hybrid Router
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.dimension} className="hover:bg-zinc-900/60 transition-colors">
                  <td className="px-6 py-4 font-semibold text-zinc-100 align-top">
                    {row.dimension}
                  </td>
                  <td className="px-6 py-4 text-zinc-400 align-top">
                    <div className="flex items-start gap-2.5">
                      <XCircle
                        className="h-4 w-4 shrink-0 text-amber-400/80 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed">{row.standardChat}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-zinc-200 align-top">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed">{row.moreRoad}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

import { GitBranch, GitCommitHorizontal, GitMerge, ShieldCheck } from "lucide-react";
import { useDecisionStore } from "../store/DecisionContext.tsx";

export function CommitHistoryView() {
  const { state, selectBranch } = useDecisionStore();

  return (
    <section
      aria-label="Immutable commit history"
      className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden"
    >
      <div className="border-b border-zinc-800 px-6 py-4">
        <h1 className="font-display text-base font-semibold text-zinc-100">
          Immutable Decision Commit Ledger
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          Chronological audit log of root initialization, branch simulations, guardrail edits, and merges.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 bg-zinc-950 text-zinc-400">
            <tr>
              <th className="px-5 py-3 font-medium">Commit</th>
              <th className="px-5 py-3 font-medium">Event</th>
              <th className="px-5 py-3 font-medium">Branch</th>
              <th className="px-5 py-3 font-medium">Message</th>
              <th className="px-5 py-3 font-medium">Execution</th>
              <th className="px-5 py-3 font-medium text-right">PII Redacted</th>
              <th className="px-5 py-3 font-medium text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {state.commitHistory.map((entry) => (
              <tr
                key={entry.id}
                onClick={() => selectBranch(entry.branchId)}
                className="hover:bg-zinc-950/70 transition-colors cursor-pointer"
              >
                <td className="px-5 py-3 font-mono text-cyan-400 whitespace-nowrap">
                  {entry.commitHash}
                </td>
                <td className="px-5 py-3 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 font-mono text-zinc-200">
                    {entry.action === "merge" ? (
                      <GitMerge className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : entry.action === "branch" ? (
                      <GitBranch className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    ) : (
                      <GitCommitHorizontal className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    )}
                    <span>{entry.action}</span>
                  </span>
                </td>
                <td className="px-5 py-3 font-mono text-zinc-200 whitespace-nowrap">
                  {entry.branchName}
                </td>
                <td className="px-5 py-3 text-zinc-300 max-w-md">{entry.message}</td>
                <td className="px-5 py-3 font-mono text-zinc-400 whitespace-nowrap">
                  {entry.executionMode ?? "local-guardrail"}
                </td>
                <td className="px-5 py-3 text-right font-mono tabular-nums text-zinc-300 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    <span>{entry.redactionCount}</span>
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

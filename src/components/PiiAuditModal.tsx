import { Lock, X } from "lucide-react";
import { sanitizeTextLocally } from "../engine/piiSanitizer.ts";
import { useDecisionStore } from "../store/DecisionContext.tsx";

interface PiiAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PiiAuditModal({ isOpen, onClose }: PiiAuditModalProps) {
  const { state } = useDecisionStore();
  if (!isOpen) return null;

  const scenarioCheck = sanitizeTextLocally(state.scenario, {
    redactFinancialFigures: state.constraints.redactFinancialFigures,
  });

  const activeBranch = state.branches[state.activeBranchId];
  const hypothesisCheck = sanitizeTextLocally(activeBranch?.hypothesis ?? "", {
    redactFinancialFigures: state.constraints.redactFinancialFigures,
  });

  const combinedEntries = [
    ...scenarioCheck.redactions,
    ...hypothesisCheck.redactions,
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pii-audit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2
              id="pii-audit-title"
              className="font-display text-base font-semibold text-zinc-100"
            >
              Local PII Sanitization &amp; Edge Routing Audit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit modal"
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-6 text-sm">
          <div>
            <p className="text-xs font-medium text-zinc-400 mb-2">
              Sanitized Cloud Payload Preview (leaves browser only after local redaction)
            </p>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-300">
              {scenarioCheck.sanitizedText || "No scenario text provided."}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-zinc-400">
                Redaction Audit Log ({combinedEntries.length} matched items)
              </p>
              <span className="text-xs text-zinc-500">
                Financial redaction:{" "}
                <span className="font-mono text-zinc-300">
                  {state.constraints.redactFinancialFigures ? "ON" : "OFF"}
                </span>
              </span>
            </div>

            {combinedEntries.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-5 text-center text-xs text-zinc-500">
                No PII, emails, phone numbers, or API secrets detected in current scenario or active hypothesis.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 bg-zinc-950 text-zinc-400">
                    <tr>
                      <th className="px-3 py-2 font-medium">Category</th>
                      <th className="px-3 py-2 font-medium">Placeholder Token</th>
                      <th className="px-3 py-2 font-medium">Masked Sample</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80 bg-zinc-900">
                    {combinedEntries.map((entry, idx) => (
                      <tr key={`${entry.id}-${idx}`} className="text-zinc-300">
                        <td className="px-3 py-2 font-mono text-amber-300">
                          {entry.category}
                        </td>
                        <td className="px-3 py-2 font-mono text-emerald-400">
                          {entry.placeholder}
                        </td>
                        <td className="px-3 py-2 font-mono text-zinc-400">
                          {entry.maskedPreview}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-zinc-200">
              On-Device Gemini Nano Diagnostics &amp; Desktop Chrome Testing
            </p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Detected API Surface:{" "}
              <span className="font-mono text-zinc-200">
                {state.telemetry.nanoStatus.apiSurface}
              </span>{" "}
              · Status:{" "}
              <span className="font-mono text-zinc-200">
                {state.telemetry.nanoStatus.availability}
              </span>
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              {state.telemetry.nanoStatus.reason} To test true on-device inference in desktop Chrome (138+), enable{" "}
              <span className="font-mono text-zinc-300">
                chrome://flags/#prompt-api-for-gemini-nano
              </span>{" "}
              and{" "}
              <span className="font-mono text-zinc-300">
                chrome://flags/#optimization-guide-on-device-model
              </span>
              , then run a branch simulation with Auto Hybrid selected.
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-zinc-800 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

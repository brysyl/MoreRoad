import {
  Cloud,
  Cpu,
  Database,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useDecisionStore } from "../store/DecisionContext.tsx";
import type { ExecutionMode, RoutingPreference } from "../types/decision.ts";

interface TelemetryBarProps {
  onOpenPiiModal: () => void;
}

const MODE_LABELS: Record<
  ExecutionMode,
  { label: string; toneClass: string }
> = {
  "local-nano": {
    label: "local-nano (On-Device)",
    toneClass: "text-emerald-400",
  },
  "cloud-gemini": {
    label: "cloud-gemini (Structured)",
    toneClass: "text-cyan-400",
  },
  "deterministic-fallback": {
    label: "deterministic-fallback",
    toneClass: "text-amber-400",
  },
};

const ROUTING_OPTIONS: { value: RoutingPreference; label: string }[] = [
  { value: "auto-hybrid", label: "Auto Hybrid" },
  { value: "cloud-only", label: "Cloud Gemini" },
  { value: "deterministic-only", label: "Offline Rules" },
];

export function TelemetryBar({ onOpenPiiModal }: TelemetryBarProps) {
  const {
    state,
    persistenceStatus,
    resetWorkspaceToSeed,
    setRoutingPreference,
  } = useDecisionStore();
  const { telemetry } = state;
  const modeMeta = MODE_LABELS[telemetry.lastExecutionMode];

  const storageSummary = persistenceStatus.error
    ? "IndexedDB Error"
    : persistenceStatus.isSaving
      ? "Syncing IndexedDB..."
      : persistenceStatus.backend === "indexeddb"
        ? persistenceStatus.lastSavedBytes > 0
          ? `IndexedDB (${(persistenceStatus.lastSavedBytes / 1024).toFixed(1)} KB)`
          : "IndexedDB Ready"
        : "Memory Only";

  return (
    <section
      aria-label="Hybrid telemetry and privacy controls"
      className="border-b border-zinc-800 bg-zinc-900/60"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            {telemetry.lastExecutionMode === "local-nano" ? (
              <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : telemetry.lastExecutionMode === "cloud-gemini" ? (
              <Cloud className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            ) : (
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-amber-400"
                aria-hidden="true"
              />
            )}
            <span className="text-zinc-500">Execution Mode:</span>
            <span className={`font-mono font-medium ${modeMeta.toneClass}`}>
              {modeMeta.label}
            </span>
          </div>

          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500">Cloud Fallback:</span>
            <span
              className={`font-mono ${
                telemetry.cloudStatus.supported
                  ? "text-emerald-400"
                  : telemetry.cloudStatus.status === "checking"
                    ? "text-cyan-400"
                    : telemetry.cloudStatus.status === "error"
                      ? "text-red-400"
                      : telemetry.cloudStatus.status === "offline"
                        ? "text-zinc-300"
                        : "text-amber-400"
              }`}
              title={telemetry.cloudStatus.reason}
            >
              {telemetry.cloudStatus.supported
                ? `active (${telemetry.cloudStatus.model}${telemetry.cloudStatus.endpointMode === "remote-api" ? " · remote" : telemetry.cloudStatus.endpointMode === "direct-client" ? " · direct" : ""})`
                : telemetry.cloudStatus.status === "checking"
                  ? `verifying (${telemetry.cloudStatus.model})`
                  : telemetry.cloudStatus.status === "unconfigured"
                    ? "Set GEMINI_API_KEY"
                    : telemetry.cloudStatus.status === "offline"
                      ? telemetry.cloudStatus.endpointMode === "remote-api"
                        ? "remote unreachable (Local Mode)"
                        : "offline (Local Mode)"
                      : `Config Error (${telemetry.cloudStatus.model})`}
            </span>
          </div>

          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500">Edge Nano:</span>
            <span
              className={`font-mono ${
                telemetry.nanoStatus.supported
                  ? "text-emerald-400"
                  : "text-zinc-400"
              }`}
              title={telemetry.nanoStatus.reason}
            >
              {telemetry.nanoStatus.supported
                ? `active (${telemetry.nanoStatus.apiSurface})`
                : telemetry.nanoStatus.availability}
            </span>
          </div>

          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>

          <button
            type="button"
            onClick={onOpenPiiModal}
            className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-cyan-300 transition-colors underline decoration-zinc-700 underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>PII Redacted:</span>
            <span className="font-mono font-medium tabular-nums text-zinc-100">
              {telemetry.lastRedactionCount}
            </span>
            <span className="text-zinc-500">(Inspect Audit)</span>
          </button>

          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500">Latency:</span>
            <span className="font-mono tabular-nums text-zinc-200">
              {telemetry.lastLatencyMs} ms
            </span>
          </div>

          <span className="text-zinc-700" aria-hidden="true">
            ·
          </span>

          <div
            className="flex items-center gap-1.5"
            title={
              persistenceStatus.error ??
              (persistenceStatus.lastSavedAt
                ? `Last persisted at ${persistenceStatus.lastSavedAt}`
                : "Local IndexedDB store")
            }
          >
            <Database
              className={`h-3.5 w-3.5 ${
                persistenceStatus.error ? "text-red-400" : "text-emerald-400"
              }`}
              aria-hidden="true"
            />
            <span
              className={`font-mono tabular-nums ${
                persistenceStatus.error ? "text-red-300" : "text-zinc-300"
              }`}
            >
              {storageSummary}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              void resetWorkspaceToSeed();
            }}
            title="Reset IndexedDB workspace to default seed"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset Store</span>
          </button>

          <div
            role="group"
            aria-label="Execution routing preference"
            className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
          >
            {ROUTING_OPTIONS.map((opt) => {
              const isSelected = telemetry.routingPreference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRoutingPreference(opt.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-zinc-800 text-cyan-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

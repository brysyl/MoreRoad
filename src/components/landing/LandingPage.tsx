import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { getInitialClientCloudStatus } from "../../config/cloudModels.ts";
import { detectCloudGeminiReadiness } from "../../engine/cloudSimulator.ts";
import { detectLocalNanoAvailability } from "../../engine/localRouter.ts";
import {
  isIndexedDBSupported,
  loadDecisionTreeFromIndexedDB,
} from "../../engine/persistence.ts";
import type { CloudGeminiStatus, LocalNanoStatus } from "../../types/decision.ts";
import type { DecisionPreset } from "../../types/landing.ts";
import { ComparisonMatrix } from "./ComparisonMatrix.tsx";
import { HeroBranchPreview } from "./HeroBranchPreview.tsx";
import { HybridPipelineSection } from "./HybridPipelineSection.tsx";
import { Navbar } from "./Navbar.tsx";
import { ScenarioTemplates } from "./ScenarioTemplates.tsx";

interface LandingPageProps {
  onEnterApp: (preset?: DecisionPreset) => void;
}

export function LandingPage({ onEnterApp }: LandingPageProps) {
  const [nanoStatus, setNanoStatus] = useState<LocalNanoStatus>({
    supported: false,
    availability: "unsupported",
    apiSurface: "none",
    reason: "Probing browser on-device Prompt API...",
  });
  const [cloudStatus, setCloudStatus] = useState<CloudGeminiStatus>(
    () => getInitialClientCloudStatus()
  );
  const [hasSavedWorkspace, setHasSavedWorkspace] = useState(false);

  useEffect(() => {
    let active = true;
    detectLocalNanoAvailability().then((status) => {
      if (active) setNanoStatus(status);
    });
    detectCloudGeminiReadiness().then((status) => {
      if (active) setCloudStatus(status);
    });

    if (isIndexedDBSupported()) {
      loadDecisionTreeFromIndexedDB()
        .then((res) => {
          if (active && res) setHasSavedWorkspace(true);
        })
        .catch(() => {
          // Non-fatal probe
        });
    }

    return () => {
      active = false;
    };
  }, []);

  // Global Cmd/Ctrl + K keyboard shortcut to launch workspace
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onEnterApp();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onEnterApp]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar onEnterApp={() => onEnterApp()} />

      <main className="flex-1">
        <HeroBranchPreview
          nanoStatus={nanoStatus}
          cloudStatus={cloudStatus}
          hasSavedWorkspace={hasSavedWorkspace}
          onEnterApp={() => onEnterApp()}
        />

        <HybridPipelineSection />

        <ScenarioTemplates onSelectPreset={(preset) => onEnterApp(preset)} />

        <ComparisonMatrix />

        {/* Final Pre-App CTA Banner */}
        <section
          aria-label="Initialize MoreRoad workspace"
          className="bg-zinc-950"
        >
          <div className="mx-auto max-w-[1440px] px-6 py-16 lg:py-20">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-8 sm:p-12 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl [text-wrap:balance]">
                  Test Every Consequence Before You Commit Main.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  Launch the full branch graph, deterministic constraint engine,
                  side-by-side diff comparator, and IndexedDB commit ledger.
                </p>
              </div>

              <div className="flex flex-col items-start gap-2.5 lg:items-end shrink-0">
                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                >
                  <span>Initialize Workspace</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="font-mono text-[11px] text-zinc-500">
                  Press Enter when focused or ⌘K / Ctrl+K to launch
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-zinc-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-zinc-300">
              MoreRoad
            </span>
            <span aria-hidden="true">·</span>
            <span>Pre-Commitment Reality Router</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-zinc-400">#BuildHybridAI 2026</span>
          </div>

          <div className="flex items-center gap-5">
            <a
              href="#architecture"
              className="hover:text-zinc-300 transition-colors"
            >
              Architecture
            </a>
            <a
              href="#hybrid-privacy"
              className="hover:text-zinc-300 transition-colors"
            >
              Local Sanitizer
            </a>
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

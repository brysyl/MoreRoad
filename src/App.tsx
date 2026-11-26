import { useCallback, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { BranchCompareView } from "./components/BranchCompareView.tsx";
import { BranchInspector } from "./components/BranchInspector.tsx";
import { CommitHistoryView } from "./components/CommitHistoryView.tsx";
import { ConstraintPanel } from "./components/ConstraintPanel.tsx";
import { DecisionGraph } from "./components/DecisionGraph.tsx";
import { LandingPage } from "./components/landing/LandingPage.tsx";
import { NewRootModal } from "./components/NewRootModal.tsx";
import { PiiAuditModal } from "./components/PiiAuditModal.tsx";
import { SpawnBranchModal } from "./components/SpawnBranchModal.tsx";
import { TelemetryBar } from "./components/TelemetryBar.tsx";
import { TopNavBar, type WorkspaceTab } from "./components/TopNavBar.tsx";
import { DecisionProvider, useDecisionStore } from "./store/DecisionContext.tsx";
import type { DecisionPreset } from "./types/landing.ts";

function MoreRoadExperience() {
  const { state, simError, clearSimError, createNewRootDecision } =
    useDecisionStore();
  const [showLanding, setShowLanding] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("workspace");
  const [isSpawnOpen, setIsSpawnOpen] = useState(false);
  const [spawnParentId, setSpawnParentId] = useState<string | undefined>(
    undefined
  );
  const [spawnInitialName, setSpawnInitialName] = useState("");
  const [spawnInitialHypothesis, setSpawnInitialHypothesis] = useState("");
  const [isNewRootOpen, setIsNewRootOpen] = useState(false);
  const [isPiiModalOpen, setIsPiiModalOpen] = useState(false);

  const openSpawnFrom = (
    parentId?: string,
    prefill?: { name: string; hypothesis: string }
  ) => {
    setSpawnParentId(parentId ?? state.activeBranchId);
    setSpawnInitialName(prefill?.name ?? "");
    setSpawnInitialHypothesis(prefill?.hypothesis ?? "");
    setIsSpawnOpen(true);
  };

  const handleEnterApp = useCallback(
    (preset?: DecisionPreset) => {
      if (preset) {
        createNewRootDecision({
          rootTitle: preset.title,
          scenario: preset.scenario,
          constraints: preset.constraints,
        });
        setActiveTab("workspace");
        setShowLanding(false);
        setSpawnParentId("branch-main");
        setSpawnInitialName(preset.starterBranchName);
        setSpawnInitialHypothesis(preset.starterHypothesis);
        setIsSpawnOpen(true);
        return;
      }
      setShowLanding(false);
    },
    [createNewRootDecision]
  );

  if (showLanding) {
    return <LandingPage onEnterApp={handleEnterApp} />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <TopNavBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSpawnModal={() => openSpawnFrom(state.activeBranchId)}
        onOpenNewRootModal={() => setIsNewRootOpen(true)}
        onReturnToLanding={() => setShowLanding(true)}
        branchCount={state.branchOrder.length}
        historyCount={state.commitHistory.length}
      />

      <TelemetryBar onOpenPiiModal={() => setIsPiiModalOpen(true)} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6">
        {simError && !isSpawnOpen && (
          <div
            role="alert"
            className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-red-500/40 bg-red-950/35 px-4 py-3 text-xs text-red-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold">{simError.code}:</strong>{" "}
                {simError.message}
              </span>
            </div>
            <button
              type="button"
              onClick={clearSimError}
              aria-label="Dismiss error banner"
              className="rounded p-1 text-red-300 hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === "workspace" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-4">
              <ConstraintPanel />
            </div>
            <div className="lg:col-span-4">
              <DecisionGraph
                onSpawnFromBranch={(parentId) => openSpawnFrom(parentId)}
                onOpenCompare={() => setActiveTab("compare")}
              />
            </div>
            <div className="lg:col-span-4">
              <BranchInspector
                onSpawnChild={(parentId) => openSpawnFrom(parentId)}
              />
            </div>
          </div>
        )}

        {activeTab === "compare" && <BranchCompareView />}
        {activeTab === "history" && <CommitHistoryView />}
      </main>

      <SpawnBranchModal
        isOpen={isSpawnOpen}
        onClose={() => setIsSpawnOpen(false)}
        defaultParentId={spawnParentId}
        initialBranchName={spawnInitialName}
        initialHypothesis={spawnInitialHypothesis}
      />

      <NewRootModal
        isOpen={isNewRootOpen}
        onClose={() => setIsNewRootOpen(false)}
      />

      <PiiAuditModal
        isOpen={isPiiModalOpen}
        onClose={() => setIsPiiModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <DecisionProvider>
      <MoreRoadExperience />
    </DecisionProvider>
  );
}

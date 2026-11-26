import { GitBranchPlus } from "lucide-react";

export type WorkspaceTab = "workspace" | "compare" | "history";

interface TopNavBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenSpawnModal: () => void;
  onOpenNewRootModal: () => void;
  onReturnToLanding: () => void;
  branchCount: number;
  historyCount: number;
}

export function TopNavBar({
  activeTab,
  onSelectTab,
  onOpenSpawnModal,
  onOpenNewRootModal,
  onReturnToLanding,
  branchCount,
  historyCount,
}: TopNavBarProps) {
  return (
    <header className="border-b border-zinc-800 bg-zinc-950/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={onReturnToLanding}
          title="Return to MoreRoad overview"
          className="font-display text-lg font-bold tracking-tight text-zinc-100 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
        >
          MoreRoad
        </button>

        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onSelectTab("workspace")}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              activeTab === "workspace"
                ? "border-cyan-400 text-zinc-100"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Graph &amp; Inspector ({branchCount})
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("compare")}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              activeTab === "compare"
                ? "border-cyan-400 text-zinc-100"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Compare Diff
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("history")}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              activeTab === "history"
                ? "border-cyan-400 text-zinc-100"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Commit History ({historyCount})
          </button>

          <button
            type="button"
            onClick={onOpenNewRootModal}
            className="py-1 text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0 border-b-2 border-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            New Decision
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenSpawnModal}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            <GitBranchPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Spawn Branch</span>
          </button>
        </div>
      </div>
    </header>
  );
}

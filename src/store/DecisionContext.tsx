import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  compareBranchConstraints,
  evaluateBranchConstraints,
  hasHardViolations,
} from "../engine/constraints.ts";
import {
  detectLocalNanoAvailability,
  routeDecisionSimulation,
} from "../engine/localRouter.ts";
import {
  DEFAULT_CLOUD_GEMINI_MODEL,
  getInitialClientCloudStatus,
} from "../config/cloudModels.ts";
import {
  CloudSimulatorError,
  detectCloudGeminiReadiness,
  runCloudBranchComparison,
} from "../engine/cloudSimulator.ts";
import {
  clearDecisionTreeFromIndexedDB,
  isIndexedDBSupported,
  loadDecisionTreeFromIndexedDB,
  saveDecisionTreeToIndexedDB,
} from "../engine/persistence.ts";
import { sanitizeTextLocally } from "../engine/piiSanitizer.ts";
import type {
  BranchComparisonSynthesis,
  BranchConstraintComparison,
  CommitHistoryEntry,
  DecisionBranch,
  DecisionConstraints,
  DecisionTreeState,
  PersistenceStatus,
  RoutingPreference,
} from "../types/decision.ts";

function generateCommitHash(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(7, "0");
  return hex.slice(0, 7);
}

function createInitialState(): DecisionTreeState {
  const initialConstraints: DecisionConstraints = {
    timeHorizonDays: 60,
    budgetCapUsd: 45000,
    riskTolerance: "balanced",
    nonNegotiables: [
      "Zero customer data loss",
      "Keep EU GDPR residency",
      "Maintain 99.95% SLA",
    ],
    redactFinancialFigures: false,
  };

  const scenario =
    "Consolidate legacy US-East PostgreSQL workloads into our multi-region active-passive cluster before Q3 enterprise audits. Escalation contact: infra-lead@acme-corp.internal (+1-415-555-0192).";

  const mainBranch: DecisionBranch = {
    id: "branch-main",
    parentId: null,
    name: "main",
    hypothesis:
      "Baseline operational state: single-region primary with manual failover runbooks and scheduled nightly snapshots.",
    commitHash: "8f3a1c0",
    status: "main",
    createdAt: "2026-11-24T09:00:00.000Z",
    updatedAt: "2026-11-24T09:00:00.000Z",
    estimatedCostUsd: 12000,
    estimatedDays: 14,
    confidenceScore: 91,
    reversibilityScore: 94,
    riskLevel: "low",
    rollbackCostNote: "Status quo baseline requires no rollback.",
    summary:
      "Current production topology serves all traffic cleanly within SLA, but lacks automated regional failover ahead of Q3 enterprise compliance reviews.",
    tradeOffs: [
      {
        dimension: "Operational Stability",
        upside: "Zero migration churn on active customer traffic",
        downside: "Manual failover RTO remains 38 minutes during region outage",
        weight: 8,
      },
      {
        dimension: "Audit Readiness",
        upside: "Existing controls documented and verified",
        downside: "Fails automated multi-region resilience clause",
        weight: 9,
      },
    ],
    checkpoints: [
      {
        phase: "01. Baseline Freeze",
        dayOffset: 5,
        milestone: "Snapshot schema versions and active connection pools",
        successSignal: "Replication lag < 120ms across read replicas",
        failureTrigger: "Unindexed table locks exceed 500ms p99",
      },
      {
        phase: "02. Audit Baseline",
        dayOffset: 14,
        milestone: "Publish current topology risk register",
        successSignal: "All failover runbooks dry-tested in staging",
        failureTrigger: "Runbook RTO exceeds 45 minutes",
      },
    ],
    violations: [],
    executionMode: "deterministic-fallback",
    latencyMs: 4,
    redactionCount: 0,
    modelNote: "Initial baseline commit",
  };

  const canaryDraft = {
    estimatedCostUsd: 34500,
    estimatedDays: 44,
    riskLevel: "moderate" as const,
    reversibilityScore: 82,
    summary:
      "Deploy logical CDC dual-write replication with a 5% -> 25% -> 100% shadow-verified canary cutover. Preserves instant traffic drain back to primary during the 14-day soak window.",
    tradeOffs: [
      {
        dimension: "Reversibility",
        upside: "Reverse CDC stream keeps old primary warm for 14 days",
        downside: "Temporary dual-compute infrastructure adds $6,200 cloud spend",
        weight: 9,
      },
      {
        dimension: "Data Integrity",
        upside: "Row-level checksum parity verified prior to write promotion",
        downside: "Requires strict schema freeze during cutover week",
        weight: 10,
      },
      {
        dimension: "Schedule Buffer",
        upside: "Finishes 16 days inside the 60-day audit horizon",
        downside: "Dual-write latency adds ~4ms on p95 write paths",
        weight: 7,
      },
    ],
    checkpoints: [
      {
        phase: "01. CDC Shadow Sync",
        dayOffset: 14,
        milestone: "Establish logical replication with automated drift diffing",
        successSignal: "Zero row divergence over 72h continuous replay",
        failureTrigger: "WAL lag exceeds 5 seconds under peak load",
      },
      {
        phase: "02. Canary Read/Write",
        dayOffset: 28,
        milestone: "Route 15% non-EU tenant writes through regional proxy",
        successSignal: "p99 latency < 45ms and zero 5xx errors",
        failureTrigger: "Error budget burn > 1.5x triggers instant flag revert",
      },
      {
        phase: "03. Full Promotion",
        dayOffset: 44,
        milestone: "Promote target primary and retain cold standby 14 days",
        successSignal: "EU GDPR residency pinned and 99.97% uptime verified",
        failureTrigger: "Any residency policy violation aborts cutover",
      },
    ],
  };

  const canaryBranch: DecisionBranch = {
    id: "branch-canary",
    parentId: "branch-main",
    name: "feat/cdc-canary-cutover",
    hypothesis:
      "Use phased CDC dual-write canary rollout with 14-day warm rollback window and strict EU residency pinning.",
    commitHash: "c41d9e2",
    status: "active",
    createdAt: "2026-11-24T10:15:00.000Z",
    updatedAt: "2026-11-24T10:15:00.000Z",
    confidenceScore: 84,
    rollbackCostNote:
      "Flip routing weight to 0% and pause CDC promotion; < 5 min recovery with zero data loss.",
    ...canaryDraft,
    violations: evaluateBranchConstraints(
      canaryDraft,
      "Use phased CDC dual-write canary rollout with 14-day warm rollback window and strict EU residency pinning.",
      initialConstraints
    ),
    executionMode: "cloud-gemini",
    latencyMs: 642,
    redactionCount: 2,
    modelNote: `Cloud Gemini (${DEFAULT_CLOUD_GEMINI_MODEL})`,
  };

  const bigBangDraft = {
    estimatedCostUsd: 58000,
    estimatedDays: 74,
    riskLevel: "critical" as const,
    reversibilityScore: 18,
    summary:
      "Execute single-weekend cold backup restore and DNS cutover across all tenants simultaneously, retiring legacy nodes immediately to save parallel compute.",
    tradeOffs: [
      {
        dimension: "Blast Radius",
        upside: "Eliminates dual-write proxy engineering",
        downside: "One-way door after 4 hours of live writes on target cluster",
        weight: 10,
      },
      {
        dimension: "Budget & Schedule",
        upside: "Clean single architecture post-cutover",
        downside: "Contractor surge and downtime SLA credits push cost to $58k",
        weight: 8,
      },
    ],
    checkpoints: [
      {
        phase: "01. Maintenance Freeze",
        dayOffset: 30,
        milestone: "Lock customer schema changes and schedule 6h outage window",
        successSignal: "Snapshot restore completes under 3.5 hours",
        failureTrigger: "Restore exceeds 4h window, breaching 99.95% SLA",
      },
      {
        phase: "02. Hard Cutover",
        dayOffset: 74,
        milestone: "Switch DNS and decommission legacy primary",
        successSignal: "All connections drain cleanly within 15 minutes",
        failureTrigger: "Data corruption requires multi-hour manual replay",
      },
    ],
  };

  const bigBangBranch: DecisionBranch = {
    id: "branch-bigbang",
    parentId: "branch-main",
    name: "exp/single-weekend-cutover",
    hypothesis:
      "Skip dual-write proxy and perform a single big-bang cutover, accepting temporary downtime window.",
    commitHash: "e92b0f7",
    status: "active",
    createdAt: "2026-11-24T11:02:00.000Z",
    updatedAt: "2026-11-24T11:02:00.000Z",
    confidenceScore: 49,
    rollbackCostNote:
      "Irreversible after 4 hours of diverged writes; rollback requires manual WAL extraction.",
    ...bigBangDraft,
    violations: evaluateBranchConstraints(
      bigBangDraft,
      "Skip dual-write proxy and perform a single big-bang cutover, accepting temporary downtime window.",
      initialConstraints
    ),
    executionMode: "cloud-gemini",
    latencyMs: 590,
    redactionCount: 2,
    modelNote: `Cloud Gemini (${DEFAULT_CLOUD_GEMINI_MODEL})`,
  };

  const history: CommitHistoryEntry[] = [
    {
      id: "hist-1",
      commitHash: "8f3a1c0",
      action: "init",
      branchId: "branch-main",
      branchName: "main",
      message: "Initialized decision root: Cloud Region & Database Consolidation",
      timestamp: "2026-11-24T09:00:00.000Z",
      redactionCount: 0,
    },
    {
      id: "hist-2",
      commitHash: "c41d9e2",
      action: "branch",
      branchId: "branch-canary",
      branchName: "feat/cdc-canary-cutover",
      message: "Branched phased CDC dual-write canary strategy from main",
      timestamp: "2026-11-24T10:15:00.000Z",
      executionMode: "cloud-gemini",
      redactionCount: 2,
    },
    {
      id: "hist-3",
      commitHash: "e92b0f7",
      action: "branch",
      branchId: "branch-bigbang",
      branchName: "exp/single-weekend-cutover",
      message: "Branched big-bang cutover hypothesis (flagged 3 hard violations)",
      timestamp: "2026-11-24T11:02:00.000Z",
      executionMode: "cloud-gemini",
      redactionCount: 2,
    },
  ];

  const liveSanitized = sanitizeTextLocally(scenario, {
    redactFinancialFigures: initialConstraints.redactFinancialFigures,
  });

  return {
    projectId: "proj-moreroad-01",
    rootTitle: "Cloud Region & Database Consolidation",
    scenario,
    constraints: initialConstraints,
    branches: {
      "branch-main": mainBranch,
      "branch-canary": canaryBranch,
      "branch-bigbang": bigBangBranch,
    },
    branchOrder: ["branch-main", "branch-canary", "branch-bigbang"],
    activeBranchId: "branch-canary",
    compareBranchIds: ["branch-canary", "branch-bigbang"],
    commitHistory: history,
    telemetry: {
      lastExecutionMode: "cloud-gemini",
      lastLatencyMs: 642,
      lastRedactionCount: liveSanitized.totalRedacted,
      lastRedactions: liveSanitized.redactions,
      lastModelNote: `Cloud Gemini (${DEFAULT_CLOUD_GEMINI_MODEL})`,
      nanoStatus: {
        supported: false,
        availability: "unsupported",
        apiSurface: "none",
        reason: "Probing browser on-device AI capability...",
      },
      cloudStatus: getInitialClientCloudStatus(),
      routingPreference: "auto-hybrid",
    },
  };
}

type Action =
  | {
      type: "SET_NANO_STATUS";
      payload: DecisionTreeState["telemetry"]["nanoStatus"];
    }
  | {
      type: "SET_CLOUD_STATUS";
      payload: DecisionTreeState["telemetry"]["cloudStatus"];
    }
  | {
      type: "SET_ROUTING_PREFERENCE";
      payload: RoutingPreference;
    }
  | {
      type: "UPDATE_SCENARIO_AND_CONSTRAINTS";
      payload: {
        rootTitle: string;
        scenario: string;
        constraints: DecisionConstraints;
      };
    }
  | {
      type: "SELECT_BRANCH";
      payload: string;
    }
  | {
      type: "SET_COMPARE_PAIR";
      payload: [string | null, string | null];
    }
  | {
      type: "ADD_SIMULATED_BRANCH";
      payload: {
        branch: DecisionBranch;
        historyEntry: CommitHistoryEntry;
        redactions: DecisionTreeState["telemetry"]["lastRedactions"];
        nanoStatus: DecisionTreeState["telemetry"]["nanoStatus"];
      };
    }
  | {
      type: "MERGE_BRANCH";
      payload: {
        sourceBranchId: string;
        commitMessage: string;
      };
    }
  | {
      type: "ARCHIVE_BRANCH";
      payload: string;
    }
  | {
      type: "CREATE_NEW_ROOT";
      payload: {
        rootTitle: string;
        scenario: string;
        constraints: DecisionConstraints;
      };
    }
  | {
      type: "HYDRATE_FROM_STORAGE";
      payload: DecisionTreeState;
    }
  | {
      type: "RESET_TO_SEED";
    };

function recomputeAllViolations(
  branches: Record<string, DecisionBranch>,
  constraints: DecisionConstraints
): Record<string, DecisionBranch> {
  const next: Record<string, DecisionBranch> = {};
  for (const [id, branch] of Object.entries(branches)) {
    if (branch.status === "main") {
      next[id] = branch;
      continue;
    }
    next[id] = {
      ...branch,
      violations: evaluateBranchConstraints(branch, branch.hypothesis, constraints),
    };
  }
  return next;
}

function decisionReducer(
  state: DecisionTreeState,
  action: Action
): DecisionTreeState {
  switch (action.type) {
    case "SET_NANO_STATUS":
      return {
        ...state,
        telemetry: {
          ...state.telemetry,
          nanoStatus: action.payload,
        },
      };

    case "SET_CLOUD_STATUS":
      return {
        ...state,
        telemetry: {
          ...state.telemetry,
          cloudStatus: action.payload,
        },
      };

    case "SET_ROUTING_PREFERENCE":
      return {
        ...state,
        telemetry: {
          ...state.telemetry,
          routingPreference: action.payload,
        },
      };

    case "UPDATE_SCENARIO_AND_CONSTRAINTS": {
      const { rootTitle, scenario, constraints } = action.payload;
      const sanitized = sanitizeTextLocally(scenario, {
        redactFinancialFigures: constraints.redactFinancialFigures,
      });
      const updatedBranches = recomputeAllViolations(state.branches, constraints);
      const now = new Date().toISOString();
      const entry: CommitHistoryEntry = {
        id: `hist-${Date.now()}`,
        commitHash: generateCommitHash(`${now}-${constraints.budgetCapUsd}`),
        action: "constraints_updated",
        branchId: state.activeBranchId,
        branchName: state.branches[state.activeBranchId]?.name ?? "main",
        message: `Updated guardrails (${constraints.timeHorizonDays}d / $${constraints.budgetCapUsd.toLocaleString("en-US")} / ${constraints.riskTolerance}) and re-evaluated all branches`,
        timestamp: now,
        redactionCount: sanitized.totalRedacted,
      };
      return {
        ...state,
        rootTitle,
        scenario,
        constraints,
        branches: updatedBranches,
        commitHistory: [entry, ...state.commitHistory],
        telemetry: {
          ...state.telemetry,
          lastRedactionCount: sanitized.totalRedacted,
          lastRedactions: sanitized.redactions,
        },
      };
    }

    case "SELECT_BRANCH":
      return {
        ...state,
        activeBranchId: state.branches[action.payload]
          ? action.payload
          : state.activeBranchId,
      };

    case "SET_COMPARE_PAIR":
      return {
        ...state,
        compareBranchIds: action.payload,
      };

    case "ADD_SIMULATED_BRANCH": {
      const { branch, historyEntry, redactions, nanoStatus } = action.payload;
      const prevCompareFirst = state.compareBranchIds[0];
      return {
        ...state,
        branches: {
          ...state.branches,
          [branch.id]: branch,
        },
        branchOrder: [...state.branchOrder, branch.id],
        activeBranchId: branch.id,
        compareBranchIds: [
          prevCompareFirst && prevCompareFirst !== branch.id
            ? prevCompareFirst
            : "branch-main",
          branch.id,
        ],
        commitHistory: [historyEntry, ...state.commitHistory],
        telemetry: {
          ...state.telemetry,
          lastExecutionMode: branch.executionMode,
          lastLatencyMs: branch.latencyMs,
          lastRedactionCount: branch.redactionCount,
          lastRedactions: redactions,
          lastModelNote: branch.modelNote,
          nanoStatus,
        },
      };
    }

    case "MERGE_BRANCH": {
      const source = state.branches[action.payload.sourceBranchId];
      const main = state.branches["branch-main"];
      if (!source || !main || source.id === main.id) return state;

      const now = new Date().toISOString();
      const mergeHash = generateCommitHash(`${source.commitHash}-${now}`);
      const updatedMain: DecisionBranch = {
        ...main,
        hypothesis: source.hypothesis,
        commitHash: mergeHash,
        updatedAt: now,
        estimatedCostUsd: source.estimatedCostUsd,
        estimatedDays: source.estimatedDays,
        confidenceScore: source.confidenceScore,
        reversibilityScore: source.reversibilityScore,
        riskLevel: source.riskLevel,
        rollbackCostNote: source.rollbackCostNote,
        summary: source.summary,
        tradeOffs: source.tradeOffs,
        checkpoints: source.checkpoints,
        violations: source.violations,
        executionMode: source.executionMode,
        latencyMs: source.latencyMs,
        redactionCount: source.redactionCount,
        modelNote: `Merged from ${source.name} (${source.commitHash})`,
        mergedFromBranchId: source.id,
      };

      const updatedSource: DecisionBranch = {
        ...source,
        status: "merged",
        updatedAt: now,
      };

      const historyEntry: CommitHistoryEntry = {
        id: `hist-${Date.now()}`,
        commitHash: mergeHash,
        action: "merge",
        branchId: main.id,
        branchName: `main <- ${source.name}`,
        message: action.payload.commitMessage || `Merged ${source.name} into main`,
        timestamp: now,
        executionMode: source.executionMode,
        redactionCount: source.redactionCount,
      };

      return {
        ...state,
        branches: {
          ...state.branches,
          "branch-main": updatedMain,
          [source.id]: updatedSource,
        },
        activeBranchId: "branch-main",
        commitHistory: [historyEntry, ...state.commitHistory],
      };
    }

    case "ARCHIVE_BRANCH": {
      const target = state.branches[action.payload];
      if (!target || target.status === "main") return state;
      const now = new Date().toISOString();
      const nextComparePair: [string | null, string | null] = [
        state.compareBranchIds[0] === target.id ? null : state.compareBranchIds[0],
        state.compareBranchIds[1] === target.id ? null : state.compareBranchIds[1],
      ];
      return {
        ...state,
        branches: {
          ...state.branches,
          [target.id]: { ...target, status: "archived", updatedAt: now },
        },
        activeBranchId:
          state.activeBranchId === target.id ? "branch-main" : state.activeBranchId,
        compareBranchIds: nextComparePair,
        commitHistory: [
          {
            id: `hist-${Date.now()}`,
            commitHash: target.commitHash,
            action: "archive",
            branchId: target.id,
            branchName: target.name,
            message: `Archived branch ${target.name}`,
            timestamp: now,
            redactionCount: 0,
          },
          ...state.commitHistory,
        ],
      };
    }

    case "CREATE_NEW_ROOT": {
      const now = new Date().toISOString();
      const rootHash = generateCommitHash(`${action.payload.rootTitle}-${now}`);
      const sanitized = sanitizeTextLocally(action.payload.scenario, {
        redactFinancialFigures: action.payload.constraints.redactFinancialFigures,
      });

      const freshMain: DecisionBranch = {
        id: "branch-main",
        parentId: null,
        name: "main",
        hypothesis: "Baseline root commitment before exploring alternate branches.",
        commitHash: rootHash,
        status: "main",
        createdAt: now,
        updatedAt: now,
        estimatedCostUsd: 0,
        estimatedDays: 1,
        confidenceScore: 90,
        reversibilityScore: 100,
        riskLevel: "low",
        rollbackCostNote: "Pre-commitment root state.",
        summary: `Root decision initialized for "${action.payload.rootTitle}". Spawn a child branch to simulate concrete execution trajectories.`,
        tradeOffs: [],
        checkpoints: [],
        violations: [],
        executionMode: "deterministic-fallback",
        latencyMs: 1,
        redactionCount: sanitized.totalRedacted,
        modelNote: "Root commit",
      };

      return {
        ...state,
        rootTitle: action.payload.rootTitle,
        scenario: action.payload.scenario,
        constraints: action.payload.constraints,
        branches: { "branch-main": freshMain },
        branchOrder: ["branch-main"],
        activeBranchId: "branch-main",
        compareBranchIds: ["branch-main", null],
        commitHistory: [
          {
            id: `hist-${Date.now()}`,
            commitHash: rootHash,
            action: "init",
            branchId: "branch-main",
            branchName: "main",
            message: `Initialized new decision root: ${action.payload.rootTitle}`,
            timestamp: now,
            redactionCount: sanitized.totalRedacted,
          },
        ],
        telemetry: {
          ...state.telemetry,
          lastRedactionCount: sanitized.totalRedacted,
          lastRedactions: sanitized.redactions,
        },
      };
    }

    case "HYDRATE_FROM_STORAGE": {
      const hydrated = action.payload;
      return {
        ...hydrated,
        branches: recomputeAllViolations(hydrated.branches, hydrated.constraints),
      };
    }

    case "RESET_TO_SEED":
      return createInitialState();

    default:
      return state;
  }
}

interface MergeEligibility {
  eligible: boolean;
  reasons: string[];
}

interface DecisionContextValue {
  state: DecisionTreeState;
  persistenceStatus: PersistenceStatus;
  resetWorkspaceToSeed: () => Promise<void>;
  isSimulating: boolean;
  simError: { message: string; code: string } | null;
  clearSimError: () => void;
  abortSimulation: () => void;
  spawnAndSimulateBranch: (params: {
    parentId: string;
    name: string;
    hypothesis: string;
    forceRouting?: RoutingPreference;
  }) => Promise<boolean>;
  selectBranch: (branchId: string) => void;
  setComparePair: (pair: [string | null, string | null]) => void;
  comparisonConstraintAudit: BranchConstraintComparison | null;
  getMergeEligibility: (branchId: string) => MergeEligibility;
  mergeBranch: (
    sourceBranchId: string,
    commitMessage: string
  ) => { ok: boolean; error?: string };
  archiveBranch: (branchId: string) => void;
  updateScenarioAndConstraints: (params: {
    rootTitle: string;
    scenario: string;
    constraints: DecisionConstraints;
  }) => void;
  createNewRootDecision: (params: {
    rootTitle: string;
    scenario: string;
    constraints: DecisionConstraints;
  }) => void;
  setRoutingPreference: (pref: RoutingPreference) => void;
  isComparing: boolean;
  compareError: string | null;
  comparisonSynthesis: BranchComparisonSynthesis | null;
  runBranchComparisonSynthesis: () => Promise<void>;
}

const DecisionContext = createContext<DecisionContextValue | null>(null);

export function DecisionProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(decisionReducer, undefined, createInitialState);
  const [persistenceStatus, setPersistenceStatus] = useState<PersistenceStatus>({
    backend: isIndexedDBSupported() ? "indexeddb" : "memory-only",
    isHydrated: false,
    isSaving: false,
    lastSavedAt: null,
    lastSavedBytes: 0,
    error: null,
  });
  const [isSimulating, setIsSimulating] = useState(false);
  const [simError, setSimError] = useState<{ message: string; code: string } | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparisonSynthesis, setComparisonSynthesis] =
    useState<BranchComparisonSynthesis | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const hydrationCompleteRef = useRef(false);

  // Hydrate full decision tree state from IndexedDB on initial mount
  useEffect(() => {
    let active = true;
    async function hydrate() {
      if (!isIndexedDBSupported()) {
        if (active) {
          hydrationCompleteRef.current = true;
          setPersistenceStatus((prev) => ({
            ...prev,
            backend: "memory-only",
            isHydrated: true,
          }));
        }
        return;
      }

      try {
        const stored = await loadDecisionTreeFromIndexedDB();
        if (!active) return;
        if (stored) {
          dispatch({ type: "HYDRATE_FROM_STORAGE", payload: stored.state });
          setPersistenceStatus({
            backend: "indexeddb",
            isHydrated: true,
            isSaving: false,
            lastSavedAt: stored.savedAt,
            lastSavedBytes: stored.bytes,
            error: null,
          });
        } else {
          setPersistenceStatus((prev) => ({
            ...prev,
            backend: "indexeddb",
            isHydrated: true,
          }));
        }
      } catch (err) {
        if (!active) return;
        setPersistenceStatus((prev) => ({
          ...prev,
          backend: "indexeddb",
          isHydrated: true,
          error:
            err instanceof Error
              ? err.message
              : "Failed to restore IndexedDB workspace.",
        }));
      } finally {
        hydrationCompleteRef.current = true;
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Persist every post-hydration state mutation to IndexedDB
  useEffect(() => {
    if (!hydrationCompleteRef.current || !isIndexedDBSupported()) {
      return;
    }

    let cancelled = false;
    setPersistenceStatus((prev) => ({ ...prev, isSaving: true }));

    saveDecisionTreeToIndexedDB(state)
      .then((res) => {
        if (cancelled) return;
        setPersistenceStatus((prev) => ({
          ...prev,
          isSaving: false,
          lastSavedAt: res.savedAt,
          lastSavedBytes: res.bytes,
          error: null,
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        setPersistenceStatus((prev) => ({
          ...prev,
          isSaving: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to persist workspace to IndexedDB.",
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [state]);

  useEffect(() => {
    let active = true;
    detectLocalNanoAvailability().then((status) => {
      if (active) {
        dispatch({ type: "SET_NANO_STATUS", payload: status });
      }
    });
    detectCloudGeminiReadiness().then((status) => {
      if (active) {
        dispatch({ type: "SET_CLOUD_STATUS", payload: status });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const abortSimulation = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const clearSimError = useCallback(() => {
    setSimError(null);
  }, []);

  const spawnAndSimulateBranch = useCallback(
    async (params: {
      parentId: string;
      name: string;
      hypothesis: string;
      forceRouting?: RoutingPreference;
    }): Promise<boolean> => {
      const parentBranch = state.branches[params.parentId] ?? state.branches["branch-main"];
      const trimmedName = params.name.trim().replace(/\s+/g, "-").toLowerCase();
      const trimmedHypothesis = params.hypothesis.trim();

      if (!trimmedName || !trimmedHypothesis) {
        setSimError({
          message: "Branch name and hypothesis are required before simulating.",
          code: "VALIDATION_ERROR",
        });
        return false;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsSimulating(true);
      setSimError(null);

      try {
        const result = await routeDecisionSimulation({
          rootTitle: state.rootTitle,
          rawScenario: state.scenario,
          rawParentSummary: parentBranch.summary,
          branchName: trimmedName,
          rawHypothesis: trimmedHypothesis,
          constraints: state.constraints,
          routingPreference: params.forceRouting ?? state.telemetry.routingPreference,
          signal: controller.signal,
        });

        const violations = evaluateBranchConstraints(
          result.output,
          result.sanitizedHypothesis,
          state.constraints
        );

        const now = new Date().toISOString();
        const branchId = `branch-${Date.now().toString(36)}`;
        const commitHash = generateCommitHash(
          `${trimmedName}-${trimmedHypothesis}-${now}`
        );

        const newBranch: DecisionBranch = {
          id: branchId,
          parentId: parentBranch.id,
          name: trimmedName,
          hypothesis: trimmedHypothesis,
          commitHash,
          status: "active",
          createdAt: now,
          updatedAt: now,
          ...result.output,
          violations,
          executionMode: result.executionMode,
          latencyMs: result.latencyMs,
          redactionCount: result.totalRedacted,
          modelNote: result.modelNote,
        };

        const historyEntry: CommitHistoryEntry = {
          id: `hist-${Date.now()}`,
          commitHash,
          action: "branch",
          branchId,
          branchName: trimmedName,
          message: `Simulated "${trimmedName}" from ${parentBranch.name} via ${result.executionMode}`,
          timestamp: now,
          executionMode: result.executionMode,
          redactionCount: result.totalRedacted,
        };

        dispatch({
          type: "ADD_SIMULATED_BRANCH",
          payload: {
            branch: newBranch,
            historyEntry,
            redactions: result.redactions,
            nanoStatus: result.nanoStatus,
          },
        });
        setComparisonSynthesis(null);
        return true;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to simulate branch.";
        const code =
          err instanceof CloudSimulatorError ? err.code : "SIMULATION_ERROR";
        setSimError({ message, code });
        return false;
      } finally {
        setIsSimulating(false);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [state.branches, state.constraints, state.rootTitle, state.scenario, state.telemetry.routingPreference]
  );

  const selectBranch = useCallback((branchId: string) => {
    dispatch({ type: "SELECT_BRANCH", payload: branchId });
  }, []);

  const setComparePair = useCallback((pair: [string | null, string | null]) => {
    setComparisonSynthesis(null);
    setCompareError(null);
    dispatch({ type: "SET_COMPARE_PAIR", payload: pair });
  }, []);

  const comparisonConstraintAudit = useMemo<BranchConstraintComparison | null>(() => {
    const [idA, idB] = state.compareBranchIds;
    const branchA = idA ? state.branches[idA] : null;
    const branchB = idB ? state.branches[idB] : null;
    if (!branchA || !branchB) {
      return null;
    }
    return compareBranchConstraints(branchA, branchB, state.constraints);
  }, [state.branches, state.compareBranchIds, state.constraints]);

  const getMergeEligibility = useCallback(
    (branchId: string): MergeEligibility => {
      const target = state.branches[branchId];
      if (!target) {
        return { eligible: false, reasons: ["Target branch does not exist."] };
      }
      if (target.status !== "active") {
        return {
          eligible: false,
          reasons: [`Branch status is "${target.status}"; only active branches can merge.`],
        };
      }

      const reasons: string[] = [];
      if (hasHardViolations(target.violations)) {
        const hardCodes = target.violations
          .filter((v) => v.severity === "hard")
          .map((v) => v.code)
          .join(", ");
        reasons.push(
          `Branch has unresolved hard constraint violations (${hardCodes}).`
        );
      }

      if (
        comparisonConstraintAudit &&
        comparisonConstraintAudit.hasHardConflicts &&
        (comparisonConstraintAudit.branchAId === branchId ||
          comparisonConstraintAudit.branchBId === branchId)
      ) {
        const conflictTitles = comparisonConstraintAudit.conflicts
          .filter((c) => c.severity === "hard")
          .map((c) => c.title)
          .join("; ");
        reasons.push(
          `Active Compare Diff pair has unresolved cross-branch conflicts (${conflictTitles}).`
        );
      }

      return {
        eligible: reasons.length === 0,
        reasons,
      };
    },
    [comparisonConstraintAudit, state.branches]
  );

  const mergeBranch = useCallback(
    (sourceBranchId: string, commitMessage: string) => {
      const eligibility = getMergeEligibility(sourceBranchId);
      if (!eligibility.eligible) {
        return {
          ok: false,
          error:
            eligibility.reasons[0] ??
            "Merge prevented until hard constraint discrepancies are resolved.",
        };
      }
      dispatch({
        type: "MERGE_BRANCH",
        payload: { sourceBranchId, commitMessage },
      });
      return { ok: true };
    },
    [getMergeEligibility]
  );

  const resetWorkspaceToSeed = useCallback(async () => {
    setComparisonSynthesis(null);
    setCompareError(null);
    setSimError(null);
    if (isIndexedDBSupported()) {
      await clearDecisionTreeFromIndexedDB();
    }
    dispatch({ type: "RESET_TO_SEED" });
    const [nano, cloud] = await Promise.all([
      detectLocalNanoAvailability(),
      detectCloudGeminiReadiness(),
    ]);
    dispatch({ type: "SET_NANO_STATUS", payload: nano });
    dispatch({ type: "SET_CLOUD_STATUS", payload: cloud });
  }, []);

  const archiveBranch = useCallback((branchId: string) => {
    dispatch({ type: "ARCHIVE_BRANCH", payload: branchId });
  }, []);

  const updateScenarioAndConstraints = useCallback(
    (params: {
      rootTitle: string;
      scenario: string;
      constraints: DecisionConstraints;
    }) => {
      dispatch({ type: "UPDATE_SCENARIO_AND_CONSTRAINTS", payload: params });
    },
    []
  );

  const createNewRootDecision = useCallback(
    (params: {
      rootTitle: string;
      scenario: string;
      constraints: DecisionConstraints;
    }) => {
      setComparisonSynthesis(null);
      setSimError(null);
      dispatch({ type: "CREATE_NEW_ROOT", payload: params });
    },
    []
  );

  const setRoutingPreference = useCallback((pref: RoutingPreference) => {
    dispatch({ type: "SET_ROUTING_PREFERENCE", payload: pref });
  }, []);

  const runBranchComparisonSynthesis = useCallback(async () => {
    const [idA, idB] = state.compareBranchIds;
    const branchA = idA ? state.branches[idA] : null;
    const branchB = idB ? state.branches[idB] : null;
    if (!branchA || !branchB) {
      setCompareError("Select two distinct branches to synthesize a comparison.");
      return;
    }

    setIsComparing(true);
    setCompareError(null);

    try {
      const sanitizedScenario = sanitizeTextLocally(state.scenario, {
        redactFinancialFigures: state.constraints.redactFinancialFigures,
      }).sanitizedText;

      const synthesis = await runCloudBranchComparison({
        rootTitle: state.rootTitle,
        sanitizedScenario,
        branchA,
        branchB,
      });
      setComparisonSynthesis(synthesis);
    } catch (err) {
      setCompareError(
        err instanceof Error
          ? err.message
          : "Comparison synthesis failed."
      );
    } finally {
      setIsComparing(false);
    }
  }, [state.branches, state.compareBranchIds, state.constraints.redactFinancialFigures, state.rootTitle, state.scenario]);

  return (
    <DecisionContext.Provider
      value={{
        state,
        persistenceStatus,
        resetWorkspaceToSeed,
        isSimulating,
        simError,
        clearSimError,
        abortSimulation,
        spawnAndSimulateBranch,
        selectBranch,
        setComparePair,
        comparisonConstraintAudit,
        getMergeEligibility,
        mergeBranch,
        archiveBranch,
        updateScenarioAndConstraints,
        createNewRootDecision,
        setRoutingPreference,
        isComparing,
        compareError,
        comparisonSynthesis,
        runBranchComparisonSynthesis,
      }}
    >
      {children}
    </DecisionContext.Provider>
  );
}

export function useDecisionStore(): DecisionContextValue {
  const ctx = useContext(DecisionContext);
  if (!ctx) {
    throw new Error("useDecisionStore must be used inside DecisionProvider");
  }
  return ctx;
}

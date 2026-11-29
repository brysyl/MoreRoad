import { getInitialClientCloudStatus } from "../config/cloudModels.ts";
import type {
  CommitHistoryEntry,
  DecisionBranch,
  DecisionConstraints,
  DecisionTreeState,
} from "../types/decision.ts";

const DB_NAME = "moreroad_reality_router_db";
const DB_VERSION = 1;
const STORE_NAME = "decision_trees";
const WORKSPACE_RECORD_KEY = "active_decision_tree";
const SCHEMA_VERSION = 1;

export interface SerializedDecisionTreeEnvelope {
  schemaVersion: number;
  serializedAt: string;
  checksum: string;
  state: DecisionTreeState;
}

export class PersistenceError extends Error {
  public readonly code: string;

  constructor(message: string, code = "INDEXEDDB_ERROR") {
    super(message);
    this.name = "PersistenceError";
    this.code = code;
  }
}

function computeChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function normalizeIsoTimestamp(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return new Date(parsed).toISOString();
}

function cloneAndNormalizeBranch(
  raw: DecisionBranch,
  fallbackIso: string
): DecisionBranch {
  return {
    ...raw,
    createdAt: normalizeIsoTimestamp(raw.createdAt, fallbackIso),
    updatedAt: normalizeIsoTimestamp(raw.updatedAt, fallbackIso),
    estimatedCostUsd: Number.isFinite(raw.estimatedCostUsd)
      ? raw.estimatedCostUsd
      : 0,
    estimatedDays: Number.isFinite(raw.estimatedDays) ? raw.estimatedDays : 1,
    confidenceScore: Number.isFinite(raw.confidenceScore)
      ? raw.confidenceScore
      : 50,
    reversibilityScore: Number.isFinite(raw.reversibilityScore)
      ? raw.reversibilityScore
      : 50,
    latencyMs: Number.isFinite(raw.latencyMs) ? raw.latencyMs : 0,
    redactionCount: Number.isFinite(raw.redactionCount)
      ? raw.redactionCount
      : 0,
    tradeOffs: Array.isArray(raw.tradeOffs)
      ? raw.tradeOffs.map((t) => ({ ...t }))
      : [],
    checkpoints: Array.isArray(raw.checkpoints)
      ? raw.checkpoints.map((c) => ({ ...c }))
      : [],
    violations: Array.isArray(raw.violations)
      ? raw.violations.map((v) => ({ ...v }))
      : [],
  };
}

function cloneAndNormalizeConstraints(
  raw: DecisionConstraints
): DecisionConstraints {
  return {
    timeHorizonDays:
      Number.isFinite(raw.timeHorizonDays) && raw.timeHorizonDays > 0
        ? Math.round(raw.timeHorizonDays)
        : 60,
    budgetCapUsd:
      Number.isFinite(raw.budgetCapUsd) && raw.budgetCapUsd >= 0
        ? Math.round(raw.budgetCapUsd)
        : 45000,
    riskTolerance:
      raw.riskTolerance === "conservative" ||
      raw.riskTolerance === "balanced" ||
      raw.riskTolerance === "aggressive"
        ? raw.riskTolerance
        : "balanced",
    nonNegotiables: Array.isArray(raw.nonNegotiables)
      ? raw.nonNegotiables.filter((x): x is string => typeof x === "string")
      : [],
    redactFinancialFigures: Boolean(raw.redactFinancialFigures),
  };
}

/**
 * Serializes the complete DecisionTreeState into a versioned JSON string
 * with deterministic checksum verification and preserved ISO timestamps.
 */
export function serializeDecisionTreeState(state: DecisionTreeState): string {
  const nowIso = new Date().toISOString();
  const normalizedBranches: Record<string, DecisionBranch> = {};
  for (const [id, branch] of Object.entries(state.branches)) {
    normalizedBranches[id] = cloneAndNormalizeBranch(branch, nowIso);
  }

  const normalizedHistory: CommitHistoryEntry[] = state.commitHistory.map(
    (entry) => ({
      ...entry,
      timestamp: normalizeIsoTimestamp(entry.timestamp, nowIso),
    })
  );

  const normalizedState: DecisionTreeState = {
    projectId: state.projectId,
    rootTitle: state.rootTitle,
    scenario: state.scenario,
    constraints: cloneAndNormalizeConstraints(state.constraints),
    branches: normalizedBranches,
    branchOrder: state.branchOrder.filter((id) => Boolean(normalizedBranches[id])),
    activeBranchId: normalizedBranches[state.activeBranchId]
      ? state.activeBranchId
      : "branch-main",
    compareBranchIds: [
      state.compareBranchIds[0] && normalizedBranches[state.compareBranchIds[0]]
        ? state.compareBranchIds[0]
        : null,
      state.compareBranchIds[1] && normalizedBranches[state.compareBranchIds[1]]
        ? state.compareBranchIds[1]
        : null,
    ],
    commitHistory: normalizedHistory,
    telemetry: {
      ...state.telemetry,
      lastRedactions: Array.isArray(state.telemetry.lastRedactions)
        ? state.telemetry.lastRedactions.map((r) => ({ ...r }))
        : [],
      nanoStatus: { ...state.telemetry.nanoStatus },
      cloudStatus: state.telemetry.cloudStatus
        ? { ...state.telemetry.cloudStatus }
        : getInitialClientCloudStatus(),
    },
  };

  const stateJson = JSON.stringify(normalizedState);
  const envelope: SerializedDecisionTreeEnvelope = {
    schemaVersion: SCHEMA_VERSION,
    serializedAt: nowIso,
    checksum: computeChecksum(stateJson),
    state: normalizedState,
  };

  return JSON.stringify(envelope);
}

/**
 * Deserializes a stored JSON string or envelope object back into a strongly
 * typed DecisionTreeState, verifying schema version, checksum, and structural integrity.
 */
export function deserializeDecisionTreeState(
  raw: string | SerializedDecisionTreeEnvelope
): { state: DecisionTreeState; serializedAt: string } {
  let parsed: unknown;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new PersistenceError(
        "Corrupted persisted decision tree JSON.",
        "DESERIALIZE_PARSE_ERROR"
      );
    }
  } else {
    parsed = raw;
  }

  if (!parsed || typeof parsed !== "object") {
    throw new PersistenceError(
      "Persisted decision tree envelope is not an object.",
      "DESERIALIZE_INVALID_SHAPE"
    );
  }

  const envelope = parsed as Partial<SerializedDecisionTreeEnvelope>;
  if (envelope.schemaVersion !== SCHEMA_VERSION) {
    throw new PersistenceError(
      `Unsupported persisted schema version: ${String(envelope.schemaVersion)}`,
      "SCHEMA_VERSION_MISMATCH"
    );
  }

  if (!envelope.state || typeof envelope.state !== "object") {
    throw new PersistenceError(
      "Persisted envelope missing state payload.",
      "DESERIALIZE_MISSING_STATE"
    );
  }

  if (typeof envelope.checksum === "string") {
    const expectedChecksum = computeChecksum(JSON.stringify(envelope.state));
    if (expectedChecksum !== envelope.checksum) {
      throw new PersistenceError(
        "Persisted decision tree checksum mismatch; state may have been tampered or truncated.",
        "CHECKSUM_MISMATCH"
      );
    }
  }

  const candidate = envelope.state as Partial<DecisionTreeState>;
  if (
    typeof candidate.projectId !== "string" ||
    typeof candidate.rootTitle !== "string" ||
    typeof candidate.scenario !== "string" ||
    !candidate.branches ||
    !candidate.branches["branch-main"] ||
    !candidate.constraints
  ) {
    throw new PersistenceError(
      "Persisted decision tree failed structural validation.",
      "DESERIALIZE_INVALID_TREE"
    );
  }

  const fallbackIso = normalizeIsoTimestamp(
    envelope.serializedAt,
    new Date().toISOString()
  );

  const restoredBranches: Record<string, DecisionBranch> = {};
  for (const [id, branch] of Object.entries(candidate.branches)) {
    if (branch && typeof branch === "object") {
      restoredBranches[id] = cloneAndNormalizeBranch(branch, fallbackIso);
    }
  }

  const branchOrder = Array.isArray(candidate.branchOrder)
    ? candidate.branchOrder.filter((id) => Boolean(restoredBranches[id]))
    : Object.keys(restoredBranches);

  for (const id of Object.keys(restoredBranches)) {
    if (!branchOrder.includes(id)) {
      branchOrder.push(id);
    }
  }

  const restoredHistory: CommitHistoryEntry[] = Array.isArray(
    candidate.commitHistory
  )
    ? candidate.commitHistory.map((h) => ({
        ...h,
        timestamp: normalizeIsoTimestamp(h.timestamp, fallbackIso),
      }))
    : [];

  const activeBranchId =
    candidate.activeBranchId && restoredBranches[candidate.activeBranchId]
      ? candidate.activeBranchId
      : "branch-main";

  const comparePair = Array.isArray(candidate.compareBranchIds)
    ? candidate.compareBranchIds
    : [null, null];

  const restoredState: DecisionTreeState = {
    projectId: candidate.projectId,
    rootTitle: candidate.rootTitle,
    scenario: candidate.scenario,
    constraints: cloneAndNormalizeConstraints(candidate.constraints),
    branches: restoredBranches,
    branchOrder,
    activeBranchId,
    compareBranchIds: [
      comparePair[0] && restoredBranches[comparePair[0]] ? comparePair[0] : null,
      comparePair[1] && restoredBranches[comparePair[1]] ? comparePair[1] : null,
    ],
    commitHistory: restoredHistory,
    telemetry: candidate.telemetry
      ? {
          ...candidate.telemetry,
          lastRedactions: Array.isArray(candidate.telemetry.lastRedactions)
            ? candidate.telemetry.lastRedactions
            : [],
          nanoStatus: candidate.telemetry.nanoStatus ?? {
            supported: false,
            availability: "unsupported",
            apiSurface: "none",
            reason: "Re-probing browser Prompt API...",
          },
          cloudStatus: candidate.telemetry.cloudStatus ?? getInitialClientCloudStatus(),
        }
      : {
          lastExecutionMode: "deterministic-fallback",
          lastLatencyMs: 0,
          lastRedactionCount: 0,
          lastRedactions: [],
          lastModelNote: "Restored from IndexedDB",
          nanoStatus: {
            supported: false,
            availability: "unsupported",
            apiSurface: "none",
            reason: "Re-probing browser Prompt API...",
          },
          cloudStatus: getInitialClientCloudStatus(),
          routingPreference: "auto-hybrid",
        },
  };

  return {
    state: restoredState,
    serializedAt: fallbackIso,
  };
}

export function isIndexedDBSupported(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDecisionDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBSupported()) {
      reject(
        new PersistenceError(
          "IndexedDB is unavailable in this browser context.",
          "INDEXEDDB_UNSUPPORTED"
        )
      );
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(
        new PersistenceError(
          request.error?.message || "Failed to open IndexedDB database.",
          "INDEXEDDB_OPEN_FAILED"
        )
      );
    };
  });
}

export async function saveDecisionTreeToIndexedDB(
  state: DecisionTreeState
): Promise<{ savedAt: string; bytes: number }> {
  const serialized = serializeDecisionTreeState(state);
  const envelope = JSON.parse(serialized) as SerializedDecisionTreeEnvelope;

  const db = await openDecisionDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({
        id: WORKSPACE_RECORD_KEY,
        payload: serialized,
        updatedAt: envelope.serializedAt,
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new PersistenceError(
            tx.error?.message || "IndexedDB write transaction failed.",
            "INDEXEDDB_WRITE_FAILED"
          )
        );
      tx.onabort = () =>
        reject(
          new PersistenceError(
            "IndexedDB write transaction was aborted.",
            "INDEXEDDB_WRITE_ABORTED"
          )
        );
    });

    return {
      savedAt: envelope.serializedAt,
      bytes: serialized.length,
    };
  } finally {
    db.close();
  }
}

export async function loadDecisionTreeFromIndexedDB(): Promise<{
  state: DecisionTreeState;
  savedAt: string;
  bytes: number;
} | null> {
  const db = await openDecisionDatabase();
  try {
    const record = await new Promise<{
      id: string;
      payload: string;
      updatedAt: string;
    } | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WORKSPACE_RECORD_KEY);

      req.onsuccess = () => {
        resolve((req.result as { id: string; payload: string; updatedAt: string } | undefined) ?? null);
      };
      req.onerror = () => {
        reject(
          new PersistenceError(
            req.error?.message || "Failed to read decision tree from IndexedDB.",
            "INDEXEDDB_READ_FAILED"
          )
        );
      };
    });

    if (!record || typeof record.payload !== "string") {
      return null;
    }

    const { state, serializedAt } = deserializeDecisionTreeState(record.payload);
    return {
      state,
      savedAt: serializedAt,
      bytes: record.payload.length,
    };
  } finally {
    db.close();
  }
}

export async function clearDecisionTreeFromIndexedDB(): Promise<void> {
  const db = await openDecisionDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(WORKSPACE_RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new PersistenceError(
            tx.error?.message || "Failed to clear IndexedDB workspace.",
            "INDEXEDDB_DELETE_FAILED"
          )
        );
    });
  } finally {
    db.close();
  }
}

/**
 * Pure state reconciliation & policy helpers for local IndexedDB / localStorage
 * hydration and mobile foreground cloud-sync resumption.
 */

export interface WorkspaceRecord<T> {
  items: T[];
  savedAt: number;
  exists: boolean;
}

export type RecordSource = 'idb' | 'localStorage' | 'none';

export interface ReconciledRecord<T> {
  items: T[];
  savedAt: number;
  source: RecordSource;
  shouldBackfillIdb: boolean;
  shouldBackfillLocalStorage: boolean;
}

/**
 * Pick the fresher workspace record between IndexedDB and localStorage.
 * Handles mobile localStorage 5MB QuotaExceededError where localStorage freezes
 * on an older timestamp while IndexedDB holds the latest synced snapshot.
 */
export function pickFresherWorkspaceRecord<T>(
  idbRecord: WorkspaceRecord<T> | null | undefined,
  lsRecord: WorkspaceRecord<T> | null | undefined
): ReconciledRecord<T> {
  const hasIdb = Boolean(idbRecord && idbRecord.exists && Array.isArray(idbRecord.items));
  const hasLs = Boolean(lsRecord && lsRecord.exists && Array.isArray(lsRecord.items));

  if (!hasIdb && !hasLs) {
    return {
      items: [],
      savedAt: 0,
      source: 'none',
      shouldBackfillIdb: false,
      shouldBackfillLocalStorage: false
    };
  }

  if (hasIdb && !hasLs) {
    return {
      items: idbRecord!.items,
      savedAt: Number(idbRecord!.savedAt || 0),
      source: 'idb',
      shouldBackfillIdb: false,
      shouldBackfillLocalStorage: true
    };
  }

  if (!hasIdb && hasLs) {
    return {
      items: lsRecord!.items,
      savedAt: Number(lsRecord!.savedAt || 0),
      source: 'localStorage',
      shouldBackfillIdb: true,
      shouldBackfillLocalStorage: false
    };
  }

  const idbTs = Number(idbRecord!.savedAt || 0);
  const lsTs = Number(lsRecord!.savedAt || 0);

  // If IndexedDB is newer or equal (when timestamps exist), prefer IndexedDB.
  // Only prefer localStorage when it has a strictly newer timestamp (e.g. a synchronous
  // beforeunload write) OR when IndexedDB is empty while legacy localStorage has data.
  if (lsTs > idbTs) {
    return {
      items: lsRecord!.items,
      savedAt: lsTs,
      source: 'localStorage',
      shouldBackfillIdb: true,
      shouldBackfillLocalStorage: false
    };
  }

  if (idbTs === 0 && lsTs === 0 && idbRecord!.items.length === 0 && lsRecord!.items.length > 0) {
    return {
      items: lsRecord!.items,
      savedAt: 0,
      source: 'localStorage',
      shouldBackfillIdb: true,
      shouldBackfillLocalStorage: false
    };
  }

  return {
    items: idbRecord!.items,
    savedAt: idbTs,
    source: 'idb',
    shouldBackfillIdb: false,
    shouldBackfillLocalStorage: idbTs > lsTs
  };
}

/**
 * Defer seeding the default "欢迎文档" when local storage is empty and cloud sync
 * is active, so mobile users don't see a bogus welcome doc before cloud pull returns.
 */
export function shouldDeferDefaultSeed(params: {
  localDocCount: number;
  cloudSyncEnabled: boolean;
}): boolean {
  return params.localDocCount === 0 && Boolean(params.cloudSyncEnabled);
}

/**
 * Decide whether returning to the foreground (visibilitychange / pageshow)
 * should trigger a background cloud sync.
 */
export function shouldTriggerVisibilitySync(params: {
  hidden: boolean;
  cloudSyncEnabled: boolean;
  isSyncing: boolean;
  isLocalSaving: boolean;
  lastSyncAt: number;
  now: number;
  minIntervalMs?: number;
}): boolean {
  if (params.hidden) return false;
  if (!params.cloudSyncEnabled) return false;
  if (params.isSyncing || params.isLocalSaving) return false;
  const minGap = params.minIntervalMs ?? 15_000;
  if (params.lastSyncAt > 0 && params.now - params.lastSyncAt < minGap) {
    return false;
  }
  return true;
}

export interface StorageLike {
  length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

/**
 * Evict legacy/mirrored history keys from localStorage to free quota for core
 * documents & groups (histories remain safely persisted in IndexedDB).
 */
export function evictHistoryKeysFromStorage(
  storage: StorageLike | null | undefined,
  prefix = 'nicemd_history_'
): number {
  if (!storage || typeof storage.length !== 'number') return 0;
  const keysToRemove: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(prefix)) {
      keysToRemove.push(k);
    }
  }
  for (const k of keysToRemove) {
    try {
      storage.removeItem(k);
    } catch {
      // ignore per-key removal errors
    }
  }
  return keysToRemove.length;
}

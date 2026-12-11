/**
 * Pure Per-Document Incremental Sync & Manifest v2 Engine for Object Storage (Aliyun OSS)
 *
 * Keeps all diffing, hashing, shard-key generation, tombstone reconciliation,
 * and upload-stats aggregation pure and deterministic for fast unit testing.
 */

import type { EncodedWorkspacePayload, WorkspaceUploadStats } from './workspaceCompression';

export const OSS_MANIFEST_V2_FILENAME = 'manifest-v2.json';
export const OSS_LEGACY_V1_FILENAME = 'workspace-v1.json';
export const OSS_DOCS_DIR = 'docs';
export const OSS_HISTORIES_DIR = 'histories';

export interface ManifestDocEntry {
  key: string;
  updatedAt: number;
  hash: string;
  isDeleted: boolean;
}

export interface ManifestHistoryEntry {
  key: string;
  updatedAt: number;
  hash: string;
  count: number;
}

export interface OssTombstones {
  docs: Record<string, number>;
  groups: Record<string, number>;
  histories: Record<string, number>;
  themes: Record<string, number>;
  platforms: Record<string, number>;
  clearedHistoryDocs: Record<string, number>;
}

export interface OssManifestV2 {
  version: 2;
  updatedAt: number;
  docs: Record<string, ManifestDocEntry>;
  histories: Record<string, ManifestHistoryEntry>;
  groups: Array<Record<string, unknown>>;
  customThemes: Array<Record<string, unknown>>;
  customPlatforms: Array<Record<string, unknown>>;
  tombstones: OssTombstones;
}

export interface IncrementalUploadStats extends WorkspaceUploadStats {
  incremental?: boolean;
  uploadedDocs?: number;
  skippedDocs?: number;
  uploadedHistoryBuckets?: number;
  skippedHistoryBuckets?: number;
  downloadedDocs?: number;
  downloadedHistoryBuckets?: number;
  cacheHit304?: boolean;
}

export function createEmptyTombstones(): OssTombstones {
  return {
    docs: {},
    groups: {},
    histories: {},
    themes: {},
    platforms: {},
    clearedHistoryDocs: {},
  };
}

export function normalizeTombstones(raw: unknown): OssTombstones {
  const base = createEmptyTombstones();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(base) as Array<keyof OssTombstones>) {
    const bucket = obj[key];
    if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
      const normalized: Record<string, number> = {};
      for (const [id, ts] of Object.entries(bucket as Record<string, unknown>)) {
        const num = Number(ts);
        if (id && Number.isFinite(num) && num > 0) {
          normalized[id] = num;
        }
      }
      base[key] = normalized;
    }
  }
  return base;
}

/**
 * Deterministic canonical JSON serialization with sorted object keys.
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'number') {
    return Number.isFinite(value) ? String(value) : 'null';
  }
  if (type === 'boolean' || type === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJsonStringify(item)).join(',') + ']';
  }
  if (type === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined && typeof obj[k] !== 'function')
      .sort();
    return (
      '{' +
      keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`).join(',') +
      '}'
    );
  }
  return 'null';
}

/**
 * Fast, synchronous, collision-resistant 64-bit hex hash (dual-seed FNV-1a).
 */
export function computeEntityHash(value: unknown): string {
  const str = typeof value === 'string' ? value : canonicalJsonStringify(value);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Build a URL/OSS-safe, collision-free relative shard key for a document or history bucket.
 */
export function buildRelativeShardKey(dir: string, rawId: string): string {
  const id = String(rawId || 'unknown');
  const safePrefix = id
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, 48) || 'item';
  const suffix = computeEntityHash(id).slice(0, 10);
  return `${dir}/${safePrefix}_${suffix}.bin`;
}

export function buildFullObjectKey(basePath: string, relKey: string): string {
  const cleanBase = String(basePath || '').replace(/^\/+|\/+$/g, '');
  const cleanRel = String(relKey || '').replace(/^\/+/, '');
  return cleanBase ? `${cleanBase}/${cleanRel}` : cleanRel;
}

export function groupHistoriesByDocId(
  histories: Array<Record<string, unknown>> = []
): Map<string, Array<Record<string, unknown>>> {
  const map = new Map<string, Array<Record<string, unknown>>>();
  for (const item of histories) {
    if (!item || typeof item !== 'object' || !item.id) continue;
    const docId = String(item.docId || '_orphan');
    let list = map.get(docId);
    if (!list) {
      list = [];
      map.set(docId, list);
    }
    list.push(item);
  }
  for (const [docId, list] of map.entries()) {
    list.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    map.set(docId, list);
  }
  return map;
}

export function getHistoryItemTimestamp(item: Record<string, unknown>): number {
  return Number(item?.updatedAt) || Number(item?.createdAt) || 0;
}

export function computeHistoryBucketMeta(items: Array<Record<string, unknown>>): {
  hash: string;
  updatedAt: number;
  count: number;
} {
  const sorted = [...items]
    .filter((item) => item && typeof item === 'object' && item.id)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let maxTs = 0;
  for (const item of sorted) {
    const ts = getHistoryItemTimestamp(item);
    if (ts > maxTs) maxTs = ts;
  }
  return {
    hash: computeEntityHash(sorted),
    updatedAt: maxTs,
    count: sorted.length,
  };
}

export function isValidManifestV2(data: unknown): data is OssManifestV2 {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.version === 2 &&
    Boolean(obj.docs && typeof obj.docs === 'object' && !Array.isArray(obj.docs)) &&
    Boolean(obj.histories && typeof obj.histories === 'object' && !Array.isArray(obj.histories))
  );
}

export interface PlannedDocUpload {
  id: string;
  doc: Record<string, unknown>;
  relKey: string;
  fullKey: string;
  hash: string;
  updatedAt: number;
  isDeleted: boolean;
}

export interface PlannedDocDownload {
  id: string;
  relKey: string;
  fullKey: string;
  remoteEntry: ManifestDocEntry;
}

export interface IncrementalDocPlan {
  keptLocalDocs: Array<{ doc: Record<string, unknown>; entry: ManifestDocEntry }>;
  docsToUpload: PlannedDocUpload[];
  docsToDownload: PlannedDocDownload[];
  staleRemoteKeysToDelete: string[];
  hasManifestMutation: boolean;
}

/**
 * Pure incremental planner for documents: compares local docs against remote manifest-v2
 * entries + tombstones so only modified/new docs are downloaded or uploaded.
 */
export function planIncrementalDocSync(params: {
  localDocs: Array<Record<string, unknown>>;
  remoteManifestDocs: Record<string, ManifestDocEntry>;
  localTombstones: Record<string, number>;
  remoteTombstones: Record<string, number>;
  basePath: string;
}): IncrementalDocPlan {
  const {
    localDocs = [],
    remoteManifestDocs = {},
    localTombstones = {},
    remoteTombstones = {},
    basePath,
  } = params;

  const localMap = new Map<string, Record<string, unknown>>();
  for (const doc of localDocs) {
    if (doc && typeof doc === 'object' && doc.id) {
      localMap.set(String(doc.id), doc);
    }
  }

  const allIds = new Set<string>([
    ...localMap.keys(),
    ...Object.keys(remoteManifestDocs || {}),
  ]);

  const keptLocalDocs: Array<{ doc: Record<string, unknown>; entry: ManifestDocEntry }> = [];
  const docsToUpload: PlannedDocUpload[] = [];
  const docsToDownload: PlannedDocDownload[] = [];
  const staleRemoteKeysToDelete: string[] = [];
  let hasManifestMutation = false;

  for (const id of allIds) {
    const local = localMap.get(id);
    const remoteEntry = remoteManifestDocs?.[id];
    const localDeletedAt = Number(localTombstones?.[id]) || 0;
    const cloudDeletedAt = Number(remoteTombstones?.[id]) || 0;

    if (local && remoteEntry) {
      const localTs = Number(local.updatedAt) || 0;
      const cloudTs = Number(remoteEntry.updatedAt) || 0;
      const localHash = computeEntityHash(local);
      const isDeleted = Boolean(local.isDeleted || local.is_deleted);

      if (remoteEntry.hash && localHash === remoteEntry.hash) {
        // Exact content match -> zero network transfer!
        keptLocalDocs.push({ doc: local, entry: remoteEntry });
        continue;
      }

      if (localTs >= cloudTs) {
        const relKey = remoteEntry.key || buildRelativeShardKey(OSS_DOCS_DIR, id);
        docsToUpload.push({
          id,
          doc: local,
          relKey,
          fullKey: buildFullObjectKey(basePath, relKey),
          hash: localHash,
          updatedAt: localTs,
          isDeleted,
        });
        hasManifestMutation = true;
      } else {
        const relKey = remoteEntry.key || buildRelativeShardKey(OSS_DOCS_DIR, id);
        docsToDownload.push({
          id,
          relKey,
          fullKey: buildFullObjectKey(basePath, relKey),
          remoteEntry,
        });
      }
    } else if (local && !remoteEntry) {
      const localTs = Number(local.updatedAt) || 0;
      if (cloudDeletedAt > localTs) {
        // Deleted on cloud after local edit -> drop locally
        continue;
      }
      const relKey = buildRelativeShardKey(OSS_DOCS_DIR, id);
      docsToUpload.push({
        id,
        doc: local,
        relKey,
        fullKey: buildFullObjectKey(basePath, relKey),
        hash: computeEntityHash(local),
        updatedAt: localTs,
        isDeleted: Boolean(local.isDeleted || local.is_deleted),
      });
      hasManifestMutation = true;
    } else if (!local && remoteEntry) {
      const cloudTs = Number(remoteEntry.updatedAt) || 0;
      if (localDeletedAt >= cloudTs) {
        // Permanently deleted locally -> remove from manifest and best-effort delete shard
        hasManifestMutation = true;
        if (remoteEntry.key) {
          staleRemoteKeysToDelete.push(buildFullObjectKey(basePath, remoteEntry.key));
        }
        continue;
      }
      const relKey = remoteEntry.key || buildRelativeShardKey(OSS_DOCS_DIR, id);
      docsToDownload.push({
        id,
        relKey,
        fullKey: buildFullObjectKey(basePath, relKey),
        remoteEntry,
      });
    }
  }

  return {
    keptLocalDocs,
    docsToUpload,
    docsToDownload,
    staleRemoteKeysToDelete,
    hasManifestMutation,
  };
}

export interface PlannedHistoryUpload {
  docId: string;
  items: Array<Record<string, unknown>>;
  relKey: string;
  fullKey: string;
  hash: string;
  updatedAt: number;
  count: number;
}

export interface PlannedHistoryDownload {
  docId: string;
  localItems: Array<Record<string, unknown>>;
  relKey: string;
  fullKey: string;
  remoteEntry: ManifestHistoryEntry;
}

export interface IncrementalHistoryPlan {
  keptLocalBuckets: Array<{
    docId: string;
    items: Array<Record<string, unknown>>;
    entry: ManifestHistoryEntry;
  }>;
  bucketsToUpload: PlannedHistoryUpload[];
  bucketsToDownload: PlannedHistoryDownload[];
  staleRemoteKeysToDelete: string[];
  hasManifestMutation: boolean;
}

/**
 * Pure incremental planner for per-document history shards.
 */
export function planIncrementalHistorySync(params: {
  localHistories: Array<Record<string, unknown>>;
  remoteManifestHistories: Record<string, ManifestHistoryEntry>;
  localHistoryTombstones: Record<string, number>;
  remoteHistoryTombstones: Record<string, number>;
  localClearedHistoryDocs: Record<string, number>;
  remoteClearedHistoryDocs: Record<string, number>;
  basePath: string;
}): IncrementalHistoryPlan {
  const {
    localHistories = [],
    remoteManifestHistories = {},
    localHistoryTombstones = {},
    remoteHistoryTombstones = {},
    localClearedHistoryDocs = {},
    remoteClearedHistoryDocs = {},
    basePath,
  } = params;

  const groupedLocal = groupHistoriesByDocId(localHistories);
  const allDocIds = new Set<string>([
    ...groupedLocal.keys(),
    ...Object.keys(remoteManifestHistories || {}),
  ]);

  const keptLocalBuckets: IncrementalHistoryPlan['keptLocalBuckets'] = [];
  const bucketsToUpload: PlannedHistoryUpload[] = [];
  const bucketsToDownload: PlannedHistoryDownload[] = [];
  const staleRemoteKeysToDelete: string[] = [];
  let hasManifestMutation = false;

  for (const docId of allDocIds) {
    const rawLocalItems = groupedLocal.get(docId) || [];
    const remoteClearedAt = Number(remoteClearedHistoryDocs?.[docId]) || 0;
    const localClearedAt = Number(localClearedHistoryDocs?.[docId]) || 0;

    // Filter out local items already superseded by remote tombstones or cloud history clear
    const survivingLocal = rawLocalItems.filter((item) => {
      const ts = getHistoryItemTimestamp(item);
      const id = String(item.id);
      const cloudDeletedAt = Number(remoteHistoryTombstones?.[id]) || 0;
      if (cloudDeletedAt > ts) return false;
      if (remoteClearedAt > ts) return false;
      return true;
    });

    const remoteEntry = remoteManifestHistories?.[docId];

    if (!remoteEntry) {
      if (survivingLocal.length === 0) continue;
      const meta = computeHistoryBucketMeta(survivingLocal);
      const relKey = buildRelativeShardKey(OSS_HISTORIES_DIR, docId);
      bucketsToUpload.push({
        docId,
        items: survivingLocal,
        relKey,
        fullKey: buildFullObjectKey(basePath, relKey),
        hash: meta.hash,
        updatedAt: meta.updatedAt,
        count: meta.count,
      });
      hasManifestMutation = true;
      continue;
    }

    // Check if local explicitly cleared all history for this doc after remote's latest entry
    if (survivingLocal.length === 0 && localClearedAt >= (Number(remoteEntry.updatedAt) || 0)) {
      hasManifestMutation = true;
      if (remoteEntry.key) {
        staleRemoteKeysToDelete.push(buildFullObjectKey(basePath, remoteEntry.key));
      }
      continue;
    }

    // Check if any local history tombstone might affect remote items
    const hasLocalDeletionSinceRemote = Object.values(localHistoryTombstones || {}).some(
      (ts) => Number(ts) > 0
    );

    if (survivingLocal.length > 0 && remoteEntry.hash) {
      const localMeta = computeHistoryBucketMeta(survivingLocal);
      if (
        localMeta.hash === remoteEntry.hash &&
        localClearedAt < (Number(remoteEntry.updatedAt) || 0) &&
        !hasLocalDeletionSinceRemote
      ) {
        keptLocalBuckets.push({ docId, items: survivingLocal, entry: remoteEntry });
        continue;
      }
    }

    // Bucket differs or remote-only -> download this single docId's history shard and reconcile
    const relKey = remoteEntry.key || buildRelativeShardKey(OSS_HISTORIES_DIR, docId);
    bucketsToDownload.push({
      docId,
      localItems: survivingLocal,
      relKey,
      fullKey: buildFullObjectKey(basePath, relKey),
      remoteEntry,
    });
  }

  return {
    keptLocalBuckets,
    bucketsToUpload,
    bucketsToDownload,
    staleRemoteKeysToDelete,
    hasManifestMutation,
  };
}

/**
 * Compare two manifests ignoring `updatedAt` so identical sync states skip manifest uploads.
 */
export function hasManifestChanged(
  prevManifest: OssManifestV2 | null | undefined,
  nextManifest: OssManifestV2
): boolean {
  if (!prevManifest) return true;
  const stripUpdatedAt = (m: OssManifestV2) => ({
    version: m.version,
    docs: m.docs,
    histories: m.histories,
    groups: m.groups,
    customThemes: m.customThemes,
    customPlatforms: m.customPlatforms,
    tombstones: m.tombstones,
  });
  return computeEntityHash(stripUpdatedAt(prevManifest)) !== computeEntityHash(stripUpdatedAt(nextManifest));
}

/**
 * Aggregate compression & incremental telemetry across all uploaded shards + manifest.
 */
export function aggregateIncrementalUploadStats(
  encodedPayloads: EncodedWorkspacePayload[],
  extra: Partial<IncrementalUploadStats> = {}
): IncrementalUploadStats {
  let rawBytes = 0;
  let uploadedBytes = 0;
  let anyCompressed = false;

  for (const enc of encodedPayloads) {
    if (!enc) continue;
    rawBytes += Number(enc.rawBytes) || 0;
    uploadedBytes += Number(enc.encodedBytes) || 0;
    if (enc.compressed) anyCompressed = true;
  }

  const savedBytes = Math.max(0, rawBytes - uploadedBytes);
  const savedPercent = rawBytes > 0 ? Math.round((savedBytes / rawBytes) * 100) : 0;

  return {
    compressed: anyCompressed && uploadedBytes < rawBytes,
    rawBytes,
    uploadedBytes,
    savedBytes,
    savedPercent,
    incremental: true,
    ...extra,
  };
}

/**
 * Run async tasks with bounded concurrency while preserving result order.
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (!items.length) return [];
  const limit = Math.max(1, Math.min(items.length, Math.floor(concurrency) || 1));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const current = nextIndex;
      if (current >= items.length) break;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

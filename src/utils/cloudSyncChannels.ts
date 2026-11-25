import { formatCompactSyncTime, getCloudProviderLabel } from './cloudSyncDisplay';

export const CLOUD_SYNC_VERIFIED_STORAGE_KEY = 'nicemd_cloud_sync_verified_v1';

export interface VerifiedChannelRecord {
  verifiedAt: number;
  fingerprint: string;
  failedFingerprint?: string;
}

export type VerifiedChannelMap = Record<string, VerifiedChannelRecord>;

export interface ChannelSourceEntry {
  id: string;
  config: Record<string, unknown> | null | undefined;
  hasCredentials: boolean;
  enabled: boolean;
  lastSyncTime?: number | string | null;
}

export interface AvailableCloudChannel {
  id: string;
  label: string;
  active: boolean;
  enabled: boolean;
  verified: boolean;
  verifiedAt: number;
  lastSyncTime: number;
  shortTime: string;
}

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1aHex(input: string): string {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const IGNORED_CONFIG_KEYS = new Set(['enabled', 'autoSync', 'autoSyncDebounceMs', '__secured']);

/**
 * Compute a one-way FNV-1a fingerprint of a provider's connection/credential fields
 * without storing any plaintext secrets.
 */
export function computeCloudConfigFingerprint(
  providerId: string,
  config: Record<string, unknown> | null | undefined
): string {
  if (!config || typeof config !== 'object') return `${providerId}:empty`;
  const entries = Object.keys(config)
    .filter((key) => !IGNORED_CONFIG_KEYS.has(key))
    .sort()
    .map((key) => `${key}=${String(config[key] ?? '').trim()}`);
  return `${providerId}:${fnv1aHex(entries.join('\n'))}`;
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

export function loadVerifiedCloudMap(storage?: Storage | null): VerifiedChannelMap {
  const store = resolveStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(CLOUD_SYNC_VERIFIED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: VerifiedChannelMap = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<VerifiedChannelRecord>;
      out[id] = {
        verifiedAt: Number(rec.verifiedAt) || 0,
        fingerprint: typeof rec.fingerprint === 'string' ? rec.fingerprint : '',
        failedFingerprint: typeof rec.failedFingerprint === 'string' ? rec.failedFingerprint : undefined,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function saveVerifiedCloudMap(map: VerifiedChannelMap, storage?: Storage | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(CLOUD_SYNC_VERIFIED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota/private-mode storage failures
  }
}

export function recordCloudConnectionVerified(
  providerId: string,
  config: Record<string, unknown> | null | undefined,
  timestamp: number = Date.now(),
  storage?: Storage | null
): void {
  if (!providerId) return;
  const map = loadVerifiedCloudMap(storage);
  map[providerId] = {
    verifiedAt: Number(timestamp) > 0 ? Number(timestamp) : Date.now(),
    fingerprint: computeCloudConfigFingerprint(providerId, config),
  };
  saveVerifiedCloudMap(map, storage);
}

export function markCloudConnectionFailed(
  providerId: string,
  config: Record<string, unknown> | null | undefined,
  storage?: Storage | null
): void {
  if (!providerId) return;
  const map = loadVerifiedCloudMap(storage);
  const existing = map[providerId];
  map[providerId] = {
    verifiedAt: existing?.verifiedAt || 0,
    fingerprint: '',
    failedFingerprint: computeCloudConfigFingerprint(providerId, config),
  };
  saveVerifiedCloudMap(map, storage);
}

export function clearCloudConnectionVerified(
  providerId: string,
  storage?: Storage | null
): void {
  if (!providerId) return;
  const map = loadVerifiedCloudMap(storage);
  if (providerId in map) {
    delete map[providerId];
    saveVerifiedCloudMap(map, storage);
  }
}

export function isCloudConnectionVerified(
  providerId: string,
  config: Record<string, unknown> | null | undefined,
  lastSyncTime: number | string | null | undefined = 0,
  storage?: Storage | null
): boolean {
  const fp = computeCloudConfigFingerprint(providerId, config);
  const map = loadVerifiedCloudMap(storage);
  const entry = map[providerId];
  if (entry?.failedFingerprint && entry.failedFingerprint === fp) {
    return false;
  }
  if (entry && entry.verifiedAt > 0 && (!entry.fingerprint || entry.fingerprint === fp)) {
    return true;
  }
  const syncTs = Number(lastSyncTime);
  if (Number.isFinite(syncTs) && syncTs > 0) {
    return true;
  }
  return false;
}

export function buildAvailableCloudChannels(params: {
  activeProvider: string;
  providers: ChannelSourceEntry[];
  storage?: Storage | null;
  nowDate?: Date;
}): AvailableCloudChannel[] {
  const { activeProvider, providers, storage, nowDate } = params;
  const map = loadVerifiedCloudMap(storage);

  const configured = providers
    .filter((item) => item.hasCredentials)
    .map((item) => {
      const fp = computeCloudConfigFingerprint(item.id, item.config);
      const entry = map[item.id];
      const syncTs = Number(item.lastSyncTime) || 0;
      const failedSameConfig = Boolean(entry?.failedFingerprint && entry.failedFingerprint === fp);
      const explicitVerified = Boolean(
        entry &&
        entry.verifiedAt > 0 &&
        (!entry.fingerprint || entry.fingerprint === fp)
      );
      const verified = !failedSameConfig && (explicitVerified || syncTs > 0);
      const verifiedAt = explicitVerified ? entry!.verifiedAt : (syncTs > 0 ? syncTs : 0);

      return {
        id: item.id,
        label: getCloudProviderLabel(item.id),
        active: item.id === activeProvider,
        enabled: Boolean(item.enabled),
        verified,
        verifiedAt,
        lastSyncTime: syncTs,
        shortTime: syncTs > 0 ? formatCompactSyncTime(syncTs, nowDate) : '',
      };
    });

  // Put connection-verified channels before untested channels while preserving canonical provider order within each group.
  const verifiedList = configured.filter((ch) => ch.verified);
  const untestedList = configured.filter((ch) => !ch.verified);
  return [...verifiedList, ...untestedList];
}

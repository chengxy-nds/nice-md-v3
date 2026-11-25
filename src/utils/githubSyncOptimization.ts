export const DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS = 2000;
export const DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS = 20000;
export const MIN_GITHUB_AUTO_SYNC_DEBOUNCE_MS = 5000;
export const MAX_GITHUB_AUTO_SYNC_DEBOUNCE_MS = 120000;

export interface GithubSyncIntervalOption {
  value: number;
  label: string;
}

export const GITHUB_AUTO_SYNC_INTERVAL_OPTIONS: readonly GithubSyncIntervalOption[] = [
  { value: 10000, label: '10 秒' },
  { value: 20000, label: '20 秒（推荐）' },
  { value: 30000, label: '30 秒' },
  { value: 60000, label: '60 秒' },
];

export interface CachedBlobEntry {
  sha: string;
  text: string;
  ts: number;
}

export interface CachedGithubRepoSnapshot {
  repoKey: string;
  branch: string;
  isEmpty: boolean;
  commitSha: string | null;
  treeSha: string | null;
  committedAt: number;
  repoInfo?: Record<string, unknown> | null;
  treeEntries?: Array<[string, { path: string; sha: string; type?: string }]>;
  manifest?: Record<string, unknown> | null;
  docs?: unknown[];
  groups?: unknown[];
  histories?: unknown[];
  customThemes?: unknown[];
  customPlatforms?: unknown[];
  tombstones?: Record<string, unknown>;
}

export type SquashPlan =
  | { action: 'empty' }
  | { action: 'already-single'; commitSha: string; treeSha: string }
  | { action: 'squash'; commitSha: string; treeSha: string };

export function normalizeGithubDebounceMs(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS;
  }
  const rounded = Math.round(num);
  if (rounded < MIN_GITHUB_AUTO_SYNC_DEBOUNCE_MS) return MIN_GITHUB_AUTO_SYNC_DEBOUNCE_MS;
  if (rounded > MAX_GITHUB_AUTO_SYNC_DEBOUNCE_MS) return MAX_GITHUB_AUTO_SYNC_DEBOUNCE_MS;
  return rounded;
}

export function resolveAutoSyncDebounceMs(
  provider: string,
  config?: { autoSyncDebounceMs?: unknown } | null
): number {
  if (provider === 'github') {
    return normalizeGithubDebounceMs(config?.autoSyncDebounceMs);
  }
  return DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS;
}

export function pruneBlobCacheEntries(
  entries: readonly CachedBlobEntry[],
  maxEntries = 600,
  maxTotalChars = 6 * 1024 * 1024
): CachedBlobEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const limitEntries = Math.max(1, Math.floor(maxEntries));
  const limitChars = Math.max(1, Math.floor(maxTotalChars));

  const deduped = new Map<string, CachedBlobEntry>();
  for (const item of entries) {
    if (!item || typeof item.sha !== 'string' || !item.sha || typeof item.text !== 'string') continue;
    const ts = Number.isFinite(Number(item.ts)) ? Number(item.ts) : 0;
    const prev = deduped.get(item.sha);
    if (!prev || ts >= prev.ts) {
      deduped.set(item.sha, { sha: item.sha, text: item.text, ts });
    }
  }

  const sorted = Array.from(deduped.values()).sort((a, b) => b.ts - a.ts);
  const kept: CachedBlobEntry[] = [];
  let totalChars = 0;

  for (const item of sorted) {
    if (kept.length >= limitEntries) break;
    const len = item.text.length;
    if (len > limitChars) continue;
    if (totalChars + len > limitChars) {
      continue;
    }
    kept.push(item);
    totalChars += len;
  }

  return kept;
}

export function canReuseCachedSnapshot(
  cached: Partial<CachedGithubRepoSnapshot> | null | undefined,
  expectedRepoKey: string,
  remoteCommitSha: string | null | undefined
): boolean {
  if (!cached || cached.isEmpty) return false;
  if (!expectedRepoKey || cached.repoKey !== expectedRepoKey) return false;
  if (!remoteCommitSha || cached.commitSha !== remoteCommitSha) return false;
  if (!cached.branch || !cached.treeSha) return false;
  if (!Array.isArray(cached.docs) || !Array.isArray(cached.groups)) return false;
  if (!Array.isArray(cached.treeEntries)) return false;
  return true;
}

export function planSquashCommit(headState: {
  isEmpty?: boolean;
  commitSha?: string | null;
  treeSha?: string | null;
  parentCount?: number;
} | null | undefined): SquashPlan {
  if (!headState || headState.isEmpty || !headState.commitSha || !headState.treeSha) {
    return { action: 'empty' };
  }
  if (Number(headState.parentCount) === 0) {
    return {
      action: 'already-single',
      commitSha: headState.commitSha,
      treeSha: headState.treeSha,
    };
  }
  return {
    action: 'squash',
    commitSha: headState.commitSha,
    treeSha: headState.treeSha,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS,
  DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS,
  MIN_GITHUB_AUTO_SYNC_DEBOUNCE_MS,
  MAX_GITHUB_AUTO_SYNC_DEBOUNCE_MS,
  normalizeGithubDebounceMs,
  resolveAutoSyncDebounceMs,
  pruneBlobCacheEntries,
  canReuseCachedSnapshot,
  planSquashCommit,
} from './githubSyncOptimization';

test('normalizeGithubDebounceMs falls back and clamps safely', () => {
  assert.equal(normalizeGithubDebounceMs(undefined), DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(normalizeGithubDebounceMs(0), DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(normalizeGithubDebounceMs('bad'), DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(normalizeGithubDebounceMs(1000), MIN_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(normalizeGithubDebounceMs(30000), 30000);
  assert.equal(normalizeGithubDebounceMs(999999), MAX_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
});

test('resolveAutoSyncDebounceMs only lengthens GitHub and leaves other providers at 2s', () => {
  assert.equal(resolveAutoSyncDebounceMs('github', {}), DEFAULT_GITHUB_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(resolveAutoSyncDebounceMs('github', { autoSyncDebounceMs: 60000 }), 60000);
  assert.equal(resolveAutoSyncDebounceMs('neon', { autoSyncDebounceMs: 60000 }), DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(resolveAutoSyncDebounceMs('tidb', null), DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS);
  assert.equal(resolveAutoSyncDebounceMs('oss', undefined), DEFAULT_CLOUD_AUTO_SYNC_DEBOUNCE_MS);
});

test('pruneBlobCacheEntries deduplicates, keeps newest entries, and respects entry and char budgets', () => {
  const entries = [
    { sha: 'a', text: 'old-a', ts: 10 },
    { sha: 'a', text: 'new-a', ts: 50 },
    { sha: 'b', text: '123456', ts: 40 },
    { sha: 'c', text: '1234567890', ts: 30 },
    { sha: 'd', text: 'ok', ts: 20 },
  ];

  // Max 3 entries, max 13 chars -> keeps 'a' (5 chars, ts=50), 'b' (6 chars, ts=40), skips 'c' (10 chars), keeps 'd' (2 chars, ts=20)
  const pruned = pruneBlobCacheEntries(entries, 3, 13);
  assert.deepEqual(
    pruned.map((item) => item.sha),
    ['a', 'b', 'd']
  );
  assert.equal(pruned[0].text, 'new-a');
});

test('canReuseCachedSnapshot validates repoKey, commitSha, and required snapshot arrays', () => {
  const validSnapshot = {
    repoKey: 'u/r/main/',
    branch: 'main',
    isEmpty: false,
    commitSha: 'sha-123',
    treeSha: 'tree-123',
    committedAt: 1000,
    docs: [],
    groups: [],
    treeEntries: [],
  };

  assert.equal(canReuseCachedSnapshot(validSnapshot, 'u/r/main/', 'sha-123'), true);
  assert.equal(canReuseCachedSnapshot(validSnapshot, 'u/r/main/', 'sha-999'), false);
  assert.equal(canReuseCachedSnapshot(validSnapshot, 'u/other/main/', 'sha-123'), false);
  assert.equal(canReuseCachedSnapshot({ ...validSnapshot, isEmpty: true }, 'u/r/main/', 'sha-123'), false);
  assert.equal(canReuseCachedSnapshot({ ...validSnapshot, treeEntries: undefined }, 'u/r/main/', 'sha-123'), false);
});

test('planSquashCommit distinguishes empty repo, single root commit, and multi-commit history', () => {
  assert.deepEqual(planSquashCommit({ isEmpty: true, commitSha: null, treeSha: null, parentCount: 0 }), {
    action: 'empty',
  });
  assert.deepEqual(planSquashCommit({ isEmpty: false, commitSha: 'c1', treeSha: 't1', parentCount: 0 }), {
    action: 'already-single',
    commitSha: 'c1',
    treeSha: 't1',
  });
  assert.deepEqual(planSquashCommit({ isEmpty: false, commitSha: 'c2', treeSha: 't2', parentCount: 1 }), {
    action: 'squash',
    commitSha: 'c2',
    treeSha: 't2',
  });
});

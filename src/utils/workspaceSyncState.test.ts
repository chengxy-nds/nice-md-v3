import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickFresherWorkspaceRecord,
  shouldDeferDefaultSeed,
  shouldTriggerVisibilitySync,
  evictHistoryKeysFromStorage
} from './workspaceSyncState';

test('pickFresherWorkspaceRecord prefers IndexedDB when localStorage froze on older timestamp', () => {
  const result = pickFresherWorkspaceRecord(
    { items: [{ id: 'new' }], savedAt: 2000, exists: true },
    { items: [{ id: 'old' }], savedAt: 1000, exists: true }
  );
  assert.equal(result.source, 'idb');
  assert.deepEqual(result.items, [{ id: 'new' }]);
  assert.equal(result.shouldBackfillLocalStorage, true);
  assert.equal(result.shouldBackfillIdb, false);
});

test('pickFresherWorkspaceRecord prefers localStorage when beforeunload wrote newer timestamp', () => {
  const result = pickFresherWorkspaceRecord(
    { items: [{ id: 'older' }], savedAt: 1000, exists: true },
    { items: [{ id: 'fresh' }], savedAt: 3000, exists: true }
  );
  assert.equal(result.source, 'localStorage');
  assert.deepEqual(result.items, [{ id: 'fresh' }]);
  assert.equal(result.shouldBackfillIdb, true);
  assert.equal(result.shouldBackfillLocalStorage, false);
});

test('pickFresherWorkspaceRecord migrates legacy localStorage data when IndexedDB is empty', () => {
  const result = pickFresherWorkspaceRecord(
    null,
    { items: [{ id: 'legacy' }], savedAt: 0, exists: true }
  );
  assert.equal(result.source, 'localStorage');
  assert.deepEqual(result.items, [{ id: 'legacy' }]);
  assert.equal(result.shouldBackfillIdb, true);
});

test('shouldDeferDefaultSeed only defers when local is empty and cloud sync is enabled', () => {
  assert.equal(shouldDeferDefaultSeed({ localDocCount: 0, cloudSyncEnabled: true }), true);
  assert.equal(shouldDeferDefaultSeed({ localDocCount: 0, cloudSyncEnabled: false }), false);
  assert.equal(shouldDeferDefaultSeed({ localDocCount: 2, cloudSyncEnabled: true }), false);
});

test('shouldTriggerVisibilitySync respects visibility, lock states, and cooldown', () => {
  const base = {
    hidden: false,
    cloudSyncEnabled: true,
    isSyncing: false,
    isLocalSaving: false,
    lastSyncAt: 100_000,
    now: 120_000,
    minIntervalMs: 15_000
  };
  assert.equal(shouldTriggerVisibilitySync(base), true);
  assert.equal(shouldTriggerVisibilitySync({ ...base, hidden: true }), false);
  assert.equal(shouldTriggerVisibilitySync({ ...base, cloudSyncEnabled: false }), false);
  assert.equal(shouldTriggerVisibilitySync({ ...base, isSyncing: true }), false);
  assert.equal(shouldTriggerVisibilitySync({ ...base, isLocalSaving: true }), false);
  assert.equal(shouldTriggerVisibilitySync({ ...base, now: 110_000 }), false);
  assert.equal(shouldTriggerVisibilitySync({ ...base, lastSyncAt: 0, now: 1_000 }), true);
});

test('evictHistoryKeysFromStorage removes only history keys', () => {
  const data = new Map<string, string>([
    ['nicemd_documents', '[]'],
    ['nicemd_history_doc1', '[]'],
    ['nicemd_history_doc2', '[]'],
    ['nicemd_groups', '[]']
  ]);
  const storage = {
    get length() { return data.size; },
    key(index: number) { return Array.from(data.keys())[index] ?? null; },
    removeItem(k: string) { data.delete(k); }
  };
  const removed = evictHistoryKeysFromStorage(storage);
  assert.equal(removed, 2);
  assert.deepEqual(Array.from(data.keys()).sort(), ['nicemd_documents', 'nicemd_groups']);
});

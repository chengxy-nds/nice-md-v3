import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialTabState, reconcileTabsAfterSync } from './tabRestoreState.ts';

test('resolveInitialTabState respects persisted empty tabs even if stale activeDocId lingers', () => {
  const result = resolveInitialTabState({
    persistedTabsExist: true,
    rawSavedTabs: [],
    savedActiveId: 'doc-1',
    activeDocIds: ['doc-1', 'doc-2']
  });
  assert.deepEqual(result, { openTabIds: [], activeDocId: null });
});

test('resolveInitialTabState returns empty when persisted tabs all disappeared and active doc is invalid', () => {
  const result = resolveInitialTabState({
    persistedTabsExist: true,
    rawSavedTabs: ['deleted-1'],
    savedActiveId: 'deleted-1',
    activeDocIds: ['doc-2']
  });
  assert.deepEqual(result, { openTabIds: [], activeDocId: null });
});

test('resolveInitialTabState opens first document only on brand-new unpersisted workspace', () => {
  const result = resolveInitialTabState({
    persistedTabsExist: false,
    rawSavedTabs: [],
    savedActiveId: null,
    activeDocIds: ['doc-1', 'doc-2']
  });
  assert.deepEqual(result, { openTabIds: ['doc-1'], activeDocId: 'doc-1' });
});

test('reconcileTabsAfterSync never reopens a document when user closed all tabs', () => {
  const result = reconcileTabsAfterSync({
    currentOpenTabIds: [],
    currentActiveDocId: null,
    activeDocIds: ['doc-1', 'doc-2']
  });
  assert.deepEqual(result, { openTabIds: [], activeDocId: null });
});

test('reconcileTabsAfterSync falls back to surviving tab if active doc was removed remotely', () => {
  const result = reconcileTabsAfterSync({
    currentOpenTabIds: ['doc-1', 'doc-2'],
    currentActiveDocId: 'doc-1',
    activeDocIds: ['doc-2', 'doc-3']
  });
  assert.deepEqual(result, { openTabIds: ['doc-2'], activeDocId: 'doc-2' });
});

test('reconcileTabsAfterSync enters empty state cleanly when the only open tab was deleted remotely', () => {
  const result = reconcileTabsAfterSync({
    currentOpenTabIds: ['doc-1'],
    currentActiveDocId: 'doc-1',
    activeDocIds: ['doc-2']
  });
  assert.deepEqual(result, { openTabIds: [], activeDocId: null });
});

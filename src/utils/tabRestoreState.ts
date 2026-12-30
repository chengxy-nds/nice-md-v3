/**
 * Pure tab restoration & sync reconciliation helpers.
 *
 * Guarantees that once a user explicitly closes all tabs (`openTabs = []`),
 * neither a page reload nor a background/foreground cloud sync will ever
 * force-open an unrelated document behind their back.
 */

export interface InitialTabStateInput {
  persistedTabsExist: boolean;
  rawSavedTabs: string[];
  savedActiveId: string | null;
  activeDocIds: string[];
}

export interface TabStateResult {
  openTabIds: string[];
  activeDocId: string | null;
}

export function resolveInitialTabState(input: InitialTabStateInput): TabStateResult {
  const activeSet = new Set(input.activeDocIds);
  const rawSavedTabs = Array.isArray(input.rawSavedTabs) ? input.rawSavedTabs : [];
  const validSavedTabs = rawSavedTabs.filter((id) => activeSet.has(id));
  const savedActiveValid = Boolean(input.savedActiveId && activeSet.has(input.savedActiveId));

  // If the user explicitly persisted an empty tab list (`[]`), respect it even if
  // a stale activeDocId lingered in localStorage from a race or earlier deletion.
  if (input.persistedTabsExist && rawSavedTabs.length === 0) {
    return { openTabIds: [], activeDocId: null };
  }

  if (input.persistedTabsExist && validSavedTabs.length === 0 && !savedActiveValid) {
    return { openTabIds: [], activeDocId: null };
  }

  const initialActiveId = savedActiveValid
    ? input.savedActiveId!
    : (validSavedTabs[0] || input.activeDocIds[0] || null);

  const nextTabs = [...validSavedTabs];
  if (initialActiveId && !nextTabs.includes(initialActiveId)) {
    nextTabs.push(initialActiveId);
  }

  return {
    openTabIds: nextTabs,
    activeDocId: initialActiveId
  };
}

export interface ReconcileTabsAfterSyncInput {
  currentOpenTabIds: string[];
  currentActiveDocId: string | null;
  activeDocIds: string[];
}

export function reconcileTabsAfterSync(input: ReconcileTabsAfterSyncInput): TabStateResult {
  const activeSet = new Set(input.activeDocIds);
  const currentOpenTabIds = Array.isArray(input.currentOpenTabIds) ? input.currentOpenTabIds : [];
  const survivingTabs = currentOpenTabIds.filter((id) => activeSet.has(id));

  // User has no tabs open (closed all): never reopen any document on cloud sync.
  if (currentOpenTabIds.length === 0 && !input.currentActiveDocId) {
    return { openTabIds: [], activeDocId: null };
  }

  // Current active doc still exists -> keep it and ensure it stays in tabs.
  if (input.currentActiveDocId && activeSet.has(input.currentActiveDocId)) {
    if (!survivingTabs.includes(input.currentActiveDocId)) {
      survivingTabs.push(input.currentActiveDocId);
    }
    return {
      openTabIds: survivingTabs,
      activeDocId: input.currentActiveDocId
    };
  }

  // Previously active doc was removed remotely -> fall back to another surviving tab,
  // or cleanly enter the empty-tabs state if none remain.
  const nextActiveId = survivingTabs[0] || null;
  return {
    openTabIds: survivingTabs,
    activeDocId: nextActiveId
  };
}

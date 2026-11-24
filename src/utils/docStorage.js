/**
 * Document & Group persistence via localStorage.
 * All functions are pure — no reactivity, no watchers.
 */

import { idbReadRecord, idbWriteRecord } from './workspaceIndexedDb';
import {
  pickFresherWorkspaceRecord,
  evictHistoryKeysFromStorage
} from './workspaceSyncState';

const KEYS = {
  documents: 'nicemd_documents',
  documentsSavedAt: 'nicemd_documents_saved_at',
  groups: 'nicemd_groups',
  groupsSavedAt: 'nicemd_groups_saved_at',
  activeDocId: 'nicemd_active_doc_id',
  openTabs: 'nicemd_open_tabs',
  sidebarVisible: 'nicemd_sidebar_visible_v3'
};

let hydratedDocumentsCache = null;
let hydratedGroupsCache = null;

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeGetNumber(key, fallback = 0) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    return true;
  } catch {
    // storage full or unavailable
    return false;
  }
}

function mirrorToLocalStorage(dataKey, savedAtKey, serializedItems, savedAt) {
  const payload = JSON.stringify(serializedItems);
  let ok = safeSet(dataKey, payload);
  if (!ok) {
    // Free localStorage quota by evicting redundant mirrored history snapshots (kept safely in IndexedDB)
    try {
      const evicted = evictHistoryKeysFromStorage(localStorage);
      if (evicted > 0) {
        ok = safeSet(dataKey, payload);
      }
    } catch {
      // ignore
    }
  }
  if (ok) {
    safeSet(savedAtKey, String(savedAt));
  }
  return ok;
}

function readLocalStorageRecord(dataKey, savedAtKey) {
  try {
    const raw = localStorage.getItem(dataKey);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return {
      items: parsed,
      savedAt: safeGetNumber(savedAtKey, 0),
      exists: true
    };
  } catch {
    return null;
  }
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

export function normalizeDoc(doc) {
  if (!doc) return doc;
  const isDel = Boolean(
    doc.isDeleted === true ||
    doc.isDeleted === 1 ||
    doc.isDeleted === '1' ||
    doc.isDeleted === 'true' ||
    doc.is_deleted === 1 ||
    doc.is_deleted === true ||
    doc.is_deleted === '1' ||
    doc.is_deleted === 'true'
  );
  const rawThemeId = doc.themeId || doc.theme_id || '';
  const normalizedThemeId = (rawThemeId && rawThemeId !== 'default') ? rawThemeId : 'raw-markdown';
  const normalizedCodeThemeId = doc.codeThemeId || doc.code_theme_id || doc.customStyles?.code?.codeThemeId || 'mdnice-classic';
  return {
    ...doc,
    themeId: normalizedThemeId,
    codeThemeId: normalizedCodeThemeId,
    isDeleted: isDel,
    is_deleted: isDel ? 1 : 0
  };
}

export function loadDocuments() {
  if (Array.isArray(hydratedDocumentsCache)) {
    return hydratedDocumentsCache.map(normalizeDoc);
  }
  const docs = safeGet(KEYS.documents, []);
  return (Array.isArray(docs) ? docs : []).map(normalizeDoc);
}

export function saveDocuments(docs) {
  const normalized = (Array.isArray(docs) ? docs : []).map(normalizeDoc);
  const savedAt = Date.now();
  hydratedDocumentsCache = normalized;
  void idbWriteRecord('documents', normalized, savedAt);
  mirrorToLocalStorage(KEYS.documents, KEYS.documentsSavedAt, normalized, savedAt);
}

export function loadGroups() {
  if (Array.isArray(hydratedGroupsCache)) {
    return [...hydratedGroupsCache];
  }
  return safeGet(KEYS.groups, []);
}

export function saveGroups(groups) {
  const normalized = Array.isArray(groups) ? [...groups] : [];
  const savedAt = Date.now();
  hydratedGroupsCache = normalized;
  void idbWriteRecord('groups', normalized, savedAt);
  mirrorToLocalStorage(KEYS.groups, KEYS.groupsSavedAt, normalized, savedAt);
}

/**
 * Hydrate documents and groups from IndexedDB + localStorage, selecting whichever
 * record is fresher (eliminating stale mobile localStorage snapshots after quota errors).
 */
export async function hydrateWorkspaceDocumentsAndGroups() {
  const [idbDocs, idbGroups] = await Promise.all([
    idbReadRecord('documents'),
    idbReadRecord('groups')
  ]);
  const lsDocs = readLocalStorageRecord(KEYS.documents, KEYS.documentsSavedAt);
  const lsGroups = readLocalStorageRecord(KEYS.groups, KEYS.groupsSavedAt);

  const reconciledDocs = pickFresherWorkspaceRecord(idbDocs, lsDocs);
  const reconciledGroups = pickFresherWorkspaceRecord(idbGroups, lsGroups);

  const docs = reconciledDocs.items.map(normalizeDoc);
  const groups = [...reconciledGroups.items];

  hydratedDocumentsCache = docs;
  hydratedGroupsCache = groups;

  const nowTs = Date.now();
  if (reconciledDocs.shouldBackfillIdb) {
    void idbWriteRecord('documents', docs, reconciledDocs.savedAt || nowTs);
  }
  if (reconciledDocs.shouldBackfillLocalStorage) {
    mirrorToLocalStorage(KEYS.documents, KEYS.documentsSavedAt, docs, reconciledDocs.savedAt || nowTs);
  }
  if (reconciledGroups.shouldBackfillIdb) {
    void idbWriteRecord('groups', groups, reconciledGroups.savedAt || nowTs);
  }
  if (reconciledGroups.shouldBackfillLocalStorage) {
    mirrorToLocalStorage(KEYS.groups, KEYS.groupsSavedAt, groups, reconciledGroups.savedAt || nowTs);
  }

  return { documents: docs, groups };
}

export function loadActiveDocId() {
  try {
    return localStorage.getItem(KEYS.activeDocId) || null;
  } catch {
    return null;
  }
}

export function saveActiveDocId(id) {
  try {
    localStorage.setItem(KEYS.activeDocId, id);
  } catch {
    // ignore
  }
}

export function loadOpenTabs() {
  const list = safeGet(KEYS.openTabs, []);
  return Array.isArray(list) ? list.filter(id => typeof id === 'string' && id) : [];
}

export function hasPersistedOpenTabs() {
  try {
    return localStorage.getItem(KEYS.openTabs) !== null;
  } catch {
    return false;
  }
}

export function saveOpenTabs(tabIds) {
  const clean = Array.isArray(tabIds) ? [...new Set(tabIds.filter(id => typeof id === 'string' && id))] : [];
  safeSet(KEYS.openTabs, clean);
}

export function loadSidebarVisible() {
  // 默认宽栏：整栏（logo + 导航 + 文档列表）直接展开。
  // 换了 v3 存储键，旧的 v2（默认窄）不再生效，下次打开就是宽的。
  try {
    const raw = localStorage.getItem(KEYS.sidebarVisible);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveSidebarVisible(visible) {
  try {
    localStorage.setItem(KEYS.sidebarVisible, visible ? 'true' : 'false');
  } catch {
    // ignore
  }
}

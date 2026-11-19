/**
 * Document & Group persistence via localStorage.
 * All functions are pure — no reactivity, no watchers.
 */

const KEYS = {
  documents: 'nicemd_documents',
  groups: 'nicemd_groups',
  activeDocId: 'nicemd_active_doc_id',
  openTabs: 'nicemd_open_tabs',
  sidebarVisible: 'nicemd_sidebar_visible_v3'
};

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    // storage full or unavailable — silently ignore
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
  const docs = safeGet(KEYS.documents, []);
  return (Array.isArray(docs) ? docs : []).map(normalizeDoc);
}

export function saveDocuments(docs) {
  const normalized = (Array.isArray(docs) ? docs : []).map(normalizeDoc);
  safeSet(KEYS.documents, normalized);
}

export function loadGroups() {
  return safeGet(KEYS.groups, []);
}

export function saveGroups(groups) {
  safeSet(KEYS.groups, groups);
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

import { filterOutTombstonedEntities } from './syncTombstones.js';

export const CUSTOM_PLATFORMS_STORAGE_KEY = 'nicemd_custom_platforms_v1';
export const CUSTOM_PLATFORMS_UPDATED_EVENT = 'nicemd-custom-platforms-updated';

export function isCustomPlatform(platform) {
  if (!platform || typeof platform !== 'object') return false;
  const id = String(platform.id || '').trim();
  if (!id) return false;
  return id.startsWith('custom_') || platform.isCustom === true;
}

export function normalizeCustomPlatform(raw, fallbackNow = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;

  const matchHosts = Array.isArray(raw.matchHosts)
    ? raw.matchHosts.map((h) => String(h || '').trim()).filter(Boolean)
    : String(raw.matchHosts || '')
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean);

  const selectorsObj = raw.selectors && typeof raw.selectors === 'object' ? raw.selectors : {};
  const createdAt = Number(raw.createdAt) || fallbackNow;
  const updatedAt = Number(raw.updatedAt || raw.createdAt) || createdAt;

  return {
    id,
    name: String(raw.name || '').trim() || '自建平台',
    color: String(raw.color || '').trim() || '#0ea5e9',
    writeUrl: String(raw.writeUrl || '').trim(),
    matchHosts,
    selectors: {
      title: String(selectorsObj.title || ''),
      editor: String(selectorsObj.editor || ''),
      format: selectorsObj.format === 'text/html' ? 'text/html' : 'text/plain',
    },
    isCustom: true,
    createdAt,
    updatedAt,
  };
}

export function createDefaultCustomPlatform(now = Date.now()) {
  const rand = Math.random().toString(36).slice(2, 6);
  return normalizeCustomPlatform(
    {
      id: `custom_${now.toString(36)}_${rand}`,
      name: '自建平台',
      color: '#0ea5e9',
      writeUrl: 'https://example.com/write',
      matchHosts: ['example.com'],
      selectors: {
        title: 'input.title, [placeholder*="标题"]',
        editor: '[contenteditable="true"], textarea',
        format: 'text/plain',
      },
      isCustom: true,
      createdAt: now,
      updatedAt: now,
    },
    now
  );
}

export function loadCustomPlatforms() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_PLATFORMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter(isCustomPlatform)
      .map((item) => normalizeCustomPlatform(item, now))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomPlatforms(list = [], { emit = true } = {}) {
  const now = Date.now();
  const seen = new Set();
  const normalized = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!isCustomPlatform(item)) continue;
    const clean = normalizeCustomPlatform(item, now);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    normalized.push(clean);
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_PLATFORMS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // ignore storage quota errors
  }

  if (emit && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CUSTOM_PLATFORMS_UPDATED_EVENT, { detail: normalized })
    );
  }
  return normalized;
}

export function mergeCustomPlatforms(cloudList = [], { replace = false } = {}) {
  const now = Date.now();
  const safeCloud = filterOutTombstonedEntities(
    'platforms',
    (Array.isArray(cloudList) ? cloudList : [])
      .filter(isCustomPlatform)
      .map((item) => normalizeCustomPlatform(item, now))
      .filter(Boolean),
    (item) => item.updatedAt || item.createdAt || 0
  );

  if (replace) {
    return saveCustomPlatforms(safeCloud);
  }

  const local = loadCustomPlatforms();
  const byId = new Map();

  for (const item of local) {
    byId.set(item.id, item);
  }

  for (const item of safeCloud) {
    const existing = byId.get(item.id);
    if (!existing || (Number(item.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) {
      byId.set(item.id, item);
    }
  }

  return saveCustomPlatforms(Array.from(byId.values()));
}

export function mergeWithBuiltInPlatforms(builtInList = [], customList = []) {
  const builtIns = (Array.isArray(builtInList) ? builtInList : []).filter(
    (item) => item && item.id && !isCustomPlatform(item)
  );
  const builtInIds = new Set(builtIns.map((item) => item.id));
  const now = Date.now();
  const seenCustom = new Set();
  const customs = [];

  for (const item of Array.isArray(customList) ? customList : []) {
    if (!isCustomPlatform(item)) continue;
    const clean = normalizeCustomPlatform(item, now);
    if (!clean || builtInIds.has(clean.id) || seenCustom.has(clean.id)) continue;
    seenCustom.add(clean.id);
    customs.push(clean);
  }

  return [...builtIns, ...customs];
}

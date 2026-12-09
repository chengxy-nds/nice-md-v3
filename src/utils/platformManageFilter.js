/**
 * Pure filtering, searching, partitioning, and counting helpers for
 * the Launchpad "发布平台展示管理" modal.
 */

export const MANAGE_CATEGORIES = [
  { id: 'all', label: '全部分类' },
  { id: 'tech', label: '技术社区' },
  { id: 'media', label: '媒体平台' },
  { id: 'global', label: '海外平台' },
  { id: 'cms', label: '自建博客' },
];

export const MANAGE_STATUS_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'logged_in', label: '已登录' },
  { id: 'enabled', label: '已开启' },
];

export function isPlatformAvailable(plat) {
  if (!plat) return false;
  return plat.loginStatus === 'logged_in' || plat.id === 'zip-download';
}

export function isPlatformShown(plat) {
  return isPlatformAvailable(plat) && plat.enabled === true;
}

export function resolveUserEnabledMap(
  platforms = [],
  { savedMap = null, legacyMap = null } = {}
) {
  const result = {};
  const list = Array.isArray(platforms) ? platforms : [];
  for (const plat of list) {
    if (!plat?.id) continue;
    if (savedMap && typeof savedMap === 'object') {
      result[plat.id] = savedMap[plat.id] === true;
    } else if (legacyMap && typeof legacyMap === 'object') {
      result[plat.id] = legacyMap[plat.id] === true && isPlatformAvailable(plat);
    } else {
      result[plat.id] = false;
    }
  }
  return result;
}

export function matchesManageCategory(plat, category = 'all') {
  if (!plat) return false;
  if (!category || category === 'all') return true;
  if (category === 'media') {
    return plat.category === 'media' || plat.category === 'tool';
  }
  return plat.category === category;
}

export function getManageCategoryLabel(plat) {
  if (!plat) return '';
  if (plat.category === 'tech') return '技术社区';
  if (plat.category === 'global') return '海外平台';
  if (plat.category === 'cms') return '自建博客';
  if (plat.category === 'tool') return '本地工具';
  return '媒体平台';
}

export function matchesManageQuery(plat, rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const haystacks = [plat?.name, plat?.id, plat?.username]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
  return haystacks.some((text) => text.includes(q));
}

/**
 * Filter and partition platforms into ready (logged-in / offline tool) and
 * unlogged sections while preserving relative order inside each section so
 * toggling a switch never jumps the card away from the user's cursor.
 */
export function filterAndPartitionManagePlatforms(
  platforms = [],
  { query = '', statusFilter = 'all', category = 'all' } = {}
) {
  const list = Array.isArray(platforms) ? platforms : [];

  const categoryCounts = {
    all: list.length,
    tech: 0,
    media: 0,
    global: 0,
    cms: 0,
  };

  let loggedInCount = 0;
  let enabledCount = 0;

  for (const plat of list) {
    if (plat.category === 'tech') categoryCounts.tech += 1;
    else if (plat.category === 'media' || plat.category === 'tool') categoryCounts.media += 1;
    else if (plat.category === 'global') categoryCounts.global += 1;
    else if (plat.category === 'cms') categoryCounts.cms += 1;

    if (isPlatformAvailable(plat)) {
      loggedInCount += 1;
      if (plat.enabled === true) enabledCount += 1;
    }
  }

  const ready = [];
  const unlogged = [];

  for (const plat of list) {
    if (!matchesManageCategory(plat, category)) continue;
    if (!matchesManageQuery(plat, query)) continue;

    const available = isPlatformAvailable(plat);
    const shown = available && plat.enabled === true;

    if (statusFilter === 'logged_in' && !available) continue;
    if (statusFilter === 'enabled' && !shown) continue;

    if (available) {
      ready.push(plat);
    } else {
      unlogged.push(plat);
    }
  }

  return {
    ready,
    unlogged,
    matchedCount: ready.length + unlogged.length,
    totalCount: list.length,
    loggedInCount,
    enabledCount,
    categoryCounts,
  };
}

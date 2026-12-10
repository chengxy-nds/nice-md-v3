import { groupThemesByCategory, isBuiltInTheme } from './themePresets';

/**
 * Determine whether a theme preset is user-created (editable metadata: rename/delete).
 */
export function isCustomThemePreset(theme) {
  if (!theme || !theme.id) return false;
  return Boolean(theme.isCustom || theme.id.startsWith('custom-') || !isBuiltInTheme(theme.id));
}

/**
 * Filter and group themes by tab ('all' | 'builtin' | 'custom') and search query.
 */
export function filterThemeCatalog(themeList = [], { tab = 'all', query = '' } = {}) {
  const { builtIn, custom } = groupThemesByCategory(themeList);
  const keyword = String(query || '').trim().toLowerCase();

  const matchesQuery = (theme) => {
    if (!keyword) return true;
    const haystack = [theme.name, theme.description, theme.tag, theme.id]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(keyword);
  };

  const filteredBuiltIn = builtIn.filter(matchesQuery);
  const filteredCustom = custom.filter(matchesQuery);

  let items = [];
  if (tab === 'builtin') {
    items = filteredBuiltIn;
  } else if (tab === 'custom') {
    items = filteredCustom;
  } else {
    items = [...filteredCustom, ...filteredBuiltIn];
  }

  return {
    items,
    builtIn: filteredBuiltIn,
    custom: filteredCustom,
    counts: {
      all: builtIn.length + custom.length,
      builtin: builtIn.length,
      custom: custom.length
    }
  };
}

/**
 * Generate a clean, collision-free default name when duplicating or creating a custom theme.
 */
export function buildCopiedThemeName(baseName = '自定义主题', existingThemes = []) {
  const cleanBase = String(baseName || '自定义主题').trim() || '自定义主题';
  const existingNames = new Set(
    (Array.isArray(existingThemes) ? existingThemes : [])
      .map((t) => String(t?.name || '').trim())
      .filter(Boolean)
  );

  const firstCandidate = `${cleanBase} 副本`;
  if (!existingNames.has(firstCandidate)) {
    return firstCandidate;
  }

  let suffix = 2;
  while (existingNames.has(`${cleanBase} 副本 ${suffix}`)) {
    suffix += 1;
  }
  return `${cleanBase} 副本 ${suffix}`;
}

/**
 * Validate a proposed custom theme name.
 */
export function validateThemeName(rawName, existingThemes = [], excludeThemeId = '') {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) {
    return { valid: false, reason: '请输入主题名称', name: '' };
  }
  if (trimmed.length > 40) {
    return { valid: false, reason: '名称不能超过 40 个字符', name: trimmed };
  }
  const duplicate = (Array.isArray(existingThemes) ? existingThemes : []).some(
    (t) => t && t.id !== excludeThemeId && String(t.name || '').trim() === trimmed
  );
  if (duplicate) {
    return { valid: false, reason: '已存在同名主题', name: trimmed };
  }
  return { valid: true, reason: '', name: trimmed };
}

/**
 * Resolve which theme ID should become selected/active after deleting a custom theme.
 */
export function resolveFallbackThemeAfterDelete(themeList = [], deletedThemeId = '', currentSelectedId = '') {
  const remaining = (Array.isArray(themeList) ? themeList : []).filter(
    (t) => t && t.id && t.id !== deletedThemeId
  );
  if (currentSelectedId && currentSelectedId !== deletedThemeId) {
    if (remaining.some((t) => t.id === currentSelectedId)) {
      return currentSelectedId;
    }
  }
  const preferred = remaining.find((t) => t.id === 'raw-markdown');
  return preferred ? preferred.id : (remaining[0]?.id || 'raw-markdown');
}

/**
 * Pick visual preview swatches (surface, accent, ink) for a theme card.
 */
export function extractThemeSwatches(theme) {
  const styles = theme?.styles || {};
  const custom = theme?.customStyles || {};
  return {
    bg: custom.body?.backgroundColor || styles['--bg-preview'] || styles['--bg-editor'] || '#ffffff',
    accent: custom.h1?.color || styles['--accent-color'] || '#2563eb',
    text: custom.body?.color || styles['--text-main'] || '#1f2328',
    dark: Boolean(theme?.dark)
  };
}

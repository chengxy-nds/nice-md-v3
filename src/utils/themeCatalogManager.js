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

function parseHexRgb(color) {
  if (typeof color !== 'string') return null;
  const clean = color.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  };
}

function getRelativeLuminance(color) {
  const rgb = parseHexRgb(color);
  if (!rgb) return null;
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
}

function isNearWhite(color) {
  const lum = getRelativeLuminance(color);
  return lum !== null && lum > 0.92;
}

function isDarkColor(color) {
  const lum = getRelativeLuminance(color);
  return lum !== null && lum < 0.36;
}

/**
 * Pick visual preview swatches (surface, accent, ink) for a theme card.
 */
export function extractThemeSwatches(theme) {
  const styles = theme?.styles || {};
  const custom = theme?.customStyles || {};
  const bg = custom.body?.backgroundColor || styles['--bg-preview'] || styles['--bg-editor'] || '#ffffff';
  const dark = Boolean(theme?.dark) || isDarkColor(bg);

  const h1Color = custom.h1?.color;
  const accentCandidates = [
    h1Color && (!dark && isNearWhite(h1Color) ? null : h1Color),
    custom.h1?.backgroundColor,
    custom.h2?.color,
    custom.strong?.color,
    custom.a?.color,
    styles['--accent-color']
  ].filter((c) => typeof c === 'string' && c.trim() && c.trim() !== 'transparent');

  const accent = accentCandidates[0] || '#2563eb';
  const text = custom.body?.color || custom.p?.color || styles['--text-main'] || (dark ? '#e4e4e7' : '#1f2328');

  return {
    bg,
    accent,
    text,
    dark
  };
}

/**
 * Extract richer visual tokens for rendering miniature editorial specimen cards in Theme Center.
 */
export function extractThemeSpecimen(theme) {
  const swatches = extractThemeSwatches(theme);
  const styles = theme?.styles || {};
  const typography = theme?.typography || {};
  const custom = theme?.customStyles || {};

  const fontRaw = String(custom.body?.fontFamily || styles['--font-family'] || theme?.name || '').toLowerCase();
  const isSerif = /serif|song|ming|georgia|garamond|宋体|明体|国风|纽约客|报刊|雅致|古典|茶室/.test(fontRaw);

  const h1Variant = typography.h1?.variant || (custom.h1?.backgroundColor ? 'pill' : 'underline');
  const headingStyle = h1Variant === 'pill' || h1Variant === 'badge'
    ? 'pill'
    : (h1Variant === 'bar' ? 'bar' : 'underline');

  const muted = styles['--text-muted'] || (swatches.dark ? 'rgba(255,255,255,0.48)' : 'rgba(24,24,27,0.45)');
  const tint = styles['--accent-bg'] || (swatches.dark ? 'rgba(255,255,255,0.06)' : 'rgba(24,24,27,0.04)');

  return {
    ...swatches,
    muted,
    tint,
    headingStyle,
    isSerif
  };
}


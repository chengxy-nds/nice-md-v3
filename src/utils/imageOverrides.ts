/**
 * Pure per-image style override helpers & document-scoped persistence.
 * Allows adjusting a single image instance in preview/export without mutating
 * global theme styles or polluting Markdown source, plus one-click "Apply to All".
 */

export interface ImageStyleOverride {
  margin?: string;
  borderRadius?: string;
  maxWidth?: string;
  boxShadow?: string;
  border?: string;
}

export type DocImageOverridesMap = Record<string, ImageStyleOverride>;

export const IMAGE_OVERRIDE_KEYS: ReadonlyArray<keyof ImageStyleOverride> = [
  'margin',
  'borderRadius',
  'maxWidth',
  'boxShadow',
  'border',
];

const STORAGE_KEY = 'easymd_doc_image_overrides_v1';

export const DEFAULT_IMAGE_STYLE: Required<ImageStyleOverride> = {
  margin: '0 auto',
  borderRadius: '8px',
  maxWidth: '100%',
  boxShadow: 'none',
  border: 'none',
};

export function normalizeImageOverride(raw: unknown): ImageStyleOverride {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: ImageStyleOverride = {};
  for (const key of IMAGE_OVERRIDE_KEYS) {
    const val = src[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      out[key] = val.trim();
    }
  }
  return out;
}

export function normalizeDocImageOverrides(raw: unknown): DocImageOverridesMap {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: DocImageOverridesMap = {};
  for (const [key, val] of Object.entries(src)) {
    if (!/^\d+$/.test(key)) continue;
    const normalized = normalizeImageOverride(val);
    if (Object.keys(normalized).length > 0) {
      out[key] = normalized;
    }
  }
  return out;
}

export function hasImageOverride(
  map: DocImageOverridesMap | null | undefined,
  index: number
): boolean {
  if (!map || !Number.isInteger(index) || index < 0) return false;
  const entry = map[String(index)];
  return Boolean(entry && Object.keys(normalizeImageOverride(entry)).length > 0);
}

export function countDocImageOverrides(map: DocImageOverridesMap | null | undefined): number {
  if (!map || typeof map !== 'object') return 0;
  return Object.keys(normalizeDocImageOverrides(map)).length;
}

/**
 * Merge theme/global `img` style with an optional per-image override.
 */
export function mergeImageStyle(
  globalImgStyle: Partial<ImageStyleOverride> | null | undefined,
  override: ImageStyleOverride | null | undefined
): Required<ImageStyleOverride> {
  const base = normalizeImageOverride(globalImgStyle);
  const ov = normalizeImageOverride(override);
  return {
    margin: ov.margin ?? base.margin ?? DEFAULT_IMAGE_STYLE.margin,
    borderRadius: ov.borderRadius ?? base.borderRadius ?? DEFAULT_IMAGE_STYLE.borderRadius,
    maxWidth: ov.maxWidth ?? base.maxWidth ?? DEFAULT_IMAGE_STYLE.maxWidth,
    boxShadow: ov.boxShadow ?? base.boxShadow ?? DEFAULT_IMAGE_STYLE.boxShadow,
    border: ov.border ?? base.border ?? DEFAULT_IMAGE_STYLE.border,
  };
}

/**
 * Immutably set a single property on one image's override.
 * If the new value equals the global base value, removes that property key so overrides stay minimal.
 */
export function setSingleImageStyleProp(
  map: DocImageOverridesMap | null | undefined,
  index: number,
  prop: keyof ImageStyleOverride,
  value: string,
  globalImgStyle?: Partial<ImageStyleOverride> | null
): DocImageOverridesMap {
  if (!Number.isInteger(index) || index < 0 || !IMAGE_OVERRIDE_KEYS.includes(prop)) {
    return normalizeDocImageOverrides(map);
  }
  const next = normalizeDocImageOverrides(map);
  const key = String(index);
  const current = { ...(next[key] || {}) };
  const cleanVal = String(value ?? '').trim();

  const mergedGlobal = mergeImageStyle(globalImgStyle, null);
  if (!cleanVal || cleanVal === mergedGlobal[prop]) {
    delete current[prop];
  } else {
    current[prop] = cleanVal;
  }

  if (Object.keys(current).length === 0) {
    delete next[key];
  } else {
    next[key] = current;
  }
  return next;
}

export function removeSingleImageOverride(
  map: DocImageOverridesMap | null | undefined,
  index: number
): DocImageOverridesMap {
  const next = normalizeDocImageOverrides(map);
  if (Number.isInteger(index) && index >= 0) {
    delete next[String(index)];
  }
  return next;
}

/**
 * Build inline CSS declarations for a single image's override so both preview and
 * WeChat MP paste preserve alignment, sizing, radius, shadow, and border.
 */
export function buildSingleImageOverrideCssDeclarations(
  override: ImageStyleOverride | null | undefined
): string {
  const ov = normalizeImageOverride(override);
  const decls: string[] = [];

  if (ov.margin) {
    if (ov.margin === '0 auto 0 0') {
      decls.push('margin-left: 0 !important');
      decls.push('margin-right: auto !important');
    } else if (ov.margin === '0 0 0 auto') {
      decls.push('margin-left: auto !important');
      decls.push('margin-right: 0 !important');
    } else if (ov.margin === '0 auto') {
      decls.push('margin-left: auto !important');
      decls.push('margin-right: auto !important');
    } else {
      decls.push(`margin: ${ov.margin} !important`);
    }
  }

  if (ov.maxWidth) {
    decls.push(`max-width: ${ov.maxWidth} !important`);
    if (ov.maxWidth === '100%') {
      decls.push('width: auto !important');
    } else {
      decls.push(`width: ${ov.maxWidth} !important`);
    }
    decls.push('height: auto !important');
  }

  if (ov.borderRadius) {
    decls.push(`border-radius: ${ov.borderRadius} !important`);
  }

  if (ov.boxShadow) {
    decls.push(`box-shadow: ${ov.boxShadow} !important`);
  }

  if (ov.border) {
    decls.push(`border: ${ov.border} !important`);
  }

  return decls.join('; ');
}

/**
 * Merge override declarations cleanly onto an existing inline `style` string,
 * replacing conflicting properties so WeChat UEditor receives clean inline CSS.
 */
export function applySingleImageOverrideToStyleString(
  existingStyle: string,
  override: ImageStyleOverride | null | undefined
): string {
  const ov = normalizeImageOverride(override);
  if (Object.keys(ov).length === 0) return existingStyle || '';

  const propsToStrip = new Set<string>();
  if (ov.margin) {
    propsToStrip.add('margin-left');
    propsToStrip.add('margin-right');
  }
  if (ov.maxWidth) {
    propsToStrip.add('max-width');
    propsToStrip.add('width');
    propsToStrip.add('height');
  }
  if (ov.borderRadius) propsToStrip.add('border-radius');
  if (ov.boxShadow) propsToStrip.add('box-shadow');
  if (ov.border) propsToStrip.add('border');

  const kept: string[] = [];
  for (const part of String(existingStyle || '').split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = trimmed.slice(0, colonIdx).trim().toLowerCase();
    const val = trimmed.slice(colonIdx + 1).trim();

    // If stripping margin-left/margin-right, split shorthand `margin` so margin-top/bottom are preserved
    if (ov.margin && prop === 'margin') {
      const tokens = val.replace(/\s*!important\s*$/i, '').trim().split(/\s+/);
      const top = tokens[0] || '12px';
      const bottom = tokens[2] || top;
      kept.push(`margin-top: ${top} !important`);
      kept.push(`margin-bottom: ${bottom} !important`);
      continue;
    }

    if (propsToStrip.has(prop)) continue;
    kept.push(trimmed);
  }

  const extra = buildSingleImageOverrideCssDeclarations(ov);
  if (extra) kept.push(extra);
  return kept.join('; ') + (kept.length ? ';' : '');
}

/**
 * Resolve caption text alignment for a single image's margin override.
 */
export function resolveCaptionAlignForMargin(margin?: string): 'left' | 'center' | 'right' | null {
  if (margin === '0 auto 0 0') return 'left';
  if (margin === '0 0 0 auto') return 'right';
  if (margin === '0 auto') return 'center';
  return null;
}

// ── localStorage persistence keyed by document ID ──

function readAllStoredOverrides(): Record<string, DocImageOverridesMap> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, DocImageOverridesMap> = {};
    for (const [docId, map] of Object.entries(parsed)) {
      const normalized = normalizeDocImageOverrides(map);
      if (Object.keys(normalized).length > 0) {
        result[docId] = normalized;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function loadDocImageOverrides(docId: string): DocImageOverridesMap {
  if (!docId) return {};
  const all = readAllStoredOverrides();
  return all[docId] ? { ...all[docId] } : {};
}

export function saveDocImageOverrides(
  docId: string,
  overrides: DocImageOverridesMap | null | undefined
): void {
  if (!docId || typeof localStorage === 'undefined') return;
  try {
    const all = readAllStoredOverrides();
    const normalized = normalizeDocImageOverrides(overrides);
    if (Object.keys(normalized).length === 0) {
      delete all[docId];
    } else {
      all[docId] = normalized;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

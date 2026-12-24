/**
 * Pure helper utilities for ThemeCustomizer inspector controls,
 * color palette extraction, dirty item counting, and undo/redo history.
 */
import { normalizeStylesObject } from './themeCustomizerState';

export interface ParsedCssUnit {
  num: string;
  unit: string;
  isRaw: boolean;
}

const SIMPLE_UNIT_RE = /^(-?\d+(?:\.\d+)?)\s*(px|em|rem|%|pt|vh|vw)?$/i;

export function splitCssUnitValue(rawValue: unknown, defaultUnit = 'px'): ParsedCssUnit {
  const str = String(rawValue ?? '').trim();
  if (!str) {
    return { num: '', unit: defaultUnit, isRaw: false };
  }
  const match = str.match(SIMPLE_UNIT_RE);
  if (!match) {
    return { num: str, unit: '', isRaw: true };
  }
  return {
    num: match[1],
    unit: match[2] ? match[2].toLowerCase() : defaultUnit,
    isRaw: false
  };
}

export function composeCssUnitValue(
  rawInput: unknown,
  defaultUnit = 'px',
  previousValue: unknown = ''
): string {
  const str = String(rawInput ?? '').trim();
  if (!str) return '';

  // Strip localized display unit if typed accidentally
  const cleaned = str.replace(/倍$/g, '').trim();
  if (!cleaned) return '';

  const inputMatch = cleaned.match(SIMPLE_UNIT_RE);
  if (!inputMatch) {
    // Multi-value CSS like "12px 20px" or "auto"
    return cleaned;
  }

  const numPart = inputMatch[1];
  const explicitUnit = inputMatch[2] ? inputMatch[2].toLowerCase() : '';
  if (explicitUnit) {
    return `${numPart}${explicitUnit}`;
  }

  const prevParsed = splitCssUnitValue(previousValue, defaultUnit);
  const resolvedUnit = !prevParsed.isRaw && prevParsed.unit !== undefined
    ? prevParsed.unit
    : defaultUnit;

  return resolvedUnit ? `${numPart}${resolvedUnit}` : numPart;
}

export function resolvePresetCssValue(preset: string | number, defaultUnit = 'px'): string {
  const str = String(preset ?? '').trim();
  if (!str) return '';
  const match = str.match(SIMPLE_UNIT_RE);
  if (!match) return str;
  const numPart = match[1];
  const explicitUnit = match[2] ? match[2].toLowerCase() : '';
  if (explicitUnit) return `${numPart}${explicitUnit}`;
  return defaultUnit ? `${numPart}${defaultUnit}` : numPart;
}

export function isPresetCssMatch(
  currentValue: unknown,
  preset: string | number,
  defaultUnit = 'px'
): boolean {
  const curr = splitCssUnitValue(currentValue, defaultUnit);
  const target = splitCssUnitValue(resolvePresetCssValue(preset, defaultUnit), defaultUnit);
  if (curr.isRaw || target.isRaw) {
    return String(currentValue ?? '').trim() === String(preset ?? '').trim();
  }
  return curr.num === target.num && curr.unit === target.unit;
}

export function cycleCssUnitValue(
  rawValue: unknown,
  units: string[],
  defaultUnit = 'px',
  fallbackValue = ''
): string {
  if (!Array.isArray(units) || units.length < 2) {
    return String(rawValue ?? fallbackValue ?? '').trim();
  }
  const parsed = splitCssUnitValue(rawValue || fallbackValue, defaultUnit);
  if (parsed.isRaw || !parsed.num) {
    return String(rawValue ?? fallbackValue ?? '').trim();
  }
  const idx = units.indexOf(parsed.unit);
  const nextUnit = units[(idx + 1) % units.length];
  return `${parsed.num}${nextUnit}`;
}

export interface ComboOptionItem {
  label: string;
  value: string;
}

export function matchComboOptionLabel(
  value: unknown,
  options: ComboOptionItem[],
  emptyValue = 'none'
): string {
  const normalized = String(value ?? '').trim() || emptyValue;
  const found = options.find((opt) => opt.value.trim() === normalized);
  return found ? found.label : normalized;
}

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex.toUpperCase()}`;
  }
  return null;
}

const EDITORIAL_FALLBACK_SWATCHES = [
  '#18181B',
  '#262626',
  '#52525B',
  '#94A3B8',
  '#FAF9F6',
  '#FFFFFF',
  '#2775B6',
  '#0F766E',
  '#15803D',
  '#965829',
  '#B45309',
  '#BE123C'
];

export function extractThemePaletteSwatches(
  effectiveStyles: Record<string, any> | null | undefined,
  count = 12
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushColor = (val: unknown) => {
    const hex = normalizeHexColor(val);
    if (!hex || seen.has(hex)) return;
    seen.add(hex);
    result.push(hex);
  };

  const S = effectiveStyles || {};
  const priorityPaths = [
    S.h1?.color,
    S.h2?.color,
    S.strong?.color,
    S.a?.color,
    S.p?.color,
    S.body?.color,
    S.body?.backgroundColor,
    S.h1?.backgroundColor,
    S.h2?.backgroundColor,
    S.blockquote?.borderLeftColor,
    S.blockquote?.backgroundColor,
    S.blockquote?.textColor,
    S.callout?.borderLeftColor,
    S.mark?.backgroundColor,
    S.code?.color,
    S.hr?.borderColor,
    S.th?.backgroundColor,
    S.td?.color
  ];

  for (const c of priorityPaths) {
    pushColor(c);
    if (result.length >= count) return result.slice(0, count);
  }

  for (const c of EDITORIAL_FALLBACK_SWATCHES) {
    pushColor(c);
    if (result.length >= count) break;
  }

  return result.slice(0, count);
}

export function resolveThemeAccentDotColor(effectiveStyles: Record<string, any> | null | undefined): string {
  const S = effectiveStyles || {};
  const candidates = [
    S.h2?.color,
    S.h1?.color,
    S.strong?.color,
    S.a?.color,
    S.blockquote?.borderLeftColor,
    S.p?.color
  ];
  for (const c of candidates) {
    const hex = normalizeHexColor(c);
    if (hex && hex !== '#FFFFFF' && hex !== '#FAF9F6' && hex !== '#FDFDFD') {
      return hex;
    }
  }
  return '#18181B';
}

function collectLeafEntries(obj: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (!obj || typeof obj !== 'object') return out;
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const val = record[key];
    const path = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      collectLeafEntries(val, path, out);
    } else if (val !== undefined && val !== '') {
      out.set(path, JSON.stringify(val));
    }
  }
  return out;
}

export function countModifiedStyleItems(
  currentStyles: Record<string, any> | null | undefined,
  baselineStyles: Record<string, any> | null | undefined,
  isThemeNameDirty = false
): number {
  const currNorm = normalizeStylesObject(currentStyles);
  const baseNorm = normalizeStylesObject(baselineStyles);

  const currLeaves = collectLeafEntries(currNorm);
  const baseLeaves = collectLeafEntries(baseNorm);

  const allKeys = new Set<string>([...currLeaves.keys(), ...baseLeaves.keys()]);
  let diffCount = 0;
  for (const k of allKeys) {
    if (currLeaves.get(k) !== baseLeaves.get(k)) {
      diffCount += 1;
    }
  }
  if (isThemeNameDirty) {
    diffCount += 1;
  }
  return diffCount;
}

export interface ThemeHistorySnapshot {
  stylesJson: string;
  cssText: string;
  themeName?: string;
}

export function createThemeHistoryManager(maxEntries = 40) {
  let stack: ThemeHistorySnapshot[] = [];
  let cursor = -1;

  function isSameSnapshot(a: ThemeHistorySnapshot | undefined, b: ThemeHistorySnapshot): boolean {
    if (!a) return false;
    return (
      a.stylesJson === b.stylesJson &&
      a.cssText === b.cssText &&
      (a.themeName || '') === (b.themeName || '')
    );
  }

  return {
    reset(initial: ThemeHistorySnapshot) {
      stack = [{ ...initial }];
      cursor = 0;
    },
    push(next: ThemeHistorySnapshot) {
      if (cursor >= 0 && isSameSnapshot(stack[cursor], next)) {
        return false;
      }
      if (cursor < stack.length - 1) {
        stack = stack.slice(0, cursor + 1);
      }
      stack.push({ ...next });
      if (stack.length > maxEntries) {
        const overflow = stack.length - maxEntries;
        stack = stack.slice(overflow);
      }
      cursor = stack.length - 1;
      return true;
    },
    canUndo() {
      return cursor > 0;
    },
    canRedo() {
      return cursor >= 0 && cursor < stack.length - 1;
    },
    undo(): ThemeHistorySnapshot | null {
      if (cursor <= 0) return null;
      cursor -= 1;
      return { ...stack[cursor] };
    },
    redo(): ThemeHistorySnapshot | null {
      if (cursor < 0 || cursor >= stack.length - 1) return null;
      cursor += 1;
      return { ...stack[cursor] };
    },
    size() {
      return stack.length;
    },
    index() {
      return cursor;
    }
  };
}

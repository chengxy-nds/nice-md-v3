import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPEARANCE_MODE_STORAGE_KEY,
  DEFAULT_APPEARANCE_MODE,
  DARK_THEME_STYLE_STORAGE_KEY,
  DEFAULT_DARK_THEME_STYLE,
  applyAppearanceModeWithTransition,
  loadAppearanceMode,
  loadDarkThemeStyle,
  normalizeAppearanceMode,
  normalizeDarkThemeStyle,
  resolveEffectiveColorMode,
  saveAppearanceMode,
  saveDarkThemeStyle
} from './appearanceMode';

test('normalizeAppearanceMode defaults invalid and missing values to system', () => {
  assert.equal(DEFAULT_APPEARANCE_MODE, 'system');
  assert.equal(normalizeAppearanceMode(undefined), 'system');
  assert.equal(normalizeAppearanceMode(null), 'system');
  assert.equal(normalizeAppearanceMode(''), 'system');
  assert.equal(normalizeAppearanceMode('sepia'), 'system');
  assert.equal(normalizeAppearanceMode('system'), 'system');
  assert.equal(normalizeAppearanceMode('light'), 'light');
  assert.equal(normalizeAppearanceMode('dark'), 'dark');
});

test('resolveEffectiveColorMode respects system preference and explicit overrides', () => {
  assert.equal(resolveEffectiveColorMode('system', false), 'light');
  assert.equal(resolveEffectiveColorMode('system', true), 'dark');
  assert.equal(resolveEffectiveColorMode('dark', false), 'dark');
  assert.equal(resolveEffectiveColorMode('dark', true), 'dark');
  assert.equal(resolveEffectiveColorMode('light', true), 'light');
  assert.equal(resolveEffectiveColorMode('light', false), 'light');
});

test('loadAppearanceMode and saveAppearanceMode persist cleanly via storage interface', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => (backing.has(key) ? backing.get(key)! : null),
    setItem: (key: string, val: string) => {
      backing.set(key, val);
    }
  };

  assert.equal(loadAppearanceMode(mockStorage), 'system');

  saveAppearanceMode('dark', mockStorage);
  assert.equal(backing.get(APPEARANCE_MODE_STORAGE_KEY), 'dark');
  assert.equal(loadAppearanceMode(mockStorage), 'dark');

  saveAppearanceMode('light', mockStorage);
  assert.equal(loadAppearanceMode(mockStorage), 'light');

  backing.set(APPEARANCE_MODE_STORAGE_KEY, 'corrupted-value');
  assert.equal(loadAppearanceMode(mockStorage), 'system');
});

test('dark theme style normalizes and persists Warm Graphite vs IDEA Dark cleanly', () => {
  const backing = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => (backing.has(key) ? backing.get(key)! : null),
    setItem: (key: string, val: string) => {
      backing.set(key, val);
    }
  };

  assert.equal(DEFAULT_DARK_THEME_STYLE, 'graphite');
  assert.equal(normalizeDarkThemeStyle(undefined), 'graphite');
  assert.equal(normalizeDarkThemeStyle('unknown'), 'graphite');
  assert.equal(normalizeDarkThemeStyle('idea'), 'idea');
  assert.equal(normalizeDarkThemeStyle('graphite'), 'graphite');

  assert.equal(loadDarkThemeStyle(mockStorage), 'graphite');
  saveDarkThemeStyle('idea', mockStorage);
  assert.equal(backing.get(DARK_THEME_STYLE_STORAGE_KEY), 'idea');
  assert.equal(loadDarkThemeStyle(mockStorage), 'idea');

  backing.set(DARK_THEME_STYLE_STORAGE_KEY, 'bad');
  assert.equal(loadDarkThemeStyle(mockStorage), 'graphite');
});

test('applyAppearanceModeWithTransition snaps dark state immediately without calling startViewTransition', () => {
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  let viewTransitionCalled = false;
  const mockRoot = {
    style: { colorScheme: '' },
    classList: {
      toggle: (cls: string, force?: boolean) => {
        if (force) classes.add(cls);
        else classes.delete(cls);
      },
      contains: (cls: string) => classes.has(cls)
    },
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    removeAttribute: (k: string) => attrs.delete(k),
    getAttribute: (k: string) => attrs.get(k) ?? null
  };
  const prevDoc = (globalThis as any).document;
  (globalThis as any).document = {
    documentElement: mockRoot,
    head: { appendChild: () => {} },
    createElement: () => ({ setAttribute: () => {} }),
    querySelector: () => null,
    startViewTransition: () => {
      viewTransitionCalled = true;
    }
  };
  try {
    const mode = applyAppearanceModeWithTransition('dark', { persist: false, emit: false });
    assert.equal(mode, 'dark');
    assert.equal(viewTransitionCalled, false);
    assert.equal(classes.has('dark'), true);
    assert.equal(attrs.get('data-color-mode'), 'dark');
    assert.equal(attrs.get('data-theme-switching'), '1');
  } finally {
    (globalThis as any).document = prevDoc;
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPEARANCE_MODE_STORAGE_KEY,
  DEFAULT_APPEARANCE_MODE,
  DARK_THEME_STYLE_STORAGE_KEY,
  DEFAULT_DARK_THEME_STYLE,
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

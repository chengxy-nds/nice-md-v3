import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPEARANCE_MODE_STORAGE_KEY,
  DEFAULT_APPEARANCE_MODE,
  loadAppearanceMode,
  normalizeAppearanceMode,
  resolveEffectiveColorMode,
  saveAppearanceMode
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

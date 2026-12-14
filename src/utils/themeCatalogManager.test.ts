import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isCustomThemePreset,
  filterThemeCatalog,
  buildCopiedThemeName,
  validateThemeName,
  resolveFallbackThemeAfterDelete,
  extractThemeSwatches,
  extractThemeSpecimen
} from './themeCatalogManager';

const SAMPLE_THEMES = [
  {
    id: 'raw-markdown',
    name: '极简原稿',
    builtIn: true,
    description: '清爽极简',
    styles: { '--bg-preview': '#ffffff', '--accent-color': '#18181b', '--text-main': '#27272a' }
  },
  {
    id: 'classic-indigo',
    name: '靛蓝经典',
    builtIn: true,
    description: '温暖阅读',
    styles: { '--bg-preview': '#fcfcfc', '--accent-color': '#2775b6', '--text-main': '#333333' }
  },
  {
    id: 'custom-alpha',
    name: '科技蓝周报',
    builtIn: false,
    isCustom: true,
    description: '用户自定义主题',
    customStyles: {
      body: { backgroundColor: '#f8fafc', color: '#0f172a' },
      h1: { color: '#2563eb' }
    }
  }
];

test('isCustomThemePreset separates built-in vs user custom themes', () => {
  assert.equal(isCustomThemePreset(SAMPLE_THEMES[0]), false);
  assert.equal(isCustomThemePreset(SAMPLE_THEMES[2]), true);
  assert.equal(isCustomThemePreset(null), false);
});

test('filterThemeCatalog filters by tab and search query with accurate counts', () => {
  const all = filterThemeCatalog(SAMPLE_THEMES, { tab: 'all', query: '' });
  assert.equal(all.counts.all, 3);
  assert.equal(all.counts.builtin, 2);
  assert.equal(all.counts.custom, 1);
  // Custom themes appear first in 'all' view for quick access
  assert.equal(all.items[0].id, 'custom-alpha');

  const customOnly = filterThemeCatalog(SAMPLE_THEMES, { tab: 'custom', query: '' });
  assert.deepEqual(customOnly.items.map((t) => t.id), ['custom-alpha']);

  const searched = filterThemeCatalog(SAMPLE_THEMES, { tab: 'all', query: '靛蓝' });
  assert.deepEqual(searched.items.map((t) => t.id), ['classic-indigo']);
});

test('buildCopiedThemeName avoids name collisions incrementally', () => {
  assert.equal(buildCopiedThemeName('极简原稿', SAMPLE_THEMES), '极简原稿 副本');
  const withCopy = [...SAMPLE_THEMES, { id: 'custom-2', name: '极简原稿 副本', isCustom: true }];
  assert.equal(buildCopiedThemeName('极简原稿', withCopy), '极简原稿 副本 2');
});

test('validateThemeName rejects empty, overlong, and duplicate names', () => {
  assert.equal(validateThemeName('   ', SAMPLE_THEMES).valid, false);
  assert.equal(validateThemeName('a'.repeat(41), SAMPLE_THEMES).valid, false);
  assert.equal(validateThemeName('科技蓝周报', SAMPLE_THEMES).valid, false);
  // Same theme keeping its own name is allowed
  assert.equal(validateThemeName('科技蓝周报', SAMPLE_THEMES, 'custom-alpha').valid, true);
  assert.equal(validateThemeName('品牌红专刊', SAMPLE_THEMES).valid, true);
});

test('resolveFallbackThemeAfterDelete keeps unaffected selection or falls back to raw-markdown', () => {
  assert.equal(
    resolveFallbackThemeAfterDelete(SAMPLE_THEMES, 'custom-alpha', 'classic-indigo'),
    'classic-indigo'
  );
  assert.equal(
    resolveFallbackThemeAfterDelete(SAMPLE_THEMES, 'custom-alpha', 'custom-alpha'),
    'raw-markdown'
  );
});

test('extractThemeSwatches prioritizes customStyles over static theme CSS vars', () => {
  const customSwatches = extractThemeSwatches(SAMPLE_THEMES[2]);
  assert.deepEqual(customSwatches, {
    bg: '#f8fafc',
    accent: '#2563eb',
    text: '#0f172a',
    dark: false
  });
});

test('extractThemeSwatches falls back to h2/strong/p colors and detects dark custom backgrounds', () => {
  const darkCustom = extractThemeSwatches({
    id: 'custom-night',
    name: '暗夜金',
    isCustom: true,
    customStyles: {
      body: { backgroundColor: '#161618' },
      p: { color: '#e5e5e5' },
      h2: { color: '#cfa86e' }
    }
  });
  assert.deepEqual(darkCustom, {
    bg: '#161618',
    accent: '#cfa86e',
    text: '#e5e5e5',
    dark: true
  });

  // White H1 text on light paper should fall back to H1 bg / H2 / strong accent
  const pillAccent = extractThemeSwatches({
    id: 'custom-pill',
    name: '红章主题',
    isCustom: true,
    customStyles: {
      body: { backgroundColor: '#fdfbf7' },
      h1: { color: '#ffffff', backgroundColor: '#a62b2b' },
      p: { color: '#2b2b2b' }
    }
  });
  assert.equal(pillAccent.accent, '#a62b2b');
  assert.equal(pillAccent.dark, false);
});

test('extractThemeSpecimen exposes serif detection and heading style', () => {
  const specimen = extractThemeSpecimen({
    id: 'guofeng',
    name: '国风古韵 · 朱砂',
    styles: { '--bg-preview': '#fdfbf7', '--accent-color': '#a62b2b', '--text-main': '#2c221e' },
    typography: { h1: { variant: 'bar' } }
  });
  assert.equal(specimen.isSerif, true);
  assert.equal(specimen.headingStyle, 'bar');
  assert.equal(specimen.accent, '#a62b2b');
});

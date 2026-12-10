import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitCssUnitValue,
  composeCssUnitValue,
  normalizeHexColor,
  extractThemePaletteSwatches,
  resolveThemeAccentDotColor,
  countModifiedStyleItems,
  createThemeHistoryManager
} from './themeInspectorHelpers';

test('splitCssUnitValue separates numeric values and units cleanly', () => {
  assert.deepEqual(splitCssUnitValue('22px', 'px'), { num: '22', unit: 'px', isRaw: false });
  assert.deepEqual(splitCssUnitValue('1.75', ''), { num: '1.75', unit: '', isRaw: false });
  assert.deepEqual(splitCssUnitValue('0.05em', 'px'), { num: '0.05', unit: 'em', isRaw: false });
  assert.deepEqual(splitCssUnitValue('12px 20px', 'px'), { num: '12px 20px', unit: '', isRaw: true });
});

test('composeCssUnitValue preserves existing unit without double-appending px', () => {
  assert.equal(composeCssUnitValue('24', 'px', '22px'), '24px');
  assert.equal(composeCssUnitValue('24px', 'px', '22px'), '24px');
  assert.equal(composeCssUnitValue('1.85', '', '1.75'), '1.85');
  assert.equal(composeCssUnitValue('1.85倍', '', '1.75'), '1.85');
  assert.equal(composeCssUnitValue('0.08', 'px', '0.05em'), '0.08em');
  assert.equal(composeCssUnitValue('10px 18px', 'px', '5px'), '10px 18px');
});

test('normalizeHexColor converts short hex and rgb strings to 6-digit uppercase hex', () => {
  assert.equal(normalizeHexColor('#262626'), '#262626');
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('rgb(39, 117, 182)'), '#2775B6');
  assert.equal(normalizeHexColor('transparent'), null);
});

test('extractThemePaletteSwatches returns 12 deduplicated hex swatches prioritizing theme colors', () => {
  const swatches = extractThemePaletteSwatches({
    h1: { color: '#111827' },
    h2: { color: '#2775b6' },
    p: { color: '#262626' },
    body: { backgroundColor: '#ffffff' }
  });
  assert.equal(swatches.length, 12);
  assert.equal(new Set(swatches).size, 12);
  assert.ok(swatches.includes('#111827'));
  assert.ok(swatches.includes('#2775B6'));
  assert.ok(swatches.includes('#262626'));
});

test('resolveThemeAccentDotColor picks non-white accent color', () => {
  assert.equal(
    resolveThemeAccentDotColor({ h1: { color: '#ffffff' }, h2: { color: '#2775b6' } }),
    '#2775B6'
  );
  assert.equal(resolveThemeAccentDotColor({}), '#18181B');
});

test('countModifiedStyleItems counts normalized field diffs and name dirtiness', () => {
  const baseline = { p: { fontSize: '15px', color: '#262626' } };
  assert.equal(countModifiedStyleItems({ p: { fontSize: '15px', color: '#262626' } }, baseline, false), 0);
  assert.equal(
    countModifiedStyleItems({ p: { fontSize: '16px', color: '#262626' }, h1: { color: '#111827' } }, baseline, false),
    2
  );
  assert.equal(countModifiedStyleItems(baseline, baseline, true), 1);
});

test('createThemeHistoryManager handles push, undo, redo, and deduplication', () => {
  const history = createThemeHistoryManager(5);
  history.reset({ stylesJson: '{}', cssText: 'a{}', themeName: 'A' });
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);

  assert.equal(history.push({ stylesJson: '{}', cssText: 'a{}', themeName: 'A' }), false);
  assert.equal(history.push({ stylesJson: '{"p":{"fontSize":"16px"}}', cssText: 'p{}', themeName: 'A' }), true);
  assert.equal(history.canUndo(), true);

  const prev = history.undo();
  assert.equal(prev?.stylesJson, '{}');
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), true);

  const next = history.redo();
  assert.equal(next?.stylesJson, '{"p":{"fontSize":"16px"}}');
  assert.equal(history.canRedo(), false);
});

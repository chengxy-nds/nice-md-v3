import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOOLBAR_TIER_HYSTERESIS,
  TOOLBAR_TIER_THRESHOLDS,
  isToolbarOverflowActive,
  measureToolbarBorderBoxWidth,
  resolveToolbarWidthTier,
} from './toolbarLayout';

test('resolveToolbarWidthTier returns full for spacious desktop toolbars and preserves tier on invalid widths', () => {
  assert.equal(resolveToolbarWidthTier(1440), 'full');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.full), 'full');
  assert.equal(resolveToolbarWidthTier(0), 'full');
  assert.equal(resolveToolbarWidthTier(Number.NaN, 'tight'), 'tight');
});

test('resolveToolbarWidthTier steps down cleanly through compact, tight, and xtight', () => {
  assert.equal(resolveToolbarWidthTier(879), 'compact');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.compact), 'compact');

  assert.equal(resolveToolbarWidthTier(714), 'tight');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.tight), 'tight');

  assert.equal(resolveToolbarWidthTier(539), 'xtight');
  assert.equal(resolveToolbarWidthTier(340), 'xtight');
});

test('resolveToolbarWidthTier applies hysteresis deadband when stepping up to prevent oscillation', () => {
  // Stepping down from full -> compact at 879px, then jittering inside [880..895] stays compact
  let tier = resolveToolbarWidthTier(879, 'full');
  assert.equal(tier, 'compact');
  assert.equal(resolveToolbarWidthTier(880, tier), 'compact');
  assert.equal(resolveToolbarWidthTier(888, tier), 'compact');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.full + TOOLBAR_TIER_HYSTERESIS - 1, tier), 'compact');
  // Crossing full + hysteresis cleanly restores full
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.full + TOOLBAR_TIER_HYSTERESIS, tier), 'full');

  // Same deadband protection for compact <-> tight and tight <-> xtight
  tier = resolveToolbarWidthTier(714, 'compact');
  assert.equal(tier, 'tight');
  assert.equal(resolveToolbarWidthTier(722, tier), 'tight');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.compact + TOOLBAR_TIER_HYSTERESIS, tier), 'compact');

  tier = resolveToolbarWidthTier(539, 'tight');
  assert.equal(tier, 'xtight');
  assert.equal(resolveToolbarWidthTier(548, tier), 'xtight');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.tight + TOOLBAR_TIER_HYSTERESIS, tier), 'tight');
});

test('measureToolbarBorderBoxWidth ignores contentRect padding shifts and uses border-box width', () => {
  // Simulates Electron default width (970px border-box) where contentRect shrinks to 930px when padding is 20px
  const widthFromBorderBox = measureToolbarBorderBoxWidth(
    { offsetWidth: 970, getBoundingClientRect: () => ({ width: 970 }) },
    { borderBoxSize: [{ inlineSize: 970 }], contentRect: { width: 930 } }
  );
  assert.equal(widthFromBorderBox, 970);
  assert.equal(resolveToolbarWidthTier(widthFromBorderBox, 'full'), 'full');

  // Fallback when borderBoxSize is absent uses offsetWidth, never contentRect.width
  const widthFromOffset = measureToolbarBorderBoxWidth(
    { offsetWidth: 970 },
    { contentRect: { width: 930 } }
  );
  assert.equal(widthFromOffset, 970);
});

test('isToolbarOverflowActive enables desktop overflow menu only in tight and xtight tiers', () => {
  assert.equal(isToolbarOverflowActive('full'), false);
  assert.equal(isToolbarOverflowActive('compact'), false);
  assert.equal(isToolbarOverflowActive('tight'), true);
  assert.equal(isToolbarOverflowActive('xtight'), true);
});

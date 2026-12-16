import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOOLBAR_TIER_THRESHOLDS,
  isToolbarOverflowActive,
  resolveToolbarWidthTier,
} from './toolbarLayout';

test('resolveToolbarWidthTier returns full for spacious desktop toolbars and invalid measurements', () => {
  assert.equal(resolveToolbarWidthTier(1440), 'full');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.full), 'full');
  assert.equal(resolveToolbarWidthTier(0), 'full');
  assert.equal(resolveToolbarWidthTier(Number.NaN), 'full');
});

test('resolveToolbarWidthTier steps down cleanly through compact, tight, and xtight', () => {
  assert.equal(resolveToolbarWidthTier(939), 'compact');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.compact), 'compact');

  assert.equal(resolveToolbarWidthTier(759), 'tight');
  assert.equal(resolveToolbarWidthTier(TOOLBAR_TIER_THRESHOLDS.tight), 'tight');

  assert.equal(resolveToolbarWidthTier(539), 'xtight');
  assert.equal(resolveToolbarWidthTier(340), 'xtight');
});

test('isToolbarOverflowActive enables desktop overflow menu only in tight and xtight tiers', () => {
  assert.equal(isToolbarOverflowActive('full'), false);
  assert.equal(isToolbarOverflowActive('compact'), false);
  assert.equal(isToolbarOverflowActive('tight'), true);
  assert.equal(isToolbarOverflowActive('xtight'), true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDropletRipple,
  getDropletGlideDirection,
  resolveDropletSurfaceKind,
  shouldApplyDropletRebound,
} from './liquidDroplet';

test('computeDropletRipple calculates clamped pointer origin and full-coverage caustic diameter', () => {
  const rect = { left: 100, top: 200, width: 40, height: 40 };
  const cornerTap = computeDropletRipple(rect, 104, 206);
  assert.equal(cornerTap.x, 4);
  assert.equal(cornerTap.y, 6);
  // Distance to opposite corner (36, 34) is ~49.5 -> diameter >= 108
  assert.ok(cornerTap.size >= 100);

  // Out-of-bounds coordinates clamp cleanly to rect edges
  const clamped = computeDropletRipple(rect, 50, 300);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 40);
});

test('computeDropletRipple falls back to geometric center when triggered via keyboard (0,0 or omitted)', () => {
  const rect = { left: 20, top: 10, width: 120, height: 44 };
  const keyboardTap = computeDropletRipple(rect, 0, 0);
  assert.equal(keyboardTap.x, 60);
  assert.equal(keyboardTap.y, 22);
  assert.ok(keyboardTap.size >= 130);
});

test('getDropletGlideDirection returns elastic direction only on real view changes', () => {
  assert.equal(getDropletGlideDirection('editor', 'preview'), 'to-preview');
  assert.equal(getDropletGlideDirection('preview', 'editor'), 'to-editor');
  assert.equal(getDropletGlideDirection('editor', 'editor'), '');
  assert.equal(getDropletGlideDirection(null, 'preview'), '');
});

test('resolveDropletSurfaceKind distinguishes compact orbs from wide list rows', () => {
  assert.equal(resolveDropletSurfaceKind(40, 40), 'orb');
  assert.equal(resolveDropletSurfaceKind(92, 34), 'orb');
  assert.equal(resolveDropletSurfaceKind(260, 48), 'row');
  assert.equal(resolveDropletSurfaceKind(184, 38), 'row');
});

test('shouldApplyDropletRebound exempts transform-anchored controls from rebound override', () => {
  assert.equal(shouldApplyDropletRebound(['tab-view-btn', 'is-active']), false);
  assert.equal(shouldApplyDropletRebound(['platform-tab-btn', 'general-tab-btn']), false);
  assert.equal(shouldApplyDropletRebound(['editor-lightbox-nav-btn', 'editor-lightbox-nav-prev']), false);
  assert.equal(shouldApplyDropletRebound(['btn-save-settings']), true);
  assert.equal(shouldApplyDropletRebound([]), true);
});

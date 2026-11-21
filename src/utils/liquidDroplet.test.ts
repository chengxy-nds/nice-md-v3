import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDropletRipple, getDropletGlideDirection } from './liquidDroplet';

test('computeDropletRipple calculates clamped pointer origin and full-coverage caustic diameter', () => {
  const rect = { left: 100, top: 20, width: 44, height: 44 };
  const center = computeDropletRipple(rect, 122, 42);
  assert.equal(center.x, 22);
  assert.equal(center.y, 22);
  assert.ok(center.size >= 62 && center.size <= 72, `expected diameter ~67, got ${center.size}`);

  // Pointer near corner produces larger wave to cover opposite corner
  const corner = computeDropletRipple(rect, 102, 22);
  assert.equal(corner.x, 2);
  assert.equal(corner.y, 2);
  assert.ok(corner.size > center.size, 'corner tap should expand wider than center tap');

  // Out-of-bounds coordinates clamp cleanly to [0, width/height]
  const clamped = computeDropletRipple(rect, 200, 0);
  assert.equal(clamped.x, 44);
  assert.equal(clamped.y, 0);
});

test('computeDropletRipple falls back to geometric center when triggered via keyboard (0,0 or omitted)', () => {
  const rect = { left: 10, top: 10, width: 120, height: 36 };
  const kb = computeDropletRipple(rect, 0, 0);
  assert.equal(kb.x, 60);
  assert.equal(kb.y, 18);
  assert.ok(kb.size >= 130);

  const missing = computeDropletRipple(rect);
  assert.equal(missing.x, 60);
  assert.equal(missing.y, 18);
});

test('getDropletGlideDirection returns elastic direction only on real view changes', () => {
  assert.equal(getDropletGlideDirection('editor', 'preview'), 'to-preview');
  assert.equal(getDropletGlideDirection('preview', 'editor'), 'to-editor');
  assert.equal(getDropletGlideDirection('editor', 'editor'), '');
  assert.equal(getDropletGlideDirection('', 'preview'), '');
});

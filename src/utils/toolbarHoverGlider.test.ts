import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHorizontalGliderMotion } from './toolbarHoverGlider';

test('computeHorizontalGliderMotion places glider accurately on first hover without stretch', () => {
  const result = computeHorizontalGliderMotion({
    barRect: { left: 100, top: 40, width: 1000, height: 46 },
    targetRect: { left: 184, top: 48, width: 30, height: 30 },
    prevX: null,
    wasVisible: false,
    stretch: true,
    tone: 'default',
  });

  assert.equal(result.left, 84);
  assert.equal(result.top, 8);
  assert.equal(result.width, 30);
  assert.equal(result.height, 30);
  assert.equal(result.stretchX, 1);
  assert.equal(result.stretchY, 1);
  assert.equal(result.shouldSnapBack, false);
  assert.equal(result.borderRadius, '9px');
  assert.equal(result.tone, 'default');
});

test('computeHorizontalGliderMotion applies volume-conserving horizontal stretch across distance', () => {
  const result = computeHorizontalGliderMotion({
    barRect: { left: 100, top: 40, width: 1000, height: 46 },
    targetRect: { left: 364, top: 48, width: 30, height: 30 },
    prevX: 84,
    wasVisible: true,
    stretch: true,
    tone: 'danger',
  });

  assert.equal(result.left, 264);
  assert.ok(result.stretchX > 1.1 && result.stretchX <= 1.18);
  assert.ok(result.stretchY < 1 && result.stretchY >= 0.94);
  assert.equal(result.shouldSnapBack, true);
  assert.equal(result.tone, 'danger');
});

test('computeHorizontalGliderMotion clamps stretch at maximum threshold for wide jumps', () => {
  const result = computeHorizontalGliderMotion({
    barRect: { left: 0, top: 0, width: 1400, height: 46 },
    targetRect: { left: 900, top: 8, width: 68, height: 28 },
    prevX: 20,
    wasVisible: true,
    stretch: true,
    borderRadius: '999px',
    tone: 'active',
  });

  assert.equal(result.stretchX, 1.18);
  assert.equal(result.stretchY, 0.942);
  assert.equal(result.borderRadius, '999px');
  assert.equal(result.tone, 'active');
});

test('computeHorizontalGliderMotion skips stretch when reduced motion disables stretch', () => {
  const result = computeHorizontalGliderMotion({
    barRect: { left: 0, top: 0, width: 1000, height: 46 },
    targetRect: { left: 260, top: 8, width: 30, height: 30 },
    prevX: 40,
    wasVisible: true,
    stretch: false,
  });

  assert.equal(result.stretchX, 1);
  assert.equal(result.stretchY, 1);
  assert.equal(result.shouldSnapBack, false);
});

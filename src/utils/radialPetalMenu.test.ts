import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRadialPetals, computeSafeDockInsets } from './radialPetalMenu';

test('computeRadialPetals generates 5 symmetrical blossom slots starting at 12 o-clock', () => {
  const slots = computeRadialPetals(5, { radius: 62, startAngleDeg: -90, openStepMs: 48, closeStepMs: 28 });

  assert.equal(slots.length, 5);

  // First petal sits directly above center (0, -62)
  assert.equal(slots[0].angleDeg, -90);
  assert.equal(slots[0].x, 0);
  assert.equal(slots[0].y, -62);
  assert.equal(slots[0].tooltipPlacement, 'top');

  // Every petal lies at the exact target radius
  for (const slot of slots) {
    const dist = Math.hypot(slot.x, slot.y);
    assert.ok(Math.abs(dist - 62) < 0.05, `Expected radius ~62, got ${dist}`);
  }

  // Left-right horizontal symmetry between petals (1, 4) and (2, 3)
  assert.ok(Math.abs(slots[1].x + slots[4].x) < 0.05);
  assert.ok(Math.abs(slots[1].y - slots[4].y) < 0.05);
  assert.ok(Math.abs(slots[2].x + slots[3].x) < 0.05);
  assert.ok(Math.abs(slots[2].y - slots[3].y) < 0.05);

  // Opening stagger increases monotonically clockwise; closing stagger reverses
  assert.deepEqual(
    slots.map((s) => s.openDelayMs),
    [0, 48, 96, 144, 192]
  );
  assert.deepEqual(
    slots.map((s) => s.closeDelayMs),
    [112, 84, 56, 28, 0]
  );
});

test('computeRadialPetals zeros all stagger delays when reducedMotion is enabled', () => {
  const slots = computeRadialPetals(5, { reducedMotion: true });
  assert.equal(slots.length, 5);
  for (const slot of slots) {
    assert.equal(slot.openDelayMs, 0);
    assert.equal(slot.closeDelayMs, 0);
  }
});

test('computeRadialPetals handles empty count cleanly', () => {
  assert.deepEqual(computeRadialPetals(0), []);
  assert.deepEqual(computeRadialPetals(-3), []);
});

test('computeSafeDockInsets keeps bloomed flower clear of right rail and footer', () => {
  const insets = computeSafeDockInsets({
    viewportWidth: 1440,
    viewportHeight: 900,
    radius: 62,
    petalSize: 42,
    preferredRight: 110,
    preferredBottom: 80,
    minRightRailReserve: 64,
    minFooterReserve: 34,
  });

  // Outer extent = 62 + 21 + 10 = 93 -> minRight = 157, minBottom = 127
  assert.equal(insets.right, 157);
  assert.equal(insets.bottom, 127);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { computePupilOffset } from './emptyIllustrationMath';

test('computePupilOffset returns origin when pointer matches anchor or reducedMotion is active', () => {
  assert.deepEqual(
    computePupilOffset({ x: 100, y: 100 }, { x: 100, y: 100 }),
    { x: 0, y: 0 }
  );
  assert.deepEqual(
    computePupilOffset({ x: 500, y: 300 }, { x: 100, y: 100 }, { reducedMotion: true }),
    { x: 0, y: 0 }
  );
});

test('computePupilOffset stays within elliptical bounds for extreme pointer distances', () => {
  const maxX = 2.2;
  const maxY = 1.5;
  const farRight = computePupilOffset({ x: 2000, y: 100 }, { x: 100, y: 100 }, { maxX, maxY });
  assert.equal(farRight.x, maxX);
  assert.equal(farRight.y, 0);

  const farDiag = computePupilOffset({ x: -1200, y: -900 }, { x: 100, y: 100 }, { maxX, maxY });
  const ellipseNorm = (farDiag.x / maxX) ** 2 + (farDiag.y / maxY) ** 2;
  assert.ok(ellipseNorm <= 1.02, `expected normalized ellipse <= 1, got ${ellipseNorm}`);
  assert.ok(farDiag.x < 0 && farDiag.y < 0);
});

test('computePupilOffset scales smoothly for nearby pointers', () => {
  const near = computePupilOffset({ x: 145, y: 100 }, { x: 100, y: 100 }, { maxX: 2.2, distanceRadius: 180 });
  const far = computePupilOffset({ x: 400, y: 100 }, { x: 100, y: 100 }, { maxX: 2.2, distanceRadius: 180 });
  assert.ok(near.x > 0 && near.x < far.x);
});

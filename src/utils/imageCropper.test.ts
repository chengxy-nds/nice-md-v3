import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialCropBox, getOrientedDimensions } from './imageCropper.js';

test('free ratio covers 100% of the entire image for any aspect ratio', () => {
  assert.deepEqual(getInitialCropBox(null, 1792, 2400), { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(getInitialCropBox(null, 1920, 1080), { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(getInitialCropBox(undefined, 800, 800), { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(getInitialCropBox(null, 0, 0), { x: 0, y: 0, width: 1, height: 1 });
});

test('fixed ratio centers crop box and maintains exact target aspect ratio', () => {
  const portrait1x1 = getInitialCropBox(1, 1792, 2400);
  assert.ok(portrait1x1.x >= 0 && portrait1x1.y >= 0);
  assert.ok(portrait1x1.x + portrait1x1.width <= 1.000001);
  assert.ok(portrait1x1.y + portrait1x1.height <= 1.000001);
  const croppedW = portrait1x1.width * 1792;
  const croppedH = portrait1x1.height * 2400;
  assert.ok(Math.abs(croppedW / croppedH - 1) < 1e-6);

  const landscape16x9 = getInitialCropBox(16 / 9, 1200, 1600);
  const w2 = landscape16x9.width * 1200;
  const h2 = landscape16x9.height * 1600;
  assert.ok(Math.abs(w2 / h2 - 16 / 9) < 1e-6);
  assert.ok(Math.abs(landscape16x9.x * 2 + landscape16x9.width - 1) < 1e-6);
  assert.ok(Math.abs(landscape16x9.y * 2 + landscape16x9.height - 1) < 1e-6);
});

test('getOrientedDimensions swaps width and height for 90 and 270 degree rotations', () => {
  assert.deepEqual(getOrientedDimensions(1792, 2400, 0), { width: 1792, height: 2400 });
  assert.deepEqual(getOrientedDimensions(1792, 2400, 90), { width: 2400, height: 1792 });
  assert.deepEqual(getOrientedDimensions(1792, 2400, 180), { width: 1792, height: 2400 });
  assert.deepEqual(getOrientedDimensions(1792, 2400, 270), { width: 2400, height: 1792 });
});

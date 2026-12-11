import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNumber,
  computePointerGlassCoords,
  shouldEmitDropletRipple,
  shouldEnableSpecularTracking
} from './liquidGlassMotion';

test('clampNumber clamps out-of-range and non-finite inputs safely', () => {
  assert.equal(clampNumber(50, 0, 100), 50);
  assert.equal(clampNumber(-10, 0, 100), 0);
  assert.equal(clampNumber(250, 0, 100), 100);
  assert.equal(clampNumber(Number.NaN, 12, 80), 12);
});

test('computePointerGlassCoords maps pointer coordinates to clamped percentages and droplet ripple size', () => {
  const center = computePointerGlassCoords(
    { left: 100, top: 200, width: 200, height: 100 },
    200,
    250
  );
  assert.equal(center.xPx, 100);
  assert.equal(center.yPx, 50);
  assert.equal(center.xPct, 50);
  assert.equal(center.yPct, 50);
  assert.ok(center.rippleSize >= 220 && center.rippleSize <= 320);

  const corner = computePointerGlassCoords(
    { left: 10, top: 20, width: 38, height: 38 },
    10,
    20
  );
  assert.equal(corner.xPct, 0);
  assert.equal(corner.yPct, 0);
  assert.ok(corner.rippleSize >= 48);

  const outside = computePointerGlassCoords(
    { left: 50, top: 50, width: 100, height: 40 },
    999,
    -20
  );
  assert.equal(outside.xPct, 100);
  assert.equal(outside.yPct, 0);
});

test('shouldEmitDropletRipple gates reduced motion, disabled controls, non-primary buttons, and text inputs', () => {
  assert.equal(
    shouldEmitDropletRipple({
      reducedMotion: false,
      disabled: false,
      button: 0,
      isTextInput: false,
      matchesInteractiveSurface: true
    }),
    true
  );

  assert.equal(
    shouldEmitDropletRipple({
      reducedMotion: true,
      disabled: false,
      button: 0,
      isTextInput: false,
      matchesInteractiveSurface: true
    }),
    false
  );

  assert.equal(
    shouldEmitDropletRipple({
      reducedMotion: false,
      disabled: true,
      button: 0,
      isTextInput: false,
      matchesInteractiveSurface: true
    }),
    false
  );

  assert.equal(
    shouldEmitDropletRipple({
      reducedMotion: false,
      disabled: false,
      button: 2,
      isTextInput: false,
      matchesInteractiveSurface: true
    }),
    false
  );

  assert.equal(
    shouldEmitDropletRipple({
      reducedMotion: false,
      disabled: false,
      button: 0,
      isTextInput: true,
      matchesInteractiveSurface: true
    }),
    false
  );
});

test('shouldEnableSpecularTracking disables continuous pointer tracking in desktop client and reduced motion', () => {
  assert.equal(
    shouldEnableSpecularTracking({ isDesktopClient: false, reducedMotion: false }),
    true
  );
  assert.equal(
    shouldEnableSpecularTracking({ isDesktopClient: true, reducedMotion: false }),
    false
  );
  assert.equal(
    shouldEnableSpecularTracking({ isDesktopClient: false, reducedMotion: true }),
    false
  );
  assert.equal(
    shouldEnableSpecularTracking({ isDesktopClient: true, reducedMotion: true }),
    false
  );
});

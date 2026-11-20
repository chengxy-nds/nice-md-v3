import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLightboxZoom,
  computePinchZoomState,
  createLightboxTouchController
} from './lightboxPinchZoom.ts';

test('computePinchZoomState scales around pinch midpoint and clamps bounds', () => {
  const res = computePinchZoomState({
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    startDistance: 100,
    startMidpoint: { x: 200, y: 400 },
    currentDistance: 200,
    currentMidpoint: { x: 200, y: 400 },
    stageCenter: { x: 200, y: 400 },
    minZoom: 0.75,
    maxZoom: 5
  });
  assert.equal(res.zoom, 2);
  assert.deepEqual(res.pan, { x: 0, y: 0 });

  const offCenter = computePinchZoomState({
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    startDistance: 100,
    startMidpoint: { x: 250, y: 400 },
    currentDistance: 200,
    currentMidpoint: { x: 250, y: 400 },
    stageCenter: { x: 200, y: 400 }
  });
  assert.equal(offCenter.zoom, 2);
  assert.equal(offCenter.pan.x, -50);
  assert.equal(offCenter.pan.y, 0);

  assert.equal(clampLightboxZoom(12, 0.75, 5), 5);
  assert.equal(clampLightboxZoom(0.2, 0.75, 5), 0.75);
});

test('createLightboxTouchController handles two-finger pinch, zoomed pan, and unzoomed swipe', () => {
  let zoom = 1;
  let pan = { x: 0, y: 0 };
  let swiped = '';

  const ctrl = createLightboxTouchController({
    getZoom: () => zoom,
    getPan: () => pan,
    setZoom: (z) => { zoom = z; },
    setPan: (p) => { pan = p; },
    onSwipePrev: () => { swiped = 'prev'; },
    onSwipeNext: () => { swiped = 'next'; }
  });

  // Two-finger pinch out from 100px apart to 220px apart
  const mockEventBase = {
    preventDefault() {},
    currentTarget: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 })
    }
  };
  ctrl.onTouchStart({
    ...mockEventBase,
    touches: [{ clientX: 150, clientY: 400 }, { clientX: 250, clientY: 400 }]
  });
  ctrl.onTouchMove({
    ...mockEventBase,
    touches: [{ clientX: 90, clientY: 400 }, { clientX: 310, clientY: 400 }]
  });
  assert.equal(zoom, 2.2);
  assert.equal(ctrl.shouldSuppressClick(), true);

  ctrl.onTouchEnd({ ...mockEventBase, touches: [], changedTouches: [] });
  assert.equal(zoom, 2.2);

  // Single-finger drag pans when zoomed instead of swiping images
  ctrl.onTouchStart({ ...mockEventBase, touches: [{ clientX: 200, clientY: 400 }] });
  ctrl.onTouchMove({ ...mockEventBase, touches: [{ clientX: 240, clientY: 430 }] });
  ctrl.onTouchEnd({ ...mockEventBase, touches: [], changedTouches: [{ clientX: 240, clientY: 430 }] });
  assert.deepEqual(pan, { x: 40, y: 30 });
  assert.equal(swiped, '');

  // Reset to 1x and wait past cooldown
  zoom = 1;
  pan = { x: 0, y: 0 };
  ctrl.reset();
  ctrl.onTouchStart({ ...mockEventBase, touches: [{ clientX: 260, clientY: 400 }] });
  ctrl.onTouchEnd({ ...mockEventBase, touches: [], changedTouches: [{ clientX: 160, clientY: 402 }] });
  assert.equal(swiped, 'next');
});

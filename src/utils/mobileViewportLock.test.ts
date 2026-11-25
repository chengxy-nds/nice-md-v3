import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMobileViewportMetrics,
  shouldBlockBoundaryOverscroll,
} from './mobileViewportLock';

test('computeMobileViewportMetrics reports normal mobile viewport without keyboard', () => {
  const res = computeMobileViewportMetrics({
    innerWidth: 390,
    innerHeight: 844,
    visualHeight: 844,
    visualOffsetTop: 0,
    visualScale: 1,
    baselineHeight: 844,
  });

  assert.deepEqual(res, {
    isMobile: true,
    height: 844,
    offsetTop: 0,
    keyboardOpen: false,
    isZoomed: false,
  });
});

test('computeMobileViewportMetrics tracks virtual keyboard shrink and iOS offsetTop shift', () => {
  const res = computeMobileViewportMetrics({
    innerWidth: 390,
    innerHeight: 844,
    visualHeight: 502.4,
    visualOffsetTop: 76.2,
    visualScale: 1,
    baselineHeight: 844,
  });

  assert.deepEqual(res, {
    isMobile: true,
    height: 502,
    offsetTop: 76,
    keyboardOpen: true,
    isZoomed: false,
  });
});

test('computeMobileViewportMetrics disables lock metrics on desktop width', () => {
  const res = computeMobileViewportMetrics({
    innerWidth: 1440,
    innerHeight: 900,
    visualHeight: 900,
    visualOffsetTop: 0,
    visualScale: 1,
    baselineHeight: 900,
  });

  assert.equal(res.isMobile, false);
  assert.equal(res.keyboardOpen, false);
});

test('computeMobileViewportMetrics preserves innerHeight when pinch-zoomed', () => {
  const res = computeMobileViewportMetrics({
    innerWidth: 390,
    innerHeight: 844,
    visualHeight: 422,
    visualOffsetTop: 120,
    visualScale: 2,
    baselineHeight: 844,
  });

  assert.equal(res.isZoomed, true);
  assert.equal(res.height, 844);
  assert.equal(res.offsetTop, 0);
  assert.equal(res.keyboardOpen, false);
});

test('shouldBlockBoundaryOverscroll allows mid-scroll and blocks top/bottom boundary pull', () => {
  // Middle of document: allow both directions
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: 20, scrollTop: 120, scrollHeight: 2000, clientHeight: 600 }),
    false
  );
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: -20, scrollTop: 120, scrollHeight: 2000, clientHeight: 600 }),
    false
  );

  // At top: pulling down (deltaY > 0) must block; pulling up (deltaY < 0) must allow
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: 15, scrollTop: 0, scrollHeight: 2000, clientHeight: 600 }),
    true
  );
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: -15, scrollTop: 0, scrollHeight: 2000, clientHeight: 600 }),
    false
  );

  // At bottom: pulling up (deltaY < 0) must block; pulling down (deltaY > 0) must allow
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: -15, scrollTop: 1400, scrollHeight: 2000, clientHeight: 600 }),
    true
  );
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: 15, scrollTop: 1400, scrollHeight: 2000, clientHeight: 600 }),
    false
  );

  // Non-overflowing container: always block vertical drag
  assert.equal(
    shouldBlockBoundaryOverscroll({ deltaY: -10, scrollTop: 0, scrollHeight: 500, clientHeight: 600 }),
    true
  );
});

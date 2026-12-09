import test from 'node:test';
import assert from 'node:assert/strict';
import { computeUrlImportPopoverLayout } from './editorUrlHelper.js';

test('computeUrlImportPopoverLayout anchors directly beneath toolbar link button on desktop', () => {
  const layout = computeUrlImportPopoverLayout({
    viewportWidth: 1440,
    viewportHeight: 900,
    anchorRect: { left: 420, top: 46, bottom: 76, width: 30, height: 30 },
    toolbarRect: { left: 60, top: 42, bottom: 80, width: 1360, height: 38 },
  });

  assert.equal(layout.isNarrow, false);
  assert.equal(layout.top, 84);
  assert.equal(layout.left, 420);
  assert.equal(layout.width, 392);
  assert.ok(layout.top + layout.maxHeight <= 900 - 12);
});

test('computeUrlImportPopoverLayout clamps horizontal overflow and short laptop height cleanly', () => {
  const layout = computeUrlImportPopoverLayout({
    viewportWidth: 768,
    viewportHeight: 540,
    anchorRect: { left: 620, top: 44, bottom: 74, width: 28, height: 30 },
  });

  assert.equal(layout.isNarrow, false);
  assert.ok(layout.left + layout.width <= 768 - 12, 'must stay within right viewport edge');
  assert.ok(layout.top + layout.maxHeight <= 540 - 12, 'must never clip past bottom edge');
  assert.equal(layout.top, 82);
  assert.equal(layout.maxHeight, 540 - 82 - 14);
});

test('computeUrlImportPopoverLayout adapts on narrow mobile screens and anchors to toolbar bottom', () => {
  const layout = computeUrlImportPopoverLayout({
    viewportWidth: 430,
    viewportHeight: 720,
    anchorRect: { left: 0, top: 0, bottom: 0, width: 0, height: 0 },
    toolbarRect: { left: 0, top: 0, bottom: 48, width: 430, height: 48 },
  });

  assert.equal(layout.isNarrow, true);
  assert.equal(layout.left, 10);
  assert.equal(layout.width, 410);
  assert.equal(layout.top, 54);
  assert.equal(layout.top + layout.maxHeight, 710);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveModelSyncMs,
  computeAdaptivePreviewDebounceMs,
  computeAdaptiveStatsDelayMs,
  computeAdaptiveAutoSaveMs,
  shouldEnableSelectionMatchHighlight,
} from './editorPerformance';

test('computeAdaptiveModelSyncMs keeps short docs instant and coalesces large docs', () => {
  assert.equal(computeAdaptiveModelSyncMs(0), 0);
  assert.equal(computeAdaptiveModelSyncMs(4500), 0);
  assert.ok(computeAdaptiveModelSyncMs(12000) >= 50);
  assert.ok(computeAdaptiveModelSyncMs(45000) >= 100);
  assert.ok(computeAdaptiveModelSyncMs(120000) >= 150);
});

test('computeAdaptivePreviewDebounceMs increases monotonically with document size', () => {
  const d1 = computeAdaptivePreviewDebounceMs(1000);
  const d2 = computeAdaptivePreviewDebounceMs(8000);
  const d3 = computeAdaptivePreviewDebounceMs(25000);
  const d4 = computeAdaptivePreviewDebounceMs(50000);
  const d5 = computeAdaptivePreviewDebounceMs(120000);
  assert.ok(d1 < d2 && d2 < d3 && d3 < d4 && d4 < d5);
  assert.ok(d4 >= 500, '40k-80k char docs should wait past normal typing cadence');
});

test('computeAdaptiveStatsDelayMs and computeAdaptiveAutoSaveMs scale safely', () => {
  assert.ok(computeAdaptiveStatsDelayMs(500) <= 150);
  assert.ok(computeAdaptiveStatsDelayMs(40000) >= 400);
  assert.equal(computeAdaptiveAutoSaveMs(5000), 800);
  assert.ok(computeAdaptiveAutoSaveMs(50000) >= 1200);
});

test('shouldEnableSelectionMatchHighlight disables heavy scanner above threshold', () => {
  assert.equal(shouldEnableSelectionMatchHighlight(10000), true);
  assert.equal(shouldEnableSelectionMatchHighlight(80000), false);
});

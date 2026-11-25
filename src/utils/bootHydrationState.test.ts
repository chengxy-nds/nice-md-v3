import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveBootLoadingState,
  computeBootRevealDelayMs,
  DEFAULT_BOOT_MIN_VISIBLE_MS
} from './bootHydrationState';

test('resolveBootLoadingState stays visible during initial local hydration even when docCount is 0', () => {
  const state = resolveBootLoadingState({
    isInitialHydrating: true,
    isBootCloudHydrating: false,
    isMinHoldActive: true,
    docCount: 0,
    cloudSyncEnabled: false
  });
  assert.equal(state.visible, true);
  assert.equal(state.phase, 'local');
  assert.equal(state.statusText, '正在读取本地工作区…');
});

test('resolveBootLoadingState switches to cloud phase when local cache is empty and cloud boot sync is active', () => {
  const state = resolveBootLoadingState({
    isInitialHydrating: false,
    isBootCloudHydrating: true,
    isMinHoldActive: false,
    docCount: 0,
    cloudSyncEnabled: true
  });
  assert.equal(state.visible, true);
  assert.equal(state.phase, 'cloud');
  assert.equal(state.statusText, '正在同步云端文稿与主题…');
});

test('resolveBootLoadingState holds restoring transition cleanly until minHold finishes', () => {
  const state = resolveBootLoadingState({
    isInitialHydrating: false,
    isBootCloudHydrating: false,
    isMinHoldActive: true,
    docCount: 3,
    cloudSyncEnabled: true
  });
  assert.equal(state.visible, true);
  assert.equal(state.phase, 'restoring');
  assert.equal(state.statusText, '正在还原文档与排版视图…');
});

test('resolveBootLoadingState hides loader once all hydration phases and hold finish', () => {
  const state = resolveBootLoadingState({
    isInitialHydrating: false,
    isBootCloudHydrating: false,
    isMinHoldActive: false,
    docCount: 2,
    cloudSyncEnabled: false
  });
  assert.equal(state.visible, false);
  assert.equal(state.phase, 'ready');
  assert.equal(state.statusText, '');
});

test('computeBootRevealDelayMs enforces smooth floor for fast boots and 0 for slow cloud syncs', () => {
  assert.equal(computeBootRevealDelayMs(120), DEFAULT_BOOT_MIN_VISIBLE_MS - 120);
  assert.equal(computeBootRevealDelayMs(DEFAULT_BOOT_MIN_VISIBLE_MS), 0);
  assert.equal(computeBootRevealDelayMs(1200), 0);
  assert.equal(computeBootRevealDelayMs(-50, 400), 400);
});

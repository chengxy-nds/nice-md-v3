import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPercent,
  computeBatchLaunchProgress,
  advanceLiquidProgress,
  resolveLaunchOutcomeTone,
  resolveLiquidButtonStatus,
  formatLaunchButtonLabel
} from './launchProgress';

test('clampPercent clamps NaN, negative, and >100 values cleanly', () => {
  assert.equal(clampPercent(-10), 0);
  assert.equal(clampPercent(42.6), 43);
  assert.equal(clampPercent(145), 100);
  assert.equal(clampPercent(Number.NaN), 0);
});

test('computeBatchLaunchProgress averages active channels and treats settled failed channels as 100% progress', () => {
  const mid = computeBatchLaunchProgress([
    { status: 'launched', progress: 50 },
    { status: 'ignition', progress: 20 }
  ]);
  assert.equal(mid.total, 2);
  assert.equal(mid.settled, 0);
  assert.equal(mid.rawPercent, 35);
  assert.equal(mid.allSettled, false);

  const mixed = computeBatchLaunchProgress([
    { status: 'success', progress: 100 },
    { status: 'failed', progress: 0 }
  ]);
  assert.equal(mixed.settled, 2);
  assert.equal(mixed.succeeded, 1);
  assert.equal(mixed.failed, 1);
  assert.equal(mixed.rawPercent, 100);
  assert.equal(mixed.allSettled, true);
});

test('advanceLiquidProgress moves monotonically forward, creeps toward cap while waiting, and snaps to 100 on settle', () => {
  const started = advanceLiquidProgress(0, 15, { isLaunching: true });
  assert.ok(started >= 1.8 && started <= 15);

  let level = 55;
  for (let i = 0; i < 40; i++) {
    const next = advanceLiquidProgress(level, 55, { isLaunching: true, creepCap: 92 });
    assert.ok(next >= level, 'liquid must never move backwards while launching');
    assert.ok(next <= 92, 'liquid must stay below creep cap before completion');
    level = next;
  }
  assert.ok(level > 70, 'liquid should visibly advance while awaiting slow response');

  const done = advanceLiquidProgress(level, 100, { isLaunching: true, allSettled: true });
  assert.equal(done, 100);
});

test('resolveLaunchOutcomeTone maps launching, success, partial, and failed states', () => {
  const allOk = computeBatchLaunchProgress([{ status: 'success', progress: 100 }]);
  assert.equal(resolveLaunchOutcomeTone(allOk, true), 'launching');
  assert.equal(resolveLaunchOutcomeTone(allOk, false), 'success');

  const partial = computeBatchLaunchProgress([
    { status: 'success', progress: 100 },
    { status: 'failed', progress: 0 }
  ]);
  assert.equal(resolveLaunchOutcomeTone(partial, false), 'partial');

  const allFail = computeBatchLaunchProgress([{ status: 'failed', progress: 0 }]);
  assert.equal(resolveLaunchOutcomeTone(allFail, false), 'failed');
});

test('resolveLiquidButtonStatus maps idle, publishing, and done phases cleanly', () => {
  assert.equal(resolveLiquidButtonStatus({ isLaunching: false, isCompleteHold: false }), 'idle');
  assert.equal(resolveLiquidButtonStatus({ isLaunching: true, isCompleteHold: false }), 'publishing');
  assert.equal(resolveLiquidButtonStatus({ isLaunching: false, isCompleteHold: true }), 'done');
  assert.equal(resolveLiquidButtonStatus({ isLaunching: true, isCompleteHold: true }), 'done');
});

test('formatLaunchButtonLabel formats single and multi-channel labels cleanly', () => {
  const multiMid = computeBatchLaunchProgress([
    { status: 'success', progress: 100 },
    { status: 'launched', progress: 40 }
  ]);
  assert.equal(
    formatLaunchButtonLabel({
      isLaunching: true,
      isCompleteHold: false,
      isFinished: false,
      selectedCount: 2,
      displayPercent: 72,
      summary: multiMid
    }),
    '正在分发 (1/2) · 72%'
  );

  assert.equal(
    formatLaunchButtonLabel({
      isLaunching: true,
      isCompleteHold: false,
      isFinished: false,
      selectedCount: 2,
      displayPercent: 72,
      summary: multiMid,
      includePercent: false
    }),
    '正在分发 (1/2)'
  );

  const singleMid = computeBatchLaunchProgress([{ status: 'launched', progress: 55 }]);
  assert.equal(
    formatLaunchButtonLabel({
      isLaunching: true,
      isCompleteHold: false,
      isFinished: false,
      selectedCount: 1,
      displayPercent: 55,
      summary: singleMid
    }),
    '正在分发 · 55%'
  );

  assert.equal(
    formatLaunchButtonLabel({
      isLaunching: true,
      isCompleteHold: false,
      isFinished: false,
      selectedCount: 1,
      displayPercent: 55,
      summary: singleMid,
      includePercent: false
    }),
    '正在分发'
  );

  const doneSummary = computeBatchLaunchProgress([{ status: 'success', progress: 100 }]);
  assert.equal(
    formatLaunchButtonLabel({
      isLaunching: false,
      isCompleteHold: true,
      isFinished: true,
      selectedCount: 1,
      displayPercent: 100,
      summary: doneSummary
    }),
    '分发完成'
  );
});

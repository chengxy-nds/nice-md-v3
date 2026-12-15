import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMobileScreenMetric,
  formatMobileScreenLabel,
  resolveEffectiveMobileContentHeight
} from './mobileScreenMetric';

test('formatMobileScreenLabel formats short, single, decimal, integer, and long articles cleanly', () => {
  assert.equal(formatMobileScreenLabel(0), '');
  assert.equal(formatMobileScreenLabel(0.45), '不足 1 屏');
  assert.equal(formatMobileScreenLabel(0.94), '不足 1 屏');
  assert.equal(formatMobileScreenLabel(0.98), '约 1 屏');
  assert.equal(formatMobileScreenLabel(1.04), '约 1 屏');
  assert.equal(formatMobileScreenLabel(2.02), '约 2 屏');
  assert.equal(formatMobileScreenLabel(3.46), '约 3.5 屏');
  assert.equal(formatMobileScreenLabel(11.6), '约 12 屏');
});

test('resolveEffectiveMobileContentHeight uses scrollHeight on overflow and measured height when flex-stretched', () => {
  assert.equal(
    resolveEffectiveMobileContentHeight({
      viewportHeight: 680,
      scrollHeight: 2380,
      measuredContentHeight: 2360
    }),
    2380
  );

  // Flex-stretched container has scrollHeight == viewportHeight even when content is tiny
  assert.equal(
    resolveEffectiveMobileContentHeight({
      viewportHeight: 680,
      scrollHeight: 680,
      measuredContentHeight: 240
    }),
    240
  );
});

test('computeMobileScreenMetric hides when empty and computes screen count + tooltip cleanly', () => {
  const empty = computeMobileScreenMetric({
    hasContent: false,
    viewportHeight: 680,
    scrollHeight: 680,
    measuredContentHeight: 0
  });
  assert.equal(empty.visible, false);
  assert.equal(empty.label, '');

  const shortArticle = computeMobileScreenMetric({
    hasContent: true,
    viewportHeight: 680,
    scrollHeight: 680,
    measuredContentHeight: 320
  });
  assert.equal(shortArticle.visible, true);
  assert.equal(shortArticle.label, '不足 1 屏');
  assert.ok(shortArticle.title.includes('首屏完整展示'));

  const multiScreen = computeMobileScreenMetric({
    hasContent: true,
    viewportHeight: 680,
    scrollHeight: 2380,
    measuredContentHeight: 2350
  });
  assert.equal(multiScreen.visible, true);
  assert.equal(multiScreen.label, '约 3.5 屏');
  assert.ok(multiScreen.title.includes('约需上滑 3 次'));
});

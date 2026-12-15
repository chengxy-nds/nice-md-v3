/**
 * Pure calculation helpers for estimating how many mobile screens
 * a rendered article spans inside the phone preview frame.
 */

export const DEFAULT_MOBILE_VIEWPORT_HEIGHT = 680;

export interface MobileScreenMetricInput {
  hasContent: boolean;
  viewportHeight: number;
  scrollHeight: number;
  measuredContentHeight?: number;
}

export interface MobileScreenMetric {
  visible: boolean;
  screens: number;
  label: string;
  title: string;
  contentHeight: number;
  viewportHeight: number;
}

/**
 * Resolve the effective article height in pixels.
 * When the scroll container overflows, its scrollHeight is exact.
 * When it does not overflow (e.g. flex-stretched body), prefer measuredContentHeight
 * so short articles accurately report "< 1 screen" instead of always 1.0.
 */
export function resolveEffectiveMobileContentHeight({
  viewportHeight,
  scrollHeight,
  measuredContentHeight
}: Omit<MobileScreenMetricInput, 'hasContent'>): number {
  const safeViewport = Number.isFinite(viewportHeight) && viewportHeight > 0
    ? viewportHeight
    : DEFAULT_MOBILE_VIEWPORT_HEIGHT;
  const safeScroll = Number.isFinite(scrollHeight) && scrollHeight > 0 ? scrollHeight : 0;
  const safeMeasured =
    Number.isFinite(measuredContentHeight) && (measuredContentHeight as number) > 0
      ? (measuredContentHeight as number)
      : 0;

  if (safeScroll > safeViewport + 2) {
    return Math.round(safeScroll);
  }
  if (safeMeasured > 0) {
    return Math.round(Math.min(safeMeasured, safeScroll > 0 ? safeScroll : safeMeasured));
  }
  return Math.round(safeScroll);
}

/**
 * Format a screen ratio into a concise Chinese editorial label.
 */
export function formatMobileScreenLabel(screens: number): string {
  if (!Number.isFinite(screens) || screens <= 0) return '';
  if (screens < 0.95) return '不足 1 屏';
  if (screens <= 1.05) return '约 1 屏';
  if (screens >= 10) {
    return `约 ${Math.round(screens)} 屏`;
  }
  const rounded = Math.round(screens * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `约 ${text} 屏`;
}

/**
 * Compute the mobile scroll-screen metric for the phone preview header.
 */
export function computeMobileScreenMetric(input: MobileScreenMetricInput): MobileScreenMetric {
  if (!input?.hasContent) {
    return {
      visible: false,
      screens: 0,
      label: '',
      title: '',
      contentHeight: 0,
      viewportHeight: 0
    };
  }

  const viewportHeight =
    Number.isFinite(input.viewportHeight) && input.viewportHeight > 0
      ? Math.round(input.viewportHeight)
      : DEFAULT_MOBILE_VIEWPORT_HEIGHT;

  const contentHeight = resolveEffectiveMobileContentHeight({
    viewportHeight,
    scrollHeight: input.scrollHeight,
    measuredContentHeight: input.measuredContentHeight
  });

  if (contentHeight <= 0) {
    return {
      visible: false,
      screens: 0,
      label: '',
      title: '',
      contentHeight: 0,
      viewportHeight
    };
  }

  const screens = contentHeight / viewportHeight;
  const label = formatMobileScreenLabel(screens);
  const swipeCount = Math.max(0, Math.ceil(screens - 1));
  const swipeHint = swipeCount === 0 ? '首屏完整展示' : `约需上滑 ${swipeCount} 次`;
  const title = `手机端阅读长度：${label}（${swipeHint}，内容高 ${contentHeight}px / 单屏 ${viewportHeight}px）`;

  return {
    visible: Boolean(label),
    screens: Math.round(screens * 100) / 100,
    label,
    title,
    contentHeight,
    viewportHeight
  };
}

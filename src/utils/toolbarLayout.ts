export type ToolbarWidthTier = 'full' | 'compact' | 'tight' | 'xtight';

export const TOOLBAR_TIER_THRESHOLDS = {
  full: 940,
  compact: 760,
  tight: 540,
} as const;

/**
 * Hysteresis deadband (in CSS px) when stepping UP to a wider tier.
 * Prevents boundary oscillation under fractional DPI scaling or micro layout shifts.
 */
export const TOOLBAR_TIER_HYSTERESIS = 16;

interface BorderBoxSizeLike {
  inlineSize: number;
}

interface ResizeObserverEntryLike {
  borderBoxSize?: ReadonlyArray<BorderBoxSizeLike> | BorderBoxSizeLike;
  contentRect?: { width: number };
}

interface ElementBoxLike {
  offsetWidth?: number;
  getBoundingClientRect?: () => { width: number };
}

/**
 * Always measure the toolbar's BORDER-BOX width (which is invariant to changes
 * in internal horizontal padding across responsive tiers). Never use
 * `entry.contentRect.width`, which excludes padding and creates a padding-driven
 * ResizeObserver oscillation loop when switching between tiers.
 */
export function measureToolbarBorderBoxWidth(
  el?: ElementBoxLike | null,
  entry?: ResizeObserverEntryLike | null
): number {
  const bbs = entry?.borderBoxSize;
  const inlineSize = Array.isArray(bbs)
    ? bbs[0]?.inlineSize
    : (bbs as BorderBoxSizeLike | undefined)?.inlineSize;
  if (typeof inlineSize === 'number' && Number.isFinite(inlineSize) && inlineSize > 0) {
    return Math.round(inlineSize);
  }
  if (el && typeof el.offsetWidth === 'number' && el.offsetWidth > 0) {
    return Math.round(el.offsetWidth);
  }
  const rectWidth = el?.getBoundingClientRect?.().width;
  if (typeof rectWidth === 'number' && Number.isFinite(rectWidth) && rectWidth > 0) {
    return Math.round(rectWidth);
  }
  return 0;
}

/**
 * Resolve the progressive compression tier of `.workspace-toolbar` from its
 * border-box width (in CSS px), applying hysteresis when expanding back to a
 * wider tier so boundary widths never oscillate.
 */
export function resolveToolbarWidthTier(
  borderBoxWidth: number,
  currentTier?: ToolbarWidthTier
): ToolbarWidthTier {
  if (!Number.isFinite(borderBoxWidth) || borderBoxWidth <= 0) {
    return currentTier ?? 'full';
  }

  if (!currentTier) {
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.full) return 'full';
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.compact) return 'compact';
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.tight) return 'tight';
    return 'xtight';
  }

  const h = TOOLBAR_TIER_HYSTERESIS;

  if (currentTier === 'full') {
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.tight) return 'xtight';
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.compact) return 'tight';
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.full) return 'compact';
    return 'full';
  }

  if (currentTier === 'compact') {
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.full + h) return 'full';
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.tight) return 'xtight';
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.compact) return 'tight';
    return 'compact';
  }

  if (currentTier === 'tight') {
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.full + h) return 'full';
    if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.compact + h) return 'compact';
    if (borderBoxWidth < TOOLBAR_TIER_THRESHOLDS.tight) return 'xtight';
    return 'tight';
  }

  // currentTier === 'xtight'
  if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.full + h) return 'full';
  if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.compact + h) return 'compact';
  if (borderBoxWidth >= TOOLBAR_TIER_THRESHOLDS.tight + h) return 'tight';
  return 'xtight';
}

export function isToolbarOverflowActive(tier: ToolbarWidthTier): boolean {
  return tier === 'tight' || tier === 'xtight';
}

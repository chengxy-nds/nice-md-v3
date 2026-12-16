export type ToolbarWidthTier = 'full' | 'compact' | 'tight' | 'xtight';

export const TOOLBAR_TIER_THRESHOLDS = {
  full: 940,
  compact: 760,
  tight: 540,
} as const;

/**
 * Resolve the progressive compression tier of `.workspace-toolbar` from its
 * actual rendered container width (in CSS px).
 *
 * - `full` (>= 940px): All tools full-sized with spacious padding and full theme label.
 * - `compact` (760–939px): All tools still visible; tighter gaps/padding, theme prefix hidden & label clamped.
 * - `tight` (540–759px): Tier-1 secondary tools fold into the "···" overflow menu; AI button compacts to icon (+ badge).
 * - `xtight` (< 540px): Tier-2 tools also fold into "···"; theme button compacts to swatch + chevron so right-hand controls never clip.
 */
export function resolveToolbarWidthTier(containerWidth: number): ToolbarWidthTier {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return 'full';
  }
  if (containerWidth >= TOOLBAR_TIER_THRESHOLDS.full) return 'full';
  if (containerWidth >= TOOLBAR_TIER_THRESHOLDS.compact) return 'compact';
  if (containerWidth >= TOOLBAR_TIER_THRESHOLDS.tight) return 'tight';
  return 'xtight';
}

export function isToolbarOverflowActive(tier: ToolbarWidthTier): boolean {
  return tier === 'tight' || tier === 'xtight';
}

export interface GliderRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type ToolbarGliderTone = 'default' | 'danger' | 'active';

export interface HorizontalGliderInput {
  barRect: GliderRectLike;
  targetRect: GliderRectLike;
  prevX?: number | null;
  wasVisible?: boolean;
  stretch?: boolean;
  borderRadius?: string;
  tone?: ToolbarGliderTone;
}

export interface HorizontalGliderResult {
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: string;
  tone: ToolbarGliderTone;
  stretchX: number;
  stretchY: number;
  shouldSnapBack: boolean;
}

export function computeHorizontalGliderMotion(
  input: HorizontalGliderInput
): HorizontalGliderResult {
  const left = Math.round((input.targetRect.left - input.barRect.left) * 100) / 100;
  const top = Math.round((input.targetRect.top - input.barRect.top) * 100) / 100;
  const width = Math.max(0, Math.round(input.targetRect.width * 100) / 100);
  const height = Math.max(0, Math.round(input.targetRect.height * 100) / 100);

  const hasPrev = Boolean(input.wasVisible) && Number.isFinite(input.prevX);
  const dist = hasPrev ? Math.abs(left - (input.prevX as number)) : 0;

  // Volume-conserving horizontal droplet stretch when gliding between toolbar tools
  const rawStretchX =
    input.stretch !== false && hasPrev && dist > 4
      ? 1 + Math.min(dist / 360, 0.18)
      : 1;
  const stretchX = Math.round(rawStretchX * 1000) / 1000;
  const stretchY = Math.round((1 - (stretchX - 1) * 0.32) * 1000) / 1000;

  return {
    left,
    top,
    width,
    height,
    borderRadius: input.borderRadius || '9px',
    tone: input.tone || 'default',
    stretchX,
    stretchY,
    shouldSnapBack: stretchX > 1.01,
  };
}

const TOOLBAR_GLIDER_TARGET_SELECTOR =
  '.workspace-toolbar .btn-icon, .workspace-toolbar .doc-save-status-btn';

export function resolveToolbarGliderTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  // Ignore elements inside popout menus/sheets so hovering dropdown items never hijacks the bar glider
  if (node.closest('.header-popout-panel, .doc-save-popover')) return null;
  const target = node.closest<HTMLElement>(TOOLBAR_GLIDER_TARGET_SELECTOR);
  if (!target) return null;
  if (target.hasAttribute('disabled') || target.getAttribute('aria-disabled') === 'true') {
    return null;
  }
  return target;
}

export function getToolbarGliderTone(target: Element): ToolbarGliderTone {
  if (target.classList.contains('btn-danger')) return 'danger';
  if (target.classList.contains('is-active')) return 'active';
  return 'default';
}

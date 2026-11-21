export interface DropletRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DropletRippleGeometry {
  x: number;
  y: number;
  size: number;
}

export type DropletGlideDirection = '' | 'to-preview' | 'to-editor';

/**
 * Pure geometry calculation for a water-droplet caustic ripple inside a glass surface.
 * Clamps pointer coordinates inside the element bounds and falls back to center for keyboard activation.
 */
export function computeDropletRipple(
  rect: DropletRect,
  clientX?: number | null,
  clientY?: number | null,
): DropletRippleGeometry {
  const safeW = Math.max(0, Number.isFinite(rect.width) ? rect.width : 0);
  const safeH = Math.max(0, Number.isFinite(rect.height) ? rect.height : 0);

  const hasPointer =
    typeof clientX === 'number' &&
    typeof clientY === 'number' &&
    Number.isFinite(clientX) &&
    Number.isFinite(clientY) &&
    (clientX !== 0 || clientY !== 0);

  const rawX = hasPointer ? clientX - rect.left : safeW / 2;
  const rawY = hasPointer ? clientY - rect.top : safeH / 2;

  const x = Math.max(0, Math.min(safeW, rawX));
  const y = Math.max(0, Math.min(safeH, rawY));

  const maxDistX = Math.max(x, safeW - x);
  const maxDistY = Math.max(y, safeH - y);
  const radius = Math.hypot(maxDistX, maxDistY);
  const size = Math.max(28, Math.ceil(radius * 2.15));

  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    size,
  };
}

/**
 * Determines the elastic droplet glide direction when toggling between mobile Editor and Preview views.
 */
export function getDropletGlideDirection(
  prevView: string | null | undefined,
  nextView: string | null | undefined,
): DropletGlideDirection {
  if (!prevView || !nextView || prevView === nextView) return '';
  if (prevView === 'editor' && nextView === 'preview') return 'to-preview';
  if (prevView === 'preview' && nextView === 'editor') return 'to-editor';
  return '';
}

const LIQUID_RIPPLE_SELECTOR = [
  '.btn-menu-toggle',
  '.btn-header-settings',
  '.workspace-toolbar .btn-icon',
  '.workspace-toolbar .btn-toolbar-dropdown',
  '.header-popout-panel.is-floating .popout-item',
  '.mobile-nav-chip',
  '.mobile-focus-exit-pill',
  '.scroll-quick-btn',
  '.btn-header-sync',
  '.bottom-sheet-close',
].join(', ');

/**
 * Attaches a single lightweight delegated pointerdown listener that spawns a GPU-composited
 * water-droplet caustic ripple on mobile glass buttons (<= 960px, honoring prefers-reduced-motion).
 */
export function attachMobileLiquidRipples(root: HTMLElement | Document = document): () => void {
  if (typeof window === 'undefined' || !root) return () => {};

  const handlePointerDown = (event: Event) => {
    const pe = event as PointerEvent;
    if (window.innerWidth > 960) return;
    if (pe.button !== undefined && pe.button !== 0) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

    const target = pe.target as HTMLElement | null;
    const host = target?.closest?.(LIQUID_RIPPLE_SELECTOR) as HTMLElement | null;
    if (!host || host.hasAttribute('disabled')) return;

    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const geom = computeDropletRipple(rect, pe.clientX, pe.clientY);

    // Ensure clipping container for ripple without disturbing fixed/absolute positioning
    const computedPos = window.getComputedStyle(host).position;
    if (computedPos === 'static') {
      host.style.position = 'relative';
    }
    host.classList.add('has-liquid-ripple');

    const wave = document.createElement('span');
    wave.className = 'liquid-droplet-wave';
    wave.setAttribute('aria-hidden', 'true');
    wave.style.width = `${geom.size}px`;
    wave.style.height = `${geom.size}px`;
    wave.style.left = `${geom.x}px`;
    wave.style.top = `${geom.y}px`;

    host.appendChild(wave);

    const cleanup = () => {
      wave.remove();
    };
    wave.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 620);
  };

  root.addEventListener('pointerdown', handlePointerDown, { passive: true });
  return () => {
    root.removeEventListener('pointerdown', handlePointerDown);
  };
}

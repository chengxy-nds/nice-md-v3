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
export type DropletSurfaceKind = 'orb' | 'row';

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
  const size = Math.max(30, Math.ceil(radius * 2.2));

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

/**
 * Classifies a tapped mobile surface so wide rows receive a restrained liquid settle
 * while compact glass orbs/buttons get a lively water-droplet elastic rebound.
 */
export function resolveDropletSurfaceKind(width: number, height: number): DropletSurfaceKind {
  const safeW = Math.max(0, Number.isFinite(width) ? width : 0);
  const safeH = Math.max(1, Number.isFinite(height) ? height : 1);
  if (safeW >= 140 && safeW / safeH >= 2.6) {
    return 'row';
  }
  return 'orb';
}

const REBOUND_EXEMPT_CLASSES = new Set([
  'tab-view-btn',
  'editor-lightbox-nav-btn',
]);

/**
 * Determines whether a tapped control should receive the elastic scale rebound class.
 * Elements with layout-critical transforms (like vertically centered nav arrows) or
 * segmented tabs driven by an external glider still receive the droplet ripple without rebound.
 */
export function shouldApplyDropletRebound(classNames: Iterable<string>): boolean {
  for (const name of classNames) {
    if (REBOUND_EXEMPT_CLASSES.has(name)) return false;
  }
  return true;
}

const LIQUID_RIPPLE_SELECTOR = [
  '.btn-menu-toggle',
  '.btn-header-settings',
  '.tab-view-btn',
  '.workspace-toolbar .btn-icon',
  '.workspace-toolbar .btn-toolbar-dropdown',
  '.header-popout-panel.is-floating .popout-item',
  '.mobile-focus-exit-pill',
  '.scroll-quick-btn',
  '.btn-header-sync',
  '.header-sync-channel',
  '.header-sync-item',
  '.editor-footer-images-btn',
  '.bottom-sheet-close',
  '.wheel-item',
  '.sidebar-toolbar-btn',
  '.sidebar-search-create-btn',
  '.sidebar-fab-create',
  '.file-row',
  '.folder-row',
  '.trash',
  '.settings-card .btn-close',
  '.platform-tab-btn',
  '.stepper-btn',
  '.btn-save-settings',
  '.btn-secondary-action',
  '.ops-action-btn',
  '.sync-state-button',
  '.btn-cloud-test',
  '.btn-cloud-save',
  '.btn-test-connection',
  '.btn-quick-fill',
  '.credential-migrate-btn',
  '.connection-clear-btn',
  '.editor-lightbox-btn',
  '.editor-lightbox-close',
  '.editor-lightbox-nav-btn',
  '.editor-lightbox-thumb-btn',
  '.collage-modal-container .btn-close',
  '.mobile-panel-tab',
  '.source-tab-btn',
  '.layout-count-tab',
  '.layout-btn',
  '.ratio-card',
  '.btn-tool',
  '.btn-footer-action',
  '.upload-select-btn',
  '.card-crop-btn',
  '.cropper-modal-container .btn-close',
  '.ratio-pill-btn',
  '.btn-transform',
  '.btn-footer-secondary',
  '.btn-footer-primary',
  '.btn-primary',
  '.btn-slate-primary',
  'button.is-primary',
].join(', ');

/**
 * Attaches lightweight delegated pointer listeners on mobile (<= 960px, honoring prefers-reduced-motion)
 * so EVERY interactive control responds with:
 * 1) a dual-ring refractive water-droplet caustic ripple from the exact tap point, and
 * 2) an elastic jelly spring-back micro-animation on release.
 */
export function attachMobileLiquidRipples(root: HTMLElement | Document = document): () => void {
  if (typeof window === 'undefined' || !root) return () => {};

  const reboundTimers = new WeakMap<HTMLElement, number>();
  let pressedHost: HTMLElement | null = null;
  let pressedKind: DropletSurfaceKind = 'orb';

  const triggerRebound = (host: HTMLElement, kind: DropletSurfaceKind) => {
    const prevTimer = reboundTimers.get(host);
    if (prevTimer) window.clearTimeout(prevTimer);

    const cls = kind === 'row' ? 'is-droplet-rebound-row' : 'is-droplet-rebound-orb';
    host.classList.remove('is-droplet-rebound-orb', 'is-droplet-rebound-row');
    // Force reflow so rapid consecutive taps re-trigger the elastic spring cleanly
    void host.offsetWidth;
    host.classList.add(cls);

    const timer = window.setTimeout(() => {
      host.classList.remove(cls);
      reboundTimers.delete(host);
    }, 420);
    reboundTimers.set(host, timer);
  };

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

    pressedHost = host;
    pressedKind = resolveDropletSurfaceKind(rect.width, rect.height);

    const geom = computeDropletRipple(rect, pe.clientX, pe.clientY);

    const computedStyle = window.getComputedStyle(host);
    if (computedStyle.position === 'static') {
      host.style.position = 'relative';
    }
    if (
      (computedStyle.overflow === 'visible' || computedStyle.overflowX === 'visible') &&
      !host.classList.contains('btn-header-sync')
    ) {
      host.style.overflow = 'hidden';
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
    window.setTimeout(cleanup, 680);
  };

  const handlePointerUp = () => {
    if (!pressedHost) return;
    const host = pressedHost;
    const kind = pressedKind;
    pressedHost = null;
    if (window.innerWidth > 960) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    if (!host.isConnected) return;
    if (!shouldApplyDropletRebound(host.classList)) return;
    triggerRebound(host, kind);
  };

  const handlePointerCancel = () => {
    pressedHost = null;
  };

  root.addEventListener('pointerdown', handlePointerDown, { passive: true });
  root.addEventListener('pointerup', handlePointerUp, { passive: true });
  root.addEventListener('pointercancel', handlePointerCancel, { passive: true });
  return () => {
    root.removeEventListener('pointerdown', handlePointerDown);
    root.removeEventListener('pointerup', handlePointerUp);
    root.removeEventListener('pointercancel', handlePointerCancel);
  };
}

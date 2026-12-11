export interface PointerGlassCoords {
  xPx: number;
  yPx: number;
  xPct: number;
  yPct: number;
  rippleSize: number;
}

export interface RippleEligibilityInput {
  reducedMotion: boolean;
  disabled: boolean;
  button: number;
  isTextInput: boolean;
  matchesInteractiveSurface: boolean;
}

export interface SpecularTrackingEligibilityInput {
  isDesktopClient: boolean;
  reducedMotion: boolean;
}

export interface LiquidGlassInteractionOptions {
  isDesktopClient?: boolean;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Compute pointer coordinates relative to a glass surface rect for specular lighting
 * and droplet refraction ripple sizing. Pure and deterministic for unit testing.
 */
export function computePointerGlassCoords(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number
): PointerGlassCoords {
  const width = Math.max(1, Number(rect.width) || 1);
  const height = Math.max(1, Number(rect.height) || 1);
  const xPx = clampNumber(clientX - rect.left, 0, width);
  const yPx = clampNumber(clientY - rect.top, 0, height);
  const xPct = Math.round((xPx / width) * 1000) / 10;
  const yPct = Math.round((yPx / height) * 1000) / 10;

  // Farthest corner distance * 2 ensures the droplet ring smoothly clears the control
  const dx = Math.max(xPx, width - xPx);
  const dy = Math.max(yPx, height - yPx);
  const diameter = Math.ceil(Math.hypot(dx, dy) * 2.1);
  const rippleSize = clampNumber(diameter, 48, 320);

  return { xPx, yPx, xPct, yPct, rippleSize };
}

/**
 * Decide whether a pointerdown event should emit a tactile water-droplet ripple.
 */
export function shouldEmitDropletRipple(input: RippleEligibilityInput): boolean {
  if (input.reducedMotion) return false;
  if (input.disabled) return false;
  if (input.button !== 0) return false;
  if (input.isTextInput) return false;
  return input.matchesInteractiveSurface;
}

/**
 * Decide whether continuous pointermove specular lighting should run.
 * Disabled in the desktop client to prevent per-frame style/background repaints on macOS Retina.
 */
export function shouldEnableSpecularTracking(input: SpecularTrackingEligibilityInput): boolean {
  if (input.isDesktopClient) return false;
  if (input.reducedMotion) return false;
  return true;
}

const SPECULAR_SURFACE_SELECTOR = [
  '.nx-modal-card',
  '.doc-menu-dropdown',
  '.tab-context-menu',
  '.copy-popout-panel',
  '.nav-sync-dropdown',
  '.doc-save-popover',
  '.url-import-popover',
  '.find-bar',
  '.btn-toolbar-dropdown',
  '.sidebar-container',
  '.nav-sidebar',
  '.preview-right-bar',
  '.syntax-drawer-panel',
  '.petal-center-btn'
].join(', ');

const RIPPLE_TARGET_SELECTOR = [
  '.nav-rail-btn',
  '.nav-brand',
  '.workspace-toolbar .btn-icon',
  '.btn-toolbar-dropdown',
  '.bar-action-btn',
  '.bar-publish-btn',
  '.workspace-tab-item',
  '.workspace-tab-add',
  '.doc-save-status-btn',
  '.sidebar-container .icon-btn',
  '.sidebar-container .search-new-btn',
  '.sidebar-container .file-row',
  '.header-popout-panel .popout-item',
  '.doc-menu-dropdown .menu-item',
  '.tab-context-menu .tab-menu-item',
  '.copy-popout-panel .popout-item',
  '.nav-sync-dropdown .nav-sync-item',
  '.nav-sync-dropdown .nav-sync-channel',
  '.mode-tab-btn',
  '.syntax-btn-primary',
  '.syntax-btn-secondary',
  '.btn-empty-new-tab',
  '.btn-primary',
  '.btn-slate-primary',
  'button.is-primary',
  '.btn-drawer-close',
  '.btn-action-tool',
  '.btn-action-dark',
  '.channel-filter-tab',
  '.platform-row-item',
  '.btn-gradient-launch',
  '.btn-empty-primary',
  '.btn-empty-secondary',
  '.overview-cover-empty',
  '.petal-center-btn',
  '.petal-node-btn'
].join(', ');

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Install lightweight delegated pointer specular tracking + tactile water-droplet ripples
 * for Web desktop Liquid Glass surfaces. Returns a cleanup disposer.
 */
export function installLiquidGlassInteractions(
  options: LiquidGlassInteractionOptions = {}
): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }

  const isDesktopClient = Boolean(options.isDesktopClient);
  const trackSpecular = shouldEnableSpecularTracking({
    isDesktopClient,
    reducedMotion: false
  });

  let rafId = 0;
  let pendingClientX = 0;
  let pendingClientY = 0;
  let pendingTarget: HTMLElement | null = null;
  let activeSpecularHost: HTMLElement | null = null;

  const clearActiveSpecular = () => {
    if (activeSpecularHost) {
      activeSpecularHost.classList.remove('is-lg-lit');
      activeSpecularHost = null;
    }
  };

  const flushPointerSpecular = () => {
    rafId = 0;
    if (prefersReducedMotion()) {
      clearActiveSpecular();
      return;
    }
    const target = pendingTarget;
    if (!target || typeof target.closest !== 'function') {
      clearActiveSpecular();
      return;
    }
    const host = target.closest(SPECULAR_SURFACE_SELECTOR) as HTMLElement | null;
    if (activeSpecularHost && activeSpecularHost !== host) {
      activeSpecularHost.classList.remove('is-lg-lit');
    }
    if (!host) {
      activeSpecularHost = null;
      return;
    }
    const rect = host.getBoundingClientRect();
    const coords = computePointerGlassCoords(rect, pendingClientX, pendingClientY);
    host.style.setProperty('--lg-x', `${coords.xPct}%`);
    host.style.setProperty('--lg-y', `${coords.yPct}%`);
    host.classList.add('is-lg-lit');
    activeSpecularHost = host;
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    pendingClientX = e.clientX;
    pendingClientY = e.clientY;
    pendingTarget = e.target as HTMLElement | null;
    if (!rafId) {
      rafId = window.requestAnimationFrame(flushPointerSpecular);
    }
  };

  const handlePointerDown = (e: PointerEvent) => {
    const rawTarget = e.target as HTMLElement | null;
    if (!rawTarget || typeof rawTarget.closest !== 'function') return;

    const isTextInput = Boolean(rawTarget.closest('input, textarea, [contenteditable="true"]'));
    const host = rawTarget.closest(RIPPLE_TARGET_SELECTOR) as HTMLElement | null;
    const disabled = Boolean(
      host &&
        ((host as HTMLButtonElement).disabled ||
          host.getAttribute('aria-disabled') === 'true')
    );

    if (
      !shouldEmitDropletRipple({
        reducedMotion: prefersReducedMotion(),
        disabled,
        button: e.button,
        isTextInput,
        matchesInteractiveSurface: Boolean(host)
      }) ||
      !host
    ) {
      return;
    }

    const rect = host.getBoundingClientRect();
    const coords = computePointerGlassCoords(rect, e.clientX, e.clientY);

    // Keep ripples strictly clipped inside their control without disturbing positioned tooltips
    let layer = host.querySelector(':scope > .lg-ripple-layer') as HTMLElement | null;
    if (!layer) {
      layer = document.createElement('span');
      layer.className = 'lg-ripple-layer';
      layer.setAttribute('aria-hidden', 'true');
      host.appendChild(layer);
    }

    // Cap concurrent ripples per button to 2 for clean visuals under rapid clicks
    while (layer.childElementCount >= 2 && layer.firstElementChild) {
      layer.firstElementChild.remove();
    }

    const wave = document.createElement('span');
    wave.className = 'lg-droplet-ripple';
    wave.style.width = `${coords.rippleSize}px`;
    wave.style.height = `${coords.rippleSize}px`;
    wave.style.left = `${coords.xPx}px`;
    wave.style.top = `${coords.yPx}px`;
    layer.appendChild(wave);

    const cleanup = () => {
      wave.remove();
    };
    wave.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 560);
  };

  const handleWindowBlur = () => {
    clearActiveSpecular();
  };

  if (trackSpecular) {
    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', handleWindowBlur, { passive: true });
  }
  document.addEventListener('pointerdown', handlePointerDown, { passive: true });

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    clearActiveSpecular();
    if (trackSpecular) {
      document.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', handleWindowBlur);
    }
    document.removeEventListener('pointerdown', handlePointerDown);
  };
}

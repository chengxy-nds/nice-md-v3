export const MOBILE_VIEWPORT_BREAKPOINT = 960;
export const KEYBOARD_HEIGHT_THRESHOLD = 120;
export const ZOOM_SCALE_TOLERANCE = 1.02;

export interface MobileViewportMetricsInput {
  innerWidth: number;
  innerHeight: number;
  visualHeight?: number | null;
  visualOffsetTop?: number | null;
  visualScale?: number | null;
  baselineHeight?: number | null;
}

export interface MobileViewportMetrics {
  isMobile: boolean;
  height: number;
  offsetTop: number;
  keyboardOpen: boolean;
  isZoomed: boolean;
}

export interface BoundaryOverscrollInput {
  /** Positive when finger moves downward (trying to scroll up toward scrollTop = 0). */
  deltaY: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/**
 * Pure calculation for locking the mobile app shell to the real visible viewport
 * (accounting for iOS Safari dynamic toolbars, virtual keyboard shrink, and
 * visualViewport.offsetTop shifts without breaking user pinch-zoom).
 */
export function computeMobileViewportMetrics(
  input: MobileViewportMetricsInput
): MobileViewportMetrics {
  const innerWidth = Number.isFinite(input.innerWidth) && input.innerWidth > 0 ? input.innerWidth : 0;
  const innerHeight = Number.isFinite(input.innerHeight) && input.innerHeight > 0 ? input.innerHeight : 0;
  const isMobile = innerWidth > 0 && innerWidth <= MOBILE_VIEWPORT_BREAKPOINT;

  const scale =
    typeof input.visualScale === 'number' && Number.isFinite(input.visualScale) && input.visualScale > 0
      ? input.visualScale
      : 1;
  const isZoomed = scale > ZOOM_SCALE_TOLERANCE;

  const hasValidVisualHeight =
    typeof input.visualHeight === 'number' && Number.isFinite(input.visualHeight) && input.visualHeight > 0;
  const rawVisualHeight = hasValidVisualHeight ? (input.visualHeight as number) : innerHeight;

  const hasValidOffsetTop =
    typeof input.visualOffsetTop === 'number' && Number.isFinite(input.visualOffsetTop);
  const rawOffsetTop = hasValidOffsetTop ? Math.max(0, input.visualOffsetTop as number) : 0;

  // When pinch-zoomed, avoid shrinking the shell to the zoomed viewport slice.
  const height = Math.max(1, Math.round(isZoomed ? innerHeight : rawVisualHeight));
  const offsetTop = isZoomed ? 0 : Math.round(rawOffsetTop);

  const baseline = Math.max(
    innerHeight,
    typeof input.baselineHeight === 'number' && Number.isFinite(input.baselineHeight)
      ? input.baselineHeight
      : 0
  );
  const heightDelta = baseline > 0 ? baseline - height : 0;
  const keyboardOpen = isMobile && !isZoomed && heightDelta >= KEYBOARD_HEIGHT_THRESHOLD;

  return {
    isMobile,
    height,
    offsetTop,
    keyboardOpen,
    isZoomed,
  };
}

/**
 * Determines whether a vertical touch drag on a scrollable container has hit
 * its top or bottom scroll boundary and would chain into root viewport bounce.
 */
export function shouldBlockBoundaryOverscroll(input: BoundaryOverscrollInput): boolean {
  const { deltaY, scrollTop, scrollHeight, clientHeight } = input;
  if (!Number.isFinite(deltaY) || deltaY === 0) return false;
  if (scrollHeight <= clientHeight + 1) return true;

  // Finger dragging down -> scrolling toward top (scrollTop = 0)
  if (deltaY > 0 && scrollTop <= 0) {
    return true;
  }

  // Finger dragging up -> scrolling toward bottom
  if (deltaY < 0 && scrollTop + clientHeight >= scrollHeight - 1) {
    return true;
  }

  return false;
}

const TOUCH_GESTURE_EXEMPT_SELECTOR = [
  '[data-allow-touch-drag]',
  '.wheel-picker',
  '.editor-lightbox-stage',
  '.cropper-container',
  'input[type="range"]',
].join(', ');

function isScrollableOverflow(value: string): boolean {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

function findScrollableAncestorForDelta(
  startTarget: EventTarget | null,
  dx: number,
  dy: number
): HTMLElement | null {
  if (!(startTarget instanceof Element)) return null;

  const isHorizontal = Math.abs(dx) > Math.abs(dy);
  let node: Element | null = startTarget;

  while (node && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      if (isHorizontal) {
        if (isScrollableOverflow(style.overflowX) && node.scrollWidth > node.clientWidth + 1) {
          const atLeft = dx > 0 && node.scrollLeft <= 0;
          const atRight = dx < 0 && node.scrollLeft + node.clientWidth >= node.scrollWidth - 1;
          if (!atLeft && !atRight) {
            return node;
          }
        }
      } else if (isScrollableOverflow(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        const blocked = shouldBlockBoundaryOverscroll({
          deltaY: dy,
          scrollTop: node.scrollTop,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
        });
        if (!blocked) {
          return node;
        }
      }
    }
    node = node.parentElement;
  }

  return null;
}

export interface MobileViewportLockController {
  sync: () => void;
  destroy: () => void;
}

export function attachMobileViewportLock(options: {
  isEnabled: () => boolean;
}): MobileViewportLockController {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { sync: () => {}, destroy: () => {} };
  }

  const root = document.documentElement;
  let baselineHeight = window.innerHeight;
  let lastInnerWidth = window.innerWidth;
  let rafId = 0;
  let focusResetTimer: ReturnType<typeof setTimeout> | null = null;
  let isCurrentlyLocked = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchExempt = false;

  const resetRootScroll = () => {
    if (!isCurrentlyLocked) return;
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
    if (document.documentElement.scrollTop !== 0) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body && document.body.scrollTop !== 0) {
      document.body.scrollTop = 0;
    }
  };

  const applySync = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const vv = window.visualViewport;

    // Reset baseline on orientation / significant width change or taller viewport
    if (Math.abs(width - lastInnerWidth) > 20 || height > baselineHeight) {
      baselineHeight = height;
      lastInnerWidth = width;
    }

    const metrics = computeMobileViewportMetrics({
      innerWidth: width,
      innerHeight: height,
      visualHeight: vv?.height ?? null,
      visualOffsetTop: vv?.offsetTop ?? null,
      visualScale: vv?.scale ?? null,
      baselineHeight,
    });

    const shouldLock = metrics.isMobile && options.isEnabled();
    isCurrentlyLocked = shouldLock;

    if (shouldLock) {
      root.classList.add('is-mobile-viewport-locked');
      root.style.setProperty('--mobile-vv-height', `${metrics.height}px`);
      root.style.setProperty('--mobile-vv-top', `${metrics.offsetTop}px`);
      if (metrics.keyboardOpen) {
        root.setAttribute('data-mobile-keyboard-open', 'true');
      } else {
        root.removeAttribute('data-mobile-keyboard-open');
      }
      resetRootScroll();
    } else {
      root.classList.remove('is-mobile-viewport-locked');
      root.removeAttribute('data-mobile-keyboard-open');
      root.style.removeProperty('--mobile-vv-height');
      root.style.removeProperty('--mobile-vv-top');
    }
  };

  const scheduleSync = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      applySync();
    });
  };

  const handleWindowScroll = () => {
    if (!isCurrentlyLocked) return;
    resetRootScroll();
    scheduleSync();
  };

  const handleFocusChange = () => {
    if (!isCurrentlyLocked) return;
    scheduleSync();
    if (focusResetTimer) clearTimeout(focusResetTimer);
    focusResetTimer = setTimeout(() => {
      focusResetTimer = null;
      applySync();
    }, 120);
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (!isCurrentlyLocked || e.touches.length !== 1) {
      touchExempt = true;
      return;
    }
    const target = e.target;
    touchExempt =
      target instanceof Element && Boolean(target.closest(TOUCH_GESTURE_EXEMPT_SELECTOR));
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (!isCurrentlyLocked || touchExempt || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;

    // Ignore micro-jitter before gesture direction is established
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

    const scrollableAncestor = findScrollableAncestorForDelta(e.target, dx, dy);
    if (!scrollableAncestor && e.cancelable) {
      e.preventDefault();
    }
  };

  applySync();

  const vv = window.visualViewport;
  vv?.addEventListener('resize', scheduleSync);
  vv?.addEventListener('scroll', scheduleSync);
  window.addEventListener('resize', scheduleSync, { passive: true });
  window.addEventListener('orientationchange', scheduleSync, { passive: true });
  window.addEventListener('scroll', handleWindowScroll, { passive: true });
  document.addEventListener('focusin', handleFocusChange, true);
  document.addEventListener('focusout', handleFocusChange, true);
  document.addEventListener('touchstart', handleTouchStart, { passive: true });
  document.addEventListener('touchmove', handleTouchMove, { passive: false });

  return {
    sync: applySync,
    destroy: () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (focusResetTimer) {
        clearTimeout(focusResetTimer);
        focusResetTimer = null;
      }
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      window.removeEventListener('scroll', handleWindowScroll);
      document.removeEventListener('focusin', handleFocusChange, true);
      document.removeEventListener('focusout', handleFocusChange, true);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      root.classList.remove('is-mobile-viewport-locked');
      root.removeAttribute('data-mobile-keyboard-open');
      root.style.removeProperty('--mobile-vv-height');
      root.style.removeProperty('--mobile-vv-top');
    },
  };
}

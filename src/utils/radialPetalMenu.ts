export interface RadialPetalLayoutOptions {
  /** Radius in px from center orb center to each petal center */
  radius?: number;
  /** Starting angle in degrees (-90 = 12 o'clock) */
  startAngleDeg?: number;
  /** Total angular sweep in degrees (360 = full flower ring) */
  sweepDeg?: number;
  /** Sequential bloom delay per petal in ms */
  openStepMs?: number;
  /** Reverse fold delay per petal in ms */
  closeStepMs?: number;
  /** Respect prefers-reduced-motion */
  reducedMotion?: boolean;
}

export interface RadialPetalSlot {
  index: number;
  angleDeg: number;
  x: number;
  y: number;
  /** Unit vector pointing radially outward from center */
  dirX: number;
  dirY: number;
  /** Orientation angle in degrees for radial petal contour / tooltip side */
  petalRotateDeg: number;
  openDelayMs: number;
  closeDelayMs: number;
  tooltipPlacement: 'top' | 'right' | 'bottom' | 'left';
}

export interface SafeDockInsets {
  right: number;
  bottom: number;
}

function round2(n: number): number {
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function resolveTooltipPlacement(dirX: number, dirY: number): 'top' | 'right' | 'bottom' | 'left' {
  if (Math.abs(dirY) >= Math.abs(dirX)) {
    return dirY <= 0 ? 'top' : 'bottom';
  }
  return dirX >= 0 ? 'right' : 'left';
}

/**
 * Compute evenly spaced radial petal coordinates and sequential stagger timings
 * for a Liquid Glass flower dock. Pure and deterministic for unit testing.
 */
export function computeRadialPetals(
  count: number,
  options: RadialPetalLayoutOptions = {}
): RadialPetalSlot[] {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safeCount === 0) return [];

  const radius = Math.max(24, Number.isFinite(options.radius) ? Number(options.radius) : 62);
  const startAngleDeg = Number.isFinite(options.startAngleDeg) ? Number(options.startAngleDeg) : -90;
  const sweepDeg = Number.isFinite(options.sweepDeg) ? Number(options.sweepDeg) : 360;
  const openStepMs = Math.max(0, Number.isFinite(options.openStepMs) ? Number(options.openStepMs) : 48);
  const closeStepMs = Math.max(0, Number.isFinite(options.closeStepMs) ? Number(options.closeStepMs) : 28);
  const reducedMotion = Boolean(options.reducedMotion);

  const isFullCircle = Math.abs(sweepDeg) >= 360;
  const stepDeg = isFullCircle
    ? sweepDeg / safeCount
    : safeCount > 1
      ? sweepDeg / (safeCount - 1)
      : 0;

  const slots: RadialPetalSlot[] = [];

  for (let index = 0; index < safeCount; index++) {
    const angleDeg = round2(startAngleDeg + index * stepDeg);
    const rad = (angleDeg * Math.PI) / 180;
    const dirX = round2(Math.cos(rad));
    const dirY = round2(Math.sin(rad));
    const x = round2(Math.cos(rad) * radius);
    const y = round2(Math.sin(rad) * radius);

    slots.push({
      index,
      angleDeg,
      x,
      y,
      dirX,
      dirY,
      petalRotateDeg: round2(angleDeg + 90),
      openDelayMs: reducedMotion ? 0 : index * openStepMs,
      closeDelayMs: reducedMotion ? 0 : (safeCount - 1 - index) * closeStepMs,
      tooltipPlacement: resolveTooltipPlacement(dirX, dirY),
    });
  }

  return slots;
}

/**
 * Clamp floating dock center insets so all bloomed petals remain completely
 * inside the viewport and clear of the right rail and footer.
 */
export function computeSafeDockInsets(params: {
  viewportWidth: number;
  viewportHeight: number;
  radius: number;
  petalSize: number;
  preferredRight: number;
  preferredBottom: number;
  minRightRailReserve?: number;
  minFooterReserve?: number;
}): SafeDockInsets {
  const petalHalf = Math.max(12, params.petalSize / 2);
  const outerExtent = Math.max(24, params.radius) + petalHalf + 10;
  const minRight = (params.minRightRailReserve ?? 64) + outerExtent;
  const minBottom = (params.minFooterReserve ?? 34) + outerExtent;

  const maxRight = Math.max(minRight, params.viewportWidth - outerExtent);
  const maxBottom = Math.max(minBottom, params.viewportHeight - outerExtent);

  return {
    right: Math.round(Math.min(maxRight, Math.max(minRight, params.preferredRight))),
    bottom: Math.round(Math.min(maxBottom, Math.max(minBottom, params.preferredBottom))),
  };
}

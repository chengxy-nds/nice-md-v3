export interface Point2D {
  x: number;
  y: number;
}

export interface PupilOffsetOptions {
  maxX?: number;
  maxY?: number;
  distanceRadius?: number;
  reducedMotion?: boolean;
}

/**
 * Compute bounded pupil tracking offset inside an elliptical eye socket.
 * Keeps eye movement smooth and natural regardless of pointer distance.
 */
export function computePupilOffset(
  pointer: Point2D,
  anchor: Point2D,
  options: PupilOffsetOptions = {}
): Point2D {
  if (options.reducedMotion) {
    return { x: 0, y: 0 };
  }

  const maxX = options.maxX ?? 2.2;
  const maxY = options.maxY ?? 1.5;
  const distanceRadius = Math.max(1, options.distanceRadius ?? 180);

  const dx = pointer.x - anchor.x;
  const dy = pointer.y - anchor.y;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist < 1e-6) {
    return { x: 0, y: 0 };
  }

  // Smooth ease-out magnitude capped at 1 so near-pointer motion stays gentle.
  const norm = Math.min(1, dist / distanceRadius);
  const eased = norm * (2 - norm);
  const ux = dx / dist;
  const uy = dy / dist;

  return {
    x: Number((ux * maxX * eased).toFixed(2)),
    y: Number((uy * maxY * eased).toFixed(2))
  };
}

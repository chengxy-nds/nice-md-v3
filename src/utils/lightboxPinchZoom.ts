export interface TouchPoint {
  x: number;
  y: number;
}

export interface PinchTransformParams {
  startZoom: number;
  startPan: TouchPoint;
  startDistance: number;
  startMidpoint: TouchPoint;
  currentDistance: number;
  currentMidpoint: TouchPoint;
  stageCenter: TouchPoint;
  minZoom?: number;
  maxZoom?: number;
}

export interface TouchControllerOptions {
  getZoom: () => number;
  getPan: () => TouchPoint;
  setZoom: (zoom: number) => void;
  setPan: (pan: TouchPoint) => void;
  setInteracting?: (active: boolean) => void;
  onSwipePrev?: () => void;
  onSwipeNext?: () => void;
  minZoom?: number;
  maxZoom?: number;
}

export function clampLightboxZoom(zoom: number, min = 0.75, max = 5): number {
  if (!Number.isFinite(zoom)) return 1;
  const clamped = Math.max(min, Math.min(max, zoom));
  return Math.round(clamped * 1000) / 1000;
}

export function getTouchDistance(p1: TouchPoint, p2: TouchPoint): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

export function getTouchMidpoint(p1: TouchPoint, p2: TouchPoint): TouchPoint {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2
  };
}

export function computePinchZoomState(params: PinchTransformParams): {
  zoom: number;
  pan: TouchPoint;
} {
  const {
    startZoom,
    startPan,
    startDistance,
    startMidpoint,
    currentDistance,
    currentMidpoint,
    stageCenter,
    minZoom = 0.75,
    maxZoom = 5
  } = params;

  const safeStartZoom = startZoom > 0 ? startZoom : 1;
  const safeStartDist = Math.max(startDistance, 1);
  const ratio = Math.max(currentDistance, 1) / safeStartDist;
  const nextZoom = clampLightboxZoom(safeStartZoom * ratio, minZoom, maxZoom);

  const originRelX = startMidpoint.x - stageCenter.x;
  const originRelY = startMidpoint.y - stageCenter.y;
  const currRelX = currentMidpoint.x - stageCenter.x;
  const currRelY = currentMidpoint.y - stageCenter.y;

  const imgX = (originRelX - startPan.x) / safeStartZoom;
  const imgY = (originRelY - startPan.y) / safeStartZoom;

  return {
    zoom: nextZoom,
    pan: {
      x: Math.round((currRelX - imgX * nextZoom) * 100) / 100,
      y: Math.round((currRelY - imgY * nextZoom) * 100) / 100
    }
  };
}

function readStageCenter(event: any): TouchPoint {
  const rect = event?.currentTarget?.getBoundingClientRect?.();
  if (rect && rect.width > 0 && rect.height > 0) {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
  }
  const w = typeof window !== 'undefined' ? window.innerWidth : 390;
  const h = typeof window !== 'undefined' ? window.innerHeight : 844;
  return { x: w / 2, y: h / 2 };
}

function readTouchPoint(touch: any): TouchPoint {
  return {
    x: Number(touch?.clientX || 0),
    y: Number(touch?.clientY || 0)
  };
}

export function createLightboxTouchController(options: TouchControllerOptions) {
  const {
    getZoom,
    getPan,
    setZoom,
    setPan,
    setInteracting,
    onSwipePrev,
    onSwipeNext,
    minZoom = 0.75,
    maxZoom = 5
  } = options;

  let mode: 'idle' | 'swipe' | 'pan' | 'pinch' = 'idle';
  let swipeStart: TouchPoint | null = null;
  let panStart: TouchPoint = { x: 0, y: 0 };
  let panOrigin: TouchPoint = { x: 0, y: 0 };

  let pinchStartDist = 1;
  let pinchStartZoom = 1;
  let pinchStartPan: TouchPoint = { x: 0, y: 0 };
  let pinchStartMid: TouchPoint = { x: 0, y: 0 };
  let pinchStageCenter: TouchPoint = { x: 0, y: 0 };
  let suppressClickUntil = 0;

  function beginPinch(touches: any, event: any) {
    const p1 = readTouchPoint(touches[0]);
    const p2 = readTouchPoint(touches[1]);
    mode = 'pinch';
    swipeStart = null;
    pinchStartDist = Math.max(getTouchDistance(p1, p2), 1);
    pinchStartZoom = getZoom() || 1;
    pinchStartPan = { ...getPan() };
    pinchStartMid = getTouchMidpoint(p1, p2);
    pinchStageCenter = readStageCenter(event);
    setInteracting?.(true);
  }

  function onTouchStart(event: any) {
    const touches = event?.touches || [];
    if (touches.length >= 2) {
      event?.preventDefault?.();
      beginPinch(touches, event);
      return;
    }
    if (touches.length !== 1) return;

    const pt = readTouchPoint(touches[0]);
    if ((getZoom() || 1) > 1.02) {
      mode = 'pan';
      swipeStart = null;
      panStart = pt;
      panOrigin = { ...getPan() };
      setInteracting?.(true);
    } else {
      mode = 'swipe';
      swipeStart = pt;
      setInteracting?.(false);
    }
  }

  function onTouchMove(event: any) {
    const touches = event?.touches || [];
    if (touches.length >= 2) {
      event?.preventDefault?.();
      if (mode !== 'pinch') {
        beginPinch(touches, event);
        return;
      }
      const p1 = readTouchPoint(touches[0]);
      const p2 = readTouchPoint(touches[1]);
      const next = computePinchZoomState({
        startZoom: pinchStartZoom,
        startPan: pinchStartPan,
        startDistance: pinchStartDist,
        startMidpoint: pinchStartMid,
        currentDistance: getTouchDistance(p1, p2),
        currentMidpoint: getTouchMidpoint(p1, p2),
        stageCenter: pinchStageCenter,
        minZoom,
        maxZoom
      });
      setZoom(next.zoom);
      setPan(next.pan);
      suppressClickUntil = Date.now() + 260;
      return;
    }

    if (mode === 'pan' && touches.length === 1) {
      event?.preventDefault?.();
      const pt = readTouchPoint(touches[0]);
      const dx = pt.x - panStart.x;
      const dy = pt.y - panStart.y;
      if (Math.hypot(dx, dy) > 4) {
        suppressClickUntil = Date.now() + 220;
      }
      setPan({
        x: Math.round((panOrigin.x + dx) * 100) / 100,
        y: Math.round((panOrigin.y + dy) * 100) / 100
      });
    }
  }

  function onTouchEnd(event: any) {
    const touches = event?.touches || [];
    const changed = event?.changedTouches?.[0];

    if (mode === 'pinch') {
      suppressClickUntil = Date.now() + 280;
      if (touches.length >= 2) {
        beginPinch(touches, event);
        return;
      }
      const currentZoom = getZoom() || 1;
      if (currentZoom <= 1.05) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        mode = 'idle';
        setInteracting?.(false);
        return;
      }
      if (touches.length === 1) {
        mode = 'pan';
        panStart = readTouchPoint(touches[0]);
        panOrigin = { ...getPan() };
        setInteracting?.(true);
        return;
      }
      mode = 'idle';
      setInteracting?.(false);
      return;
    }

    if (mode === 'pan') {
      if (touches.length === 0) {
        mode = 'idle';
        setInteracting?.(false);
      }
      return;
    }

    if (mode === 'swipe') {
      const start = swipeStart;
      swipeStart = null;
      mode = 'idle';
      setInteracting?.(false);
      if (!start || !changed || Date.now() < suppressClickUntil) return;
      const dx = Number(changed.clientX ?? start.x) - start.x;
      const dy = Number(changed.clientY ?? start.y) - start.y;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) {
        onSwipeNext?.();
      } else {
        onSwipePrev?.();
      }
    }
  }

  function shouldSuppressClick(): boolean {
    return Date.now() < suppressClickUntil;
  }

  function reset() {
    mode = 'idle';
    swipeStart = null;
    suppressClickUntil = 0;
    setInteracting?.(false);
  }

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    shouldSuppressClick,
    reset
  };
}

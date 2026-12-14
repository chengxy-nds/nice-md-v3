export type ChannelLaunchStatus = 'idle' | 'ignition' | 'launched' | 'success' | 'failed';

export interface LaunchChannelSnapshot {
  status?: ChannelLaunchStatus | string;
  progress?: number;
}

export interface LaunchProgressSummary {
  total: number;
  settled: number;
  succeeded: number;
  failed: number;
  rawPercent: number;
  allSettled: boolean;
}

export type LaunchOutcomeTone = 'idle' | 'launching' | 'success' | 'partial' | 'failed';

/**
 * Clamp a numeric progress value to the [0, 100] range.
 */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Aggregate overall publishing progress across all channels in the current launch batch.
 * Settled channels ('success' or 'failed') always contribute 100% so a failed channel
 * never pulls the liquid progress level backwards.
 */
export function computeBatchLaunchProgress(
  channels: readonly LaunchChannelSnapshot[]
): LaunchProgressSummary {
  if (!Array.isArray(channels) || channels.length === 0) {
    return {
      total: 0,
      settled: 0,
      succeeded: 0,
      failed: 0,
      rawPercent: 0,
      allSettled: false
    };
  }

  let sum = 0;
  let settled = 0;
  let succeeded = 0;
  let failed = 0;

  for (const ch of channels) {
    const status = ch?.status || 'idle';
    if (status === 'success') {
      sum += 100;
      settled += 1;
      succeeded += 1;
    } else if (status === 'failed') {
      sum += 100;
      settled += 1;
      failed += 1;
    } else {
      const p = Number.isFinite(Number(ch?.progress)) ? Number(ch?.progress) : 0;
      sum += Math.max(0, Math.min(99, p));
    }
  }

  const total = channels.length;
  const allSettled = settled === total;
  const rawPercent = allSettled ? 100 : clampPercent(sum / total);

  return {
    total,
    settled,
    succeeded,
    failed,
    rawPercent,
    allSettled
  };
}

/**
 * Advance the visual liquid level smoothly towards a target percentage.
 * - While launching and waiting on async network/extension steps, gently creeps
 *   toward a ceiling (default 92%) so the liquid feels alive without falsely hitting 100%.
 * - Never moves backwards during an active launch.
 */
export function advanceLiquidProgress(
  currentDisplay: number,
  targetRaw: number,
  options: {
    isLaunching: boolean;
    allSettled?: boolean;
    creepCap?: number;
    creepStep?: number;
  }
): number {
  const safeCurrent = Number.isFinite(currentDisplay) ? Math.max(0, Math.min(100, currentDisplay)) : 0;
  const safeTarget = Number.isFinite(targetRaw) ? Math.max(0, Math.min(100, targetRaw)) : 0;

  if (options.allSettled || safeTarget >= 100) {
    return 100;
  }

  if (!options.isLaunching) {
    return safeTarget;
  }

  const creepCap = options.creepCap ?? 92;
  const creepStep = options.creepStep ?? 1.4;

  // Keep floor at least 6% once launching starts so the meniscus appears promptly
  const floorTarget = Math.max(6, safeTarget);

  if (safeCurrent < floorTarget) {
    const delta = floorTarget - safeCurrent;
    const step = Math.max(1.8, delta * 0.35);
    return Math.min(floorTarget, Number((safeCurrent + step).toFixed(2)));
  }

  // Asymptotic trickle while awaiting a slow channel response
  if (safeCurrent < creepCap) {
    const remaining = creepCap - safeCurrent;
    const trickle = Math.min(creepStep, Math.max(0.25, remaining * 0.08));
    return Math.min(creepCap, Number((safeCurrent + trickle).toFixed(2)));
  }

  return safeCurrent;
}

/**
 * Determine semantic tone for the completion state after all channels settle.
 */
export function resolveLaunchOutcomeTone(summary: LaunchProgressSummary, isLaunching: boolean): LaunchOutcomeTone {
  if (isLaunching) return 'launching';
  if (!summary.allSettled || summary.total === 0) return 'idle';
  if (summary.failed === 0) return 'success';
  if (summary.succeeded > 0) return 'partial';
  return 'failed';
}

export type LiquidPublishButtonStatus = 'idle' | 'publishing' | 'done';

/**
 * Map LaunchpadModal publish lifecycle flags to LiquidPublishButton status.
 */
export function resolveLiquidButtonStatus(params: {
  isLaunching: boolean;
  isCompleteHold: boolean;
}): LiquidPublishButtonStatus {
  if (params.isCompleteHold) return 'done';
  if (params.isLaunching) return 'publishing';
  return 'idle';
}

/**
 * Format concise Chinese button copy for each launch phase.
 */
export function formatLaunchButtonLabel(params: {
  isLaunching: boolean;
  isCompleteHold: boolean;
  isFinished: boolean;
  selectedCount: number;
  displayPercent: number;
  summary: LaunchProgressSummary;
  includePercent?: boolean;
}): string {
  const {
    isLaunching,
    isCompleteHold,
    isFinished,
    selectedCount,
    displayPercent,
    summary,
    includePercent = true
  } = params;

  if (isCompleteHold) {
    if (summary.failed === 0) {
      return summary.total > 1 ? `全部 ${summary.total} 个渠道分发完成` : '分发完成';
    }
    if (summary.succeeded > 0) {
      return `完成 ${summary.succeeded}/${summary.total} 个渠道`;
    }
    return '分发未完成，请重试';
  }

  if (isLaunching) {
    const pct = clampPercent(displayPercent);
    const total = summary.total || selectedCount;
    if (!includePercent) {
      return total > 1 ? `正在分发 (${summary.settled}/${total})` : '正在分发';
    }
    if (total > 1) {
      return `正在分发 (${summary.settled}/${total}) · ${pct}%`;
    }
    return `正在分发 · ${pct}%`;
  }

  if (isFinished) {
    return '重新发布';
  }

  if (selectedCount > 0) {
    return `一键发布 (${selectedCount} 个渠道)`;
  }

  return '请勾选需要分发的渠道';
}


export type BootLoadingPhase = 'local' | 'cloud' | 'restoring' | 'ready';

export interface BootLoadingStateInput {
  isInitialHydrating: boolean;
  isBootCloudHydrating: boolean;
  isMinHoldActive: boolean;
  docCount: number;
  cloudSyncEnabled: boolean;
}

export interface BootLoadingState {
  visible: boolean;
  phase: BootLoadingPhase;
  statusText: string;
}

export const DEFAULT_BOOT_MIN_VISIBLE_MS = 520;

export function resolveBootLoadingState(input: BootLoadingStateInput): BootLoadingState {
  const {
    isInitialHydrating,
    isBootCloudHydrating,
    isMinHoldActive,
    docCount,
    cloudSyncEnabled
  } = input;

  if (isInitialHydrating) {
    return {
      visible: true,
      phase: 'local',
      statusText: '正在读取本地工作区…'
    };
  }

  if (isBootCloudHydrating && docCount === 0) {
    return {
      visible: true,
      phase: 'cloud',
      statusText: '正在同步云端文稿与主题…'
    };
  }

  if (isMinHoldActive) {
    return {
      visible: true,
      phase: 'restoring',
      statusText: cloudSyncEnabled && docCount === 0
        ? '正在准备默认工作区…'
        : '正在还原文档与排版视图…'
    };
  }

  return {
    visible: false,
    phase: 'ready',
    statusText: ''
  };
}

export function computeBootRevealDelayMs(
  elapsedMs: number,
  minVisibleMs: number = DEFAULT_BOOT_MIN_VISIBLE_MS
): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    return Math.max(0, minVisibleMs);
  }
  if (!Number.isFinite(minVisibleMs) || minVisibleMs <= 0) {
    return 0;
  }
  return Math.max(0, Math.round(minVisibleMs - elapsedMs));
}

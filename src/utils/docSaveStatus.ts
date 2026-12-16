import { formatSyncHHMM, getCloudProviderLabel } from './cloudSyncDisplay';

export type LocalSaveState = 'saved' | 'saving';
export type CloudSyncState = 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
export type DocSaveStatusKind =
  | 'saving'
  | 'syncing'
  | 'backed-up'
  | 'pending-backup'
  | 'saved-local'
  | 'error';

export interface DocSaveStatusInput {
  localState: LocalSaveState;
  localSavedAt?: number | null;
  cloudConfigured: boolean;
  cloudEnabled?: boolean;
  cloudAutoSync?: boolean;
  cloudProvider?: string;
  cloudState: CloudSyncState;
  cloudSyncedAt?: number | null;
  docUpdatedAt?: number | null;
  cloudError?: string;
}

export interface DocSaveStatusView {
  kind: DocSaveStatusKind;
  shortLabel: string;
  timeLabel: string;
  localDetail: string;
  cloudDetail: string;
  actionHint: string;
  ariaLabel: string;
}

export function resolveDocSaveStatus(input: DocSaveStatusInput): DocSaveStatusView {
  const providerLabel = getCloudProviderLabel(input.cloudProvider);
  const localTime = formatSyncHHMM(input.localSavedAt || input.docUpdatedAt);
  const cloudTime = formatSyncHHMM(input.cloudSyncedAt);
  const cloudActive = Boolean(input.cloudConfigured && (input.cloudEnabled ?? true));

  const localDetail =
    input.localState === 'saving'
      ? '正在保存'
      : localTime
        ? `已保存 · ${localTime}`
        : '已自动保存';

  const isDocBackedUp =
    cloudActive &&
    Boolean(input.cloudSyncedAt) &&
    (!input.docUpdatedAt || Number(input.cloudSyncedAt) >= Number(input.docUpdatedAt) - 1500);

  if (input.localState === 'saving') {
    const cloudDetail = cloudActive
      ? input.cloudAutoSync
        ? `等待备份至 ${providerLabel}`
        : `${providerLabel}（手动备份）`
      : '未开启云端备份';
    return {
      kind: 'saving',
      shortLabel: '保存中',
      timeLabel: '',
      localDetail,
      cloudDetail,
      actionHint: cloudActive ? '点击立即保存并备份' : '点击立即保存',
      ariaLabel: '文档状态：正在保存',
    };
  }

  if (input.cloudState === 'syncing') {
    return {
      kind: 'syncing',
      shortLabel: '备份中',
      timeLabel: '',
      localDetail,
      cloudDetail: `正在备份至 ${providerLabel}`,
      actionHint: '正在同步云端...',
      ariaLabel: `文档状态：正在备份至 ${providerLabel}`,
    };
  }

  if (cloudActive && input.cloudState === 'error') {
    return {
      kind: 'error',
      shortLabel: '备份失败',
      timeLabel: cloudTime || '',
      localDetail,
      cloudDetail: input.cloudError
        ? `${providerLabel} 失败`
        : `${providerLabel} 备份失败`,
      actionHint: '点击重试云端备份',
      ariaLabel: `文档状态：${providerLabel} 备份失败，点击重试`,
    };
  }

  if (cloudActive) {
    if (input.cloudState === 'pending') {
      return {
        kind: 'pending-backup',
        shortLabel: '待备份',
        timeLabel: cloudTime || localTime || '',
        localDetail,
        cloudDetail: `等待自动备份至 ${providerLabel}`,
        actionHint: '点击立即备份至云端',
        ariaLabel: `文档状态：已保存本地，等待备份至 ${providerLabel}`,
      };
    }

    if (isDocBackedUp) {
      return {
        kind: 'backed-up',
        shortLabel: '已备份',
        timeLabel: cloudTime || localTime || '',
        localDetail,
        cloudDetail: cloudTime ? `已备份至 ${providerLabel} · ${cloudTime}` : `已备份至 ${providerLabel}`,
        actionHint: '点击再次同步备份',
        ariaLabel: cloudTime
          ? `文档状态：已备份至 ${providerLabel}（${cloudTime}）`
          : `文档状态：已备份至 ${providerLabel}`,
      };
    }

    if (input.cloudAutoSync) {
      return {
        kind: 'pending-backup',
        shortLabel: '待备份',
        timeLabel: cloudTime || localTime || '',
        localDetail,
        cloudDetail: `待同步至 ${providerLabel}`,
        actionHint: '点击立即备份至云端',
        ariaLabel: `文档状态：已保存本地，待同步至 ${providerLabel}`,
      };
    }

    return {
      kind: 'saved-local',
      shortLabel: '已保存',
      timeLabel: cloudTime || localTime || '',
      localDetail,
      cloudDetail: `${providerLabel} · 未自动备份`,
      actionHint: '点击立即备份至云端',
      ariaLabel: `文档状态：已保存本地（${providerLabel} 未自动备份）`,
    };
  }

  return {
    kind: 'saved-local',
    shortLabel: '已保存',
    timeLabel: localTime || '',
    localDetail,
    cloudDetail: '未开启云端备份',
    actionHint: '点击立即保存本地',
    ariaLabel: localTime ? `文档状态：本地已保存（${localTime}）` : '文档状态：本地已保存',
  };
}

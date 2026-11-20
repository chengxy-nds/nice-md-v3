export const CLOUD_PROVIDER_LABELS: Record<string, string> = {
  tidb: 'TiDB',
  neon: 'Neon',
  github: 'GitHub',
  oss: 'OSS',
  cos: 'COS',
  qiniu: '七牛云',
  upyun: '又拍云',
  obs: '华为 OBS',
  s3: 'S3',
};

export interface CloudSyncInfoLike {
  configured?: boolean;
  provider?: string;
  lastSyncTime?: number | string | null;
}

export function getCloudProviderLabel(provider?: string): string {
  if (!provider) return '云同步';
  return CLOUD_PROVIDER_LABELS[provider] || '云同步';
}

export function formatSyncHHMM(ts?: number | string | null): string {
  const num = Number(ts);
  if (!num || !Number.isFinite(num) || num <= 0) return '';
  const d = new Date(num);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatCompactSyncTime(ts?: number | string | null, nowDate: Date = new Date()): string {
  const num = Number(ts);
  if (!num || !Number.isFinite(num) || num <= 0) return '';
  const d = new Date(num);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const isToday =
    d.getFullYear() === nowDate.getFullYear() &&
    d.getMonth() === nowDate.getMonth() &&
    d.getDate() === nowDate.getDate();
  if (isToday) return hhmm;
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hhmm}`;
}

export function getSyncShortText(info: CloudSyncInfoLike | null | undefined, isCloudSyncing: boolean): string {
  if (isCloudSyncing) return '同步中';
  if (!info?.configured) return '未配置';
  const hhmm = formatSyncHHMM(info.lastSyncTime);
  return hhmm || '已就绪';
}

export function getSyncAriaLabel(info: CloudSyncInfoLike | null | undefined, isCloudSyncing: boolean): string {
  if (isCloudSyncing) return '云同步：正在同步';
  if (!info?.configured) return '云同步：未配置';
  const provider = getCloudProviderLabel(info.provider);
  const hhmm = formatSyncHHMM(info.lastSyncTime);
  return hhmm ? `云同步（${provider}，上次同步 ${hhmm}）` : `云同步（${provider}，已就绪）`;
}

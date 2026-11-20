import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCompactSyncTime,
  formatSyncHHMM,
  getCloudProviderLabel,
  getSyncAriaLabel,
  getSyncShortText,
} from './cloudSyncDisplay';

test('getCloudProviderLabel maps known providers and falls back cleanly', () => {
  assert.equal(getCloudProviderLabel('oss'), 'OSS');
  assert.equal(getCloudProviderLabel('cos'), 'COS');
  assert.equal(getCloudProviderLabel('qiniu'), '七牛云');
  assert.equal(getCloudProviderLabel('upyun'), '又拍云');
  assert.equal(getCloudProviderLabel('obs'), '华为 OBS');
  assert.equal(getCloudProviderLabel('s3'), 'S3');
  assert.equal(getCloudProviderLabel('github'), 'GitHub');
  assert.equal(getCloudProviderLabel('tidb'), 'TiDB');
  assert.equal(getCloudProviderLabel('neon'), 'Neon');
  assert.equal(getCloudProviderLabel(''), '云同步');
  assert.equal(getCloudProviderLabel(undefined), '云同步');
});

test('formatSyncHHMM and formatCompactSyncTime handle today, past days, and invalid timestamps', () => {
  const now = new Date(2026, 10, 19, 15, 30, 0);
  const sameDay = new Date(2026, 10, 19, 9, 5, 0).getTime();
  const prevDay = new Date(2026, 10, 18, 22, 8, 0).getTime();

  assert.equal(formatSyncHHMM(sameDay), '09:05');
  assert.equal(formatCompactSyncTime(sameDay, now), '09:05');
  assert.equal(formatCompactSyncTime(prevDay, now), '11-18 22:08');
  assert.equal(formatSyncHHMM(0), '');
  assert.equal(formatSyncHHMM(null), '');
  assert.equal(formatCompactSyncTime(NaN, now), '');
});

test('getSyncShortText and getSyncAriaLabel reflect syncing, unconfigured, ready, and synced states', () => {
  const ts = new Date(2026, 10, 19, 14, 7, 0).getTime();

  assert.equal(getSyncShortText({ configured: true, provider: 'oss', lastSyncTime: ts }, true), '同步中');
  assert.equal(getSyncAriaLabel({ configured: true, provider: 'oss', lastSyncTime: ts }, true), '云同步：正在同步');

  assert.equal(getSyncShortText({ configured: false }, false), '未配置');
  assert.equal(getSyncAriaLabel({ configured: false }, false), '云同步：未配置');

  assert.equal(getSyncShortText({ configured: true, provider: 'github', lastSyncTime: 0 }, false), '已就绪');
  assert.equal(getSyncAriaLabel({ configured: true, provider: 'github', lastSyncTime: 0 }, false), '云同步（GitHub，已就绪）');

  assert.equal(getSyncShortText({ configured: true, provider: 'oss', lastSyncTime: ts }, false), '14:07');
  assert.equal(getSyncAriaLabel({ configured: true, provider: 'oss', lastSyncTime: ts }, false), '云同步（OSS，上次同步 14:07）');
});

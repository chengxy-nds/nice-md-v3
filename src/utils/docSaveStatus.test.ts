import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDocSaveStatus } from './docSaveStatus';

test('shows saving state while local debounce write is pending', () => {
  const res = resolveDocSaveStatus({
    localState: 'saving',
    cloudConfigured: true,
    cloudEnabled: true,
    cloudAutoSync: true,
    cloudProvider: 'oss',
    cloudState: 'pending',
  });
  assert.equal(res.kind, 'saving');
  assert.equal(res.shortLabel, '保存中');
  assert.equal(res.localDetail, '正在保存');
  assert.match(res.cloudDetail, /OSS/);
});

test('shows saved-local when cloud backup is not configured', () => {
  const ts = new Date(2026, 10, 19, 18, 25, 0).getTime();
  const res = resolveDocSaveStatus({
    localState: 'saved',
    localSavedAt: ts,
    docUpdatedAt: ts,
    cloudConfigured: false,
    cloudState: 'idle',
  });
  assert.equal(res.kind, 'saved-local');
  assert.equal(res.shortLabel, '已保存');
  assert.equal(res.localDetail, '已保存 · 18:25');
  assert.equal(res.cloudDetail, '未开启云端备份');
});

test('shows syncing, backed-up, pending-backup, and error states for configured cloud sync', () => {
  const docTs = new Date(2026, 10, 19, 18, 25, 0).getTime();
  const syncedTs = docTs + 1000;

  const syncing = resolveDocSaveStatus({
    localState: 'saved',
    localSavedAt: docTs,
    docUpdatedAt: docTs,
    cloudConfigured: true,
    cloudEnabled: true,
    cloudAutoSync: true,
    cloudProvider: 'github',
    cloudState: 'syncing',
  });
  assert.equal(syncing.kind, 'syncing');
  assert.equal(syncing.shortLabel, '备份中');

  const backedUp = resolveDocSaveStatus({
    localState: 'saved',
    localSavedAt: docTs,
    docUpdatedAt: docTs,
    cloudConfigured: true,
    cloudEnabled: true,
    cloudAutoSync: true,
    cloudProvider: 'github',
    cloudState: 'synced',
    cloudSyncedAt: syncedTs,
  });
  assert.equal(backedUp.kind, 'backed-up');
  assert.equal(backedUp.shortLabel, '已备份');
  assert.equal(backedUp.cloudDetail, '已备份至 GitHub · 18:25');

  const staleCloud = resolveDocSaveStatus({
    localState: 'saved',
    localSavedAt: docTs + 60000,
    docUpdatedAt: docTs + 60000,
    cloudConfigured: true,
    cloudEnabled: true,
    cloudAutoSync: true,
    cloudProvider: 'oss',
    cloudState: 'idle',
    cloudSyncedAt: docTs,
  });
  assert.equal(staleCloud.kind, 'pending-backup');
  assert.equal(staleCloud.shortLabel, '待备份');

  const failed = resolveDocSaveStatus({
    localState: 'saved',
    localSavedAt: docTs,
    docUpdatedAt: docTs,
    cloudConfigured: true,
    cloudEnabled: true,
    cloudAutoSync: true,
    cloudProvider: 'tidb',
    cloudState: 'error',
    cloudError: 'timeout',
  });
  assert.equal(failed.kind, 'error');
  assert.equal(failed.shortLabel, '备份失败');
  assert.equal(failed.actionHint, '点击重试云端备份');
});

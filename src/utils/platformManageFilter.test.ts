import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isPlatformAvailable,
  isPlatformShown,
  getManageCategoryLabel,
  filterAndPartitionManagePlatforms,
} from './platformManageFilter.js';

const SAMPLE_PLATFORMS = [
  { id: 'wechat', name: '微信公众号', category: 'media', loginStatus: 'logged_in', username: '辛如因', enabled: true },
  { id: 'juejin', name: '稀土掘金', category: 'tech', loginStatus: 'logged_in', username: '程序员小富', enabled: false },
  { id: 'zhihu', name: '知乎', category: 'tech', loginStatus: 'not_logged_in', username: '', enabled: false },
  { id: 'baijiahao', name: '百家号', category: 'media', loginStatus: 'logged_in', username: '小富DD', enabled: true },
  { id: 'zip-download', name: 'Markdown 离线包', category: 'tool', loginStatus: 'unknown', username: '本地下载', enabled: false },
  { id: 'medium', name: 'Medium', category: 'global', loginStatus: 'not_logged_in', username: '', enabled: false },
];

test('isPlatformAvailable and isPlatformShown handle logged-in channels and zip-download', () => {
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[0]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[0]), true);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[1]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[1]), false);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[2]), false);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[4]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[4]), false);
});

test('filterAndPartitionManagePlatforms partitions ready vs unlogged and preserves stable order', () => {
  const res = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS);
  assert.equal(res.totalCount, 6);
  assert.equal(res.loggedInCount, 4);
  assert.equal(res.enabledCount, 2);
  assert.deepEqual(res.categoryCounts, { all: 6, tech: 2, media: 3, global: 1 });
  assert.deepEqual(res.ready.map((p) => p.id), ['wechat', 'juejin', 'baijiahao', 'zip-download']);
  assert.deepEqual(res.unlogged.map((p) => p.id), ['zhihu', 'medium']);
});

test('filterAndPartitionManagePlatforms supports search by name, id, and username', () => {
  const byName = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: '掘金' });
  assert.deepEqual(byName.ready.map((p) => p.id), ['juejin']);
  assert.equal(byName.unlogged.length, 0);

  const byUser = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: '小富DD' });
  assert.deepEqual(byUser.ready.map((p) => p.id), ['baijiahao']);

  const byId = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: 'MEDIUM' });
  assert.deepEqual(byId.unlogged.map((p) => p.id), ['medium']);
});

test('filterAndPartitionManagePlatforms filters cleanly by category and statusFilter', () => {
  const mediaEnabled = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, {
    category: 'media',
    statusFilter: 'enabled',
  });
  assert.deepEqual(mediaEnabled.ready.map((p) => p.id), ['wechat', 'baijiahao']);
  assert.equal(mediaEnabled.unlogged.length, 0);

  const techLogged = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, {
    category: 'tech',
    statusFilter: 'logged_in',
  });
  assert.deepEqual(techLogged.ready.map((p) => p.id), ['juejin']);
  assert.equal(techLogged.unlogged.length, 0);

  const emptyResult = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, {
    category: 'global',
    statusFilter: 'logged_in',
  });
  assert.equal(emptyResult.matchedCount, 0);
});

test('getManageCategoryLabel returns readable Chinese category labels', () => {
  assert.equal(getManageCategoryLabel({ category: 'tech' }), '技术社区');
  assert.equal(getManageCategoryLabel({ category: 'media' }), '媒体平台');
  assert.equal(getManageCategoryLabel({ category: 'tool' }), '本地工具');
  assert.equal(getManageCategoryLabel({ category: 'global' }), '海外平台');
});

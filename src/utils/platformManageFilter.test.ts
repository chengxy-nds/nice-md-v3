import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isPlatformAvailable,
  isPlatformShown,
  getManageCategoryLabel,
  filterAndPartitionManagePlatforms,
  resolveUserEnabledMap,
} from './platformManageFilter.js';

const SAMPLE_PLATFORMS = [
  { id: 'wechat', name: '微信公众号', category: 'media', loginStatus: 'logged_in', username: '辛如因', enabled: true },
  { id: 'juejin', name: '稀土掘金', category: 'tech', loginStatus: 'logged_in', username: '程序员小富', enabled: false },
  { id: 'zhihu', name: '知乎', category: 'tech', loginStatus: 'not_logged_in', username: '', enabled: false },
  { id: 'baijiahao', name: '百家号', category: 'media', loginStatus: 'logged_in', username: '小富DD', enabled: true },
  { id: 'zip-download', name: 'Markdown 离线包', category: 'tool', loginStatus: 'unknown', username: '本地下载', enabled: false },
  { id: 'medium', name: 'Medium', category: 'global', loginStatus: 'not_logged_in', username: '', enabled: false },
  { id: 'wordpress', name: 'WordPress', category: 'cms', loginStatus: 'logged_in', username: 'admin @ blog.example.com', enabled: true },
  { id: 'typecho', name: 'Typecho', category: 'cms', loginStatus: 'not_logged_in', username: '', enabled: false },
];

test('isPlatformAvailable and isPlatformShown handle logged-in channels and zip-download', () => {
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[0]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[0]), true);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[1]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[1]), false);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[2]), false);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[4]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[4]), false);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[6]), true);
  assert.equal(isPlatformShown(SAMPLE_PLATFORMS[6]), true);
  assert.equal(isPlatformAvailable(SAMPLE_PLATFORMS[7]), false);
  assert.equal(isPlatformShown({ id: 'juejin', loginStatus: 'logged_in' }), false);
});

test('filterAndPartitionManagePlatforms partitions ready vs unlogged and preserves stable order', () => {
  const res = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS);
  assert.equal(res.totalCount, 8);
  assert.equal(res.loggedInCount, 5);
  assert.equal(res.enabledCount, 3);
  assert.deepEqual(res.categoryCounts, { all: 8, tech: 2, media: 3, global: 1, cms: 2 });
  assert.deepEqual(res.ready.map((p) => p.id), ['wechat', 'juejin', 'baijiahao', 'zip-download', 'wordpress']);
  assert.deepEqual(res.unlogged.map((p) => p.id), ['zhihu', 'medium', 'typecho']);
});

test('filterAndPartitionManagePlatforms supports search by name, id, and username', () => {
  const byName = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: '掘金' });
  assert.deepEqual(byName.ready.map((p) => p.id), ['juejin']);
  assert.equal(byName.unlogged.length, 0);

  const byUser = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: '小富DD' });
  assert.deepEqual(byUser.ready.map((p) => p.id), ['baijiahao']);

  const byId = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: 'MEDIUM' });
  assert.deepEqual(byId.unlogged.map((p) => p.id), ['medium']);

  const byCmsHost = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, { query: 'blog.example.com' });
  assert.deepEqual(byCmsHost.ready.map((p) => p.id), ['wordpress']);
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

  const cmsAll = filterAndPartitionManagePlatforms(SAMPLE_PLATFORMS, {
    category: 'cms',
  });
  assert.deepEqual(cmsAll.ready.map((p) => p.id), ['wordpress']);
  assert.deepEqual(cmsAll.unlogged.map((p) => p.id), ['typecho']);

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
  assert.equal(getManageCategoryLabel({ category: 'cms' }), '自建博客');
});

test('resolveUserEnabledMap enables zero channels by default and strips unlogged legacy defaults on migration', () => {
  const fresh = resolveUserEnabledMap(SAMPLE_PLATFORMS);
  assert.equal(Object.values(fresh).some(Boolean), false);

  const migrated = resolveUserEnabledMap(SAMPLE_PLATFORMS, {
    legacyMap: { wechat: true, zhihu: true, juejin: true, 'zip-download': false },
  });
  assert.equal(migrated.wechat, true);
  assert.equal(migrated.juejin, true);
  assert.equal(migrated.zhihu, false);
  assert.equal(migrated['zip-download'], false);

  const saved = resolveUserEnabledMap(SAMPLE_PLATFORMS, {
    savedMap: { juejin: true, 'zip-download': true },
  });
  assert.equal(saved.juejin, true);
  assert.equal(saved['zip-download'], true);
  assert.equal(saved.wechat, false);
});

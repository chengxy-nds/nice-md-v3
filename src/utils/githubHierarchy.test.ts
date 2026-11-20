import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGroupFolderMap,
  buildDocFilePathMap,
  ensureNestedGroupsForPath,
  needsHierarchyOrPathMigration,
} from './githubHierarchy';

test('buildGroupFolderMap preserves multi-level parent/child hierarchy', () => {
  const groups = [
    { id: 'g-parent', name: '辛如因-未发布', parentId: null, createdAt: 100 },
    { id: 'g-ready', name: '已写好', parentId: 'g-parent', createdAt: 200 },
    { id: 'g-draft', name: '草稿', parentId: 'g-parent', createdAt: 300 },
    { id: 'g-deep', name: '第一批', parentId: 'g-ready', createdAt: 400 },
  ];

  const folderMap = buildGroupFolderMap(groups);
  assert.equal(folderMap.get('g-parent'), '辛如因-未发布');
  assert.equal(folderMap.get('g-ready'), '辛如因-未发布/已写好');
  assert.equal(folderMap.get('g-draft'), '辛如因-未发布/草稿');
  assert.equal(folderMap.get('g-deep'), '辛如因-未发布/已写好/第一批');
});

test('buildGroupFolderMap allows identical child folder names under different parents without suffix', () => {
  const groups = [
    { id: 'g-unpub', name: '辛如因-未发布', parentId: null, createdAt: 100 },
    { id: 'g-pub', name: '辛如因-已发布', parentId: null, createdAt: 150 },
    { id: 'g-c1', name: '草稿', parentId: 'g-unpub', createdAt: 200 },
    { id: 'g-c2', name: '草稿', parentId: 'g-pub', createdAt: 250 },
  ];

  const folderMap = buildGroupFolderMap(groups);
  assert.equal(folderMap.get('g-c1'), '辛如因-未发布/草稿');
  assert.equal(folderMap.get('g-c2'), '辛如因-已发布/草稿');
});

test('buildGroupFolderMap safely breaks circular parent references', () => {
  const groups = [
    { id: 'a', name: '目录A', parentId: 'b', createdAt: 100 },
    { id: 'b', name: '目录B', parentId: 'a', createdAt: 200 },
  ];

  const folderMap = buildGroupFolderMap(groups);
  assert.equal(folderMap.get('a'), '目录A');
  assert.equal(folderMap.get('b'), '目录B');
});

test('buildDocFilePathMap places subfolder docs under nested paths and strips duplicate .md extension', () => {
  const groups = [
    { id: 'g-parent', name: '辛如因-未发布', parentId: null, createdAt: 100 },
    { id: 'g-ready', name: '已写好', parentId: 'g-parent', createdAt: 200 },
    { id: 'g-draft', name: '草稿', parentId: 'g-parent', createdAt: 300 },
  ];
  const docs = [
    { id: 'd1', title: '短马甲 + 微喇裤', groupId: 'g-ready', createdAt: 100 },
    { id: 'd2', title: 'v2-修身平口内搭.md', groupId: 'g-ready', createdAt: 200 },
    { id: 'd3', title: '特区暴走3万步', groupId: 'g-draft', createdAt: 300 },
    { id: 'd4', title: '根目录文档', groupId: null, createdAt: 400 },
  ];

  const pathMap = buildDocFilePathMap(docs, groups, '');
  assert.equal(pathMap.get('d1'), '辛如因-未发布/已写好/短马甲 + 微喇裤.md');
  assert.equal(pathMap.get('d2'), '辛如因-未发布/已写好/v2-修身平口内搭.md');
  assert.equal(pathMap.get('d3'), '辛如因-未发布/草稿/特区暴走3万步.md');
  assert.equal(pathMap.get('d4'), '根目录文档.md');

  const withBase = buildDocFilePathMap(docs, groups, 'notes');
  assert.equal(withBase.get('d1'), 'notes/辛如因-未发布/已写好/短马甲 + 微喇裤.md');
});

test('ensureNestedGroupsForPath reconstructs full parent/child chain for externally added GitHub files', () => {
  const groups: any[] = [
    { id: 'g-parent', name: '辛如因-未发布', parentId: null, createdAt: 100 },
  ];
  const leafId = ensureNestedGroupsForPath(
    ['辛如因-未发布', '已写好', '精选'],
    groups,
    1000,
    (key) => key.replace(/\//g, '_')
  );

  assert.equal(groups.length, 3);
  const readyGroup = groups.find(g => g.name === '已写好');
  const pickGroup = groups.find(g => g.name === '精选');
  assert.ok(readyGroup);
  assert.ok(pickGroup);
  assert.equal(readyGroup.parentId, 'g-parent');
  assert.equal(pickGroup.parentId, readyGroup.id);
  assert.equal(leafId, pickGroup.id);
});

test('needsHierarchyOrPathMigration triggers automatic move when remote still has flat v1 paths', () => {
  const mergedGroups = [
    { id: 'g-parent', name: '辛如因-未发布', parentId: null, updatedAt: 500 },
    { id: 'g-ready', name: '已写好', parentId: 'g-parent', updatedAt: 500 },
  ];
  const remoteGroupsLegacy = [
    { id: 'g-parent', name: '辛如因-未发布', parentId: null, updatedAt: 500 },
    { id: 'g-ready', name: '已写好', parentId: null, updatedAt: 500 },
  ];
  const mergedDocs = [
    { id: 'd1', title: '测试文章', groupId: 'g-ready', updatedAt: 500 },
  ];
  const remoteManifestDocsLegacy = [
    { id: 'd1', title: '测试文章', groupId: 'g-ready', filePath: '已写好/测试文章.md', updatedAt: 500 },
  ];

  assert.equal(
    needsHierarchyOrPathMigration(mergedGroups, mergedDocs, remoteGroupsLegacy, remoteManifestDocsLegacy, ''),
    true
  );

  const remoteManifestDocsMigrated = [
    { id: 'd1', title: '测试文章', groupId: 'g-ready', filePath: '辛如因-未发布/已写好/测试文章.md', updatedAt: 500 },
  ];
  assert.equal(
    needsHierarchyOrPathMigration(mergedGroups, mergedDocs, mergedGroups, remoteManifestDocsMigrated, ''),
    false
  );
});

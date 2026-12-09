import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFolderSegment,
  extractBaseFolderName,
  buildLocalFolderFilePlan,
  reconstructWorkspaceFromLocalFolder,
} from './localFolderStorage';

test('sanitizeFolderSegment strips illegal filesystem characters and provides fallback', () => {
  assert.equal(sanitizeFolderSegment('  My:Doc/Name?*.md  '), 'My Doc Name .md');
  assert.equal(sanitizeFolderSegment('...'), '未命名文档');
  assert.equal(sanitizeFolderSegment('', '默认'), '默认');
});

test('extractBaseFolderName handles both POSIX and Windows paths', () => {
  assert.equal(extractBaseFolderName('/Users/alice/Documents/EasyMD/'), 'EasyMD');
  assert.equal(extractBaseFolderName('D:\\Notes\\EasyMD\\'), 'EasyMD');
});

test('buildLocalFolderFilePlan organizes docs by nested groups, skips deleted docs, and deduplicates names', () => {
  const groups = [
    { id: 'g1', name: '技术专栏', parentId: null },
    { id: 'g2', name: '前端/Vue', parentId: 'g1' },
  ];
  const docs = [
    { id: 'd1', title: '入门指南', content: '# A', groupId: 'g2', isDeleted: false },
    { id: 'd2', title: '入门指南', content: '# B', groupId: 'g2', isDeleted: false },
    { id: 'd3', title: '草稿', content: '# C', groupId: null, isDeleted: false },
    { id: 'd4', title: '已删除文档', content: '# D', groupId: null, isDeleted: true },
    { id: 'd5', title: '已删除2', content: '# E', groupId: null, is_deleted: 1 },
  ];

  const plan = buildLocalFolderFilePlan(docs, groups);
  assert.deepEqual(
    plan.map((item) => ({ docId: item.docId, relativePath: item.relativePath })),
    [
      { docId: 'd1', relativePath: '技术专栏/前端 Vue/入门指南.md' },
      { docId: 'd2', relativePath: '技术专栏/前端 Vue/入门指南 (2).md' },
      { docId: 'd3', relativePath: '草稿.md' },
    ]
  );
});

test('reconstructWorkspaceFromLocalFolder merges newer external markdown edits and imports new files', () => {
  const baseTime = 1_700_000_000_000;
  const result = reconstructWorkspaceFromLocalFolder({
    snapshot: {
      groups: [{ id: 'g1', name: '随笔', parentId: null }],
      docs: [
        {
          id: 'd1',
          title: '第一篇',
          content: '旧内容',
          groupId: 'g1',
          updatedAt: baseTime,
          isDeleted: false,
        },
      ],
    },
    markdownFiles: [
      {
        relativePath: '随笔/第一篇.md',
        content: '外部编辑器修改后的新内容',
        updatedAt: baseTime + 5000,
      },
      {
        relativePath: '新目录/独立文章.md',
        content: '# 独立导入',
        updatedAt: baseTime + 8000,
      },
    ],
  });

  assert.equal(result.docs.length, 2);
  const existing = result.docs.find((d) => d.id === 'd1');
  assert.equal(existing?.content, '外部编辑器修改后的新内容');

  const imported = result.docs.find((d) => d.title === '独立文章');
  assert.ok(imported);
  assert.equal(imported.content, '# 独立导入');
  assert.equal(result.groups.length, 2);
  const createdGroup = result.groups.find((g) => g.name === '新目录');
  assert.ok(createdGroup);
  assert.equal(imported.groupId, createdGroup.id);
});

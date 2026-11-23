import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveImportedDocTitle,
  buildImportedRootDocument,
  prependImportedRootDocument
} from './importedArticleDoc.ts';

test('resolveImportedDocTitle prefers explicit title, falls back to H1 or default', () => {
  assert.equal(resolveImportedDocTitle({ title: '  飞书部署文档  ', markdown: '# 其它标题' }), '飞书部署文档');
  assert.equal(resolveImportedDocTitle({ title: '', markdown: '# 从正文提取的标题\n\n内容' }), '从正文提取的标题');
  assert.equal(resolveImportedDocTitle({ title: '', markdown: '没有一级标题的正文' }), '网页导入文档');
});

test('buildImportedRootDocument creates root document (groupId: null) with preserved markdown', () => {
  const doc = buildImportedRootDocument(
    {
      title: '豆瓣测试文章',
      markdown: '# 豆瓣测试文章\n\n正文内容',
      sourceUrl: 'https://example.com/post'
    },
    { id: 'doc_imp_1', now: 1700000000000 }
  );

  assert.equal(doc.id, 'doc_imp_1');
  assert.equal(doc.title, '豆瓣测试文章');
  assert.equal(doc.content, '# 豆瓣测试文章\n\n正文内容');
  assert.equal(doc.groupId, null);
  assert.equal(doc.themeId, 'raw-markdown');
  assert.equal(doc.codeThemeId, 'mdnice-classic');
  assert.equal(doc.createdAt, 1700000000000);
  assert.equal(doc.updatedAt, 1700000000000);
});

test('prependImportedRootDocument adds new root doc and never mutates existing documents', () => {
  const existing = [
    { id: 'doc_1', title: '已有文档A', content: '# 已有文档A\n\n原始内容', groupId: 'grp_1' },
    { id: 'doc_2', title: '已有文档B', content: '其它内容', groupId: null }
  ];
  const snapshot = JSON.stringify(existing);

  const { nextDocs, newDoc } = prependImportedRootDocument(
    existing,
    { title: '新抓取的文章', markdown: '# 新抓取的文章\n\n新正文' },
    { id: 'doc_imp_2', now: 1700000001000 }
  );

  assert.equal(nextDocs.length, 3);
  assert.equal(nextDocs[0].id, 'doc_imp_2');
  assert.equal(nextDocs[0].groupId, null);
  assert.equal(nextDocs[1].content, '# 已有文档A\n\n原始内容');
  assert.equal(nextDocs[2].content, '其它内容');
  assert.equal(newDoc.title, '新抓取的文章');
  assert.equal(JSON.stringify(existing), snapshot);
});

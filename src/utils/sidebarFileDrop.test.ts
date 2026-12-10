import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSupportedMarkdownFileName,
  hasExternalFilesInDataTransfer,
  deriveDocTitleFromMarkdownFile,
  normalizeDroppedMarkdownText,
  filterDroppedMarkdownFiles,
  readDroppedMarkdownFiles,
} from './sidebarFileDrop.js';

test('isSupportedMarkdownFileName accepts markdown and txt extensions only', () => {
  assert.equal(isSupportedMarkdownFileName('notes.md'), true);
  assert.equal(isSupportedMarkdownFileName('README.MARKDOWN'), true);
  assert.equal(isSupportedMarkdownFileName('draft.mdown'), true);
  assert.equal(isSupportedMarkdownFileName('plain.txt'), true);
  assert.equal(isSupportedMarkdownFileName('photo.png'), false);
  assert.equal(isSupportedMarkdownFileName('archive.zip'), false);
  assert.equal(isSupportedMarkdownFileName('.md'), false);
  assert.equal(isSupportedMarkdownFileName('noext'), false);
});

test('hasExternalFilesInDataTransfer distinguishes OS files from internal sidebar drags', () => {
  assert.equal(hasExternalFilesInDataTransfer({ types: ['Files'] }), true);
  assert.equal(hasExternalFilesInDataTransfer({ types: ['Files', 'application/nicemd-doc'] }), false);
  assert.equal(hasExternalFilesInDataTransfer({ types: ['Files', 'application/nicemd-group'] }), false);
  assert.equal(hasExternalFilesInDataTransfer({ types: ['text/plain'] }), false);
  assert.equal(hasExternalFilesInDataTransfer(null), false);
});

test('deriveDocTitleFromMarkdownFile uses filename first, then frontmatter or H1', () => {
  assert.equal(deriveDocTitleFromMarkdownFile('架构设计笔记.md', '# 内部标题'), '架构设计笔记');
  assert.equal(deriveDocTitleFromMarkdownFile('', '---\ntitle: "周报总结"\n---\n# 其他'), '周报总结');
  assert.equal(deriveDocTitleFromMarkdownFile('', '\n# 欢迎使用 EasyMD\n正文'), '欢迎使用 EasyMD');
  assert.equal(deriveDocTitleFromMarkdownFile('', '纯文本内容'), '导入文档');
});

test('normalizeDroppedMarkdownText strips BOM and normalizes CRLF', () => {
  assert.equal(normalizeDroppedMarkdownText('\uFEFF# Title\r\nLine 1\rLine 2'), '# Title\nLine 1\nLine 2');
});

test('filterDroppedMarkdownFiles and readDroppedMarkdownFiles import valid files and report rejected ones', async () => {
  const mdFile = {
    name: '发布清单.md',
    size: 120,
    async text() {
      return '\uFEFF# 发布清单\r\n- 检查项';
    },
  };
  const pngFile = { name: 'cover.png', size: 2048, async text() { return ''; } };
  const hugeFile = { name: 'huge.md', size: 12 * 1024 * 1024, async text() { return ''; } };

  const filtered = filterDroppedMarkdownFiles([mdFile, pngFile, hugeFile]);
  assert.equal(filtered.accepted.length, 1);
  assert.equal(filtered.rejected.length, 1);
  assert.equal(filtered.oversized.length, 1);

  const result = await readDroppedMarkdownFiles([mdFile, pngFile, hugeFile]);
  assert.deepEqual(result.imported, [
    {
      title: '发布清单',
      content: '# 发布清单\n- 检查项',
      fileName: '发布清单.md',
    },
  ]);
  assert.deepEqual(result.rejectedNames, ['cover.png']);
  assert.deepEqual(result.oversizedNames, ['huge.md']);
  assert.deepEqual(result.failedNames, []);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDocImages, countDocImages, isValidImageUrl } from './docStats';
import { extractImagesFromMarkdown } from './collageEngine';

test('isValidImageUrl filters placeholders while accepting real URLs and paths', () => {
  assert.equal(isValidImageUrl('图片地址'), false);
  assert.equal(isValidImageUrl('url'), false);
  assert.equal(isValidImageUrl(''), false);
  assert.equal(isValidImageUrl('https://example.com/a.png'), true);
  assert.equal(isValidImageUrl('http://cdn.local/pic.webp?v=1'), true);
  assert.equal(isValidImageUrl('data:image/png;base64,AAAA'), true);
  assert.equal(isValidImageUrl('/images/cover.jpg'), true);
  assert.equal(isValidImageUrl('assets/banner.png'), true);
});

test('extractDocImages and extractImagesFromMarkdown ignore code blocks and placeholder URLs', () => {
  const sample = [
    '# 文档标题',
    '表格内行内代码示例：`| 图片 | \`![描述](图片地址)\` |`',
    '',
    '```markdown',
    '![代码块内图](https://example.com/in-fence.png)',
    '<img src="https://example.com/in-fence-html.png" />',
    '```',
    '',
    '~~~md',
    '![波浪围栏图](https://example.com/in-tilde.png)',
    '~~~',
    '',
    '正文占位符：![占位](图片地址)',
    '真实图片一：![封面](https://example.com/hero.png "标题" =260xauto)',
    '真实图片二：<img src="https://example.com/inline.jpg" alt="配图" />',
    '重复图片一：![封面重复](https://example.com/hero.png)',
  ].join('\n');

  const docImgs = extractDocImages(sample);
  assert.equal(docImgs.length, 3);
  assert.equal(countDocImages(sample), 3);
  assert.deepEqual(
    docImgs.map((i) => i.url),
    [
      'https://example.com/hero.png',
      'https://example.com/inline.jpg',
      'https://example.com/hero.png',
    ],
  );

  const collageImgs = extractImagesFromMarkdown(sample);
  assert.equal(collageImgs.length, 2);
  assert.deepEqual(
    collageImgs.map((i) => i.url),
    ['https://example.com/hero.png', 'https://example.com/inline.jpg'],
  );
});

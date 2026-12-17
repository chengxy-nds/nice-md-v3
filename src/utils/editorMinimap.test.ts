import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMinimapLines,
  computeMinimapLayout,
  minimapYToEditorScrollTop,
  minimapYToLineIndex,
  findHighlightAtMinimapY
} from './editorMinimap';

test('buildMinimapLines classifies Markdown structures accurately', () => {
  const md = [
    '# 一级标题',
    '## 二级标题',
    '### 三级标题',
    '',
    '> 引用段落内容',
    '- 列表项内容',
    '---',
    '```ts',
    'const x = 1;',
    '```',
    '普通正文段落'
  ].join('\n');

  const lines = buildMinimapLines(md);
  assert.equal(lines.length, 11);
  assert.equal(lines[0].kind, 'heading1');
  assert.equal(lines[1].kind, 'heading2');
  assert.equal(lines[2].kind, 'heading3');
  assert.equal(lines[3].kind, 'blank');
  assert.equal(lines[4].kind, 'quote');
  assert.equal(lines[5].kind, 'list');
  assert.equal(lines[6].kind, 'hr');
  assert.equal(lines[7].kind, 'code-fence');
  assert.equal(lines[8].kind, 'code');
  assert.equal(lines[9].kind, 'code-fence');
  assert.equal(lines[10].kind, 'text');
  assert.ok(lines[0].chunks.length > 0);
  assert.equal(lines[3].chunks.length, 0);
});

test('buildMinimapLines maps single-line, multi-line, and overlapping Zhuque segments with priority', () => {
  const line0 = '第一段人工写作内容，语义自然流畅。';
  const line1 = '第二段前半句疑似AI生成，后半句明显是AI模型套话模板。';
  const line2 = '第三段延续AI风格输出。';
  const md = `${line0}\n${line1}\n${line2}`;

  const line1Start = line0.length + 1;
  const line2Start = line1Start + line1.length + 1;

  const segments = [
    { id: 'seg-human', from: 0, to: line0.length, category: 'human' as const },
    { id: 'seg-sus', from: line1Start, to: line1Start + 12, category: 'suspected' as const },
    { id: 'seg-ai', from: line1Start + 13, to: line2Start + line2.length, category: 'ai' as const }
  ];

  const lines = buildMinimapLines(md, segments, 'seg-ai');
  assert.equal(lines[0].dominantCategory, 'human');
  assert.equal(lines[0].hasActiveHighlight, false);
  assert.equal(lines[0].highlights.length, 1);

  // Line 1 has both suspected and ai -> dominant should be 'ai'
  assert.equal(lines[1].highlights.length, 2);
  assert.equal(lines[1].dominantCategory, 'ai');
  assert.equal(lines[1].hasActiveHighlight, true);
  assert.ok(lines[1].highlights[0].endRatio <= lines[1].highlights[1].endRatio);

  // Line 2 is covered by multi-line ai segment
  assert.equal(lines[2].dominantCategory, 'ai');
  assert.equal(lines[2].hasActiveHighlight, true);
});

test('buildMinimapLines handles CRLF line endings cleanly', () => {
  const md = '第一行内容\r\n第二行AI内容';
  const secondStart = md.indexOf('第二行');
  const lines = buildMinimapLines(md, [
    { id: 's1', from: secondStart, to: md.length, category: 'ai' }
  ]);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].dominantCategory, null);
  assert.equal(lines[1].dominantCategory, 'ai');
});

test('computeMinimapLayout top-aligns short docs and scrolls proportionally for long docs', () => {
  const shortLayout = computeMinimapLayout({
    lineCount: 40,
    canvasHeight: 700,
    editorScrollTop: 0,
    editorScrollHeight: 1200,
    editorClientHeight: 600
  });
  assert.equal(shortLayout.minimapScrollTop, 0);
  assert.equal(shortLayout.maxMinimapScrollTop, 0);
  assert.equal(shortLayout.sliderTop, 0);
  assert.ok(shortLayout.sliderHeight > 0 && shortLayout.sliderHeight < shortLayout.contentHeight);

  const longLayoutMid = computeMinimapLayout({
    lineCount: 600,
    canvasHeight: 600,
    editorScrollTop: 5000,
    editorScrollHeight: 10600,
    editorClientHeight: 600
  });
  assert.ok(longLayoutMid.maxMinimapScrollTop > 0);
  assert.ok(Math.abs(longLayoutMid.scrollRatio - 0.5) < 0.01);
  assert.ok(longLayoutMid.minimapScrollTop > 0);
  assert.ok(longLayoutMid.sliderTop > 0 && longLayoutMid.sliderTop + longLayoutMid.sliderHeight < 600);
});

test('minimapYToEditorScrollTop and findHighlightAtMinimapY map pointer coordinates accurately', () => {
  const md = Array.from({ length: 100 }, (_, i) => `第 ${i + 1} 行测试段落内容`).join('\n');
  const targetOffset = md.indexOf('第 50 行');
  const lines = buildMinimapLines(md, [
    { id: 'seg-50', from: targetOffset, to: targetOffset + 12, category: 'ai' }
  ]);

  const layout = computeMinimapLayout({
    lineCount: lines.length,
    canvasHeight: 600,
    editorScrollTop: 0,
    editorScrollHeight: 3000,
    editorClientHeight: 600
  });

  const topScroll = minimapYToEditorScrollTop(0, layout, 3000, 600);
  const bottomScroll = minimapYToEditorScrollTop(layout.contentHeight, layout, 3000, 600);
  assert.equal(topScroll, 0);
  assert.equal(bottomScroll, 2400);

  const yForLine50 = layout.paddingTop + 49 * layout.lineStep + 1;
  assert.equal(minimapYToLineIndex(yForLine50, layout, lines.length), 49);
  const hit = findHighlightAtMinimapY(yForLine50, layout, lines);
  assert.equal(hit?.segmentId, 'seg-50');
  assert.equal(hit?.category, 'ai');
});

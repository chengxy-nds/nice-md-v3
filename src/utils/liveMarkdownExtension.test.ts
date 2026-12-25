import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveMarkdownLine } from './liveMarkdownExtension.ts';

test('parseLiveMarkdownLine hides heading markers and assigns level class', () => {
  const res = parseLiveMarkdownLine('## 章节标题');
  assert.equal(res.lineClass, 'cm-live-heading cm-live-h2');
  assert.deepEqual(res.tokens[0], { kind: 'hide', from: 0, to: 3 });
});

test('parseLiveMarkdownLine handles bold, italic, strike, highlight, underline, inline code, and links', () => {
  const line = '**粗体** *斜体* ~~删除~~ ==高亮== ++下划线++ `code` [链接](https://example.com)';
  const res = parseLiveMarkdownLine(line);
  const kinds = res.tokens.map(t => t.kind);
  assert.ok(kinds.includes('bold'));
  assert.ok(kinds.includes('italic'));
  assert.ok(kinds.includes('strike'));
  assert.ok(kinds.includes('highlight'));
  assert.ok(kinds.includes('underline'));
  assert.ok(kinds.includes('code'));
  assert.ok(kinds.includes('link'));
});

test('parseLiveMarkdownLine parses unchecked and checked task items cleanly', () => {
  const open = parseLiveMarkdownLine('- [ ] 待办事项');
  assert.equal(open.lineClass, 'cm-live-task-line');
  assert.equal(open.task?.checked, false);
  assert.equal(open.task?.markIndex, 3);

  const done = parseLiveMarkdownLine('- [x] 已完成');
  assert.equal(done.lineClass, 'cm-live-task-line is-checked');
  assert.equal(done.task?.checked, true);
});

test('parseLiveMarkdownLine parses blockquote, hr, image chip, and code fences', () => {
  assert.equal(parseLiveMarkdownLine('> 引用文字').lineClass, 'cm-live-blockquote');
  assert.equal(parseLiveMarkdownLine('---').isHr, true);
  assert.equal(parseLiveMarkdownLine('```ts').isFenceDelimiter, true);
  assert.equal(parseLiveMarkdownLine('**raw inside code**', true).tokens.length, 0);

  const img = parseLiveMarkdownLine('![封面](./assets/cover.png)');
  assert.equal(img.tokens.length, 1);
  assert.equal(img.tokens[0].kind, 'image-chip');
  assert.equal(img.tokens[0].label, '封面');
  assert.equal(img.tokens[0].url, './assets/cover.png');
});

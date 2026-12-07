import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorSelection, EditorState } from '@codemirror/state';
import {
  normalizeLineEndings,
  resolveClipboardPastePayload,
  computeSafePasteRange
} from './editorPaste';

function createMockClipboard(opts: {
  plain?: string;
  textLegacy?: string;
  html?: string;
  files?: Array<{ name?: string; type: string }>;
  items?: Array<{ type: string; file?: { name?: string; type: string } }>;
}) {
  return {
    files: opts.files || [],
    items: (opts.items || []).map((it) => ({
      type: it.type,
      getAsFile: () => it.file || null
    })),
    getData(format: string) {
      if (format === 'text/plain') return opts.plain ?? '';
      if (format === 'text') return opts.textLegacy ?? '';
      if (format === 'text/html') return opts.html ?? '';
      return '';
    }
  };
}

test('normalizes Windows CRLF and legacy CR line endings cleanly', () => {
  assert.equal(normalizeLineEndings('a\r\nb\r\nc'), 'a\nb\nc');
  assert.equal(normalizeLineEndings('a\rb\rc'), 'a\nb\nc');
  assert.equal(normalizeLineEndings('a\r\n\r\nb'), 'a\n\nb');
});

test('CodeMirror 6 paste with CRLF at end of doc or empty doc never throws RangeError', () => {
  const crlfText = '第一行内容\r\n第二行内容\r\n第三行内容';
  const payload = resolveClipboardPastePayload(createMockClipboard({ plain: crlfText }));
  assert.equal(payload.kind, 'text');
  if (payload.kind !== 'text') return;

  // Empty document paste
  const emptyState = EditorState.create({ doc: '' });
  const trEmpty = emptyState.update(
    emptyState.changeByRange((range) => ({
      changes: { from: range.from, to: range.to, insert: payload.text },
      range: EditorSelection.cursor(range.from + payload.text.length)
    }))
  );
  assert.equal(trEmpty.newDoc.toString(), '第一行内容\n第二行内容\n第三行内容');
  assert.equal(trEmpty.newSelection.main.head, trEmpty.newDoc.length);

  // Replace-all (Ctrl+A -> Ctrl+V) paste
  const fullState = EditorState.create({
    doc: 'old line 1\nold line 2',
    selection: { anchor: 0, head: 21 }
  });
  const trReplace = fullState.update(
    fullState.changeByRange((range) => ({
      changes: { from: range.from, to: range.to, insert: payload.text },
      range: EditorSelection.cursor(range.from + payload.text.length)
    }))
  );
  assert.equal(trReplace.newDoc.toString(), '第一行内容\n第二行内容\n第三行内容');
  assert.equal(trReplace.newSelection.main.head, trReplace.newDoc.length);
});

test('mixed Word/WPS/WeChat clipboard (text/plain + image/png preview) prefers text over image', () => {
  const cb = createMockClipboard({
    plain: '这是一段从 WPS 复制的正文\r\n第二行',
    html: '<p>这是一段从 WPS 复制的正文</p>',
    files: [{ name: 'image.png', type: 'image/png' }]
  });
  const payload = resolveClipboardPastePayload(cb);
  assert.equal(payload.kind, 'text');
  if (payload.kind === 'text') {
    assert.equal(payload.text, '这是一段从 WPS 复制的正文\n第二行');
  }
});

test('pure screenshot or browser Copy Image chooses image payload', () => {
  const screenshotCb = createMockClipboard({
    plain: '',
    html: '<img src="https://example.com/pic.png" />',
    files: [{ name: 'screenshot.png', type: 'image/png' }]
  });
  const payload = resolveClipboardPastePayload(screenshotCb);
  assert.equal(payload.kind, 'image');
  if (payload.kind === 'image') {
    assert.equal(payload.file.name, 'screenshot.png');
  }
});

test('macOS Finder copied image file (plain text equals filename) chooses image payload', () => {
  const finderCb = createMockClipboard({
    plain: 'cover-photo.png',
    files: [{ name: 'cover-photo.png', type: 'image/png' }]
  });
  const payload = resolveClipboardPastePayload(finderCb);
  assert.equal(payload.kind, 'image');
});

test('HTML-only clipboard falls back to htmlConverter and normalizes line endings', () => {
  const htmlOnlyCb = createMockClipboard({
    plain: '',
    html: '<h2>标题</h2><p>正文</p>'
  });
  const payload = resolveClipboardPastePayload(htmlOnlyCb, () => '## 标题\r\n\r\n正文');
  assert.equal(payload.kind, 'text');
  if (payload.kind === 'text') {
    assert.equal(payload.text, '## 标题\n\n正文');
  }
});

test('computeSafePasteRange clamps out-of-bounds indices safely', () => {
  const res = computeSafePasteRange(5, 2, 99, 'abc\r\ndef');
  assert.deepEqual(res, {
    from: 2,
    to: 5,
    insert: 'abc\ndef',
    nextPos: 9
  });
});

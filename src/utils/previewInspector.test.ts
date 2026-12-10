import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPreviewInspectLabel,
  getInspectSelectorForKey,
  computeOverlayBoxRect,
  resolvePreviewInspectMatch
} from './previewInspector';

test('getPreviewInspectLabel maps markdown keys to concise Chinese display labels', () => {
  assert.equal(getPreviewInspectLabel('body'), '页面画布');
  assert.equal(getPreviewInspectLabel('p'), '正文段落');
  assert.equal(getPreviewInspectLabel('h1'), '一级标题 H1');
  assert.equal(getPreviewInspectLabel('pre'), '代码块');
  assert.equal(getPreviewInspectLabel('td'), '表格');
  assert.equal(getPreviewInspectLabel('global-widgets'), '文章头尾挂件');
});

test('getInspectSelectorForKey resolves canonical selectors', () => {
  assert.ok(getInspectSelectorForKey('h2').includes('h2'));
  assert.ok(getInspectSelectorForKey('pre').includes('pre'));
  assert.equal(getInspectSelectorForKey('body'), '');
});

test('computeOverlayBoxRect computes relative box with padding clamped safely', () => {
  const box = computeOverlayBoxRect(
    { left: 120, top: 240, width: 300, height: 42 },
    { left: 100, top: 200, width: 600, height: 800 },
    4
  );
  assert.deepEqual(box, { left: 16, top: 36, width: 308, height: 50 });
});

test('resolvePreviewInspectMatch classifies code-block data-material nodes as code and widget slots as global-widgets', () => {
  const makeNode = ({ attrs = {}, classes = [], parent = null as any } = {}) => {
    const node: any = {
      tagName: 'SECTION',
      hasAttribute: (k: string) => Object.prototype.hasOwnProperty.call(attrs, k),
      getAttribute: (k: string) => attrs[k] ?? null,
      classList: { contains: (c: string) => classes.includes(c) },
      closest: (sel: string): any => {
        const parts = sel.split(',').map((s) => s.trim());
        for (const p of parts) {
          if (p === '[data-material="true"]' && attrs['data-material'] === 'true') return node;
          if (p === '[data-code-block="true"]' && attrs['data-code-block'] === 'true') return node;
          if (p === '.code-snippet__fix' && classes.includes('code-snippet__fix')) return node;
        }
        return parent ? parent.closest(sel) : null;
      }
    };
    return node;
  };

  const codeWrapper = makeNode({
    attrs: { 'data-material': 'true', 'data-code-block': 'true' },
    classes: ['code-snippet__fix', 'custom']
  });
  const innerPre = makeNode({ parent: codeWrapper });
  const codeMatch = resolvePreviewInspectMatch(innerPre);
  assert.equal(codeMatch?.key, 'code');
  assert.equal(codeMatch?.label, '代码块');

  const headerWidget = makeNode({
    attrs: { 'data-material': 'true', 'data-widget-slot': 'header' }
  });
  const widgetCell = makeNode({ parent: headerWidget });
  const widgetMatch = resolvePreviewInspectMatch(widgetCell);
  assert.equal(widgetMatch?.key, 'global-widgets');
  assert.equal(widgetMatch?.label, '文章头尾挂件');
});

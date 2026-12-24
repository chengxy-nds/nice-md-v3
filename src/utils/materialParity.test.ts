import test from 'node:test';
import assert from 'node:assert/strict';
import { materials } from './materialCatalog';
import {
  headingTemplates,
  quoteTemplates,
  calloutTemplates,
  underlineTemplates,
  dividerTemplates,
  listTemplates,
  tableTemplates,
  headerWidgetTemplates,
  footerWidgetTemplates,
  backgroundTemplates,
  getMaterialTemplatesForKey,
  normalizeBackgroundTemplateId
} from './materialTemplates';

test('materialCatalog and materialTemplates have 100% ID parity across all categories', () => {
  const categoryPairs: Array<[string, string, Array<{ id: string }>, boolean?]> = [
    ['backgrounds', 'body', backgroundTemplates, true],
    ['headings', 'h1', headingTemplates, false],
    ['quotes', 'blockquote', quoteTemplates, false],
    ['callouts', 'callout', calloutTemplates, false],
    ['underlines', 'u', underlineTemplates, false],
    ['dividers', 'hr', dividerTemplates, false],
    ['lists', 'li', listTemplates, false],
    ['tables', 'table', tableTemplates, false],
    ['header_widgets', 'header_widget', headerWidgetTemplates, false],
    ['footer_widgets', 'footer_widget', footerWidgetTemplates, false]
  ];

  for (const [catalogCat, popupKey, directList, isBg] of categoryPairs) {
    const catalogIds = new Set(
      materials
        .filter((m) => m.category === catalogCat)
        .map((m) => (isBg ? normalizeBackgroundTemplateId(m.id) : m.id))
        .filter((id) => id && id !== 'none')
    );

    const templateIds = new Set(
      directList.map((t) => t.id).filter((id) => id && id !== 'none')
    );

    const popupIds = new Set(
      getMaterialTemplatesForKey(popupKey)
        .map((t) => t.id)
        .filter((id) => id && id !== 'none')
    );

    assert.deepEqual(
      [...catalogIds].sort(),
      [...templateIds].sort(),
      `Mismatch between catalog (${catalogCat}) and templates`
    );
    assert.deepEqual(
      [...popupIds].sort(),
      [...templateIds].sort(),
      `Mismatch in getMaterialTemplatesForKey(${popupKey})`
    );
  }

  assert.equal(
    getMaterialTemplatesForKey('callouts').length,
    calloutTemplates.length
  );
  assert.equal(normalizeBackgroundTemplateId('bg-dot-matrix'), 'dots');
  assert.equal(normalizeBackgroundTemplateId('bg-grid-classic'), 'grid');
  assert.equal(normalizeBackgroundTemplateId('bg-clean-none'), 'none');
  assert.equal(normalizeBackgroundTemplateId('clean'), 'none');
});

test('h-orange-big-num renders stacked top-bottom layout with orange accent bar', () => {
  const catItem = materials.find((m) => m.id === 'h-orange-big-num');
  const tplItem = headingTemplates.find((t) => t.id === 'h-orange-big-num');

  assert.ok(catItem, 'h-orange-big-num must exist in materialCatalog');
  assert.ok(tplItem, 'h-orange-big-num must exist in headingTemplates');

  const rendered = tplItem!.render('这是一个较长会自动换行的测试标题', 2);
  assert.ok(rendered.includes('02'), 'template should render padded index');
  assert.ok(rendered.includes('这是一个较长会自动换行的测试标题'));

  for (const html of [catItem!.html, rendered, tplItem!.previewHtml]) {
    assert.ok(!html.includes('inline-table'), 'stacked layout must not use inline-table');
    assert.ok(!html.includes('-webkit-text-fill-color'), 'must not rely on -webkit-text-fill-color');
    assert.ok(html.includes('#FF5A1F'), 'should use original orange accent color');
  }
});

test('q-135-big-quote uses balanced flex SVG quotes with symmetric padding instead of floating inline spans', () => {
  const catItem = materials.find((m) => m.id === 'q-135-big-quote');
  const tplItem = quoteTemplates.find((t) => t.id === 'q-135-big-quote');

  assert.ok(catItem, 'q-135-big-quote must exist in materialCatalog');
  assert.ok(tplItem, 'q-135-big-quote must exist in quoteTemplates');

  const rendered = tplItem!.render('我是陆离，琢磨怎么赚钱这事我上瘾，顺便写下来');
  assert.ok(rendered.includes('我是陆离，琢磨怎么赚钱这事我上瘾，顺便写下来'));

  for (const html of [catItem!.html, rendered]) {
    assert.ok(html.includes('padding: 16px 20px'), 'card should have symmetric top/bottom padding');
    assert.ok(html.includes('display: flex'), 'quote marks and content should align in a flex row');
    assert.ok(html.includes('<svg'), 'quote glyphs should use SVG instead of OS-dependent Georgia text');
    assert.ok(!html.includes('vertical-align: -8px'), 'must not use floating vertical-align: -8px spans');
    assert.ok(!/<blockquote\b/i.test(html), 'must use <section> instead of <blockquote> for WeChat compatibility');
  }

  for (const tpl of quoteTemplates) {
    const html = typeof tpl.render === 'function' ? tpl.render('示例引用') : '';
    if (typeof html === 'string' && html) {
      assert.ok(!/<blockquote\b/i.test(html), `quote template ${tpl.id} must not emit <blockquote>`);
    }
    if (typeof tpl.previewHtml === 'string' && tpl.previewHtml) {
      assert.ok(!/<blockquote\b/i.test(tpl.previewHtml), `quote template ${tpl.id} previewHtml must not emit <blockquote>`);
    }
  }
});

test('all materialCatalog items and materialTemplates are free of WeChat-breaking CSS patterns', () => {
  const forbiddenPatterns: Array<[string, RegExp]> = [
    ['data:image/svg+xml', /data:image\/svg\+xml/i],
    ['position: absolute|fixed|relative', /position\s*:\s*(?:absolute|fixed|relative)/i],
    ['z-index', /\bz-index\s*:/i],
    ['CSS transform', /(?:^|[;\s"])transform\s*:/i],
    ['negative margin', /margin(?:-(?:top|bottom|left|right))?\s*:\s*[^;"]*-[0-9]/i],
    ['flex gap', /(?:^|[;\s"])gap\s*:\s*[0-9]/i],
    ['text-decoration wavy', /text-decoration[^;"]*wavy/i],
    ['text-underline-offset', /text-underline-offset\s*:/i],
    ['shorthand background gradient', /(?:^|[;\s"])background\s*:\s*[^;"]*gradient\(/i],
  ];

  const violations: string[] = [];

  const checkHtml = (source: string, html: unknown) => {
    if (typeof html !== 'string' || !html) return;
    for (const [label, regex] of forbiddenPatterns) {
      if (regex.test(html)) {
        violations.push(`${source} -> ${label}`);
      }
    }
  };

  for (const item of materials) {
    checkHtml(`catalog:${item.id}`, item.html);
  }

  const allTemplateGroups: Array<[string, Array<{ id: string; previewHtml?: string; render?: (...args: any[]) => any }>]> = [
    ['heading', headingTemplates],
    ['quote', quoteTemplates],
    ['callout', calloutTemplates],
    ['underline', underlineTemplates],
    ['divider', dividerTemplates],
    ['list', listTemplates],
    ['table', tableTemplates],
    ['header_widget', headerWidgetTemplates],
    ['footer_widget', footerWidgetTemplates],
    ['background', backgroundTemplates],
  ];

  for (const [groupName, templates] of allTemplateGroups) {
    for (const tpl of templates) {
      checkHtml(`template:${groupName}:${tpl.id}:previewHtml`, tpl.previewHtml);
      if (typeof tpl.render === 'function') {
        const rendered = tpl.render('测试示例标题内容', 1, {});
        checkHtml(`template:${groupName}:${tpl.id}:render`, rendered);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found WeChat-incompatible CSS in materials:\n${violations.join('\n')}`
  );
});



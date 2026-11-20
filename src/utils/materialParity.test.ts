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

test('h-orange-big-num renders stacked top-bottom layout without inline-table or transparent text fill', () => {
  const catItem = materials.find((m) => m.id === 'h-orange-big-num');
  const tplItem = headingTemplates.find((t) => t.id === 'h-orange-big-num');

  assert.ok(catItem, 'h-orange-big-num must exist in materialCatalog');
  assert.ok(tplItem, 'h-orange-big-num must exist in headingTemplates');

  const rendered = tplItem!.render('这是一个较长会自动换行的测试标题', 2);
  assert.ok(rendered.includes('02'), 'template should render padded index');
  assert.ok(rendered.includes('这是一个较长会自动换行的测试标题'));

  for (const html of [catItem!.html, rendered, tplItem!.previewHtml]) {
    assert.ok(
      !html.includes('inline-table'),
      'stacked layout must not use side-by-side inline-table'
    );
    assert.ok(
      !html.includes('-webkit-text-fill-color'),
      'WeChat-safe HTML must not rely on -webkit-text-fill-color: transparent'
    );
    assert.ok(
      html.includes('linear-gradient'),
      'stacked layout should include gradient accent bar'
    );
  }
});

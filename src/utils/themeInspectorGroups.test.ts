import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSPECTOR_GROUPS,
  DEFAULT_EXPANDED_BY_GROUP,
  normalizeInspectorTargetKey,
  resolveGroupForElement,
  selectElementsForGroup,
  getElementDisplayName,
  toggleAccordionSection,
  openAccordionSection
} from './themeInspectorGroups';

test('normalizeInspectorTargetKey maps code and table aliases cleanly', () => {
  assert.equal(normalizeInspectorTargetKey('pre'), 'code');
  assert.equal(normalizeInspectorTargetKey('inline-code'), 'inline-code');
  assert.equal(normalizeInspectorTargetKey('td'), 'table');
  assert.equal(normalizeInspectorTargetKey('thead'), 'table');
  assert.equal(normalizeInspectorTargetKey('h2'), 'h2');
});

test('resolveGroupForElement routes elements to the right group and preserves current group when applicable', () => {
  // h1 exists in both base and headings: stays in current tab when already present
  assert.equal(resolveGroupForElement('h1', 'base'), 'base');
  assert.equal(resolveGroupForElement('h1', 'headings'), 'headings');
  // h3 only exists in headings
  assert.equal(resolveGroupForElement('h3', 'base'), 'headings');
  // blockquote and table route to blocks
  assert.equal(resolveGroupForElement('blockquote', 'base'), 'blocks');
  assert.equal(resolveGroupForElement('td', 'base'), 'blocks');
  assert.equal(resolveGroupForElement('code', 'base'), 'blocks');
  // inline marks route to inline
  assert.equal(resolveGroupForElement('strong', 'base'), 'inline');
  assert.equal(resolveGroupForElement('inline-code', 'base'), 'inline');
  // widgets route to widgets
  assert.equal(resolveGroupForElement('global-widgets', 'base'), 'widgets');
});

test('selectElementsForGroup preserves group priority ordering and excludes unrelated keys', () => {
  const sample = [
    { key: 'h2', label: 'H2' },
    { key: 'body', label: 'Body' },
    { key: 'code', label: 'Code' },
    { key: 'p', label: 'P' }
  ];
  const baseItems = selectElementsForGroup(sample, 'base');
  assert.deepEqual(baseItems.map((e) => e.key), ['body', 'p', 'h2']);
  assert.deepEqual(selectElementsForGroup(sample, 'widgets'), []);
});

test('getElementDisplayName returns crisp human labels without syntax noise', () => {
  assert.equal(getElementDisplayName('body'), '页面画布');
  assert.equal(getElementDisplayName('p'), '正文段落');
  assert.equal(getElementDisplayName('h1'), '一级标题 H1');
  assert.equal(getElementDisplayName('inline-code'), '行内代码');
  assert.equal(INSPECTOR_GROUPS.length, 5);
  assert.deepEqual(DEFAULT_EXPANDED_BY_GROUP.base, ['body']);
  assert.deepEqual(DEFAULT_EXPANDED_BY_GROUP.headings, ['h1']);
});

test('toggleAccordionSection enforces strict mutual exclusion when expanding and collapses on re-click', () => {
  const s1 = toggleAccordionSection(new Set(['ul']), 'ol');
  assert.deepEqual([...s1], ['ol']);

  const s2 = toggleAccordionSection(s1, 'ol');
  assert.deepEqual([...s2], []);

  const s3 = toggleAccordionSection(new Set(['blockquote', 'ul']), 'img');
  assert.deepEqual([...s3], ['img']);

  const s4 = openAccordionSection('table');
  assert.deepEqual([...s4], ['table']);
  assert.deepEqual([...openAccordionSection('')], []);
});

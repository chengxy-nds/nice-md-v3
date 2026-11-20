import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKDOWN_SYNTAX_CATALOG,
  filterMarkdownSyntaxCatalog,
  getMarkdownSyntaxById,
  getAdjacentSyntaxId
} from './markdownSyntaxCatalog';

test('MARKDOWN_SYNTAX_CATALOG covers all supported basic and extended syntax categories with valid variants', () => {
  assert.ok(MARKDOWN_SYNTAX_CATALOG.length >= 18);
  const ids = new Set<string>();
  for (const item of MARKDOWN_SYNTAX_CATALOG) {
    assert.ok(item.id);
    assert.ok(!ids.has(item.id), `duplicate syntax id: ${item.id}`);
    ids.add(item.id);
    assert.ok(item.title);
    assert.ok(item.syntaxHint);
    assert.ok(item.variants.length >= 1);
    for (const v of item.variants) {
      assert.ok(v.markdown.trim().length > 0, `empty markdown in ${item.id}/${v.id}`);
    }
  }
  for (const requiredId of ['headings', 'callout', 'mermaid', 'math', 'table', 'toc', 'footnotes', 'ruby-abbr-kbd']) {
    assert.ok(ids.has(requiredId), `missing required syntax item: ${requiredId}`);
  }
  const mermaidItem = getMarkdownSyntaxById('mermaid');
  assert.ok(mermaidItem.variants.length >= 18, `expected comprehensive Mermaid diagram variants, got ${mermaidItem.variants.length}`);
  const variantIds = new Set(mermaidItem.variants.map((v) => v.id));
  for (const reqDiagram of ['flowchart', 'sequence', 'class', 'state', 'er', 'gantt', 'pie', 'mindmap', 'timeline', 'gitGraph', 'sankey', 'xychart', 'kanban', 'architecture']) {
    assert.ok(variantIds.has(reqDiagram), `missing Mermaid diagram variant: ${reqDiagram}`);
  }
});

test('filterMarkdownSyntaxCatalog filters by Chinese title, syntax token, or keywords', () => {
  assert.equal(filterMarkdownSyntaxCatalog('').length, MARKDOWN_SYNTAX_CATALOG.length);
  const calloutMatches = filterMarkdownSyntaxCatalog(':::');
  assert.ok(calloutMatches.some((i) => i.id === 'callout'));
  const mathMatches = filterMarkdownSyntaxCatalog('公式');
  assert.ok(mathMatches.some((i) => i.id === 'math'));
  const mindmapMatches = filterMarkdownSyntaxCatalog('mindmap');
  assert.ok(mindmapMatches.some((i) => i.id === 'mermaid'));
  assert.equal(filterMarkdownSyntaxCatalog('nonexistent-xyz-token').length, 0);
});

test('getMarkdownSyntaxById and getAdjacentSyntaxId navigate circularly', () => {
  const first = MARKDOWN_SYNTAX_CATALOG[0];
  const last = MARKDOWN_SYNTAX_CATALOG[MARKDOWN_SYNTAX_CATALOG.length - 1];
  assert.equal(getMarkdownSyntaxById('unknown-id').id, first.id);
  assert.equal(getAdjacentSyntaxId(last.id, 1), first.id);
  assert.equal(getAdjacentSyntaxId(first.id, -1), last.id);
});

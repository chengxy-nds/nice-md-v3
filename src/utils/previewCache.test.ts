import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLruCache,
  hashStringPair,
  buildPreviewRenderKey,
  rewriteCachedMermaidSvgIds,
  previewHtmlNeedsPostProcess,
  hasLikelyLatexMath
} from './previewCache.ts';

test('createLruCache evicts least-recently-used entry when over capacity', () => {
  const cache = createLruCache<string>(2);
  cache.set('a', '1');
  cache.set('b', '2');
  assert.equal(cache.get('a'), '1'); // refreshes 'a', making 'b' LRU
  cache.set('c', '3');
  assert.equal(cache.has('b'), false);
  assert.equal(cache.get('a'), '1');
  assert.equal(cache.get('c'), '3');
  assert.equal(cache.size(), 2);
  assert.equal(cache.delete('a'), true);
  assert.equal(cache.size(), 1);
});

test('hashStringPair is deterministic and sensitive to single-character edits', () => {
  const a = hashStringPair('# Hello world');
  const b = hashStringPair('# Hello world');
  const c = hashStringPair('# Hello world!');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('buildPreviewRenderKey differentiates themes, code themes, styles, and markdown while staying compact', () => {
  const longMarkdown = '# Heading\n\n'.repeat(2000);
  const base = buildPreviewRenderKey({
    markdown: longMarkdown,
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  const diffTheme = buildPreviewRenderKey({
    markdown: longMarkdown,
    themeId: 'classic-indigo',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  const diffMd = buildPreviewRenderKey({
    markdown: `${longMarkdown}!`,
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  assert.notEqual(base, diffTheme);
  assert.notEqual(base, diffMd);
  assert.ok(base.length < 160);
});

test('rewriteCachedMermaidSvgIds rewrites root svg id and internal style/url references', () => {
  const svg = '<svg id="mermaid-123" xmlns="http://www.w3.org/2000/svg"><style>#mermaid-123{fill:#000;}</style><g marker-end="url(#mermaid-123_arrow)"></g></svg>';
  const rewritten = rewriteCachedMermaidSvgIds(svg, '42');
  assert.ok(rewritten.includes('id="mermaid-cached-42"'));
  assert.ok(rewritten.includes('#mermaid-cached-42{'));
  assert.ok(rewritten.includes('url(#mermaid-cached-42_arrow)'));
  assert.equal(rewritten.includes('mermaid-123'), false);
});

test('previewHtmlNeedsPostProcess skips plain HTML and flags mermaid or math markers', () => {
  assert.deepEqual(previewHtmlNeedsPostProcess(''), { mayHaveMermaid: false, mayHaveMath: false });
  assert.deepEqual(previewHtmlNeedsPostProcess('<p>Plain paragraph</p>'), { mayHaveMermaid: false, mayHaveMath: false });
  assert.deepEqual(previewHtmlNeedsPostProcess('<div class="mermaid">graph TD</div>'), { mayHaveMermaid: true, mayHaveMath: false });
  assert.deepEqual(previewHtmlNeedsPostProcess('<span class="math-inline">x^2</span>'), { mayHaveMermaid: false, mayHaveMath: true });
  assert.deepEqual(previewHtmlNeedsPostProcess('<p>Inline $a+b$</p>'), { mayHaveMermaid: false, mayHaveMath: true });
});

test('hasLikelyLatexMath matches paired math delimiters and ignores currency', () => {
  assert.equal(hasLikelyLatexMath('Cost is $100 today'), false);
  assert.equal(hasLikelyLatexMath('Shell $HOME and $PATH'), false);
  assert.equal(hasLikelyLatexMath('Inline $E = mc^2$ formula'), true);
  assert.equal(hasLikelyLatexMath('Block $$\\sum_{i=1}^n i$$ formula'), true);
  assert.equal(hasLikelyLatexMath('Parens \\(a+b\\)'), true);
});

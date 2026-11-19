import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLruCache,
  buildPreviewRenderKey,
  rewriteCachedMermaidSvgIds,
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

test('buildPreviewRenderKey differentiates themes, code themes, styles, and markdown', () => {
  const base = buildPreviewRenderKey({
    markdown: '# Hello',
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  const diffTheme = buildPreviewRenderKey({
    markdown: '# Hello',
    themeId: 'classic-indigo',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  const diffMd = buildPreviewRenderKey({
    markdown: '# Hello!',
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    customCss: '',
    customStylesJson: '{}'
  });
  assert.notEqual(base, diffTheme);
  assert.notEqual(base, diffMd);
});

test('rewriteCachedMermaidSvgIds rewrites root svg id and internal style/url references', () => {
  const svg = '<svg id="mermaid-123" xmlns="http://www.w3.org/2000/svg"><style>#mermaid-123{fill:#000;}</style><g marker-end="url(#mermaid-123_arrow)"></g></svg>';
  const rewritten = rewriteCachedMermaidSvgIds(svg, '42');
  assert.ok(rewritten.includes('id="mermaid-cached-42"'));
  assert.ok(rewritten.includes('#mermaid-cached-42{'));
  assert.ok(rewritten.includes('url(#mermaid-cached-42_arrow)'));
  assert.equal(rewritten.includes('mermaid-123'), false);
});

test('hasLikelyLatexMath matches paired math delimiters and ignores currency', () => {
  assert.equal(hasLikelyLatexMath('Cost is $100 today'), false);
  assert.equal(hasLikelyLatexMath('Shell $HOME and $PATH'), false);
  assert.equal(hasLikelyLatexMath('Inline $E = mc^2$ formula'), true);
  assert.equal(hasLikelyLatexMath('Block $$\\sum_{i=1}^n i$$ formula'), true);
  assert.equal(hasLikelyLatexMath('Parens \\(a+b\\)'), true);
});

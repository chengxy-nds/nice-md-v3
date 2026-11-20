import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MERMAID_INIT_CONFIG,
  decodeMermaidCode,
  isMermaidCodeLang,
  matchInlineMathPrefix,
  matchBlockMathPrefix,
  matchParenInlineMathPrefix,
  matchBracketBlockMathPrefix,
  normalizeHexColorForLatex,
  buildWeChatMathImageUrl
} from './mathAndMermaid';

test('matchInlineMathPrefix matches inline formulas and ignores currency amounts', () => {
  assert.deepEqual(matchInlineMathPrefix('$E = mc^2$'), {
    raw: '$E = mc^2$',
    text: 'E = mc^2'
  });
  assert.deepEqual(matchInlineMathPrefix('$a < b$ 与其他'), {
    raw: '$a < b$',
    text: 'a < b'
  });
  assert.deepEqual(matchInlineMathPrefix('$x$'), {
    raw: '$x$',
    text: 'x'
  });
  assert.deepEqual(matchInlineMathPrefix('$\\text{价格 \\$10}$'), {
    raw: '$\\text{价格 \\$10}$',
    text: '\\text{价格 \\$10}'
  });
  assert.equal(matchInlineMathPrefix('$100 and $200'), null);
  assert.equal(matchInlineMathPrefix('$100~$200'), null);
  assert.equal(matchInlineMathPrefix('$$x^2$$'), null);
  assert.equal(matchInlineMathPrefix('$ x$'), null);
});

test('matchBlockMathPrefix matches single-line and multi-line block formulas cleanly', () => {
  const multi = matchBlockMathPrefix('$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$\n\nnext');
  assert.ok(multi);
  assert.equal(multi.text, '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}');

  const single = matchBlockMathPrefix('$$x^2 + y^2 = z^2$$');
  assert.ok(single);
  assert.equal(single.text, 'x^2 + y^2 = z^2');
});

test('matchParenInlineMathPrefix and matchBracketBlockMathPrefix support backslash LaTeX delimiters', () => {
  assert.deepEqual(matchParenInlineMathPrefix('\\(a^2 + b^2 = c^2\\) end'), {
    raw: '\\(a^2 + b^2 = c^2\\)',
    text: 'a^2 + b^2 = c^2'
  });
  assert.deepEqual(matchBracketBlockMathPrefix('\\[\n\\int_0^1 x\\,dx\n\\]'), {
    raw: '\\[\n\\int_0^1 x\\,dx\n\\]',
    text: '\\int_0^1 x\\,dx'
  });
  // Do not break escaped markdown links like \[label\](url)
  assert.equal(matchBracketBlockMathPrefix('\\[label\\](https://example.com)'), null);
});

test('decodeMermaidCode and isMermaidCodeLang handle all encodings and fence aliases', () => {
  const sample = 'mindmap\n  root((中心))\n    分支 A';
  const encoded = encodeURIComponent(sample);
  assert.equal(decodeMermaidCode(encoded, ''), sample);
  assert.equal(decodeMermaidCode('%E0%A4%A', 'fallback'), '%E0%A4%A');
  assert.equal(decodeMermaidCode(null, sample), sample);

  assert.equal(isMermaidCodeLang('mermaid'), true);
  assert.equal(isMermaidCodeLang('MERMAID {title="test"}'), true);
  assert.equal(isMermaidCodeLang('mmd'), true);
  assert.equal(isMermaidCodeLang('javascript'), false);
});

test('normalizeHexColorForLatex and buildWeChatMathImageUrl normalize colors cleanly', () => {
  assert.equal(normalizeHexColorForLatex('#abc'), 'AABBCC');
  assert.equal(normalizeHexColorForLatex('rgb(39, 117, 182)'), '2775B6');
  assert.equal(normalizeHexColorForLatex('invalid', '1F2328'), '1F2328');

  const url = buildWeChatMathImageUrl('E=mc^2', { isBlock: false, color: '#2775b6' });
  assert.ok(url.startsWith('https://latex.codecogs.com/png.image?'));
  assert.ok(url.includes('%5Cfg%7B2775B6%7D'));
});

test('MERMAID_INIT_CONFIG suppresses global error SVGs and enables responsive diagram sizing', () => {
  assert.equal(MERMAID_INIT_CONFIG.startOnLoad, false);
  assert.equal(MERMAID_INIT_CONFIG.suppressErrorRendering, true);
  assert.equal(MERMAID_INIT_CONFIG.flowchart.htmlLabels, true);
  assert.equal(MERMAID_INIT_CONFIG.mindmap.useMaxWidth, true);
  assert.equal(MERMAID_INIT_CONFIG.architecture.useMaxWidth, true);
});

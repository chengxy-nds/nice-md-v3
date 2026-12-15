import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSS_ANCHOR_DEFS,
  hasCssAnchorRule,
  findCssAnchorMatch,
  resolveCssAnchorForInspectKey,
  resolveActiveCssAnchorKey
} from './cssAnchorHelper';

const SAMPLE_CSS = `
/* @header_widget: minimal-banner */

#easymd {
  color: #2b2b2b;
  padding: 5px;
}

h1 {
  color: #0d0d0d;
  font-size: 20px;
}

blockquote {
  padding: 12px;
}

section[data-container] {
  border-top: 2.5px solid #2775b6;
}

code {
  color: #bb2243;
}

pre {
  border-radius: 8px;
}

ul {
  padding-left: 18px;
}

li {
  line-height: 1.8;
}
`;

test('hasCssAnchorRule detects existing vs missing CSS selector rules', () => {
  const h1Anchor = CSS_ANCHOR_DEFS.find((a) => a.key === 'h1');
  const calloutAnchor = CSS_ANCHOR_DEFS.find((a) => a.key === 'callout');
  const markAnchor = CSS_ANCHOR_DEFS.find((a) => a.key === 'mark');
  assert.equal(hasCssAnchorRule(SAMPLE_CSS, h1Anchor), true);
  assert.equal(hasCssAnchorRule(SAMPLE_CSS, calloutAnchor), true);
  assert.equal(hasCssAnchorRule(SAMPLE_CSS, markAnchor), false);
});

test('resolveActiveCssAnchorKey tracks caret position to nearest preceding CSS selector', () => {
  const h1Pos = SAMPLE_CSS.indexOf('font-size: 20px');
  const bqPos = SAMPLE_CSS.indexOf('padding: 12px');
  const calloutPos = SAMPLE_CSS.indexOf('border-top: 2.5px');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, SAMPLE_CSS.indexOf('padding: 5px')), 'root');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, h1Pos), 'h1');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, bqPos), 'blockquote');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, calloutPos), 'callout');
});

test('resolveCssAnchorForInspectKey maps preview tags to exact CSS selector rules', () => {
  // body -> #easymd
  const bodyAnchor = resolveCssAnchorForInspectKey('body', SAMPLE_CSS);
  assert.equal(bodyAnchor?.key, 'root');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, bodyAnchor)?.from, SAMPLE_CSS.indexOf('#easymd {'));

  // code block prefers `pre` even when `code {` appears earlier
  const codeBlockAnchor = resolveCssAnchorForInspectKey('code', SAMPLE_CSS);
  assert.equal(codeBlockAnchor?.key, 'code');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, codeBlockAnchor)?.from, SAMPLE_CSS.indexOf('pre {'));

  // inline-code targets `code {`
  const inlineCodeAnchor = resolveCssAnchorForInspectKey('inline-code', SAMPLE_CSS);
  assert.equal(inlineCodeAnchor?.key, 'inlineCode');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, inlineCodeAnchor)?.from, SAMPLE_CSS.indexOf('code {'));

  // specific list tag `li` jumps to `li {` when present, rather than `ul {`
  const liAnchor = resolveCssAnchorForInspectKey('li', SAMPLE_CSS);
  assert.equal(liAnchor?.chipKey, 'list');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, liAnchor)?.from, SAMPLE_CSS.indexOf('li {'));

  // callout targets section[data-container]
  const calloutAnchor = resolveCssAnchorForInspectKey('callout', SAMPLE_CSS);
  assert.equal(calloutAnchor?.key, 'callout');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, calloutAnchor)?.from, SAMPLE_CSS.indexOf('section[data-container]'));

  // global-widgets jumps to @header_widget directive when present
  const widgetAnchor = resolveCssAnchorForInspectKey('global-widgets', SAMPLE_CSS);
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, widgetAnchor)?.from, SAMPLE_CSS.indexOf('/* @header_widget:'));

  // extra inline/heading tags like h5/em provide starter rule & selector regex
  const h5Anchor = resolveCssAnchorForInspectKey('h5', SAMPLE_CSS);
  assert.equal(h5Anchor?.key, 'h5');
  assert.equal(findCssAnchorMatch(SAMPLE_CSS, h5Anchor), null);
  assert.ok(h5Anchor?.template.startsWith('h5 {'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSS_ANCHOR_DEFS,
  hasCssAnchorRule,
  resolveActiveCssAnchorKey
} from './cssAnchorHelper';

const SAMPLE_CSS = `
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
`;

test('hasCssAnchorRule detects existing vs missing CSS selector rules', () => {
  const h1Anchor = CSS_ANCHOR_DEFS.find((a) => a.key === 'h1');
  const markAnchor = CSS_ANCHOR_DEFS.find((a) => a.key === 'mark');
  assert.equal(hasCssAnchorRule(SAMPLE_CSS, h1Anchor), true);
  assert.equal(hasCssAnchorRule(SAMPLE_CSS, markAnchor), false);
});

test('resolveActiveCssAnchorKey tracks caret position to nearest preceding CSS selector', () => {
  const h1Pos = SAMPLE_CSS.indexOf('font-size: 20px');
  const bqPos = SAMPLE_CSS.indexOf('padding: 12px');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, 2), 'root');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, h1Pos), 'h1');
  assert.equal(resolveActiveCssAnchorKey(SAMPLE_CSS, bqPos), 'blockquote');
});

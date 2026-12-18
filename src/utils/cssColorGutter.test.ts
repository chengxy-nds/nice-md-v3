import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCssColorsFromLine,
  isLineStartInBlockComment,
  formatReplacementColor,
  parseHexColor,
  parseFunctionalColor,
} from './cssColorGutter.ts';

test('extractCssColorsFromLine parses 3/4/6/8-digit hex and functional colors accurately', () => {
  const r1 = extractCssColorsFromLine('  color: #2b2b2b;');
  assert.equal(r1.colors.length, 1);
  assert.equal(r1.colors[0].raw, '#2b2b2b');
  assert.equal(r1.colors[0].hex6, '#2b2b2b');
  assert.equal(r1.colors[0].alpha, 1);

  const r2 = extractCssColorsFromLine('  border: 1px solid #f0a;');
  assert.equal(r2.colors.length, 1);
  assert.equal(r2.colors[0].hex6, '#ff00aa');

  const r3 = extractCssColorsFromLine('  background: rgba(180, 83, 9, 0.4);');
  assert.equal(r3.colors.length, 1);
  assert.equal(r3.colors[0].hex6, '#b45309');
  assert.equal(r3.colors[0].alpha, 0.4);

  const r4 = extractCssColorsFromLine('  color: hsl(210, 100%, 50%);');
  assert.equal(r4.colors.length, 1);
  assert.equal(r4.colors[0].hex6, '#0080ff');

  const r5 = extractCssColorsFromLine('  background: linear-gradient(135deg, #18181b, #b45309);');
  assert.equal(r5.colors.length, 2);
  assert.equal(r5.colors[0].hex6, '#18181b');
  assert.equal(r5.colors[1].hex6, '#b45309');
});

test('extractCssColorsFromLine ignores CSS comments and ID selectors', () => {
  const commentLine = extractCssColorsFromLine('  /* @material: #ff0000 color: #2b2b2b */');
  assert.equal(commentLine.colors.length, 0);

  const idSelector = extractCssColorsFromLine('#abc {');
  assert.equal(idSelector.colors.length, 0);

  const doc = '/* start comment\n  color: #ff0000;\nend */\nh4 {\n  color: #2b2b2b;\n}';
  const line2Offset = doc.indexOf('  color: #ff0000;');
  assert.equal(isLineStartInBlockComment(doc, line2Offset), true);
  assert.equal(extractCssColorsFromLine('  color: #ff0000;', true).colors.length, 0);

  const line5Offset = doc.indexOf('  color: #2b2b2b;');
  assert.equal(isLineStartInBlockComment(doc, line5Offset), false);
  assert.equal(extractCssColorsFromLine('  color: #2b2b2b;', false).colors.length, 1);
});

test('formatReplacementColor preserves alpha for translucent colors and emits hex for opaque colors', () => {
  const opaque = extractCssColorsFromLine('  color: #2b2b2b;').colors[0];
  assert.equal(formatReplacementColor(opaque, '#FF5500'), '#ff5500');

  const translucent = extractCssColorsFromLine('  background: rgba(0, 0, 0, 0.35);').colors[0];
  assert.equal(formatReplacementColor(translucent, '#102030'), 'rgba(16, 32, 48, 0.35)');
});

test('parseHexColor and parseFunctionalColor reject invalid lengths and malformed tokens', () => {
  assert.equal(parseHexColor('#12'), null);
  assert.equal(parseHexColor('#12345'), null);
  assert.equal(parseHexColor('#1234567'), null);
  assert.equal(parseFunctionalColor('rgb', '10, 20'), null);
  assert.deepEqual(parseFunctionalColor('rgb', '255 0 128 / 50%'), { hex6: '#ff0080', alpha: 0.5 });
});

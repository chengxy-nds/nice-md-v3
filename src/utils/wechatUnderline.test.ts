import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUnderlineStyleForWeChat,
  parseInlineStyleDeclarations,
} from './wechatUnderline';

test('parseInlineStyleDeclarations splits semicolons cleanly outside quotes and parentheses', () => {
  const decls = parseInlineStyleDeclarations(
    "color: #334155; background-image: url(\"data:image/svg+xml,%3Csvg%3E;foo%3C/svg%3E\"); font-weight: 600;"
  );
  assert.equal(decls.length, 3);
  assert.deepEqual(decls[0], ['color', '#334155']);
  assert.equal(decls[1][0], 'background-image');
  assert.deepEqual(decls[2], ['font-weight', '600']);
});

test('normalizeUnderlineStyleForWeChat preserves terracotta dashed underline on span conversion', () => {
  const result = normalizeUnderlineStyleForWeChat(
    'text-decoration: none; border-bottom: 2px dashed #b45309; padding-bottom: 2px; font-weight: 600;'
  );
  assert.match(result, /display:\s*inline/);
  assert.match(result, /border-bottom:\s*2px dashed #b45309/);
  assert.match(result, /padding-bottom:\s*2px/);
  assert.match(result, /font-weight:\s*600/);
  assert.doesNotMatch(result, /text-decoration:\s*none/);
});

test('normalizeUnderlineStyleForWeChat converts legacy SVG data-uri wavy underline to pure-CSS dual-gradient wave with stroke color', () => {
  const svgWavy =
    "text-decoration: none; background: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='4'%3E%3Cpath stroke='%23e11d48'/%3E%3C/svg%3E\") bottom repeat-x; padding-bottom: 5px; color: #334155;";
  const result = normalizeUnderlineStyleForWeChat(svgWavy);
  assert.match(result, /background-image:\s*linear-gradient\(135deg,[^;]+#e11d48[^;]+\),\s*linear-gradient\(45deg,[^;]+#e11d48[^;]+\)/i);
  assert.match(result, /background-repeat:\s*repeat-x/i);
  assert.match(result, /background-position:\s*0 100%/i);
  assert.match(result, /background-size:\s*8px 4px/i);
  assert.match(result, /padding-bottom:\s*6px/i);
  assert.match(result, /color:\s*#334155/);
  assert.doesNotMatch(result, /data:image\/svg\+xml/i);
  assert.doesNotMatch(result, /border-bottom:\s*2px dotted/i);
  assert.doesNotMatch(result, /background-color:/i);
});

test('normalizeUnderlineStyleForWeChat preserves large wave dimensions for 12px SVG wavy underlines', () => {
  const svgLargeWavy =
    "background-image: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='5'%3E%3Cpath stroke='%2310b981'/%3E%3C/svg%3E\"); background-repeat: repeat-x; background-position: 0 100%; background-size: 12px 5px; padding-bottom: 5px;";
  const result = normalizeUnderlineStyleForWeChat(svgLargeWavy);
  assert.match(result, /background-size:\s*10px 5px/i);
  assert.match(result, /padding-bottom:\s*7px/i);
  assert.match(result, /#10b981/i);
  assert.doesNotMatch(result, /background-color:/i);
});

test('normalizeUnderlineStyleForWeChat converts CSS wavy underline into pure-CSS WeChat-safe wave', () => {
  const result = normalizeUnderlineStyleForWeChat(
    'text-decoration: underline wavy #0f766e; text-underline-offset: 4px;'
  );
  assert.match(result, /background-image:\s*linear-gradient\(135deg,[^;]+#0f766e/i);
  assert.match(result, /background-repeat:\s*repeat-x/i);
  assert.match(result, /background-position:\s*0 100%/i);
  assert.doesNotMatch(result, /text-decoration/i);
  assert.doesNotMatch(result, /border-bottom:\s*2px dotted/i);
  assert.doesNotMatch(result, /background-color:/i);
});

test('normalizeUnderlineStyleForWeChat keeps pure-CSS wavy underlines intact without adding solid background-color fill', () => {
  const pureCssWavy =
    'text-decoration: none; background-image: linear-gradient(135deg, transparent 21%, #f97316 26%, #f97316 40%, transparent 45%), linear-gradient(45deg, transparent 55%, #f97316 60%, #f97316 74%, transparent 79%); background-repeat: repeat-x; background-position: 0 100%; background-size: 8px 4px; padding-bottom: 6px; font-weight: 600;';
  const result = normalizeUnderlineStyleForWeChat(pureCssWavy);
  assert.match(result, /background-image:\s*linear-gradient\(135deg,[^;]+#f97316/i);
  assert.match(result, /background-size:\s*8px 4px/i);
  assert.doesNotMatch(result, /background-color:/i);
  assert.doesNotMatch(result, /text-decoration:/i);
});

test('normalizeUnderlineStyleForWeChat adds safe background-color fallback for linear-gradient markers', () => {
  const result = normalizeUnderlineStyleForWeChat(
    'text-decoration: none; background: linear-gradient(transparent 62%, #fde68a 62%); padding: 0 3px; border-radius: 3px;'
  );
  assert.match(result, /background-image:\s*linear-gradient/i);
  assert.match(result, /background-color:\s*rgba\(253,\s*230,\s*138,/i);
  assert.match(result, /display:\s*inline/);
});

test('normalizeUnderlineStyleForWeChat ensures fallback underline and defaultColor when empty', () => {
  const result = normalizeUnderlineStyleForWeChat('', {
    ensureUnderlineIfEmpty: true,
    defaultColor: '#1e293b',
  });
  assert.match(result, /text-decoration:\s*underline/);
  assert.match(result, /color:\s*#1e293b/);
  assert.match(result, /display:\s*inline/);
});

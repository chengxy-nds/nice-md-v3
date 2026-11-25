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

test('normalizeUnderlineStyleForWeChat converts SVG data-uri wavy underline to dotted fallback with stroke color', () => {
  const svgWavy =
    "text-decoration: none; background: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cpath stroke='%23e11d48'/%3E%3C/svg%3E\") bottom repeat-x; padding-bottom: 5px; color: #334155;";
  const result = normalizeUnderlineStyleForWeChat(svgWavy);
  assert.match(result, /border-bottom:\s*2px dotted #e11d48/);
  assert.match(result, /padding-bottom:\s*2px/);
  assert.match(result, /color:\s*#334155/);
  assert.doesNotMatch(result, /data:image\/svg\+xml/i);
});

test('normalizeUnderlineStyleForWeChat converts CSS wavy underline into WeChat-safe dotted border', () => {
  const result = normalizeUnderlineStyleForWeChat(
    'text-decoration: underline wavy #0f766e; text-underline-offset: 4px;'
  );
  assert.match(result, /border-bottom:\s*2px dotted #0f766e/);
  assert.doesNotMatch(result, /text-decoration/i);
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

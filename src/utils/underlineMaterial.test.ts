import test from 'node:test';
import assert from 'node:assert/strict';
import { underlineTemplates, underlineTemplatesMap } from './materialTemplates.js';
import { materials } from './materialCatalog.js';

test('u-green-wavy-regular underline template exists with green wavy style and non-bold weight', () => {
  const tpl = underlineTemplatesMap['u-green-wavy-regular'];
  assert.ok(tpl, 'u-green-wavy-regular should be registered in underlineTemplatesMap');
  assert.ok(
    underlineTemplates.some((item) => item.id === 'u-green-wavy-regular'),
    'u-green-wavy-regular should be in underlineTemplates array'
  );

  const rendered = tpl.render('测试文本');
  assert.match(rendered, /font-weight:\s*400/);
  assert.match(rendered, /#10b981/i);
  assert.match(rendered, /linear-gradient/i);
  assert.match(rendered, /测试文本/);
  assert.doesNotMatch(rendered, /font-weight:\s*(600|700|bold)/i);
});

test('u-green-wavy-regular is listed in Material Center catalog under underlines', () => {
  const entry = materials.find((m) => m.id === 'u-green-wavy-regular');
  assert.ok(entry, 'u-green-wavy-regular should exist in materialCatalog');
  assert.equal(entry.category, 'underlines');
  assert.match(entry.html, /font-weight:\s*400/);
  assert.match(entry.html, /#10b981/i);
});

test('existing u-green-wavy underline template remains intact', () => {
  const legacy = underlineTemplatesMap['u-green-wavy'];
  assert.ok(legacy, 'existing u-green-wavy should not be removed');
  assert.match(legacy.render('重点'), /font-weight:\s*600/);
});

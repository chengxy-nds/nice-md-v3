import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGroupExpansionState,
  applyGroupExpansionAction,
  resolveDocCopyTitle
} from './groupTreeOrder';

test('computeGroupExpansionState distinguishes all-expanded, all-collapsed, and partial states', () => {
  const ids = ['g1', 'g2', 'g3'];

  assert.deepEqual(computeGroupExpansionState([], new Set()), {
    allExpanded: false,
    allCollapsed: false
  });

  assert.deepEqual(computeGroupExpansionState(ids, new Set()), {
    allExpanded: false,
    allCollapsed: true
  });

  assert.deepEqual(computeGroupExpansionState(ids, new Set(['g1'])), {
    allExpanded: false,
    allCollapsed: false
  });

  assert.deepEqual(computeGroupExpansionState(ids, new Set(['g1', 'g2', 'g3'])), {
    allExpanded: true,
    allCollapsed: false
  });
});

test('applyGroupExpansionAction expands or collapses all target groups without mutating input', () => {
  const initial = new Set(['g1', 'extra']);
  const ids = ['g1', 'g2', 'g3'];

  const expanded = applyGroupExpansionAction(initial, ids, 'expandAll');
  assert.deepEqual([...expanded].sort(), ['extra', 'g1', 'g2', 'g3']);
  assert.deepEqual([...initial].sort(), ['extra', 'g1']);

  const collapsed = applyGroupExpansionAction(expanded, ids, 'collapseAll');
  assert.deepEqual([...collapsed], ['extra']);
});

test('resolveDocCopyTitle trims valid titles and falls back when empty', () => {
  assert.equal(resolveDocCopyTitle({ title: '  下午山顶柏树小径  ' }), '下午山顶柏树小径');
  assert.equal(resolveDocCopyTitle({ title: '   ' }), '未命名文档');
  assert.equal(resolveDocCopyTitle(null), '未命名文档');
});

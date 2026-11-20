import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGroupOrDescendant,
  resolveFolderDropPosition,
  applyFolderDrop,
} from './groupTreeOrder';

test('resolveFolderDropPosition partitions row height into before/inside/after zones', () => {
  assert.equal(resolveFolderDropPosition(4, 36), 'before');
  assert.equal(resolveFolderDropPosition(18, 36), 'inside');
  assert.equal(resolveFolderDropPosition(32, 36), 'after');
});

test('isGroupOrDescendant prevents dropping a parent folder into its own child', () => {
  const groups = [
    { id: 'root', name: '辛如因-未发布', parentId: null },
    { id: 'child', name: '已写好', parentId: 'root' },
    { id: 'grand', name: '批次1', parentId: 'child' },
    { id: 'other', name: '辛如因-已发布', parentId: null },
  ];

  assert.equal(isGroupOrDescendant(groups, 'root', 'root'), true);
  assert.equal(isGroupOrDescendant(groups, 'root', 'child'), true);
  assert.equal(isGroupOrDescendant(groups, 'root', 'grand'), true);
  assert.equal(isGroupOrDescendant(groups, 'root', 'other'), false);
  assert.equal(isGroupOrDescendant(groups, 'child', 'root'), false);
});

test('applyFolderDrop reorders siblings before and after cleanly', () => {
  const groups = [
    { id: 'p', name: '辛如因-未发布', parentId: null },
    { id: 'c1', name: '已写好', parentId: 'p' },
    { id: 'c2', name: '草稿', parentId: 'p' },
  ];

  const movedBefore = applyFolderDrop(groups, 'c2', 'c1', 'before', 999);
  assert.ok(movedBefore);
  assert.deepEqual(movedBefore.groups.map(g => g.id), ['p', 'c2', 'c1']);
  assert.equal(movedBefore.newParentId, 'p');

  const movedAfter = applyFolderDrop(movedBefore.groups, 'c2', 'c1', 'after', 1000);
  assert.ok(movedAfter);
  assert.deepEqual(movedAfter.groups.map(g => g.id), ['p', 'c1', 'c2']);
});

test('applyFolderDrop nests folder inside target and promotes subfolder back to root when dropped beside root', () => {
  const groups = [
    { id: 'r1', name: '辛如因-未发布', parentId: null },
    { id: 'r2', name: '辛如因-已发布', parentId: null },
    { id: 'c1', name: '草稿', parentId: 'r1' },
  ];

  // Nest r2 inside r1
  const nested = applyFolderDrop(groups, 'r2', 'r1', 'inside', 2000);
  assert.ok(nested);
  assert.equal(nested.newParentId, 'r1');
  assert.equal(nested.groups.find(g => g.id === 'r2')?.parentId, 'r1');

  // Promote c1 to root by dropping after r1
  const promoted = applyFolderDrop(groups, 'c1', 'r2', 'after', 3000);
  assert.ok(promoted);
  assert.equal(promoted.newParentId, null);
  assert.equal(promoted.groups.find(g => g.id === 'c1')?.parentId, null);

  // Reject dropping parent into its own child
  assert.equal(applyFolderDrop(groups, 'r1', 'c1', 'inside', 4000), null);
});

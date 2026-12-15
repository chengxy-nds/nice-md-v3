import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGroupOrDescendant,
  resolveFolderDropPosition,
  applyFolderDrop,
  collapseGroupWithDescendants,
  moveDocToGroup,
  reorderDocRelativeToTarget,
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

test('collapseGroupWithDescendants collapses target folder and all nested subfolders without affecting sibling trees', () => {
  const groups = [
    { id: 'p1', name: '父级A', parentId: null },
    { id: 'c1', name: '子级A1', parentId: 'p1' },
    { id: 'g1', name: '孙级A1-1', parentId: 'c1' },
    { id: 'c2', name: '子级A2', parentId: 'p1' },
    { id: 'p2', name: '父级B', parentId: null },
    { id: 'b1', name: '子级B1', parentId: 'p2' },
  ];
  const expanded = new Set(['p1', 'c1', 'g1', 'c2', 'p2', 'b1']);

  const { nextExpanded, collapsedIds } = collapseGroupWithDescendants(expanded, groups, 'p1');
  assert.deepEqual([...nextExpanded].sort(), ['b1', 'p2']);
  assert.deepEqual([...collapsedIds].sort(), ['c1', 'c2', 'g1', 'p1']);
  // Original set must not be mutated
  assert.equal(expanded.size, 6);

  // Collapsing an intermediate folder collapses itself and its children, leaving parent intact
  const mid = collapseGroupWithDescendants(expanded, groups, 'c1');
  assert.deepEqual([...mid.nextExpanded].sort(), ['b1', 'c2', 'p1', 'p2']);
  assert.deepEqual([...mid.collapsedIds].sort(), ['c1', 'g1']);
});

test('collapseGroupWithDescendants handles cyclic parent links safely', () => {
  const cyclic = [
    { id: 'a', name: 'A', parentId: 'b' },
    { id: 'b', name: 'B', parentId: 'a' },
  ];
  const expanded = new Set(['a', 'b']);
  const { nextExpanded } = collapseGroupWithDescendants(expanded, cyclic, 'a');
  assert.equal(nextExpanded.size, 0);
});

test('moveDocToGroup and reorderDocRelativeToTarget clear isPinned only when crossing folders', () => {
  const docs = [
    { id: 'd1', groupId: 'f1', isPinned: true, updatedAt: 10 },
    { id: 'd2', groupId: 'f1', isPinned: false, updatedAt: 10 },
    { id: 'd3', groupId: 'f2', isPinned: false, updatedAt: 10 },
  ];

  // Reordering within same folder f1 keeps isPinned = true
  const sameFolderReorder = reorderDocRelativeToTarget(docs, 'd1', 'd2', 'after', 100);
  assert.ok(sameFolderReorder);
  assert.equal(sameFolderReorder.groupChanged, false);
  assert.equal(sameFolderReorder.movedDoc.isPinned, true);
  assert.equal(sameFolderReorder.movedDoc.groupId, 'f1');

  // Reordering onto a document in folder f2 clears isPinned
  const crossFolderReorder = reorderDocRelativeToTarget(docs, 'd1', 'd3', 'before', 200);
  assert.ok(crossFolderReorder);
  assert.equal(crossFolderReorder.groupChanged, true);
  assert.equal(crossFolderReorder.movedDoc.groupId, 'f2');
  assert.equal(crossFolderReorder.movedDoc.isPinned, false);

  // Moving directly onto folder header f2 or root (null) clears isPinned
  const movedToF2 = moveDocToGroup(docs, 'd1', 'f2', 300);
  assert.ok(movedToF2);
  assert.equal(movedToF2.groupChanged, true);
  assert.equal(movedToF2.movedDoc.groupId, 'f2');
  assert.equal(movedToF2.movedDoc.isPinned, false);

  const movedToRoot = moveDocToGroup(docs, 'd1', null, 400);
  assert.ok(movedToRoot);
  assert.equal(movedToRoot.groupChanged, true);
  assert.equal(movedToRoot.movedDoc.groupId, null);
  assert.equal(movedToRoot.movedDoc.isPinned, false);
});

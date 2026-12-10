import test from 'node:test';
import assert from 'node:assert/strict';
import { collectDescendantGroupIds, applyGroupDeletion } from './folderDelete';

test('collectDescendantGroupIds collects root and nested descendant folders', () => {
  const groups = [
    { id: 'g1', name: 'Root', parentId: null },
    { id: 'g2', name: 'Child', parentId: 'g1' },
    { id: 'g3', name: 'Grandchild', parentId: 'g2' },
    { id: 'g4', name: 'Sibling', parentId: null }
  ];

  const ids = collectDescendantGroupIds(groups, 'g1');
  assert.deepEqual([...ids].sort(), ['g1', 'g2', 'g3']);
});

test('applyGroupDeletion with deleteDocs=false removes folders and moves docs to root', () => {
  const groups = [
    { id: 'g1', name: 'A', parentId: null },
    { id: 'g2', name: 'A-1', parentId: 'g1' },
    { id: 'g3', name: 'B', parentId: null }
  ];
  const documents = [
    { id: 'd1', title: 'In A', groupId: 'g1', isDeleted: false, updatedAt: 1 },
    { id: 'd2', title: 'In A-1', groupId: 'g2', isDeleted: false, updatedAt: 1 },
    { id: 'd3', title: 'In B', groupId: 'g3', isDeleted: false, updatedAt: 1 },
    { id: 'd4', title: 'Root Doc', groupId: null, isDeleted: false, updatedAt: 1 }
  ];

  const res = applyGroupDeletion({
    groups,
    documents,
    groupId: 'g1',
    deleteDocs: false,
    now: 100
  });

  assert.deepEqual(res.nextGroups.map(g => g.id), ['g3']);
  assert.deepEqual(res.removedGroupIds.sort(), ['g1', 'g2']);
  assert.deepEqual(res.movedDocs.map(d => d.id), ['d1', 'd2']);
  assert.deepEqual(res.deletedDocs, []);
  assert.equal(res.nextDocuments.find(d => d.id === 'd1')?.groupId, null);
  assert.equal(res.nextDocuments.find(d => d.id === 'd1')?.isDeleted, false);
  assert.equal(res.nextDocuments.find(d => d.id === 'd2')?.groupId, null);
  assert.equal(res.nextDocuments.find(d => d.id === 'd3')?.groupId, 'g3');
});

test('applyGroupDeletion with deleteDocs=true soft-deletes active docs in folder tree and leaves others intact', () => {
  const groups = [
    { id: 'g1', name: 'A', parentId: null },
    { id: 'g2', name: 'A-1', parentId: 'g1' },
    { id: 'g3', name: 'B', parentId: null }
  ];
  const documents = [
    { id: 'd1', title: 'In A', groupId: 'g1', isDeleted: false, updatedAt: 1 },
    { id: 'd2', title: 'In A-1', groupId: 'g2', isDeleted: false, updatedAt: 1 },
    { id: 'd3', title: 'Already trashed in A', groupId: 'g1', isDeleted: true, updatedAt: 5 },
    { id: 'd4', title: 'In B', groupId: 'g3', isDeleted: false, updatedAt: 1 }
  ];

  const res = applyGroupDeletion({
    groups,
    documents,
    groupId: 'g1',
    deleteDocs: true,
    now: 200
  });

  assert.deepEqual(res.nextGroups.map(g => g.id), ['g3']);
  assert.deepEqual(res.deletedDocIds, ['d1', 'd2']);
  assert.deepEqual(res.movedDocs, []);

  const d1 = res.nextDocuments.find(d => d.id === 'd1');
  const d2 = res.nextDocuments.find(d => d.id === 'd2');
  const d3 = res.nextDocuments.find(d => d.id === 'd3');
  const d4 = res.nextDocuments.find(d => d.id === 'd4');

  assert.equal(d1?.isDeleted, true);
  assert.equal(d1?.groupId, null);
  assert.equal(d1?.updatedAt, 200);
  assert.equal(d2?.isDeleted, true);
  assert.equal(d2?.groupId, null);
  assert.equal(d3?.isDeleted, true);
  assert.equal(d3?.groupId, null);
  assert.equal(d3?.updatedAt, 5);
  assert.equal(d4?.isDeleted, false);
  assert.equal(d4?.groupId, 'g3');
});

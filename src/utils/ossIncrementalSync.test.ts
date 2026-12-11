import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRelativeShardKey,
  canonicalJsonStringify,
  computeEntityHash,
  computeHistoryBucketMeta,
  hasManifestChanged,
  planIncrementalDocSync,
  planIncrementalHistorySync,
  runWithConcurrency,
  type OssManifestV2,
} from './ossIncrementalSync';

test('computeEntityHash is deterministic regardless of object key order and sensitive to edits', () => {
  const a = { id: 'doc-1', title: 'Hello', content: 'World', updatedAt: 100 };
  const b = { updatedAt: 100, content: 'World', title: 'Hello', id: 'doc-1' };
  const c = { ...a, content: 'World!' };

  assert.equal(canonicalJsonStringify(a), canonicalJsonStringify(b));
  assert.equal(computeEntityHash(a), computeEntityHash(b));
  assert.notEqual(computeEntityHash(a), computeEntityHash(c));
});

test('buildRelativeShardKey sanitizes unsafe characters and prevents collisions', () => {
  const k1 = buildRelativeShardKey('docs', '../secret/文章 1');
  const k2 = buildRelativeShardKey('docs', '../secret/文章 2');
  assert.ok(k1.startsWith('docs/'));
  assert.ok(!k1.includes('..'));
  assert.notEqual(k1, k2);
});

test('planIncrementalDocSync skips unchanged docs, uploads only modified local docs, and downloads only newer cloud docs', () => {
  const unchangedDoc = { id: 'doc-1', title: 'Same', content: 'unchanged', updatedAt: 1000 };
  const localNewerDoc = { id: 'doc-2', title: 'Edited locally', content: 'new body', updatedAt: 2000 };
  const cloudNewerLocalCopy = { id: 'doc-3', title: 'Old local', content: 'old body', updatedAt: 1000 };
  const localOnlyDoc = { id: 'doc-4', title: 'Brand new', content: 'fresh', updatedAt: 3000 };
  const remotelyDeletedLocalDoc = { id: 'doc-5', title: 'Killed on cloud', content: 'bye', updatedAt: 1000 };

  const remoteManifestDocs = {
    'doc-1': {
      key: 'docs/doc-1_aaa.bin',
      updatedAt: 1000,
      hash: computeEntityHash(unchangedDoc),
      isDeleted: false,
    },
    'doc-2': {
      key: 'docs/doc-2_bbb.bin',
      updatedAt: 1500,
      hash: computeEntityHash({ ...localNewerDoc, content: 'older cloud body', updatedAt: 1500 }),
      isDeleted: false,
    },
    'doc-3': {
      key: 'docs/doc-3_ccc.bin',
      updatedAt: 2500,
      hash: computeEntityHash({ ...cloudNewerLocalCopy, content: 'newer cloud body', updatedAt: 2500 }),
      isDeleted: false,
    },
    'doc-6': {
      key: 'docs/doc-6_ddd.bin',
      updatedAt: 1800,
      hash: 'cloudonlyhash0000',
      isDeleted: false,
    },
    'doc-7': {
      key: 'docs/doc-7_eee.bin',
      updatedAt: 1200,
      hash: 'tombstonedlocal0',
      isDeleted: false,
    },
  };

  const plan = planIncrementalDocSync({
    localDocs: [unchangedDoc, localNewerDoc, cloudNewerLocalCopy, localOnlyDoc, remotelyDeletedLocalDoc],
    remoteManifestDocs,
    localTombstones: { 'doc-7': 1500 },
    remoteTombstones: { 'doc-5': 1500 },
    basePath: 'easymd-sync',
  });

  // Unchanged doc -> skipped completely
  assert.deepEqual(
    plan.keptLocalDocs.map((x) => x.doc.id),
    ['doc-1']
  );

  // Local newer & local-only -> uploaded
  assert.deepEqual(
    plan.docsToUpload.map((x) => x.id).sort(),
    ['doc-2', 'doc-4']
  );

  // Cloud newer & cloud-only -> downloaded
  assert.deepEqual(
    plan.docsToDownload.map((x) => x.id).sort(),
    ['doc-3', 'doc-6']
  );

  // Locally permanently deleted cloud doc -> scheduled for remote shard cleanup
  assert.deepEqual(plan.staleRemoteKeysToDelete, ['easymd-sync/docs/doc-7_eee.bin']);
  assert.equal(plan.hasManifestMutation, true);
});

test('planIncrementalHistorySync skips matching per-doc history shards and handles clearedHistoryDocs', () => {
  const h1 = [{ id: 'h-1', docId: 'doc-1', content: 'snap 1', updatedAt: 1000 }];
  const h1Meta = computeHistoryBucketMeta(h1);
  const h2Local = [{ id: 'h-2', docId: 'doc-2', content: 'snap 2', updatedAt: 2000 }];

  const plan = planIncrementalHistorySync({
    localHistories: [...h1, ...h2Local],
    remoteManifestHistories: {
      'doc-1': { key: 'histories/doc-1_aaa.bin', ...h1Meta },
      'doc-3': { key: 'histories/doc-3_ccc.bin', hash: 'remoteonlyhash11', updatedAt: 1200, count: 2 },
      'doc-4': { key: 'histories/doc-4_ddd.bin', hash: 'clearedlocally22', updatedAt: 1200, count: 1 },
    },
    localHistoryTombstones: {},
    remoteHistoryTombstones: {},
    localClearedHistoryDocs: { 'doc-4': 1500 },
    remoteClearedHistoryDocs: {},
    basePath: 'easymd-sync',
  });

  assert.deepEqual(
    plan.keptLocalBuckets.map((b) => b.docId),
    ['doc-1']
  );
  assert.deepEqual(
    plan.bucketsToUpload.map((b) => b.docId),
    ['doc-2']
  );
  assert.deepEqual(
    plan.bucketsToDownload.map((b) => b.docId),
    ['doc-3']
  );
  assert.deepEqual(plan.staleRemoteKeysToDelete, ['easymd-sync/histories/doc-4_ddd.bin']);
});

test('hasManifestChanged ignores updatedAt timestamp differences when content is identical', () => {
  const base: OssManifestV2 = {
    version: 2,
    updatedAt: 1000,
    docs: { 'doc-1': { key: 'docs/a.bin', updatedAt: 100, hash: 'abc', isDeleted: false } },
    histories: {},
    groups: [{ id: 'g-1', name: 'A', updatedAt: 100 }],
    customThemes: [],
    customPlatforms: [],
    tombstones: { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
  };
  assert.equal(hasManifestChanged(base, { ...base, updatedAt: 9999 }), false);
  assert.equal(
    hasManifestChanged(base, { ...base, groups: [{ id: 'g-1', name: 'B', updatedAt: 200 }] }),
    true
  );
});

test('runWithConcurrency preserves ordering and respects concurrency limit', async () => {
  let active = 0;
  let maxActive = 0;
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const output = await runWithConcurrency(input, 3, async (n) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 5));
    active -= 1;
    return n * 10;
  });
  assert.deepEqual(output, [10, 20, 30, 40, 50, 60, 70, 80]);
  assert.ok(maxActive <= 3);
});

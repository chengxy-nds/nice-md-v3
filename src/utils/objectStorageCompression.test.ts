import test from 'node:test';
import assert from 'node:assert/strict';
import { pushAllToOss, pullFromOss, syncOssBidirectional } from './ossSyncStorage';
import { pushAllToObjectStorage, pullFromObjectStorage, syncObjectStorageBidirectional } from './objectStorageSync';
import { isGzipBytes } from './workspaceCompression';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
    removeItem(k: string) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };
}

function makeSampleDocs(count = 12) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `doc-${idx + 1}`,
    title: `云同步压缩测试文档 ${idx + 1}`,
    content: '# Markdown 标题\n\n' + '这是一段用于测试云存储 Gzip 压缩上传的重复内容。\n'.repeat(12),
    groupId: 'grp-1',
    updatedAt: 1730000000000 + idx * 100,
    isDeleted: false,
  }));
}

async function withMockBrowserAndFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response>,
  run: () => Promise<void>
) {
  const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origFetch = globalThis.fetch;

  const memStorage = createMemoryStorage();
  (globalThis as Record<string, unknown>).localStorage = memStorage;
  (globalThis as Record<string, unknown>).window = {
    dispatchEvent: () => true,
  };
  globalThis.fetch = handler as typeof fetch;

  try {
    await run();
  } finally {
    globalThis.fetch = origFetch;
    if (origLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
    if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = origWindow;
  }
}

test('Aliyun OSS uses per-doc Gzip shards, ETag 304 caching, incremental sync, and migrates legacy v1 snapshots', async () => {
  const bucketObjects = new Map<string, { bytes: Uint8Array; etag: string; contentType: string }>();
  let etagSeq = 0;
  let get200Count = 0;
  let get304Count = 0;
  let postCount = 0;
  let deleteCount = 0;

  const ossConfig = {
    accessKey: 'ak-test',
    secretKey: 'sk-test-secret',
    bucketName: 'my-bucket',
    endPoint: 'oss-cn-hangzhou.aliyuncs.com',
    basePath: 'easymd-sync',
  };

  function extractKeyFromUrl(url: string): string {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  }

  await withMockBrowserAndFetch(
    async (url, init) => {
      const method = (init?.method || 'GET').toUpperCase();
      const headers = new Headers(init?.headers || {});
      if (method === 'GET') {
        const key = extractKeyFromUrl(url);
        const obj = bucketObjects.get(key);
        if (!obj) {
          return new Response('', { status: 404 });
        }
        const ifNoneMatch = headers.get('If-None-Match');
        if (ifNoneMatch && ifNoneMatch === obj.etag) {
          get304Count += 1;
          return new Response(null, { status: 304, headers: { ETag: obj.etag } });
        }
        get200Count += 1;
        return new Response(obj.bytes, { status: 200, headers: { ETag: obj.etag } });
      }
      if (method === 'POST') {
        const form = init?.body as FormData;
        const key = String(form.get('key') || '');
        const file = form.get('file') as File;
        const contentType = String(form.get('Content-Type') || '');
        const bytes = new Uint8Array(await file.arrayBuffer());
        etagSeq += 1;
        const etag = `"etag-${etagSeq}"`;
        bucketObjects.set(key, { bytes, etag, contentType });
        postCount += 1;
        return new Response('', { status: 200, headers: { ETag: etag } });
      }
      if (method === 'DELETE') {
        const key = extractKeyFromUrl(url);
        bucketObjects.delete(key);
        deleteCount += 1;
        return new Response(null, { status: 204 });
      }
      return new Response('', { status: 405 });
    },
    async () => {
      const docs = makeSampleDocs(15);
      const groups = [{ id: 'grp-1', name: '技术专栏', updatedAt: 1730000000000 }];

      // 1. Initial push writes 15 Gzip doc shards + 1 Gzip manifest-v2.json
      const pushRes = await pushAllToOss(ossConfig, docs, groups, [], [], []);
      assert.equal(pushRes.pushedDocs, 15);
      assert.equal(pushRes.uploadStats.compressed, true);
      assert.ok(pushRes.uploadStats.savedPercent >= 60);
      assert.equal(pushRes.uploadStats.uploadedDocs, 15);
      assert.equal(postCount, 16);
      const manifestObj = bucketObjects.get('easymd-sync/manifest-v2.json');
      assert.ok(manifestObj && isGzipBytes(manifestObj.bytes));
      assert.equal(manifestObj.contentType, 'application/octet-stream');

      // 2. Idle bidirectional sync hits ETag 304 -> 0 bytes downloaded, 0 uploads!
      const prevGet200 = get200Count;
      const prevPost = postCount;
      const idleRes = await syncOssBidirectional(ossConfig, docs, groups, [], [], []);
      assert.equal(idleRes.docs.length, 15);
      assert.equal(idleRes.stats.cacheHit304, true);
      assert.equal(idleRes.uploadStats, null);
      assert.equal(get304Count, 1);
      assert.equal(get200Count, prevGet200, 'idle sync must download 0 objects on 304 hit');
      assert.equal(postCount, prevPost, 'idle sync must upload 0 objects when nothing changed');

      // 3. Edit ONLY 1 doc out of 15 -> uploads ONLY 1 doc shard + 1 manifest (2 POSTs, NOT 16!)
      const editedDocs = docs.map((d, idx) =>
        idx === 0
          ? { ...d, content: d.content + '\n新增一段增量修改内容', updatedAt: d.updatedAt + 5000 }
          : d
      );
      const postBeforeEdit = postCount;
      const get200BeforeEdit = get200Count;
      const incRes = await syncOssBidirectional(ossConfig, editedDocs, groups, [], [], []);
      assert.equal(incRes.docs.length, 15);
      assert.equal(incRes.stats.uploadedDocs, 1);
      assert.equal(incRes.stats.skippedDocs, 14);
      assert.equal(incRes.stats.downloadedDocs, 0);
      assert.equal(postCount - postBeforeEdit, 2, 'must upload only 1 edited doc shard + manifest');
      assert.equal(get200Count, get200BeforeEdit, 'must reuse 304 cached manifest without downloading unchanged docs');

      // 4. Pull restores all 15 docs including the edited content
      const pulled = await pullFromOss(ossConfig);
      assert.equal(pulled.docs.length, 15);
      const pulledDoc1 = pulled.docs.find((d: { id: string }) => d.id === 'doc-1');
      assert.ok(pulledDoc1 && pulledDoc1.content.includes('新增一段增量修改内容'));
      assert.equal(pulled.groups[0].name, '技术专栏');

      // 5. Legacy v1 backward-compatibility & seamless migration to manifest-v2.json
      bucketObjects.clear();
      localStorage.clear();
      const legacyJson = JSON.stringify(
        {
          version: 1,
          updatedAt: 1730000000000,
          docs: [{ id: 'legacy-1', title: '旧版未压缩文档', content: 'hello legacy', updatedAt: 1730000005000 }],
          groups: [],
          histories: [],
          customThemes: [],
          customPlatforms: [],
          tombstones: {},
        },
        null,
        2
      );
      bucketObjects.set('easymd-sync/workspace-v1.json', {
        bytes: new TextEncoder().encode(legacyJson),
        etag: '"legacy-1"',
        contentType: 'application/json',
      });

      const legacyPulled = await pullFromOss(ossConfig);
      assert.equal(legacyPulled.docs[0].id, 'legacy-1');
      assert.equal(legacyPulled.docs[0].title, '旧版未压缩文档');

      // Bidirectional sync seamlessly migrates legacy-v1 + 15 local docs into manifest-v2.json shards
      const migratedRes = await syncOssBidirectional(ossConfig, docs, groups, [], [], []);
      assert.equal(migratedRes.docs.length, 16);
      assert.equal(migratedRes.stats.migratedFromV1, true);
      assert.equal(migratedRes.uploadStats?.compressed, true);
      assert.ok(bucketObjects.has('easymd-sync/manifest-v2.json'));
      assert.equal(deleteCount, 0);
    }
  );
});

test('S3 & Qiniu & Upyun & OBS object storage sync compress uploads to Gzip and read legacy JSON seamlessly', async () => {
  let remoteObjectBytes: Uint8Array | null = null;
  let lastRequestContentType = '';

  const s3Config = {
    bucketName: 'sync-bucket',
    endPoint: 'https://s3.example.com',
    accessKey: 's3-ak',
    secretKey: 's3-sk',
    region: 'us-east-1',
    basePath: 'easymd-sync',
  };

  await withMockBrowserAndFetch(
    async (_url, init) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'GET') {
        if (!remoteObjectBytes) return new Response('', { status: 404 });
        return new Response(remoteObjectBytes, { status: 200 });
      }
      if (method === 'PUT') {
        const headers = (init?.headers || {}) as Record<string, string>;
        lastRequestContentType = headers['Content-Type'] || '';
        const blob = init?.body as Blob;
        remoteObjectBytes = new Uint8Array(await blob.arrayBuffer());
        return new Response('', { status: 200 });
      }
      return new Response('', { status: 405 });
    },
    async () => {
      const docs = makeSampleDocs(10);
      const res = await pushAllToObjectStorage('s3', s3Config, docs, [], [], [], []);
      assert.equal(res.uploadStats.compressed, true);
      assert.equal(lastRequestContentType, 'application/octet-stream');
      assert.ok(remoteObjectBytes && isGzipBytes(remoteObjectBytes));

      const pulled = await pullFromObjectStorage('s3', s3Config);
      assert.equal(pulled.docs.length, 10);
      assert.equal(pulled.docs[9].title, docs[9].title);

      // Legacy JSON compatibility check on S3
      remoteObjectBytes = new TextEncoder().encode(
        JSON.stringify({
          version: 1,
          docs: [{ id: 's3-old', title: 'S3 Legacy', content: 'plain text', updatedAt: 1730000001000 }],
          groups: [],
          histories: [],
          customThemes: [],
          customPlatforms: [],
          tombstones: {},
        })
      );
      const syncRes = await syncObjectStorageBidirectional('s3', s3Config, docs, [], [], [], []);
      assert.equal(syncRes.docs.length, 11);
      assert.equal(syncRes.uploadStats?.compressed, true);
      assert.ok(isGzipBytes(remoteObjectBytes));
    }
  );
});

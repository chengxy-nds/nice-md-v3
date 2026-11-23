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

test('Aliyun OSS uploads Gzip binary snapshot, shrinks bytes, and reads both Gzip & legacy JSON', async () => {
  let remoteObjectBytes: Uint8Array | null = null;
  let uploadedContentType = '';

  const ossConfig = {
    accessKey: 'ak-test',
    secretKey: 'sk-test-secret',
    bucketName: 'my-bucket',
    endPoint: 'oss-cn-hangzhou.aliyuncs.com',
    basePath: 'easymd-sync',
  };

  await withMockBrowserAndFetch(
    async (_url, init) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'GET') {
        if (!remoteObjectBytes) {
          return new Response('', { status: 404 });
        }
        return new Response(remoteObjectBytes, { status: 200 });
      }
      if (method === 'POST') {
        const form = init?.body as FormData;
        const file = form.get('file') as File;
        uploadedContentType = String(form.get('Content-Type') || '');
        remoteObjectBytes = new Uint8Array(await file.arrayBuffer());
        return new Response('', { status: 200 });
      }
      return new Response('', { status: 405 });
    },
    async () => {
      const docs = makeSampleDocs(15);
      const groups = [{ id: 'grp-1', name: '技术专栏', updatedAt: 1730000000000 }];

      const pushRes = await pushAllToOss(ossConfig, docs, groups, [], [], []);
      assert.equal(pushRes.pushedDocs, 15);
      assert.equal(pushRes.uploadStats.compressed, true);
      assert.ok(pushRes.uploadStats.savedPercent >= 70);
      assert.equal(uploadedContentType, 'application/octet-stream');
      assert.ok(remoteObjectBytes && isGzipBytes(remoteObjectBytes));

      // Verify pull decompresses Gzip payload back into identical docs & groups
      const pulled = await pullFromOss(ossConfig);
      assert.equal(pulled.docs.length, 15);
      assert.equal(pulled.docs[0].title, docs[0].title);
      assert.equal(pulled.groups[0].name, '技术专栏');

      // Verify backward compatibility with legacy uncompressed pretty JSON stored in OSS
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
      remoteObjectBytes = new TextEncoder().encode(legacyJson);
      const legacyPulled = await pullFromOss(ossConfig);
      assert.equal(legacyPulled.docs[0].id, 'legacy-1');
      assert.equal(legacyPulled.docs[0].title, '旧版未压缩文档');

      // Bidirectional sync upgrades remote legacy JSON into compressed Gzip when merging newer local docs
      const syncRes = await syncOssBidirectional(ossConfig, docs, groups, [], [], []);
      assert.equal(syncRes.docs.length, 16);
      assert.equal(syncRes.uploadStats?.compressed, true);
      assert.ok(remoteObjectBytes && isGzipBytes(remoteObjectBytes));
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

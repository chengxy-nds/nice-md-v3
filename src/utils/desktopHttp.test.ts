import test from 'node:test';
import assert from 'node:assert/strict';
import { desktopResilientFetch } from './desktopHttp.js';

test('desktopResilientFetch falls back to Electron nativeFetch when browser fetch fails CORS and serializes FormData cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as any).window;
  let capturedPayload: any = null;

  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };

  (globalThis as any).window = {
    electronAPI: {
      nativeFetch: async (payload: any) => {
        capturedPayload = payload;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: { etag: '"test-etag"' },
          bodyBase64: btoa('{"ok":true}'),
        };
      },
    },
  };

  try {
    const fd = new FormData();
    fd.append('key', 'test/sample.txt');
    fd.append('file', new Blob(['hello-oss'], { type: 'text/plain' }), 'sample.txt');

    const res = await desktopResilientFetch('https://my-bucket.oss-cn-hangzhou.aliyuncs.com/', {
      method: 'POST',
      body: fd,
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('etag'), '"test-etag"');
    assert.deepEqual(await res.json(), { ok: true });

    assert.equal(capturedPayload.url, 'https://my-bucket.oss-cn-hangzhou.aliyuncs.com/');
    assert.equal(capturedPayload.method, 'POST');
    assert.match(capturedPayload.headers['Content-Type'], /^multipart\/form-data;\s*boundary=/);

    const decodedBody = Buffer.from(capturedPayload.bodyBase64, 'base64').toString('utf8');
    assert.match(decodedBody, /name="key"/);
    assert.match(decodedBody, /test\/sample\.txt/);
    assert.match(decodedBody, /hello-oss/);
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as any).window = originalWindow;
  }
});

test('desktopResilientFetch handles 204 No Content response cleanly without throwing Response body TypeError', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as any).window;

  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };

  (globalThis as any).window = {
    electronAPI: {
      nativeFetch: async () => ({
        ok: true,
        status: 204,
        statusText: 'No Content',
        headers: {},
        bodyBase64: '',
      }),
    },
  };

  try {
    const res = await desktopResilientFetch('https://bucket.oss-cn-hangzhou.aliyuncs.com/', {
      method: 'POST',
    });
    assert.equal(res.status, 204);
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as any).window = originalWindow;
  }
});

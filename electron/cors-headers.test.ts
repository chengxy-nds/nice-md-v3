import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  shouldSkipWebRequestRewrite,
  isCloudStorageOrDbHost,
  normalizeCorsResponseHeaders,
  rewriteSetCookieForCrossSite,
} = require('./cors-headers.cjs');

test('shouldSkipWebRequestRewrite preserves loopback /api/* responses and rewrites external URLs', () => {
  assert.equal(shouldSkipWebRequestRewrite('http://127.0.0.1:54321/api/oss-proxy'), true);
  assert.equal(shouldSkipWebRequestRewrite('http://localhost:3000/api/tidb-proxy'), true);
  assert.equal(shouldSkipWebRequestRewrite('https://bucket.oss-cn-hangzhou.aliyuncs.com/'), false);
});

test('isCloudStorageOrDbHost recognizes cloud object-storage & DB hosts to skip third-party cookie injection', () => {
  assert.equal(isCloudStorageOrDbHost('my-bucket.oss-cn-hangzhou.aliyuncs.com'), true);
  assert.equal(isCloudStorageOrDbHost('my-bucket.cos.ap-guangzhou.myqcloud.com'), true);
  assert.equal(isCloudStorageOrDbHost('upload.qiniup.com'), true);
  assert.equal(isCloudStorageOrDbHost('api.github.com'), true);
  assert.equal(isCloudStorageOrDbHost('mp.weixin.qq.com'), false);
});

test('normalizeCorsResponseHeaders deduplicates PascalCase Access-Control-Allow-Origin returned by Aliyun OSS', () => {
  const aliyunHeaders = {
    'Access-Control-Allow-Origin': ['*'],
    'Access-Control-Allow-Methods': ['GET, POST, PUT'],
    'Access-Control-Allow-Credentials': ['false'],
    'Access-Control-Expose-Headers': ['ETag, x-oss-hash-crc64ecma'],
    ETag: ['"ABC123"'],
  };

  const normalized = normalizeCorsResponseHeaders(aliyunHeaders, 'http://127.0.0.1:51234');
  const originKeys = Object.keys(normalized).filter((k) => k.toLowerCase() === 'access-control-allow-origin');
  assert.equal(originKeys.length, 1, 'must never emit duplicate case-variant Access-Control-Allow-Origin headers');
  assert.deepEqual(normalized['access-control-allow-origin'], ['http://127.0.0.1:51234']);
  assert.deepEqual(normalized['access-control-allow-credentials'], ['true']);
  assert.match(normalized['access-control-expose-headers'][0], /x-oss-hash-crc64ecma/);
  assert.match(normalized['access-control-expose-headers'][0], /ETag/);
});

test('normalizeCorsResponseHeaders never pairs wildcard * origin with Access-Control-Allow-Credentials: true', () => {
  const res = normalizeCorsResponseHeaders({
    'Access-Control-Allow-Origin': ['*'],
    'Access-Control-Allow-Credentials': ['true'],
  });
  assert.deepEqual(res['access-control-allow-origin'], ['*']);
  assert.equal(res['access-control-allow-credentials'], undefined);
});

test('normalizeCorsResponseHeaders echoes requested preflight headers and exposes x-ware-csrf-token when credentials are enabled', () => {
  const res = normalizeCorsResponseHeaders(
    {
      'Access-Control-Allow-Origin': ['https://juejin.cn'],
      'Access-Control-Allow-Credentials': ['true'],
      'x-ware-csrf-token': ['0,abc123'],
    },
    'http://127.0.0.1:51234',
    'x-secsdk-csrf-request, x-secsdk-csrf-version, content-type'
  );
  assert.deepEqual(res['access-control-allow-origin'], ['http://127.0.0.1:51234']);
  assert.deepEqual(res['access-control-allow-credentials'], ['true']);
  assert.doesNotMatch(res['access-control-allow-headers'][0], /(^|,)\s*\*\s*(,|$)/);
  assert.match(res['access-control-allow-headers'][0], /x-secsdk-csrf-request/i);
  assert.match(res['access-control-allow-headers'][0], /x-secsdk-csrf-version/i);
  assert.match(res['access-control-expose-headers'][0], /x-ware-csrf-token/i);
});

test('rewriteSetCookieForCrossSite leaves first-party mp.weixin.qq.com login cookies untouched and rewrites only cross-site HTTPS renderer cookies', () => {
  const mpCookies = [
    'slave_sid=abc1234567890; Path=/; Expires=Tue, 19-Jan-2038 03:14:07 GMT; Secure; HttpOnly',
    'ticket_uin=EXPIRED; Path=/; Expires=Sun, 13-Dec-2026 08:15:20 GMT; Secure; HttpOnly',
  ];

  // First-party navigation inside loginWin (empty origin or same-site origin) stays verbatim
  assert.equal(
    rewriteSetCookieForCrossSite(mpCookies, 'https://mp.weixin.qq.com/cgi-bin/bizlogin?action=login', ''),
    mpCookies
  );
  assert.equal(
    rewriteSetCookieForCrossSite(mpCookies, 'https://mp.weixin.qq.com/cgi-bin/bizlogin?action=login', 'https://mp.weixin.qq.com'),
    mpCookies
  );

  // HTTP targets must not receive Secure / SameSite=None
  assert.equal(
    rewriteSetCookieForCrossSite(['sid=123; Path=/; SameSite=Lax'], 'http://example.com/api', 'http://localhost:3000')[0],
    'sid=123; Path=/; SameSite=Lax'
  );

  // Cross-site HTTPS renderer API call relaxes SameSite without duplicating Secure
  const rewritten = rewriteSetCookieForCrossSite(
    ['sid=123; Path=/; Secure; HttpOnly; SameSite=Lax'],
    'https://api.example.com/login',
    'http://localhost:3000'
  );
  assert.equal(rewritten[0], 'sid=123; Path=/; Secure; HttpOnly; SameSite=None');
});



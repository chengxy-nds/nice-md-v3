import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { startLocalServer, resolveConfinedPath } = require('./local-server.cjs');

function rawHttpGetStatus(port: number, rawPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
      res.resume();
      resolve(res.statusCode || 0);
    });
    req.on('error', reject);
    req.end();
  });
}

test('resolveConfinedPath confines static paths inside distDir and blocks traversal', () => {
  const root = path.resolve('/tmp/easymd-dist-mock');
  assert.equal(resolveConfinedPath(root, '/'), path.join(root, 'index.html'));
  assert.equal(resolveConfinedPath(root, '/svg/wechat.svg'), path.join(root, 'svg', 'wechat.svg'));
  assert.equal(resolveConfinedPath(root, '/../../etc/passwd'), null);
  assert.equal(resolveConfinedPath(root, '/%2e%2e/package.json'), null);
  assert.equal(resolveConfinedPath(root, '/foo%00bar.js'), null);
  assert.equal(resolveConfinedPath(root, '/..\\package.json'), null);
});

test('embedded local server serves static assets and enforces security on /api/* proxies', async () => {
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-desktop-srv-'));
  fs.mkdirSync(path.join(tmpDist, 'svg'), { recursive: true });
  fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><title>EasyMD Desktop</title>');
  fs.writeFileSync(path.join(tmpDist, 'svg', 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

  const instance = await startLocalServer({ distDir: tmpDist, port: 0 });
  try {
    assert.ok(instance.origin.startsWith('http://127.0.0.1:'));
    assert.ok(instance.port > 0);

    // 1. Serves index.html & SVG with exact Content-Type
    const htmlRes = await fetch(`${instance.origin}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);
    assert.match(await htmlRes.text(), /EasyMD Desktop/);

    const svgRes = await fetch(`${instance.origin}/svg/icon.svg`);
    assert.equal(svgRes.status, 200);
    assert.equal(svgRes.headers.get('content-type'), 'image/svg+xml');

    // 2. Blocks raw encoded path traversal
    const travStatus = await rawHttpGetStatus(instance.port, '/%2e%2e/package.json');
    assert.equal(travStatus, 403);

    // 3. /api/article-proxy health + SSRF blocking
    const healthRes = await fetch(`${instance.origin}/api/article-proxy`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.supportsArticleProxy, true);
    assert.equal(healthJson.runtime, 'electron-local');

    const ssrfRes = await fetch(`${instance.origin}/api/article-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fetch-html', url: 'http://169.254.169.254/latest/meta-data/' }),
    });
    assert.equal(ssrfRes.status, 400);

    const fileProtoRes = await fetch(`${instance.origin}/api/article-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fetch-html', url: 'file:///etc/passwd' }),
    });
    assert.equal(fileProtoRes.status, 400);

    // 4. Rejects cross-origin requests from untrusted web origins
    const crossOriginRes = await fetch(`${instance.origin}/api/oss-proxy`, {
      method: 'GET',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(crossOriginRes.status, 403);

    // 5. /api/tidb-proxy enforces *.tidbcloud.com allowlist
    const badTidbRes = await fetch(`${instance.origin}/api/tidb-proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-TiDB-Target-URL': 'https://evil.example.com/v1beta/sql',
      },
      body: JSON.stringify({ query: 'SELECT 1' }),
    });
    assert.equal(badTidbRes.status, 403);
  } finally {
    await instance.close();
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});

test('startLocalServer binds preferredPort deterministically and falls back on EADDRINUSE', async () => {
  const { DEFAULT_DESKTOP_PORT } = require('./local-server.cjs');
  assert.equal(typeof DEFAULT_DESKTOP_PORT, 'number');
  assert.ok(DEFAULT_DESKTOP_PORT >= 1024 && DEFAULT_DESKTOP_PORT <= 65535);

  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-desktop-port-'));
  fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><title>Port Test</title>');

  const basePort = 43821;
  const first = await startLocalServer({ distDir: tmpDist, preferredPort: basePort });
  let second: any = null;
  try {
    assert.equal(first.port, basePort);
    assert.equal(first.origin, `http://127.0.0.1:${basePort}`);

    second = await startLocalServer({ distDir: tmpDist, preferredPort: basePort });
    assert.equal(second.port, basePort + 1);
    assert.equal(second.origin, `http://127.0.0.1:${basePort + 1}`);
  } finally {
    if (second) await second.close();
    await first.close();
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});

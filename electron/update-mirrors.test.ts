import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  buildUpdateDownloadCandidates,
  isValidInstallerResponse,
  openFastestDownloadResponse,
  verifyFileSha256,
} = require('./update-mirrors.cjs');

test('buildUpdateDownloadCandidates wraps GitHub Release URLs with domestic acceleration mirrors', () => {
  const ghUrl = 'https://github.com/chengxy-nds/nice-md-v3/releases/download/v1.0.10/EasyMD-1.0.10-mac-arm64.dmg';
  const list = buildUpdateDownloadCandidates(ghUrl);
  assert.equal(list[0].url, ghUrl);
  assert.equal(list[0].isMirror, false);
  assert.ok(list.length >= 4);
  assert.ok(list.slice(1).every((c: any) => c.isMirror && c.url.endsWith(ghUrl)));

  const customUrl = 'https://cdn.example.com/EasyMD.dmg';
  const nonGh = buildUpdateDownloadCandidates(customUrl);
  assert.equal(nonGh.length, 1);
  assert.equal(nonGh[0].url, customUrl);
});

test('isValidInstallerResponse rejects non-2xx statuses and HTML proxy error pages', () => {
  assert.equal(isValidInstallerResponse(200, 'application/octet-stream'), true);
  assert.equal(isValidInstallerResponse(200, 'application/x-apple-diskimage'), true);
  assert.equal(isValidInstallerResponse(200, 'text/html; charset=utf-8'), false);
  assert.equal(isValidInstallerResponse(404, 'application/octet-stream'), false);
});

test('openFastestDownloadResponse seamlessly falls back to domestic mirror when direct GitHub fails', async () => {
  const ghUrl = 'https://github.com/alice/easymd/releases/download/v1.0.10/EasyMD-1.0.10-win-x64-nsis.exe';
  const candidates = buildUpdateDownloadCandidates(ghUrl);
  const attempted: string[] = [];

  const mockFetch = async (url: string) => {
    attempted.push(url);
    if (url === ghUrl) {
      throw new Error('ECONNRESET (blocked without VPN)');
    }
    if (url.startsWith('https://gh-proxy.com/')) {
      // Simulate an HTML error page from a mirror — should be skipped!
      return {
        ok: true,
        status: 200,
        url,
        headers: new Headers({ 'content-type': 'text/html' }),
        body: new ReadableStream(),
      };
    }
    if (url.startsWith('https://ghfast.top/')) {
      return {
        ok: true,
        status: 200,
        url,
        headers: new Headers({ 'content-type': 'application/octet-stream', 'content-length': '12' }),
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2, 3, 4]));
            controller.close();
          },
        }),
      };
    }
    await new Promise((r) => setTimeout(r, 200));
    throw new Error('slow mirror');
  };

  const result = await openFastestDownloadResponse({
    candidates,
    fetchImpl: mockFetch,
    directGraceMs: 50,
    connectTimeoutMs: 2000,
  });

  assert.equal(result.candidate.isMirror, true);
  assert.ok(result.candidate.url.startsWith('https://ghfast.top/'));
  assert.equal(attempted[0], ghUrl);
});

test('verifyFileSha256 validates downloaded file integrity and flags tampering', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-sha-'));
  const filePath = path.join(tmpDir, 'installer.bin');
  const data = Buffer.from('authentic-easymd-installer-binary');
  fs.writeFileSync(filePath, data);
  const expected = crypto.createHash('sha256').update(data).digest('hex');

  try {
    assert.equal(verifyFileSha256(filePath, expected).verified, true);
    assert.equal(verifyFileSha256(filePath, '0'.repeat(64)).verified, false);
    assert.equal(verifyFileSha256(filePath, '').skipped, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

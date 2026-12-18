import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGithubRepoSlug,
  compareSemver,
  isUpdateAvailable,
  selectInstallerAssets,
  extractReleaseNotesSummary,
  formatAssetDisplayLabel,
  checkGithubReleaseUpdate,
  computeDownloadPercent,
  formatDownloadBytes,
  formatDownloadSpeed,
  buildBorderProgressDashOffset,
} from './appUpdater.ts';

test('parseGithubRepoSlug normalizes owner/repo and full GitHub URLs', () => {
  assert.equal(parseGithubRepoSlug('alice/easymd'), 'alice/easymd');
  assert.equal(parseGithubRepoSlug('https://github.com/alice/easymd'), 'alice/easymd');
  assert.equal(parseGithubRepoSlug('https://github.com/alice/easymd.git'), 'alice/easymd');
  assert.equal(parseGithubRepoSlug('https://github.com/alice/easymd/releases/latest'), 'alice/easymd');
  assert.equal(parseGithubRepoSlug('git@github.com:alice/easymd.git'), 'alice/easymd');
  assert.equal(parseGithubRepoSlug('invalid-slug'), '');
  assert.equal(parseGithubRepoSlug(''), '');
});

test('compareSemver and isUpdateAvailable compare numeric SemVer versions accurately', () => {
  assert.equal(compareSemver('1.0.2', '1.0.10'), -1);
  assert.equal(compareSemver('v1.0.10', '1.0.9'), 1);
  assert.equal(compareSemver('v1.2.0', '1.2.0'), 0);
  assert.equal(isUpdateAvailable('1.0.1', 'v1.0.2'), true);
  assert.equal(isUpdateAvailable('1.0.10', 'v1.0.2'), false);
  assert.equal(isUpdateAvailable('1.0.2', 'v1.0.2'), false);
});

test('selectInstallerAssets picks exact OS and architecture installer first', () => {
  const assets = [
    { name: 'SHA256SUMS.txt', browser_download_url: 'https://example.com/SHA256SUMS.txt', size: 512 },
    { name: 'EasyMD-1.0.2-mac-arm64.dmg', browser_download_url: 'https://example.com/mac-arm64.dmg', size: 92_000_000 },
    { name: 'EasyMD-1.0.2-mac-x64.dmg', browser_download_url: 'https://example.com/mac-x64.dmg', size: 95_000_000 },
    { name: 'EasyMD-1.0.2-mac-arm64.zip', browser_download_url: 'https://example.com/mac-arm64.zip', size: 88_000_000 },
    { name: 'EasyMD-1.0.2-win-x64-nsis.exe', browser_download_url: 'https://example.com/win-nsis.exe', size: 78_000_000 },
    { name: 'EasyMD-1.0.2-win-x64-portable.exe', browser_download_url: 'https://example.com/win-portable.exe', size: 77_000_000 },
    { name: 'EasyMD-1.0.2-chrome-extension.zip', browser_download_url: 'https://example.com/ext.zip', size: 5_000_000 },
  ];

  const macArm = selectInstallerAssets(assets, 'darwin', 'arm64');
  assert.equal(macArm.primary?.name, 'EasyMD-1.0.2-mac-arm64.dmg');
  assert.ok(macArm.secondary.every((a) => !a.name.endsWith('.exe') && !a.name.includes('extension') && a.name !== 'SHA256SUMS.txt'));

  const macIntel = selectInstallerAssets(assets, 'darwin', 'x64');
  assert.equal(macIntel.primary?.name, 'EasyMD-1.0.2-mac-x64.dmg');

  const win = selectInstallerAssets(assets, 'win32', 'x64');
  assert.equal(win.primary?.name, 'EasyMD-1.0.2-win-x64-nsis.exe');
  assert.deepEqual(win.secondary.map((a) => a.name), ['EasyMD-1.0.2-win-x64-portable.exe']);
});

test('extractReleaseNotesSummary strips static download instructions and preserves changelog items', () => {
  const rawBody = [
    '## EasyMD v1.0.3 桌面客户端安装包（macOS & Windows）',
    '> 本次构建由 GitHub Actions 自动完成。',
    '### macOS 安装包（免费无签名版，无需购买苹果开发者账号）',
    '- Apple Silicon：EasyMD.dmg',
    '### Windows 安装包',
    '- 标准安装版：EasyMD.exe',
    "## What's Changed",
    '* 修复客户端阿里云上传响应头重复问题 by @alice in https://github.com/alice/easymd/pull/12',
    '* 新增推送自动升级 Release 版本 (#13)',
  ].join('\n');

  const summary = extractReleaseNotesSummary(rawBody);
  assert.ok(summary.includes('修复客户端阿里云上传响应头重复问题'));
  assert.ok(summary.includes('新增推送自动升级 Release 版本'));
  assert.ok(!summary.includes('macOS 安装包'));
});

test('formatAssetDisplayLabel labels Mac and Windows installers concisely', () => {
  assert.match(
    formatAssetDisplayLabel({ name: 'EasyMD-1.0.2-mac-arm64.dmg', browser_download_url: '#', size: 100 * 1024 * 1024 }),
    /macOS Apple Silicon \(\.dmg\) · 100\.0 MB/
  );
  assert.match(
    formatAssetDisplayLabel({ name: 'EasyMD-1.0.2-win-x64-nsis.exe', browser_download_url: '#', size: 75 * 1024 * 1024 }),
    /Windows 安装版 \(\.exe\) · 75\.0 MB/
  );
});

test('download progress helpers format bytes, speed, percent, and SVG border dash offset accurately', () => {
  assert.equal(computeDownloadPercent(0, 100), 0);
  assert.equal(computeDownloadPercent(50, 100), 50);
  assert.equal(computeDownloadPercent(120, 100), 100);
  assert.equal(computeDownloadPercent(50, 0), 0);

  assert.equal(formatDownloadBytes(0), '0 B');
  assert.equal(formatDownloadBytes(512 * 1024), '512 KB');
  assert.equal(formatDownloadBytes(24.5 * 1024 * 1024), '24.5 MB');

  assert.equal(formatDownloadSpeed(0), '');
  assert.equal(formatDownloadSpeed(650 * 1024), '650 KB/s');
  assert.equal(formatDownloadSpeed(4.2 * 1024 * 1024), '4.2 MB/s');

  assert.equal(buildBorderProgressDashOffset(0, 140), 140);
  assert.equal(buildBorderProgressDashOffset(50, 140), 70);
  assert.equal(buildBorderProgressDashOffset(100, 140), 0);
});

test('checkGithubReleaseUpdate queries easymd.xiaofucode.com/api/latest-version first without hitting GitHub API', async () => {
  const calledUrls: string[] = [];
  const mockFetch = async (url: string) => {
    calledUrls.push(url);
    if (url.startsWith('https://easymd.xiaofucode.com/api/latest-version')) {
      return new Response(
        JSON.stringify({
          version: '1.0.7',
          tag: 'v1.0.7',
          name: 'EasyMD v1.0.7',
          publishedAt: '2026-12-10T05:00:00Z',
          releaseUrl: 'https://github.com/chengxy-nds/nice-md-v3/releases/tag/v1.0.7',
          assets: [
            {
              name: 'EasyMD-1.0.7-mac-arm64.dmg',
              browser_download_url: 'https://github.com/chengxy-nds/nice-md-v3/releases/download/v1.0.7/EasyMD-1.0.7-mac-arm64.dmg',
              size: 92_000_000,
              sha256: 'a'.repeat(64),
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Should not hit GitHub directly', { status: 500 });
  };

  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.6',
    repoSlug: 'chengxy-nds/nice-md-v3',
    platform: 'darwin',
    arch: 'arm64',
    fetchImpl: mockFetch as typeof fetch,
  });

  assert.equal(result.status, 'update-available');
  assert.equal(result.latestVersion, '1.0.7');
  assert.equal(result.primaryAsset?.name, 'EasyMD-1.0.7-mac-arm64.dmg');
  assert.equal(result.primaryAsset?.sha256, 'a'.repeat(64));
  assert.match(result.primaryAsset?.browser_download_url || '', /^https:\/\/github\.com\//);
  assert.equal(calledUrls.length, 1);
  assert.match(calledUrls[0], /^https:\/\/easymd\.xiaofucode\.com\/api\/latest-version/);
});

test('checkGithubReleaseUpdate prefers rate-limit-free latest.json CDN manifest when site endpoint is unavailable', async () => {
  const calledUrls: string[] = [];
  const mockFetch = async (url: string) => {
    calledUrls.push(url);
    if (url.endsWith('/releases/latest/download/latest.json')) {
      return new Response(
        JSON.stringify({
          version: '1.0.6',
          tag: 'v1.0.6',
          name: 'EasyMD v1.0.6',
          publishedAt: '2026-12-09T05:00:00Z',
          releaseUrl: 'https://github.com/alice/easymd/releases/tag/v1.0.6',
          assets: [
            {
              name: 'EasyMD-1.0.6-win-x64-nsis.exe',
              browser_download_url: 'https://github.com/alice/easymd/releases/download/v1.0.6/EasyMD-1.0.6-win-x64-nsis.exe',
              size: 78_000_000,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  };

  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.3',
    repoSlug: 'alice/easymd',
    platform: 'win32',
    arch: 'x64',
    manifestBaseUrl: '',
    fetchImpl: mockFetch as typeof fetch,
  });

  assert.equal(result.status, 'update-available');
  assert.equal(result.latestVersion, '1.0.6');
  assert.equal(result.primaryAsset?.name, 'EasyMD-1.0.6-win-x64-nsis.exe');
  assert.deepEqual(calledUrls, ['https://github.com/alice/easymd/releases/latest/download/latest.json']);
});

test('checkGithubReleaseUpdate returns update-available when GitHub latest release API is newer', async () => {
  const mockFetch = async (url: string) => {
    if (url.endsWith('/latest.json') || url.endsWith('/releases.atom')) {
      return new Response('Not Found', { status: 404 });
    }
    assert.equal(url, 'https://api.github.com/repos/alice/easymd/releases/latest');
    return new Response(
      JSON.stringify({
        tag_name: 'v1.0.5',
        name: 'EasyMD v1.0.5',
        html_url: 'https://github.com/alice/easymd/releases/tag/v1.0.5',
        published_at: '2026-12-09T03:00:00Z',
        body: "## What's Changed\n* 优化客户端同步稳定性",
        assets: [
          {
            name: 'EasyMD-1.0.5-mac-arm64.dmg',
            browser_download_url: 'https://github.com/alice/easymd/releases/download/v1.0.5/EasyMD-1.0.5-mac-arm64.dmg',
            size: 90_000_000,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.2',
    repoSlug: 'alice/easymd',
    platform: 'darwin',
    arch: 'arm64',
    manifestBaseUrl: '',
    fetchImpl: mockFetch as typeof fetch,
  });

  assert.equal(result.status, 'update-available');
  assert.equal(result.currentVersion, '1.0.2');
  assert.equal(result.latestVersion, '1.0.5');
  assert.equal(result.primaryAsset?.name, 'EasyMD-1.0.5-mac-arm64.dmg');
  assert.equal(result.publishedAt, '2026-12-09');
  assert.ok(result.notesSummary.includes('优化客户端同步稳定性'));
});

test('checkGithubReleaseUpdate bypasses 403 API rate limit via releases.atom feed', async () => {
  const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/12345/v1.0.4</id>
    <updated>2026-12-09T08:15:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/chengxy-nds/nice-md-v3/releases/tag/v1.0.4"/>
    <title>EasyMD v1.0.4</title>
  </entry>
</feed>`;

  const mockFetch = async (url: string) => {
    if (url.endsWith('/latest.json')) return new Response('Not Found', { status: 404 });
    if (url.startsWith('https://api.github.com/')) return new Response('API rate limit exceeded', { status: 403 });
    if (url.endsWith('/releases.atom')) return new Response(atomXml, { status: 200 });
    return new Response('Not Found', { status: 404 });
  };

  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.3',
    repoSlug: 'chengxy-nds/nice-md-v3',
    platform: 'win32',
    arch: 'x64',
    manifestBaseUrl: '',
    fetchImpl: mockFetch as typeof fetch,
  });

  assert.equal(result.status, 'update-available');
  assert.equal(result.latestVersion, '1.0.4');
  assert.equal(result.publishedAt, '2026-12-09');
  assert.equal(result.primaryAsset?.name, 'EasyMD-1.0.4-win-x64-nsis.exe');
  assert.match(result.primaryAsset?.browser_download_url || '', /\/releases\/download\/v1\.0\.4\/EasyMD-1\.0\.4-win-x64-nsis\.exe$/);
});

test('checkGithubReleaseUpdate returns unconfigured when repoSlug is empty', async () => {
  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.0',
    repoSlug: '',
  });
  assert.equal(result.status, 'unconfigured');
});

test('checkGithubReleaseUpdate returns concise error when all tiers return 404', async () => {
  const mockFetch = async () => new Response('Not Found', { status: 404 });
  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.1',
    repoSlug: 'chengxy-nds/nice-md-v3',
    manifestBaseUrl: '',
    fetchImpl: mockFetch as typeof fetch,
  });
  assert.equal(result.status, 'error');
  assert.ok(result.error && result.error.length > 0);
});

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
  ];

  const macArm = selectInstallerAssets(assets, 'darwin', 'arm64');
  assert.equal(macArm.primary?.name, 'EasyMD-1.0.2-mac-arm64.dmg');
  assert.ok(macArm.secondary.every((a) => !a.name.endsWith('.exe') && a.name !== 'SHA256SUMS.txt'));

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

test('checkGithubReleaseUpdate returns update-available when GitHub latest release is newer', async () => {
  const mockFetch = async (url: string) => {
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
    fetchImpl: mockFetch as typeof fetch,
  });

  assert.equal(result.status, 'update-available');
  assert.equal(result.currentVersion, '1.0.2');
  assert.equal(result.latestVersion, '1.0.5');
  assert.equal(result.primaryAsset?.name, 'EasyMD-1.0.5-mac-arm64.dmg');
  assert.equal(result.publishedAt, '2026-12-09');
  assert.ok(result.notesSummary.includes('优化客户端同步稳定性'));
});

test('checkGithubReleaseUpdate returns unconfigured when repoSlug is empty', async () => {
  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.0',
    repoSlug: '',
  });
  assert.equal(result.status, 'unconfigured');
});

test('checkGithubReleaseUpdate clarifies 404 may indicate a private repository', async () => {
  const mockFetch = async () => new Response('Not Found', { status: 404 });
  const result = await checkGithubReleaseUpdate({
    currentVersion: '1.0.1',
    repoSlug: 'chengxy-nds/nice-md-v3',
    fetchImpl: mockFetch as typeof fetch,
  });
  assert.equal(result.status, 'error');
  assert.ok(result.error?.includes('私有'));
});

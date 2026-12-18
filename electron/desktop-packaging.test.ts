import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

test('desktop icon assets exist with valid PNG, ICO, and ICNS headers', () => {
  const pngPath = path.join(ROOT, 'build/icon.png');
  const icoPath = path.join(ROOT, 'build/icon.ico');
  const icnsPath = path.join(ROOT, 'build/icon.icns');

  if (!fs.existsSync(pngPath) || !fs.existsSync(icoPath) || !fs.existsSync(icnsPath)) {
    const { generateIcons } = require('../scripts/generate-desktop-icons.cjs');
    generateIcons();
  }

  assert.ok(fs.existsSync(pngPath), 'build/icon.png should exist');
  assert.ok(fs.existsSync(icoPath), 'build/icon.ico should exist');
  assert.ok(fs.existsSync(icnsPath), 'build/icon.icns should exist');

  const png = fs.readFileSync(pngPath);
  assert.deepEqual(
    Array.from(png.subarray(0, 8)),
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    'build/icon.png must have valid PNG signature'
  );
  assert.equal(png.readUInt32BE(16), 1024, 'build/icon.png width should be 1024');
  assert.equal(png.readUInt32BE(20), 1024, 'build/icon.png height should be 1024');

  const ico = fs.readFileSync(icoPath);
  assert.equal(ico.readUInt16LE(0), 0, 'ICO reserved header must be 0');
  assert.equal(ico.readUInt16LE(2), 1, 'ICO type must be 1');
  assert.ok(ico.readUInt16LE(4) >= 6, 'ICO should pack at least 6 resolutions');

  const icns = fs.readFileSync(icnsPath);
  assert.equal(icns.subarray(0, 4).toString('ascii'), 'icns', 'ICNS magic must be "icns"');
  assert.equal(icns.readUInt32BE(4), icns.length, 'ICNS total length header must match file size');
  assert.ok(icns.includes(Buffer.from('ic10')), 'ICNS must include 1024px ic10 retina chunk');
});

test('package.json electron-builder config supports free macOS (.dmg/.zip) and Windows (.exe)', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.main, 'electron/main.cjs');
  assert.equal(pkg.build.productName, 'EasyMD');
  assert.equal(pkg.build.electronVersion, '38.8.6');
  const buildScriptSrc = fs.readFileSync(path.join(ROOT, 'scripts/build-desktop.cjs'), 'utf8');
  assert.match(buildScriptSrc, /ELECTRON_VERSION\s*=\s*'38\.8\.6'/);
  const workflowSrc = fs.readFileSync(path.join(ROOT, '.github/workflows/build-desktop.yml'), 'utf8');
  assert.match(workflowSrc, /electron@38\.8\.6/);
  assert.doesNotMatch(workflowSrc, /electron@35\./, 'Electron 35.x triggers macOS 26+ WindowServer GPU lag');
  assert.equal(pkg.build.nsis.shortcutName, 'EasyMD');
  assert.equal(pkg.build.nsis.createDesktopShortcut, 'always');
  assert.equal(pkg.build.nsis.perMachine, false);
  assert.ok(pkg.build.files.includes('api/lib/proxy-shared.js'), 'embedded proxy-shared.js must be packaged');

  // Free macOS config: identity must be explicitly null, no hardenedRuntime / gatekeeperAssess
  assert.equal(pkg.build.mac.identity, null);
  assert.equal(pkg.build.mac.hardenedRuntime, false);
  assert.equal(pkg.build.mac.gatekeeperAssess, false);
  assert.equal(pkg.build.mac.icon, 'build/icon.icns');
  const macTargets = pkg.build.mac.target.map((t: any) => t.target);
  assert.ok(macTargets.includes('dmg') && macTargets.includes('zip'));
  const dmgTarget = pkg.build.mac.target.find((t: any) => t.target === 'dmg');
  assert.ok(dmgTarget.arch.includes('arm64') && dmgTarget.arch.includes('x64'));

  // Windows config & valid electron-builder artifactName macros
  assert.equal(pkg.build.win.icon, 'build/icon.ico');
  const winTargets = pkg.build.win.target.map((t: any) => t.target);
  assert.ok(winTargets.includes('nsis') && winTargets.includes('portable'));
  assert.ok(pkg.build.nsis.artifactName, 'nsis.artifactName must be defined');
  assert.ok(pkg.build.portable.artifactName, 'portable.artifactName must be defined');
  assert.notEqual(pkg.build.nsis.artifactName, pkg.build.portable.artifactName);

  const allowedMacros = new Set(['version', 'arch', 'ext', 'os', 'name', 'productName', 'channel']);
  const artifactPatterns = [
    pkg.build.mac.artifactName,
    pkg.build.win.artifactName,
    pkg.build.nsis.artifactName,
    pkg.build.portable.artifactName,
  ].filter(Boolean);
  for (const pattern of artifactPatterns) {
    for (const match of pattern.matchAll(/\$\{([^}]+)\}/g)) {
      assert.ok(
        allowedMacros.has(match[1]),
        `Unsupported electron-builder macro \${${match[1]}} in "${pattern}"`
      );
    }
  }
});

test('GitHub Actions desktop workflow triggers on push and uploads directly to GitHub Releases without Actions Artifact quota', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/build-desktop.yml'), 'utf8');
  assert.match(wf, /on:\s*[\r\n]+\s+push:/);
  assert.match(wf, /branches:/);
  assert.match(wf, /main/);
  assert.match(wf, /runs-on:\s*macos-latest/);
  assert.match(wf, /runs-on:\s*windows-latest/);
  assert.match(wf, /CSC_IDENTITY_AUTO_DISCOVERY:\s*'false'/);
  assert.match(wf, /--mac dmg zip --arm64/);
  assert.match(wf, /--mac dmg zip --x64/);
  assert.doesNotMatch(wf, /--arm64\s+--x64/, 'must build macOS arm64 and x64 sequentially to prevent hdiutil /Volumes mount collision');
  assert.match(wf, /--win nsis portable/);
  assert.match(wf, /node scripts\/resolve-next-version\.cjs/);
  assert.match(wf, /node scripts\/github-release\.cjs create-draft/);
  assert.match(wf, /node scripts\/github-release\.cjs upload-assets dist_electron/);
  assert.match(wf, /build-extension:/);
  assert.match(wf, /EXTENSION_BUILD:\s*'1'/);
  assert.match(wf, /node scripts\/package-extension\.cjs --version/);
  assert.match(wf, /node scripts\/github-release\.cjs upload-assets dist_extension/);
  assert.match(wf, /EXT_ASSETS_META:/);
  assert.match(wf, /node scripts\/github-release\.cjs finalize/);
  assert.doesNotMatch(wf, /actions\/upload-artifact/, 'must not use Actions Artifact storage which hits the 500 MB free-tier quota');
  assert.doesNotMatch(wf, /actions\/download-artifact/, 'must not depend on Actions Artifact storage');
  assert.match(wf, /VITE_GITHUB_REPO:\s*\$\{\{\s*github\.repository\s*\}\}/);
  assert.match(wf, /process\.env\.GITHUB_REPOSITORY/);
  assert.doesNotMatch(wf, /cache:\s*npm/, 'must not assume package-lock.json exists');
  assert.doesNotMatch(wf, /\bnpm ci\b/, 'must not fail when package-lock.json is absent');
});

test('all Electron and build scripts pass Node syntax verification', () => {
  const scriptsToCheck = [
    'electron/main.cjs',
    'electron/preload.cjs',
    'electron/local-server.cjs',
    'electron/desktop-bridge.cjs',
    'electron/cors-headers.cjs',
    'electron/silent-updater.cjs',
    'electron/update-mirrors.cjs',
    'scripts/build-desktop.cjs',
    'scripts/desktop-after-pack.cjs',
    'scripts/generate-desktop-icons.cjs',
    'scripts/package-extension.cjs',
    'scripts/github-release.cjs',
    'scripts/sync-adapters.cjs',
    'scripts/resolve-next-version.cjs',
  ];
  for (const relPath of scriptsToCheck) {
    execFileSync(process.execPath, ['--check', path.join(ROOT, relPath)], { stdio: 'pipe' });
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'electron/preload.cjs'), 'utf8');
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-native-fetch'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-get-app-info'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-open-external'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-read-desktop-config'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-write-desktop-config'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-get-desktop-prefs'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-set-desktop-prefs'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-pick-local-folder'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-sync-local-folder'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-load-local-folder'/);
  assert.match(mainSrc, /ipcMain\.handle\('nicemd-install-downloaded-update'/);
  assert.match(mainSrc, /DEFAULT_DESKTOP_PORT/);
  assert.match(mainSrc, /requestSingleInstanceLock/);
  assert.match(mainSrc, /new Tray\(/);
  assert.match(preloadSrc, /installDownloadedUpdate:\s*\(payload\)\s*=>\s*ipcRenderer\.invoke\('nicemd-install-downloaded-update'/);
  assert.match(preloadSrc, /nativeFetch:\s*\(payload\)\s*=>\s*ipcRenderer\.invoke\('nicemd-native-fetch'/);
  assert.match(preloadSrc, /getAppInfo:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('nicemd-get-app-info'\)/);
  assert.match(preloadSrc, /openExternal:\s*\(url\)\s*=>\s*ipcRenderer\.invoke\('nicemd-open-external'/);
  assert.match(preloadSrc, /NICEMD_SAVE_CONFIG_RESPONSE/);
  assert.match(preloadSrc, /NICEMD_GET_CONFIG_RESPONSE/);
});

test('computeNextVersion auto-increments release patch versions on every push and respects manual tags/bumps', () => {
  const { computeNextVersion } = require('../scripts/resolve-next-version.cjs');

  assert.deepEqual(
    computeNextVersion({ packageVersion: '1.0.0', existingTags: [], ref: 'refs/heads/main' }),
    { version: '1.0.1', tag: 'v1.0.1', fromTag: false }
  );

  assert.deepEqual(
    computeNextVersion({
      packageVersion: '1.0.0',
      existingTags: ['v1.0.1', 'v1.0.2', 'v1.0.9', 'v1.0.10'],
      ref: 'refs/heads/main',
    }),
    { version: '1.0.11', tag: 'v1.0.11', fromTag: false }
  );

  assert.deepEqual(
    computeNextVersion({
      packageVersion: '1.2.0',
      existingTags: ['v1.0.10'],
      ref: 'refs/heads/main',
    }),
    { version: '1.2.0', tag: 'v1.2.0', fromTag: false }
  );

  assert.deepEqual(
    computeNextVersion({
      packageVersion: '1.0.0',
      existingTags: ['v1.0.10'],
      ref: 'refs/tags/v2.0.0',
    }),
    { version: '2.0.0', tag: 'v2.0.0', fromTag: true }
  );
});

test('generateIcons synthesizes valid PNG, ICO, and ICNS in a completely empty CI directory', () => {
  const { generateIcons } = require('../scripts/generate-desktop-icons.cjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-ci-icons-'));
  const emptyBuildDir = path.join(tmpDir, 'build');
  try {
    const { srcPngPath, icoPath, icnsPath } = generateIcons({ buildDir: emptyBuildDir });
    assert.ok(fs.existsSync(srcPngPath), 'icon.png must be synthesized when absent');
    assert.ok(fs.existsSync(icoPath), 'icon.ico must be generated');
    assert.ok(fs.existsSync(icnsPath), 'icon.icns must be generated');
    const png = fs.readFileSync(srcPngPath);
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 1024);
    const icns = fs.readFileSync(icnsPath);
    assert.equal(icns.subarray(0, 4).toString('ascii'), 'icns');
    const ico = fs.readFileSync(icoPath);
    assert.equal(ico.readUInt16LE(2), 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('desktop packaging enforces bundle size optimizations and Electron runtime stays zero-dependency', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.build.compression, 'maximum');
  assert.deepEqual(pkg.build.electronLanguages, ['zh-CN', 'en-US']);
  assert.equal('includeSubNodeModules' in pkg.build, false, 'includeSubNodeModules was removed in electron-builder 26');
  assert.equal(pkg.build.afterPack, 'scripts/desktop-after-pack.cjs');
  assert.equal(pkg.build.dmg.format, 'ULFO');

  // Guard: every top-level key in package.json -> build must exist in electron-builder 26.0.12 schema
  const validBuilder26Keys = new Set([
    'afterAllArtifactBuild', 'afterExtract', 'afterPack', 'afterSign', 'apk', 'appId', 'appImage', 'appx',
    'appxManifestCreated', 'artifactBuildCompleted', 'artifactBuildStarted', 'artifactName', 'asar', 'asarUnpack',
    'beforeBuild', 'beforePack', 'buildDependenciesFromSource', 'buildNumber', 'buildVersion', 'compression',
    'copyright', 'cscKeyPassword', 'cscLink', 'deb', 'defaultArch', 'detectUpdateChannel', 'directories',
    'disableDefaultIgnoredFiles', 'disableSanityCheckAsar', 'dmg', 'downloadAlternateFFmpeg', 'electronBranding',
    'electronCompile', 'electronDist', 'electronDownload', 'electronFuses', 'electronLanguages',
    'electronUpdaterCompatibility', 'electronVersion', 'executableName', 'extends', 'extraFiles', 'extraMetadata',
    'extraResources', 'fileAssociations', 'files', 'flatpak', 'forceCodeSigning', 'framework', 'freebsd',
    'generateUpdatesFilesForAllChannels', 'icon', 'includePdb', 'launchUiVersion', 'linux', 'mac', 'mas', 'masDev',
    'msi', 'msiProjectCreated', 'msiWrapped', 'nativeRebuilder', 'nodeGypRebuild', 'nodeVersion', 'npmArgs',
    'npmRebuild', 'nsis', 'nsisWeb', 'onNodeModuleFile', 'p5p', 'pacman', 'pkg', 'portable', 'productName',
    'protocols', 'publish', 'releaseInfo', 'removePackageKeywords', 'removePackageScripts', 'rpm', 'snap',
    'squirrelWindows', 'target', 'win', '$schema',
  ]);
  for (const key of Object.keys(pkg.build)) {
    assert.ok(validBuilder26Keys.has(key), `Unknown electron-builder 26.0.12 build property: "${key}"`);
  }

  assert.ok(pkg.build.files.includes('!node_modules/**/*'), 'must exclude redundant node_modules from app.asar');
  assert.ok(pkg.build.files.includes('!dist/assets/aistudio/**/*'), 'must exclude temp aistudio screenshots');
  assert.ok(pkg.build.files.includes('!dist/images/demo-banner.png'), 'must exclude unused 2.8MB demo-banner.png');
  assert.ok(pkg.build.files.includes('!dist/assets/KaTeX_*.ttf'), 'must exclude redundant KaTeX .ttf fallbacks');
  assert.ok(pkg.build.files.includes('!dist/assets/KaTeX_*.woff'), 'must exclude redundant KaTeX .woff fallbacks');

  // Guard: because node_modules is excluded from app.asar, verify no Electron runtime file
  // imports a third-party npm package (only node:* built-ins, electron, and relative paths allowed).
  const electronRuntimeFiles = [
    'electron/main.cjs',
    'electron/preload.cjs',
    'electron/local-server.cjs',
    'electron/desktop-bridge.cjs',
    'electron/cors-headers.cjs',
    'electron/publish-adapters.cjs',
    'electron/silent-updater.cjs',
    'electron/update-mirrors.cjs',
    'api/lib/proxy-shared.js',
  ];
  const nodeBuiltins = new Set([
    'electron', 'fs', 'path', 'http', 'https', 'url', 'os', 'crypto', 'stream', 'util', 'events', 'net', 'zlib', 'buffer', 'child_process',
  ]);
  for (const relPath of electronRuntimeFiles) {
    const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    const requireMatches = src.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g);
    for (const m of requireMatches) {
      const mod = m[1];
      const isAllowed = mod.startsWith('./') || mod.startsWith('../') || mod.startsWith('node:') || nodeBuiltins.has(mod);
      assert.ok(isAllowed, `${relPath} must not require third-party package "${mod}" when node_modules is excluded`);
    }
  }
});

test('desktop-after-pack prunes unused Chromium locale .pak files while preserving zh-CN and en-US', () => {
  const afterPack = require('../scripts/desktop-after-pack.cjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-after-pack-'));
  const localesDir = path.join(tmpDir, 'locales');
  fs.mkdirSync(localesDir, { recursive: true });
  try {
    fs.writeFileSync(path.join(localesDir, 'zh-CN.pak'), Buffer.alloc(1024));
    fs.writeFileSync(path.join(localesDir, 'en-US.pak'), Buffer.alloc(1024));
    fs.writeFileSync(path.join(localesDir, 'fr.pak'), Buffer.alloc(2048));
    fs.writeFileSync(path.join(localesDir, 'de.pak'), Buffer.alloc(2048));
    fs.writeFileSync(path.join(localesDir, 'ja.pak'), Buffer.alloc(4096));

    const result = afterPack.pruneElectronLocales(tmpDir);
    assert.equal(result.kept, 2);
    assert.equal(result.removed, 3);
    assert.equal(result.savedBytes, 8192);
    assert.deepEqual(fs.readdirSync(localesDir).sort(), ['en-US.pak', 'zh-CN.pak']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('desktop-after-pack applies and verifies free ad-hoc codesign on macOS bundles only', () => {
  const afterPack = require('../scripts/desktop-after-pack.cjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-mac-sign-'));
  const appPath = path.join(tmpDir, 'EasyMD.app');
  fs.mkdirSync(appPath, { recursive: true });

  const calls: Array<{ cmd: string; args: string[] }> = [];
  const fakeExec = (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
  };

  try {
    // Skips Windows builds
    const winRes = afterPack.adHocSignMacApp(
      { electronPlatformName: 'win32', appOutDir: tmpDir },
      { platform: 'darwin', execFileSyncImpl: fakeExec }
    );
    assert.equal(winRes.signed, false);
    assert.equal(calls.length, 0);

    // Signs and verifies macOS .app bundle
    const macRes = afterPack.adHocSignMacApp(
      {
        electronPlatformName: 'darwin',
        appOutDir: tmpDir,
        packager: { appInfo: { productFilename: 'EasyMD' } },
      },
      { platform: 'darwin', execFileSyncImpl: fakeExec }
    );
    assert.equal(macRes.signed, true);
    assert.equal(macRes.appBundlePath, appPath);
    assert.deepEqual(calls, [
      { cmd: 'xattr', args: ['-cr', appPath] },
      { cmd: 'codesign', args: ['--force', '--deep', '--sign', '-', appPath] },
      { cmd: 'codesign', args: ['--verify', '--deep', '--strict', appPath] },
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('github-release script creates draft release, uploads installers directly with clobber, and finalizes latest.json + SHA256SUMS.txt', async () => {
  const ghRelease = require('../scripts/github-release.cjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-gh-release-'));
  const calls: Array<{ method: string; url: string; body?: any }> = [];
  const uploadedFiles = new Map<string, Buffer>();

  const mockFetch = async (url: string, options: any = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    calls.push({ method, url, body: options.body });

    if (method === 'GET' && url.endsWith('/releases?per_page=30')) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (method === 'POST' && url.endsWith('/releases')) {
      return { ok: true, status: 201, json: async () => ({ id: 4242, draft: true }) };
    }
    if (method === 'GET' && url.includes('/releases/4242/assets')) {
      return {
        ok: true,
        status: 200,
        json: async () =>
          Array.from(uploadedFiles.entries()).map(([name, buf], idx) => ({
            id: 900 + idx,
            name,
            size: buf.length,
          })),
      };
    }
    if (method === 'DELETE' && url.includes('/releases/assets/')) {
      return { ok: true, status: 204, json: async () => ({}) };
    }
    if (method === 'POST' && url.startsWith('https://uploads.github.com/')) {
      const name = new URL(url).searchParams.get('name') || '';
      uploadedFiles.set(name, Buffer.from(options.body));
      return {
        ok: true,
        status: 201,
        json: async () => ({ id: 1000 + uploadedFiles.size, name, size: options.body.length }),
      };
    }
    if (method === 'PATCH' && url.endsWith('/releases/4242')) {
      return { ok: true, status: 200, json: async () => ({ id: 4242, ...JSON.parse(options.body) }) };
    }
    throw new Error(`Unexpected fetch call: ${method} ${url}`);
  };

  try {
    fs.writeFileSync(path.join(tmpDir, 'EasyMD-1.0.10-win-x64-nsis.exe'), Buffer.from('win-installer-bytes'));
    fs.writeFileSync(path.join(tmpDir, 'EasyMD-1.0.10-mac-arm64.dmg'), Buffer.from('mac-dmg-bytes'));
    fs.writeFileSync(path.join(tmpDir, 'EasyMD-1.0.10-chrome-extension.zip'), Buffer.from('ext-zip-bytes'));
    fs.writeFileSync(path.join(tmpDir, 'ignored.txt'), Buffer.from('should-not-upload'));

    const draft = await ghRelease.ensureDraftRelease({
      repo: 'owner/easymd',
      token: 'test-token',
      tag: 'v1.0.10',
      version: '1.0.10',
      sha: 'abc1234',
      fetchImpl: mockFetch,
    });
    assert.equal(draft.id, 4242);

    const meta = await ghRelease.uploadAssetsFromDir({
      repo: 'owner/easymd',
      token: 'test-token',
      releaseId: draft.id,
      dir: tmpDir,
      fetchImpl: mockFetch,
    });
    assert.equal(meta.length, 3);
    assert.equal(uploadedFiles.has('ignored.txt'), false);

    const extMeta = meta.find((m: any) => m.name.includes('chrome-extension'));
    const macMeta = meta.find((m: any) => m.name.endsWith('.dmg'));
    const winMeta = meta.find((m: any) => m.name.endsWith('.exe'));

    const finalized = await ghRelease.finalizeRelease({
      repo: 'owner/easymd',
      token: 'test-token',
      releaseId: draft.id,
      tag: 'v1.0.10',
      version: '1.0.10',
      sha: 'abc1234',
      publish: true,
      macAssetsMeta: [macMeta],
      winAssetsMeta: [winMeta],
      extAssetsMeta: [extMeta],
      fetchImpl: mockFetch,
    });

    assert.equal(finalized.release.draft, false);
    assert.equal(finalized.release.make_latest, 'true');
    assert.match(finalized.release.body, /EasyMD-1\.0\.10-chrome-extension\.zip/);
    assert.ok(uploadedFiles.has('SHA256SUMS.txt'));
    assert.ok(uploadedFiles.has('latest.json'));
    const latestJson = JSON.parse(uploadedFiles.get('latest.json')!.toString('utf8'));
    assert.equal(latestJson.tag, 'v1.0.10');
    assert.equal(latestJson.assets.length, 3);
    assert.match(latestJson.assets[0].sha256, /^[a-f0-9]{64}$/);
    assert.match(latestJson.assets[0].browser_download_url, /releases\/download\/v1\.0\.10\//);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});



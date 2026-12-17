import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  classifyInstallerStrategy,
  resolveMacAppBundlePath,
  escapePowerShellSingleQuoted,
  escapePosixSingleQuoted,
  buildWindowsNsisSilentArgs,
  spawnDetachedVerified,
  buildMacSilentInstallScript,
  isPathWritable,
} = require('./silent-updater.cjs');

test('classifyInstallerStrategy selects silent install for Windows NSIS and macOS dmg/zip, manual for portable', () => {
  assert.equal(classifyInstallerStrategy('C:\\Users\\demo\\Downloads\\EasyMD-1.0.9-win-x64-nsis.exe', 'win32'), 'win-nsis-silent');
  assert.equal(classifyInstallerStrategy('C:\\Users\\demo\\Downloads\\EasyMD-1.0.9-win-x64-portable.exe', 'win32'), 'manual-open');
  assert.equal(classifyInstallerStrategy('/Users/demo/Downloads/EasyMD-1.0.9-mac-arm64.dmg', 'darwin'), 'mac-dmg-silent');
  assert.equal(classifyInstallerStrategy('/Users/demo/Downloads/EasyMD-1.0.9-mac-arm64.zip', 'darwin'), 'mac-zip-silent');
  assert.equal(classifyInstallerStrategy('/tmp/EasyMD.AppImage', 'linux'), 'manual-open');
});

test('resolveMacAppBundlePath extracts enclosing .app bundle path accurately', () => {
  assert.equal(
    resolveMacAppBundlePath('/Applications/EasyMD.app/Contents/MacOS/EasyMD'),
    '/Applications/EasyMD.app'
  );
  assert.equal(
    resolveMacAppBundlePath('/Users/alice/Apps/EasyMD.app/Contents/MacOS/EasyMD'),
    '/Users/alice/Apps/EasyMD.app'
  );
  assert.equal(resolveMacAppBundlePath('/usr/local/bin/electron'), '');
});

test('escape helpers neutralize quotes and control characters', () => {
  assert.equal(escapePowerShellSingleQuoted("C:\\Users\\O'Brien\\Downloads\r\nfoo.exe"), "C:\\Users\\O''Brien\\Downloadsfoo.exe");
  assert.equal(escapePosixSingleQuoted("/Users/O'Brien/EasyMD.dmg\nrm -rf /"), "/Users/O'\"'\"'Brien/EasyMD.dmgrm -rf /");
});

test('buildWindowsNsisSilentArgs produces official electron-builder NSIS silent update + force-run flags without spaces', () => {
  assert.deepEqual(buildWindowsNsisSilentArgs(), ['--updated', '/S', '--force-run']);
  assert.deepEqual(buildWindowsNsisSilentArgs({ isSilent: true, isForceRunAfter: false }), ['--updated', '/S']);
  assert.deepEqual(buildWindowsNsisSilentArgs({ isSilent: false, isForceRunAfter: true }), ['--updated', '--force-run']);
});

test('spawnDetachedVerified resolves when process spawns and rejects cleanly on missing executable', async () => {
  const child = await spawnDetachedVerified(process.execPath, ['-e', 'process.exit(0)']);
  assert.ok(child && typeof child.pid === 'number' && child.pid > 0);

  await assert.rejects(
    () => spawnDetachedVerified('/nonexistent-easymd-installer-binary-xyz'),
    (err) => err && (err.code === 'ENOENT' || err instanceof Error)
  );
});

test('isPathWritable performs real write probe inside writable directory and main.cjs spawns NSIS directly without powershell.exe', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'easymd-writable-test-'));
  try {
    assert.equal(isPathWritable(tmpDir), true);
    assert.equal(fs.readdirSync(tmpDir).length, 0, 'write probe file must be cleaned up');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.cjs'), 'utf8');
  assert.doesNotMatch(mainSrc, /['"]powershell(?:\.exe)?['"]/i, 'Windows silent update must not spawn powershell');
  assert.doesNotMatch(mainSrc, /\.ps1\b/i, 'Windows silent update must not create .ps1 temp scripts');
  assert.match(mainSrc, /buildWindowsNsisSilentArgs/);
  assert.match(mainSrc, /spawnDetachedVerified/);
  assert.match(mainSrc, /isPathWritable\(installDir\)/);
});

test('buildMacSilentInstallScript handles both .dmg mount and .zip extract with atomic swap, rollback, xattr clear, and relaunch', () => {
  const dmgScript = buildMacSilentInstallScript({
    pid: 9876,
    installerPath: '/Users/alice/Downloads/EasyMD-1.0.12-mac-arm64.dmg',
    targetAppPath: '/Applications/EasyMD.app',
    strategy: 'mac-dmg-silent',
  });

  assert.match(dmgScript, /^#!\/bin\/sh\n/);
  assert.match(dmgScript, /TARGET_PID=9876/);
  assert.match(dmgScript, /hdiutil attach -nobrowse -quiet -mountpoint/);
  assert.match(dmgScript, /hdiutil detach "\$MOUNT_DIR"/);
  assert.match(dmgScript, /ditto "\$SRC_APP" "\$STAGE_APP"/);
  assert.match(dmgScript, /mv "\$TARGET_APP" "\$BACKUP_APP"/);
  assert.match(dmgScript, /mv "\$BACKUP_APP" "\$TARGET_APP"/);
  assert.match(dmgScript, /xattr -cr "\$TARGET_APP"/);
  assert.match(dmgScript, /open -n "\$TARGET_APP"/);

  const zipScript = buildMacSilentInstallScript({
    pid: 9876,
    installerPath: '/Users/alice/Downloads/EasyMD-1.0.12-mac-arm64.zip',
    targetAppPath: '/Applications/EasyMD.app',
    strategy: 'mac-zip-silent',
  });

  assert.match(zipScript, /ditto -xk "\$INSTALLER" "\$EXTRACT_DIR"/);
  assert.doesNotMatch(zipScript, /hdiutil attach/);
});

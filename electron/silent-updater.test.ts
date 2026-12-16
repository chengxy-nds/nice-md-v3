import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  classifyInstallerStrategy,
  resolveMacAppBundlePath,
  escapePowerShellSingleQuoted,
  escapePosixSingleQuoted,
  buildWindowsSilentInstallScript,
  buildMacSilentInstallScript,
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

test('buildWindowsSilentInstallScript generates silent NSIS /S install with PID wait, desktop shortcut guarantee, relaunch, and fallback', () => {
  const script = buildWindowsSilentInstallScript({
    pid: 4321,
    installerPath: "C:\\Users\\O'Brien\\Downloads\\EasyMD-1.0.12-win-x64-nsis.exe",
    relaunchExePath: 'C:\\Users\\OBrien\\AppData\\Local\\Programs\\EasyMD\\EasyMD.exe',
    installDir: 'C:\\Users\\OBrien\\AppData\\Local\\Programs\\EasyMD',
    shortcutName: 'EasyMD',
  });

  assert.match(script, /\$targetPid = 4321/);
  assert.match(script, /Get-Process -Id \$targetPid/);
  assert.match(script, /O''Brien\\Downloads\\EasyMD-1\.0\.12-win-x64-nsis\.exe/);
  // NSIS requires unquoted /D= as the final argument
  assert.match(script, /\$nsisArgs = '\/S \/D=' \+ \$installDir/);
  assert.match(script, /Start-Process -FilePath \$installerPath -ArgumentList \$nsisArgs -Wait -PassThru -WindowStyle Hidden/);
  // Desktop shortcut verification & creation via WScript.Shell
  assert.match(script, /GetFolderPath\('Desktop'\)/);
  assert.match(script, /WScript\.Shell/);
  assert.match(script, /CreateShortcut\(\$userLnk\)/);
  // Auto-relaunch & fallback + self cleanup
  assert.match(script, /Start-Process -FilePath \$exeToLaunch/);
  assert.match(script, /if \(-not \$proc -or \$proc\.ExitCode -ne 0\)/);
  assert.match(script, /Remove-Item -LiteralPath \$PSCommandPath -Force/);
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

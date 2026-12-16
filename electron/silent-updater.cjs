const path = require('node:path');
const fs = require('node:fs');

/**
 * Classify how a downloaded desktop installer should be applied on the current OS.
 * - Windows NSIS (.exe, non-portable): silent /S install + preserve/create desktop shortcut + auto-relaunch
 * - macOS (.dmg / .zip): background mount/extract + atomic .app swap + xattr -cr + auto-relaunch
 * - Everything else (portable exe, unknown ext): manual shell.openPath fallback
 */
function classifyInstallerStrategy(filePath, platform = process.platform) {
  if (!filePath || typeof filePath !== 'string') return 'manual-open';
  const lower = path.basename(filePath).toLowerCase();

  if (platform === 'win32') {
    if (lower.endsWith('.exe') && !lower.includes('portable')) {
      return 'win-nsis-silent';
    }
    return 'manual-open';
  }

  if (platform === 'darwin') {
    if (lower.endsWith('.dmg')) return 'mac-dmg-silent';
    if (lower.endsWith('.zip')) return 'mac-zip-silent';
    return 'manual-open';
  }

  return 'manual-open';
}

/**
 * Resolve the enclosing `.app` bundle path from a macOS Electron `process.execPath`.
 * e.g. `/Applications/EasyMD.app/Contents/MacOS/EasyMD` -> `/Applications/EasyMD.app`
 */
function resolveMacAppBundlePath(execPath) {
  if (!execPath || typeof execPath !== 'string') return '';
  const normalized = execPath.replace(/\\/g, '/');
  const marker = '.app/Contents/MacOS/';
  const idx = normalized.indexOf(marker);
  if (idx === -1) return '';
  return normalized.slice(0, idx + 4);
}

/**
 * Escape a string for safe inclusion inside a PowerShell single-quoted literal `'...'`.
 * Also strips CR/LF/NUL control characters that could break script structure.
 */
function escapePowerShellSingleQuoted(value) {
  return String(value ?? '')
    .replace(/[\0\r\n]+/g, '')
    .replace(/'/g, "''");
}

/**
 * Escape a string for safe inclusion inside a POSIX sh single-quoted literal `'...'`.
 */
function escapePosixSingleQuoted(value) {
  return String(value ?? '')
    .replace(/[\0\r\n]+/g, '')
    .replace(/'/g, "'\"'\"'");
}

/**
 * Build a detached Windows PowerShell script that:
 * 1. Waits cleanly for the running EasyMD PID to exit so all file locks release.
 * 2. Runs the NSIS installer completely silently (`/S`, plus `/D=<installDir>` when known)
 *    with zero wizard dialogs and zero user clicks.
 * 3. Falls back to launching the installer interactively only if silent exit code != 0.
 * 4. Guarantees a Desktop shortcut (`EasyMD.lnk`) exists pointing to the updated `EasyMD.exe`.
 * 5. Automatically relaunches `EasyMD.exe` and self-deletes the temporary script.
 */
function buildWindowsSilentInstallScript({
  pid,
  installerPath,
  relaunchExePath = '',
  installDir = '',
  shortcutName = 'EasyMD',
}) {
  const numericPid = Math.max(0, Math.floor(Number(pid) || 0));
  const safeInstaller = escapePowerShellSingleQuoted(installerPath);
  const safeRelaunchExe = escapePowerShellSingleQuoted(relaunchExePath);
  const safeInstallDir = escapePowerShellSingleQuoted(installDir);
  const safeShortcutName = escapePowerShellSingleQuoted(shortcutName || 'EasyMD');

  const lines = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    `$targetPid = ${numericPid}`,
    `$installerPath = '${safeInstaller}'`,
    `$relaunchExe = '${safeRelaunchExe}'`,
    `$installDir = '${safeInstallDir}'`,
    `$shortcutName = '${safeShortcutName}'`,
    '',
    '# 1. Wait for current EasyMD process to exit cleanly (up to 30s)',
    'if ($targetPid -gt 0) {',
    '  for ($i = 0; $i -lt 120; $i++) {',
    '    $running = Get-Process -Id $targetPid -ErrorAction SilentlyContinue',
    '    if (-not $running) { break }',
    '    Start-Sleep -Milliseconds 250',
    '  }',
    '}',
    'Start-Sleep -Milliseconds 600',
    '',
    'try {',
    '  if (-not (Test-Path -LiteralPath $installerPath)) { exit 1 }',
    '',
    '  # 2. Run NSIS installer silently (/D= must be the last unquoted argument per NSIS spec)',
    '  if ($installDir -and (Test-Path -LiteralPath $installDir)) {',
    "    $nsisArgs = '/S /D=' + $installDir",
    '  } else {',
    "    $nsisArgs = '/S'",
    '  }',
    '  $proc = Start-Process -FilePath $installerPath -ArgumentList $nsisArgs -Wait -PassThru -WindowStyle Hidden',
    '  if (-not $proc -or $proc.ExitCode -ne 0) {',
    '    # Graceful fallback: open installer UI if silent install failed (e.g. locked Program Files)',
    '    Start-Process -FilePath $installerPath',
    '    exit 1',
    '  }',
    '',
    '  Start-Sleep -Milliseconds 400',
    '',
    '  # 3. Resolve updated executable path',
    '  $candidates = @()',
    '  if ($relaunchExe) { $candidates += $relaunchExe }',
    "  if ($installDir) { $candidates += (Join-Path $installDir 'EasyMD.exe') }",
    "  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\\EasyMD\\EasyMD.exe') }",
    "  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles 'EasyMD\\EasyMD.exe') }",
    '  $exeToLaunch = $null',
    '  foreach ($cand in $candidates) {',
    '    if ($cand -and (Test-Path -LiteralPath $cand)) {',
    '      $exeToLaunch = $cand',
    '      break',
    '    }',
    '  }',
    '',
    '  # 4. Ensure Desktop shortcut exists after silent upgrade',
    '  if ($exeToLaunch) {',
    "    $userDesktop = [Environment]::GetFolderPath('Desktop')",
    "    $commonDesktop = [Environment]::GetFolderPath('CommonDesktopDirectory')",
    '    $userLnk = if ($userDesktop) { Join-Path $userDesktop ($shortcutName + \'.lnk\') } else { $null }',
    '    $commonLnk = if ($commonDesktop) { Join-Path $commonDesktop ($shortcutName + \'.lnk\') } else { $null }',
    '    $hasShortcut = ($userLnk -and (Test-Path -LiteralPath $userLnk)) -or ($commonLnk -and (Test-Path -LiteralPath $commonLnk))',
    '    if (-not $hasShortcut -and $userLnk) {',
    '      try {',
    '        $ws = New-Object -ComObject WScript.Shell',
    '        $sc = $ws.CreateShortcut($userLnk)',
    '        $sc.TargetPath = $exeToLaunch',
    '        $sc.WorkingDirectory = Split-Path -Parent $exeToLaunch',
    '        $sc.IconLocation = $exeToLaunch + \',0\'',
    '        $sc.Save()',
    '      } catch {}',
    '    }',
    '',
    '    # 5. Automatically relaunch updated EasyMD',
    '    Start-Process -FilePath $exeToLaunch -WorkingDirectory (Split-Path -Parent $exeToLaunch)',
    '  }',
    '} finally {',
    '  Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue',
    '}',
  ];

  return lines.join('\r\n') + '\r\n';
}

/**
 * Build a detached macOS POSIX shell script that:
 * 1. Waits cleanly for the current EasyMD PID to exit.
 * 2. Mounts `.dmg` (nobrowse, quiet) or extracts `.zip` into a temp directory.
 * 3. Copies the new `.app` bundle via `ditto` and swaps it atomically with rollback protection.
 * 4. Clears macOS quarantine attributes (`xattr -cr`) for unsigned builds.
 * 5. Automatically relaunches the updated `.app` via `open -n` and cleans up temp files.
 */
function buildMacSilentInstallScript({
  pid,
  installerPath,
  targetAppPath,
  strategy = 'mac-dmg-silent',
}) {
  const numericPid = Math.max(0, Math.floor(Number(pid) || 0));
  const safeInstaller = escapePosixSingleQuoted(installerPath);
  const safeTargetApp = escapePosixSingleQuoted(targetAppPath);
  const isZip = strategy === 'mac-zip-silent';

  const extractBlock = isZip
    ? [
        'EXTRACT_DIR="$WORK_DIR/extract"',
        'mkdir -p "$EXTRACT_DIR"',
        'if ! ditto -xk "$INSTALLER" "$EXTRACT_DIR"; then',
        '  open "$INSTALLER"',
        '  exit 1',
        'fi',
        'SRC_APP=$(find "$EXTRACT_DIR" -maxdepth 2 -name "*.app" -type d | head -n 1)',
      ]
    : [
        'MOUNT_DIR="$WORK_DIR/mount"',
        'mkdir -p "$MOUNT_DIR"',
        'if ! hdiutil attach -nobrowse -quiet -mountpoint "$MOUNT_DIR" "$INSTALLER"; then',
        '  open "$INSTALLER"',
        '  exit 1',
        'fi',
        'SRC_APP=$(find "$MOUNT_DIR" -maxdepth 2 -name "*.app" -type d | head -n 1)',
      ];

  const lines = [
    '#!/bin/sh',
    `TARGET_PID=${numericPid}`,
    `INSTALLER='${safeInstaller}'`,
    `TARGET_APP='${safeTargetApp}'`,
    'WORK_DIR=$(mktemp -d "${TMPDIR:-/tmp}/easymd-update-XXXXXX")',
    'MOUNT_DIR=""',
    'cleanup() {',
    '  if [ -n "$MOUNT_DIR" ] && [ -d "$MOUNT_DIR" ]; then',
    '    hdiutil detach "$MOUNT_DIR" -quiet >/dev/null 2>&1 || hdiutil detach "$MOUNT_DIR" -force -quiet >/dev/null 2>&1 || true',
    '  fi',
    '  rm -rf "$WORK_DIR" >/dev/null 2>&1 || true',
    '  rm -f "$0" >/dev/null 2>&1 || true',
    '}',
    'trap cleanup EXIT',
    '',
    '# 1. Wait for current EasyMD process to exit cleanly (up to 30s)',
    'if [ "$TARGET_PID" -gt 0 ]; then',
    '  i=0',
    '  while [ $i -lt 120 ]; do',
    '    if ! kill -0 "$TARGET_PID" 2>/dev/null; then',
    '      break',
    '    fi',
    '    sleep 0.25',
    '    i=$((i + 1))',
    '  done',
    'fi',
    'sleep 0.5',
    '',
    ...extractBlock,
    '',
    'if [ -z "$SRC_APP" ] || [ ! -d "$SRC_APP" ]; then',
    '  open "$INSTALLER"',
    '  exit 1',
    'fi',
    '',
    'STAGE_APP="$WORK_DIR/EasyMD.app"',
    'if ! ditto "$SRC_APP" "$STAGE_APP"; then',
    '  open "$INSTALLER"',
    '  exit 1',
    'fi',
    '',
    'BACKUP_APP="${TARGET_APP}.easymd-backup.$$"',
    'if [ -d "$TARGET_APP" ]; then',
    '  if ! mv "$TARGET_APP" "$BACKUP_APP"; then',
    '    open "$INSTALLER"',
    '    exit 1',
    '  fi',
    'fi',
    '',
    'if ! mv "$STAGE_APP" "$TARGET_APP"; then',
    '  if [ -d "$BACKUP_APP" ]; then',
    '    mv "$BACKUP_APP" "$TARGET_APP" >/dev/null 2>&1 || true',
    '  fi',
    '  open "$INSTALLER"',
    '  exit 1',
    'fi',
    '',
    'rm -rf "$BACKUP_APP" >/dev/null 2>&1 || true',
    'xattr -cr "$TARGET_APP" >/dev/null 2>&1 || true',
    'open -n "$TARGET_APP" >/dev/null 2>&1 || open "$TARGET_APP"',
  ];

  return lines.join('\n') + '\n';
}

/**
 * Verify whether a target path (or its parent directory) is writable by the current user.
 */
function isPathWritable(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  try {
    const parent = path.dirname(targetPath);
    fs.accessSync(parent, fs.constants.W_OK);
    if (fs.existsSync(targetPath)) {
      fs.accessSync(targetPath, fs.constants.W_OK);
    }
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  classifyInstallerStrategy,
  resolveMacAppBundlePath,
  escapePowerShellSingleQuoted,
  escapePosixSingleQuoted,
  buildWindowsSilentInstallScript,
  buildMacSilentInstallScript,
  isPathWritable,
};

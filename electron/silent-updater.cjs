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

const { spawn } = require('node:child_process');

/**
 * Build the official electron-builder NSIS command-line arguments for silent in-place updates.
 * Matches electron-updater's NsisUpdater behavior without spawning powershell.exe (which
 * Windows Defender / 360 / Huorong / Group Policy frequently terminate silently):
 * - `--updated`: tells electron-builder NSIS to run in upgrade mode (waits for old EasyMD.exe
 *   processes to close, reads existing InstallLocation & install scope from Windows Registry,
 *   and preserves user data & desktop shortcuts).
 * - `/S`: standard NSIS silent switch (no wizard dialogs).
 * - `--force-run`: required for assisted installers (`oneClick: false`) so NSIS automatically
 *   relaunches the updated EasyMD.exe as soon as silent replacement completes.
 */
function buildWindowsNsisSilentArgs({
  isSilent = true,
  isForceRunAfter = true,
} = {}) {
  const args = ['--updated'];
  if (isSilent) {
    args.push('/S');
  }
  if (isForceRunAfter) {
    args.push('--force-run');
  }
  return args;
}

/**
 * Spawn a detached child process and wait for Node's `'spawn'` event before resolving.
 * Prevents the caller from quitting the app when spawning fails asynchronously (e.g. EACCES
 * requiring UAC elevation, ENOENT, or antivirus blocking).
 */
function spawnDetachedVerified(command, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let child;
    try {
      child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        ...options,
      });
    } catch (err) {
      reject(err);
      return;
    }

    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      try {
        child.unref();
      } catch {
        // ignore unref errors
      }
      resolve(child);
    });
  });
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
 * Probe whether a directory truly allows creating/deleting files by the current user.
 * Unlike `fs.accessSync(dir, W_OK)`, a real create+unlink probe accurately detects Windows
 * NTFS ACL restrictions (such as `C:\Program Files\EasyMD` without UAC elevation).
 */
function canCreateFileInDirectory(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') return false;
  const probeFile = path.join(
    dirPath,
    `.easymd-write-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  try {
    fs.writeFileSync(probeFile, '');
    fs.unlinkSync(probeFile);
    return true;
  } catch {
    try {
      if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    } catch {
      // ignore cleanup errors
    }
    return false;
  }
}

/**
 * Verify whether a target path (directory or .app bundle) is writable by the current user.
 * - For an existing directory (e.g. Windows `installDir` or macOS `.app`): verifies real write
 *   capability inside the directory (and its parent when checking `.app` atomic swap).
 */
function isPathWritable(targetPath, { requireParentWritable = false } = {}) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  try {
    const parent = path.dirname(targetPath);
    if (requireParentWritable) {
      fs.accessSync(parent, fs.constants.W_OK);
      if (!canCreateFileInDirectory(parent)) return false;
    }
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      fs.accessSync(targetPath, fs.constants.W_OK);
      if (stat.isDirectory()) {
        return canCreateFileInDirectory(targetPath);
      }
      return canCreateFileInDirectory(parent);
    }
    fs.accessSync(parent, fs.constants.W_OK);
    return canCreateFileInDirectory(parent);
  } catch {
    return false;
  }
}

module.exports = {
  classifyInstallerStrategy,
  resolveMacAppBundlePath,
  escapePowerShellSingleQuoted,
  escapePosixSingleQuoted,
  buildWindowsNsisSilentArgs,
  spawnDetachedVerified,
  buildMacSilentInstallScript,
  canCreateFileInDirectory,
  isPathWritable,
};

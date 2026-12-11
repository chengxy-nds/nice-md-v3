/**
 * electron-builder afterPack hook:
 * 1. Trims unused Chromium locale .pak files on Windows/Linux (electronLanguages
 *    in electron-builder only filters macOS .lproj bundles, leaving ~50 unused
 *    .pak files inside resources/locales on Windows).
 * 2. Re-applies a clean free ad-hoc signature (`codesign --force --deep --sign -`)
 *    on macOS after electronLanguages prunes `.lproj` bundles, preventing Apple
 *    Silicon Gatekeeper from rejecting the bundle as "damaged" due to an
 *    invalidated upstream Electron signature.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const KEEP_WINDOWS_LOCALES = new Set(['zh-cn.pak', 'en-us.pak']);

function pruneElectronLocales(appOutDir) {
  if (!appOutDir || !fs.existsSync(appOutDir)) {
    return { removed: 0, kept: 0, savedBytes: 0 };
  }

  const localesDir = path.join(appOutDir, 'locales');
  if (!fs.existsSync(localesDir) || !fs.statSync(localesDir).isDirectory()) {
    return { removed: 0, kept: 0, savedBytes: 0 };
  }

  let removed = 0;
  let kept = 0;
  let savedBytes = 0;

  for (const entry of fs.readdirSync(localesDir)) {
    if (!entry.toLowerCase().endsWith('.pak')) continue;
    const fullPath = path.join(localesDir, entry);
    if (KEEP_WINDOWS_LOCALES.has(entry.toLowerCase())) {
      kept += 1;
      continue;
    }
    try {
      const stat = fs.statSync(fullPath);
      if (stat.isFile()) {
        fs.unlinkSync(fullPath);
        removed += 1;
        savedBytes += stat.size;
      }
    } catch {
      // Non-fatal: skip locked or already-removed files
    }
  }

  return { removed, kept, savedBytes };
}

function adHocSignMacApp(
  context,
  { platform = process.platform, execFileSyncImpl = execFileSync } = {}
) {
  const targetPlatform = context && context.electronPlatformName;
  if (platform !== 'darwin' || targetPlatform !== 'darwin') {
    return { signed: false, reason: 'non-darwin' };
  }

  const appOutDir = context && context.appOutDir;
  const productFilename =
    (context &&
      context.packager &&
      context.packager.appInfo &&
      context.packager.appInfo.productFilename) ||
    'EasyMD';
  if (!appOutDir) {
    return { signed: false, reason: 'missing-appOutDir' };
  }

  const appBundlePath = path.join(appOutDir, `${productFilename}.app`);
  if (!fs.existsSync(appBundlePath)) {
    return { signed: false, reason: 'missing-app-bundle', appBundlePath };
  }

  // Strip any transient extended attributes before ad-hoc signing
  try {
    execFileSyncImpl('xattr', ['-cr', appBundlePath], { stdio: 'inherit' });
  } catch {
    // Non-fatal if xattr has nothing to clear
  }

  // Re-sign the entire .app bundle with a free local ad-hoc signature so Apple
  // Silicon macOS never rejects the bundle as "damaged" after .lproj pruning.
  execFileSyncImpl('codesign', ['--force', '--deep', '--sign', '-', appBundlePath], {
    stdio: 'inherit',
  });
  execFileSyncImpl('codesign', ['--verify', '--deep', '--strict', appBundlePath], {
    stdio: 'inherit',
  });

  console.log(`[desktop-after-pack] Applied and verified free ad-hoc signature on ${appBundlePath}`);
  return { signed: true, appBundlePath };
}

async function afterPack(context) {
  const appOutDir = context && context.appOutDir;
  const result = pruneElectronLocales(appOutDir);
  if (result.removed > 0) {
    const savedMb = (result.savedBytes / (1024 * 1024)).toFixed(2);
    console.log(
      `[desktop-after-pack] Pruned ${result.removed} unused Chromium locale .pak files (kept ${result.kept}, saved ${savedMb} MB)`
    );
  }

  adHocSignMacApp(context);
}

afterPack.pruneElectronLocales = pruneElectronLocales;
afterPack.adHocSignMacApp = adHocSignMacApp;
afterPack.KEEP_WINDOWS_LOCALES = KEEP_WINDOWS_LOCALES;

module.exports = afterPack;

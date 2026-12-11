/**
 * electron-builder afterPack hook:
 * Trims unused Chromium locale .pak files on Windows/Linux (electronLanguages
 * in electron-builder only filters macOS .lproj bundles, leaving ~50 unused
 * .pak files inside resources/locales on Windows).
 *
 * Keeps Simplified Chinese (zh-CN) and English (en-US) only — zero impact on
 * EasyMD functionality while saving ~25–30 MB unpacked (~8–10 MB compressed).
 */
const fs = require('node:fs');
const path = require('node:path');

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

async function afterPack(context) {
  const appOutDir = context && context.appOutDir;
  const result = pruneElectronLocales(appOutDir);
  if (result.removed > 0) {
    const savedMb = (result.savedBytes / (1024 * 1024)).toFixed(2);
    console.log(
      `[desktop-after-pack] Pruned ${result.removed} unused Chromium locale .pak files (kept ${result.kept}, saved ${savedMb} MB)`
    );
  }
}

afterPack.pruneElectronLocales = pruneElectronLocales;
afterPack.KEEP_WINDOWS_LOCALES = KEEP_WINDOWS_LOCALES;

module.exports = afterPack;

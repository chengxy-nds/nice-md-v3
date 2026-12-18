const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

// Keep electron/publish-adapters.cjs in sync with extension/publish-adapters.js
require('./sync-adapters.cjs');
const { generateExtensionIcons } = require('./generate-desktop-icons.cjs');

/**
 * Chrome MV3 manifest `version` only allows 1-4 dot-separated non-negative integers.
 */
function normalizeChromeVersion(raw, fallback = '1.3.0') {
  const cleaned = String(raw || '').trim().replace(/^v/i, '').split('-')[0].split('+')[0];
  const parts = cleaned.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length >= 1 && parts.length <= 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 65535)) {
    return parts.join('.');
  }
  return fallback;
}

function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {
    version: process.env.EXTENSION_VERSION || '',
    withApp: process.env.EXTENSION_WITH_APP === '1',
    skipIcons: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--with-app') {
      opts.withApp = true;
    } else if (arg === '--skip-icons') {
      opts.skipIcons = true;
    } else if (arg === '--version' && argv[i + 1]) {
      opts.version = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--version=')) {
      opts.version = arg.slice('--version='.length);
    }
  }
  return opts;
}

function shouldSkipAppEntry(relPath, fileName) {
  if (fileName.startsWith('.') || fileName.endsWith('.map')) return true;
  const normalized = relPath.replace(/\\/g, '/').toLowerCase();
  if (
    normalized === 'assets/aistudio' ||
    normalized.startsWith('assets/aistudio/') ||
    normalized === 'test' ||
    normalized.startsWith('test/') ||
    normalized === 'test.html' ||
    normalized === 'images/demo-banner.png'
  ) {
    return true;
  }
  return false;
}

async function packageExtension(customOptions = {}) {
  const cli = parseCliArgs();
  const options = { ...cli, ...customOptions };

  const rootDir = path.resolve(__dirname, '..');
  const extensionDir = path.resolve(options.extensionDir || path.join(rootDir, 'extension'));
  const distExtensionDir = path.resolve(options.outputDir || path.join(rootDir, 'dist_extension'));
  const webDistDir = path.resolve(options.webDistDir || path.join(rootDir, 'dist'));

  fs.mkdirSync(distExtensionDir, { recursive: true });

  // Regenerate crisp obsidian EasyMD icons matching web & desktop builds
  if (!options.skipIcons) {
    generateExtensionIcons({ iconsDir: path.join(extensionDir, 'icons') });
  }

  const manifestPath = path.join(extensionDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const fallbackVersion = manifest.version || '1.3.0';
  const resolvedVersion = normalizeChromeVersion(options.version || fallbackVersion, fallbackVersion);
  const zipFileName = `EasyMD-${resolvedVersion}-chrome-extension.zip`;
  const outputDistPath = path.join(distExtensionDir, zipFileName);

  // Clean stale extension zip archives in dist_extension so release uploads stay clean
  for (const file of fs.readdirSync(distExtensionDir)) {
    if (file.endsWith('.zip')) {
      fs.rmSync(path.join(distExtensionDir, file), { force: true });
    }
  }

  const zip = new JSZip();

  function addExtensionDir(currentDir, currentZip, relBase = '') {
    const files = fs.readdirSync(currentDir);
    for (const file of files) {
      if (file.endsWith('.zip') || file.endsWith('.crx') || file.endsWith('.pem') || file.startsWith('.')) {
        continue;
      }
      const filePath = path.join(currentDir, file);
      const relPath = relBase ? `${relBase}/${file}` : file;
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        // Avoid stale local extension/app folder colliding with fresh dist/
        if (relPath === 'app' && options.withApp) continue;
        const folderZip = currentZip.folder(file);
        addExtensionDir(filePath, folderZip, relPath);
      } else if (relPath === 'manifest.json') {
        const syncedManifest = { ...manifest, version: resolvedVersion };
        currentZip.file(file, JSON.stringify(syncedManifest, null, 2) + '\n');
      } else {
        currentZip.file(file, fs.readFileSync(filePath));
      }
    }
  }

  function addEmbeddedAppDir(currentDir, currentZip, relBase = '') {
    const files = fs.readdirSync(currentDir);
    for (const file of files) {
      const relPath = relBase ? `${relBase}/${file}` : file;
      if (shouldSkipAppEntry(relPath, file)) continue;
      const filePath = path.join(currentDir, file);
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        const folderZip = currentZip.folder(file);
        addEmbeddedAppDir(filePath, folderZip, relPath);
      } else {
        currentZip.file(file, fs.readFileSync(filePath));
      }
    }
  }

  console.log(`[package-extension] Packaging extension v${resolvedVersion} from ${extensionDir}...`);
  addExtensionDir(extensionDir, zip);

  let embeddedAppBundled = false;
  if (options.withApp) {
    const builtIndex = path.join(webDistDir, 'index.html');
    if (!fs.existsSync(builtIndex)) {
      throw new Error(`Embedded app requested (--with-app) but ${builtIndex} does not exist. Run EXTENSION_BUILD=1 npx vite build first.`);
    }
    const appFolder = zip.folder('app');
    addEmbeddedAppDir(webDistDir, appFolder);
    embeddedAppBundled = true;
    console.log(`[package-extension] Bundled full EasyMD workspace from ${webDistDir} -> app/`);
  }

  const content = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.writeFileSync(outputDistPath, content);
  console.log(`[package-extension] Built ${outputDistPath} (${(content.length / 1024 / 1024).toFixed(2)} MB)`);

  return {
    version: resolvedVersion,
    zipFileName,
    outputDistPath,
    size: content.length,
    embeddedAppBundled,
  };
}

if (require.main === module) {
  packageExtension().catch((err) => {
    console.error('[package-extension] Error:', err);
    process.exit(1);
  });
}

module.exports = {
  packageExtension,
  normalizeChromeVersion,
  parseCliArgs,
};

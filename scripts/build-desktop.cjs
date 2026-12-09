/**
 * EasyMD Cross-Platform Desktop Installer Builder (macOS Free Unsigned & Windows)
 *
 * Usage:
 *   node scripts/build-desktop.cjs win              # Windows NSIS installer + Portable .exe
 *   node scripts/build-desktop.cjs win-portable     # Windows Portable .exe only
 *   node scripts/build-desktop.cjs win-dir          # Windows unpacked directory
 *   node scripts/build-desktop.cjs mac              # macOS Apple Silicon (arm64) + Intel (x64) .dmg & .zip (FREE, no Apple Dev fee)
 *   node scripts/build-desktop.cjs mac-arm64        # macOS Apple Silicon (M1/M2/M3/M4) only
 *   node scripts/build-desktop.cjs mac-x64          # macOS Intel only
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ELECTRON_VERSION = '35.1.5';
const ELECTRON_BUILDER_VERSION = '26.0.12';

const VALID_MODES = new Set([
  'win',
  'win-portable',
  'win-dir',
  'mac',
  'mac-arm64',
  'mac-x64',
]);

function runStep(cmd, args, extraEnv = {}) {
  const isWin = process.platform === 'win32';
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function hasLocalPackage(pkgName) {
  return fs.existsSync(path.join(ROOT, 'node_modules', pkgName, 'package.json'));
}

function ensureElectronToolchain() {
  const missing = [];
  if (!hasLocalPackage('electron')) missing.push(`electron@${ELECTRON_VERSION}`);
  if (!hasLocalPackage('electron-builder')) missing.push(`electron-builder@${ELECTRON_BUILDER_VERSION}`);

  if (missing.length > 0) {
    console.log(`\n[desktop-build] Installing desktop packaging toolchain (--no-save): ${missing.join(', ')}\n`);
    runStep('npm', ['install', '--no-save', ...missing]);
  }
}

function ensureIcons() {
  const icoPath = path.join(ROOT, 'build', 'icon.ico');
  const icnsPath = path.join(ROOT, 'build', 'icon.icns');
  if (!fs.existsSync(icoPath) || !fs.existsSync(icnsPath)) {
    console.log('[desktop-build] Generating Windows .ico and macOS .icns icons...');
    runStep(process.execPath, [path.join(ROOT, 'scripts', 'generate-desktop-icons.cjs')]);
  }
}

function resolveBuilderBatches(mode) {
  switch (mode) {
    case 'win':
      return [['--win', 'nsis', 'portable', '--x64']];
    case 'win-portable':
      return [['--win', 'portable', '--x64']];
    case 'win-dir':
      return [['--win', '--dir', '--x64']];
    case 'mac':
      // Run arm64 and x64 sequentially so DMG hdiutil mounts never collide on /Volumes
      return [
        ['--mac', 'dmg', 'zip', '--arm64'],
        ['--mac', 'dmg', 'zip', '--x64'],
      ];
    case 'mac-arm64':
      return [['--mac', 'dmg', 'zip', '--arm64']];
    case 'mac-x64':
      return [['--mac', 'dmg', 'zip', '--x64']];
    default:
      throw new Error(`Unsupported target mode: ${mode}`);
  }
}

function main() {
  const mode = (process.argv[2] || (process.platform === 'darwin' ? 'mac' : 'win')).trim();
  if (!VALID_MODES.has(mode)) {
    console.error(`[desktop-build] Invalid mode "${mode}". Allowed: ${Array.from(VALID_MODES).join(', ')}`);
    process.exit(1);
  }

  const isMacTarget = mode.startsWith('mac');
  if (isMacTarget && process.platform !== 'darwin') {
    console.error('\n[desktop-build] 提示：生成 macOS .dmg 安装包需要在 macOS 环境下运行（或直接使用仓库内的 GitHub Actions 免费云端构建 `.github/workflows/build-desktop.yml`）。\n');
    process.exit(1);
  }

  // 1. Sync publish adapters so Electron & Chrome extension stay 100% in sync
  runStep(process.execPath, [path.join(ROOT, 'scripts', 'sync-adapters.cjs')]);

  // 2. Ensure Windows .ico and macOS .icns exist
  ensureIcons();

  // 3. Build Vite production bundle for desktop
  console.log('\n[desktop-build] Building frontend bundle (ELECTRON_BUILD=1)...\n');
  runStep('npx', ['vite', 'build'], { ELECTRON_BUILD: '1' });

  // 4. Ensure Electron + electron-builder are installed locally (without dirtying package.json)
  ensureElectronToolchain();

  // 5. Run electron-builder (free unsigned / ad-hoc mode on macOS)
  const batches = resolveBuilderBatches(mode);
  const builderEnv = {
    // Disable paid code-signing auto-discovery so macOS builds cleanly for FREE
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
    ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES: 'true',
  };

  for (const builderArgs of batches) {
    console.log(`\n[desktop-build] Packaging EasyMD (${mode}: ${builderArgs.join(' ')})...\n`);
    runStep('npx', ['electron-builder', ...builderArgs, '--publish', 'never'], builderEnv);
  }

  console.log('\n✅ 打包完成！安装包已输出至 dist_electron/ 目录。');
  if (isMacTarget) {
    console.log('💡 Mac 免费版（未购买苹果开发者签名）首次打开如提示“已损坏”或“无法验证开发者”：');
    console.log('   将 EasyMD 拖入「应用程序」后，在终端执行一行命令即可正常打开：');
    console.log('   xattr -cr /Applications/EasyMD.app\n');
  }
}

if (require.main === module) {
  main();
}

module.exports = { resolveBuilderBatches, VALID_MODES };

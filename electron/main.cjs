const { app, BrowserWindow, Menu, Tray, nativeImage, dialog, shell, ipcMain, session, safeStorage, nativeTheme, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { setupWebRequestRules, openLoginWindow, checkAllLogins } = require('./desktop-bridge.cjs');
const { startLocalServer, DEFAULT_DESKTOP_PORT } = require('./local-server.cjs');
const {
  classifyInstallerStrategy,
  resolveMacAppBundlePath,
  buildWindowsNsisSilentArgs,
  spawnDetachedVerified,
  buildMacSilentInstallScript,
  isPathWritable,
} = require('./silent-updater.cjs');
const {
  buildUpdateDownloadCandidates,
  openFastestDownloadResponse,
  verifyFileSha256,
} = require('./update-mirrors.cjs');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const isMac = process.platform === 'darwin';
const TITLEBAR_HEIGHT = 36;

function getTitleBarOverlayTheme(isDark, darkStyle = 'graphite') {
  const darkColor = darkStyle === 'idea' ? '#2b2d30' : '#21211f';
  const darkSymbol = darkStyle === 'idea' ? '#cfd2d8' : '#d6d4ce';
  return {
    color: isDark ? darkColor : '#faf9f6',
    symbolColor: isDark ? darkSymbol : '#3f3f46',
    height: TITLEBAR_HEIGHT,
  };
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let desktopPrefs = { closeToTray: true };
let localServerInstance = null;
let proxySharedPromise = null;
let activeUpdateDownload = null;
let isInstallingUpdate = false;

function loadProxyShared() {
  if (!proxySharedPromise) {
    const sharedPath = path.resolve(__dirname, '../api/lib/proxy-shared.js');
    proxySharedPromise = import(pathToFileURL(sharedPath).href);
  }
  return proxySharedPromise;
}

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveAppIconPath() {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(__dirname, '../public/logo.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function getDesktopConfigPath() {
  return path.join(app.getPath('userData'), 'easymd-desktop-config.json');
}

function getDesktopPrefsPath() {
  return path.join(app.getPath('userData'), 'easymd-desktop-prefs.json');
}

function readJsonFileSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonFileAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadDesktopPrefs() {
  const saved = readJsonFileSafe(getDesktopPrefsPath(), {});
  desktopPrefs = {
    closeToTray: saved.closeToTray !== false,
  };
  return desktopPrefs;
}

function saveDesktopPrefs(next) {
  desktopPrefs = {
    ...desktopPrefs,
    closeToTray: next?.closeToTray !== false,
  };
  try {
    writeJsonFileAtomic(getDesktopPrefsPath(), desktopPrefs);
  } catch {
    // ignore disk errors
  }
  return desktopPrefs;
}

function resolveInsideFolder(rootDir, relativePath) {
  if (!rootDir || !relativePath || typeof relativePath !== 'string') return null;
  if (relativePath.includes('\0')) return null;
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '.' || s === '..')) return null;
  const base = path.resolve(rootDir);
  const full = path.resolve(base, ...segments);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

function scanMarkdownFilesInFolder(rootDir, currentDir = rootDir, depth = 0, out = []) {
  if (depth > 3 || out.length >= 500) return out;
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= 500) break;
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      scanMarkdownFilesInFolder(rootDir, full, depth + 1, out);
    } else if (entry.isFile() && /\.(md|markdown)$/i.test(entry.name)) {
      try {
        const stat = fs.statSync(full);
        if (stat.size <= 5 * 1024 * 1024) {
          out.push({
            relativePath: path.relative(rootDir, full).replace(/\\/g, '/'),
            content: fs.readFileSync(full, 'utf8'),
            updatedAt: stat.mtimeMs || Date.now(),
          });
        }
      } catch {
        // skip unreadable file
      }
    }
  }
  return out;
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow().catch(() => {});
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function quitApplication() {
  isQuitting = true;
  app.quit();
}

function createTray() {
  if (tray) return tray;
  const iconPath = resolveAppIconPath();
  if (!iconPath) return null;
  try {
    const rawIcon = nativeImage.createFromPath(iconPath);
    if (rawIcon.isEmpty()) return null;
    const iconSize = isMac ? 18 : 16;
    const trayIcon = rawIcon.resize({ width: iconSize, height: iconSize, quality: 'best' });
    tray = new Tray(trayIcon);
    tray.setToolTip('EasyMD');
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示 EasyMD',
        click: () => showMainWindow(),
      },
      { type: 'separator' },
      {
        label: '退出 EasyMD',
        click: () => quitApplication(),
      },
    ]);
    tray.setContextMenu(contextMenu);
    if (!isMac) {
      tray.on('click', () => showMainWindow());
    }
    tray.on('double-click', () => showMainWindow());
    return tray;
  } catch {
    return null;
  }
}

function normalizeRepoSlug(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();
  if (!text) return '';
  text = text.replace(/^git\+/, '').replace(/\.git$/i, '');
  text = text.replace(/^https?:\/\/github\.com\//i, '').replace(/^git@github\.com:/i, '');
  const parts = text.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const slug = `${parts[0]}/${parts[1]}`;
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug) ? slug : '';
}

function resolvePackagedRepositorySlug() {
  if (process.env.GITHUB_REPOSITORY) {
    const envSlug = normalizeRepoSlug(process.env.GITHUB_REPOSITORY);
    if (envSlug) return envSlug;
  }
  try {
    const pkgPath = path.join(__dirname, '../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const rawRepo = typeof pkg?.repository === 'string' ? pkg.repository : pkg?.repository?.url;
    return normalizeRepoSlug(rawRepo || '');
  } catch {
    return '';
  }
}

/**
 * Native desktop fetch using Electron's Chromium network stack + cookies.
 * Always validates against SSRF/local-network rules before sending any request.
 */
async function fetchHtmlViaElectronNet(rawUrl) {
  const shared = await loadProxyShared();
  const check = shared.validateExternalFetchUrl(rawUrl);
  if (!check.ok) {
    return { success: false, error: check.error };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await net.fetch(check.url.href, {
      method: 'GET',
      credentials: 'include',
      headers: shared.buildArticleFetchHeaders(check.url, 'html'),
      signal: controller.signal,
    });
    const finalCheck = shared.validateExternalFetchUrl(res.url || check.url.href);
    if (!finalCheck.ok) {
      return { success: false, error: `已拦截不安全的重定向目标：${finalCheck.error}` };
    }
    const html = await res.text();
    return {
      success: res.ok,
      html,
      finalUrl: res.url || check.url.href,
      error: res.ok ? undefined : `目标页面返回 HTTP ${res.status}`,
    };
  } catch (e) {
    return { success: false, error: e?.message || '页面请求失败' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Build native macOS & Windows application menu so Cmd/Ctrl+C/V/X/A/Z/Q/W
 * and standard macOS Edit/Window shortcuts work seamlessly.
 */
function buildApplicationMenu() {
  if (!isMac) {
    // Windows/Linux use the integrated custom single-row titlebar menu.
    // Clearing the legacy native menu prevents the double-bar / Alt flash.
    Menu.setApplicationMenu(null);
    return;
  }
  const template = [
    ...(isMac
      ? [
          {
            label: app.name || 'EasyMD',
            submenu: [
              { role: 'about', label: '关于 EasyMD' },
              { type: 'separator' },
              { role: 'services', label: '服务' },
              { type: 'separator' },
              { role: 'hide', label: '隐藏 EasyMD' },
              { role: 'hideOthers', label: '隐藏其他' },
              { role: 'unhide', label: '全部显示' },
              { type: 'separator' },
              { label: '退出 EasyMD', accelerator: 'CmdOrCtrl+Q', click: () => quitApplication() },
            ],
          },
        ]
      : []),
    {
      label: '文件',
      submenu: [
        isMac
          ? { role: 'close', label: '隐藏窗口' }
          : { label: '隐藏到托盘', accelerator: 'Ctrl+W', click: () => mainWindow?.hide() },
        ...(isMac ? [] : [{ type: 'separator' }, { label: '退出 EasyMD', accelerator: 'Ctrl+Q', click: () => quitApplication() }]),
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        ...(isMac
          ? [
              { role: 'pasteAndMatchStyle', label: '粘贴并匹配样式' },
              { role: 'delete', label: '删除' },
              { role: 'selectAll', label: '全选' },
            ]
          : [
              { role: 'delete', label: '删除' },
              { type: 'separator' },
              { role: 'selectAll', label: '全选' },
            ]),
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'forceReload', label: '强制重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '切换全屏' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front', label: '前置全部窗口' },
            ]
          : [{ role: 'close', label: '关闭窗口' }]),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function ensurePackagedLocalServer() {
  if (localServerInstance) return localServerInstance;
  const distDir = path.join(__dirname, '../dist');
  const envDirs = [app.getPath('userData'), path.join(__dirname, '..')];
  localServerInstance = await startLocalServer({
    distDir,
    preferredPort: DEFAULT_DESKTOP_PORT,
    envDirs,
    desktopHtmlFetcher: fetchHtmlViaElectronNet,
  });
  return localServerInstance;
}

async function createWindow() {
  const isInitialDark = nativeTheme.shouldUseDarkColors;
  const initialOverlay = getTitleBarOverlayTheme(isInitialDark);
  const initialBg = initialOverlay.color;

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    title: 'EasyMD',
    icon: isMac ? undefined : resolveAppIconPath(),
    backgroundColor: initialBg,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: 11 } }
      : {
          titleBarOverlay: initialOverlay,
          autoHideMenuBar: true,
        }),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  if (!isMac && typeof mainWindow.setMenuBarVisibility === 'function') {
    mainWindow.setMenuBarVisibility(false);
  }

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Hide to background / tray when user clicks close button unless explicitly quitting
  mainWindow.on('close', (event) => {
    if (!isQuitting && desktopPrefs.closeToTray !== false) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // Open external links strictly over http/https in user's default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Block accidental navigation when a local file (e.g. .md) is dropped onto the window
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const currentUrl = mainWindow?.webContents?.getURL() || '';
    if (!targetUrl || targetUrl.startsWith('file://')) {
      event.preventDefault();
      return;
    }
    try {
      const targetOrigin = new URL(targetUrl).origin;
      const currentOrigin = currentUrl ? new URL(currentUrl).origin : '';
      if (currentOrigin && targetOrigin !== currentOrigin) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  if (isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
    await mainWindow.loadURL(devUrl);
  } else {
    const srv = await ensurePackagedLocalServer();
    await mainWindow.loadURL(`${srv.origin}/`);
  }
}

app.setName('EasyMD');

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

app.on('second-instance', () => {
  showMainWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  loadDesktopPrefs();
  buildApplicationMenu();
  createTray();
  setupWebRequestRules();

  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#1c1c1a' : '#faf9f6');
    }
  });

  // IPC Handlers
  ipcMain.handle('nicemd-check-logins', async (event, payload) => {
    const isObj = payload && !Array.isArray(payload);
    const platforms = isObj ? payload.platforms : payload;
    const requestId = isObj ? payload.requestId : null;
    return await checkAllLogins(platforms, {
      concurrency: 6,
      timeoutMs: 5000,
      onProgress: ({ id, status, completed, total }) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send('nicemd-login-progress', {
            requestId,
            id,
            status,
            completed,
            total,
          });
        }
      },
    });
  });

  ipcMain.handle('nicemd-open-login-window', async (event, { url, platformId } = {}) => {
    if (!isSafeHttpUrl(url)) {
      return { success: false, error: '仅支持打开 http/https 平台登录页' };
    }
    openLoginWindow(mainWindow, { url, platformId });
    return { success: true };
  });

  ipcMain.handle('nicemd-get-app-info', () => {
    return {
      version: app.getVersion() || '1.0.0',
      platform: process.platform,
      arch: process.arch,
      repository: resolvePackagedRepositorySlug(),
    };
  });

  ipcMain.handle('nicemd-open-external', async (event, rawUrl) => {
    if (!isSafeHttpUrl(rawUrl)) {
      return { success: false, error: '仅支持打开 http/https 链接' };
    }
    try {
      await shell.openExternal(rawUrl.trim());
      return { success: true };
    } catch (e) {
      return { success: false, error: e?.message || '无法打开外部链接' };
    }
  });

  function sendUpdateDownloadProgress(payload) {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
      mainWindow.webContents.send('nicemd-update-download-progress', payload);
    }
  }

  function sanitizeInstallerFileName(rawName, fallbackUrl = '') {
    let base = typeof rawName === 'string' ? rawName.trim() : '';
    if (!base && fallbackUrl) {
      try {
        const u = new URL(fallbackUrl);
        base = decodeURIComponent(path.basename(u.pathname || ''));
      } catch {
        base = '';
      }
    }
    base = path.basename(base).replace(/[\\/:*?"<>|\0]+/g, '_').trim();
    if (!base || base === '.' || base === '..') {
      return 'EasyMD-Installer';
    }
    return base;
  }

  function resolveInsideDownloads(targetPath) {
    if (!targetPath || typeof targetPath !== 'string') return null;
    const downloadsDir = path.resolve(app.getPath('downloads'));
    const resolved = path.resolve(targetPath);
    if (resolved !== downloadsDir && !resolved.startsWith(downloadsDir + path.sep)) {
      return null;
    }
    return resolved;
  }

  ipcMain.handle('nicemd-download-update', async (event, payload = {}) => {
    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const version = typeof payload?.version === 'string' ? payload.version.trim() : '';
    const expectedSha256 = typeof payload?.sha256 === 'string' ? payload.sha256.trim() : '';
    const fileName = sanitizeInstallerFileName(payload?.fileName, rawUrl);

    let shared;
    try {
      shared = await loadProxyShared();
    } catch (e) {
      return { success: false, error: e?.message || '安全校验模块加载失败' };
    }

    const urlCheck = shared.validateExternalFetchUrl(rawUrl);
    if (!urlCheck.ok) {
      return { success: false, error: urlCheck.error || '下载地址不合法' };
    }

    // Cancel any existing in-flight download before starting a fresh one
    if (activeUpdateDownload?.controller) {
      try {
        activeUpdateDownload.controller.abort();
      } catch {
        // ignore
      }
      activeUpdateDownload = null;
    }

    const downloadsDir = app.getPath('downloads');
    fs.mkdirSync(downloadsDir, { recursive: true });
    const finalPath = path.join(downloadsDir, fileName);
    const partPath = `${finalPath}.${Date.now()}.part`;
    const controller = new AbortController();
    const downloadSession = { controller, partPath, finalPath, canceled: false };
    activeUpdateDownload = downloadSession;

    sendUpdateDownloadProgress({
      state: 'downloading',
      percent: 0,
      receivedBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      fileName,
      filePath: '',
      version,
    });

    let writeStream = null;
    try {
      const candidates = buildUpdateDownloadCandidates(urlCheck.url.href);
      const { response: res } = await openFastestDownloadResponse({
        candidates,
        fetchImpl: (target, init) => net.fetch(target, init),
        validateUrl: (u) => shared.validateExternalFetchUrl(u),
        signal: controller.signal,
      });

      const totalBytes = Number(res.headers.get('content-length') || '0') || 0;
      let receivedBytes = 0;
      let lastTickTime = Date.now();
      let lastTickBytes = 0;
      let lastEmitTime = 0;

      writeStream = fs.createWriteStream(partPath);
      const reader = res.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (downloadSession.canceled) {
          throw new Error('DOWNLOAD_CANCELED');
        }
        const chunk = Buffer.from(value);
        receivedBytes += chunk.length;
        if (!writeStream.write(chunk)) {
          await new Promise((resolve, reject) => {
            writeStream.once('drain', resolve);
            writeStream.once('error', reject);
          });
        }

        const now = Date.now();
        if (now - lastEmitTime >= 110) {
          const dtSec = Math.max(0.1, (now - lastTickTime) / 1000);
          const bytesPerSecond = Math.round((receivedBytes - lastTickBytes) / dtSec);
          const percent = totalBytes > 0
            ? Math.max(0, Math.min(99, Math.round((receivedBytes / totalBytes) * 100)))
            : 0;
          sendUpdateDownloadProgress({
            state: 'downloading',
            percent,
            receivedBytes,
            totalBytes,
            bytesPerSecond,
            fileName,
            filePath: '',
            version,
          });
          lastEmitTime = now;
          if (now - lastTickTime >= 500) {
            lastTickTime = now;
            lastTickBytes = receivedBytes;
          }
        }
      }

      await new Promise((resolve, reject) => {
        writeStream.end((err) => (err ? reject(err) : resolve()));
      });
      writeStream = null;

      if (expectedSha256) {
        const check = verifyFileSha256(partPath, expectedSha256);
        if (!check.skipped && !check.verified) {
          throw new Error('安装包完整性校验未通过（SHA-256 不匹配），请重试');
        }
      }

      if (fs.existsSync(finalPath)) {
        try {
          fs.unlinkSync(finalPath);
        } catch {
          // If locked, create a uniquely suffixed filename
        }
      }
      let targetPath = finalPath;
      try {
        fs.renameSync(partPath, targetPath);
      } catch {
        const ext = path.extname(fileName);
        const stem = path.basename(fileName, ext);
        targetPath = path.join(downloadsDir, `${stem}-${Date.now()}${ext}`);
        fs.renameSync(partPath, targetPath);
      }

      if (activeUpdateDownload === downloadSession) {
        activeUpdateDownload = null;
      }

      sendUpdateDownloadProgress({
        state: 'completed',
        percent: 100,
        receivedBytes,
        totalBytes: totalBytes || receivedBytes,
        bytesPerSecond: 0,
        fileName: path.basename(targetPath),
        filePath: targetPath,
        version,
      });

      return { success: true, filePath: targetPath, fileName: path.basename(targetPath) };
    } catch (err) {
      if (writeStream) {
        try {
          writeStream.destroy();
        } catch {
          // ignore
        }
      }
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {
        // ignore
      }
      if (activeUpdateDownload === downloadSession) {
        activeUpdateDownload = null;
      }

      if (downloadSession.canceled || err?.name === 'AbortError' || err?.message === 'DOWNLOAD_CANCELED') {
        sendUpdateDownloadProgress({
          state: 'canceled',
          percent: 0,
          receivedBytes: 0,
          totalBytes: 0,
          bytesPerSecond: 0,
          fileName,
          filePath: '',
          version,
        });
        return { success: false, canceled: true };
      }

      const errorMsg = err?.message || '安装包下载失败';
      sendUpdateDownloadProgress({
        state: 'error',
        percent: 0,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        fileName,
        filePath: '',
        version,
        error: errorMsg,
      });
      return { success: false, error: errorMsg };
    }
  });

  ipcMain.handle('nicemd-cancel-update-download', () => {
    if (activeUpdateDownload) {
      activeUpdateDownload.canceled = true;
      try {
        activeUpdateDownload.controller.abort();
      } catch {
        // ignore
      }
      return { success: true };
    }
    return { success: false };
  });

  ipcMain.handle('nicemd-open-downloaded-installer', async (event, filePath) => {
    const safePath = resolveInsideDownloads(filePath);
    if (!safePath || !fs.existsSync(safePath)) {
      return { success: false, error: '未找到已下载的安装包' };
    }
    const errStr = await shell.openPath(safePath);
    return errStr ? { success: false, error: errStr } : { success: true };
  });

  ipcMain.handle('nicemd-install-downloaded-update', async (event, payload) => {
    const rawPath = typeof payload === 'string' ? payload : payload?.filePath;
    const version = typeof payload === 'object' && typeof payload?.version === 'string' ? payload.version.trim() : '';
    const safePath = resolveInsideDownloads(rawPath);
    if (!safePath || !fs.existsSync(safePath)) {
      return { success: false, error: '未找到已下载的安装包' };
    }
    if (isInstallingUpdate) {
      return { success: true, mode: 'silent' };
    }

    const fileName = path.basename(safePath);
    const strategy = classifyInstallerStrategy(safePath, process.platform);

    const openManuallyFallback = async () => {
      const errStr = await shell.openPath(safePath);
      return errStr
        ? { success: false, mode: 'manual', error: errStr }
        : { success: true, mode: 'manual' };
    };

    if (!app.isPackaged || strategy === 'manual-open') {
      return await openManuallyFallback();
    }

    const scheduleCleanQuitForUpdate = () => {
      isInstallingUpdate = true;
      sendUpdateDownloadProgress({
        state: 'installing',
        percent: 100,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        fileName,
        filePath: safePath,
        version,
      });
      setTimeout(() => {
        isQuitting = true;
        try {
          app.releaseSingleInstanceLock();
        } catch {
          // ignore
        }
        try {
          if (tray) {
            tray.destroy();
            tray = null;
          }
        } catch {
          // ignore
        }
        try {
          if (localServerInstance) {
            localServerInstance.close().catch(() => {});
            localServerInstance = null;
          }
        } catch {
          // ignore
        }
        try {
          app.removeAllListeners('window-all-closed');
          for (const win of BrowserWindow.getAllWindows()) {
            if (!win.isDestroyed()) {
              win.removeAllListeners('close');
            }
          }
        } catch {
          // ignore
        }
        app.quit();
        // Safety net: ensure no lingering Electron process holds app.asar locked during NSIS swap
        const forceExitTimer = setTimeout(() => {
          app.exit(0);
        }, 1200);
        if (typeof forceExitTimer.unref === 'function') {
          forceExitTimer.unref();
        }
      }, 240);
    };

    try {
      if (strategy === 'win-nsis-silent') {
        const installDir = path.dirname(process.execPath);
        // If installed in a UAC-protected folder (e.g. C:\Program Files\EasyMD), open the
        // installer interactively via ShellExecute so Windows prompts UAC cleanly instead of
        // failing silently without elevation.
        if (!isPathWritable(installDir)) {
          return await openManuallyFallback();
        }

        // Spawn the electron-builder NSIS installer directly with official auto-update flags
        // (`--updated /S --force-run`), avoiding powershell.exe temp scripts that antivirus
        // software (Windows Defender / 360 / Huorong) frequently terminates silently.
        const nsisArgs = buildWindowsNsisSilentArgs({
          isSilent: true,
          isForceRunAfter: true,
        });
        await spawnDetachedVerified(safePath, nsisArgs, {
          windowsHide: true,
        });
        scheduleCleanQuitForUpdate();
        return { success: true, mode: 'silent' };
      }

      if (strategy === 'mac-dmg-silent' || strategy === 'mac-zip-silent') {
        const targetAppPath = resolveMacAppBundlePath(process.execPath);
        if (!targetAppPath || !isPathWritable(targetAppPath, { requireParentWritable: true })) {
          return await openManuallyFallback();
        }
        const scriptContent = buildMacSilentInstallScript({
          pid: process.pid,
          installerPath: safePath,
          targetAppPath,
          strategy,
        });
        const scriptPath = path.join(os.tmpdir(), `easymd-silent-update-${process.pid}-${Date.now()}.sh`);
        fs.writeFileSync(scriptPath, scriptContent, { encoding: 'utf8', mode: 0o700 });

        await spawnDetachedVerified('/bin/sh', [scriptPath]);
        scheduleCleanQuitForUpdate();
        return { success: true, mode: 'silent' };
      }

      return await openManuallyFallback();
    } catch (e) {
      isInstallingUpdate = false;
      const fallback = await openManuallyFallback();
      if (fallback.success) return fallback;
      return { success: false, error: e?.message || '自动安装启动失败' };
    }
  });

  ipcMain.handle('nicemd-reveal-downloaded-installer', (event, filePath) => {
    const safePath = resolveInsideDownloads(filePath);
    if (!safePath || !fs.existsSync(safePath)) {
      return { success: false, error: '未找到已下载的安装包' };
    }
    shell.showItemInFolder(safePath);
    return { success: true };
  });

  ipcMain.handle('nicemd-fetch-url', async (event, url) => {
    return await fetchHtmlViaElectronNet(url);
  });

  ipcMain.handle('nicemd-fetch-image', async (event, url) => {
    try {
      const shared = await loadProxyShared();
      const { bytes, contentType } = await shared.fetchArticleImage(url);
      return {
        success: true,
        base64: Buffer.from(bytes).toString('base64'),
        contentType,
      };
    } catch (e) {
      return { success: false, error: e?.message || '图片拉取失败' };
    }
  });

  const ALLOWED_NATIVE_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']);
  const MAX_NATIVE_FETCH_BODY_BYTES = 110 * 1024 * 1024;
  const STRIPPED_HOP_HEADERS = new Set([
    'host',
    'content-length',
    'connection',
    'accept-encoding',
    'keep-alive',
    'transfer-encoding',
    'upgrade',
  ]);

  ipcMain.handle('nicemd-native-fetch', async (event, payload = {}) => {
    let shared;
    try {
      shared = await loadProxyShared();
    } catch (e) {
      return { transportError: true, error: e?.message || 'Failed to load URL validator' };
    }

    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const urlCheck = shared.validateExternalFetchUrl(rawUrl);
    if (!urlCheck.ok) {
      return { transportError: true, error: urlCheck.error || 'Unsafe target URL blocked' };
    }

    const method = String(payload?.method || 'GET').toUpperCase();
    if (!ALLOWED_NATIVE_METHODS.has(method)) {
      return { transportError: true, error: `Unsupported HTTP method: ${method}` };
    }

    const includeSessionCredentials = payload?.credentials === 'include';
    const cleanHeaders = {};
    if (payload?.headers && typeof payload.headers === 'object') {
      for (const [k, v] of Object.entries(payload.headers)) {
        if (!k || v === undefined || v === null) continue;
        const lower = String(k).toLowerCase();
        if (STRIPPED_HOP_HEADERS.has(lower)) continue;
        if (!includeSessionCredentials && (lower === 'origin' || lower === 'referer' || lower === 'cookie')) {
          continue;
        }
        cleanHeaders[k] = String(v);
      }
    }

    let bodyBuf;
    if (payload?.bodyBase64 && method !== 'GET' && method !== 'HEAD') {
      bodyBuf = Buffer.from(String(payload.bodyBase64), 'base64');
      if (bodyBuf.length > MAX_NATIVE_FETCH_BODY_BYTES) {
        return { transportError: true, error: 'Request body exceeds 110 MB limit' };
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      let res;
      if (includeSessionCredentials) {
        res = await net.fetch(urlCheck.url.href, {
          method,
          headers: cleanHeaders,
          body: bodyBuf,
          credentials: 'include',
          redirect: 'follow',
          signal: controller.signal,
        });
        const finalCheck = shared.validateExternalFetchUrl(res.url || urlCheck.url.href);
        if (!finalCheck.ok) {
          return { transportError: true, error: `Blocked unsafe redirect target: ${finalCheck.error}` };
        }
      } else {
        let currentHref = urlCheck.url.href;
        let redirectsLeft = 5;
        while (true) {
          res = await fetch(currentHref, {
            method,
            headers: cleanHeaders,
            body: bodyBuf,
            redirect: 'manual',
            signal: controller.signal,
          });
          if ([301, 302, 303, 307, 308].includes(res.status) && redirectsLeft > 0) {
            const loc = res.headers.get('location');
            if (!loc) break;
            let nextHref;
            try {
              nextHref = new URL(loc, currentHref).href;
            } catch {
              return { transportError: true, error: 'Invalid redirect URL' };
            }
            const nextCheck = shared.validateExternalFetchUrl(nextHref);
            if (!nextCheck.ok) {
              return { transportError: true, error: `Blocked unsafe redirect target: ${nextCheck.error}` };
            }
            currentHref = nextCheck.url.href;
            redirectsLeft--;
            if (res.status === 303) {
              bodyBuf = undefined;
            }
            continue;
          }
          break;
        }
      }

      const outHeaders = {};
      if (res.headers && typeof res.headers.forEach === 'function') {
        res.headers.forEach((value, key) => {
          outHeaders[key] = value;
        });
      }

      const emptyBody = method === 'HEAD' || res.status === 204 || res.status === 205 || res.status === 304;
      const bodyBase64 = emptyBody
        ? ''
        : Buffer.from(await res.arrayBuffer()).toString('base64');

      return {
        ok: res.ok,
        status: res.status,
        statusText: res.statusText || '',
        headers: outHeaders,
        bodyBase64,
      };
    } catch (e) {
      return {
        transportError: true,
        error: e?.name === 'AbortError' ? '请求超时 (30s)' : (e?.message || '桌面端网络请求失败'),
      };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('nicemd-get-cookie', async (event, { url, name, domain } = {}) => {
    try {
      if (url && isSafeHttpUrl(url)) {
        const urlFilter = { url };
        if (name) urlFilter.name = name;
        const cookies = await session.defaultSession.cookies.get(urlFilter);
        if (cookies && cookies.length > 0) {
          return cookies[0].value;
        }
      }

      const filter = {};
      if (domain) filter.domain = domain;
      if (name) filter.name = name;
      if (domain || name) {
        const cookies = await session.defaultSession.cookies.get(filter);
        if (cookies && cookies.length > 0) {
          return cookies[0].value;
        }
      }

      return null;
    } catch {
      return null;
    }
  });

  // OS-level credential encryption via safeStorage (DPAPI on Windows, Keychain on macOS)
  ipcMain.handle('nicemd-secure-storage-available', () => {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  });

  ipcMain.handle('nicemd-secure-encrypt', async (event, plaintext) => {
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        return { success: false, error: 'OS secure storage unavailable' };
      }
      const buf = safeStorage.encryptString(String(plaintext ?? ''));
      return { success: true, data: buf.toString('base64') };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('nicemd-secure-decrypt', async (event, data) => {
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        return { success: false, error: 'OS secure storage unavailable' };
      }
      const plain = safeStorage.decryptString(Buffer.from(String(data || ''), 'base64'));
      return { success: true, data: plain };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Persistent desktop config mirror inside userData (survives reinstalls & port changes)
  ipcMain.handle('nicemd-read-desktop-config', () => {
    const data = readJsonFileSafe(getDesktopConfigPath(), {});
    return {
      success: true,
      data,
      userDataPath: app.getPath('userData'),
    };
  });

  ipcMain.handle('nicemd-write-desktop-config', (event, entries) => {
    try {
      if (!entries || typeof entries !== 'object') {
        return { success: false, error: '无效配置数据' };
      }
      const existing = readJsonFileSafe(getDesktopConfigPath(), {});
      const next = { ...existing };
      for (const [k, v] of Object.entries(entries)) {
        if (typeof k !== 'string' || !k) continue;
        if (v === null || v === undefined) {
          delete next[k];
        } else if (typeof v === 'string') {
          next[k] = v;
        }
      }
      writeJsonFileAtomic(getDesktopConfigPath(), next);
      return { success: true };
    } catch (e) {
      return { success: false, error: e?.message || '配置写入失败' };
    }
  });

  ipcMain.handle('nicemd-get-desktop-prefs', () => {
    return { success: true, prefs: loadDesktopPrefs() };
  });

  ipcMain.handle('nicemd-set-desktop-prefs', (event, nextPrefs) => {
    return { success: true, prefs: saveDesktopPrefs(nextPrefs) };
  });

  ipcMain.handle('nicemd-set-titlebar-theme', (event, effectiveMode, darkStyle) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false };
    const isDark = effectiveMode === 'dark';
    const overlay = getTitleBarOverlayTheme(isDark, darkStyle);
    try {
      mainWindow.setBackgroundColor(overlay.color);
      if (!isMac && typeof mainWindow.setTitleBarOverlay === 'function') {
        mainWindow.setTitleBarOverlay(overlay);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e?.message || '更新标题栏样式失败' };
    }
  });

  ipcMain.handle('nicemd-menu-action', (event, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false };
    const wc = mainWindow.webContents;
    switch (action) {
      case 'undo':
        wc.undo();
        return { success: true };
      case 'redo':
        wc.redo();
        return { success: true };
      case 'cut':
        wc.cut();
        return { success: true };
      case 'copy':
        wc.copy();
        return { success: true };
      case 'paste':
        wc.paste();
        return { success: true };
      case 'selectAll':
        wc.selectAll();
        return { success: true };
      case 'reload':
        wc.reload();
        return { success: true };
      case 'forceReload':
        wc.reloadIgnoringCache();
        return { success: true };
      case 'toggleDevTools':
        wc.toggleDevTools();
        return { success: true };
      case 'zoomIn': {
        const next = Math.min(2.5, Number((wc.getZoomFactor() + 0.1).toFixed(2)));
        wc.setZoomFactor(next);
        return { success: true };
      }
      case 'zoomOut': {
        const next = Math.max(0.5, Number((wc.getZoomFactor() - 0.1).toFixed(2)));
        wc.setZoomFactor(next);
        return { success: true };
      }
      case 'resetZoom':
        wc.setZoomFactor(1);
        return { success: true };
      case 'togglefullscreen':
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
        return { success: true };
      case 'minimize':
        mainWindow.minimize();
        return { success: true };
      case 'maximize':
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        else mainWindow.maximize();
        return { success: true };
      case 'hide-to-tray':
        mainWindow.hide();
        return { success: true };
      case 'close':
        mainWindow.close();
        return { success: true };
      case 'quit':
        quitApplication();
        return { success: true };
      default:
        return { success: false, error: 'Unsupported menu action' };
    }
  });

  // Native local folder storage IPCs
  ipcMain.handle('nicemd-get-default-local-folder', async () => {
    try {
      let baseDir = '';
      try {
        baseDir = app.getPath('documents');
      } catch {
        baseDir = app.getPath('userData');
      }
      const defaultPath = path.join(baseDir, 'EasyMD');
      return { success: true, path: defaultPath };
    } catch (e) {
      return { success: false, path: '', error: e?.message || '获取默认目录失败' };
    }
  });

  ipcMain.handle('nicemd-pick-local-folder', async (_event, payload = {}) => {
    const title = typeof payload?.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : '选择本地文档存储文件夹';
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths?.length) {
      return { canceled: true, path: '' };
    }
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle('nicemd-open-local-folder', async (event, folderPath) => {
    if (!folderPath || typeof folderPath !== 'string') {
      return { success: false, error: '文件夹路径无效' };
    }
    try {
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
    } catch {
      return { success: false, error: '文件夹不存在' };
    }
    const errStr = await shell.openPath(folderPath);
    return errStr ? { success: false, error: errStr } : { success: true };
  });

  ipcMain.handle('nicemd-write-local-binary-file', async (_event, payload = {}) => {
    try {
      const folderPath = typeof payload?.folderPath === 'string' ? payload.folderPath.trim() : '';
      const relativePath = typeof payload?.relativePath === 'string' ? payload.relativePath.trim() : '';
      if (!folderPath || !relativePath) {
        return { success: false, error: '无效的写入路径' };
      }
      const absTarget = resolveInsideFolder(folderPath, relativePath);
      if (!absTarget) {
        return { success: false, error: '非法文件路径' };
      }
      const rawBytes = payload?.bytes;
      const buf = rawBytes instanceof Uint8Array || ArrayBuffer.isView(rawBytes)
        ? Buffer.from(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength)
        : rawBytes instanceof ArrayBuffer
          ? Buffer.from(rawBytes)
          : Buffer.isBuffer(rawBytes)
            ? rawBytes
            : null;
      if (!buf) {
        return { success: false, error: '无效的二进制内容' };
      }
      fs.mkdirSync(path.dirname(absTarget), { recursive: true });
      fs.writeFileSync(absTarget, buf);
      return { success: true, path: absTarget };
    } catch (e) {
      return { success: false, error: e?.message || '写入本地图片失败' };
    }
  });

  ipcMain.handle('nicemd-read-local-binary-file', async (_event, payload = {}) => {
    try {
      const folderPath = typeof payload?.folderPath === 'string' ? payload.folderPath.trim() : '';
      const relativePath = typeof payload?.relativePath === 'string' ? payload.relativePath.trim() : '';
      if (!folderPath || !relativePath) {
        return { success: false, error: '无效的读取路径' };
      }
      const absTarget = resolveInsideFolder(folderPath, relativePath);
      if (!absTarget || !fs.existsSync(absTarget)) {
        return { success: false, error: '文件不存在' };
      }
      const stat = fs.statSync(absTarget);
      if (!stat.isFile() || stat.size > 50 * 1024 * 1024) {
        return { success: false, error: '不支持的文件类型或大小' };
      }
      const data = fs.readFileSync(absTarget);
      return {
        success: true,
        bytes: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      };
    } catch (e) {
      return { success: false, error: e?.message || '读取本地图片失败' };
    }
  });

  ipcMain.handle('nicemd-sync-local-folder', async (event, payload = {}) => {
    try {
      const folderPath = typeof payload?.folderPath === 'string' ? payload.folderPath.trim() : '';
      if (!folderPath) {
        return { success: false, error: '未指定本地文件夹路径' };
      }
      fs.mkdirSync(folderPath, { recursive: true });
      const stat = fs.statSync(folderPath);
      if (!stat.isDirectory()) {
        return { success: false, error: '目标路径不是文件夹' };
      }

      const files = Array.isArray(payload?.files) ? payload.files : [];
      const metaDir = path.join(folderPath, '.easymd');
      const manifestPath = path.join(metaDir, 'manifest.json');
      const prevManifest = readJsonFileSafe(manifestPath, { files: [] });
      const prevManagedSet = new Set(Array.isArray(prevManifest.files) ? prevManifest.files : []);
      const nextManagedPaths = [];

      let writtenCount = 0;
      for (const item of files) {
        const rel = typeof item?.relativePath === 'string' ? item.relativePath : '';
        const content = typeof item?.content === 'string' ? item.content : '';
        const absTarget = resolveInsideFolder(folderPath, rel);
        if (!absTarget) continue;
        fs.mkdirSync(path.dirname(absTarget), { recursive: true });
        fs.writeFileSync(absTarget, content, 'utf8');
        nextManagedPaths.push(rel);
        writtenCount++;
      }

      // Clean up previously managed .md files that were renamed/deleted (never touch unrelated user files)
      const nextSet = new Set(nextManagedPaths);
      for (const oldRel of prevManagedSet) {
        if (!nextSet.has(oldRel)) {
          const oldAbs = resolveInsideFolder(folderPath, oldRel);
          if (oldAbs && fs.existsSync(oldAbs)) {
            try {
              fs.unlinkSync(oldAbs);
            } catch {
              // ignore unlink error
            }
          }
        }
      }

      const savedAt = Date.now();
      fs.mkdirSync(metaDir, { recursive: true });
      writeJsonFileAtomic(manifestPath, { files: nextManagedPaths, savedAt });
      if (payload?.workspaceSnapshot && typeof payload.workspaceSnapshot === 'object') {
        writeJsonFileAtomic(path.join(metaDir, 'workspace.json'), {
          ...payload.workspaceSnapshot,
          savedAt,
        });
      }

      return { success: true, writtenCount, savedAt };
    } catch (e) {
      return { success: false, error: e?.message || '写入本地文件夹失败' };
    }
  });

  ipcMain.handle('nicemd-load-local-folder', async (event, payload = {}) => {
    try {
      const folderPath = typeof payload?.folderPath === 'string' ? payload.folderPath.trim() : '';
      if (!folderPath || !fs.existsSync(folderPath)) {
        return { success: false, error: '本地文件夹不存在或已被移动' };
      }
      const stat = fs.statSync(folderPath);
      if (!stat.isDirectory()) {
        return { success: false, error: '目标路径不是文件夹' };
      }
      const snapshot = readJsonFileSafe(path.join(folderPath, '.easymd', 'workspace.json'), null);
      const markdownFiles = scanMarkdownFilesInFolder(folderPath);
      return { success: true, snapshot, markdownFiles };
    } catch (e) {
      return { success: false, error: e?.message || '读取本地文件夹失败' };
    }
  });

  await createWindow();

  app.on('activate', () => {
    showMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (isQuitting) {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (tray) {
    tray.destroy();
    tray = null;
  }
  if (localServerInstance) {
    localServerInstance.close().catch(() => {});
    localServerInstance = null;
  }
});

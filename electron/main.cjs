const { app, BrowserWindow, Menu, shell, ipcMain, session, safeStorage, nativeTheme, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { setupWebRequestRules, openLoginWindow, checkAllLogins } = require('./desktop-bridge.cjs');
const { startLocalServer } = require('./local-server.cjs');

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const isMac = process.platform === 'darwin';

let mainWindow = null;
let localServerInstance = null;
let proxySharedPromise = null;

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
              { role: 'quit', label: '退出 EasyMD' },
            ],
          },
        ]
      : []),
    {
      label: '文件',
      submenu: [
        isMac ? { role: 'close', label: '关闭窗口' } : { role: 'quit', label: '退出' },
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
    port: 0,
    envDirs,
    desktopHtmlFetcher: fetchHtmlViaElectronNet,
  });
  return localServerInstance;
}

async function createWindow() {
  const initialBg = nativeTheme.shouldUseDarkColors ? '#141413' : '#faf9f6';

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    title: 'EasyMD',
    icon: isMac ? undefined : resolveAppIconPath(),
    backgroundColor: initialBg,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  // Open external links strictly over http/https in user's default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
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

app.whenReady().then(async () => {
  buildApplicationMenu();
  setupWebRequestRules();

  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#141413' : '#faf9f6');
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

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (!isMac) {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (localServerInstance) {
    localServerInstance.close().catch(() => {});
    localServerInstance = null;
  }
});

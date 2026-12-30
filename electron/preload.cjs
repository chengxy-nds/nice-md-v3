const { contextBridge, ipcRenderer } = require('electron');

// Define global cookie helper for adapters inside preload context
globalThis.__NICEMD_GET_COOKIE__ = async (url, name, domain) => {
  try {
    return await ipcRenderer.invoke('nicemd-get-cookie', { url, name, domain });
  } catch (e) {
    return null;
  }
};

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  if (!base64) return new Uint8Array(0);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizePreloadHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders) return out;
  if (typeof Headers !== 'undefined' && rawHeaders instanceof Headers) {
    rawHeaders.forEach((v, k) => { out[k] = v; });
    return out;
  }
  if (Array.isArray(rawHeaders)) {
    for (const [k, v] of rawHeaders) {
      if (k) out[k] = String(v);
    }
    return out;
  }
  if (typeof rawHeaders === 'object') {
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (k && v !== undefined && v !== null) out[k] = String(v);
    }
  }
  return out;
}

async function serializePreloadBody(method, body) {
  if (body === undefined || body === null) {
    return { bodyBase64: undefined, contentType: undefined };
  }
  if (typeof body === 'string') {
    return {
      bodyBase64: bytesToBase64(new TextEncoder().encode(body)),
      contentType: undefined,
    };
  }
  if (body instanceof Uint8Array) {
    return { bodyBase64: bytesToBase64(body), contentType: undefined };
  }
  if (body instanceof ArrayBuffer) {
    return { bodyBase64: bytesToBase64(new Uint8Array(body)), contentType: undefined };
  }
  const req = new Request('https://placeholder.invalid', {
    method: method === 'GET' || method === 'HEAD' ? 'POST' : method,
    body,
  });
  const contentType = req.headers.get('content-type') || undefined;
  const buf = new Uint8Array(await req.arrayBuffer());
  return { bodyBase64: bytesToBase64(buf), contentType };
}

if (typeof globalThis.fetch === 'function') {
  const browserFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init = {}) => {
    const resolvedUrl = typeof input === 'string'
      ? input
      : (input && typeof input.url === 'string' ? input.url : String(input));
    try {
      return await browserFetch(input, init);
    } catch (err) {
      const isNetworkFailure = err && (err.name === 'TypeError' || /Failed to fetch|NetworkError|fetch/i.test(String(err.message || '')));
      if (!isNetworkFailure || !/^https?:\/\//i.test(resolvedUrl)) {
        throw err;
      }

      const method = String(init?.method || (input && input.method) || 'GET').toUpperCase();
      const headers = normalizePreloadHeaders(init?.headers || (input && input.headers));
      const { bodyBase64, contentType } = await serializePreloadBody(method, init?.body);
      const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
      if (contentType && !hasContentType) {
        headers['Content-Type'] = contentType;
      }

      const res = await ipcRenderer.invoke('nicemd-native-fetch', {
        url: resolvedUrl,
        method,
        headers,
        bodyBase64,
        credentials: init?.credentials === 'omit' ? 'omit' : 'include',
      });

      if (!res || res.transportError) {
        throw new TypeError(res?.error || err.message || 'Desktop native request failed');
      }

      const status = Number(res.status) || 502;
      const emptyBodyStatus = method === 'HEAD' || status === 204 || status === 205 || status === 304;
      const responseBody = emptyBodyStatus ? null : base64ToBytes(res.bodyBase64 || '');

      return new Response(responseBody, {
        status,
        statusText: res.statusText || '',
        headers: res.headers || {},
      });
    }
  };
}

const { publishAdapters } = require('./publish-adapters.cjs');

// Expose Electron API to Renderer
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  arch: process.arch,
  getAppInfo: () => ipcRenderer.invoke('nicemd-get-app-info'),
  openExternal: (url) => ipcRenderer.invoke('nicemd-open-external', url),
  checkLogins: (platforms) => ipcRenderer.invoke('nicemd-check-logins', platforms),
  openLoginWindow: (url, platformId) => ipcRenderer.invoke('nicemd-open-login-window', { url, platformId }),
  fetchUrl: (url) => ipcRenderer.invoke('nicemd-fetch-url', url),
  fetchImage: (url) => ipcRenderer.invoke('nicemd-fetch-image', url),
  nativeFetch: (payload) => ipcRenderer.invoke('nicemd-native-fetch', payload),
  getCookie: (url, name, domain) => ipcRenderer.invoke('nicemd-get-cookie', { url, name, domain }),
  // Item 4: OS secure storage (safeStorage) for credentials; falls back to
  // AES-GCM in the renderer when unavailable (see secureCredentials.js).
  secureStorageAvailable: () => ipcRenderer.invoke('nicemd-secure-storage-available'),
  secureEncrypt: (plaintext) => ipcRenderer.invoke('nicemd-secure-encrypt', plaintext),
  secureDecrypt: (data) => ipcRenderer.invoke('nicemd-secure-decrypt', data),
  // Persistent userData config mirror & desktop preferences
  readDesktopConfig: () => ipcRenderer.invoke('nicemd-read-desktop-config'),
  writeDesktopConfig: (entries) => ipcRenderer.invoke('nicemd-write-desktop-config', entries),
  getDesktopPrefs: () => ipcRenderer.invoke('nicemd-get-desktop-prefs'),
  setDesktopPrefs: (prefs) => ipcRenderer.invoke('nicemd-set-desktop-prefs', prefs),
  // Native local folder storage for Markdown documents, assets & workspace snapshots
  getDefaultLocalFolder: () => ipcRenderer.invoke('nicemd-get-default-local-folder'),
  pickLocalFolder: (options) => ipcRenderer.invoke('nicemd-pick-local-folder', options),
  openLocalFolder: (folderPath) => ipcRenderer.invoke('nicemd-open-local-folder', folderPath),
  syncLocalFolder: (payload) => ipcRenderer.invoke('nicemd-sync-local-folder', payload),
  loadLocalFolder: (payload) => ipcRenderer.invoke('nicemd-load-local-folder', payload),
  writeLocalBinaryFile: (payload) => ipcRenderer.invoke('nicemd-write-local-binary-file', payload),
  readLocalBinaryFile: (payload) => ipcRenderer.invoke('nicemd-read-local-binary-file', payload),
  // Integrated desktop titlebar theme sync & native menu commands
  setTitleBarTheme: (effectiveMode, darkStyle) => ipcRenderer.invoke('nicemd-set-titlebar-theme', effectiveMode, darkStyle),
  runMenuAction: (action) => ipcRenderer.invoke('nicemd-menu-action', action),
  // Direct desktop installer download with real-time progress & silent auto-install
  downloadUpdate: (payload) => ipcRenderer.invoke('nicemd-download-update', payload),
  cancelUpdateDownload: () => ipcRenderer.invoke('nicemd-cancel-update-download'),
  installDownloadedUpdate: (payload) => ipcRenderer.invoke('nicemd-install-downloaded-update', payload),
  openDownloadedInstaller: (filePath) => ipcRenderer.invoke('nicemd-open-downloaded-installer', filePath),
  revealDownloadedInstaller: (filePath) => ipcRenderer.invoke('nicemd-reveal-downloaded-installer', filePath),
  onUpdateDownloadProgress: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const wrapped = (_event, payload) => listener(payload);
    ipcRenderer.on('nicemd-update-download-progress', wrapped);
    return () => ipcRenderer.removeListener('nicemd-update-download-progress', wrapped);
  }
});

// Automatic Bridge: Bridge window.postMessage with Electron IPC & Publish Adapters
window.addEventListener('message', async (event) => {
  const message = event.data;
  if (!message || typeof message !== 'object') return;

  // 1. PING -> PONG
  if (message.type === 'NICEMD_PING') {
    window.postMessage({ type: 'NICEMD_PONG', version: '2.0.0 (EasyMD Desktop)' }, '*');
    return;
  }

  // 1b. GET / SAVE CONFIG (prevent SettingsModal from hanging in Desktop mode)
  if (message.type === 'NICEMD_GET_CONFIG') {
    try {
      const res = await ipcRenderer.invoke('nicemd-read-desktop-config');
      const raw = res?.success ? res.data?.easymd_desktop_platform_config_v1 : null;
      const parsed = typeof raw === 'string' && raw ? JSON.parse(raw) : null;
      window.postMessage({
        type: 'NICEMD_GET_CONFIG_RESPONSE',
        success: true,
        config: Array.isArray(parsed) ? parsed : null
      }, '*');
    } catch {
      window.postMessage({ type: 'NICEMD_GET_CONFIG_RESPONSE', success: true, config: null }, '*');
    }
    return;
  }

  if (message.type === 'NICEMD_SAVE_CONFIG') {
    try {
      const serialized = JSON.stringify(Array.isArray(message.config) ? message.config : []);
      await ipcRenderer.invoke('nicemd-write-desktop-config', {
        easymd_desktop_platform_config_v1: serialized
      });
      window.postMessage({ type: 'NICEMD_SAVE_CONFIG_RESPONSE', success: true }, '*');
    } catch (err) {
      window.postMessage({
        type: 'NICEMD_SAVE_CONFIG_RESPONSE',
        success: false,
        error: err?.message || '保存配置失败'
      }, '*');
    }
    return;
  }

  // 2. CHECK LOGINS
  if (message.type === 'NICEMD_CHECK_LOGINS') {
    const requestId = message.requestId || Date.now();
    try {
      const statuses = await ipcRenderer.invoke('nicemd-check-logins', {
        platforms: message.platforms,
        requestId
      });
      window.postMessage({ type: 'NICEMD_CHECK_LOGINS_RESPONSE', success: true, statuses, requestId }, '*');
    } catch (err) {
      window.postMessage({ type: 'NICEMD_CHECK_LOGINS_RESPONSE', success: false, requestId, error: err.message }, '*');
    }
    return;
  }

  // 3. OPEN TAB / LOGIN WINDOW
  if (message.type === 'NICEMD_OPEN_TAB') {
    ipcRenderer.invoke('nicemd-open-login-window', { url: message.url, platformId: message.platformId });
    return;
  }

  // 4. PUBLISH ARTICLE (Execute Platform Adapters)
  if (message.type === 'NICEMD_PUBLISH') {
    const { platform, title, markdown, html, cover, isScheduled, scheduledTime, isOriginal } = message.payload || {};
    try {
      const adapter = publishAdapters ? (publishAdapters[platform] || publishAdapters[platform.toLowerCase()]) : null;
      if (adapter && typeof adapter.publish === 'function') {
        const result = await adapter.publish({
          title,
          markdown,
          html,
          cover,
          isScheduled,
          scheduledTime,
          isOriginal
        });

        const postUrl = result ? (result.postUrl || result.draftUrl) : null;
        const requiresTabFill = !!(result && result.requiresTabFill);
        let tabOpened = false;
        if (requiresTabFill && postUrl) {
          ipcRenderer.invoke('nicemd-open-login-window', { url: postUrl, platformId: platform }).catch(() => {});
          tabOpened = true;
        }

        window.postMessage({
          type: 'NICEMD_PUBLISH_RESPONSE',
          success: true,
          platform,
          postUrl,
          postId: result ? result.postId : null,
          requiresTabFill,
          tabOpened
        }, '*');
      } else {
        window.postMessage({
          type: 'NICEMD_PUBLISH_RESPONSE',
          success: false,
          platform,
          error: `未找到 ${platform} 平台的草稿发布适配器`
        }, '*');
      }
    } catch (err) {
      console.error(`[EasyMD Desktop Publish Error - ${platform}]`, err);
      window.postMessage({
        type: 'NICEMD_PUBLISH_RESPONSE',
        success: false,
        platform,
        error: err.message || '草稿同步失败'
      }, '*');
    }
    return;
  }

  // 5. FETCH URL (CORS bypass with SSRF guard in main process)
  if (message.type === 'NICEMD_FETCH_URL') {
    try {
      const res = await ipcRenderer.invoke('nicemd-fetch-url', message.url);
      window.postMessage({ type: 'NICEMD_FETCH_URL_RESPONSE', ...res }, '*');
    } catch (err) {
      window.postMessage({ type: 'NICEMD_FETCH_URL_RESPONSE', success: false, error: err.message }, '*');
    }
    return;
  }

  // 6. FETCH IMAGE (WeChat/remote image binary fetch for OSS migration)
  if (message.type === 'NICEMD_FETCH_IMAGE') {
    const requestId = message.requestId;
    try {
      const res = await ipcRenderer.invoke('nicemd-fetch-image', message.url);
      window.postMessage({ type: 'NICEMD_FETCH_IMAGE_RESPONSE', requestId, ...res }, '*');
    } catch (err) {
      window.postMessage({ type: 'NICEMD_FETCH_IMAGE_RESPONSE', requestId, success: false, error: err.message }, '*');
    }
    return;
  }
});

// Listen to backend push updates from login window events
ipcRenderer.on('nicemd-logins-updated', (event, statuses) => {
  window.postMessage({ type: 'NICEMD_CHECK_LOGINS_RESPONSE', success: true, statuses }, '*');
});

// Stream progressive single-platform login check results
ipcRenderer.on('nicemd-login-progress', (event, payload) => {
  if (!payload) return;
  window.postMessage({
    type: 'NICEMD_CHECK_LOGIN_PROGRESS',
    requestId: payload.requestId,
    id: payload.id,
    status: payload.status,
    completed: payload.completed,
    total: payload.total
  }, '*');
});

const { contextBridge, ipcRenderer } = require('electron');

// Define global cookie helper for adapters inside preload context
globalThis.__NICEMD_GET_COOKIE__ = async (url, name, domain) => {
  try {
    return await ipcRenderer.invoke('nicemd-get-cookie', { url, name, domain });
  } catch (e) {
    return null;
  }
};

const { publishAdapters } = require('./publish-adapters.cjs');

// Expose Electron API to Renderer
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  checkLogins: (platforms) => ipcRenderer.invoke('nicemd-check-logins', platforms),
  openLoginWindow: (url, platformId) => ipcRenderer.invoke('nicemd-open-login-window', { url, platformId }),
  fetchUrl: (url) => ipcRenderer.invoke('nicemd-fetch-url', url),
  fetchImage: (url) => ipcRenderer.invoke('nicemd-fetch-image', url),
  getCookie: (url, name, domain) => ipcRenderer.invoke('nicemd-get-cookie', { url, name, domain }),
  // Item 4: OS secure storage (safeStorage) for credentials; falls back to
  // AES-GCM in the renderer when unavailable (see secureCredentials.js).
  secureStorageAvailable: () => ipcRenderer.invoke('nicemd-secure-storage-available'),
  secureEncrypt: (plaintext) => ipcRenderer.invoke('nicemd-secure-encrypt', plaintext),
  secureDecrypt: (data) => ipcRenderer.invoke('nicemd-secure-decrypt', data)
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
    ipcRenderer.invoke('nicemd-open-login-window', { url: message.url });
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

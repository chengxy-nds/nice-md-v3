/**
 * Content Bridge Script
 * Injected into the NiceMD editor page (localhost) to forward window messages to the extension's background script.
 */

console.log('NiceMD Bridge Active 🚀');

/**
 * Safely send a message to the background script.
 * Handles the "Extension context invalidated" error gracefully.
 */
function safeSendMessage(message, callback, retriesLeft = 1) {
  try {
    if (!chrome.runtime || !chrome.runtime.id) {
      console.log('[NiceMD Bridge] Extension context is invalidated. Please reload the editor page to reconnect.');
      return false;
    }
    chrome.runtime.sendMessage(message, (response) => {
      // Check lastError to prevent Chrome runtime exceptions
      const lastErr = chrome.runtime.lastError;
      if (lastErr) {
        console.log('[NiceMD Bridge] chrome.runtime.lastError:', lastErr.message);
        if (retriesLeft > 0 && /receiving end does not exist|message port closed/i.test(lastErr.message || '')) {
          setTimeout(() => {
            safeSendMessage(message, callback, retriesLeft - 1);
          }, 180);
          return;
        }
      }
      if (callback) {
        callback(response, lastErr ? lastErr.message : null);
      }
    });
    return true;
  } catch (err) {
    console.log('[NiceMD Bridge] Failed to send message:', err.message);
    return false;
  }
}

// Listen to messages from the NiceMD web app
window.addEventListener('message', (event) => {
  const message = event.data;
  if (!message || typeof message !== 'object') return;

  // 1. Ping Check
  if (message.type === 'NICEMD_PING') {
    safeSendMessage({ type: 'PING' }, (response) => {
      if (response && response.status === 'PONG') {
        window.postMessage({ type: 'NICEMD_PONG', version: response.version }, '*');
      }
    });
  }

  // 2. Publish Launch
  if (message.type === 'NICEMD_PUBLISH') {
    const { platform, title, markdown, html, cover, themeId, isScheduled, scheduledTime, isOriginal, cmsCredentials } = message.payload || {};
    const sent = safeSendMessage({
      type: 'LAUNCH_PUBLISH',
      payload: { platform, title, markdown, html, cover, themeId, isScheduled, scheduledTime, isOriginal, cmsCredentials }
    }, (response, errMsg) => {
      if (response) {
        window.postMessage({
          type: 'NICEMD_PUBLISH_RESPONSE',
          success: !!response.success,
          platform,
          postUrl: response.postUrl,
          postId: response.postId,
          tabOpened: !!response.tabOpened,
          requiresTabFill: !!response.requiresTabFill,
          fallback: !!response.fallback,
          error: response.error
        }, '*');
      } else {
        window.postMessage({
          type: 'NICEMD_PUBLISH_RESPONSE',
          success: false,
          platform,
          error: errMsg || '扩展后台无响应'
        }, '*');
      }
    }, 0);
    if (!sent) {
      window.postMessage({ type: 'NICEMD_PUBLISH_RESPONSE', success: false, platform, error: 'Extension context invalidated' }, '*');
    }
  }

  // 3. Get Platforms Config
  if (message.type === 'NICEMD_GET_CONFIG') {
    const sent = safeSendMessage({ type: 'GET_CONFIG' }, (response) => {
      if (response) {
        window.postMessage({ type: 'NICEMD_GET_CONFIG_RESPONSE', success: true, config: response.config }, '*');
      }
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_GET_CONFIG_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  // 4. Save Platforms Config
  if (message.type === 'NICEMD_SAVE_CONFIG') {
    const sent = safeSendMessage({ type: 'SAVE_CONFIG', config: message.config }, (response) => {
      if (response) {
        window.postMessage({ type: 'NICEMD_SAVE_CONFIG_RESPONSE', success: response.success }, '*');
      }
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_SAVE_CONFIG_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  // 5. Check Login Status
  if (message.type === 'NICEMD_CHECK_LOGINS') {
    const requestId = message.requestId || Date.now();
    const force = !!message.force;
    const sent = safeSendMessage({ type: 'CHECK_LOGINS', platforms: message.platforms, requestId, force }, (response, errMsg) => {
      if (response && response.statuses) {
        window.postMessage({
          type: 'NICEMD_CHECK_LOGINS_RESPONSE',
          success: true,
          statuses: response.statuses,
          requestId: response.requestId || requestId
        }, '*');
      } else {
        window.postMessage({
          type: 'NICEMD_CHECK_LOGINS_RESPONSE',
          success: false,
          requestId,
          error: errMsg || 'Empty response from extension background'
        }, '*');
      }
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_CHECK_LOGINS_RESPONSE', success: false, requestId, error: 'Extension context invalidated' }, '*');
    }
  }

  // 6. Open Tab
  if (message.type === 'NICEMD_OPEN_TAB') {
    safeSendMessage({ type: 'OPEN_TAB', url: message.url });
  }

  // 7. Fetch URL (bypass CORS)
  if (message.type === 'NICEMD_FETCH_URL') {
    const sent = safeSendMessage({ type: 'FETCH_URL', url: message.url }, (response) => {
      if (response) {
        window.postMessage({ type: 'NICEMD_FETCH_URL_RESPONSE', success: response.success, html: response.html, finalUrl: response.finalUrl, error: response.error }, '*');
      }
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_FETCH_URL_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  // 7b. Fetch Remote Image (bypass CORS / hotlink)
  if (message.type === 'NICEMD_FETCH_IMAGE') {
    const { requestId, url } = message;
    const sent = safeSendMessage({ type: 'FETCH_IMAGE', url }, (response) => {
      if (response) {
        window.postMessage({
          type: 'NICEMD_FETCH_IMAGE_RESPONSE',
          requestId,
          ...response,
        }, '*');
      }
    });
    if (!sent) {
      window.postMessage({
        type: 'NICEMD_FETCH_IMAGE_RESPONSE',
        requestId,
        success: false,
        error: 'Extension context invalidated',
      }, '*');
    }
  }

  // 8. Get Pending Import
  if (message.type === 'NICEMD_GET_PENDING_IMPORT') {
    const sent = safeSendMessage({ type: 'GET_PENDING_IMPORT' }, (response) => {
      if (response) {
        window.postMessage({ type: 'NICEMD_GET_PENDING_IMPORT_RESPONSE', success: response.success, article: response.article }, '*');
      }
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_GET_PENDING_IMPORT_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  // 9. TiDB Cloud CORS Bypass Fetch
  if (message.type === 'NICEMD_TIDB_FETCH') {
    const { requestId, url, options } = message;
    const sent = safeSendMessage({ type: 'TIDB_FETCH', url, options }, (response) => {
      if (response) {
        window.postMessage({
          type: 'NICEMD_TIDB_FETCH_RESPONSE',
          requestId,
          ...response
        }, '*');
      }
    });
    if (!sent) {
      window.postMessage({
        type: 'NICEMD_TIDB_FETCH_RESPONSE',
        requestId,
        success: false,
        error: 'Extension context invalidated'
      }, '*');
    }
  }

  // 10. Self-hosted CMS Configuration & Connection Test
  if (message.type === 'NICEMD_GET_CMS_CONFIGS') {
    const requestId = message.requestId || Date.now();
    const sent = safeSendMessage({ type: 'GET_CMS_CONFIGS' }, (response, errMsg) => {
      window.postMessage({
        type: 'NICEMD_GET_CMS_CONFIGS_RESPONSE',
        requestId,
        success: !!(response && response.success),
        configs: (response && response.configs) || {},
        error: (response && response.error) || errMsg || ''
      }, '*');
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_GET_CMS_CONFIGS_RESPONSE', requestId, success: false, configs: {}, error: 'Extension context invalidated' }, '*');
    }
  }

  if (message.type === 'NICEMD_SAVE_CMS_CONFIG') {
    const requestId = message.requestId || Date.now();
    const sent = safeSendMessage({ type: 'SAVE_CMS_CONFIG', payload: message.payload }, (response, errMsg) => {
      window.postMessage({
        type: 'NICEMD_SAVE_CMS_CONFIG_RESPONSE',
        requestId,
        success: !!(response && response.success),
        config: response && response.config,
        authInfo: response && response.authInfo,
        error: (response && response.error) || errMsg || ''
      }, '*');
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_SAVE_CMS_CONFIG_RESPONSE', requestId, success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  if (message.type === 'NICEMD_DELETE_CMS_CONFIG') {
    const requestId = message.requestId || Date.now();
    const sent = safeSendMessage({ type: 'DELETE_CMS_CONFIG', platform: message.platform }, (response, errMsg) => {
      window.postMessage({
        type: 'NICEMD_DELETE_CMS_CONFIG_RESPONSE',
        requestId,
        success: !!(response && response.success),
        error: (response && response.error) || errMsg || ''
      }, '*');
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_DELETE_CMS_CONFIG_RESPONSE', requestId, success: false, error: 'Extension context invalidated' }, '*');
    }
  }

  if (message.type === 'NICEMD_TEST_CMS_CONNECTION') {
    const requestId = message.requestId || Date.now();
    const sent = safeSendMessage({ type: 'TEST_CMS_CONNECTION', payload: message.payload }, (response, errMsg) => {
      window.postMessage({
        type: 'NICEMD_TEST_CMS_CONNECTION_RESPONSE',
        requestId,
        success: !!(response && response.success),
        blogName: (response && response.blogName) || '',
        error: (response && response.error) || errMsg || ''
      }, '*');
    });
    if (!sent) {
      window.postMessage({ type: 'NICEMD_TEST_CMS_CONNECTION_RESPONSE', requestId, success: false, error: 'Extension context invalidated' }, '*');
    }
  }
});

// Listen to messages from background worker and forward to NiceMD web app page
try {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.type === 'IMPORT_NOTIFICATION') {
      window.postMessage({ type: 'NICEMD_IMPORT_NOTIFICATION' }, '*');
      if (sendResponse) sendResponse({ success: true });
    }
    if (message && message.type === 'LOGIN_CHECK_PROGRESS') {
      window.postMessage({
        type: 'NICEMD_CHECK_LOGIN_PROGRESS',
        requestId: message.requestId,
        id: message.id,
        status: message.authInfo,
        completed: message.completed,
        total: message.total
      }, '*');
      if (sendResponse) sendResponse({ success: true });
    }
  });
} catch (err) {
  console.log('[NiceMD Bridge] Failed to register runtime message listener:', err.message);
}


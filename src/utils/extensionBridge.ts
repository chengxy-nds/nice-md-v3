/**
 * Embedded Chrome Extension Runtime Bridge
 *
 * When EasyMD runs as a full-page workspace inside the Chrome/Edge extension
 * (`chrome-extension://<id>/app/index.html`), content scripts do not inject into
 * extension-origin pages because the page itself already has direct access to
 * `chrome.runtime`. This bridge mirrors `extension/content-bridge.js` directly,
 * giving the embedded editor 100% native multi-platform publishing, login status
 * checks, CORS-free article/image fetching, and instant extracted-article import.
 */

let bridgeInitialized = false;

export function isRunningInsideExtensionPage(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  if (proto !== 'chrome-extension:' && proto !== 'moz-extension:') return false;
  const runtime = (globalThis as any).chrome?.runtime;
  return Boolean(runtime && runtime.id && typeof runtime.sendMessage === 'function');
}

export function initEmbeddedExtensionBridge(): boolean {
  if (bridgeInitialized || !isRunningInsideExtensionPage()) return false;
  bridgeInitialized = true;

  const chromeApi = (globalThis as any).chrome;

  const safeSendMessage = (
    message: Record<string, any>,
    callback?: (response: any, errMsg: string | null) => void,
    retriesLeft = 1
  ): boolean => {
    try {
      if (!chromeApi?.runtime?.id) return false;
      chromeApi.runtime.sendMessage(message, (response: any) => {
        const lastErr = chromeApi.runtime.lastError;
        if (lastErr) {
          if (
            retriesLeft > 0 &&
            /receiving end does not exist|message port closed/i.test(lastErr.message || '')
          ) {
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
    } catch {
      return false;
    }
  };

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return;
    const message = event.data;
    if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;

    if (message.type === 'NICEMD_PING') {
      safeSendMessage({ type: 'PING' }, (response) => {
        if (response && response.status === 'PONG') {
          window.postMessage({ type: 'NICEMD_PONG', version: response.version }, '*');
        }
      });
      return;
    }

    if (message.type === 'NICEMD_PUBLISH') {
      const {
        platform,
        title,
        markdown,
        html,
        cover,
        themeId,
        isScheduled,
        scheduledTime,
        isOriginal,
        cmsCredentials,
      } = message.payload || {};
      const sent = safeSendMessage(
        {
          type: 'LAUNCH_PUBLISH',
          payload: {
            platform,
            title,
            markdown,
            html,
            cover,
            themeId,
            isScheduled,
            scheduledTime,
            isOriginal,
            cmsCredentials,
          },
        },
        (response, errMsg) => {
          if (response) {
            window.postMessage(
              {
                type: 'NICEMD_PUBLISH_RESPONSE',
                success: !!response.success,
                platform,
                postUrl: response.postUrl,
                postId: response.postId,
                tabOpened: !!response.tabOpened,
                requiresTabFill: !!response.requiresTabFill,
                fallback: !!response.fallback,
                error: response.error,
              },
              '*'
            );
          } else {
            window.postMessage(
              {
                type: 'NICEMD_PUBLISH_RESPONSE',
                success: false,
                platform,
                error: errMsg || '扩展后台无响应',
              },
              '*'
            );
          }
        },
        0
      );
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_PUBLISH_RESPONSE', success: false, platform, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_GET_CONFIG') {
      const sent = safeSendMessage({ type: 'GET_CONFIG' }, (response) => {
        if (response) {
          window.postMessage({ type: 'NICEMD_GET_CONFIG_RESPONSE', success: true, config: response.config }, '*');
        }
      });
      if (!sent) {
        window.postMessage({ type: 'NICEMD_GET_CONFIG_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
      }
      return;
    }

    if (message.type === 'NICEMD_SAVE_CONFIG') {
      const sent = safeSendMessage({ type: 'SAVE_CONFIG', config: message.config }, (response) => {
        if (response) {
          window.postMessage({ type: 'NICEMD_SAVE_CONFIG_RESPONSE', success: response.success }, '*');
        }
      });
      if (!sent) {
        window.postMessage({ type: 'NICEMD_SAVE_CONFIG_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
      }
      return;
    }

    if (message.type === 'NICEMD_CHECK_LOGINS') {
      const requestId = message.requestId || Date.now();
      const force = !!message.force;
      const sent = safeSendMessage(
        { type: 'CHECK_LOGINS', platforms: message.platforms, requestId, force },
        (response, errMsg) => {
          if (response && response.statuses) {
            window.postMessage(
              {
                type: 'NICEMD_CHECK_LOGINS_RESPONSE',
                success: true,
                statuses: response.statuses,
                requestId: response.requestId || requestId,
              },
              '*'
            );
          } else {
            window.postMessage(
              {
                type: 'NICEMD_CHECK_LOGINS_RESPONSE',
                success: false,
                requestId,
                error: errMsg || 'Empty response from extension background',
              },
              '*'
            );
          }
        }
      );
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_CHECK_LOGINS_RESPONSE', success: false, requestId, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_OPEN_TAB') {
      safeSendMessage({ type: 'OPEN_TAB', url: message.url });
      return;
    }

    if (message.type === 'NICEMD_FETCH_URL') {
      const sent = safeSendMessage({ type: 'FETCH_URL', url: message.url }, (response) => {
        if (response) {
          window.postMessage(
            {
              type: 'NICEMD_FETCH_URL_RESPONSE',
              success: response.success,
              html: response.html,
              finalUrl: response.finalUrl,
              error: response.error,
            },
            '*'
          );
        }
      });
      if (!sent) {
        window.postMessage({ type: 'NICEMD_FETCH_URL_RESPONSE', success: false, error: 'Extension context invalidated' }, '*');
      }
      return;
    }

    if (message.type === 'NICEMD_FETCH_IMAGE') {
      const { requestId, url } = message;
      const sent = safeSendMessage({ type: 'FETCH_IMAGE', url }, (response) => {
        if (response) {
          window.postMessage({ type: 'NICEMD_FETCH_IMAGE_RESPONSE', requestId, ...response }, '*');
        }
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_FETCH_IMAGE_RESPONSE', requestId, success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_GET_PENDING_IMPORT') {
      const sent = safeSendMessage({ type: 'GET_PENDING_IMPORT' }, (response) => {
        if (response) {
          window.postMessage(
            { type: 'NICEMD_GET_PENDING_IMPORT_RESPONSE', success: response.success, article: response.article },
            '*'
          );
        }
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_GET_PENDING_IMPORT_RESPONSE', success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_TIDB_FETCH') {
      const { requestId, url, options } = message;
      const sent = safeSendMessage({ type: 'TIDB_FETCH', url, options }, (response) => {
        if (response) {
          window.postMessage({ type: 'NICEMD_TIDB_FETCH_RESPONSE', requestId, ...response }, '*');
        }
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_TIDB_FETCH_RESPONSE', requestId, success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_GET_CMS_CONFIGS') {
      const requestId = message.requestId || Date.now();
      const sent = safeSendMessage({ type: 'GET_CMS_CONFIGS' }, (response, errMsg) => {
        window.postMessage(
          {
            type: 'NICEMD_GET_CMS_CONFIGS_RESPONSE',
            requestId,
            success: !!(response && response.success),
            configs: (response && response.configs) || {},
            error: (response && response.error) || errMsg || '',
          },
          '*'
        );
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_GET_CMS_CONFIGS_RESPONSE', requestId, success: false, configs: {}, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_SAVE_CMS_CONFIG') {
      const requestId = message.requestId || Date.now();
      const sent = safeSendMessage({ type: 'SAVE_CMS_CONFIG', payload: message.payload }, (response, errMsg) => {
        window.postMessage(
          {
            type: 'NICEMD_SAVE_CMS_CONFIG_RESPONSE',
            requestId,
            success: !!(response && response.success),
            config: response && response.config,
            authInfo: response && response.authInfo,
            error: (response && response.error) || errMsg || '',
          },
          '*'
        );
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_SAVE_CMS_CONFIG_RESPONSE', requestId, success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_DELETE_CMS_CONFIG') {
      const requestId = message.requestId || Date.now();
      const sent = safeSendMessage({ type: 'DELETE_CMS_CONFIG', platform: message.platform }, (response, errMsg) => {
        window.postMessage(
          {
            type: 'NICEMD_DELETE_CMS_CONFIG_RESPONSE',
            requestId,
            success: !!(response && response.success),
            error: (response && response.error) || errMsg || '',
          },
          '*'
        );
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_DELETE_CMS_CONFIG_RESPONSE', requestId, success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
      return;
    }

    if (message.type === 'NICEMD_TEST_CMS_CONNECTION') {
      const requestId = message.requestId || Date.now();
      const sent = safeSendMessage({ type: 'TEST_CMS_CONNECTION', payload: message.payload }, (response, errMsg) => {
        window.postMessage(
          {
            type: 'NICEMD_TEST_CMS_CONNECTION_RESPONSE',
            requestId,
            success: !!(response && response.success),
            blogName: (response && response.blogName) || '',
            error: (response && response.error) || errMsg || '',
          },
          '*'
        );
      });
      if (!sent) {
        window.postMessage(
          { type: 'NICEMD_TEST_CMS_CONNECTION_RESPONSE', requestId, success: false, error: 'Extension context invalidated' },
          '*'
        );
      }
    }
  });

  try {
    chromeApi.runtime.onMessage.addListener((message: any, _sender: any, sendResponse: any) => {
      if (message && message.type === 'IMPORT_NOTIFICATION') {
        window.postMessage({ type: 'NICEMD_IMPORT_NOTIFICATION' }, '*');
        if (sendResponse) sendResponse({ success: true });
      }
      if (message && message.type === 'LOGIN_CHECK_PROGRESS') {
        window.postMessage(
          {
            type: 'NICEMD_CHECK_LOGIN_PROGRESS',
            requestId: message.requestId,
            id: message.id,
            status: message.authInfo,
            completed: message.completed,
            total: message.total,
          },
          '*'
        );
        if (sendResponse) sendResponse({ success: true });
      }
    });
  } catch {
    // ignore
  }

  return true;
}

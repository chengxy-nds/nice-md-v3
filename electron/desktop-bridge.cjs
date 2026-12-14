/**
 * NiceMD Electron Desktop Bridge
 * Provides in-app login window, cookie sharing, webRequest header modifications, and platform checks.
 */

const { BrowserWindow, session, ipcMain, shell, net } = require('electron');
const path = require('path');

const {
  shouldSkipWebRequestRewrite,
  isCloudStorageOrDbHost,
  getHeaderCaseInsensitive,
  deleteHeaderCaseInsensitive,
  normalizeCorsResponseHeaders,
  rewriteSetCookieForCrossSite,
} = require('./cors-headers.cjs');

const {
  WECHAT_COOKIE_DOMAINS,
  hasWechatAuthCookies,
  buildWechatCookieFallbackStatus,
  isLoginPageUrl,
  isLoginPageHtml,
  extractWechatTokenFromUrl,
  extractWechatRedirectUrl,
  parseWechatHomeResponse,
} = require('./wechat-login-check.cjs');

const DESKTOP_CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

let openLoginWindows = new Map();

/**
 * Configure WebRequest rules to allow CORS & set required Origin/Referer headers
 */
function setupWebRequestRules() {
  const filter = {
    urls: ['*://*/*']
  };
  const pendingRequestMeta = new Map();

  const rememberRequestMeta = (id, meta) => {
    if (pendingRequestMeta.size >= 2000) {
      const oldestKey = pendingRequestMeta.keys().next().value;
      if (oldestKey !== undefined) pendingRequestMeta.delete(oldestKey);
    }
    pendingRequestMeta.set(id, meta);
  };

  session.defaultSession.webRequest.onBeforeSendHeaders(filter, async (details, callback) => {
    const { url, requestHeaders } = details;

    // Capture the renderer's true Origin & preflight requested headers BEFORE
    // platform-specific Origin/Referer rewrites overwrite `requestHeaders.Origin`.
    const rawOriginHeader = getHeaderCaseInsensitive(requestHeaders, 'origin');
    const originHeaderStr = Array.isArray(rawOriginHeader) ? rawOriginHeader[0] : rawOriginHeader;
    const initiatorStr = (typeof details.initiator === 'string' && /^https?:\/\//i.test(details.initiator))
      ? details.initiator
      : '';
    const originalOrigin = (typeof originHeaderStr === 'string' && /^https?:\/\//i.test(originHeaderStr))
      ? originHeaderStr
      : initiatorStr;
    const rawReqHeaders = getHeaderCaseInsensitive(requestHeaders, 'access-control-request-headers');
    const requestedHeaders = Array.isArray(rawReqHeaders)
      ? rawReqHeaders.join(', ')
      : (typeof rawReqHeaders === 'string' ? rawReqHeaders : '');

    if (details.id !== undefined) {
      rememberRequestMeta(details.id, { origin: originalOrigin, requestedHeaders });
    }

    if (shouldSkipWebRequestRewrite(url)) {
      callback({ requestHeaders });
      return;
    }

    try {
      const u = new URL(url);
      const host = u.hostname;

      if (host.includes('zhihu.com') || host.includes('zhimg.com')) {
        requestHeaders['Origin'] = 'https://zhuanlan.zhihu.com';
        requestHeaders['Referer'] = 'https://zhuanlan.zhihu.com/';
      } else if (host.includes('segmentfault.com')) {
        requestHeaders['Origin'] = 'https://segmentfault.com';
        requestHeaders['Referer'] = 'https://segmentfault.com/write';
      } else if (host.includes('toutiao.com') || host.includes('snssdk.com')) {
        requestHeaders['Referer'] = 'https://mp.toutiao.com/';
      } else if (host.includes('csdn.net')) {
        requestHeaders['Origin'] = 'https://mp.csdn.net';
        requestHeaders['Referer'] = 'https://mp.csdn.net/';
      } else if (host.includes('juejin.cn')) {
        requestHeaders['Origin'] = 'https://juejin.cn';
        requestHeaders['Referer'] = 'https://juejin.cn/';
      } else if (host.includes('picupload.weibo.com')) {
        requestHeaders['Origin'] = 'https://weibo.com';
        requestHeaders['Referer'] = 'https://weibo.com/';
      } else if (host.includes('weibo.com')) {
        requestHeaders['Origin'] = 'https://card.weibo.com';
        requestHeaders['Referer'] = 'https://card.weibo.com/article/v5/editor';
      } else if (host.includes('bilibili.com')) {
        requestHeaders['Origin'] = 'https://member.bilibili.com';
        requestHeaders['Referer'] = 'https://member.bilibili.com/';
      } else if (host.includes('cnblogs.com')) {
        requestHeaders['Origin'] = 'https://i.cnblogs.com';
        requestHeaders['Referer'] = 'https://i.cnblogs.com/posts/edit';
      } else if (host.includes('51cto.com')) {
        requestHeaders['Referer'] = 'https://blog.51cto.com/';
      } else if (host.includes('douban.com')) {
        if (details.url && details.url.includes('/j/note/')) {
          requestHeaders['Origin'] = 'https://www.douban.com';
          requestHeaders['Referer'] = 'https://www.douban.com/note/create';
        } else if ((details.url && details.url.includes('/rexxar/api/')) || host.includes('upload.douban.com')) {
          requestHeaders['Origin'] = 'https://www.douban.com';
          requestHeaders['Referer'] = 'https://www.douban.com/topic/create?subtype=note';
        } else {
          requestHeaders['Referer'] = 'https://www.douban.com/';
        }
      } else if (host.includes('xueqiu.com')) {
        requestHeaders['Referer'] = 'https://mp.xueqiu.com/';
      } else if (host.includes('eastmoney.com')) {
        requestHeaders['Origin'] = 'https://mp.eastmoney.com';
        requestHeaders['Referer'] = 'https://mp.eastmoney.com/';
      } else if (host.includes('woshipm.com')) {
        requestHeaders['Origin'] = 'https://www.woshipm.com';
        requestHeaders['Referer'] = 'https://www.woshipm.com/writing';
        if (details.url && details.url.includes('admin-ajax.php')) {
          requestHeaders['X-Requested-With'] = 'XMLHttpRequest';
        }
      } else if (host.includes('sohu.com')) {
        requestHeaders['Origin'] = 'https://mp.sohu.com';
        requestHeaders['Referer'] = 'https://mp.sohu.com/';
      } else if (host.includes('mp-fe-pc.focus.cn')) {
        requestHeaders['Origin'] = 'https://mp.focus.cn';
        requestHeaders['Referer'] = 'https://mp.focus.cn/';
      } else if (host.includes('login.focus.cn')) {
        requestHeaders['Referer'] = 'https://login.focus.cn/';
      } else if (host.includes('u.focus.cn')) {
        requestHeaders['Referer'] = 'https://u.focus.cn/';
      } else if (host.includes('focus.cn')) {
        requestHeaders['Referer'] = 'https://mp.focus.cn/';
      } else if (host.includes('dayu.com')) {
        requestHeaders['Referer'] = 'https://mp.dayu.com/';
      } else if (host.includes('yidianzixun.com')) {
        requestHeaders['Referer'] = 'https://mp.yidianzixun.com/';
      } else if (host.includes('oschina.net')) {
        requestHeaders['Referer'] = 'https://my.oschina.net/';
      } else if (host.includes('baijiahao.baidu.com')) {
        requestHeaders['Referer'] = 'https://baijiahao.baidu.com/';
      } else if (host.includes('cloud.tencent.com')) {
        requestHeaders['Origin'] = 'https://cloud.tencent.com';
        requestHeaders['Referer'] = 'https://cloud.tencent.com/developer/article/write-new';
      } else if (host.includes('developer.aliyun.com')) {
        requestHeaders['Referer'] = 'https://developer.aliyun.com/article/new';
      } else if (host.includes('jianshu.com')) {
        requestHeaders['Origin'] = 'https://www.jianshu.com';
        requestHeaders['Referer'] = 'https://www.jianshu.com/writer';
      } else if (host.includes('mp.163.com')) {
        requestHeaders['Origin'] = 'https://mp.163.com';
        requestHeaders['Referer'] = 'https://mp.163.com/';
      } else if (host.includes('xie.infoq.cn')) {
        requestHeaders['Origin'] = 'https://xie.infoq.cn';
        requestHeaders['Referer'] = 'https://xie.infoq.cn/';
      } else if (host.includes('creator.douyin.com')) {
        requestHeaders['Origin'] = 'https://creator.douyin.com';
        requestHeaders['Referer'] = 'https://creator.douyin.com/';
      } else if (host.includes('douyin.com')) {
        requestHeaders['Origin'] = 'https://www.douyin.com';
        requestHeaders['Referer'] = 'https://www.douyin.com/';
      } else if (host.includes('om.qq.com')) {
        requestHeaders['Origin'] = 'https://om.qq.com';
        requestHeaders['Referer'] = 'https://om.qq.com/';
      } else if (host.includes('sspai.com')) {
        requestHeaders['Origin'] = 'https://sspai.com';
        requestHeaders['Referer'] = 'https://sspai.com/write';
      } else if (host.includes('post.smzdm.com')) {
        requestHeaders['Origin'] = 'https://post.smzdm.com';
        requestHeaders['Referer'] = 'https://post.smzdm.com/';
      } else if (host.includes('smzdm.com')) {
        requestHeaders['Referer'] = 'https://www.smzdm.com/';
      } else if (host.includes('instagram.com')) {
        requestHeaders['Origin'] = 'https://www.instagram.com';
        requestHeaders['Referer'] = 'https://www.instagram.com/';
      } else if (host.includes('facebook.com')) {
        requestHeaders['Origin'] = 'https://www.facebook.com';
        requestHeaders['Referer'] = 'https://www.facebook.com/';
      } else if (host.includes('x.com') || host.includes('twitter.com')) {
        requestHeaders['Origin'] = 'https://x.com';
        requestHeaders['Referer'] = 'https://x.com/';
      } else if (host.includes('substack.com')) {
        requestHeaders['Origin'] = 'https://substack.com';
        requestHeaders['Referer'] = 'https://substack.com/';
      } else if (
        host === 'mp.weixin.qq.com' &&
        originalOrigin &&
        /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(originalOrigin) &&
        u.pathname.startsWith('/cgi-bin/')
      ) {
        requestHeaders['Origin'] = 'https://mp.weixin.qq.com';
        requestHeaders['Referer'] = 'https://mp.weixin.qq.com/';
      }

      // Auto-inject active session cookies for publishing platform calls from renderer,
      // but never send unrelated cookies to cloud object storage / DB APIs.
      if (host !== 'localhost' && !host.startsWith('127.') && !isCloudStorageOrDbHost(host)) {
        try {
          const cookies = await session.defaultSession.cookies.get({ url });
          if (cookies && cookies.length > 0) {
            const nowSec = Date.now() / 1000;
            const existing = requestHeaders['Cookie'] || requestHeaders['cookie'] || '';
            const existingNames = new Set(existing.split(';').map(s => s.split('=')[0].trim()));

            let toAddList = [];
            cookies.forEach(c => {
              if (!c || !c.name || !c.value) return;
              if (typeof c.expirationDate === 'number' && c.expirationDate > 0 && c.expirationDate < nowSec) {
                return;
              }
              if (!existingNames.has(c.name)) {
                existingNames.add(c.name);
                toAddList.push(`${c.name}=${c.value}`);
              }
            });

            if (toAddList.length > 0) {
              const addedStr = toAddList.join('; ');
              requestHeaders['Cookie'] = existing ? `${existing}; ${addedStr}` : addedStr;
            }
          }
        } catch (e) {}
      }
    } catch (e) {}

    callback({ requestHeaders });
  });

  session.defaultSession.webRequest.onHeadersReceived(filter, (details, callback) => {
    const meta = details.id !== undefined ? pendingRequestMeta.get(details.id) : undefined;
    if (details.id !== undefined) {
      pendingRequestMeta.delete(details.id);
    }

    if (shouldSkipWebRequestRewrite(details.url)) {
      callback({ responseHeaders: details.responseHeaders || {} });
      return;
    }

    let requestHostname = '';
    try {
      requestHostname = new URL(details.url).hostname;
    } catch (e) {}

    // 1. Deduplicate and normalize CORS headers cleanly (handles Aliyun/COS/Juejin etc.)
    const responseHeaders = normalizeCorsResponseHeaders(
      details.responseHeaders || {},
      meta?.origin || '',
      meta?.requestedHeaders || ''
    );

    // 2. For cross-origin HTTPS requests from the desktop app renderer, relax SameSite
    // while preserving original Expires/Max-Age/HttpOnly/Path attributes natively in Chromium.
    // Never rewrite first-party login window Set-Cookie headers or manually overwrite cookies.set().
    if (!isCloudStorageOrDbHost(requestHostname)) {
      const setCookieHeaders = getHeaderCaseInsensitive(responseHeaders, 'set-cookie');
      if (setCookieHeaders && Array.isArray(setCookieHeaders)) {
        const rewritten = rewriteSetCookieForCrossSite(setCookieHeaders, details.url, meta?.origin || '');
        if (rewritten !== setCookieHeaders) {
          deleteHeaderCaseInsensitive(responseHeaders, 'set-cookie');
          responseHeaders['set-cookie'] = rewritten;
        }
      }
    }

    callback({ responseHeaders });
  });

  session.defaultSession.webRequest.onCompleted(filter, (details) => {
    if (details.id !== undefined) pendingRequestMeta.delete(details.id);
  });

  session.defaultSession.webRequest.onErrorOccurred(filter, (details) => {
    if (details.id !== undefined) pendingRequestMeta.delete(details.id);
  });
}

/**
 * Fetch using Electron Chromium network stack with session cookies and timeout guard
 */
async function doFetch(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const mergedOptions = {
    ...options,
    signal: options.signal || controller.signal
  };
  try {
    if (typeof net?.fetch === 'function') {
      return await net.fetch(url, {
        ...mergedOptions,
        credentials: 'include'
      });
    }
    return await fetch(url, mergedOptions);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cookie reader helper from session.defaultSession
 */
async function getCookieValue(domain, name) {
  try {
    const cookies = await session.defaultSession.cookies.get({ domain, name });
    const nowSec = Date.now() / 1000;
    const valid = (cookies || []).find(c => c && c.value && (!c.expirationDate || c.expirationDate > nowSec));
    return valid ? valid.value : null;
  } catch (e) {
    return null;
  }
}

async function getCookieVal(url, name) {
  try {
    const cookies = await session.defaultSession.cookies.get({ url, name });
    const nowSec = Date.now() / 1000;
    const valid = (cookies || []).find(c => c && c.value && (!c.expirationDate || c.expirationDate > nowSec));
    return valid ? valid.value : null;
  } catch (e) {
    return null;
  }
}

async function getActiveCookies(filter) {
  try {
    const cookies = await session.defaultSession.cookies.get(filter);
    const nowSec = Date.now() / 1000;
    return (cookies || []).filter(c => c && c.name && c.value && (!c.expirationDate || c.expirationDate > nowSec));
  } catch (e) {
    return [];
  }
}

/**
 * Helper to generate HMAC-SHA256 Base64 signature for CSDN
 */
async function hmacSHA256Base64(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: { name: 'SHA-256' } },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Buffer.from(signature).toString('base64');
}

const PLATFORM_NAMES = {
  zhihu: '知乎',
  juejin: '稀土掘金',
  csdn: 'CSDN',
  toutiao: '今日头条',
  wechat: '微信公众号',
  segmentfault: '思否',
  bilibili: '哔哩哔哩',
  cnblogs: '博客园',
  weibo: '微博',
  baijiahao: '百家号',
  oschina: '开源中国',
  douban: '豆瓣',
  '51cto': '51CTO',
  xueqiu: '雪球',
  jianshu: '简书',
  yuque: '语雀',
  sohu: '搜狐号',
  eastmoney: '东方财富',
  imooc: '慕课手记',
  woshipm: '人人都是产品经理',
  infoq: 'InfoQ',
  tencentcloud: '腾讯云开发者社区',
  nowcoder: '牛客网',
  aliyun: '阿里云开发者社区',
  leetcode: '力扣',
  xiaohongshu: '小红书',
  xhs: '小红书',
  netease: '网易号',
  douyin: '抖音创作者',
  om: '企鹅号',
  sspai: '少数派',
  smzdm: '什么值得买',
  twitter: 'X (Twitter)',
  facebook: 'Facebook',
  instagram: 'Instagram',
  medium: 'Medium',
  devto: 'Dev.to',
  substack: 'Substack',
  dayu: '大鱼号',
  yidian: '一点号',
  sohufocus: '搜狐焦点',
  wordpress: 'WordPress',
  typecho: 'Typecho',
  metaweblog: 'MetaWeblog'
};

function inferPlatformId(url, platformId) {
  if (platformId && PLATFORM_NAMES[platformId]) return platformId;
  const lower = (url || '').toLowerCase();
  if (lower.includes('weixin.qq.com') || lower.includes('mp.weixin')) return 'wechat';
  if (lower.includes('om.qq.com')) return 'om';
  if (lower.includes('mp.163.com')) return 'netease';
  if (lower.includes('mp.dayu.com')) return 'dayu';
  if (lower.includes('yidianzixun.com')) return 'yidian';
  if (lower.includes('focus.cn')) return 'sohufocus';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'twitter';
  if (lower.includes('facebook.com')) return 'facebook';
  if (lower.includes('dev.to')) return 'devto';
  if (lower.includes('baidu.com')) return 'baijiahao';
  for (const key of Object.keys(PLATFORM_NAMES)) {
    if (lower.includes(key)) return key;
  }
  return 'unknown';
}

/**
 * Open in-app login window with top helper bar & auto-detection
 */
function openLoginWindow(mainWindow, { url, platformId }) {
  if (!url) return;

  const targetPlatformId = inferPlatformId(url, platformId);
  const platformName = PLATFORM_NAMES[targetPlatformId] || '平台';

  // If already open, focus it
  if (openLoginWindows.has(url)) {
    const existing = openLoginWindows.get(url);
    if (existing && !existing.isDestroyed()) {
      existing.focus();
      return;
    }
  }

  const loginWin = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 800,
    minHeight: 600,
    modal: false,
    title: `登录 - ${platformName} (EasyMD 独立登录助手)`,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      session: session.defaultSession
    }
  });

  openLoginWindows.set(url, loginWin);
  loginWin.__nicemdPlatformId = targetPlatformId;

  loginWin.webContents.setUserAgent(DESKTOP_CHROME_UA);
  loginWin.loadURL(url, {
    userAgent: DESKTOP_CHROME_UA
  });

  let hasAutoClosed = false;
  let lastVerifiedLoggedIn = false;

  const notifyCheck = async (prefetchedStatus = null) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (prefetchedStatus && prefetchedStatus.loggedIn === true && targetPlatformId && targetPlatformId !== 'unknown') {
      lastVerifiedLoggedIn = true;
      mainWindow.webContents.send('nicemd-logins-updated', { [targetPlatformId]: prefetchedStatus });
      return;
    }
    const targetList = (targetPlatformId && targetPlatformId !== 'unknown')
      ? [targetPlatformId]
      : undefined;
    const statuses = await checkAllLogins(targetList);
    if (targetPlatformId && statuses?.[targetPlatformId]?.loggedIn) {
      lastVerifiedLoggedIn = true;
    }
    mainWindow.webContents.send('nicemd-logins-updated', statuses);
  };

  const safelyCloseWindow = async () => {
    if (loginWin.isDestroyed()) return;
    try {
      await loginWin.webContents.executeJavaScript(`
        window.onbeforeunload = null;
        window.onunload = null;
      `).catch(() => {});
    } catch (e) {}

    if (!lastVerifiedLoggedIn) {
      await notifyCheck();
    }
    setTimeout(() => {
      if (!loginWin.isDestroyed()) {
        loginWin.destroy();
      }
    }, 100);
  };

  // Listen to in-page button clicks via console-message bridge
  loginWin.webContents.on('console-message', (event, level, message) => {
    if (typeof message === 'string' && message.includes('__NICEMD_FORCE_CLOSE__')) {
      safelyCloseWindow();
    }
  });

  // Inject helper top bar
  const injectHelperBar = () => {
    if (loginWin.isDestroyed()) return;
    const script = `
      (function() {
        if (document.getElementById('nicemd-login-helper-bar')) return;
        const bar = document.createElement('div');
        bar.id = 'nicemd-login-helper-bar';
        bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:linear-gradient(135deg, #1e293b, #0f172a);color:#ffffff;padding:8px 16px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 4px 16px rgba(0,0,0,0.3);font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:13px;border-bottom:1px solid rgba(255,255,255,0.1);user-select:none;';
        
        bar.innerHTML = \`
          <div style="display:flex;align-items:center;gap:8px;font-weight:500;">
            <span>EasyMD 登录助手 · 请完成 <b>\${${JSON.stringify(platformName)}}</b> 账号登录</span>
            <span id="nicemd-login-status-hint" style="color:#94a3b8;font-size:12px;margin-left:4px;">(支持扫码 / 账号密码)</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <button id="nicemd-login-complete-btn" style="background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 14px;font-size:12.5px;font-weight:600;cursor:pointer;transition:background-color 0.15s ease;">
              已完成登录，保存并关闭
            </button>
            <button id="nicemd-login-close-btn" style="background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;cursor:pointer;">
              关闭窗口
            </button>
          </div>
        \`;
        document.body.appendChild(bar);
        document.body.style.paddingTop = (parseInt(document.body.style.paddingTop || 0) + 42) + 'px';

        document.getElementById('nicemd-login-complete-btn').onclick = function() {
          window.onbeforeunload = null;
          console.log('__NICEMD_FORCE_CLOSE__');
        };
        document.getElementById('nicemd-login-close-btn').onclick = function() {
          window.onbeforeunload = null;
          console.log('__NICEMD_FORCE_CLOSE__');
        };
      })();
    `;
    loginWin.webContents.executeJavaScript(script).catch(() => {});
  };

  loginWin.webContents.on('did-finish-load', injectHelperBar);
  loginWin.webContents.on('did-navigate', injectHelperBar);
  loginWin.webContents.on('did-navigate-in-page', injectHelperBar);

  // Background polling to detect login and auto-close ONLY after real login is verified
  let isPolling = false;
  const pollTimer = setInterval(async () => {
    if (loginWin.isDestroyed()) {
      clearInterval(pollTimer);
      return;
    }
    if (isPolling || hasAutoClosed) return;
    isPolling = true;
    try {
      if (targetPlatformId && targetPlatformId !== 'unknown') {
        const res = await checkSingleLogin(targetPlatformId);
        if (res && res.loggedIn === true && !hasAutoClosed && !loginWin.isDestroyed()) {
          hasAutoClosed = true;
          clearInterval(pollTimer);
          const detectedUser = String(res.username || res.userId || '创作者');
          const safeDetectedUserJson = JSON.stringify(detectedUser);
          loginWin.webContents.executeJavaScript(`
            (function() {
              window.onbeforeunload = null;
              const hint = document.getElementById('nicemd-login-status-hint');
              const btn = document.getElementById('nicemd-login-complete-btn');
              if (hint) {
                hint.textContent = '';
                const b = document.createElement('b');
                b.style.color = '#4ade80';
                b.textContent = '🎉 登录成功（' + ${safeDetectedUserJson} + '）！3秒后自动关闭...';
                hint.appendChild(b);
              }
              if (btn) { btn.style.background = '#16a34a'; btn.textContent = '🎉 登录成功 (立即关闭)'; }
            })();
          `).catch(() => {});

          await notifyCheck(res);
          setTimeout(() => {
            safelyCloseWindow();
          }, 3000);
        }
      }
    } catch (e) {
      // ignore transient poll error
    } finally {
      isPolling = false;
    }
  }, 1500);

  loginWin.on('closed', () => {
    clearInterval(pollTimer);
    openLoginWindows.delete(url);
    if (!lastVerifiedLoggedIn) {
      notifyCheck();
    }
  });
}

const PLATFORM_COOKIE_DOMAINS = {
  wechat: WECHAT_COOKIE_DOMAINS,
  weixin: WECHAT_COOKIE_DOMAINS,
  zhihu: ['zhihu.com'],
  juejin: ['juejin.cn'],
  csdn: ['csdn.net'],
  baijiahao: ['baidu.com'],
  bilibili: ['bilibili.com'],
  xiaohongshu: ['xiaohongshu.com'],
  xhs: ['xiaohongshu.com'],
  cnblogs: ['cnblogs.com'],
  weibo: ['weibo.com'],
  yuque: ['yuque.com'],
  jianshu: ['jianshu.com'],
  segmentfault: ['segmentfault.com'],
  oschina: ['oschina.net'],
  toutiao: ['toutiao.com'],
  douban: ['douban.com'],
  imooc: ['imooc.com'],
  netease: ['163.com'],
  '51cto': ['51cto.com'],
  twitter: ['x.com', 'twitter.com'],
  sohu: ['sohu.com'],
  xueqiu: ['xueqiu.com'],
  eastmoney: ['eastmoney.com'],
  woshipm: ['woshipm.com'],
  infoq: ['infoq.cn'],
  tencentcloud: ['tencent.com'],
  nowcoder: ['nowcoder.com'],
  aliyun: ['aliyun.com'],
  leetcode: ['leetcode.cn'],
  douyin: ['douyin.com'],
  om: ['om.qq.com', 'qq.com'],
  sspai: ['sspai.com'],
  smzdm: ['smzdm.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com'],
  medium: ['medium.com'],
  devto: ['dev.to'],
  substack: ['substack.com'],
  dayu: ['dayu.com', 'uc.cn'],
  yidian: ['yidianzixun.com'],
  sohufocus: ['focus.cn', 'sohu.com'],
  wordpress: [],
  typecho: [],
  metaweblog: []
};

async function getWechatSessionCookies() {
  const [urlCookies, domainCookies] = await Promise.all([
    session.defaultSession.cookies.get({ url: 'https://mp.weixin.qq.com/' }).catch(() => []),
    session.defaultSession.cookies.get({ domain: 'mp.weixin.qq.com' }).catch(() => []),
  ]);
  const seen = new Set();
  const merged = [];
  for (const c of [...(urlCookies || []), ...(domainCookies || [])]) {
    if (!c || !c.name) continue;
    const key = `${c.domain || ''}|${c.path || ''}|${c.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(c);
  }
  return merged;
}

async function getOpenWechatLoginWindowState() {
  for (const win of openLoginWindows.values()) {
    if (!win || win.isDestroyed()) continue;
    let currentUrl = '';
    try {
      currentUrl = win.webContents.getURL() || '';
    } catch {
      continue;
    }
    if (!currentUrl.includes('mp.weixin.qq.com')) continue;
    const urlToken = extractWechatTokenFromUrl(currentUrl);
    let pageCommonData = null;
    if (urlToken || !isLoginPageUrl(currentUrl)) {
      try {
        pageCommonData = await win.webContents.executeJavaScript(`
          (function() {
            const d = window.wx && window.wx.commonData && window.wx.commonData.data;
            if (!d || typeof d !== 'object') return null;
            const thumb = document.querySelector('.weui-desktop-account__thumb');
            return {
              url: location.href,
              t: d.t ? String(d.t) : '',
              ticket: d.ticket ? String(d.ticket) : '',
              user_name: d.user_name ? String(d.user_name) : '',
              nick_name: d.nick_name_decode ? String(d.nick_name_decode) : (d.nick_name ? String(d.nick_name) : (d.real_nick_name_decode ? String(d.real_nick_name_decode) : (d.real_nick_name ? String(d.real_nick_name) : ''))),
              head_img: (thumb && thumb.src) ? String(thumb.src) : (d.head_img ? String(d.head_img) : '')
            };
          })();
        `).catch(() => null);
      } catch {
        pageCommonData = null;
      }
    }
    return {
      url: currentUrl,
      token: urlToken || (pageCommonData && /^\d{5,}$/.test(pageCommonData.t || '') ? pageCommonData.t : ''),
      pageCommonData
    };
  }
  return null;
}

async function hasAnyPlatformCookies(platformId) {
  if (platformId === 'wechat' || platformId === 'weixin') {
    try {
      const mpCookies = await getWechatSessionCookies();
      if (hasWechatAuthCookies(mpCookies)) return true;
      const openState = await getOpenWechatLoginWindowState();
      return Boolean(openState && openState.token);
    } catch {
      return true;
    }
  }
  const domains = PLATFORM_COOKIE_DOMAINS[platformId];
  if (!domains || domains.length === 0) return true;
  try {
    const checks = await Promise.all(
      domains.map((domain) => session.defaultSession.cookies.get({ domain }).catch(() => []))
    );
    return checks.some((list) => Array.isArray(list) && list.length > 0);
  } catch (e) {
    return true;
  }
}

async function checkSingleLoginWithTimeout(platformId, timeoutMs = 5000) {
  if (platformId === 'zip-download') {
    return { loggedIn: true, username: '本地下载', avatar: null };
  }

  // Fast-path (<1ms): if session has zero cookies for the platform's root domain, skip network call
  const hasCookies = await hasAnyPlatformCookies(platformId);
  if (!hasCookies) {
    return { loggedIn: false, fastSkipped: true };
  }

  let timerId = null;
  try {
    return await Promise.race([
      checkSingleLogin(platformId),
      new Promise((resolve) => {
        timerId = setTimeout(() => resolve({ loggedIn: false, timedOut: true }), timeoutMs);
      })
    ]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

/**
 * Check login status for platforms with bounded concurrency, per-platform timeout, and progressive callback
 */
async function checkAllLogins(platforms, options = {}) {
  const list = Array.isArray(platforms) && platforms.length > 0
    ? platforms
    : Object.keys(PLATFORM_NAMES);
  const { concurrency = 6, timeoutMs = 5000, onProgress } = options;

  const results = {};
  const total = list.length;
  let completed = 0;
  let nextIndex = 0;

  const runWorker = async () => {
    while (nextIndex < total) {
      const currentIdx = nextIndex++;
      const pId = list[currentIdx];
      const id = typeof pId === 'string' ? pId : pId?.id;
      if (!id) continue;

      let status;
      try {
        status = await checkSingleLoginWithTimeout(id, timeoutMs);
      } catch (err) {
        status = { loggedIn: false, error: err.message };
      }
      results[id] = status;
      completed++;

      if (typeof onProgress === 'function') {
        try {
          onProgress({ id, status, completed, total });
        } catch (e) {}
      }
    }
  };

  const workerCount = Math.min(concurrency, Math.max(1, total));
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  return results;
}

/**
 * Check single platform login with strict user verification
 */
async function checkSingleLogin(platformId) {
  try {
    if (platformId === 'zip-download') {
      return { loggedIn: true, username: '本地下载', avatar: null };
    }

    // 1. CSDN (csdn)
    if (platformId === 'csdn') {
      try {
        const nonce = crypto.randomUUID();
        const key = '203803574';
        const secret = '9znpamsyl2c7cdrr9sas0le9vbc3r6ba';
        const path = '/blog-console-api/v3/editor/getBaseInfo';
        const stringToSign = `GET\n*/*\n\n\n\nx-ca-key:${key}\nx-ca-nonce:${nonce}\n${path}`;
        const signature = await hmacSHA256Base64(secret, stringToSign);

        const response = await doFetch('https://bizapi.csdn.net/blog-console-api/v3/editor/getBaseInfo', {
          method: 'GET',
          headers: {
            'accept': '*/*',
            'x-ca-key': key,
            'x-ca-nonce': nonce,
            'x-ca-signature': signature,
            'x-ca-signature-headers': 'x-ca-key,x-ca-nonce'
          }
        });
        const json = await response.json();
        if (json && json.code === 200 && json.data && json.data.name) {
          return {
            loggedIn: true,
            userId: json.data.name,
            username: json.data.nickname || json.data.name,
            avatar: json.data.avatar
          };
        }
      } catch (e) {}

      // Fallback to user/info
      try {
        const res = await doFetch('https://bizapi.csdn.net/blog-console-api/v1/user/info', {
          headers: { 'Referer': 'https://mp.csdn.net/' }
        });
        const data = await res.json();
        if (data && data.data && data.data.username) {
          return {
            loggedIn: true,
            userId: data.data.username,
            username: data.data.nickname || data.data.username,
            avatar: data.data.avatar
          };
        }
      } catch (e) {}

      return { loggedIn: false };
    }

    // 2. 东方财富 (eastmoney)
    if (platformId === 'eastmoney') {
      const emCookies = await getActiveCookies({ domain: 'eastmoney.com' });
      const ct = await getCookieVal('https://mp.eastmoney.com', 'ct')
        || await getCookieVal('https://www.eastmoney.com', 'ct')
        || emCookies.find(c => c.name === 'ct')?.value;
      const ut = await getCookieVal('https://mp.eastmoney.com', 'ut')
        || await getCookieVal('https://www.eastmoney.com', 'ut')
        || emCookies.find(c => c.name === 'ut')?.value;
      if (!ct || !ut) return { loggedIn: false };

      try {
        const response = await doFetch(`https://caifuhaoapi.eastmoney.com/api/v2/getauthorinfo?platform=&ctoken=${encodeURIComponent(ct)}&utoken=${encodeURIComponent(ut)}`, {
          cache: 'no-store'
        });
        const json = await response.json().catch(() => null);
        if (json && (json.Success === 1 || json.Success === true) && json.Result && typeof json.Result === 'object') {
          const r = json.Result;
          const uid = r.relatedUid || r.accountId || r.uid || r.userId || r.id || r.authorId || r.cfhId;
          const nick = r.nickName || r.accountName || r.nickname || r.name || r.authorName || '';
          if (uid || nick) {
            const resolvedUid = String(uid || nick);
            const avatar = r.portrait || r.avatar || r.headImg || r.faceUrl
              || (uid ? `https://avator.eastmoney.com/qface/${uid}/360` : null);
            return {
              loggedIn: true,
              userId: resolvedUid,
              username: nick || '东方财富创作者',
              avatar
            };
          }
        }
      } catch (e) {}

      try {
        const gbRes = await doFetch(`https://gbapi.eastmoney.com/userinfo/api/user/UserInfo4jsonp?deviceid=100&version=100&plat=web&product=CFH&ctoken=${encodeURIComponent(ct)}&utoken=${encodeURIComponent(ut)}&callback=cb`, {
          cache: 'no-store'
        });
        if (gbRes.ok) {
          const raw = await gbRes.text();
          const match = raw.match(/^\s*[a-zA-Z0-9_$]+\s*\(([\s\S]*?)\)\s*;?\s*$/);
          const gbJson = JSON.parse(match ? match[1] : raw);
          if (gbJson && (gbJson.rc === 1 || gbJson.rc === '1' || gbJson.rc === true) && gbJson.user_id) {
            const uid = String(gbJson.user_id);
            return {
              loggedIn: true,
              userId: uid,
              username: gbJson.user_nickname || gbJson.user_name || '东方财富创作者',
              avatar: `https://avator.eastmoney.com/qface/${uid}/360`
            };
          }
        }
      } catch (e) {}

      return { loggedIn: false };
    }

    // 3. 语雀 (yuque)
    if (platformId === 'yuque') {
      const yqCookies = await getActiveCookies({ domain: 'yuque.com' });
      const ctoken = yqCookies.find(c => c.name === 'yuque_ctoken')?.value || await getCookieVal('https://www.yuque.com', 'yuque_ctoken');
      if (!ctoken) return { loggedIn: false };

      try {
        const mineRes = await doFetch('https://www.yuque.com/api/mine', {
          cache: 'no-store',
          headers: { 'x-csrf-token': ctoken, 'accept': 'application/json' }
        });
        if (mineRes.ok) {
          const mineJson = await mineRes.json().catch(() => null);
          const u = mineJson?.data;
          if (u && (u.id || u.login)) {
            return {
              loggedIn: true,
              userId: String(u.id || u.login),
              username: u.name || u.login || '语雀创作者',
              avatar: u.avatar_url || null
            };
          }
        }
      } catch (e) {}

      const response = await doFetch('https://www.yuque.com/api/mine/common_used', {
        cache: 'no-store',
        headers: { 'x-csrf-token': ctoken }
      });
      const json = await response.json().catch(() => null);
      if (json && json.data && Array.isArray(json.data.books) && json.data.books.length > 0) {
        const book = json.data.books[0];
        if (book && book.user) {
          return {
            loggedIn: true,
            userId: String(book.user.id),
            username: book.user.name,
            avatar: book.user.avatar_url
          };
        }
      }
      return { loggedIn: false };
    }

    // 4. 百家号 (baijiahao)
    if (platformId === 'baijiahao') {
      const response = await doFetch(`https://baijiahao.baidu.com/builder/app/appinfo?_=${Date.now()}`);
      const json = await response.json();
      if (json && json.errmsg === 'success' && json.data && json.data.user) {
        return {
          loggedIn: true,
          userId: json.data.user.userid,
          username: json.data.user.name,
          avatar: json.data.user.avatar
        };
      }
      return { loggedIn: false };
    }

    // 5. 哔哩哔哩 (bilibili)
    if (platformId === 'bilibili') {
      const response = await doFetch('https://api.bilibili.com/x/web-interface/nav?build=0&mobi_app=web');
      const json = await response.json();
      if (json && json.code === 0 && json.data && json.data.isLogin === true) {
        return {
          loggedIn: true,
          userId: String(json.data.mid),
          username: json.data.uname,
          avatar: json.data.face
        };
      }
      return { loggedIn: false };
    }

    // 5.1 小红书 (xiaohongshu)
    if (platformId === 'xiaohongshu' || platformId === 'xhs') {
      try {
        const webSession = await getCookieVal('https://creator.xiaohongshu.com', 'web_session')
          || await getCookieVal('https://www.xiaohongshu.com', 'web_session')
          || await getCookieVal('https://xiaohongshu.com', 'web_session')
          || '';
        const creatorSession = await getCookieVal('https://creator.xiaohongshu.com', 'access-token-creator.xiaohongshu.com')
          || await getCookieVal('https://creator.xiaohongshu.com', 'galaxy_creator_session_id')
          || await getCookieVal('https://creator.xiaohongshu.com', 'galaxy_creator_session')
          || await getCookieVal('https://creator.xiaohongshu.com', 'galaxy.creator.session')
          || await getCookieVal('https://creator.xiaohongshu.com', 'customer-sso-sid')
          || '';

        if (!webSession && !creatorSession) {
          return { loggedIn: false };
        }

        const extractUser = (json, isCreatorApi = false) => {
          if (!json) return null;
          if (json.code !== 0 && json.success !== true) return null;
          const d = json.data;
          if (!d || typeof d !== 'object') return null;
          if (d.guest === true || d.isGuest === true || d.is_guest === true || d.loggedIn === false || d.logged_in === false) {
            return null;
          }
          const u = d.userInfo || d.user || d.creatorInfo || d.creator || d.personalInfo || d.userPageData || d;
          if (!u || typeof u !== 'object') return null;
          if (u.guest === true || u.isGuest === true || u.is_guest === true || u.loggedIn === false || u.logged_in === false) {
            return null;
          }
          const nickname = String(u.nickname || u.userName || u.user_name || u.name || u.nickName || d.nickname || d.userName || '').trim();
          const userId = String(u.user_id || u.userId || u.redId || u.red_id || u.id || d.user_id || d.userId || '').trim();
          const avatar = u.avatar || u.userAvatar || u.images || u.imageb || u.image || u.head_img || u.avatar_url || d.avatar || d.userAvatar || d.images || null;

          if (!isCreatorApi && !nickname && d.guest !== false && u.guest !== false) {
            return null;
          }
          if (nickname || userId) {
            return {
              loggedIn: true,
              userId,
              username: nickname || `小红书用户${userId ? userId.slice(-4) : ''}`,
              avatar
            };
          }
          return null;
        };

        let explicitGuest = false;
        const fetchJsonCheck = async (url, isCreatorApi) => {
          try {
            const response = await doFetch(url, {
              headers: {
                'accept': 'application/json, text/plain, */*',
                'referer': isCreatorApi ? 'https://creator.xiaohongshu.com/' : 'https://www.xiaohongshu.com/'
              }
            });
            if (!response.ok) return null;
            const json = await response.json().catch(() => null);
            if (!json) return null;
            if (!isCreatorApi && json.data && (json.data.guest === true || json.data.isGuest === true || json.data.is_guest === true)) {
              explicitGuest = true;
              return null;
            }
            return extractUser(json, isCreatorApi);
          } catch (e) {
            return null;
          }
        };

        const results = await Promise.all([
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/user/info', true),
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/creator/user/info', true),
          fetchJsonCheck('https://creator.xiaohongshu.com/api/galaxy/creator/home/personal_info', true),
          fetchJsonCheck('https://edith.xiaohongshu.com/api/sns/web/v2/user/me', false),
          fetchJsonCheck('https://www.xiaohongshu.com/api/sns/web/v2/user/me', false),
          fetchJsonCheck('https://edith.xiaohongshu.com/api/sns/web/v1/user/selfinfo', false)
        ]);
        const verified = results.find(r => r && r.loggedIn);
        if (verified) return verified;

        if (!explicitGuest && webSession.trim().length > 15) {
          try {
            const respExplore = await doFetch('https://www.xiaohongshu.com/explore', {
              headers: {
                'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'referer': 'https://www.xiaohongshu.com/'
              }
            });
            const html = await respExplore.text();
            const m = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*(?:;|<\/script>)/);
            if (m) {
              const state = JSON.parse(m[1].replace(/:\s*undefined\b/g, ':null'));
              const userSlice = state && state.user;
              if (userSlice && userSlice.loggedIn === true) {
                const u = userSlice.userInfo || userSlice.userPageData || userSlice;
                if (u && u.guest !== true) {
                  const nickname = String(u.nickname || u.userName || '').trim();
                  const userId = String(u.userId || u.user_id || u.redId || '').trim();
                  if (nickname || userId) {
                    return {
                      loggedIn: true,
                      userId,
                      username: nickname || `小红书用户${userId.slice(-4)}`,
                      avatar: u.images || u.avatar || u.image || null
                    };
                  }
                }
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 6. 开源中国 (oschina)
    if (platformId === 'oschina') {
      const response = await doFetch('https://apiv1.oschina.net/oschinapi/user/myDetails');
      const json = await response.json();
      if (json && json.success === true && json.result && json.result.userId) {
        return {
          loggedIn: true,
          userId: String(json.result.userId),
          username: json.result.userVo ? json.result.userVo.name : String(json.result.userId),
          avatar: json.result.userVo ? json.result.userVo.portraitUrl : null
        };
      }
      return { loggedIn: false };
    }

    // 7. 搜狐号 (sohu)
    if (platformId === 'sohu') {
      const sohuCookies = await getActiveCookies({ domain: 'sohu.com' });
      const mpToken = await getCookieVal('https://mp.sohu.com', 'mpToken')
        || sohuCookies.find(c => c.name === 'mpToken')?.value || '';
      const mpCv = await getCookieVal('https://mp.sohu.com', 'mp-cv')
        || sohuCookies.find(c => c.name === 'mp-cv')?.value || '';

      const sohuHeaders = {
        accept: 'application/json, text/plain, */*',
        'x-requested-with': 'XMLHttpRequest'
      };
      if (mpToken) sohuHeaders['mpToken'] = mpToken;
      if (mpCv) sohuHeaders['mp-cv'] = mpCv;

      const parseSohuAccounts = (json) => {
        if (!json || typeof json !== 'object') return [];
        const isOk = json.code === 2000000 || json.code === 0 || json.code === 200 || json.success === true;
        if (!isOk) return [];
        const d = json.data;
        if (!d) return [];
        const accounts = [];
        const list = Array.isArray(d) ? d : (Array.isArray(d.data) ? d.data : null);
        if (list) {
          for (const item of list) {
            if (item && Array.isArray(item.accounts)) {
              accounts.push(...item.accounts.filter(Boolean));
            } else if (item && (item.id || item.accountId || item.nickName || item.name)) {
              accounts.push(item);
            }
          }
        } else if (typeof d === 'object' && (d.id || d.accountId || d.nickName || d.name)) {
          accounts.push(d);
        }
        return accounts;
      };

      const endpoints = [
        `https://mp.sohu.com/mpbp/bp/account/listV2?_=${Date.now()}`,
        `https://mp.sohu.com/mpbp/bp/account/list?_=${Date.now()}`,
        `https://mp.sohu.com/mpbp/bp/account/info?_=${Date.now()}`
      ];

      for (const url of endpoints) {
        try {
          const response = await doFetch(url, { cache: 'no-store', headers: sohuHeaders });
          if (!response.ok) continue;
          const json = await response.json().catch(() => null);
          const accounts = parseSohuAccounts(json);
          if (accounts.length > 0) {
            const mainAcc = accounts[0];
            const uid = mainAcc.id || mainAcc.accountId || mainAcc.userId || '';
            const nick = mainAcc.nickName || mainAcc.accountName || mainAcc.name || '搜狐号创作者';
            return {
              loggedIn: true,
              userId: String(uid || nick),
              username: nick + (accounts.length > 1 ? ` (共${accounts.length}个子账号)` : ''),
              avatar: mainAcc.avatar || mainAcc.headImg || null
            };
          }
        } catch (e) {}
      }
      return { loggedIn: false };
    }

    // 8. 知乎 (zhihu)
    if (platformId === 'zhihu') {
      const response = await doFetch('https://www.zhihu.com/api/v4/me', {
        headers: { 'x-requested-with': 'fetch' }
      });
      const json = await response.json();
      if (json && json.id) {
        return {
          loggedIn: true,
          userId: json.id,
          username: json.name,
          avatar: json.avatar_url
        };
      }
      return { loggedIn: false };
    }

    // 9. 稀土掘金 (juejin)
    if (platformId === 'juejin') {
      const response = await doFetch('https://api.juejin.cn/user_api/v1/user/get');
      const json = await response.json();
      if (json && json.data && json.data.user_id) {
        return {
          loggedIn: true,
          userId: json.data.user_id,
          username: json.data.user_name,
          avatar: json.data.avatar_large
        };
      }
      return { loggedIn: false };
    }

    // 10. 慕课网 (imooc)
    if (platformId === 'imooc') {
      const response = await doFetch('https://www.imooc.com/u/card');
      const text = await response.text();
      const match = text.match(/^[^(]*\(([\s\S]+)\)[^)]*$/);
      if (match) {
        const json = JSON.parse(match[1]);
        if (json && json.result === 0 && json.data) {
          return {
            loggedIn: true,
            userId: String(json.data.uid),
            username: json.data.nickname,
            avatar: json.data.img
          };
        }
      }
      return { loggedIn: false };
    }

    // 11. 人人都是产品经理 (woshipm)
    if (platformId === 'woshipm') {
      const response1 = await doFetch('https://www.woshipm.com/writing');
      const html1 = await response1.text();
      const uidMatch = html1.match(/var\s+userSettings\s*=\s*\{[^}]*"uid"\s*:\s*"(\d+)"/);
      if (!uidMatch) return { loggedIn: false };

      const uid = uidMatch[1];
      const response2 = await doFetch(`https://www.woshipm.com/api2/user/profile?uid=${uid}`, {
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
      const json2 = await response2.json();
      if (json2 && json2.CODE === 200 && json2.RESULT && json2.RESULT.userInfoVo && json2.RESULT.userInfoVo.uid) {
        return {
          loggedIn: true,
          userId: String(json2.RESULT.userInfoVo.uid),
          username: json2.RESULT.userInfoVo.nickName,
          avatar: json2.RESULT.userInfoVo.avartar
        };
      }
      return { loggedIn: false };
    }

    // 12. 微信公众号 (wechat / weixin)
    if (platformId === 'wechat' || platformId === 'weixin') {
      const mpCookies = await getWechatSessionCookies();
      const openWinState = await getOpenWechatLoginWindowState();
      const hasAuthCookie = hasWechatAuthCookies(mpCookies);

      if (!hasAuthCookie && !(openWinState && openWinState.token)) {
        return { loggedIn: false };
      }

      const wechatFetchHeaders = {
        'User-Agent': DESKTOP_CHROME_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Cache-Control': 'no-cache'
      };

      // Strategy 1: If login window already landed on mp.weixin.qq.com with a token, verify /cgi-bin/home directly
      if (openWinState && openWinState.token) {
        try {
          const homeUrl = `https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=${openWinState.token}`;
          const homeRes = await doFetch(homeUrl, {
            redirect: 'follow',
            cache: 'no-store',
            headers: wechatFetchHeaders
          }, 4500);
          const homeFinalUrl = homeRes.url || homeUrl;
          const homeHtml = await homeRes.text();
          const parsedHome = parseWechatHomeResponse({ finalUrl: homeFinalUrl, html: homeHtml });
          if (parsedHome.loggedIn) {
            return {
              loggedIn: true,
              userId: parsedHome.userId,
              username: parsedHome.username,
              avatar: parsedHome.avatar
            };
          }
        } catch (e) {}

        // If the open login window itself already rendered wx.commonData with identity & token, trust it when cookies exist
        const pd = openWinState.pageCommonData;
        if (pd && /^\d{5,}$/.test(pd.t || '') && (pd.user_name || pd.nick_name || pd.ticket)) {
          let avatar = pd.head_img || null;
          if (avatar && avatar.startsWith('http://')) {
            avatar = avatar.replace('http://', 'https://');
          }
          return {
            loggedIn: true,
            userId: pd.user_name || 'wechat',
            username: pd.nick_name || pd.user_name || '微信公众号',
            avatar
          };
        }
      }

      // Strategy 2: Fetch root URL (follows 302 -> /cgi-bin/home?...&token=...)
      let lastFinalUrl = '';
      let lastHtml = '';
      let rootFetchFailed = false;
      try {
        const response = await doFetch('https://mp.weixin.qq.com/', {
          redirect: 'follow',
          cache: 'no-store',
          headers: wechatFetchHeaders
        }, 4500);
        lastFinalUrl = response.url || 'https://mp.weixin.qq.com/';
        lastHtml = await response.text();
        const parsed = parseWechatHomeResponse({ finalUrl: lastFinalUrl, html: lastHtml });
        if (parsed.loggedIn) {
          return {
            loggedIn: true,
            userId: parsed.userId,
            username: parsed.username,
            avatar: parsed.avatar
          };
        }

        // Strategy 2b: Follow meta-refresh / JS redirect if root page redirected in-script
        const jsRedirectUrl = extractWechatRedirectUrl(lastHtml, lastFinalUrl);
        if (jsRedirectUrl) {
          const redirectedRes = await doFetch(jsRedirectUrl, {
            redirect: 'follow',
            cache: 'no-store',
            headers: wechatFetchHeaders
          }, 4500);
          const parsedRedirected = parseWechatHomeResponse({
            finalUrl: redirectedRes.url || jsRedirectUrl,
            html: await redirectedRes.text()
          });
          if (parsedRedirected.loggedIn) {
            return {
              loggedIn: true,
              userId: parsedRedirected.userId,
              username: parsedRedirected.username,
              avatar: parsedRedirected.avatar
            };
          }
        }
      } catch (e) {
        rootFetchFailed = true;
      }

      // Strategy 3: Strict cookie-backed fallback ONLY when root was not a login page
      if (hasAuthCookie && (rootFetchFailed || (!isLoginPageUrl(lastFinalUrl) && !isLoginPageHtml(lastHtml)))) {
        const fallback = buildWechatCookieFallbackStatus(mpCookies);
        if (fallback) {
          return fallback;
        }
      }

      return { loggedIn: false };
    }

    // 13. 博客园 (cnblogs)
    if (platformId === 'cnblogs') {
      const response = await doFetch('https://home.cnblogs.com/user/CurrentUserInfo', { cache: 'no-store' });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('account.cnblogs.com')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const uidMatch = html.match(/href="\/u\/([^\/]+)\/"/);
      if (uidMatch) {
        const uid = uidMatch[1];
        const avatarMatch = html.match(/<img[^>]+class="pfs"[^>]+src="([^"]+)"/);
        return {
          loggedIn: true,
          userId: uid,
          username: uid,
          avatar: avatarMatch ? avatarMatch[1] : null
        };
      }
      return { loggedIn: false };
    }

    // 14. 51CTO (51cto)
    if (platformId === '51cto') {
      const response = await doFetch('https://blog.51cto.com/blogger/publish', { redirect: 'follow', cache: 'no-store' });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('home.51cto.com/index') || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      if (html.includes('请登录') || html.includes('扫码登录')) {
        return { loggedIn: false };
      }

      const decode51CtoText = (raw) => {
        if (!raw) return '';
        let s = String(raw).trim();
        if (s.includes('\\u') || s.includes('\\/')) {
          try {
            s = JSON.parse(`"${s.replace(/"/g, '\\"')}"`);
          } catch {}
        }
        return s
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .replace(/\s+/g, ' ')
          .trim();
      };

      const isValid51CtoNickname = (candidate, uidStr) => {
        const clean = decode51CtoText(candidate);
        if (!clean || clean.length > 40) return '';
        if (uidStr && clean === uidStr) return '';
        if (/^(?:u_)?\d+$/.test(clean)) return '';
        if (/^(?:51cto|51cto博客|博客|avatar|头像|logo|首页|请登录|登录|扫码登录|写文章|发布文章)$/i.test(clean)) return '';
        return clean;
      };

      const extract51CtoNickname = (pageHtml, uidStr, isProfilePage = false) => {
        if (!pageHtml) return '';
        const userBlockMatch = pageHtml.match(/<li class="more user">([\s\S]*?)<\/li>/);
        if (userBlockMatch) {
          const block = userBlockMatch[1];
          const attrMatch = block.match(/<(?:img|a)[^>]+(?:alt|title)="([^"]+)"/);
          const validAttr = attrMatch ? isValid51CtoNickname(attrMatch[1], uidStr) : '';
          if (validAttr) return validAttr;
          const spanMatch = block.match(/<(?:span|p|em|i)[^>]*>([^<]+)<\/(?:span|p|em|i)>/);
          const validSpan = spanMatch ? isValid51CtoNickname(spanMatch[1], uidStr) : '';
          if (validSpan) return validSpan;
        }

        const jsonPatterns = [
          /"(?:nickname|nick_name|nickName|nick|blog_name|blogName|user_name|userName|real_name|realName)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/gi,
          /\b(?:nickname|nickName|userName|blogName)\s*[:=]\s*['"]([^'"]+)['"]/gi
        ];
        for (const regex of jsonPatterns) {
          let m;
          while ((m = regex.exec(pageHtml)) !== null) {
            const valid = isValid51CtoNickname(m[1], uidStr);
            if (valid) return valid;
          }
        }

        if (isProfilePage) {
          const cardPatterns = [
            /<(?:h[1-3]|div|p|span|a)[^>]*class="[^"]*(?:nick[-_]?name|user[-_]?name|author[-_]?name|blogger[-_]?name|blog[-_]?name|header[-_]?name|profile[-_]?name|\bname\b)[^"]*"[^>]*>([\s\S]{1,120}?)<\/(?:h[1-3]|div|p|span|a)>/gi,
            /<h1[^>]*>([\s\S]{1,120}?)<\/h1>/gi
          ];
          for (const regex of cardPatterns) {
            let m;
            while ((m = regex.exec(pageHtml)) !== null) {
              const valid = isValid51CtoNickname(m[1], uidStr);
              if (valid) return valid;
            }
          }

          const metaOgTitle = pageHtml.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
          const titleTag = pageHtml.match(/<title>([\s\S]{1,160}?)<\/title>/i);
          for (const rawTitle of [metaOgTitle && metaOgTitle[1], titleTag && titleTag[1]]) {
            if (!rawTitle) continue;
            const stripped = decode51CtoText(rawTitle)
              .replace(/(?:的个人主页|的博客|的文章|的专栏)?\s*(?:[-_|–—]\s*51CTO.*|_51CTO.*)$/i, '')
              .trim();
            const valid = isValid51CtoNickname(stripped, uidStr);
            if (valid) return valid;
          }
        }

        return '';
      };

      const userMatch = html.match(/<li class="more user">\s*<a[^>]*href="([^"]+)"[^>]*>\s*<img[^>]*src="([^"]+)"/);
      const altUidMatch = html.match(/blog\.51cto\.com\/(u_\d+|\d{5,})/) || html.match(/"user_id"\s*:\s*"?([1-9]\d+)"?/);
      let userLink = userMatch ? userMatch[1] : '';
      let avatar = userMatch ? userMatch[2] : null;
      if (avatar && avatar.startsWith('//')) avatar = `https:${avatar}`;
      if (userLink && userLink.startsWith('//')) userLink = `https:${userLink}`;

      const uidFromLink = userLink
        ? userLink.split('?')[0].split('#')[0].split('/').filter(Boolean).pop()
        : '';
      const uid = uidFromLink || (altUidMatch ? altUidMatch[1] : '');
      if (!uid) {
        return { loggedIn: false };
      }

      let nickname = extract51CtoNickname(html, uid, false);
      if (!nickname) {
        const numericUid = String(uid).replace(/^u_/, '');
        const profileUrls = [];
        if (userLink && /^https?:\/\//i.test(userLink)) profileUrls.push(userLink);
        if (/^\d+$/.test(numericUid)) {
          const uUrl = `https://blog.51cto.com/u_${numericUid}`;
          const directUrl = `https://blog.51cto.com/${numericUid}`;
          if (!profileUrls.includes(uUrl)) profileUrls.push(uUrl);
          if (!profileUrls.includes(directUrl)) profileUrls.push(directUrl);
        } else {
          const slugUrl = `https://blog.51cto.com/${uid}`;
          if (!profileUrls.includes(slugUrl)) profileUrls.push(slugUrl);
        }
        profileUrls.push('https://home.51cto.com/home');

        for (const profileUrl of profileUrls) {
          try {
            const pRes = await doFetch(profileUrl, { redirect: 'follow', cache: 'no-store' });
            const pFinal = pRes.url || '';
            if (!pRes.ok || pFinal.includes('/login')) continue;
            const pHtml = await pRes.text();
            nickname = extract51CtoNickname(pHtml, uid, true);
            if (!avatar) {
              const pAvatar = pHtml.match(/<div[^>]*class="[^"]*(?:avatar|user-pic|head-img)[^"]*"[^>]*>\s*<img[^>]*src="([^"]+)"/i);
              if (pAvatar && pAvatar[1]) {
                avatar = pAvatar[1].startsWith('//') ? `https:${pAvatar[1]}` : pAvatar[1];
              }
            }
            if (nickname) break;
          } catch {}
        }
      }

      return {
        loggedIn: true,
        userId: uid,
        username: nickname || uid,
        avatar: avatar || null
      };
    }

    // 15. 豆瓣 (douban)
    if (platformId === 'douban') {
      try {
        const [urlCookies, domCookies] = await Promise.all([
          getActiveCookies({ url: 'https://www.douban.com' }),
          getActiveCookies({ domain: 'douban.com' })
        ]);
        const dbCookies = [...(urlCookies || []), ...(domCookies || [])];
        const dbcl2Cookie = dbCookies.find(c => c && c.name === 'dbcl2' && c.value);
        const ckCookie = dbCookies.find(c => c && c.name === 'ck' && c.value);
        if (!dbcl2Cookie) return { loggedIn: false };
        const uidFromCookie = (dbcl2Cookie.value.replace(/^"|"$/g, '').split(':')[0] || '').trim();
        const decodeEscaped = (raw) => {
          if (!raw) return '';
          return String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        };
        const isGenericTitle = (t) => !t || /^(豆瓣|登录|403|Forbidden|页面不存在|安全验证)/i.test(t.trim()) || t.includes('登录');
        const htmlHeaders = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };
        let explicitLoggedOut = false;

        // 1. Primary: probe /topic/create?subtype=note using field-level regexes (avoids nested-brace JSON.parse crash)
        try {
          const topicRes = await doFetch('https://www.douban.com/topic/create?subtype=note', {
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          const topicUrl = topicRes.url || '';
          if (topicUrl.includes('accounts.douban.com') || topicUrl.includes('/login')) {
            explicitLoggedOut = true;
          } else if (topicRes.ok) {
            const topicHtml = await topicRes.text();
            const extractBalancedJsonObject = (src, startIdx) => {
              if (startIdx < 0 || src[startIdx] !== '{') return null;
              let depth = 0, inStr = false, esc = false;
              for (let i = startIdx; i < src.length && i < startIdx + 4000; i++) {
                const ch = src[i];
                if (inStr) {
                  if (esc) esc = false;
                  else if (ch === '\\') esc = true;
                  else if (ch === '"') inStr = false;
                } else {
                  if (ch === '"') inStr = true;
                  else if (ch === '{') depth++;
                  else if (ch === '}') {
                    depth--;
                    if (depth === 0) return src.slice(startIdx, i + 1);
                  }
                }
              }
              return null;
            };
            const userKeyMatch = topicHtml.match(/(?:^|[,{\s])"?user"?\s*:\s*\{/);
            if (userKeyMatch) {
              const braceIdx = userKeyMatch.index + userKeyMatch[0].length - 1;
              const balanced = extractBalancedJsonObject(topicHtml, braceIdx);
              if (balanced) {
                try {
                  const userObj = JSON.parse(balanced);
                  if (userObj && (userObj.id || userObj.name)) {
                    return {
                      loggedIn: true,
                      userId: String(userObj.id || uidFromCookie || ''),
                      username: userObj.name || uidFromCookie || '豆瓣用户',
                      avatar: userObj.avatar ? String(userObj.avatar).replace(/\\\//g, '/') : null
                    };
                  }
                } catch (e) {}
              }
            }
            const userIdMatch =
              topicHtml.match(/user\s*:\s*\{\s*"id"\s*:\s*"(\d+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,300}?"id"\s*:\s*"?(\d+)"?/);
            const userNameMatch =
              topicHtml.match(/user\s*:\s*\{[\s\S]{0,600}?"name"\s*:\s*"([^"]+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,600}?"name"\s*:\s*"([^"]+)"/);
            const avatarMatch =
              topicHtml.match(/user\s*:\s*\{[\s\S]{0,600}?"avatar"\s*:\s*"([^"]+)"/) ||
              topicHtml.match(/"user"\s*:\s*\{[\s\S]{0,600}?"avatar"\s*:\s*"([^"]+)"/);
            if (userIdMatch || userNameMatch) {
              return {
                loggedIn: true,
                userId: String((userIdMatch && userIdMatch[1]) || uidFromCookie || ''),
                username: decodeEscaped(userNameMatch ? userNameMatch[1] : '') || uidFromCookie || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1].replace(/\\\//g, '/') : null
              };
            }
          }
        } catch (e) {}

        // 2. Fallback: /mine/ redirect
        try {
          const response = await doFetch('https://www.douban.com/mine/', {
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          const finalUrl = response.url || '';
          if (finalUrl.includes('accounts.douban.com') || finalUrl.includes('/login')) {
            explicitLoggedOut = true;
            return { loggedIn: false };
          }
          if (response.ok) {
            const html = await response.text();
            const peopleMatch = finalUrl.match(/\/people\/([^/?#]+)/);
            const uid = (peopleMatch && peopleMatch[1]) || uidFromCookie;
            const navAccountMatch = html.match(/class="nav-user-account"[\s\S]*?<span>([^<]+?)的帐号<\/span>/i);
            const titleMatch = html.match(/<title>\s*([^<\n]+?)\s*<\/title>/i);
            const validTitle = titleMatch && !isGenericTitle(titleMatch[1]) ? titleMatch[1].trim() : '';
            const avatarMatch =
              html.match(/class="userface"[^>]*src="([^"]+)"/i) ||
              html.match(/src="(https:\/\/img\d+\.doubanio\.com\/icon\/u[^"]+)"/i);
            if (peopleMatch || (navAccountMatch && navAccountMatch[1]) || validTitle) {
              return {
                loggedIn: true,
                userId: uid || '',
                username: (navAccountMatch && navAccountMatch[1] ? navAccountMatch[1].trim() : '') || validTitle || uid || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1] : null
              };
            }
          }
        } catch (e) {}

        // 3. Fallback: homepage nav-user-account
        try {
          const homeRes = await doFetch('https://www.douban.com/', {
            redirect: 'follow',
            cache: 'no-store',
            headers: htmlHeaders
          });
          if (homeRes.ok) {
            const homeHtml = await homeRes.text();
            const navAccountMatch = homeHtml.match(/class="nav-user-account"[\s\S]*?<span>([^<]+?)的帐号<\/span>/i);
            const avatarMatch =
              homeHtml.match(/class="userface"[^>]*src="([^"]+)"/i) ||
              homeHtml.match(/src="(https:\/\/img\d+\.doubanio\.com\/icon\/u[^"]+)"/i);
            if (navAccountMatch && navAccountMatch[1]) {
              return {
                loggedIn: true,
                userId: uidFromCookie || '',
                username: navAccountMatch[1].trim() || uidFromCookie || '豆瓣用户',
                avatar: avatarMatch ? avatarMatch[1] : null
              };
            }
            if (/class="nav-login"/i.test(homeHtml) && /accounts\.douban\.com\/passport\/login/i.test(homeHtml)) {
              explicitLoggedOut = true;
            }
          }
        } catch (e) {}

        // 4. Verified cookie-pair fallback
        if (!explicitLoggedOut && /^\d+$/.test(uidFromCookie) && ckCookie) {
          return {
            loggedIn: true,
            userId: uidFromCookie,
            username: uidFromCookie,
            avatar: null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 16. 思否 (segmentfault)
    if (platformId === 'segmentfault') {
      const response = await doFetch('https://segmentfault.com/user/settings', { redirect: 'follow', cache: 'no-store' });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('/user/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const uidMatch = html.match(/href="\/u\/([^"]+)"/);
      if (uidMatch) {
        const uid = uidMatch[1];
        const avatarMatch = html.match(/src="(https:\/\/avatar-static\.segmentfault\.com\/[^"]+)"/);
        return {
          loggedIn: true,
          userId: uid,
          username: uid,
          avatar: avatarMatch ? avatarMatch[1] : null
        };
      }
      return { loggedIn: false };
    }

    // 17. 微博 (weibo)
    if (platformId === 'weibo') {
      const response = await doFetch('https://card.weibo.com/article/v5/editor', { redirect: 'follow', cache: 'no-store' });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('passport.weibo.com') || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const configMatch = html.match(/config:\s*JSON\.parse\('(.+?)'\)/);
      if (configMatch) {
        let jsonStr = configMatch[1];
        jsonStr = jsonStr.replace(/\\'/g, "'").replace(/\\\\/g, "\\");
        const config = JSON.parse(jsonStr);
        if (config && config.uid) {
          return {
            loggedIn: true,
            userId: String(config.uid),
            username: config.nick,
            avatar: config.avatar_large
          };
        }
      }
      return { loggedIn: false };
    }

    // 18. 雪球 (xueqiu)
    if (platformId === 'xueqiu') {
      const response = await doFetch('https://mp.xueqiu.com/writeV2', { redirect: 'follow', cache: 'no-store' });
      const finalUrl = response.url || '';
      if (!response.ok || finalUrl.includes('/login')) {
        return { loggedIn: false };
      }
      const html = await response.text();
      const userMatch = html.match(/window\.UOM_CURRENTUSER\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
      if (userMatch) {
        const stateJson = JSON.parse(userMatch[1]);
        if (stateJson && stateJson.currentUser && stateJson.currentUser.id) {
          const u = stateJson.currentUser;
          let avatar = '';
          if (u.profile_image_url) {
            avatar = 'https:' + u.photo_domain + u.profile_image_url.split(',')[0];
          }
          return {
            loggedIn: true,
            userId: String(u.id),
            username: u.screen_name,
            avatar: avatar
          };
        }
      }
      return { loggedIn: false };
    }

    // 19. 今日头条 (toutiao)
    if (platformId === 'toutiao') {
      const extractToutiaoProfile = (json) => {
        if (!json || (json.code !== 0 && json.err_no !== 0 && json.message !== 'success')) return null;
        const d = json.data;
        if (!d || typeof d !== 'object' || d.is_login === false) return null;
        const userObj = (d.user && typeof d.user === 'object') ? d.user : {};
        const mediaObj = (d.media && typeof d.media === 'object') ? d.media : {};
        const rawUid = mediaObj.id || mediaObj.media_id || userObj.id || userObj.user_id || d.user_id || d.author_id || d.media_id || '';
        const uid = rawUid && String(rawUid) !== '0' ? String(rawUid) : '';
        const name = String(
          mediaObj.name || mediaObj.screen_name ||
          userObj.screen_name || userObj.name || userObj.user_name ||
          d.author_name || d.user_name || d.screen_name || d.name || ''
        ).trim();
        if (!uid && !name) return null;
        return {
          loggedIn: true,
          userId: uid,
          username: name || '今日头条创作者',
          avatar: mediaObj.avatar_url || userObj.avatar_url || d.avatar_url || d.user_avatar || d.avatar || null
        };
      };

      for (const [apiUrl, referer] of [
        ['https://mp.toutiao.com/mp/agw/media/get_media_info', 'https://mp.toutiao.com/profile_v4/index'],
        ['https://mp.toutiao.com/mp/agw/creator_center/user_info', 'https://mp.toutiao.com/profile_v4/index'],
        ['https://www.toutiao.com/api/pc/user/info', 'https://www.toutiao.com/']
      ]) {
        try {
          const res = await doFetch(apiUrl, {
            headers: {
              'Accept': 'application/json, text/plain, */*',
              'Referer': referer
            }
          });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const profile = extractToutiaoProfile(json);
            if (profile) return profile;
          }
        } catch (e) {}
      }

      return { loggedIn: false };
    }

    // 20. InfoQ (infoq)
    if (platformId === 'infoq') {
      try {
        const apiRes = await doFetch('https://xie.infoq.cn/public/v1/user/get_user', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'content-type': 'application/json', 'accept': 'application/json' },
          body: '{}'
        });
        if (apiRes.ok) {
          const json = await apiRes.json().catch(() => null);
          if (json && json.code === 0 && json.data && (json.data.uid || json.data.nickname)) {
            return {
              loggedIn: true,
              userId: String(json.data.uid || ''),
              username: json.data.nickname || json.data.username || 'InfoQ 创作者',
              avatar: json.data.avatar || null
            };
          }
          if (json && json.code !== 0) {
            return { loggedIn: false };
          }
        }
      } catch (e) {}

      try {
        const response = await doFetch('https://xie.infoq.cn/draft', { redirect: 'follow', cache: 'no-store' });
        const finalUrl = response.url || '';
        if (!response.ok || finalUrl.includes('login') || finalUrl.includes('signin')) {
          return { loggedIn: false };
        }
        const html = await response.text();
        if (html.includes('"isLogin":true') || html.includes('isLogin: true')) {
          const userMatch = html.match(/"nickname":\s*"([^"]+)"/) || html.match(/"nickName":\s*"([^"]+)"/);
          return { loggedIn: true, username: (userMatch && userMatch[1] && userMatch[1] !== 'null') ? userMatch[1] : 'InfoQ 创作者' };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 22. 腾讯云 (tencentcloud)
    if (platformId === 'tencentcloud' || platformId === 'tencent-cloud') {
      try {
        const isValidTencentNickname = (raw) => {
          const s = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!s || s === 'null' || s === 'undefined' || s.length > 40) return '';
          if (/^\d+$/.test(s)) return '';
          if (/^(?:腾讯云|腾讯云开发者|腾讯云创作者|腾讯云开发者社区|个人中心|登录|注册)$/i.test(s)) return '';
          return s;
        };

        const extractTencentFromHtml = (html) => {
          if (!html) return { uid: '', nickname: '', avatar: null };
          const uidMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"uid"\s*:\s*(\d+)/) ||
            html.match(/"uid"\s*:\s*"?(\d{4,})"?/);
          const nickMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"session"\s*:\s*\{[^}]*?"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"nickName"\s*:\s*"([^"]+)"/) ||
            html.match(/"userName"\s*:\s*"([^"]+)"/) ||
            html.match(/"username"\s*:\s*"([^"]+)"/) ||
            html.match(/class="[^"]*uc-hero-name[^"]*"[^>]*>([\s\S]*?)<\/h\d>/i) ||
            html.match(/<title>\s*([\s\S]*?)\s*-\s*个人中心\s*-/i);
          const avatarMatch =
            html.match(/"userInfo"\s*:\s*\{[^}]*?"avatarUrl"\s*:\s*"([^"]+)"/) ||
            html.match(/"avatarUrl"\s*:\s*"([^"]+)"/);
          return {
            uid: uidMatch ? uidMatch[1] : '',
            nickname: nickMatch ? isValidTencentNickname(nickMatch[1]) : '',
            avatar: avatarMatch ? avatarMatch[1] : null
          };
        };

        const active = await getActiveCookies({ domain: 'tencent.com' });
        const skeyCookie = active.find(c => c.name === 'skey' && c.value.trim().length > 4);
        const uinCookie = active.find(c => c.name === 'uin' && c.value && c.value !== 'o0' && c.value !== '0');

        let devUid = '';
        let nickname = '';
        let avatar = null;
        let isLoggedIn = false;

        try {
          const sessionRes = await doFetch('https://cloud.tencent.com/developer/api/user/session', {
            method: 'POST',
            cache: 'no-store',
            headers: {
              'content-type': 'application/json',
              'accept': 'application/json'
            },
            body: '{}'
          });
          if (sessionRes.ok) {
            const sessionJson = await sessionRes.json().catch(() => null);
            if (sessionJson && typeof sessionJson.isLogined === 'boolean') {
              if (!sessionJson.isLogined && !sessionJson.isQCommunityLogined && !sessionJson.isQCloudLogined) {
                return { loggedIn: false };
              }
              isLoggedIn = true;
              const u = sessionJson.userInfo || sessionJson.profile || {};
              if (u.uid) devUid = String(u.uid);
              nickname = isValidTencentNickname(u.nickname || sessionJson.nickname || u.nickName || u.name);
              avatar = u.avatarUrl || u.avatar || null;
              if (devUid && nickname) {
                return {
                  loggedIn: true,
                  userId: devUid,
                  username: nickname,
                  avatar
                };
              }
            }
          }
        } catch (e) {}

        for (const checkUrl of ['https://cloud.tencent.com/developer/article/write', 'https://cloud.tencent.com/developer']) {
          try {
            const response = await doFetch(checkUrl, { redirect: 'follow', cache: 'no-store' });
            const finalUrl = response.url || '';
            if (response.ok && !finalUrl.includes('/login') && !finalUrl.includes('cloud.tencent.com/login')) {
              const html = await response.text();
              if (html.includes('"isLogined":true')) isLoggedIn = true;
              const parsed = extractTencentFromHtml(html);
              if (!devUid && parsed.uid) devUid = parsed.uid;
              if (!nickname && parsed.nickname) nickname = parsed.nickname;
              if (!avatar && parsed.avatar) avatar = parsed.avatar;
              if (nickname) break;
            }
          } catch (e) {}
        }

        if (devUid && !nickname) {
          try {
            const profileRes = await doFetch(`https://cloud.tencent.com/developer/user/${devUid}`, { cache: 'no-store' });
            if (profileRes.ok) {
              const parsedProfile = extractTencentFromHtml(await profileRes.text());
              if (parsedProfile.nickname) nickname = parsedProfile.nickname;
              if (!avatar && parsedProfile.avatar) avatar = parsedProfile.avatar;
            }
          } catch (e) {}
        }

        if (nickname) {
          return {
            loggedIn: true,
            userId: devUid || (uinCookie ? uinCookie.value.replace(/^o0*/, '') : ''),
            username: nickname,
            avatar
          };
        }

        if (isLoggedIn || (skeyCookie && uinCookie)) {
          const fallbackUid = devUid || (uinCookie ? uinCookie.value.replace(/^o0*/, '') : '');
          return {
            loggedIn: true,
            userId: fallbackUid,
            username: fallbackUid ? `用户${fallbackUid}` : '腾讯云创作者',
            avatar
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 23. 牛客网 (nowcoder)
    if (platformId === 'nowcoder') {
      try {
        const isValidNowcoderNickname = (raw) => {
          const s = String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!s || s === 'null' || s === 'undefined' || s.length > 40) return '';
          if (/^\d+$/.test(s) || /^牛客用户/.test(s)) return '';
          if (/^(?:牛客|牛客网|牛客创作者|登录|注册|写文章|发布文章|创作中心)$/i.test(s)) return '';
          return s;
        };

        const extractNowcoderFromProfileHtml = (html) => {
          if (!html) return { nickname: '', avatar: null };
          const nickMatch =
            html.match(/<title>\s*([\s\S]*?)\s*-\s*个人主页动态\s*-/i) ||
            html.match(/<span[^>]*class="[^"]*tw-truncate[^"]*"[^>]*>([\s\S]*?)<\/span>/i) ||
            html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
            html.match(/"userName"\s*:\s*"([^"]+)"/);
          const avatarMatch =
            html.match(/"headImg"\s*:\s*"([^"]+)"/) ||
            html.match(/"headUrl"\s*:\s*"([^"]+)"/) ||
            html.match(/"avatar"\s*:\s*"([^"]+)"/);
          return {
            nickname: nickMatch ? isValidNowcoderNickname(nickMatch[1]) : '',
            avatar: avatarMatch ? avatarMatch[1] : null
          };
        };

        const active = await getActiveCookies({ domain: 'nowcoder.com' });
        const uidCookie = active.find(c => (c.name === 'NOWCODERUID' || c.name === 'nowcoder_uid') && c.value && c.value !== '0');
        const userCookie = active.find(c => c.name === 'NOWCODERUSER' || c.name === 'userName');

        for (const apiUrl of [
          'https://www.nowcoder.com/profile/user-info-v2',
          'https://www.nowcoder.com/nccommon/profile/user-info-v2'
        ]) {
          try {
            const apiRes = await doFetch(apiUrl, {
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (apiRes.ok) {
              const json = await apiRes.json().catch(() => null);
              if (json && json.code === 0 && json.data && (json.data.userId || json.data.uid || json.data.nickname)) {
                const d = json.data;
                const uid = String(d.userId || d.uid || '');
                let nickname = isValidNowcoderNickname(d.nickname || d.userName);
                let avatar = d.headImg || d.headImgUrl || d.headUrl || d.avatar || null;
                if (uid && !nickname) {
                  try {
                    const pRes = await doFetch(`https://www.nowcoder.com/profile/${uid}`, { redirect: 'follow', cache: 'no-store' });
                    if (pRes.ok) {
                      const pInfo = extractNowcoderFromProfileHtml(await pRes.text());
                      if (pInfo.nickname) nickname = pInfo.nickname;
                      if (!avatar && pInfo.avatar) avatar = pInfo.avatar;
                    }
                  } catch {}
                }
                if (nickname || uid) {
                  return {
                    loggedIn: true,
                    userId: uid,
                    username: nickname || `用户${uid}`,
                    avatar
                  };
                }
              }
              if (json && (json.code === 999 || json.code === 401)) {
                return { loggedIn: false };
              }
            }
          } catch (e) {}
        }

        for (const pageUrl of ['https://www.nowcoder.com/creation/write/article', 'https://www.nowcoder.com/']) {
          try {
            const response = await doFetch(pageUrl, { redirect: 'follow', cache: 'no-store' });
            const finalUrl = response.url || '';
            const html = await response.text();
            const isRedirectedToLogin = finalUrl.includes('/login') || finalUrl.includes('unlogin');
            const hasLoginBtn = html.includes('loginRegisterBtn') || html.includes('登录 / 注册');
            if (!isRedirectedToLogin && !hasLoginBtn) {
              const ownerMatch = html.match(/ownerId\s*:\s*['"]?([1-9]\d*)['"]?/) || html.match(/"userId"\s*:\s*([1-9]\d*)/);
              const uid = ownerMatch ? ownerMatch[1] : '';
              const nameMatch =
                html.match(/"nickname"\s*:\s*"([^"]+)"/) ||
                html.match(/"userName"\s*:\s*"([^"]+)"/) ||
                html.match(/class="[^"]*user-name[^"]*"[^>]*>([^<]+)</);
              let avatar =
                html.match(/"headImg"\s*:\s*"([^"]+)"/)?.[1] ||
                html.match(/"headUrl"\s*:\s*"([^"]+)"/)?.[1] ||
                html.match(/"avatar"\s*:\s*"([^"]+)"/)?.[1] ||
                null;
              let cookieUsername = '';
              if (userCookie && userCookie.value) {
                try { cookieUsername = decodeURIComponent(userCookie.value); } catch { cookieUsername = userCookie.value; }
              }
              let detectedName = isValidNowcoderNickname(nameMatch?.[1]) || isValidNowcoderNickname(cookieUsername);
              if (uid && !detectedName) {
                try {
                  const pRes = await doFetch(`https://www.nowcoder.com/profile/${uid}`, { redirect: 'follow', cache: 'no-store' });
                  if (pRes.ok) {
                    const pInfo = extractNowcoderFromProfileHtml(await pRes.text());
                    if (pInfo.nickname) detectedName = pInfo.nickname;
                    if (!avatar && pInfo.avatar) avatar = pInfo.avatar;
                  }
                } catch {}
              }
              if (detectedName || uid) {
                return {
                  loggedIn: true,
                  userId: uid || (uidCookie ? uidCookie.value : ''),
                  username: detectedName || `用户${uid}`,
                  avatar
                };
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 24. 阿里云 (aliyun)
    if (platformId === 'aliyun') {
      try {
        const active = await getActiveCookies({ domain: 'aliyun.com' });
        const hasTicket = active.some(c =>
          (c.name === 'login_aliyunid_ticket' || c.name === 'aliyun_session' || c.name === 'login_aliyunid_pk') && c.value.trim().length > 10
        );
        const userCookie = active.find(c => c.name === 'login_aliyunid' && c.value);

        const response = await doFetch('https://developer.aliyun.com/article/new', { redirect: 'follow', cache: 'no-store' });
        const finalUrl = response.url || '';
        if (!response.ok || finalUrl.includes('account.aliyun.com') || finalUrl.includes('/login')) {
          return { loggedIn: false };
        }
        const html = await response.text();
        const nickMatch = html.match(/"nickName":\s*"([^"]+)"/) || html.match(/"account":\s*"([^"]+)"/);
        if (nickMatch && nickMatch[1] && nickMatch[1] !== 'null') {
          return { loggedIn: true, username: nickMatch[1] };
        }
        if (hasTicket && userCookie) {
          let name = userCookie.value;
          try { name = decodeURIComponent(name); } catch {}
          return { loggedIn: true, username: name };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 25. 力扣 (leetcode)
    if (platformId === 'leetcode') {
      try {
        const csrfToken = await getCookieVal('https://leetcode.cn', 'csrftoken');
        const sessionCookie = await getCookieVal('https://leetcode.cn', 'LEETCODE_SESSION');
        const headers = {
          'content-type': 'application/json',
          'origin': 'https://leetcode.cn',
          'referer': 'https://leetcode.cn/'
        };
        if (csrfToken) {
          headers['x-csrftoken'] = csrfToken;
        }
        const response = await doFetch('https://leetcode.cn/graphql/', {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify({
            query: "query userStatus { userStatus { isSignedIn username userSlug avatar } }"
          })
        });
        if (response.ok) {
          const json = await response.json().catch(() => null);
          if (json && json.data && json.data.userStatus) {
            const u = json.data.userStatus;
            if (u.isSignedIn === true) {
              return {
                loggedIn: true,
                userId: u.userSlug || u.username || '',
                username: u.username || u.userSlug || '力扣用户',
                avatar: u.avatar || null
              };
            }
            return { loggedIn: false };
          }
        }
        if (sessionCookie && sessionCookie.trim().length > 20) {
          return { loggedIn: true, username: '力扣创作者' };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 26. 简书 (jianshu)
    if (platformId === 'jianshu') {
      try {
        const res = await doFetch('https://www.jianshu.com/author/notebooks', {
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const notebooks = await res.json().catch(() => null);
          if (Array.isArray(notebooks)) {
            let username = '简书创作者';
            let avatar = null;
            try {
              const profileRes = await doFetch('https://www.jianshu.com/settings/basic.json', {
                cache: 'no-store',
                headers: { 'accept': 'application/json' }
              });
              if (profileRes.ok) {
                const profile = await profileRes.json().catch(() => null);
                const data = profile?.data || profile;
                if (data?.nickname) username = data.nickname;
                if (data?.avatar) avatar = data.avatar;
              }
            } catch (e) {}
            return { loggedIn: true, userId: '', username, avatar };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 27. 网易号 (netease)
    if (platformId === 'netease') {
      try {
        const res = await doFetch('https://mp.163.com/wemedia/navinfo.do', {
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && (json.code === 1 || json.code === 200 || json.code === 0) && json.data && (json.data.wemediaId || json.data.tname)) {
            return {
              loggedIn: true,
              userId: String(json.data.wemediaId || ''),
              username: json.data.tname || json.data.name || '网易号创作者',
              avatar: json.data.icon || json.data.avatar || null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 28. 抖音创作者 (douyin)
    if (platformId === 'douyin') {
      try {
        const [dyCookies, creatorCookies] = await Promise.all([
          getActiveCookies({ domain: 'douyin.com' }),
          getActiveCookies({ domain: 'creator.douyin.com' })
        ]);
        const cookieMap = new Map();
        [...dyCookies, ...creatorCookies].forEach(c => cookieMap.set(c.name, c.value));
        const hasSession = !!(
          (cookieMap.get('sessionid') && cookieMap.get('sessionid').length > 10) ||
          (cookieMap.get('sessionid_ss') && cookieMap.get('sessionid_ss').length > 10) ||
          (cookieMap.get('sid_tt') && cookieMap.get('sid_tt').length > 10)
        );
        if (!hasSession) return { loggedIn: false };

        let authoritativeNotLogged = false;
        try {
          const creatorRes = await doFetch('https://creator.douyin.com/web/api/media/user/info/', {
            cache: 'no-store',
            headers: { 'accept': 'application/json' }
          });
          if (creatorRes.ok) {
            const json = await creatorRes.json().catch(() => null);
            const u = json?.user || json?.data?.user || json?.data;
            if (json && (json.status_code === 0 || json.code === 0) && u && (u.nickname || u.uid || u.sec_uid)) {
              return {
                loggedIn: true,
                userId: String(u.uid || u.sec_uid || ''),
                username: u.nickname || '抖音创作者',
                avatar: u.avatar_larger?.url_list?.[0] || u.avatar_thumb?.url_list?.[0] || u.avatar || null
              };
            }
            if (json && (json.status_code === 8 || json.status_code === 20003 || json.code === 401)) {
              authoritativeNotLogged = true;
            }
          }
        } catch (e) {}

        if (!authoritativeNotLogged) {
          try {
            const selfRes = await doFetch('https://www.douyin.com/aweme/v1/web/user/profile/self/', {
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (selfRes.ok) {
              const json = await selfRes.json().catch(() => null);
              const u = json?.user;
              if (json && json.status_code === 0 && u && (u.uid || u.nickname)) {
                return {
                  loggedIn: true,
                  userId: String(u.uid || u.sec_uid || ''),
                  username: u.nickname || '抖音创作者',
                  avatar: u.avatar_thumb?.url_list?.[0] || null
                };
              }
            }
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 30. 企鹅号 (om)
    if (platformId === 'om') {
      try {
        const decodeOmString = (raw) => {
          if (!raw) return '';
          let s = String(raw).trim();
          if (s.includes('\\u') || s.includes('\\/')) {
            try { s = JSON.parse(`"${s.replace(/"/g, '\\"')}"`); } catch (e) {}
          }
          return s.trim();
        };

        const parseOmUserFromJson = (json) => {
          if (!json || typeof json !== 'object') return null;
          const code = json.code ?? json.ret ?? json.response?.code;
          if (code !== undefined && Number(code) !== 0 && code !== '0') return null;
          const d = json.data?.mediaInfo || json.data?.userInfo || json.data?.account || json.data || json;
          if (!d || typeof d !== 'object') return null;
          const uid = String(d.mediaId || d.media_id || d.uin || d.uid || d.id || '').trim();
          const name = decodeOmString(d.mediaName || d.media_name || d.name || d.nick || d.nickname || '');
          const avatar = decodeOmString(d.header || d.headImg || d.head_img || d.avatar || d.logo || '');
          if (uid || name) {
            return {
              loggedIn: true,
              userId: uid,
              username: name || '企鹅号创作者',
              avatar: avatar || null
            };
          }
          return null;
        };

        const parseOmUserFromHtml = (html) => {
          if (!html) return null;
          const gMatch = html.match(/(?:window\.)?g_userInfo\s*=\s*(\{[\s\S]*?\})\s*(?:;|\n|<\/script>)/);
          if (gMatch) {
            try {
              const parsed = JSON.parse(gMatch[1]);
              const uid = String(parsed.mediaId || parsed.media_id || parsed.uin || '').trim();
              const name = decodeOmString(parsed.mediaName || parsed.media_name || parsed.nick || '');
              const avatar = decodeOmString(parsed.header || parsed.headImg || parsed.avatar || '');
              if (uid || name) {
                return {
                  loggedIn: true,
                  userId: uid,
                  username: name || '企鹅号创作者',
                  avatar: avatar || null
                };
              }
            } catch (e) {}
          }
          const mediaIdMatch = html.match(/["']mediaId["']\s*:\s*["']?([A-Za-z0-9_-]{4,})["']?/);
          const mediaNameMatch = html.match(/["']mediaName["']\s*:\s*["']([^"']+)["']/);
          const headerMatch = html.match(/["']header["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/);
          const uid = mediaIdMatch ? mediaIdMatch[1].trim() : '';
          const name = mediaNameMatch ? decodeOmString(mediaNameMatch[1]) : '';
          const avatar = headerMatch ? decodeOmString(headerMatch[1]) : '';
          if (uid || name) {
            return {
              loggedIn: true,
              userId: uid,
              username: name || '企鹅号创作者',
              avatar: avatar || null
            };
          }
          return null;
        };

        for (const pageUrl of ['https://om.qq.com/mindex/index', 'https://om.qq.com/']) {
          try {
            const res = await doFetch(pageUrl, { redirect: 'follow', cache: 'no-store' });
            const finalUrl = (res.url || '').toLowerCase();
            if (finalUrl.includes('/userauth') || finalUrl.includes('/login')) continue;
            if (res.ok) {
              const html = await res.text();
              const parsed = parseOmUserFromHtml(html);
              if (parsed) return parsed;
              const isLoginPage = html.includes('login-wrapper') || html.includes('userAuth/index');
              if (!isLoginPage && html.includes('g_userInfo')) {
                return {
                  loggedIn: true,
                  userId: '',
                  username: '企鹅号创作者',
                  avatar: null
                };
              }
            }
          } catch (e) {}
        }

        for (const apiUrl of ['https://om.qq.com/HDMessage/HdMediaInfo', 'https://om.qq.com/account/accountSummary']) {
          try {
            const res = await doFetch(apiUrl, {
              redirect: 'follow',
              cache: 'no-store',
              headers: { 'accept': 'application/json', 'x-requested-with': 'XMLHttpRequest' }
            });
            const finalUrl = (res.url || '').toLowerCase();
            if (!res.ok || finalUrl.includes('/userauth') || finalUrl.includes('/login')) continue;
            const json = await res.json().catch(() => null);
            const parsed = parseOmUserFromJson(json);
            if (parsed) return parsed;
          } catch (e) {}
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 31. 少数派 (sspai)
    if (platformId === 'sspai') {
      try {
        const cookies = await getActiveCookies({ domain: 'sspai.com' });
        const tokenPriority = ['sspai_jwt_token', 'sspai_cross_token', 'jwt', 'token'];
        let jwt = '';
        for (const name of tokenPriority) {
          const found = cookies.find(c => c.name === name && c.value && c.value.trim().length > 10);
          if (found) {
            jwt = found.value.trim();
            break;
          }
        }
        const headers = { 'accept': 'application/json' };
        if (jwt) headers['Authorization'] = `Bearer ${jwt}`;
        const res = await doFetch('https://sspai.com/api/v1/user/info/get', { cache: 'no-store', headers });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          const d = json?.data;
          if (json && json.error === 0 && d && (d.id || d.nickname)) {
            const avatar = d.avatar
              ? (d.avatar.startsWith('http') ? d.avatar : `https://cdnfile.sspai.com/${d.avatar.replace(/^\/+/, '')}`)
              : null;
            return {
              loggedIn: true,
              userId: String(d.slug || d.id || ''),
              username: d.nickname || '少数派创作者',
              avatar
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 32. 什么值得买 (smzdm)
    if (platformId === 'smzdm') {
      try {
        const cookies = await getActiveCookies({ domain: 'smzdm.com' });
        const hasSess = cookies.some(c => c.name === 'sess');
        if (!hasSess) return { loggedIn: false };
        const res = await doFetch('https://zhiyou.smzdm.com/user/info/jsonp_get_current', { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const cleaned = text.trim().replace(/^[^(]*\(/, '').replace(/\)[^)]*$/, '');
          const json = JSON.parse(cleaned);
          if (json && Number(json.smzdm_id) > 0) {
            return {
              loggedIn: true,
              userId: String(json.smzdm_id),
              username: json.nickname || '什么值得买创作者',
              avatar: json.avatar || null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 33. X / Twitter (twitter)
    if (platformId === 'twitter') {
      try {
        const [xUrlCookies, xCookies, twCookies] = await Promise.all([
          getActiveCookies({ url: 'https://x.com/' }),
          getActiveCookies({ domain: 'x.com' }),
          getActiveCookies({ domain: 'twitter.com' })
        ]);
        const cookieMap = new Map();
        [...twCookies, ...xCookies, ...xUrlCookies].forEach(c => cookieMap.set(c.name, c.value));
        const authToken = cookieMap.get('auth_token') || '';
        if (authToken.trim().length < 16) return { loggedIn: false };
        const ct0 = cookieMap.get('ct0') || '';
        let twidRaw = cookieMap.get('twid') || '';
        try { twidRaw = decodeURIComponent(twidRaw); } catch {}
        const uidMatch = twidRaw.match(/u=(\d+)/);
        const uid = uidMatch ? uidMatch[1] : '';

        const formatXResult = (screenName, displayName, avatar) => {
          const handle = String(screenName || '').replace(/^@/, '').trim();
          const name = String(displayName || '').trim();
          let label = 'X 已登录';
          if (name && handle) {
            label = name.toLowerCase() === handle.toLowerCase() ? `@${handle}` : `${name} (@${handle})`;
          } else if (handle) {
            label = `@${handle}`;
          } else if (name) {
            label = name;
          }
          return {
            loggedIn: true,
            userId: handle || uid,
            username: label,
            avatar: avatar || null
          };
        };

        let explicitUnauthorized = false;
        const bearerToken = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
        if (ct0) {
          const xHeaders = {
            'accept': 'application/json',
            'x-csrf-token': ct0,
            'x-twitter-auth-type': 'OAuth2Session',
            'x-twitter-active-user': 'yes',
            'x-twitter-client-language': 'en',
            'authorization': bearerToken
          };
          for (const credUrl of [
            'https://x.com/i/api/1.1/account/verify_credentials.json?include_entities=false&skip_status=true',
            'https://api.x.com/1.1/account/verify_credentials.json?include_entities=false&skip_status=true'
          ]) {
            try {
              const res = await doFetch(credUrl, { cache: 'no-store', headers: xHeaders });
              if (res.ok) {
                const json = await res.json().catch(() => null);
                if (json && (json.screen_name || json.name)) {
                  return formatXResult(json.screen_name, json.name, json.profile_image_url_https || null);
                }
              } else if (res.status === 401) {
                explicitUnauthorized = true;
              }
            } catch (e) {}
          }
          try {
            const multiRes = await doFetch('https://x.com/i/api/1.1/account/multi/list.json', { cache: 'no-store', headers: xHeaders });
            if (multiRes.ok) {
              const multiJson = await multiRes.json().catch(() => null);
              const users = Array.isArray(multiJson?.users) ? multiJson.users : [];
              const matched = (uid && users.find(u => String(u.id_str || u.id) === uid)) || (users.length === 1 ? users[0] : null);
              if (matched && (matched.screen_name || matched.name)) {
                return formatXResult(matched.screen_name, matched.name, matched.profile_image_url_https || null);
              }
            }
          } catch (e) {}
          try {
            const res = await doFetch('https://x.com/i/api/1.1/account/settings.json', { cache: 'no-store', headers: xHeaders });
            if (res.ok) {
              const json = await res.json().catch(() => null);
              if (json && json.screen_name) {
                return formatXResult(json.screen_name, '', null);
              }
            } else if (res.status === 401) {
              explicitUnauthorized = true;
            }
          } catch (e) {}
        }

        try {
          const homeRes = await doFetch('https://x.com/home', { redirect: 'follow', cache: 'no-store' });
          const finalUrl = homeRes.url || '';
          if (finalUrl.includes('/i/flow/login') || finalUrl.includes('/login')) {
            return { loggedIn: false };
          }
          if (homeRes.ok) {
            const html = await homeRes.text();
            const marker = 'window.__INITIAL_STATE__=';
            const startIdx = html.indexOf(marker);
            if (startIdx !== -1) {
              const jsonStart = html.indexOf('{', startIdx + marker.length);
              if (jsonStart !== -1) {
                let depth = 0;
                let inStr = false;
                let esc = false;
                let jsonEnd = -1;
                const limit = Math.min(html.length, jsonStart + 400000);
                for (let i = jsonStart; i < limit; i++) {
                  const ch = html[i];
                  if (inStr) {
                    if (esc) { esc = false; }
                    else if (ch === '\\') { esc = true; }
                    else if (ch === '"') { inStr = false; }
                  } else {
                    if (ch === '"') { inStr = true; }
                    else if (ch === '{') { depth++; }
                    else if (ch === '}') {
                      depth--;
                      if (depth === 0) { jsonEnd = i + 1; break; }
                    }
                  }
                }
                if (jsonEnd !== -1) {
                  const state = JSON.parse(html.slice(jsonStart, jsonEnd));
                  const targetUid = String(state?.session?.user_id || uid || '');
                  const userMap = state?.entities?.users?.entities || {};
                  const u = targetUid ? userMap[targetUid] : null;
                  if (u && (u.screen_name || u.name)) {
                    return formatXResult(u.screen_name, u.name, u.profile_image_url_https || null);
                  }
                }
              }
            }
          }
        } catch (e) {}

        if (explicitUnauthorized) return { loggedIn: false };
        return { loggedIn: true, userId: uid, username: 'X 已登录', avatar: null };
      } catch (e) {}
      return { loggedIn: false };
    }

    // 33b. Facebook (facebook)
    if (platformId === 'facebook') {
      try {
        const [domainCookies, urlCookies] = await Promise.all([
          getActiveCookies({ domain: 'facebook.com' }),
          getActiveCookies({ url: 'https://www.facebook.com/' })
        ]);
        const cookieMap = new Map();
        [...(domainCookies || []), ...(urlCookies || [])].forEach(c => cookieMap.set(c.name, c.value));
        const cUser = (cookieMap.get('c_user') || '').trim();
        const xs = (cookieMap.get('xs') || '').trim();
        if (!/^\d+$/.test(cUser) || cUser === '0' || xs.length < 5) return { loggedIn: false };

        const decodeJsonString = (raw) => {
          if (!raw) return '';
          try { return JSON.parse(`"${raw}"`); } catch (e) { return raw; }
        };

        const parseFbHtml = (html, finalUrl = '') => {
          const lower = (finalUrl || '').toLowerCase();
          if (lower.includes('/login') || lower.includes('/checkpoint')) return { loggedIn: false };
          const uidMatch = html.match(/"USER_ID":"(\d+)"/);
          if (uidMatch && uidMatch[1] === '0') return { loggedIn: false };
          const nameMatch = html.match(/"NAME":"((?:\\.|[^"])+)"/) || html.match(/"SHORT_NAME":"((?:\\.|[^"])+)"/);
          const displayName = nameMatch ? decodeJsonString(nameMatch[1]).trim() : '';
          if (displayName) return { loggedIn: true, userId: cUser, username: displayName, avatar: null };
          return null;
        };

        // 1. Try doFetch first
        try {
          const res = await doFetch('https://www.facebook.com/', {
            redirect: 'follow',
            cache: 'no-store',
            headers: {
              'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
          });
          if (res.ok) {
            const parsed = parseFbHtml(await res.text(), res.url);
            if (parsed) return parsed;
          }
        } catch (e) {}

        // 2. Native Node fetch with session cookies (avoids Chromium Sec-Fetch-Site: cross-site 400 block)
        try {
          const cookieHeader = Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
          const res = await fetch('https://www.facebook.com/', {
            redirect: 'follow',
            headers: {
              'cookie': cookieHeader,
              'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
          });
          if (res.ok) {
            const parsed = parseFbHtml(await res.text(), res.url);
            if (parsed) return parsed;
          }
        } catch (e) {}

        return { loggedIn: true, userId: cUser, username: `Facebook (${cUser.slice(-4)})`, avatar: null };
      } catch (e) {}
      return { loggedIn: false };
    }

    // 34. Instagram (instagram)
    if (platformId === 'instagram') {
      try {
        const [domainCookies, urlCookies] = await Promise.all([
          getActiveCookies({ domain: 'instagram.com' }),
          getActiveCookies({ url: 'https://www.instagram.com/' })
        ]);
        const cookieMap = new Map();
        [...(domainCookies || []), ...(urlCookies || [])].forEach(c => cookieMap.set(c.name, c.value));
        const sessionId = (cookieMap.get('sessionid') || '').trim();
        const dsUserId = (cookieMap.get('ds_user_id') || '').trim();
        if (sessionId.length < 10 && !/^\d+$/.test(dsUserId)) return { loggedIn: false };
        const csrf = cookieMap.get('csrftoken') || '';

        // 1. Fetch www.instagram.com/ HTML for PolarisViewer / CurrentUserInitialData
        try {
          const homeRes = await doFetch('https://www.instagram.com/', { redirect: 'follow', cache: 'no-store' });
          if (homeRes.ok) {
            const html = await homeRes.text();
            const pvMatch = html.match(/"PolarisViewer",\[\],\{"data":(\{[\s\S]*?\}),"id":(?:"([^"]*)"|null)/);
            if (pvMatch && pvMatch[1] && pvMatch[1] !== 'null') {
              try {
                const d = JSON.parse(pvMatch[1]);
                if (d && (d.username || d.full_name)) {
                  const display = d.username ? `@${d.username}` : d.full_name;
                  return {
                    loggedIn: true,
                    userId: d.username || String(d.id || dsUserId || ''),
                    username: display,
                    avatar: d.profile_pic_url || null
                  };
                }
              } catch (e) {}
            }
            const viewerUsernameMatch = html.match(/"viewer":\{[^}]*?"username":"([^"]+)"/);
            if (viewerUsernameMatch && viewerUsernameMatch[1]) {
              return {
                loggedIn: true,
                userId: viewerUsernameMatch[1],
                username: `@${viewerUsernameMatch[1]}`,
                avatar: null
              };
            }
            const cuidMatch = html.match(/"CurrentUserInitialData",\[\],(\{[^}]+\})/);
            if (cuidMatch) {
              try {
                const cuid = JSON.parse(cuidMatch[1]);
                if (cuid && cuid.USER_ID && cuid.USER_ID !== '0' && (cuid.NAME || cuid.SHORT_NAME)) {
                  return {
                    loggedIn: true,
                    userId: String(cuid.USER_ID),
                    username: cuid.NAME || cuid.SHORT_NAME,
                    avatar: null
                  };
                }
              } catch (e) {}
            }
          }
        } catch (e) {}

        // 2. API check
        try {
          const res = await doFetch('https://www.instagram.com/api/v1/accounts/current_user/?edit=true', {
            cache: 'no-store',
            headers: {
              'accept': 'application/json',
              'x-ig-app-id': '936619743392459',
              'x-requested-with': 'XMLHttpRequest',
              ...(csrf ? { 'x-csrftoken': csrf } : {})
            }
          });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const u = json?.user;
            if (u && (u.username || u.full_name)) {
              return {
                loggedIn: true,
                userId: u.username || dsUserId,
                username: u.username ? `@${u.username}` : u.full_name,
                avatar: u.profile_pic_url || null
              };
            }
          }
          if (res.status === 401) return { loggedIn: false };
        } catch (e) {}

        if (dsUserId) {
          return { loggedIn: true, userId: dsUserId, username: `Instagram (${dsUserId.slice(-4)})`, avatar: null };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 35. Medium (medium)
    if (platformId === 'medium') {
      try {
        const cookies = await getActiveCookies({ domain: 'medium.com' });
        const cookieMap = new Map();
        cookies.forEach(c => cookieMap.set(c.name, c.value));
        if (!cookieMap.get('sid') || !cookieMap.get('uid')) return { loggedIn: false };
        const res = await doFetch('https://medium.com/me?format=json', {
          cache: 'no-store',
          headers: { 'accept': 'application/json' }
        });
        if (res.ok) {
          const raw = await res.text();
          const cleaned = raw.replace(/^\)\]\}\}while\(1\);<\/x>/, '');
          const json = JSON.parse(cleaned);
          const u = json?.payload?.value;
          if (u && (u.userId || u.username || u.name)) {
            return {
              loggedIn: true,
              userId: u.username || u.userId || '',
              username: u.name || (u.username ? `@${u.username}` : 'Medium Writer'),
              avatar: u.imageId ? `https://miro.medium.com/v2/resize:fill:88:88/${u.imageId}` : null
            };
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 36. Dev.to (devto)
    if (platformId === 'devto') {
      try {
        try {
          const infoRes = await doFetch('https://dev.to/async_info/base_data', {
            cache: 'no-store',
            headers: { 'accept': 'application/json' }
          });
          if (infoRes.ok) {
            const infoJson = await infoRes.json().catch(() => null);
            const rawUser = infoJson?.user;
            const u = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
            if (u && (u.id || u.username || u.name)) {
              return {
                loggedIn: true,
                userId: u.username || String(u.id || ''),
                username: u.name || (u.username ? `@${u.username}` : 'Dev.to Author'),
                avatar: u.profile_image_90 || null
              };
            }
          }
        } catch (e) {}

        const res = await doFetch('https://dev.to/new', { redirect: 'follow', cache: 'no-store' });
        const finalUrl = res.url || '';
        if (!res.ok || finalUrl.includes('/enter') || finalUrl.includes('/magic_links')) return { loggedIn: false };
        const html = await res.text();
        const dataUserMatch = html.match(/data-user="([^"]+)"/);
        if (dataUserMatch && dataUserMatch[1]) {
          const decoded = dataUserMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'");
          const u = JSON.parse(decoded);
          if (u && (u.id || u.username || u.name)) {
            return {
              loggedIn: true,
              userId: u.username || String(u.id || ''),
              username: u.name || u.username || 'Dev.to Author',
              avatar: u.profile_image_90 || null
            };
          }
        }
        const signedInMeta = /<meta[^>]+name="user-signed-in"[^>]+content="true"/i.test(html)
          || /data-user-status="logged-in"/i.test(html);
        if (signedInMeta) {
          try {
            const meRes = await doFetch('https://dev.to/api/users/me', {
              cache: 'no-store',
              headers: { 'accept': 'application/json' }
            });
            if (meRes.ok) {
              const u = await meRes.json().catch(() => null);
              if (u && (u.id || u.username || u.name)) {
                return {
                  loggedIn: true,
                  userId: u.username || String(u.id || ''),
                  username: u.name || u.username || 'Dev.to Author',
                  avatar: u.profile_image || u.profile_image_90 || null
                };
              }
            }
          } catch (e) {}
          return { loggedIn: true, userId: '', username: 'Dev.to 已登录', avatar: null };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 37. Substack (substack)
    if (platformId === 'substack') {
      try {
        const cookies = await getActiveCookies({ domain: 'substack.com' });
        const hasAuthCookie = cookies.some(c =>
          c && c.name && (c.name.includes('substack.sid') || c.name === 'substack.lli' || c.name === 'connect.sid')
        );
        if (!hasAuthCookie) return { loggedIn: false };

        const extractSubstackPreloads = (html) => {
          if (!html) return null;
          const match = html.match(/<script[^>]*id="preloads-json"[^>]*>([\s\S]*?)<\/script>/i);
          if (match && match[1]) {
            try {
              const preloads = JSON.parse(match[1].trim());
              const u = preloads?.profile || preloads?.user || null;
              const userIdNum = preloads?.userSettings?.user_id || u?.id || '';
              if (preloads?.confirmedLogin === true || u?.id || u?.handle || userIdNum) {
                return {
                  loggedIn: true,
                  userId: u?.handle || (userIdNum ? String(userIdNum) : ''),
                  username: u?.name || (u?.handle ? `@${u.handle}` : '') || 'Substack Writer',
                  avatar: u?.photo_url || null
                };
              }
              if (preloads?.confirmedLogin === false) return { loggedIn: false, explicit: true };
            } catch (e) {}
          }
          return null;
        };

        let explicitLoggedOut = false;
        let settingsOpenedWithoutRedirect = false;
        for (const probeUrl of ['https://substack.com/settings', 'https://substack.com/inbox', 'https://substack.com/']) {
          try {
            const res = await doFetch(probeUrl, { redirect: 'follow', cache: 'no-store' });
            const finalUrl = (res.url || '').toLowerCase();
            if (finalUrl.includes('/account/login') || finalUrl.includes('/sign-in')) {
              explicitLoggedOut = true;
              continue;
            }
            if (res.ok) {
              if (probeUrl.endsWith('/settings')) settingsOpenedWithoutRedirect = true;
              const html = await res.text();
              const parsed = extractSubstackPreloads(html);
              if (parsed?.loggedIn) return parsed;
              if (parsed?.explicit) explicitLoggedOut = true;
            }
          } catch (e) {}
        }

        const hasStrongSid = cookies.some(c =>
          c && c.name && (c.name.includes('substack.sid') || (c.name === 'substack.lli' && c.value === '1'))
        );
        if (settingsOpenedWithoutRedirect && !explicitLoggedOut && hasStrongSid) {
          return { loggedIn: true, userId: '', username: 'Substack 已登录', avatar: null };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 38. Dayu (dayu)
    if (platformId === 'dayu') {
      try {
        const res = await doFetch('https://mp.dayu.com/dashboard/index', { redirect: 'follow', cache: 'no-store' });
        const finalUrl = res.url || '';
        if (!res.ok || finalUrl.includes('login') || finalUrl.includes('passport') || finalUrl.includes('logout')) return { loggedIn: false };
        const html = await res.text();
        if (/mp\.dayu\.com\/logout\?backurl/i.test(html)) return { loggedIn: false };
        const decodeEsc = (raw) => raw
          ? String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/')
          : '';
        const wmidMatch = html.match(/wmid['"]?\s*[:=]\s*['"]([^'"]+)['"]/i);
        const nameMatch = html.match(/weMediaName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/wmName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/nickName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i)
          || html.match(/accountName['"]?\s*[:=]\s*['"]([^'"]+)['"]/i);
        const avatarMatch = html.match(/wmAvator['"]?\s*[:=]\s*['"](https?:\\?\/\\?\/[^'"]+)['"]/i)
          || html.match(/avatar['"]?\s*[:=]\s*['"](https?:\\?\/\\?\/[^'"]+)['"]/i);
        if (wmidMatch || nameMatch) {
          return {
            loggedIn: true,
            userId: wmidMatch ? wmidMatch[1] : '',
            username: decodeEsc(nameMatch ? nameMatch[1] : '') || '大鱼号创作者',
            avatar: avatarMatch ? decodeEsc(avatarMatch[1]) : null
          };
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 39. Yidian (yidian)
    if (platformId === 'yidian') {
      const decodeEsc = (raw) => raw
        ? String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/')
        : '';
      const extractBalancedObj = (src, startIdx) => {
        if (startIdx < 0 || src[startIdx] !== '{') return null;
        let depth = 0, inStr = false, esc = false;
        for (let i = startIdx; i < src.length && i < startIdx + 8000; i++) {
          const ch = src[i];
          if (inStr) {
            if (esc) esc = false;
            else if (ch === '\\') esc = true;
            else if (ch === '"') inStr = false;
          } else {
            if (ch === '"') inStr = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) return src.slice(startIdx, i + 1);
            }
          }
        }
        return null;
      };
      try {
        try {
          const homeRes = await doFetch('https://mp.yidianzixun.com/', { redirect: 'follow', cache: 'no-store' });
          const homeUrl = homeRes.url || '';
          if (homeRes.ok && !homeUrl.includes('login')) {
            const html = await homeRes.text();
            const mpKey = html.match(/window\.mpuser\s*=\s*\{/);
            if (mpKey) {
              const rawObj = extractBalancedObj(html, mpKey.index + mpKey[0].length - 1);
              if (rawObj) {
                try {
                  const obj = JSON.parse(rawObj);
                  if (obj && (obj.media_name || obj.id)) {
                    return {
                      loggedIn: true,
                      userId: String(obj.id || obj.media_id || ''),
                      username: obj.media_name || obj.name || '一点号创作者',
                      avatar: obj.media_pic ? decodeEsc(obj.media_pic) : null
                    };
                  }
                } catch (e) {}
              }
            }
            const valMatch = html.match(/id=["']__val_["'][^>]*>([\s\S]*?)<\//i);
            const rawBlock = valMatch ? valMatch[1] : html;
            const idMatch = rawBlock.match(/["']?id["']?\s*:\s*["']?(\d{4,})["']?/);
            const nameMatch = rawBlock.match(/["']?media_name["']?\s*:\s*["']([^"']+)["']/);
            const picMatch = rawBlock.match(/["']?media_pic["']?\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/);
            if (nameMatch || (valMatch && idMatch)) {
              return {
                loggedIn: true,
                userId: idMatch ? String(idMatch[1]) : '',
                username: decodeEsc(nameMatch ? nameMatch[1] : '') || '一点号创作者',
                avatar: picMatch ? decodeEsc(picMatch[1]) : null
              };
            }
          }
        } catch (e) {}

        const res = await doFetch('https://mp.yidianzixun.com/model/Account?action=get_account_info', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && json.status !== 'failed' && (!json.errorCode || json.errorCode === 0)) {
            const data = json.data || json.result || json;
            if (data && (data.media_id || data.uid || data.id || data.name || data.media_name)) {
              return {
                loggedIn: true,
                userId: String(data.media_id || data.uid || data.id || ''),
                username: data.media_name || data.name || data.nickname || '一点号创作者',
                avatar: data.avatar || data.media_pic || data.logo || null
              };
            }
          }
        }
      } catch (e) {}
      return { loggedIn: false };
    }

    // 40. Sohu Focus (sohufocus)
    if (platformId === 'sohufocus') {
      const decodeFocusText = (raw) => {
        if (!raw) return '';
        return String(raw).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      };
      const parseFocusUser = (json) => {
        if (!json || typeof json !== 'object') return null;
        const okCode = json.code === 200 || json.code === 0 || json.errorCode === 0 || json.status === 1;
        if (!okCode) return null;
        const u = json.data;
        if (!u || typeof u !== 'object') return null;
        const uid = u.uid || u.userId || u.id || u.passportId || '';
        const name = decodeFocusText(u.accountName || u.nickName || u.userName || u.name || '');
        const avatar = u.avatar || u.headImg || u.headUrl || u.logo || null;
        if (!uid && !name) return null;
        return {
          loggedIn: true,
          userId: String(uid || ''),
          username: name || String(uid) || '搜狐焦点创作者',
          avatar: avatar || null
        };
      };
      const focusEndpoints = [
        'https://mp-fe-pc.focus.cn/user/status',
        'https://login.focus.cn/passport/getUserInfo',
        'https://u.focus.cn/api/v1/user'
      ];
      for (const ep of focusEndpoints) {
        try {
          const res = await doFetch(ep, {
            redirect: 'follow',
            cache: 'no-store',
            headers: { Accept: 'application/json, text/plain, */*' }
          });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            const parsed = parseFocusUser(json);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
      return { loggedIn: false };
    }

    // 41-43. Self-hosted CMS (wordpress / typecho / metaweblog)
    if (platformId === 'wordpress' || platformId === 'typecho' || platformId === 'metaweblog') {
      return { loggedIn: false };
    }

    return { loggedIn: false };
  } catch (err) {
    console.warn(`[NiceMD Check Login] Safe check failed for ${platformId}:`, err.message);
    return { loggedIn: false, error: err.message };
  }
}

module.exports = {
  setupWebRequestRules,
  openLoginWindow,
  checkAllLogins,
  checkSingleLogin
};

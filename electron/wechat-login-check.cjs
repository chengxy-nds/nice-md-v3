/**
 * Pure, zero-dependency WeChat Official Account (mp.weixin.qq.com) login verification helpers.
 * Shared by electron/desktop-bridge.cjs and electron/publish-adapters.cjs.
 */

const WECHAT_COOKIE_DOMAINS = ['mp.weixin.qq.com'];

const INVALID_COOKIE_VALUES = new Set(['expired', 'deleted', 'null', 'undefined']);

function isMpWeixinCookieDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const normalized = domain.trim().toLowerCase().replace(/^\./, '');
  return normalized === 'mp.weixin.qq.com' || normalized === 'weixin.qq.com';
}

function isValidCookieValue(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !INVALID_COOKIE_VALUES.has(trimmed.toLowerCase());
}

function isValidBizUin(value) {
  if (!isValidCookieValue(value)) return false;
  const trimmed = value.trim();
  return /^\d{5,}$/.test(trimmed) || (/^[A-Za-z0-9+/=_-]{6,}$/.test(trimmed) && /[A-Za-z0-9]/.test(trimmed));
}

function collectActiveMpCookies(cookies, nowMs = Date.now()) {
  const mpCookies = new Map();
  if (!Array.isArray(cookies) || cookies.length === 0) return mpCookies;

  const nowSec = nowMs / 1000;
  for (const cookie of cookies) {
    if (!cookie || typeof cookie.name !== 'string') continue;
    if (!isMpWeixinCookieDomain(cookie.domain)) continue;
    if (typeof cookie.expirationDate === 'number' && cookie.expirationDate > 0 && cookie.expirationDate < nowSec) {
      continue;
    }
    const value = typeof cookie.value === 'string' ? cookie.value.trim() : '';
    if (!isValidCookieValue(value)) continue;
    mpCookies.set(cookie.name, value);
  }
  return mpCookies;
}

/**
 * Verify that the Electron session actually holds authenticated mp.weixin.qq.com session cookies
 * rather than anonymous tracking/CSRF cookies (ua_id, mm_lang, rand_info, or generic .qq.com cookies).
 */
function hasWechatAuthCookies(cookies, nowMs = Date.now()) {
  const mpCookies = collectActiveMpCookies(cookies, nowMs);
  if (mpCookies.size === 0) return false;

  const slaveSid = mpCookies.get('slave_sid') || '';
  const slaveUser = mpCookies.get('slave_user') || '';
  const dataTicket = mpCookies.get('data_ticket') || '';
  const slaveCert = mpCookies.get('slave_cert') || '';
  const bizuin = mpCookies.get('bizuin') || mpCookies.get('data_bizuin') || '';

  // Real authenticated mp.weixin.qq.com sessions carry slave_sid + (slave_user, bizuin, data_ticket, or slave_cert),
  // or data_ticket + (slave_user or bizuin).
  if (
    slaveSid.length >= 10 &&
    (slaveUser.length >= 3 || isValidBizUin(bizuin) || dataTicket.length >= 10 || slaveCert.length >= 10)
  ) {
    return true;
  }
  if (dataTicket.length >= 10 && (slaveUser.length >= 3 || isValidBizUin(bizuin))) {
    return true;
  }

  return false;
}

/**
 * Fallback identity when WeChat session cookies strictly confirm a live session
 * (e.g. open login window just redirected or root HTML returned a JS shell),
 * while never trusting anonymous/unauthenticated cookies.
 */
function buildWechatCookieFallbackStatus(cookies, nowMs = Date.now()) {
  const mpCookies = collectActiveMpCookies(cookies, nowMs);
  if (mpCookies.size === 0) return null;

  const slaveSid = mpCookies.get('slave_sid') || '';
  const slaveUser = mpCookies.get('slave_user') || '';
  const dataTicket = mpCookies.get('data_ticket') || '';
  const slaveCert = mpCookies.get('slave_cert') || '';
  const randInfo = mpCookies.get('rand_info') || '';
  const bizuin = mpCookies.get('data_bizuin') || mpCookies.get('bizuin') || '';

  const hasStrongPrimary = slaveSid.length >= 10 && (slaveUser.length >= 3 || isValidBizUin(bizuin));
  const hasSecondaryProof = dataTicket.length >= 10 || slaveCert.length >= 10 || randInfo.length >= 8 || isValidBizUin(bizuin);

  if (!hasStrongPrimary || !hasSecondaryProof) {
    return null;
  }

  return {
    loggedIn: true,
    userId: slaveUser || bizuin || 'wechat',
    username: '微信公众号',
    avatar: null
  };
}

function isLoginPageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname.toLowerCase() !== 'mp.weixin.qq.com') return false;
    const pathname = parsed.pathname.toLowerCase();
    return pathname.includes('loginpage') || pathname.includes('bizlogin') || pathname.includes('/login');
  } catch {
    return false;
  }
}

function extractWechatTokenFromUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname.toLowerCase() !== 'mp.weixin.qq.com') return '';
    if (isLoginPageUrl(rawUrl)) return '';
    const token = parsed.searchParams.get('token') || '';
    return /^\d{5,}$/.test(token) ? token : '';
  } catch {
    return '';
  }
}

function extractWechatRedirectUrl(html, baseUrl = 'https://mp.weixin.qq.com/') {
  if (!html || typeof html !== 'string') return '';
  const candidates = [];

  const metaMatch = html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"'\s>]+)/i);
  if (metaMatch && metaMatch[1]) candidates.push(metaMatch[1]);

  const jsRedirectMatch = html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']*cgi-bin\/(?:home|frame|appmsg)[^"']*token=\d{5,}[^"']*)["']/i);
  if (jsRedirectMatch && jsRedirectMatch[1]) candidates.push(jsRedirectMatch[1]);

  const jsReplaceMatch = html.match(/(?:window\.)?location\.replace\(\s*["']([^"']*cgi-bin\/(?:home|frame|appmsg)[^"']*token=\d{5,}[^"']*)["']\s*\)/i);
  if (jsReplaceMatch && jsReplaceMatch[1]) candidates.push(jsReplaceMatch[1]);

  for (const rawTarget of candidates) {
    try {
      const resolved = new URL(rawTarget.trim(), baseUrl);
      if (resolved.hostname.toLowerCase() === 'mp.weixin.qq.com' && extractWechatTokenFromUrl(resolved.href)) {
        return resolved.href;
      }
    } catch {
      // ignore invalid redirect URLs
    }
  }
  return '';
}

function isLoginPageHtml(html) {
  if (!html || typeof html !== 'string') return false;
  return (
    /cgi-bin\/bizlogin/i.test(html) ||
    /class=["'][^"']*login_frame[^"']*["']/i.test(html) ||
    /class=["'][^"']*login__type__container[^"']*["']/i.test(html) ||
    /请使用微信扫描二维码登录|微信扫一扫登录|扫码登录公众平台/.test(html)
  );
}

function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/**
 * Strictly parse a https://mp.weixin.qq.com/ response to determine whether the session is
 * genuinely logged into the WeChat Official Account admin console.
 */
function parseWechatHomeResponse({ finalUrl = '', html = '' } = {}) {
  const safeUrl = typeof finalUrl === 'string' ? finalUrl.trim() : '';
  const safeHtml = typeof html === 'string' ? html : '';

  let parsedUrl = null;
  try {
    parsedUrl = new URL(safeUrl);
  } catch {
    return { loggedIn: false };
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (host !== 'mp.weixin.qq.com') {
    return { loggedIn: false };
  }

  const pathname = parsedUrl.pathname.toLowerCase();
  if (pathname.includes('loginpage') || pathname.includes('bizlogin') || pathname.includes('/login')) {
    return { loggedIn: false };
  }

  const rawUrlToken = parsedUrl.searchParams.get('token') || '';
  const urlToken = /^\d{5,}$/.test(rawUrlToken) ? rawUrlToken : '';
  const isHomeRoute =
    pathname.startsWith('/cgi-bin/home') ||
    pathname.startsWith('/cgi-bin/appmsg') ||
    pathname.startsWith('/cgi-bin/frame') ||
    pathname.startsWith('/webpoc/');

  // Extract numeric WeChat session token strictly from wx.commonData / cgiData (never arbitrary JS `t: "..."`)
  const commonDataBlockMatch = safeHtml.match(/wx\.commonData\s*=\s*\{[\s\S]{0,4000}/);
  const commonDataBlock = commonDataBlockMatch ? commonDataBlockMatch[0] : '';

  const commonDataTokenMatch = commonDataBlock.match(/\bdata\s*:\s*\{[\s\S]{0,1500}?\bt\s*:\s*(?:["'](\d{5,})["']|(\d{5,})\b)/);
  const cgiDataTokenMatch = safeHtml.match(/wx\.cgiData\b[\s\S]{0,1500}?\btoken\s*[:=]\s*(?:["'](\d{5,})["']|(\d{5,})\b)/);
  const jsonTokenMatch = safeHtml.match(/["']token["']\s*:\s*["'](\d{5,})["']/);

  const htmlToken =
    (commonDataTokenMatch && (commonDataTokenMatch[1] || commonDataTokenMatch[2])) ||
    (cgiDataTokenMatch && (cgiDataTokenMatch[1] || cgiDataTokenMatch[2])) ||
    (jsonTokenMatch && jsonTokenMatch[1]) ||
    '';
  const token = urlToken || htmlToken;

  // Must have a real numeric session token
  if (!token) {
    return { loggedIn: false };
  }

  const nickMatch =
    safeHtml.match(/\bnick_name\s*:\s*["']([^"']+)["']/) ||
    safeHtml.match(/"nick_name"\s*:\s*"([^"]+)"/) ||
    safeHtml.match(/\breal_nick_name\s*:\s*["']([^"']+)["']/);
  const usernameMatch =
    safeHtml.match(/\buser_name\s*:\s*["']([^"']+)["']/) ||
    safeHtml.match(/"user_name"\s*:\s*"([^"]+)"/);
  const ticketMatch =
    safeHtml.match(/\bticket\s*:\s*["']([^"']+)["']/) ||
    safeHtml.match(/"ticket"\s*:\s*"([^"]+)"/);
  const timeMatch = safeHtml.match(/\btime\s*:\s*["'](\d+)["']/);
  const headImgMatch =
    safeHtml.match(/\bhead_img\s*:\s*['"]([^'"]+)['"]/) ||
    safeHtml.match(/"head_img"\s*:\s*"([^"]+)"/);
  const avatarMatch = safeHtml.match(/class="weui-desktop-account__thumb"[^>]*src="([^"]+)"/);

  const userName = usernameMatch ? usernameMatch[1].trim() : '';
  const nickName = nickMatch ? decodeHtmlEntities(nickMatch[1]) : '';
  const ticket = ticketMatch ? ticketMatch[1].trim() : '';

  // If HTML is clearly the unauthenticated login page and we were not redirected to an authenticated route with a token, reject.
  if (isLoginPageHtml(safeHtml) && !(isHomeRoute && urlToken)) {
    return { loggedIn: false };
  }

  // Require either a confirmed authenticated route with numeric token OR verified account fields in wx.commonData.
  const hasVerifiedIdentity = Boolean(userName || nickName || ticket);
  if (!(isHomeRoute && urlToken) && !hasVerifiedIdentity) {
    return { loggedIn: false };
  }

  let avatar = avatarMatch ? avatarMatch[1] : (headImgMatch ? headImgMatch[1] : null);
  if (avatar && avatar.startsWith('http://')) {
    avatar = avatar.replace('http://', 'https://');
  }

  return {
    loggedIn: true,
    token,
    ticket,
    userName,
    svrTime: timeMatch ? timeMatch[1] : '',
    userId: userName || 'wechat',
    username: nickName || userName || '微信公众号',
    avatar
  };
}

module.exports = {
  WECHAT_COOKIE_DOMAINS,
  isMpWeixinCookieDomain,
  hasWechatAuthCookies,
  buildWechatCookieFallbackStatus,
  isLoginPageUrl,
  isLoginPageHtml,
  extractWechatTokenFromUrl,
  extractWechatRedirectUrl,
  parseWechatHomeResponse
};

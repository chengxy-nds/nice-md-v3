/**
 * Pure, zero-dependency WeChat Official Account (mp.weixin.qq.com) login verification helpers.
 * Shared by electron/desktop-bridge.cjs and electron/publish-adapters.cjs.
 */

const WECHAT_COOKIE_DOMAINS = ['mp.weixin.qq.com'];

function isMpWeixinCookieDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const normalized = domain.trim().toLowerCase().replace(/^\./, '');
  return normalized === 'mp.weixin.qq.com';
}

/**
 * Verify that the Electron session actually holds authenticated mp.weixin.qq.com session cookies
 * rather than anonymous tracking/CSRF cookies (ua_id, mm_lang, rand_info, or generic .qq.com cookies).
 */
function hasWechatAuthCookies(cookies, nowMs = Date.now()) {
  if (!Array.isArray(cookies) || cookies.length === 0) return false;

  const nowSec = nowMs / 1000;
  const mpCookies = new Map();
  for (const cookie of cookies) {
    if (!cookie || typeof cookie.name !== 'string') continue;
    if (!isMpWeixinCookieDomain(cookie.domain)) continue;
    if (typeof cookie.expirationDate === 'number' && cookie.expirationDate > 0 && cookie.expirationDate < nowSec) {
      continue;
    }
    const value = typeof cookie.value === 'string' ? cookie.value.trim() : '';
    if (!value) continue;
    mpCookies.set(cookie.name, value);
  }

  const slaveSid = mpCookies.get('slave_sid') || '';
  const slaveUser = mpCookies.get('slave_user') || '';
  const dataTicket = mpCookies.get('data_ticket') || '';
  const bizuin = mpCookies.get('bizuin') || mpCookies.get('data_bizuin') || '';

  // Real authenticated mp.weixin.qq.com sessions carry slave_sid + (slave_user or bizuin),
  // or data_ticket + (slave_user or bizuin).
  if (slaveSid.length >= 10 && (slaveUser.length >= 3 || /^\d{5,}$/.test(bizuin))) {
    return true;
  }
  if (dataTicket.length >= 10 && (slaveUser.length >= 3 || /^\d{5,}$/.test(bizuin))) {
    return true;
  }

  return false;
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
  const isHomeRoute = pathname.startsWith('/cgi-bin/home') || pathname.startsWith('/cgi-bin/appmsg');

  // Extract numeric WeChat session token strictly from wx.commonData / cgiData (never arbitrary JS `t: "..."`)
  const commonDataBlockMatch = safeHtml.match(/wx\.commonData\s*=\s*\{[\s\S]{0,1600}/);
  const commonDataBlock = commonDataBlockMatch ? commonDataBlockMatch[0] : '';

  const commonDataTokenMatch = commonDataBlock.match(/\bdata\s*:\s*\{[\s\S]{0,600}?\bt\s*:\s*["'](\d{5,})["']/);
  const explicitTokenMatch =
    commonDataTokenMatch ||
    safeHtml.match(/wx\.cgiData\b[\s\S]{0,600}?\btoken\s*[:=]\s*["'](\d{5,})["']/) ||
    safeHtml.match(/["']token["']\s*:\s*["'](\d{5,})["']/);

  const htmlToken = explicitTokenMatch ? explicitTokenMatch[1] : '';
  const token = urlToken || htmlToken;

  // Must have a real numeric session token
  if (!token) {
    return { loggedIn: false };
  }

  // If HTML is clearly the unauthenticated login page and we were not redirected to /cgi-bin/home with a token, reject.
  if (isLoginPageHtml(safeHtml) && !(isHomeRoute && urlToken)) {
    return { loggedIn: false };
  }

  const nickMatch = safeHtml.match(/\bnick_name\s*:\s*["']([^"']+)["']/);
  const usernameMatch = safeHtml.match(/\buser_name\s*:\s*["']([^"']+)["']/);
  const ticketMatch = safeHtml.match(/\bticket\s*:\s*["']([^"']+)["']/);
  const timeMatch = safeHtml.match(/\btime\s*:\s*["'](\d+)["']/);
  const headImgMatch = safeHtml.match(/\bhead_img\s*:\s*['"]([^'"]+)['"]/);
  const avatarMatch = safeHtml.match(/class="weui-desktop-account__thumb"[^>]*src="([^"]+)"/);

  const userName = usernameMatch ? usernameMatch[1].trim() : '';
  const nickName = nickMatch ? nickMatch[1].trim() : '';
  const ticket = ticketMatch ? ticketMatch[1].trim() : '';

  // Require either a confirmed /cgi-bin/home redirect with numeric token OR verified account fields in wx.commonData.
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
  parseWechatHomeResponse
};

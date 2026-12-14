/**
 * Electron Desktop WebRequest CORS & Cloud-Host Header Utilities
 *
 * Prevents duplicate case-variant `Access-Control-Allow-Origin` headers (which
 * cause Chromium to abort already-CORS-enabled endpoints like Aliyun OSS with
 * `TypeError: Failed to fetch`), avoids pairing `*` with `credentials: true`,
 * and keeps loopback `/api/*` security boundaries intact.
 */

const CLOUD_API_HOST_SUFFIXES = [
  '.aliyuncs.com',
  '.myqcloud.com',
  '.qiniup.com',
  '.qiniucs.com',
  '.upyun.com',
  '.myhuaweicloud.com',
  '.amazonaws.com',
  '.r2.cloudflarestorage.com',
  '.tidbcloud.com',
  '.neon.tech',
];

const CLOUD_API_EXACT_HOSTS = new Set([
  'api.github.com',
  'uploads.github.com',
  'v0.api.upyun.com',
  'upload.qiniup.com',
  'up-z1.qiniup.com',
  'up-z2.qiniup.com',
  'up-na0.qiniup.com',
  'up-as0.qiniup.com',
]);

function shouldSkipWebRequestRewrite(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

function isCloudStorageOrDbHost(hostname) {
  if (!hostname || typeof hostname !== 'string') return false;
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  if (CLOUD_API_EXACT_HOSTS.has(host)) return true;
  return CLOUD_API_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function getHeaderCaseInsensitive(headers, targetName) {
  if (!headers || typeof headers !== 'object') return undefined;
  const lower = targetName.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      return headers[key];
    }
  }
  return undefined;
}

function deleteHeaderCaseInsensitive(headers, targetName) {
  if (!headers || typeof headers !== 'object') return;
  const lower = targetName.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      delete headers[key];
    }
  }
}

function setHeaderCaseInsensitive(headers, targetName, values) {
  deleteHeaderCaseInsensitive(headers, targetName);
  headers[targetName.toLowerCase()] = Array.isArray(values) ? values : [String(values)];
}

function isValidHttpOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function mergeCommaTokens(existingRaw, extraTokens = []) {
  const seenLower = new Set();
  const result = [];
  const pushToken = (tok) => {
    const trimmed = String(tok || '').trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    if (seenLower.has(lower)) return;
    seenLower.add(lower);
    result.push(trimmed);
  };

  const list = Array.isArray(existingRaw)
    ? existingRaw
    : typeof existingRaw === 'string'
      ? [existingRaw]
      : [];
  for (const entry of list) {
    String(entry)
      .split(',')
      .forEach(pushToken);
  }
  for (const tok of extraTokens) {
    pushToken(tok);
  }
  return result;
}

const DEFAULT_CREDENTIALED_ALLOW_HEADERS = [
  'Authorization',
  'Content-Type',
  'X-Requested-With',
  'Accept',
  'Origin',
  'Cache-Control',
  'X-CSRF-Token',
  'x-secsdk-csrf-request',
  'x-secsdk-csrf-version',
  'x-ca-key',
  'x-ca-nonce',
  'x-ca-signature',
  'x-ca-signature-headers',
  'x-zse-93',
  'x-zse-96',
];

/**
 * Normalize CORS response headers without ever emitting duplicate case-variant
 * keys (`Access-Control-Allow-Origin` + `access-control-allow-origin`) or the
 * invalid `*` + `Access-Control-Allow-Credentials: true` pair.
 * When `credentials: true` is active, Chromium rejects wildcard `*` in
 * `Access-Control-Allow-Headers`, so any preflight `Access-Control-Request-Headers`
 * must be echoed back explicitly.
 */
function normalizeCorsResponseHeaders(responseHeaders, requestOrigin = '', requestedHeaders = '') {
  const headers = responseHeaders && typeof responseHeaders === 'object'
    ? { ...responseHeaders }
    : {};

  // Collect existing exposed headers plus custom `x-*` response headers (e.g. Juejin's `x-ware-csrf-token`, OSS `x-oss-*`)
  const existingExposeRaw = getHeaderCaseInsensitive(headers, 'access-control-expose-headers');
  const dynamicCustomHeaders = Object.keys(headers).filter((k) => {
    const lower = k.toLowerCase();
    return lower.startsWith('x-') && !lower.startsWith('access-control-');
  });
  const exposeTokens = mergeCommaTokens(existingExposeRaw, [
    'ETag',
    'x-oss-request-id',
    'x-ware-csrf-token',
    'Content-Length',
    'Content-Type',
    ...dynamicCustomHeaders,
  ]).filter((h) => h !== '*');

  const existingAllowHeadersRaw = getHeaderCaseInsensitive(headers, 'access-control-allow-headers');
  const existingVaryRaw = getHeaderCaseInsensitive(headers, 'vary');

  deleteHeaderCaseInsensitive(headers, 'access-control-allow-origin');
  deleteHeaderCaseInsensitive(headers, 'access-control-allow-credentials');
  deleteHeaderCaseInsensitive(headers, 'access-control-allow-headers');
  deleteHeaderCaseInsensitive(headers, 'access-control-allow-methods');
  deleteHeaderCaseInsensitive(headers, 'access-control-expose-headers');

  if (isValidHttpOrigin(requestOrigin)) {
    setHeaderCaseInsensitive(headers, 'access-control-allow-origin', [requestOrigin]);
    setHeaderCaseInsensitive(headers, 'access-control-allow-credentials', ['true']);

    const varyTokens = mergeCommaTokens(existingVaryRaw, ['Origin']);
    setHeaderCaseInsensitive(headers, 'vary', [varyTokens.join(', ')]);

    const requestedList = typeof requestedHeaders === 'string'
      ? requestedHeaders.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const allowHeadersTokens = mergeCommaTokens(existingAllowHeadersRaw, [
      ...requestedList,
      ...DEFAULT_CREDENTIALED_ALLOW_HEADERS,
    ]).filter((h) => h !== '*');
    setHeaderCaseInsensitive(headers, 'access-control-allow-headers', [allowHeadersTokens.join(', ')]);
  } else {
    setHeaderCaseInsensitive(headers, 'access-control-allow-origin', ['*']);
    setHeaderCaseInsensitive(headers, 'access-control-allow-headers', ['*']);
  }

  setHeaderCaseInsensitive(headers, 'access-control-allow-methods', ['GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD']);
  setHeaderCaseInsensitive(headers, 'access-control-expose-headers', [exposeTokens.join(', ')]);

  return headers;
}

/**
 * Rewrite `SameSite=Lax|Strict` -> `SameSite=None; Secure` ONLY for cross-origin
 * HTTPS subresource requests initiated from the desktop app renderer, leaving
 * first-party login-window navigations and `http://` responses untouched.
 */
function rewriteSetCookieForCrossSite(setCookieHeaders, requestUrl = '', requestOrigin = '') {
  if (!Array.isArray(setCookieHeaders) || setCookieHeaders.length === 0) {
    return setCookieHeaders;
  }
  if (!/^https:\/\//i.test(String(requestUrl || ''))) {
    return setCookieHeaders;
  }
  if (!isValidHttpOrigin(requestOrigin)) {
    return setCookieHeaders;
  }
  try {
    const reqHost = new URL(requestUrl).hostname.toLowerCase();
    const origHost = new URL(requestOrigin).hostname.toLowerCase();
    if (reqHost === origHost) {
      return setCookieHeaders;
    }
  } catch {
    return setCookieHeaders;
  }

  return setCookieHeaders.map((cookieStr) => {
    if (typeof cookieStr !== 'string') return cookieStr;
    const hasSecure = /;\s*Secure\b/i.test(cookieStr);
    const sameSiteSuffix = hasSecure ? 'SameSite=None' : 'SameSite=None; Secure';
    if (/SameSite\s*=\s*(?:Lax|Strict)/i.test(cookieStr)) {
      return cookieStr.replace(/SameSite\s*=\s*(?:Lax|Strict)/gi, sameSiteSuffix);
    }
    if (!/SameSite\s*=/i.test(cookieStr)) {
      return `${cookieStr}; ${sameSiteSuffix}`;
    }
    if (!hasSecure && /SameSite\s*=\s*None/i.test(cookieStr)) {
      return `${cookieStr}; Secure`;
    }
    return cookieStr;
  });
}

module.exports = {
  shouldSkipWebRequestRewrite,
  isCloudStorageOrDbHost,
  getHeaderCaseInsensitive,
  deleteHeaderCaseInsensitive,
  setHeaderCaseInsensitive,
  normalizeCorsResponseHeaders,
  rewriteSetCookieForCrossSite,
};

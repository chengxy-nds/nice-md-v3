// Shared OSS / TiDB proxy logic (item 9).
//
// This module is the single implementation of the proxy helpers that used
// to exist in three places with drift:
//   - api/oss-proxy.js + api/tidb-proxy.js (Vercel Edge, Web Standard APIs)
//   - vite.config.js inline createOssProxyMiddleware / createTidbProxyMiddleware
//     (dev server, Node APIs — Node `crypto` HMAC, Buffer base64)
//
// It uses only Web Standard APIs (TextEncoder, crypto.subtle, btoa, URL),
// so the exact same code runs in Vercel Edge, in the Vite dev server
// (Node 18+ provides all of these as globals), and in any other
// standards-compliant runtime. Callers only differ in how they read the
// environment (process.env on Vercel, loadEnv() in Vite) and in how they
// shape HTTP responses — the crypto, naming and validation logic is shared.
//
// Behaviour notes (verified against both previous implementations):
// - OSS policy: 1h expiry, bucket condition, `starts-with $key ''`,
//   100MB content-length range; HMAC-SHA1 signature over the base64 policy.
// - TiDB: the connection URL is parsed into an https `http-<host>` target
//   with Basic auth; the hostname allowlist (*.tidbcloud.com) that only
//   the production proxy enforced is now enforced in dev too.
function pad2(n) {
  return String(n).padStart(2, '0');
}

export function resolveOssConfig(env) {
  const ak = (env.OSS_ACCESS_KEY_ID || env.ALIYUN_OSS_ACCESS_KEY_ID || env.OSS_AK || '').trim();
  const sk = (env.OSS_ACCESS_KEY_SECRET || env.ALIYUN_OSS_ACCESS_KEY_SECRET || env.OSS_SK || '').trim();
  const bucket = (env.OSS_BUCKET || env.ALIYUN_OSS_BUCKET || env.OSS_BUCKET_NAME || '').trim();
  const endpoint = (env.OSS_ENDPOINT || env.ALIYUN_OSS_ENDPOINT || env.OSS_REGION || '').trim();
  const domain = (env.OSS_DOMAIN || env.ALIYUN_OSS_DOMAIN || '').trim();
  const basePath = (env.OSS_BASE_PATH || env.ALIYUN_OSS_BASE_PATH || '').trim();

  if (!ak || !sk || !bucket || !endpoint) {
    return null;
  }

  return { accessKeyId: ak, accessKeySecret: sk, bucket, endpoint, domain, basePath };
}

export function sanitizeDomain(domain, fallbackHost) {
  if (!domain || typeof domain !== 'string') return `https://${fallbackHost}`;
  const trimmed = domain.trim();
  if (!trimmed || trimmed === '1' || trimmed === '0' || !trimmed.includes('.')) {
    return `https://${fallbackHost}`;
  }
  const withProto = (trimmed.startsWith('http://') || trimmed.startsWith('https://'))
    ? trimmed
    : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

export function sanitizeBasePath(basePath) {
  if (!basePath || typeof basePath !== 'string') return '';
  const trimmed = basePath.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  if (trimmed === '1' || trimmed === '0' || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'null') {
    return '';
  }
  return trimmed;
}

export function generateObjectName(filename, basePath = '') {
  const ext = ((filename || 'image.png').split('.').pop() || 'png').toLowerCase();
  const now = new Date();
  const uuid = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
  const datePath = `${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${uuid}.${ext}`;
  const cleanBase = sanitizeBasePath(basePath);
  return cleanBase ? `${cleanBase}/${datePath}` : datePath;
}

export function buildBucketHost(bucket, endpoint) {
  let host = (endpoint || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '').trim();
  if (host.startsWith(`${bucket}.`)) {
    return host;
  }
  return `${bucket}.${host}`;
}

export function base64Encode(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64EncodeBasicAuth(user, pass) {
  return base64Encode(`${user}:${pass}`);
}

export async function hmacSha1Base64(keyStr, dataStr) {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(keyStr),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(dataStr));
  const bytes = new Uint8Array(sig);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function generateSignedUploadParams(ossConfig, filename = 'image.png') {
  const objectName = generateObjectName(filename, ossConfig.basePath);
  const bucketHost = buildBucketHost(ossConfig.bucket, ossConfig.endpoint);

  // Policy valid for 1 hour
  const expiration = new Date(Date.now() + 3600 * 1000);
  const policyObj = {
    expiration: expiration.toISOString(),
    conditions: [
      { bucket: ossConfig.bucket },
      ['starts-with', '$key', ''],
      ['content-length-range', 0, 100 * 1024 * 1024], // 100MB limit
    ],
  };

  const policyBase64 = base64Encode(JSON.stringify(policyObj));
  const signature = await hmacSha1Base64(ossConfig.accessKeySecret, policyBase64);

  const cleanDomain = sanitizeDomain(ossConfig.domain, bucketHost);
  const fileUrl = `${cleanDomain}/${objectName}`;
  const uploadUrl = `https://${bucketHost}/`;

  return {
    success: true,
    uploadUrl,
    fileUrl,
    formData: {
      key: objectName,
      policy: policyBase64,
      OSSAccessKeyId: ossConfig.accessKeyId,
      success_action_status: '200',
      Signature: signature,
    },
  };
}

export function resolveTidbConfig(envUrl) {
  if (!envUrl) return null;
  try {
    const parsed = new URL(envUrl);
    const user = decodeURIComponent(parsed.username || '');
    const pass = decodeURIComponent(parsed.password || '');
    const host = parsed.hostname;
    if (!host) return null;
    const db = (parsed.pathname || '').replace(/^\//, '');
    const httpHost = host.startsWith('http-') ? host : `http-${host}`;
    return {
      targetUrl: `https://${httpHost}/v1beta/sql`,
      authorization: `Basic ${base64EncodeBasicAuth(user, pass)}`,
      database: db || 'easymd',
      host: httpHost,
    };
  } catch {
    return null;
  }
}

// The production proxy only ever forwards to TiDB Cloud hosts. The dev
// server previously skipped this check — enforce it everywhere.
export function isTidbCloudHost(url) {
  try {
    return new URL(url).hostname.endsWith('.tidbcloud.com');
  } catch {
    return false;
  }
}

// Headers a proxy request is allowed to forward upstream.
export function isAllowedProxyHeader(name) {
  const lower = String(name || '').toLowerCase();
  return (
    lower.startsWith('tidb-') ||
    lower === 'authorization' ||
    lower === 'content-type' ||
    lower === 'accept-encoding' ||
    lower === 'user-agent' ||
    lower.startsWith('x-')
  );
}

// ── Article & Image Proxy Helpers (shared by api/article-proxy.js & vite.config.js) ──

const MAX_HTML_BYTES = 5 * 1024 * 1024;   // 5 MB
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 15000;

function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => {
    if (!/^\d{1,3}$/.test(p)) return -1;
    return Number(p);
  });
  if (nums.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = nums;
  if (a === 0) return true;                          // 0.0.0.0/8
  if (a === 10) return true;                         // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true;                        // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true;           // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;  // 172.16.0.0/12
  if (a === 192 && b === 0 && nums[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true;           // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true;   // 198.18.0.0/15 benchmark
  if (a >= 224) return true;                         // multicast & reserved
  return false;
}

function isBlockedIpv6(rawHost) {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  if (host === '::' || host === '::1') return true;
  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (host.startsWith('::ffff:')) {
    const tail = host.slice(7);
    if (tail.includes('.')) {
      return isPrivateOrReservedIpv4(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ip = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIpv4(ip);
      }
    }
    return true;
  }
  const firstSegment = host.split(':')[0] || '';
  if (/^f[cd]/i.test(firstSegment)) return true; // fc00::/7 ULA
  if (/^fe[89ab]/i.test(firstSegment)) return true; // fe80::/10 link-local
  if (/^ff/i.test(firstSegment)) return true; // multicast
  return false;
}

export function validateExternalFetchUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, error: '请输入有效的文章或图片链接' };
  }
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '链接格式不正确，请以 http:// 或 https:// 开头' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '仅支持 http:// 或 https:// 协议的链接' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: '不允许包含认证凭据的链接' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host) {
    return { ok: false, error: '链接缺少主机名' };
  }

  // Block localhost, local/internal hostnames, metadata endpoints
  if (
    host === 'localhost' ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    return { ok: false, error: '禁止访问本地或内网地址' };
  }

  // Block IPv6 private / loopback / mapped addresses
  if (host.includes(':') || parsed.hostname.startsWith('[')) {
    if (isBlockedIpv6(parsed.hostname)) {
      return { ok: false, error: '禁止访问内网或保留 IPv6 地址' };
    }
  }

  // Block numeric-only / hex / octal IPv4 obfuscations & dotted IPv4 literals
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return { ok: false, error: '禁止访问原始数字 IP 地址' };
  }
  if (/^(\d+|0x[0-9a-f]+)(\.(\d+|0x[0-9a-f]+)){1,3}$/i.test(host)) {
    if (isPrivateOrReservedIpv4(host)) {
      return { ok: false, error: '禁止访问内网或保留 IP 地址' };
    }
  }

  return { ok: true, url: parsed };
}

export function isWechatCaptchaHtml(html) {
  if (!html || typeof html !== 'string') return false;
  // Real WeChat articles include #js_content body container
  const hasArticleContent = /id\s*=\s*["']js_content["']/i.test(html);
  if (hasArticleContent) return false;

  return (
    /wappoc_appmsgcaptcha/i.test(html) ||
    /secitptpage\/verify/i.test(html) ||
    (html.includes('环境异常') && (html.includes('完成验证') || html.includes('去验证')))
  );
}

export function buildArticleFetchHeaders(targetUrl, mode = 'html') {
  const host = targetUrl.hostname.toLowerCase();
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  if (mode === 'image') {
    const isWechatMedia =
      host.endsWith('qpic.cn') ||
      host.endsWith('qlogo.cn') ||
      host.endsWith('weixin.qq.com') ||
      host.endsWith('wx.qq.com');
    return {
      'User-Agent': ua,
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Referer: isWechatMedia ? 'https://mp.weixin.qq.com/' : `${targetUrl.origin}/`,
    };
  }

  return {
    'User-Agent': ua,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Cache-Control': 'no-cache',
    'Upgrade-Insecure-Requests': '1',
  };
}

function sniffImageContentType(bytes) {
  if (!bytes || bytes.length < 4) return null;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: 47 49 46 38
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // BMP: 42 4D
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  return null;
}

async function readLimitedBytes(response, maxBytes) {
  const lenHeader = response.headers.get('content-length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      const err = new Error(`远程资源体积超出限制（最大 ${Math.round(maxBytes / 1024 / 1024)} MB）`);
      err.statusCode = 413;
      throw err;
    }
  }

  if (!response.body || typeof response.body.getReader !== 'function') {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      const err = new Error(`远程资源体积超出限制（最大 ${Math.round(maxBytes / 1024 / 1024)} MB）`);
      err.statusCode = 413;
      throw err;
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        const err = new Error(`远程资源体积超出限制（最大 ${Math.round(maxBytes / 1024 / 1024)} MB）`);
        err.statusCode = 413;
        throw err;
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function fetchExternalSafely(rawUrl, mode = 'html') {
  const initialCheck = validateExternalFetchUrl(rawUrl);
  if (!initialCheck.ok) {
    const err = new Error(initialCheck.error);
    err.statusCode = 400;
    throw err;
  }

  let currentUrl = initialCheck.url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await fetch(currentUrl.href, {
        method: 'GET',
        headers: buildArticleFetchHeaders(currentUrl, mode),
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          const err = new Error('远程服务器返回了无效的重定向');
          err.statusCode = 502;
          throw err;
        }
        let nextHref;
        try {
          nextHref = new URL(location, currentUrl.href).href;
        } catch {
          const err = new Error('重定向地址格式无效');
          err.statusCode = 502;
          throw err;
        }
        const nextCheck = validateExternalFetchUrl(nextHref);
        if (!nextCheck.ok) {
          const err = new Error(`已拦截不安全的重定向目标：${nextCheck.error}`);
          err.statusCode = 403;
          throw err;
        }
        currentUrl = nextCheck.url;
        continue;
      }

      return { response, finalUrl: currentUrl.href };
    }

    const err = new Error('重定向次数过多');
    err.statusCode = 502;
    throw err;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('抓取远程页面超时，请稍后重试');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchArticleHtml(rawUrl) {
  const { response, finalUrl } = await fetchExternalSafely(rawUrl, 'html');
  if (!response.ok) {
    const err = new Error(`目标页面返回 HTTP ${response.status}`);
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const bytes = await readLimitedBytes(response, MAX_HTML_BYTES);
  const html = new TextDecoder('utf-8').decode(bytes);
  const needsVerification = isWechatCaptchaHtml(html);

  return {
    success: true,
    html,
    finalUrl,
    needsVerification,
  };
}

export async function fetchArticleImage(rawUrl) {
  const { response, finalUrl } = await fetchExternalSafely(rawUrl, 'image');
  if (!response.ok) {
    const err = new Error(`图片拉取失败（HTTP ${response.status}）`);
    err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw err;
  }

  const bytes = await readLimitedBytes(response, MAX_IMAGE_BYTES);
  const rawType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const sniffed = sniffImageContentType(bytes);

  // Reject HTML / JS / SVG-script responses disguised as images
  const isSafeRasterMime =
    rawType.startsWith('image/') && rawType !== 'image/svg+xml';

  const contentType = isSafeRasterMime ? rawType : sniffed;
  if (!contentType) {
    const err = new Error('目标链接返回的不是有效的图片格式');
    err.statusCode = 415;
    throw err;
  }

  return {
    bytes,
    contentType,
    finalUrl,
  };
}

export const DEFAULT_ZHUQUE_ENDPOINT =
  'https://ai-gateway.edgeone.link/v1/providers/zhuque-text/classify';
const ZHUQUE_TIMEOUT_MS = 30000;
const ZHUQUE_MAX_TEXT_LENGTH = 120000;
const ZHUQUE_POLL_MAX_ATTEMPTS = 15;
const ZHUQUE_POLL_INTERVAL_MS = 800;

export function resolveZhuqueDefaultConfig(env = {}) {
  const apiKey = String(env.MAKERS_MODELS_KEY || env.ZHUQUE_API_KEY || '').trim();
  const rawEndpoint = String(env.ZHUQUE_ENDPOINT || '').trim();
  const checked = validateZhuqueEndpointUrl(rawEndpoint || DEFAULT_ZHUQUE_ENDPOINT);
  const endpoint = checked.ok ? checked.url.href : DEFAULT_ZHUQUE_ENDPOINT;
  return {
    hasDefaultKey: Boolean(apiKey),
    apiKey,
    endpoint,
  };
}

export function validateZhuqueEndpointUrl(rawUrl) {
  const candidate =
    typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : DEFAULT_ZHUQUE_ENDPOINT;
  const baseCheck = validateExternalFetchUrl(candidate);
  if (!baseCheck.ok) {
    return baseCheck;
  }
  if (baseCheck.url.protocol !== 'https:') {
    return { ok: false, error: '朱雀检测接口仅支持 https:// 安全协议' };
  }
  return baseCheck;
}

function extractZhuqueErrorMessage(payload, fallback) {
  if (!payload || typeof payload !== 'object') return fallback;
  const direct =
    payload.error?.message ||
    (typeof payload.error === 'string' ? payload.error : '') ||
    payload.message ||
    payload.msg ||
    payload.detail ||
    payload.Response?.Error?.Message;
  return typeof direct === 'string' && direct.trim() ? direct.trim() : fallback;
}

function hasZhuqueResultPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const root = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  return Boolean(
    Array.isArray(root.segment_labels) ||
      Array.isArray(root.segments) ||
      (root.labels_ratio && typeof root.labels_ratio === 'object') ||
      typeof root.softmax_confidence === 'number'
  );
}

function extractZhuqueTaskId(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const root = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  const raw = root.TaskId || root.taskId || root.task_id || '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export async function callZhuqueTextDetect({ text, isMerge = false, apiKey = '', endpoint = '' } = {}) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) {
    const err = new Error('检测文本不能为空');
    err.statusCode = 400;
    throw err;
  }
  if (cleanText.length > ZHUQUE_MAX_TEXT_LENGTH) {
    const err = new Error(`单次检测文本请控制在 ${ZHUQUE_MAX_TEXT_LENGTH} 字以内`);
    err.statusCode = 400;
    throw err;
  }

  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!cleanKey) {
    const err = new Error('请先在「配置中心 → AI 检测」填写腾讯朱雀 API Key');
    err.statusCode = 400;
    throw err;
  }

  const endpointCheck = validateZhuqueEndpointUrl(endpoint);
  if (!endpointCheck.ok) {
    const err = new Error(endpointCheck.error || '朱雀接口地址无效');
    err.statusCode = 400;
    throw err;
  }

  const targetUrl = endpointCheck.url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ZHUQUE_TIMEOUT_MS);

  try {
    const response = await fetch(targetUrl.href, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        text: cleanText,
        is_merge: Boolean(isMerge),
      }),
      redirect: 'error',
      signal: controller.signal,
    });

    const rawText = await response.text();
    let payload = null;
    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const msg = extractZhuqueErrorMessage(
        payload,
        response.status === 401 || response.status === 403
          ? '朱雀 API Key 无效或无调用权限'
          : `朱雀检测接口返回 HTTP ${response.status}`
      );
      const err = new Error(msg);
      err.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
      throw err;
    }

    if (!payload || typeof payload !== 'object') {
      const err = new Error('朱雀检测接口返回了无法解析的响应格式');
      err.statusCode = 502;
      throw err;
    }

    if (hasZhuqueResultPayload(payload)) {
      return payload;
    }

    // Optional async task polling if gateway returns a TaskId
    const taskId = extractZhuqueTaskId(payload);
    if (!taskId) {
      return payload;
    }

    const queryUrl = `${targetUrl.origin}/v1/providers/zhuque-text/query/${encodeURIComponent(taskId)}`;
    for (let attempt = 0; attempt < ZHUQUE_POLL_MAX_ATTEMPTS; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, ZHUQUE_POLL_INTERVAL_MS));
      const pollRes = await fetch(queryUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${cleanKey}`,
          'Work-Infer-Action': 'query',
        },
        redirect: 'error',
        signal: controller.signal,
      });

      const pollText = await pollRes.text();
      let pollPayload = null;
      try {
        pollPayload = pollText ? JSON.parse(pollText) : null;
      } catch {
        pollPayload = null;
      }

      if (!pollRes.ok) {
        const err = new Error(
          extractZhuqueErrorMessage(pollPayload, `查询朱雀检测结果失败（HTTP ${pollRes.status}）`)
        );
        err.statusCode = pollRes.status >= 400 && pollRes.status < 500 ? pollRes.status : 502;
        throw err;
      }

      if (hasZhuqueResultPayload(pollPayload)) {
        return pollPayload;
      }

      const statusText = String(
        pollPayload?.status || pollPayload?.data?.status || ''
      ).toLowerCase();
      if (statusText === 'failed' || statusText === 'error') {
        const err = new Error(extractZhuqueErrorMessage(pollPayload, '朱雀检测任务执行失败'));
        err.statusCode = 502;
        throw err;
      }
    }

    const timeoutErr = new Error('朱雀异步检测等待超时，请稍后重试');
    timeoutErr.statusCode = 504;
    throw timeoutErr;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('朱雀检测请求超时，请稍后重试');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}



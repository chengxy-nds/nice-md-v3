/**
 * EasyMD Desktop Embedded Loopback Server
 *
 * Serves compiled Vite static assets (`dist/`) and mounts the local `/api/*`
 * proxy endpoints (`/api/article-proxy`, `/api/oss-proxy`, `/api/tidb-proxy`)
 * strictly on `127.0.0.1:<ephemeralPort>` so packaged macOS & Windows apps
 * have 100% feature parity with the Web version (including relative `/svg/*`
 * icons, WeChat article & image extraction, OSS signing, and TiDB sync)
 * without `file://` protocol breakages or external server dependencies.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB guard for proxy JSON payloads
const DEFAULT_DESKTOP_PORT = 41789; // Fixed loopback port so localStorage/IndexedDB origin survives restarts & upgrades
const DESKTOP_PORT_FALLBACK_SPAN = 12;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

let proxySharedPromise = null;
function loadProxyShared() {
  if (!proxySharedPromise) {
    const sharedPath = path.resolve(__dirname, '../api/lib/proxy-shared.js');
    proxySharedPromise = import(pathToFileURL(sharedPath).href);
  }
  return proxySharedPromise;
}

/**
 * Lightweight `.env` parser (for optional desktop-side OSS / TiDB defaults).
 */
function parseEnvFile(filePath) {
  const result = {};
  try {
    if (!filePath || !fs.existsSync(filePath)) return result;
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key) result[key] = value;
    }
  } catch {
    // Ignore unreadable optional env files
  }
  return result;
}

function resolveDesktopEnv(extraEnvDirs = []) {
  const merged = {};
  for (const dir of extraEnvDirs) {
    if (!dir) continue;
    Object.assign(merged, parseEnvFile(path.join(dir, '.env')));
    Object.assign(merged, parseEnvFile(path.join(dir, '.env.local')));
  }
  Object.assign(merged, process.env);
  return merged;
}

function sendJson(res, statusCode, payload) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('请求体超出体积限制');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function isAllowedLoopbackOrigin(req, expectedOrigin) {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin navigations / non-CORS requests
  return origin === expectedOrigin;
}

function applySameOriginCors(req, res, expectedOrigin) {
  const origin = req.headers.origin;
  if (origin && origin === expectedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', expectedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-TiDB-Target-URL, X-TiDB-Use-Default, TiDB-Database, X-Zhuque-Api-Key');
}

/**
 * Resolve a static request pathname strictly inside `distRoot`.
 * Returns `null` if the path attempts directory traversal or contains null bytes.
 */
function resolveConfinedPath(distRoot, rawPathname) {
  if (!rawPathname || typeof rawPathname !== 'string') return null;
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  // Reject raw backslashes or dot-dot segments up front
  const normalizedSlashes = decoded.replace(/\\/g, '/');
  if (normalizedSlashes.split('/').includes('..')) {
    return null;
  }

  const relative = normalizedSlashes.replace(/^\/+/, '') || 'index.html';
  const rootDir = path.resolve(distRoot);
  const resolved = path.resolve(rootDir, relative);

  if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * Start the embedded loopback server on `127.0.0.1`.
 *
 * @param {object} options
 * @param {string} options.distDir - Directory containing compiled Vite assets
 * @param {number} [options.port=0] - Port to bind (`0` selects an ephemeral free port)
 * @param {string[]} [options.envDirs=[]] - Optional directories to check for `.env` / `.env.local`
 * @param {function} [options.desktopHtmlFetcher] - Optional Electron-native HTML fetcher fallback
 * @returns {Promise<{ server: http.Server, port: number, origin: string, close: () => Promise<void> }>}
 */
async function startLocalServer(options = {}) {
  const distDir = path.resolve(options.distDir || path.join(__dirname, '../dist'));
  const hasExplicitPort = Number.isInteger(options.port);
  const desiredPort = hasExplicitPort ? options.port : 0;
  const preferredPort = Number.isInteger(options.preferredPort) && options.preferredPort > 0
    ? options.preferredPort
    : 0;
  const envDirs = Array.isArray(options.envDirs) ? options.envDirs : [];
  const desktopHtmlFetcher = typeof options.desktopHtmlFetcher === 'function' ? options.desktopHtmlFetcher : null;

  const shared = await loadProxyShared();

  let boundOrigin = '';

  const server = http.createServer(async (req, res) => {
    const rawUrl = req.url || '/';
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl, boundOrigin || 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { error: 'Invalid request URL' });
      return;
    }

    const pathname = parsedUrl.pathname;

    // ── 1. `/api/article-proxy` ──
    if (pathname === '/api/article-proxy') {
      if (!isAllowedLoopbackOrigin(req, boundOrigin)) {
        sendJson(res, 403, { success: false, error: 'Cross-origin request rejected' });
        return;
      }
      applySameOriginCors(req, res, boundOrigin);
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method === 'GET') {
        const action = parsedUrl.searchParams.get('action') || '';
        if (action === 'image') {
          const targetUrl = parsedUrl.searchParams.get('url') || '';
          try {
            const { bytes, contentType } = await shared.fetchArticleImage(targetUrl);
            res.statusCode = 200;
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.end(Buffer.from(bytes));
          } catch (err) {
            sendJson(res, err?.statusCode || 502, {
              success: false,
              error: err?.message || '图片代理请求失败',
            });
          }
          return;
        }
        sendJson(res, 200, {
          status: 'ok',
          runtime: 'electron-local',
          supportsArticleProxy: true,
          supportsImageProxy: true,
        });
        return;
      }

      if (req.method === 'POST') {
        try {
          const bodyBuf = await readRequestBody(req);
          const bodyStr = bodyBuf.toString('utf8');
          const body = bodyStr ? JSON.parse(bodyStr) : {};
          const action = body?.action || 'fetch-html';
          const targetUrl = body?.url || '';

          if (action === 'fetch-image') {
            const { bytes, contentType } = await shared.fetchArticleImage(targetUrl);
            res.statusCode = 200;
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.end(Buffer.from(bytes));
            return;
          }

          let result = await shared.fetchArticleHtml(targetUrl);
          if (result.needsVerification && desktopHtmlFetcher) {
            try {
              const fallback = await desktopHtmlFetcher(targetUrl);
              if (fallback && fallback.success && fallback.html && !shared.isWechatCaptchaHtml(fallback.html)) {
                result = {
                  success: true,
                  html: fallback.html,
                  finalUrl: fallback.finalUrl || targetUrl,
                  needsVerification: false,
                };
              }
            } catch {
              // Keep original result so UI shows verification hint cleanly
            }
          }

          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, err?.statusCode || 502, {
            success: false,
            error: err?.message || '文章抓取失败',
          });
        }
        return;
      }

      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    // ── 2. `/api/oss-proxy` ──
    if (pathname === '/api/oss-proxy') {
      if (!isAllowedLoopbackOrigin(req, boundOrigin)) {
        sendJson(res, 403, { error: 'Cross-origin request rejected' });
        return;
      }
      applySameOriginCors(req, res, boundOrigin);
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const ossConfig = shared.resolveOssConfig(resolveDesktopEnv(envDirs));
      if (req.method === 'GET') {
        sendJson(res, 200, {
          status: 'ok',
          hasDefault: Boolean(ossConfig),
          bucket: ossConfig?.bucket || '',
          endpoint: ossConfig?.endpoint || '',
          domain: ossConfig?.domain || '',
        });
        return;
      }

      if (req.method === 'POST') {
        if (!ossConfig) {
          sendJson(res, 400, {
            error: '当前桌面端未配置默认阿里云 OSS 环境变量，请在「设置 → 图床存储」中填写自定义图床配置。',
          });
          return;
        }
        try {
          const bodyBuf = await readRequestBody(req);
          const bodyStr = bodyBuf.toString('utf8');
          const body = bodyStr ? JSON.parse(bodyStr) : {};
          const filename = body?.filename || 'image.png';
          const params = await shared.generateSignedUploadParams(ossConfig, filename);
          sendJson(res, 200, params);
        } catch (err) {
          sendJson(res, err?.statusCode || 500, {
            error: '生成 OSS 上传凭证失败: ' + (err?.message || 'Unknown error'),
          });
        }
        return;
      }

      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }

    // ── 3. `/api/tidb-proxy` ──
    if (pathname === '/api/tidb-proxy') {
      if (!isAllowedLoopbackOrigin(req, boundOrigin)) {
        sendJson(res, 403, { error: 'Cross-origin request rejected' });
        return;
      }
      applySameOriginCors(req, res, boundOrigin);
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const env = resolveDesktopEnv(envDirs);
      const defaultCfg = shared.resolveTidbConfig(
        env.TIDB_DATABASE_URL || env.TIDB_URI || env.DATABASE_URL
      );

      if (req.method === 'GET') {
        sendJson(res, 200, {
          status: 'ok',
          hasDefault: Boolean(defaultCfg),
        });
        return;
      }

      const rawTargetUrl = req.headers['x-tidb-target-url'];
      const useDefault =
        req.headers['x-tidb-use-default'] === '1' ||
        rawTargetUrl === '__DEFAULT__' ||
        !rawTargetUrl;

      let targetUrl = rawTargetUrl;
      let defaultAuth = null;
      let defaultDatabase = null;

      if (useDefault) {
        if (!defaultCfg) {
          sendJson(res, 400, {
            error: '当前桌面端未配置默认 TiDB 连接串，请在「设置 → 云同步」中填写自定义 TiDB 连接串。',
          });
          return;
        }
        targetUrl = defaultCfg.targetUrl;
        defaultAuth = defaultCfg.authorization;
        defaultDatabase = defaultCfg.database;
      }

      try {
        new URL(targetUrl);
      } catch {
        sendJson(res, 400, { error: 'Invalid target URL format' });
        return;
      }

      if (!shared.isTidbCloudHost(targetUrl)) {
        sendJson(res, 403, { error: 'Target URL host must be *.tidbcloud.com' });
        return;
      }

      try {
        const bodyBuf = await readRequestBody(req);
        const fetchHeaders = {};
        for (const [k, v] of Object.entries(req.headers)) {
          if (shared.isAllowedProxyHeader(k)) {
            fetchHeaders[k] = v;
          }
        }
        if (defaultAuth) fetchHeaders['authorization'] = defaultAuth;
        if (defaultDatabase && !fetchHeaders['tidb-database']) {
          fetchHeaders['tidb-database'] = defaultDatabase;
        }

        const upstream = await fetch(targetUrl, {
          method: req.method || 'POST',
          headers: fetchHeaders,
          body: bodyBuf.length > 0 ? bodyBuf : undefined,
        });

        res.statusCode = upstream.status;
        upstream.headers.forEach((v, k) => {
          const lower = k.toLowerCase();
          if (
            lower !== 'content-encoding' &&
            lower !== 'content-length' &&
            lower !== 'transfer-encoding'
          ) {
            res.setHeader(k, v);
          }
        });
        const data = await upstream.arrayBuffer();
        res.end(Buffer.from(data));
      } catch (err) {
        sendJson(res, err?.statusCode || 502, {
          message: err?.message || 'TiDB Proxy Gateway Error',
        });
      }
      return;
    }

    // ── 3.5 `/api/zhuque-detect` ──
    if (pathname === '/api/zhuque-detect') {
      if (!isAllowedLoopbackOrigin(req, boundOrigin)) {
        sendJson(res, 403, { success: false, error: 'Cross-origin request rejected' });
        return;
      }
      applySameOriginCors(req, res, boundOrigin);
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const env = resolveDesktopEnv(envDirs);
      const defaultCfg = shared.resolveZhuqueDefaultConfig(env);

      if (req.method === 'GET') {
        sendJson(res, 200, {
          status: 'ok',
          runtime: 'electron-local',
          hasDefaultKey: defaultCfg.hasDefaultKey,
          defaultEndpoint: defaultCfg.endpoint || shared.DEFAULT_ZHUQUE_ENDPOINT,
        });
        return;
      }

      if (req.method === 'POST') {
        try {
          const bodyBuf = await readRequestBody(req);
          const bodyStr = bodyBuf.toString('utf8');
          const body = bodyStr ? JSON.parse(bodyStr) : {};
          const rawHeaderKey = req.headers['x-zhuque-api-key'];
          const headerKey = typeof rawHeaderKey === 'string' ? rawHeaderKey.trim() : '';
          const bodyKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
          const userKey = headerKey || bodyKey;
          const effectiveKey = userKey || defaultCfg.apiKey;
          const effectiveEndpoint =
            typeof body?.endpoint === 'string' && body.endpoint.trim()
              ? body.endpoint.trim()
              : defaultCfg.endpoint;

          const result = await shared.callZhuqueTextDetect({
            text: body?.text,
            isMerge: Boolean(body?.is_merge),
            apiKey: effectiveKey,
            endpoint: effectiveEndpoint,
          });
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, err?.statusCode || 502, {
            success: false,
            error: err?.message || '朱雀检测请求失败',
          });
        }
        return;
      }

      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    // ── 4. Static Asset Serving (Strictly confined to `distDir`) ──
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }

    const rawPathname = rawUrl.split(/[?#]/)[0] || '/';
    const resolvedFile = resolveConfinedPath(distDir, rawPathname);
    if (!resolvedFile) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    let fileToServe = resolvedFile;
    try {
      const stat = fs.existsSync(fileToServe) ? fs.statSync(fileToServe) : null;
      if (!stat || stat.isDirectory()) {
        // SPA fallback ONLY for extensionless routes (never mask missing .js/.svg/.png assets)
        const hasExtension = path.extname(pathname) !== '';
        if (hasExtension) {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
        fileToServe = path.join(distDir, 'index.html');
        if (!fs.existsSync(fileToServe)) {
          res.statusCode = 404;
          res.end('index.html not found');
          return;
        }
      }

      const ext = path.extname(fileToServe).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (ext === '.html') {
        res.setHeader('Cache-Control', 'no-cache');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      fs.createReadStream(fileToServe).pipe(res);
    } catch {
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  });

  const tryListen = (candidatePort) =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(candidatePort, '127.0.0.1', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

  if (!hasExplicitPort && preferredPort > 0) {
    let bound = false;
    for (let offset = 0; offset < DESKTOP_PORT_FALLBACK_SPAN; offset++) {
      try {
        await tryListen(preferredPort + offset);
        bound = true;
        break;
      } catch (err) {
        if (err && err.code === 'EADDRINUSE') {
          continue;
        }
        throw err;
      }
    }
    if (!bound) {
      await tryListen(0);
    }
  } else {
    await tryListen(desiredPort);
  }

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : desiredPort;
  boundOrigin = `http://127.0.0.1:${port}`;

  const close = () =>
    new Promise((resolve) => {
      server.close(() => resolve());
    });

  return { server, port, origin: boundOrigin, close };
}

module.exports = {
  startLocalServer,
  resolveConfinedPath,
  DEFAULT_DESKTOP_PORT,
};

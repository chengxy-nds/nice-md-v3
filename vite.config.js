import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

import fs from 'node:fs'
import path from 'node:path'
import {
  resolveOssConfig,
  generateSignedUploadParams,
  resolveTidbConfig,
  isTidbCloudHost,
  isAllowedProxyHeader,
  fetchArticleHtml,
  fetchArticleImage,
  DEFAULT_ZHUQUE_ENDPOINT,
  resolveZhuqueDefaultConfig,
  callZhuqueTextDetect,
} from './api/lib/proxy-shared.js'

function normalizeGithubRepoSlug(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();
  if (!text) return '';
  text = text.replace(/^git\+/, '').replace(/\.git$/i, '');
  text = text.replace(/^https?:\/\/github\.com\//i, '').replace(/^git@github\.com:/i, '');
  const parts = text.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const slug = `${parts[0]}/${parts[1]}`;
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug) ? slug : '';
}

function resolveBuildMetadata() {
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const version = String(pkg?.version || '1.0.0').replace(/^v/i, '');
    const rawRepo =
      process.env.VITE_GITHUB_REPO ||
      process.env.GITHUB_REPOSITORY ||
      (typeof pkg?.repository === 'string' ? pkg.repository : pkg?.repository?.url) ||
      '';
    return {
      version,
      repoSlug: normalizeGithubRepoSlug(rawRepo),
    };
  } catch {
    return { version: '1.0.0', repoSlug: '' };
  }
}

const BUILD_METADATA = resolveBuildMetadata();

function resolveLocalDefaultOssConfig() {
  // Single implementation lives in api/lib/proxy-shared.js (item 9).
  return resolveOssConfig({ ...process.env, ...loadEnv('development', process.cwd(), '') });
}

function createOssProxyMiddleware() {
  return async (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    if (url === '/api/oss-proxy') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const ossConfig = resolveLocalDefaultOssConfig();

      if (req.method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          status: 'ok',
          hasDefault: Boolean(ossConfig),
          bucket: ossConfig?.bucket || '',
          endpoint: ossConfig?.endpoint || '',
          domain: ossConfig?.domain || ''
        }));
        return;
      }

      if (req.method === 'POST') {
        if (!ossConfig) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            error: '本地或服务端未配置阿里云 OSS 环境变量 (OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET / OSS_BUCKET / OSS_ENDPOINT)。'
          }));
          return;
        }

        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', async () => {
          try {
            const bodyStr = Buffer.concat(chunks).toString('utf8');
            const body = bodyStr ? JSON.parse(bodyStr) : {};
            const filename = body?.filename || 'image.png';

            const params = await generateSignedUploadParams(ossConfig, filename);

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(params));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: '生成 OSS 上传凭证失败: ' + err.message }));
          }
        });
        return;
      }
    }
    next();
  };
}

function resolveLocalDefaultTidbConfig() {
  // Single implementation lives in api/lib/proxy-shared.js (item 9).
  const env = { ...process.env, ...loadEnv('development', process.cwd(), '') };
  return resolveTidbConfig(env.TIDB_DATABASE_URL || env.TIDB_URI || env.DATABASE_URL);
}

function createTidbProxyMiddleware() {
  return async (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    if (url === '/api/tidb-proxy') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method === 'GET') {
        const defaultCfg = resolveLocalDefaultTidbConfig();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          status: 'ok',
          hasDefault: Boolean(defaultCfg)
        }));
        return;
      }

      const rawTargetUrl = req.headers['x-tidb-target-url'];
      const useDefault = req.headers['x-tidb-use-default'] === '1' || rawTargetUrl === '__DEFAULT__' || !rawTargetUrl;

      let targetUrl = rawTargetUrl;
      let defaultAuth = null;
      let defaultDatabase = null;

      if (useDefault) {
        const defaultCfg = resolveLocalDefaultTidbConfig();
        if (!defaultCfg) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            error: '本地或服务端未配置 TIDB_DATABASE_URL 环境变量。请在 .env.local 或 Vercel 控制台配置环境变量，或在网页端填写自定义 TiDB 连接串。'
          }));
          return;
        }
        targetUrl = defaultCfg.targetUrl;
        defaultAuth = defaultCfg.authorization;
        defaultDatabase = defaultCfg.database;
      }

      // Security validation (item 9): only proxy to tidbcloud.com, same as
      // the production proxy in api/tidb-proxy.js.
      try {
        new URL(targetUrl);
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Invalid target URL format' }));
        return;
      }
      if (!isTidbCloudHost(targetUrl)) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Target URL host must be *.tidbcloud.com' }));
        return;
      }

      const chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', async () => {
        try {
          const bodyBuffer = Buffer.concat(chunks);
          const fetchHeaders = {};
          for (const [k, v] of Object.entries(req.headers)) {
            const lower = k.toLowerCase();
            if (isAllowedProxyHeader(lower)) {
              fetchHeaders[k] = v;
            }
          }

          if (defaultAuth) {
            fetchHeaders['authorization'] = defaultAuth;
          }
          if (defaultDatabase && !fetchHeaders['tidb-database']) {
            fetchHeaders['tidb-database'] = defaultDatabase;
          }

          const response = await fetch(targetUrl, {
            method: req.method || 'POST',
            headers: fetchHeaders,
            body: bodyBuffer.length > 0 ? bodyBuffer : undefined
          });

          res.statusCode = response.status;
          response.headers.forEach((v, k) => {
            const lower = k.toLowerCase();
            if (lower !== 'content-encoding' && lower !== 'content-length' && lower !== 'transfer-encoding') {
              res.setHeader(k, v);
            }
          });
          const data = await response.arrayBuffer();
          res.end(Buffer.from(data));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ message: err.message || 'TiDB Proxy Gateway Error' }));
        }
      });
      return;
    }

    if (url === '/test' || url === '/test/' || url === '/test.html') {
      const testHtmlPath = path.resolve(__dirname, 'test/index.html');
      if (fs.existsSync(testHtmlPath)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(fs.readFileSync(testHtmlPath, 'utf-8'));
        return;
      }
    }
    next();
  };
}

function createArticleProxyMiddleware() {
  return async (req, res, next) => {
    const rawUrl = req.url || '';
    const pathname = rawUrl.split('?')[0];
    if (pathname !== '/api/article-proxy') {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method === 'GET') {
      const parsed = new URL(rawUrl, 'http://localhost');
      const action = parsed.searchParams.get('action') || '';
      if (action === 'image') {
        const targetUrl = parsed.searchParams.get('url') || '';
        try {
          const { bytes, contentType } = await fetchArticleImage(targetUrl);
          res.statusCode = 200;
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.end(Buffer.from(bytes));
        } catch (err) {
          res.statusCode = err?.statusCode || 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: err?.message || '图片代理请求失败' }));
        }
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ status: 'ok', supportsArticleProxy: true, supportsImageProxy: true }));
      return;
    }

    if (req.method === 'POST') {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', async () => {
        try {
          const bodyStr = Buffer.concat(chunks).toString('utf8');
          const body = bodyStr ? JSON.parse(bodyStr) : {};
          const action = body?.action || 'fetch-html';
          const targetUrl = body?.url || '';

          if (action === 'fetch-image') {
            const { bytes, contentType } = await fetchArticleImage(targetUrl);
            res.statusCode = 200;
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.end(Buffer.from(bytes));
            return;
          }

          const result = await fetchArticleHtml(targetUrl);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = err?.statusCode || 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: err?.message || '文章抓取失败' }));
        }
      });
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, error: 'Method Not Allowed' }));
  };
}

function createLatestVersionMiddleware() {
  return async (req, res, next) => {
    const rawUrl = req.url || '';
    const pathname = rawUrl.split('?')[0];
    if (pathname !== '/api/latest-version') {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const staticManifestPath = path.resolve(__dirname, 'public/latest-version.json');
    try {
      if (fs.existsSync(staticManifestPath)) {
        const content = fs.readFileSync(staticManifestPath, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.end(content);
        return;
      }
    } catch {
      // fall through
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Version manifest not found' }));
  };
}

function resolveLocalDefaultZhuqueConfig() {
  return resolveZhuqueDefaultConfig({
    ...process.env,
    ...loadEnv('development', process.cwd(), ''),
  });
}

function createZhuqueDetectMiddleware() {
  return async (req, res, next) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/api/zhuque-detect') {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Zhuque-Api-Key');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const defaultCfg = resolveLocalDefaultZhuqueConfig();

    if (req.method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          status: 'ok',
          hasDefaultKey: defaultCfg.hasDefaultKey,
          defaultEndpoint: defaultCfg.endpoint || DEFAULT_ZHUQUE_ENDPOINT,
        })
      );
      return;
    }

    if (req.method === 'POST') {
      const chunks = [];
      let totalBytes = 0;
      let aborted = false;
      req.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > 2 * 1024 * 1024) {
          aborted = true;
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: '请求体过大' }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', async () => {
        if (aborted) return;
        try {
          const bodyStr = Buffer.concat(chunks).toString('utf8');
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

          const result = await callZhuqueTextDetect({
            text: body?.text,
            isMerge: Boolean(body?.is_merge),
            apiKey: effectiveKey,
            endpoint: effectiveEndpoint,
          });
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = err?.statusCode || 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, error: err?.message || '朱雀检测请求失败' }));
        }
      });
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, error: 'Method Not Allowed' }));
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: (process.env.ELECTRON_BUILD === '1' || process.env.EXTENSION_BUILD === '1') ? './' : '/',
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_METADATA.version),
    __APP_GITHUB_REPO__: JSON.stringify(BUILD_METADATA.repoSlug),
  },
  plugins: [
    vue(),
    {
      name: 'auto-package-extension',
      handleHotUpdate({ file }) {
        if (file && (file.includes('/extension/') || file.includes('\\extension\\')) && !file.endsWith('.zip') && !file.endsWith('.crx')) {
          import('node:child_process').then(({ exec }) => {
            exec('node scripts/package-extension.cjs', (err, stdout) => {
              if (!err && stdout) {
                console.log('\n' + stdout.trim());
              }
            });
          });
        }
      }
    },
    {
      name: 'serve-test-demo',
      configureServer(server) {
        server.middlewares.use(createOssProxyMiddleware());
        server.middlewares.use(createTidbProxyMiddleware());
        server.middlewares.use(createArticleProxyMiddleware());
        server.middlewares.use(createZhuqueDetectMiddleware());
        server.middlewares.use(createLatestVersionMiddleware());
      },
      configurePreviewServer(server) {
        server.middlewares.use(createOssProxyMiddleware());
        server.middlewares.use(createTidbProxyMiddleware());
        server.middlewares.use(createArticleProxyMiddleware());
        server.middlewares.use(createZhuqueDetectMiddleware());
        server.middlewares.use(createLatestVersionMiddleware());
      }
    },
    {
      name: 'prune-unused-dist-assets',
      apply: 'build',
      closeBundle() {
        const distDir = path.resolve(__dirname, 'dist');
        const removeTargets = [
          path.join(distDir, 'assets', 'aistudio'),
          path.join(distDir, 'images', 'demo-banner.png'),
          path.join(distDir, 'test'),
          path.join(distDir, 'test.html'),
        ];
        for (const target of removeTargets) {
          if (fs.existsSync(target)) {
            fs.rmSync(target, { recursive: true, force: true });
          }
        }
        // Modern browsers & Electron Chromium always use .woff2 for KaTeX;
        // pruning duplicate .ttf / .woff copies saves ~800 KB without visual change.
        const assetsDir = path.join(distDir, 'assets');
        if (fs.existsSync(assetsDir)) {
          for (const file of fs.readdirSync(assetsDir)) {
            if (/^KaTeX_.*\.(ttf|woff)$/i.test(file)) {
              fs.rmSync(path.join(assetsDir, file), { force: true });
            }
          }
        }
      }
    }
  ],
  resolve: {
    dedupe: ['vue'],
  },
  optimizeDeps: {
    include: ['vue', '@lucide/vue'],
    entries: [
      'index.html',
      'src/main.js',
      'src/components/LaunchpadModal.vue',
      'src/components/LiquidPublishButton.vue',
      'src/components/SettingsModal.vue',
      'src/components/TemplateCenter.vue',
      'src/components/MaterialCenter.vue',
      'src/components/DocHistoryModal.vue',
      'src/components/CoverCollageModal.vue',
      'src/components/UpdateModal.vue'
    ], // explicitly scan entry and heavy async modals for pre-bundling
  },
  build: {
    // Item 6: the baseline build emitted a single 4.7MB index chunk (gzip
    // 1.35MB) with no splitting at all. Name the big static vendors so the
    // browser can cache them separately from app code; dynamically imported
    // libs (mermaid/katex/docx/html2canvas/mammoth/cos-sdk) already split
    // into their own chunks via import() and are grouped here by name.
    // NOTE: Vite 8 uses Rolldown, so this lives under rolldownOptions.
    // base './' keeps dynamic chunk URLs relative, which also works under
    // Electron's file:// protocol.
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
    // Item 10: strip all console.* / debugger calls from production
    // bundles (src/ routes logging through src/utils/logger.js; the
    // logger's own console calls are removed here too).
    esbuild: {
      drop: ['console', 'debugger'],
    },
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('codemirror') || id.includes('@lezer')) return 'vendor-codemirror';
          if (id.includes('highlight.js')) return 'vendor-hljs';
          if (id.includes('marked')) return 'vendor-markdown';
          // NOTE: mermaid, katex and their dependency trees (d3, cytoscape,
          // dagre, lodash, ...) are deliberately NOT grouped here, and
          // there is deliberately NO generic catch-all 'vendor' bucket.
          // They are loaded via dynamic import() only when a document
          // actually contains a diagram / math. Two attempts proved that
          // grouping them is counterproductive in Vite 8 / Rolldown: the
          // dynamic-import helper Rolldown generates landed inside the
          // grouped chunk, which turned the whole chunk into a static
          // dependency of the entry — first a 1.9MB vendor-mermaid chunk,
          // then a 3.3MB generic vendor chunk, both modulepreloaded on
          // every load. Without grouping, Rolldown keeps its own
          // fine-grained splitting (per-diagram-type chunks for mermaid)
          // and those chunks stay lazy.
          if (id.includes('docx') || id.includes('html2canvas') || id.includes('mammoth')) return 'vendor-export';
          if (id.includes('@neondatabase') || id.includes('@tidbcloud')) return 'vendor-cloud';
          // NOTE: cos-js-sdk is deliberately excluded from vendor-cloud:
          // it is only loaded via dynamic import() when the user uploads
          // to OSS, and grouping it with the statically-imported Neon/TiDB
          // drivers would make it eager too.
          if (id.includes('vue') || id.includes('@vue')) return 'vendor-vue';
          return undefined;
        }
      }
    }
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {
      ignored: ['**/Wechatsync/**', '**/dist/**', '**/dist_electron/**', '**/*.tmp/**']
    }
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true
  }
})

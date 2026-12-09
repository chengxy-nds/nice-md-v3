/**
 * Multi-channel article fetcher & image host migration utility.
 * Supports:
 *  - Priority 1: NiceMD browser extension (uses user's own browser IP/session, passes WeChat cleanly)
 *  - Priority 2: Server-side /api/article-proxy (works without extension on non-gated URLs & all images)
 *  - Auto-migrating extracted cover + body images to the user's configured OSS/image host via uploadToOSS
 */

import { isWechatCaptchaPage } from './articleExtractor.js';
import { initStorageDefaultIfAvailable, isStorageEnabled, uploadToOSS } from './fileStorage.js';

export interface MigrationProgress {
  completed: number;
  total: number;
  migrated: number;
  failed: number;
  currentRole: 'cover' | 'body';
}

export interface MigrateArticleImagesOptions {
  markdown: string;
  cover?: string;
  images?: string[];
  migrateToOss?: boolean;
  concurrency?: number;
  onProgress?: (progress: MigrationProgress) => void;
  imageFetcher?: (url: string, prefix: string) => Promise<File>;
  uploader?: (file: File) => Promise<string>;
}

export interface MigrateArticleImagesResult {
  markdown: string;
  coverUrl: string;
  originalCoverUrl: string;
  coverMigrated: boolean;
  total: number;
  migrated: number;
  failed: number;
  urlMap: Record<string, string>;
  skippedReason: string | null;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
};

const VALID_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif']);

export function inferImageExtension(url: string, contentType = ''): string {
  const cleanMime = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (MIME_TO_EXT[cleanMime]) {
    return MIME_TO_EXT[cleanMime];
  }

  try {
    const parsed = new URL(url);
    const wxFmt = (parsed.searchParams.get('wx_fmt') || '').toLowerCase();
    if (VALID_EXTS.has(wxFmt)) {
      return wxFmt === 'jpeg' ? 'jpg' : wxFmt;
    }
    const pathMatch = parsed.pathname.match(/\.([a-z0-9]{2,5})$/i);
    if (pathMatch) {
      const ext = pathMatch[1].toLowerCase();
      if (VALID_EXTS.has(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    }
  } catch {
    // Fallback below
  }

  return 'jpg';
}

export function buildImageFilename(url: string, contentType = '', prefix = 'wx-img'): string {
  const ext = inferImageExtension(url, contentType);
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${stamp}-${rand}.${ext}`;
}

export function buildProxiedImageUrl(imageUrl: string): string {
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return imageUrl;
  return `/api/article-proxy?action=image&url=${encodeURIComponent(imageUrl)}`;
}

/**
 * Safely replace all exact occurrences of original image URLs in Markdown without regex escaping pitfalls.
 */
export function replaceImageUrlsInMarkdown(
  markdown: string,
  urlMap: Record<string, string>
): string {
  if (!markdown || !urlMap) return markdown;
  let updated = markdown;
  // Sort longest URLs first so prefixes don't clobber longer query-string URLs
  const entries = Object.entries(urlMap)
    .filter(([from, to]) => Boolean(from && to && from !== to))
    .sort((a, b) => b[0].length - a[0].length);

  for (const [originalUrl, newUrl] of entries) {
    if (updated.includes(originalUrl)) {
      updated = updated.split(originalUrl).join(newUrl);
    }
    const encodedAmp = originalUrl.replace(/&/g, '&amp;');
    if (encodedAmp !== originalUrl && updated.includes(encodedAmp)) {
      updated = updated.split(encodedAmp).join(newUrl);
    }
  }
  return updated;
}

/**
 * Probe NiceMD browser extension for HTML fetch (short timeout so non-extension users fall through immediately).
 */
export function fetchArticleHtmlViaExtension(
  targetUrl: string,
  timeoutMs = 2200
): Promise<{ success: boolean; html?: string; finalUrl?: string; error?: string; timedOut?: boolean }> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ success: false, error: 'Not in browser environment' });
  }
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', handler);
      resolve({ success: false, timedOut: true, error: 'extension-timeout' });
    }, timeoutMs);

    const handler = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.type !== 'NICEMD_FETCH_URL_RESPONSE') return;
      window.clearTimeout(timer);
      window.removeEventListener('message', handler);
      resolve({
        success: Boolean(data.success),
        html: data.html,
        finalUrl: data.finalUrl,
        error: data.error,
      });
    };

    window.addEventListener('message', handler);
    window.postMessage({ type: 'NICEMD_FETCH_URL', url: targetUrl }, '*');
  });
}

/**
 * Fetch image binary via NiceMD browser extension as fallback.
 */
function fetchImageViaExtension(
  targetUrl: string,
  timeoutMs = 4000
): Promise<{ success: boolean; blob?: Blob; contentType?: string; error?: string }> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ success: false, error: 'Not in browser environment' });
  }
  const requestId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', handler);
      resolve({ success: false, error: 'extension-timeout' });
    }, timeoutMs);

    const handler = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data;
      if (
        !data ||
        typeof data !== 'object' ||
        data.type !== 'NICEMD_FETCH_IMAGE_RESPONSE' ||
        data.requestId !== requestId
      ) {
        return;
      }
      window.clearTimeout(timer);
      window.removeEventListener('message', handler);
      if (!data.success || !data.base64) {
        resolve({ success: false, error: data.error || 'Extension image fetch failed' });
        return;
      }
      try {
        const binary = atob(data.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const contentType = data.contentType || 'image/jpeg';
        resolve({ success: true, blob: new Blob([bytes], { type: contentType }), contentType });
      } catch (err: any) {
        resolve({ success: false, error: err?.message || 'Decode failed' });
      }
    };

    window.addEventListener('message', handler);
    window.postMessage({ type: 'NICEMD_FETCH_IMAGE', requestId, url: targetUrl }, '*');
  });
}

export interface MultiChannelArticleFetchResult {
  success: boolean;
  html?: string;
  finalUrl?: string;
  channel?: 'extension' | 'server-proxy';
  needsVerification?: boolean;
  error?: string;
}

/**
 * Fetch article HTML trying:
 *  1) NiceMD Chrome Extension (if installed & responds within ~2.2s, uses user's real browser IP)
 *  2) Server-side `/api/article-proxy` (works out-of-the-box without installing an extension)
 */
export async function fetchArticleHtmlMultiChannel(
  rawUrl: string
): Promise<MultiChannelArticleFetchResult> {
  const url = String(rawUrl || '').trim();
  if (!url) {
    return { success: false, error: '请输入文章链接' };
  }

  let normalizedUrl = url;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  // 1. Try browser extension first (best for WeChat because it uses user's residential browser IP)
  const extRes = await fetchArticleHtmlViaExtension(normalizedUrl, 2000);
  if (extRes.success && extRes.html && !isWechatCaptchaPage(extRes.html)) {
    return {
      success: true,
      html: extRes.html,
      finalUrl: extRes.finalUrl || normalizedUrl,
      channel: 'extension',
    };
  }

  // 2. Fall back to built-in server proxy (/api/article-proxy)
  try {
    const response = await fetch('/api/article-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'fetch-html', url: normalizedUrl }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `抓取失败（HTTP ${response.status}）`,
      };
    }

    if (data.needsVerification || isWechatCaptchaPage(data.html)) {
      return {
        success: false,
        needsVerification: true,
        finalUrl: data.finalUrl || normalizedUrl,
        error: '微信对该云端 IP 触发了“环境异常”人机校验，无法直接通过服务端拉取全文。',
      };
    }

    return {
      success: true,
      html: data.html,
      finalUrl: data.finalUrl || normalizedUrl,
      channel: 'server-proxy',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || '网络请求失败，请检查网络连接',
    };
  }
}

/**
 * Fetch a remote image (bypassing CORS & WeChat mmbiz.qpic.cn hotlink protection) as a File object.
 */
export async function fetchRemoteImageAsFile(url: string, prefix = 'wx-img'): Promise<File> {
  // Primary: server proxy with WeChat Referer header
  try {
    const proxyUrl = buildProxiedImageUrl(url);
    const res = await fetch(proxyUrl);
    if (res.ok) {
      const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      const blob = await res.blob();
      if (blob.size > 0) {
        const filename = buildImageFilename(url, contentType, prefix);
        return new File([blob], filename, { type: contentType || blob.type || 'image/jpeg' });
      }
    }
  } catch {
    // Fall through to extension fallback
  }

  // Fallback: browser extension fetch
  const extRes = await fetchImageViaExtension(url, 4000);
  if (extRes.success && extRes.blob && extRes.blob.size > 0) {
    const contentType = extRes.contentType || extRes.blob.type || 'image/jpeg';
    const filename = buildImageFilename(url, contentType, prefix);
    return new File([extRes.blob], filename, { type: contentType });
  }

  throw new Error('图片拉取失败');
}

/**
 * Migrate extracted cover image and all article body images to the user's configured image host.
 */
export async function migrateArticleImages(
  options: MigrateArticleImagesOptions
): Promise<MigrateArticleImagesResult> {
  const {
    markdown,
    cover = '',
    images = [],
    migrateToOss = true,
    concurrency = 3,
    onProgress,
    imageFetcher = fetchRemoteImageAsFile,
    uploader,
  } = options;

  const originalCoverUrl = cover || '';

  if (!migrateToOss) {
    return {
      markdown,
      coverUrl: originalCoverUrl,
      originalCoverUrl,
      coverMigrated: false,
      total: 0,
      migrated: 0,
      failed: 0,
      urlMap: {},
      skippedReason: 'disabled',
    };
  }

  let effectiveUploader = uploader;
  if (!effectiveUploader) {
    await initStorageDefaultIfAvailable();
    if (!isStorageEnabled()) {
      return {
        markdown,
        coverUrl: originalCoverUrl,
        originalCoverUrl,
        coverMigrated: false,
        total: 0,
        migrated: 0,
        failed: 0,
        urlMap: {},
        skippedReason: 'storage-not-configured',
      };
    }
    effectiveUploader = (file: File) => uploadToOSS(file);
  }

  // Deduplicate cover + body images (only http/https URLs)
  const queue: Array<{ url: string; role: 'cover' | 'body' }> = [];
  const seen = new Set<string>();

  if (originalCoverUrl && /^https?:\/\//i.test(originalCoverUrl)) {
    seen.add(originalCoverUrl);
    queue.push({ url: originalCoverUrl, role: 'cover' });
  }

  for (const imgUrl of images) {
    if (imgUrl && /^https?:\/\//i.test(imgUrl) && !seen.has(imgUrl)) {
      seen.add(imgUrl);
      queue.push({ url: imgUrl, role: 'body' });
    }
  }

  if (queue.length === 0) {
    return {
      markdown,
      coverUrl: originalCoverUrl,
      originalCoverUrl,
      coverMigrated: false,
      total: 0,
      migrated: 0,
      failed: 0,
      urlMap: {},
      skippedReason: 'no-images',
    };
  }

  const total = queue.length;
  let completed = 0;
  let migrated = 0;
  let failed = 0;
  let cursor = 0;
  const urlMap: Record<string, string> = {};

  const workerCount = Math.max(1, Math.min(concurrency, total));
  const runWorker = async () => {
    while (cursor < queue.length) {
      const idx = cursor++;
      const item = queue[idx];
      const prefix = item.role === 'cover' ? 'wx-cover' : `wx-img-${idx + 1}`;
      try {
        const file = await imageFetcher(item.url, prefix);
        const uploadedUrl = await effectiveUploader!(file);
        if (uploadedUrl && typeof uploadedUrl === 'string') {
          urlMap[item.url] = uploadedUrl;
          migrated++;
        } else {
          failed++;
        }
      } catch {
        failed++;
      } finally {
        completed++;
        onProgress?.({
          completed,
          total,
          migrated,
          failed,
          currentRole: item.role,
        });
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  const updatedMarkdown = replaceImageUrlsInMarkdown(markdown, urlMap);
  const coverUrl = (originalCoverUrl && urlMap[originalCoverUrl]) || originalCoverUrl;
  const coverMigrated = Boolean(originalCoverUrl && urlMap[originalCoverUrl]);

  return {
    markdown: updatedMarkdown,
    coverUrl,
    originalCoverUrl,
    coverMigrated,
    total,
    migrated,
    failed,
    urlMap,
    skippedReason: null,
  };
}

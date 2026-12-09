import { htmlToMarkdown } from './htmlToMarkdown.js';
import { logger } from './logger.js';

/**
 * Decode common HTML entities and WeChat inline script escapes.
 * @param {string} raw
 * @returns {string}
 */
export function decodeWechatEscapedString(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\\x26amp;/gi, '&')
    .replace(/\\x26/gi, '&')
    .replace(/\\x2f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

/**
 * Normalize an extracted image URL (resolve relative paths, upgrade WeChat http -> https).
 * @param {string} rawSrc
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function normalizeExtractedImageUrl(rawSrc, baseUrl = '') {
  if (!rawSrc || typeof rawSrc !== 'string') return '';
  const decoded = decodeWechatEscapedString(rawSrc);
  if (
    !decoded ||
    decoded.startsWith('data:image/svg') ||
    decoded.startsWith('javascript:') ||
    decoded.startsWith('about:')
  ) {
    return '';
  }

  let resolved = decoded;
  if (resolved.startsWith('//')) {
    resolved = `https:${resolved}`;
  } else if (baseUrl && !/^https?:\/\//i.test(resolved) && !resolved.startsWith('data:')) {
    try {
      resolved = new URL(resolved, baseUrl).href;
    } catch {
      return '';
    }
  }

  // Upgrade WeChat CDN http URLs to https to prevent mixed-content blocking
  if (/^http:\/\/(mmbiz\.qpic\.cn|mmbiz\.qlogo\.cn|res\.wx\.qq\.com)\//i.test(resolved)) {
    resolved = resolved.replace(/^http:\/\//i, 'https://');
  }

  return resolved;
}

/**
 * Detect whether raw HTML is a WeChat verification / captcha gate instead of an article.
 * @param {string} htmlString
 * @returns {boolean}
 */
export function isWechatCaptchaPage(htmlString) {
  if (!htmlString || typeof htmlString !== 'string') return false;
  if (/id\s*=\s*["']js_content["']/i.test(htmlString)) return false;
  return (
    /wappoc_appmsgcaptcha/i.test(htmlString) ||
    /secitptpage\/verify/i.test(htmlString) ||
    (htmlString.includes('环境异常') &&
      (htmlString.includes('完成验证') || htmlString.includes('去验证')))
  );
}

function matchFirstGroup(source, patterns) {
  for (const regex of patterns) {
    const match = source.match(regex);
    if (match && match[1]) {
      const value = decodeWechatEscapedString(match[1]);
      if (value) return value;
    }
  }
  return '';
}

/**
 * Pure parser for WeChat Official Account metadata (cover, title, author, digest)
 * embedded in `<script>` variables and `<meta>` tags. Works identically in Node & Browser.
 * @param {string} htmlString
 * @param {string} [baseUrl]
 * @returns {{ cover: string, title: string, author: string, digest: string }}
 */
export function extractWechatMetadataFromRawHtml(htmlString, baseUrl = 'https://mp.weixin.qq.com/') {
  if (!htmlString || typeof htmlString !== 'string') {
    return { cover: '', title: '', author: '', digest: '' };
  }

  const rawCover = matchFirstGroup(htmlString, [
    /\bvar\s+msg_cdn_url\s*=\s*["']([^"']+)["']/i,
    /\bmsg_cdn_url\s*[:=]\s*["']([^"']+)["']/i,
    /\bvar\s+cdn_url_235_1\s*=\s*["']([^"']+)["']/i,
    /\bcdn_url_235_1\s*[:=]\s*["']([^"']+)["']/i,
    /\bvar\s+cdn_url_1_1\s*=\s*["']([^"']+)["']/i,
    /\bcdn_url_1_1\s*[:=]\s*["']([^"']+)["']/i,
    /"cdn_url"\s*:\s*"([^"]+)"/i,
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
  ]);

  const title = matchFirstGroup(htmlString, [
    /\bvar\s+msg_title\s*=\s*['"]([^'"]+)['"](?:\.html\(false\))?/i,
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
    /<h1[^>]+id=["']activity-name["'][^>]*>([\s\S]*?)<\/h1>/i,
  ]).replace(/<[^>]+>/g, '').trim();

  const author = matchFirstGroup(htmlString, [
    /\bvar\s+nickname\s*=\s*htmlDecode\(\s*["']([^"']+)["']\s*\)/i,
    /\bvar\s+nickname\s*=\s*["']([^"']+)["']/i,
    /<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']author["']/i,
  ]).trim();

  const digest = matchFirstGroup(htmlString, [
    /\bvar\s+msg_desc\s*=\s*htmlDecode\(\s*["']([^"']+)["']\s*\)/i,
    /\bvar\s+msg_desc\s*=\s*["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
  ]).trim();

  return {
    cover: normalizeExtractedImageUrl(rawCover, baseUrl),
    title,
    author,
    digest,
  };
}

/**
 * Parses article HTML string into clean Title, Cover Image, Image List, and Markdown.
 * @param {string} htmlString - Raw page HTML
 * @param {string} [url] - Source article URL
 * @returns {{
 *   platform: string,
 *   title: string,
 *   author: string,
 *   digest: string,
 *   cover: string,
 *   images: string[],
 *   bodyMarkdown: string,
 *   markdown: string
 * }}
 */
export function extractArticleFromHtml(htmlString, url = '') {
  if (!htmlString || typeof htmlString !== 'string' || !htmlString.trim()) {
    throw new Error('网页内容为空，无法提取文章。');
  }

  if (isWechatCaptchaPage(htmlString)) {
    const captchaErr = new Error('微信触发了访问环境验证（“环境异常”），无法直接从当前服务器抓取全文。');
    captchaErr.code = 'WECHAT_CAPTCHA';
    throw captchaErr;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');

  let platform = 'generic';
  let title = '';
  let author = '';
  let digest = '';
  let contentEl = null;
  let cleanRules = [];

  let host = '';
  if (url) {
    try {
      host = new URL(url).hostname;
    } catch {
      logger.error('Invalid URL during platform parsing:', url);
    }
  }

  const rawMeta = extractWechatMetadataFromRawHtml(htmlString, url || 'https://mp.weixin.qq.com/');
  const looksLikeWechat =
    host.includes('mp.weixin.qq.com') ||
    Boolean(doc.querySelector('#js_content')) ||
    /\bvar\s+msg_cdn_url\b/.test(htmlString);

  if (looksLikeWechat) {
    platform = 'wechat';
    title =
      doc.querySelector('#activity-name')?.textContent?.trim() ||
      rawMeta.title ||
      doc.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() ||
      '';
    author =
      doc.querySelector('#js_name')?.textContent?.trim() ||
      doc.querySelector('#meta_content .rich_media_meta_text')?.textContent?.trim() ||
      rawMeta.author ||
      '';
    digest =
      rawMeta.digest ||
      doc.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ||
      '';
    contentEl = doc.querySelector('#js_content') || doc.querySelector('.rich_media_content');
    cleanRules = [
      '.qr_code_pc_outer',
      '#js_pc_qr_code',
      '#js_to_share_div',
      '.rich_media_tool',
      '#js_tags',
      '#content_bottom_area',
      '.reward_area',
      '.like_area',
      '.original_area_primary',
      'mp-common-profile',
    ];
  } else if (host.includes('juejin.cn')) {
    platform = 'juejin';
    title = doc.querySelector('.article-title')?.textContent?.trim() || rawMeta.title || '';
    contentEl = doc.querySelector('.article-content');
    cleanRules = ['.banner', '.directory-block', '.heading-anchor'];
  } else if (host.includes('csdn.net')) {
    platform = 'csdn';
    title =
      doc.querySelector('.title-article')?.textContent?.trim() ||
      doc.querySelector('#articleContentId')?.textContent?.trim() ||
      rawMeta.title ||
      '';
    contentEl = doc.querySelector('#content_views');
    cleanRules = ['.csdn-side-toolbar', '.template-box'];
  } else if (host.includes('zhuanlan.zhihu.com')) {
    platform = 'zhihu';
    title = doc.querySelector('.Post-Title')?.textContent?.trim() || rawMeta.title || '';
    contentEl = doc.querySelector('.Post-RichTextContainer') || doc.querySelector('.Post-RichText');
    cleanRules = ['.ContentItem-actions', '.Reward'];
  } else {
    // Generic density extraction
    const containers = Array.from(
      doc.querySelectorAll('article, section, .content, .post, .article, .entry, .markdown-body, div')
    );
    let bestContainer = null;
    let maxScore = -1;

    containers.forEach((el) => {
      const pCount = el.querySelectorAll('p').length;
      const textLen = el.textContent?.trim().length || 0;
      if (el.tagName.toLowerCase() === 'body' || textLen < 120) return;

      let score = pCount * 10 + Math.min(textLen / 50, 100);
      if (el.tagName.toLowerCase() === 'article') score += 50;
      const cls = typeof el.className === 'string' ? el.className : '';
      if (cls.includes('content') || cls.includes('post') || cls.includes('article') || cls.includes('markdown')) {
        score += 30;
      }

      if (score > maxScore) {
        maxScore = score;
        bestContainer = el;
      }
    });

    title = doc.querySelector('h1')?.textContent?.trim() || rawMeta.title || doc.title || '';
    contentEl = bestContainer || doc.body;
  }

  if (!contentEl) {
    throw new Error('无法定位文章正文区域，请确认链接或源码包含完整文章内容。');
  }

  const cleanDOM = contentEl.cloneNode(true);

  if (cleanRules.length) {
    cleanRules.forEach((sel) => {
      cleanDOM.querySelectorAll(sel).forEach((el) => el.remove());
    });
  }

  // Clean scripts, styles, iframes, hidden blocks
  cleanDOM
    .querySelectorAll('script, style, iframe, noscript, .hidden, [style*="display: none"], [style*="display:none"]')
    .forEach((el) => el.remove());

  const extractedImages = [];
  const seenImages = new Set();

  const images = cleanDOM.querySelectorAll('img');
  images.forEach((img) => {
    const rawLazySrc =
      img.getAttribute('data-src') ||
      img.getAttribute('data-original') ||
      img.getAttribute('data-actualsrc') ||
      img.getAttribute('_src') ||
      img.getAttribute('src') ||
      '';

    const resolvedSrc = normalizeExtractedImageUrl(rawLazySrc, url || 'https://mp.weixin.qq.com/');

    // Skip empty / SVG placeholder / 1x1 tracking pixels
    const wAttr = Number(img.getAttribute('width') || 0);
    const hAttr = Number(img.getAttribute('height') || 0);
    const isTinyTracker = (wAttr > 0 && wAttr <= 2) || (hAttr > 0 && hAttr <= 2);

    if (!resolvedSrc || isTinyTracker) {
      img.remove();
      return;
    }

    img.setAttribute('src', resolvedSrc);
    img.removeAttribute('data-src');
    img.removeAttribute('data-original');
    img.removeAttribute('data-actualsrc');
    img.removeAttribute('_src');

    if (/^https?:\/\//i.test(resolvedSrc) && !seenImages.has(resolvedSrc)) {
      seenImages.add(resolvedSrc);
      extractedImages.push(resolvedSrc);
    }
  });

  const links = cleanDOM.querySelectorAll('a');
  links.forEach((a) => {
    const rawHref = a.getAttribute('href');
    if (rawHref) {
      try {
        const resolvedHref = new URL(rawHref, url || 'https://mp.weixin.qq.com/').href;
        if (/^https?:\/\//i.test(resolvedHref)) {
          a.setAttribute('href', resolvedHref);
        } else {
          a.removeAttribute('href');
        }
      } catch {
        a.removeAttribute('href');
      }
    }
  });

  // Resolve cover: WeChat JS variable / meta og:image / twitter:image -> first body image fallback
  const domOgImage =
    doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
    doc.querySelector('meta[name="twitter:image"]')?.getAttribute('content') ||
    '';
  const cover =
    rawMeta.cover ||
    normalizeExtractedImageUrl(domOgImage, url || 'https://mp.weixin.qq.com/') ||
    extractedImages[0] ||
    '';

  const bodyMarkdown = htmlToMarkdown(cleanDOM.innerHTML);
  const safeTitle = (title || '未命名文章').replace(/\s+/g, ' ').trim();
  const startsWithSameHeading = bodyMarkdown.trimStart().startsWith(`# ${safeTitle}`);
  const markdown = startsWithSameHeading
    ? bodyMarkdown
    : `# ${safeTitle}\n\n${bodyMarkdown}`.trim();

  return {
    platform,
    title: safeTitle,
    author,
    digest,
    cover,
    images: extractedImages,
    bodyMarkdown,
    markdown,
  };
}

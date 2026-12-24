export type PublishCheckSeverity = 'error' | 'warn' | 'info';

export type PublishCheckAction = 'select-cover';

export interface PublishCheckItem {
  id: string;
  severity: PublishCheckSeverity;
  title: string;
  detail: string;
  action?: PublishCheckAction;
  actionLabel?: string;
}

export interface PublishHealthInput {
  title?: string;
  markdown?: string;
  html?: string;
  coverImage?: string;
}

export interface PublishHealthReport {
  status: 'pass' | 'warn' | 'error';
  errorCount: number;
  warnCount: number;
  infoCount: number;
  totalCount: number;
  summary: string;
  items: PublishCheckItem[];
}

const DEFAULT_TITLES = new Set([
  '未命名文档',
  '无标题文档',
  '新建文档',
  'untitled',
  'untitled document',
]);

const HOTLINK_HOST_SUFFIXES = [
  'mmbiz.qpic.cn',
  'qpic.cn',
  'zhimg.com',
  'jianshu.io',
  'csdnimg.cn',
  'sinaimg.cn',
  'byteimg.com',
  'toutiaoimg.com',
];

const UNSUPPORTED_TAGS = ['iframe', 'video', 'audio', 'script', 'form', 'input', 'object', 'embed'];

const SEVERITY_ORDER: Record<PublishCheckSeverity, number> = {
  error: 0,
  warn: 1,
  info: 2,
};

/**
 * Remove fenced code blocks and inline code spans so code samples do not trigger false positives.
 */
export function stripCodeFromMarkdown(markdown: string): string {
  if (!markdown) return '';
  let out = markdown.replace(/(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, '$1');
  out = out.replace(/`[^`\n]+`/g, '');
  return out;
}

function stripPreFromHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, '')
    .replace(/<code\b[\s\S]*?<\/code>/gi, '');
}

function extractPlainTextLength(markdown: string, html: string): number {
  const mdSource = stripCodeFromMarkdown(markdown || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_~\-|`]+/g, ' ')
    .replace(/\s+/g, '');

  if (mdSource.length > 0) return mdSource.length;

  const htmlSource = (html || '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, '');

  return htmlSource.length;
}

function extractImageUrls(cleanedMarkdown: string, cleanedHtml: string): { urls: string[]; emptyCount: number } {
  const urls = new Set<string>();
  let emptyCount = 0;

  const mdImgRe = /!\[[^\]]*\]\(\s*([^)\s]*)(?:\s+["'][^"']*["'])?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdImgRe.exec(cleanedMarkdown)) !== null) {
    const raw = (match[1] || '').trim().replace(/^<|>$/g, '');
    if (!raw) {
      emptyCount += 1;
    } else {
      urls.add(raw);
    }
  }

  const htmlImgRe = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  const htmlSources = [cleanedMarkdown, cleanedHtml].filter(Boolean);
  for (const srcText of htmlSources) {
    htmlImgRe.lastIndex = 0;
    while ((match = htmlImgRe.exec(srcText)) !== null) {
      const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (!raw) {
        emptyCount += 1;
      } else {
        urls.add(raw);
      }
    }
  }

  return { urls: Array.from(urls), emptyCount };
}

function isUnhostedImageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (lower.startsWith('data:image/') || lower.startsWith('blob:') || lower.startsWith('file:')) {
    return true;
  }
  if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('//')) {
    return false;
  }
  return true;
}

function isHotlinkProtectedUrl(url: string): boolean {
  const normalized = url.startsWith('//') ? `https:${url}` : url;
  if (!/^https?:\/\//i.test(normalized)) return false;
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    return HOTLINK_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function detectMaxTableColumns(cleanedMarkdown: string, cleanedHtml: string): number {
  let maxCols = 0;

  const lines = cleanedMarkdown.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i++) {
    const header = lines[i].trim();
    const divider = lines[i + 1].trim();
    if (!header.includes('|') || !divider.includes('|')) continue;
    if (!/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(divider)) continue;

    const cells = divider
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim())
      .filter(Boolean);
    if (cells.length > maxCols) {
      maxCols = cells.length;
    }
  }

  if (cleanedHtml && /<table\b/i.test(cleanedHtml)) {
    const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRe.exec(cleanedHtml)) !== null) {
      const cells = rowMatch[1].match(/<(?:th|td)\b/gi);
      if (cells && cells.length > maxCols) {
        maxCols = cells.length;
      }
    }
  }

  return maxCols;
}

function detectUnsupportedTags(cleanedMarkdown: string, cleanedHtml: string): string[] {
  const found = new Set<string>();
  const sanitizedHtml = cleanedHtml.replace(
    /<input\b[^>]*\b(?:class\s*=\s*["'][^"']*task-list-item-checkbox[^"']*["']|type\s*=\s*["']?checkbox["']?)[^>]*>/gi,
    ''
  );
  const combined = `${cleanedMarkdown}\n${sanitizedHtml}`;
  for (const tag of UNSUPPORTED_TAGS) {
    const re = new RegExp(`<${tag}\\b`, 'i');
    if (re.test(combined)) {
      found.add(`<${tag}>`);
    }
  }
  return Array.from(found);
}

function countExternalLinks(cleanedMarkdown: string, cleanedHtml: string): number {
  const links = new Set<string>();

  const isExternalNonWechat = (rawUrl: string): boolean => {
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) return false;
    try {
      const host = new URL(trimmed).hostname.toLowerCase();
      if (host === 'mp.weixin.qq.com' || host.endsWith('.weixin.qq.com')) return false;
      return true;
    } catch {
      return false;
    }
  };

  // Match Markdown links [label](https://...) but NOT images ![alt](https://...)
  const mdLinkRe = /(^|[^!])\[[^\]]+\]\(\s*(https?:\/\/[^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdLinkRe.exec(cleanedMarkdown)) !== null) {
    if (isExternalNonWechat(match[2])) {
      links.add(match[2]);
    }
  }

  const htmlLinkRe = /<a\b[^>]*\bhref\s*=\s*(?:"(https?:\/\/[^"]+)"|'(https?:\/\/[^']+)')/gi;
  const htmlSources = [cleanedMarkdown, cleanedHtml].filter(Boolean);
  for (const source of htmlSources) {
    htmlLinkRe.lastIndex = 0;
    while ((match = htmlLinkRe.exec(source)) !== null) {
      const href = match[1] || match[2] || '';
      if (isExternalNonWechat(href)) {
        links.add(href);
      }
    }
  }

  return links.size;
}

export function runPublishHealthCheck(input: PublishHealthInput): PublishHealthReport {
  const title = (input.title || '').trim();
  const markdown = input.markdown || '';
  const html = input.html || '';
  const coverImage = (input.coverImage || '').trim();

  const cleanedMd = stripCodeFromMarkdown(markdown);
  const cleanedHtml = stripPreFromHtml(html);

  const items: PublishCheckItem[] = [];

  // 1. Content length check
  const plainLength = extractPlainTextLength(markdown, html);
  if (plainLength < 20) {
    items.push({
      id: 'empty-content',
      severity: 'error',
      title: '正文内容过短',
      detail: plainLength === 0
        ? '当前文档为空，补充正文后再分发。'
        : `当前仅 ${plainLength} 字，建议完善正文后再分发。`,
    });
  }

  // 2. Title presence & length check
  if (!title || DEFAULT_TITLES.has(title.toLowerCase())) {
    items.push({
      id: 'missing-title',
      severity: 'error',
      title: '未设置正式标题',
      detail: '请在文档标题或首行 H1 填写正式标题。',
    });
  } else if (title.length > 64) {
    items.push({
      id: 'long-title',
      severity: 'warn',
      title: `标题超过 64 字（当前 ${title.length} 字）`,
      detail: '微信公众号标题上限为 64 字，超长部分会被截断。',
    });
  }

  // 3. Cover image check
  if (!coverImage) {
    items.push({
      id: 'missing-cover',
      severity: 'warn',
      title: '缺少文章封面',
      detail: '公众号与资讯平台需要封面图，建议提前选定。',
      action: 'select-cover',
      actionLabel: '选择封面',
    });
  }

  // 4. Body image checks (empty URL, local/base64 unhosted, hotlink protected)
  const { urls: imageUrls, emptyCount } = extractImageUrls(cleanedMd, cleanedHtml);
  if (emptyCount > 0) {
    items.push({
      id: 'empty-image-url',
      severity: 'error',
      title: `存在 ${emptyCount} 处空链接图片`,
      detail: '图片地址为空，发布后会显示裂图。',
    });
  }

  const unhostedCount = imageUrls.filter(isUnhostedImageUrl).length;
  if (unhostedCount > 0) {
    items.push({
      id: 'unhosted-images',
      severity: 'warn',
      title: `含 ${unhostedCount} 张本地或内嵌图片`,
      detail: '本地路径或 Base64 图片在公众号粘贴时易丢失，建议先上传图床。',
    });
  }

  const hotlinkCount = imageUrls.filter(isHotlinkProtectedUrl).length;
  if (hotlinkCount > 0) {
    items.push({
      id: 'hotlink-images',
      severity: 'warn',
      title: `含 ${hotlinkCount} 张防盗链外链图片`,
      detail: '来自微信/知乎等防盗链域名的图片跨平台分发易裂图。',
    });
  }

  // 5. Wide table check
  const maxCols = detectMaxTableColumns(cleanedMd, cleanedHtml);
  if (maxCols >= 5) {
    items.push({
      id: 'wide-table',
      severity: 'warn',
      title: `宽表格（${maxCols} 列）`,
      detail: '手机端阅读容易挤压换行，建议精简列数或拆分为列表。',
    });
  }

  // 6. WeChat unsupported HTML tags check
  const unsupportedTags = detectUnsupportedTags(cleanedMd, cleanedHtml);
  if (unsupportedTags.length > 0) {
    items.push({
      id: 'unsupported-tags',
      severity: 'warn',
      title: '含平台不支持的富媒体标签',
      detail: `检测到 ${unsupportedTags.join('、')}，粘贴至公众号时会被过滤。`,
    });
  }

  // 7. External links informational notice
  const externalLinkCount = countExternalLinks(cleanedMd, cleanedHtml);
  if (externalLinkCount > 0) {
    items.push({
      id: 'external-links',
      severity: 'info',
      title: `含 ${externalLinkCount} 处外部链接`,
      detail: '复制到公众号时会自动转为文末脚注文本。',
    });
  }

  items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const errorCount = items.filter((item) => item.severity === 'error').length;
  const warnCount = items.filter((item) => item.severity === 'warn').length;
  const infoCount = items.filter((item) => item.severity === 'info').length;

  let status: PublishHealthReport['status'] = 'pass';
  if (errorCount > 0) {
    status = 'error';
  } else if (warnCount > 0) {
    status = 'warn';
  }

  const parts: string[] = [];
  if (errorCount > 0) parts.push(`${errorCount} 项需处理`);
  if (warnCount > 0) parts.push(`${warnCount} 项建议`);
  if (infoCount > 0) parts.push(`${infoCount} 项提示`);

  return {
    status,
    errorCount,
    warnCount,
    infoCount,
    totalCount: items.length,
    summary: parts.length > 0 ? parts.join(' · ') : '全部通过',
    items,
  };
}

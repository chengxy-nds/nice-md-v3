import { compileToWeChatHtml, cleanEmptyListItems } from './wechatStyles';
import { ensureMarkdownExtensions } from './markdownExtensions';
import { parseMarkdownWithDocToc } from './markdownToc';
import { createLruCache, buildPreviewRenderKey } from './previewCache';
import { themes } from './themePresets';

ensureMarkdownExtensions();

const compiledHtmlCache = createLruCache<string>(24);
const wechatHtmlCache = createLruCache<string>(24);

export function getCompiledMarkdownHtml(markdown: string): string {
  if (!markdown) return '';
  const cached = compiledHtmlCache.get(markdown);
  if (cached !== undefined) return cached;
  const rawHtml = parseMarkdownWithDocToc(markdown);
  const cleaned = cleanEmptyListItems(rawHtml);
  compiledHtmlCache.set(markdown, cleaned);
  return cleaned;
}

export interface PreviewWeChatCompileInput {
  markdown: string;
  themeId: string;
  codeThemeId: string;
  customStyles?: Record<string, any> | null;
}

export function getCompiledWeChatPreviewHtml(input: PreviewWeChatCompileInput): string {
  const md = input.markdown || '';
  if (!md) return '';
  const themeId = input.themeId || 'raw-markdown';
  let effectiveStyles: Record<string, any> = {};
  const themeObj: any = themeId !== 'raw-markdown' ? themes.find((t: any) => t.id === themeId) : null;
  if (themeId !== 'raw-markdown') {
    const baseStyles = themeObj?.customStyles || {};
    const docStyles = input.customStyles || {};
    effectiveStyles = { ...baseStyles };
    for (const key of Object.keys(docStyles)) {
      if (docStyles[key] && typeof docStyles[key] === 'object' && !Array.isArray(docStyles[key]) && baseStyles[key] && typeof baseStyles[key] === 'object') {
        effectiveStyles[key] = { ...baseStyles[key], ...docStyles[key] };
      } else {
        effectiveStyles[key] = docStyles[key];
      }
    }
  }
  const effectiveCodeThemeId = effectiveStyles?.code?.codeThemeId || input.codeThemeId || 'mdnice-classic';
  const customCss = effectiveStyles?.customCss || themeObj?.customCss || themeObj?.customStyles?.customCss || '';
  const customStylesJson = themeId === 'raw-markdown' ? '{}' : JSON.stringify(effectiveStyles);

  const key = buildPreviewRenderKey({
    markdown: md,
    themeId,
    codeThemeId: effectiveCodeThemeId,
    customCss,
    customStylesJson
  });

  const cached = wechatHtmlCache.get(key);
  if (cached !== undefined) return cached;

  const baseHtml = getCompiledMarkdownHtml(md);
  const html = compileToWeChatHtml(
    baseHtml,
    themeId,
    effectiveCodeThemeId,
    customCss,
    effectiveStyles
  );
  wechatHtmlCache.set(key, html);
  return html;
}

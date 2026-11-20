import { compileToWeChatHtml, cleanEmptyListItems } from './wechatStyles';
import { ensureMarkdownExtensions } from './markdownExtensions';
import { parseMarkdownWithDocToc } from './markdownToc';
import { createLruCache, buildPreviewRenderKey } from './previewCache';
import { themes } from './themePresets';
import { resolveEffectivePreviewStyles, resolveEffectiveCustomCss } from './previewStyles';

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
  const themeObj: any = themes.find((t: any) => t.id === themeId) || null;
  const effectiveStyles = resolveEffectivePreviewStyles(input.customStyles, themeObj);
  const effectiveCodeThemeId = effectiveStyles?.code?.codeThemeId || input.codeThemeId || 'mdnice-classic';
  const customCss = resolveEffectiveCustomCss(effectiveStyles, themeObj);
  const customStylesJson = JSON.stringify(effectiveStyles);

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

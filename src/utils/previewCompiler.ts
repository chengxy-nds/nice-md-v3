import { compileToWeChatHtml, cleanEmptyListItems } from './wechatStyles';
import { ensureMarkdownExtensions } from './markdownExtensions';
import { parseMarkdownWithDocToc } from './markdownToc';
import { createLruCache, buildPreviewRenderKey, hashStringPair } from './previewCache';
import { themes } from './themePresets';
import { resolveEffectivePreviewStyles, resolveEffectiveCustomCss } from './previewStyles';

ensureMarkdownExtensions();

const compiledHtmlCache = createLruCache<string>(24);
const wechatHtmlCache = createLruCache<string>(24);

export function getCompiledMarkdownHtml(markdown: string): string {
  if (!markdown) return '';
  const mdKey = hashStringPair(markdown);
  const cached = compiledHtmlCache.get(mdKey);
  if (cached !== undefined) return cached;
  const rawHtml = parseMarkdownWithDocToc(markdown);
  const cleaned = cleanEmptyListItems(rawHtml);
  compiledHtmlCache.set(mdKey, cleaned);
  return cleaned;
}

export interface PreviewWeChatCompileInput {
  markdown: string;
  themeId: string;
  codeThemeId: string;
  customStyles?: Record<string, any> | null;
  imageOverrides?: Record<string, any> | null;
}

function buildInputRenderKey(input: PreviewWeChatCompileInput): {
  key: string;
  md: string;
  themeId: string;
  effectiveCodeThemeId: string;
  customCss: string;
  effectiveStyles: Record<string, any> | null | undefined;
  imageOverrides: Record<string, any> | null | undefined;
} | null {
  const md = input.markdown || '';
  if (!md) return null;
  const themeId = input.themeId || 'raw-markdown';
  const themeObj: any = themes.find((t: any) => t.id === themeId) || null;
  const effectiveStyles = resolveEffectivePreviewStyles(input.customStyles, themeObj);
  const effectiveCodeThemeId = effectiveStyles?.code?.codeThemeId || input.codeThemeId || 'mdnice-classic';
  const customCss = resolveEffectiveCustomCss(effectiveStyles, themeObj);
  const imageOverrides = input.imageOverrides || null;
  const customStylesJson = JSON.stringify({
    styles: effectiveStyles,
    imageOverrides
  });

  const key = buildPreviewRenderKey({
    markdown: md,
    themeId,
    codeThemeId: effectiveCodeThemeId,
    customCss,
    customStylesJson
  });

  return { key, md, themeId, effectiveCodeThemeId, customCss, effectiveStyles, imageOverrides };
}

export function hasCompiledWeChatPreviewHtml(input: PreviewWeChatCompileInput): boolean {
  const resolved = buildInputRenderKey(input);
  if (!resolved) return true;
  return wechatHtmlCache.get(resolved.key) !== undefined;
}

export function getCompiledWeChatPreviewHtml(input: PreviewWeChatCompileInput): string {
  const resolved = buildInputRenderKey(input);
  if (!resolved) return '';

  const cached = wechatHtmlCache.get(resolved.key);
  if (cached !== undefined) return cached;

  const baseHtml = getCompiledMarkdownHtml(resolved.md);
  const html = compileToWeChatHtml(
    baseHtml,
    resolved.themeId,
    resolved.effectiveCodeThemeId,
    resolved.customCss,
    resolved.effectiveStyles,
    null,
    { isPreview: true, alreadyCleaned: true, imageOverrides: resolved.imageOverrides }
  );
  wechatHtmlCache.set(resolved.key, html);
  return html;
}

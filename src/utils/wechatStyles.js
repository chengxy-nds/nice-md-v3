/**
 * WeChat Inline Style Decorator
 * Decorates standard HTML with inline CSS to preserve formatting when pasted into WeChat editor.
 */

const wechatTheme = {
  primary: '#5f6caf', // Accent color
  secondary: '#a7b1e2',
  bgLight: '#f5f6fa',
  text: '#3f3f3f',
  muted: '#7f7f7f',
  codeBg: '#282c34',
  codeText: '#abb2bf',
  border: '#eaeef2'
};

import { codeThemes } from './codeThemes';
import { themes } from './themePresets';
import { buildWechatTypo } from './themeTypography';
import { sanitizeWeChatHtml } from './sanitizeHtml';
import {
  mapGlobalWidgetsToHeaderRenderOptions,
  mapGlobalWidgetsToFooterRenderOptions
} from './widgetSchema';
import {
  allMaterialTemplatesMap,
  headingTemplatesMap,
  quoteTemplatesMap,
  calloutTemplatesMap,
  underlineTemplatesMap,
  dividerTemplatesMap,
  listTemplatesMap,
  tableTemplatesMap,
  headerWidgetTemplatesMap,
  footerWidgetTemplatesMap,
  backgroundTemplatesMap,
  getBackgroundPatternStyle
} from './materialTemplates';
import { CONTAINER_CONFIGS } from './markdownExtensions';
import { buildWeChatMathImageUrl } from './mathAndMermaid';
import { normalizeUnderlineStyleForWeChat } from './wechatUnderline';
import {
  normalizeDocImageOverrides,
  applySingleImageOverrideToStyleString,
  resolveCaptionAlignForMargin
} from './imageOverrides';
import { logger } from './logger.js';

function isMaterialEl(el) {
  if (!el || el.nodeType !== 1) return false;
  try {
    if (el.getAttribute && (el.getAttribute('data-material') === 'true' || el.hasAttribute('data-material') || el.getAttribute('data-code-block') === 'true')) {
      return true;
    }
    if (el.classList && (el.classList.contains('material-block') || el.classList.contains('code-snippet__fix'))) {
      return true;
    }
    if (el.closest && el.closest('[data-material="true"], [data-material], .material-block, [data-heading][data-material="true"], [data-code-block="true"], .code-snippet__fix')) {
      return true;
    }
  } catch (e) { }
  return false;
}

function isFormulaOrMermaidEl(el) {
  if (!el || el.nodeType !== 1) return false;
  try {
    if (el.classList && (
      el.classList.contains('mermaid') ||
      el.classList.contains('math-inline') ||
      el.classList.contains('math-block') ||
      el.classList.contains('math-inline-img') ||
      el.classList.contains('math-block-img') ||
      el.classList.contains('katex')
    )) {
      return true;
    }
    if (el.hasAttribute && (el.hasAttribute('data-katex') || el.hasAttribute('data-latex'))) {
      return true;
    }
    if (el.closest && el.closest('.mermaid, .math-inline, .math-block, .katex, [data-katex], [data-latex]')) {
      return true;
    }
  } catch (e) { }
  return false;
}

export function cleanCss(css) {
  return (css || '').replace(/;+/g, ';').replace(/\s+/g, ' ').trim();
}

function copyElementId(fromEl, toEl) {
  if (fromEl?.id && toEl && !toEl.id) {
    toEl.setAttribute('id', fromEl.id);
  }
}

function getWechatImgDimensionsCss(img) {
  const wRaw = (img.getAttribute('data-img-width') || img.getAttribute('width') || '').trim();
  const hRaw = (img.getAttribute('data-img-height') || img.getAttribute('height') || '').trim();
  const w = /^\d+$/.test(wRaw) ? `${wRaw}px` : wRaw;
  const h = /^\d+$/.test(hRaw) ? `${hRaw}px` : hRaw;
  return {
    widthRule: w ? `width: ${w} !important;` : '',
    heightRule: `height: ${h || 'auto'} !important;`
  };
}

function normalizeCalloutBodyHtml(doc, bodyHtml, textColor = '#27272a') {
  const temp = doc.createElement('div');
  temp.innerHTML = bodyHtml || '';

  const isBlankNode = (node) => {
    if (!node) return true;
    if (node.nodeType === 3) return /^[\u200B-\u200D\uFEFF\u00A0\s]*$/.test(node.nodeValue || '');
    if (node.nodeType === 1 && node.tagName === 'BR') return true;
    if (node.nodeType === 1 && node.tagName === 'P') {
      const hasMedia = node.querySelector('img, svg, code, pre, kbd, span');
      return !hasMedia && /^[\u200B-\u200D\uFEFF\u00A0\s]*$/.test(node.textContent || '');
    }
    return false;
  };
  while (temp.lastChild && isBlankNode(temp.lastChild)) {
    temp.removeChild(temp.lastChild);
  }
  while (temp.firstChild && isBlankNode(temp.firstChild)) {
    temp.removeChild(temp.firstChild);
  }

  const blockChildren = Array.from(temp.children);
  blockChildren.forEach((child, idx) => {
    const isLast = idx === blockChildren.length - 1;
    const tag = child.tagName?.toLowerCase();
    if (tag === 'p') {
      child.setAttribute('style', cleanCss(`
        margin-top: 0px;
        margin-bottom: ${isLast ? '0px' : '8px'};
        padding: 0px;
        font-size: 14.5px;
        line-height: 1.75;
        ${textColor ? `color: ${textColor};` : 'color: inherit;'}
        letter-spacing: 0.01em;
        text-align: left;
      `));
    } else if (tag === 'ul' || tag === 'ol') {
      child.setAttribute('style', cleanCss(`
        margin-top: 0px;
        margin-bottom: ${isLast ? '0px' : '8px'};
        padding-left: 18px;
        list-style-type: ${tag === 'ul' ? 'disc' : 'decimal'};
      `));
      child.querySelectorAll('li').forEach((li, liIdx, allLis) => {
        const existingLi = li.getAttribute('style') || '';
        li.setAttribute('style', cleanCss(`${existingLi}; margin-bottom: ${liIdx === allLis.length - 1 ? '0px' : '4px'}; line-height: 1.7; font-size: 14.5px; ${textColor ? `color: ${textColor};` : 'color: inherit;'}`));
      });
    }
  });

  return temp.innerHTML;
}

export function buildCalloutCardElement(doc, rawType, titleText, bodyHtml) {
  const normType = (rawType || 'note').toLowerCase();
  const cfg = CONTAINER_CONFIGS[normType] || CONTAINER_CONFIGS.note;
  const card = doc.createElement('section');
  card.setAttribute('data-material', 'true');
  card.setAttribute('data-tag', 'callout');
  card.setAttribute('data-callout-type', normType);
  card.setAttribute('style', cleanCss(`
    margin: 20px 0;
    background-color: ${cfg.bg};
    border-top: 2.5px solid ${cfg.accent};
    border-right: 1px solid ${cfg.border};
    border-bottom: 1px solid ${cfg.border};
    border-left: 1px solid ${cfg.border};
    border-radius: 8px;
    overflow: hidden;
    box-sizing: border-box;
  `));
  const safeTitle = String(titleText || cfg.label)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const normalizedBody = normalizeCalloutBodyHtml(doc, bodyHtml, cfg.textColor);
  const iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" style="display: block; flex-shrink: 0; margin-right: 8px;">${cfg.svgBody}</svg>`;
  card.innerHTML = `<section style="padding: 9px 16px; background-color: ${cfg.headerBg}; border-bottom: 1px solid ${cfg.divider}; display: flex; align-items: center; box-sizing: border-box;">${iconSvg}<strong style="font-size: 13.5px; font-weight: 700; color: ${cfg.titleColor}; letter-spacing: 0.02em; line-height: 1.4;">${safeTitle}</strong></section><section style="padding: 13px 16px 14px 16px; background-color: ${cfg.bg}; font-size: 14.5px; color: ${cfg.textColor}; line-height: 1.75; letter-spacing: 0.01em; text-align: left; word-break: break-word; box-sizing: border-box;">${normalizedBody}</section>`;
  return card;
}

/**
 * Strips Aliyun OSS processing query parameters (e.g. ?x-oss-process=image/resize...)
 * to ensure pristine original image URLs are used on export, copy, or storage.
 */
export function stripOssProcessParam(url) {
  if (!url || typeof url !== 'string') return url;
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const u = new URL(url);
      if (u.searchParams.has('x-oss-process')) {
        u.searchParams.delete('x-oss-process');
        return u.toString();
      }
      return url;
    }
  } catch (e) { }

  return url
    .replace(/([?&])x-oss-process=[^&#]*(&|$)/gi, (match, prefix, suffix) => {
      if (prefix === '?' && suffix === '&') return '?';
      return '';
    })
    .replace(/[?&]$/, '');
}

/**
 * Strips Aliyun OSS processing query parameters from all <img> tags in an HTML string.
 */
export function stripOssProcessFromHtml(html) {
  if (!html || typeof html !== 'string') return html;
  return html.replace(/(<img\b[^>]*?\bsrc=["'])([^"']+)(["'][^>]*>)/gi, (m, p1, src, p3) => {
    return `${p1}${stripOssProcessParam(src)}${p3}`;
  });
}

/**
 * Strips Aliyun OSS processing query parameters from markdown image links (![alt](url)).
 */
export function stripOssProcessFromMarkdown(md) {
  if (!md || typeof md !== 'string') return md;
  return md.replace(/(!\[[^\]]*\]\([^)\s]+)\?x-oss-process=[^)\s]+/g, '$1');
}

export function compileToWeChatHtml(htmlContent, themeId = 'raw-markdown', codeThemeId = 'mdnice-classic', customCss = '', customStyles = null, livePreviewEl = null, options = {}) {
  const effectiveCodeThemeId = customStyles?.code?.codeThemeId || codeThemeId || 'mdnice-classic';
  const codeTheme = codeThemes.find(t => t.id === effectiveCodeThemeId) || codeThemes.find(t => t.id === codeThemeId) || codeThemes[0];
  const codeStyles = (codeTheme && codeTheme.styles) ? codeTheme.styles : {};
  const theme = themes.find(t => t.id === themeId) || themes[0];
  const themeStyles = theme.styles;
  customStyles = customStyles || {};
  customCss = typeof customCss === 'string' ? customCss : '';

  const bodyColor = customStyles?.body?.color || themeStyles['--text-main'] || '#3f3f3f';
  const bodyBg = customStyles?.body?.backgroundColor || themeStyles['--bg-preview'] || '#ffffff';
  const bgTextureId = customStyles?.body?.backgroundTexture || customStyles?.body?.materialTemplateId || 'none';
  const pattern = getBackgroundPatternStyle(bgTextureId);

  // Map colors directly to the selected theme's properties to perfectly match the Standard Preview
  let colors = {
    primary: themeStyles['--accent-color'] || '#5f6caf',
    secondary: themeStyles['--accent-hover'] || '#a7b1e2',
    bgLight: themeStyles['--code-bg'] || '#f5f6fa',
    text: bodyColor,
    muted: themeStyles['--text-muted'] || '#7f7f7f',
    codeBg: themeStyles['--code-bg'] || '#282c34',
    codeText: themeStyles['--code-text'] || '#abb2bf',
    border: themeStyles['--border-color'] || '#eaeef2',
    bgPreview: bodyBg,
    accentBg: themeStyles['--accent-bg'] || '#eef7f9',
    codeTextTheme: themeStyles['--code-text'] || '#bf616a'
  };

  // Per-theme inline-style overrides (empty object for themes without typography).
  const wechatTypo = buildWechatTypo(theme, colors);

  const parser = new DOMParser();
  const normalizedHtml = options?.alreadyCleaned ? htmlContent : cleanEmptyListItems(htmlContent);
  const doc = parser.parseFromString(`<section>${normalizedHtml}</section>`, 'text/html');
  const root = doc.body.querySelector('section');

  // Clean empty list items (which are usually empty lines in markdown list)
  root.querySelectorAll('li').forEach(li => {
    const text = li.textContent.replace(/[\u200B-\u200D\uFEFF\u00A0\s]/g, '');
    const hasMedia = li.querySelector('img, iframe, code, pre, svg, video, audio, canvas') !== null;
    if (text === '' && !hasMedia) {
      li.remove();
    }
  });

  // 1. Global Container Styling with selected background pattern & body color
  const bodyPadding = customStyles?.body?.padding || '5px';
  const bodyFontSize = customStyles?.body?.fontSize || theme.typography?.p?.size || '16px';
  const bodyFontFamily = customStyles?.body?.fontFamily || theme.typography?.body?.fontFamily || '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const hasPatternImage = pattern.backgroundImage && pattern.backgroundImage !== 'none';
  root.setAttribute('style', cleanCss(`
    font-family: ${bodyFontFamily};
    font-size: ${bodyFontSize};
    line-height: 1.5;
    color: ${colors.text};
    letter-spacing: 0.05em;
    padding: ${bodyPadding};
    ${hasPatternImage ? `
      background-image: ${pattern.backgroundImage};
      background-size: ${pattern.backgroundSize};
      ${pattern.backgroundPosition ? `background-position: ${pattern.backgroundPosition};` : ''}
      background-repeat: repeat;
    ` : 'background-image: none;'}
    background-color: ${colors.bgPreview};
  `));

  // Helper to set style safely and convert elements to section if it is a heading to prevent WeChat from overriding styles
  const styleEl = (selector, styleStr) => {
    root.querySelectorAll(selector).forEach(el => {
      if (isMaterialEl(el)) return;
      const cleanedStyle = cleanCss(styleStr);
      if (/^h[1-6]$/i.test(el.tagName)) {
        const hTag = el.tagName.toLowerCase();
        const section = doc.createElement('section');
        copyElementId(el, section);
        section.setAttribute('data-heading', hTag);
        section.setAttribute('style', cleanedStyle);
        // Copy children to section
        while (el.firstChild) {
          section.appendChild(el.firstChild);
        }
        el.parentNode.replaceChild(section, el);
      } else {
        const existing = el.getAttribute('style') || '';
        if (existing) {
          const separator = existing.trim().endsWith(';') ? ' ' : '; ';
          el.setAttribute('style', existing + separator + cleanedStyle);
        } else {
          el.setAttribute('style', cleanedStyle);
        }
      }
    });
  };

  // 1.5 Material Template Replacement for Headings, Blockquotes & Dividers
  ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(tag => {
    const matId = customStyles?.[tag]?.materialTemplateId || themeStyles?.[tag]?.materialTemplateId;
    if (matId && matId !== 'none' && headingTemplatesMap[matId]) {
      const tmpl = headingTemplatesMap[matId];
      const prefix = customStyles?.[tag]?.materialPrefix || tmpl?.defaultPrefix || (tag === 'h1' ? 'PART' : 'SECTION');
      let index = 0;
      root.querySelectorAll(tag).forEach(el => {
        if (isMaterialEl(el)) return;
        index++;
        const titleHtml = el.innerHTML.trim();
        const renderedHtml = tmpl.render ? tmpl.render(titleHtml, index, { prefix }) : null;
        if (renderedHtml) {
          const tempContainer = doc.createElement('div');
          tempContainer.innerHTML = renderedHtml;
          const replacement = tempContainer.firstElementChild;
          if (replacement) {
            copyElementId(el, replacement);
            replacement.setAttribute('data-heading', tag);
            replacement.setAttribute('data-tag', tag);
            replacement.setAttribute('data-material', 'true');
            el.parentNode.replaceChild(replacement, el);
          }
        }
      });
    }
  });

  // Blockquotes (引用/引入) Material Replacement
  // Processed bottom-up (sorted by nesting depth descending) to ensure nested blockquotes
  // are completely replaced at every depth level from innermost to outermost.
  const bqMatId = customStyles?.blockquote?.materialTemplateId || themeStyles?.blockquote?.materialTemplateId;
  if (bqMatId && bqMatId !== 'none' && quoteTemplatesMap[bqMatId]) {
    const tmpl = quoteTemplatesMap[bqMatId];
    const getBqDepth = (node) => {
      let d = 0;
      let p = node.parentNode;
      while (p) {
        if (p.tagName === 'BLOCKQUOTE') d++;
        p = p.parentNode;
      }
      return d;
    };
    const bqList = Array.from(root.querySelectorAll('blockquote')).sort((a, b) => getBqDepth(b) - getBqDepth(a));
    bqList.forEach(el => {
      if (isMaterialEl(el) || !el.parentNode) return;
      // Strip empty trailing paragraphs/breaks so trailing ">" lines do not create dead space
      const tempBq = doc.createElement('div');
      tempBq.innerHTML = el.innerHTML.trim();
      const isEmptyNode = (node) => {
        if (!node) return true;
        if (node.nodeType === 3) return /^[\u200B-\u200D\uFEFF\u00A0\s]*$/.test(node.nodeValue || '');
        if (node.nodeType === 1) {
          if (node.tagName === 'BR') return true;
          const hasMedia = node.querySelector('img, svg, iframe, video, audio, canvas, code, pre') !== null;
          if (hasMedia) return false;
          return /^[\u200B-\u200D\uFEFF\u00A0\s]*$/.test(node.textContent || '');
        }
        return false;
      };
      Array.from(tempBq.querySelectorAll('p')).forEach(p => {
        if (isEmptyNode(p)) p.remove();
      });
      while (tempBq.lastChild && isEmptyNode(tempBq.lastChild)) {
        tempBq.removeChild(tempBq.lastChild);
      }

      let contentHtml = tempBq.innerHTML.trim();
      const childEls = Array.from(tempBq.children);
      if (childEls.length > 0 && childEls.every(c => c.tagName === 'P')) {
        // Keep content phrasing-safe across both <section> and <p>-based quote templates
        contentHtml = childEls
          .map(p => p.innerHTML.trim().replace(/(?:<br\s*\/?>\s*)+$/gi, ''))
          .filter(Boolean)
          .join('<span style="display: block; height: 8px;"></span>');
      } else {
        // Fallback: unwrap single <p>...</p> if surrounded only by whitespace
        const pMatch = contentHtml.match(/^<p(?:\s+[^>]*)?>([\s\S]*?)<\/p>$/i);
        if (pMatch) {
          contentHtml = pMatch[1].trim();
        }
      }
      const renderedHtml = tmpl.render ? tmpl.render(contentHtml) : null;
      if (renderedHtml) {
        const tempContainer = doc.createElement('div');
        tempContainer.innerHTML = renderedHtml;
        let replacement = tempContainer.firstElementChild;
        if (replacement) {
          if (replacement.tagName === 'BLOCKQUOTE') {
            const sec = doc.createElement('section');
            Array.from(replacement.attributes).forEach(attr => sec.setAttribute(attr.name, attr.value));
            sec.innerHTML = replacement.innerHTML;
            replacement = sec;
          }
          replacement.setAttribute('data-tag', 'blockquote');
          replacement.setAttribute('data-material', 'true');
          el.parentNode.replaceChild(replacement, el);
        }
      }
    });
  }

  // Dividers (分割线) Material Replacement
  const hrMatId = customStyles?.hr?.materialTemplateId || themeStyles?.hr?.materialTemplateId;
  if (hrMatId && hrMatId !== 'none' && dividerTemplatesMap[hrMatId]) {
    const tmpl = dividerTemplatesMap[hrMatId];
    root.querySelectorAll('hr').forEach(el => {
      if (isMaterialEl(el)) return;
      const renderedHtml = tmpl.render ? tmpl.render() : null;
      if (renderedHtml) {
        const tempContainer = doc.createElement('div');
        tempContainer.innerHTML = renderedHtml;
        const replacement = tempContainer.firstElementChild;
        if (replacement) {
          replacement.setAttribute('data-tag', 'hr');
          replacement.setAttribute('data-material', 'true');
          el.parentNode.replaceChild(replacement, el);
        }
      }
    });
  }

  // Underlines (下划线 u / ins / span[data-tag="u"]) Material Replacement
  const uMatId = customStyles?.u?.materialTemplateId || themeStyles?.u?.materialTemplateId;
  if (uMatId && uMatId !== 'none' && underlineTemplatesMap[uMatId]) {
    const tmpl = underlineTemplatesMap[uMatId];
    root.querySelectorAll('u, ins, [data-tag="u"], [data-tag="ins"]').forEach(el => {
      if (isMaterialEl(el)) return;
      const textHtml = el.innerHTML.trim();
      const renderedHtml = tmpl.render ? tmpl.render(textHtml) : null;
      if (renderedHtml) {
        const tempContainer = doc.createElement('div');
        tempContainer.innerHTML = renderedHtml;
        const replacement = tempContainer.firstElementChild;
        if (replacement) {
          replacement.setAttribute('data-tag', 'u');
          replacement.setAttribute('data-material', 'true');
          el.parentNode.replaceChild(replacement, el);
        }
      }
    });
  }

  // Lists (列表 ul/ol/li) Material Replacement
  const listMatId = customStyles?.li?.materialTemplateId || customStyles?.ul?.materialTemplateId || customStyles?.ol?.materialTemplateId || themeStyles?.li?.materialTemplateId;
  if (listMatId && listMatId !== 'none' && listTemplatesMap[listMatId]) {
    const tmpl = listTemplatesMap[listMatId];
    let liIndex = 0;
    const getLiDepth = (node) => {
      let d = 0;
      let p = node.parentNode;
      while (p) {
        if (p.tagName === 'LI') d++;
        p = p.parentNode;
      }
      return d;
    };
    const liList = Array.from(root.querySelectorAll('li')).sort((a, b) => getLiDepth(b) - getLiDepth(a));
    liList.forEach(el => {
      if (isMaterialEl(el) || !el.parentNode || el.closest('[data-doc-toc="true"], [data-footnotes="true"]')) return;
      liIndex++;
      const itemHtml = el.innerHTML.trim();
      const renderedHtml = tmpl.render ? tmpl.render(itemHtml, liIndex) : null;
      if (renderedHtml) {
        const tempContainer = doc.createElement('div');
        tempContainer.innerHTML = renderedHtml;
        const replacement = tempContainer.firstElementChild;
        if (replacement) {
          replacement.setAttribute('data-tag', 'li');
          replacement.setAttribute('data-material', 'true');
          el.parentNode.replaceChild(replacement, el);
        }
      }
    });
  }

  // Tables (表格) Material Replacement
  const tblMatId = customStyles?.table?.materialTemplateId || customStyles?.tables?.materialTemplateId || themeStyles?.table?.materialTemplateId;
  const tblMatTitle = customStyles?.table?.materialTitle || customStyles?.tables?.materialTitle || themeStyles?.table?.materialTitle;
  if (tblMatId && tblMatId !== 'none') {
    const extractTableTitle = (tableEl, fallbackTitle = '') => {
      const defaultFallback = tblMatTitle || fallbackTitle;
      let extracted = '';
      const captionEl = tableEl.querySelector('caption');
      if (captionEl && captionEl.textContent.trim()) {
        extracted = captionEl.textContent.trim();
        captionEl.remove();
      }
      if (!extracted) {
        const prevEl = tableEl.previousElementSibling;
        if (prevEl) {
          const tagName = prevEl.tagName.toLowerCase();
          const text = prevEl.textContent.trim();
          if (text && text.length <= 60) {
            if (/^h[1-6]$/.test(tagName)) {
              extracted = text;
              prevEl.remove();
            } else if (tagName === 'p') {
              const strongChild = prevEl.querySelector('strong, b, code, em');
              if (strongChild && strongChild.textContent.trim() === text) {
                extracted = text;
                prevEl.remove();
              // The emoji class intentionally matches on UTF-16 code units
              // (first unit of an astral emoji); adding the `u` flag would
              // change matching semantics, so leave it for a tested follow-up.
              // eslint-disable-next-line no-misleading-character-class
              } else if (/^[⭐💡✨🥗📊📋📁💻📝🏷️🎯]/.test(text) && text.length <= 40) {
                extracted = text;
                prevEl.remove();
              }
            }
          }
        }
      }
      if (!extracted) {
        const theadThs = tableEl.querySelectorAll('thead th');
        const firstTbodyTr = tableEl.querySelector('tbody tr');
        const tbodyTds = firstTbodyTr ? firstTbodyTr.querySelectorAll('td') : [];
        if (theadThs.length === 1 && tbodyTds.length > 1) {
          extracted = theadThs[0].textContent.trim();
          const thead = tableEl.querySelector('thead');
          if (thead) thead.remove();
        }
      }
      return extracted || defaultFallback;
    };

    const createTableWrapper = (styleStr = '') => {
      const wrapper = doc.createElement('section');
      wrapper.setAttribute('data-material', 'true');
      wrapper.setAttribute('data-tag', 'table');
      wrapper.setAttribute('data-table-material', 'true');
      if (styleStr) wrapper.setAttribute('style', cleanCss(styleStr));
      return wrapper;
    };

    root.querySelectorAll('table').forEach(tableEl => {
      if (isMaterialEl(tableEl)) return;
      tableEl.setAttribute('data-tag', 'table');

      if (tblMatId === 'tbl-slate-movie-rank') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
          font-size: 14px;
          text-align: center;
          box-sizing: border-box;
          margin: 0;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #f0f4f6; color: #475569;'));
        });
        tableEl.querySelectorAll('th').forEach((th, idx) => {
          if (idx === 0) {
            th.setAttribute('style', cleanCss('background-color: #8da5b4; color: #ffffff; font-weight: 700; border: 1.5px solid #ffffff; padding: 11px 14px; text-align: center; width: 55px;'));
          } else {
            th.setAttribute('style', cleanCss('background-color: #f0f4f6; color: #475569; font-weight: 700; border: 1.5px solid #ffffff; padding: 11px 16px; text-align: center;'));
          }
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#f8fafc' : '#ffffff';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg};`));
          tr.querySelectorAll('td').forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss('background-color: #8da5b4; color: #ffffff; font-weight: 800; border: 1.5px solid #ffffff; padding: 10px 14px; text-align: center;'));
            } else {
              td.setAttribute('style', cleanCss(`background-color: ${rowBg}; color: #334155; font-weight: 600; border: 1.5px solid #ffffff; padding: 10px 16px; text-align: center;`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-apricot-star-card') {
        const explicitTitle = extractTableTitle(tableEl, '');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14.5px;
          text-align: left;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));

        const hasThead = !!tableEl.querySelector('thead th');

        if (explicitTitle) {
          if (hasThead) {
            tableEl.querySelectorAll('thead tr').forEach(tr => {
              tr.setAttribute('style', cleanCss('background-color: #faf7f5; color: #78716c; border-bottom: 1px solid #e7e5e4;'));
            });
            tableEl.querySelectorAll('th').forEach(th => {
              th.setAttribute('style', cleanCss('border: none; border-bottom: 1px solid #e7e5e4; padding: 9px 16px; font-weight: 700; font-size: 13.5px; color: #78716c; text-align: center; background-color: #faf7f5;'));
            });
          }
        } else if (hasThead) {
          tableEl.querySelectorAll('thead tr').forEach(tr => {
            tr.setAttribute('style', cleanCss('background-color: #faece1; color: #1c1917; border-bottom: 1.5px solid #292524;'));
          });
          tableEl.querySelectorAll('th').forEach(th => {
            th.setAttribute('style', cleanCss('border: none; border-bottom: 1.5px solid #292524; padding: 11px 16px; font-weight: 800; font-size: 15px; color: #1c1917; text-align: center; letter-spacing: 0.5px; background-color: #faece1;'));
          });
        }

        tableEl.querySelectorAll('tbody tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #ffffff; color: #1c1917;'));
        });
        tableEl.querySelectorAll('td').forEach(td => {
          td.setAttribute('style', cleanCss('border: none; padding: 10px 16px; font-weight: 600; font-size: 14px; color: #1c1917; text-align: left; line-height: 1.7; background-color: #ffffff;'));
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 1.5px solid #292524; border-radius: 14px; overflow: hidden; background-color: #ffffff; clear: both; display: block; box-sizing: border-box; width: 100%;');

        tableEl.parentNode.insertBefore(wrapper, tableEl);

        if (explicitTitle || !hasThead) {
          let bannerText = explicitTitle || '⭐ 超详细的考研全程攻略 ⭐';
          if (!bannerText.startsWith('⭐')) bannerText = '⭐ ' + bannerText;
          if (!bannerText.endsWith('⭐')) bannerText = bannerText + ' ⭐';
          const banner = doc.createElement('table');
          banner.setAttribute('data-material', 'true');
          banner.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #faece1; border-bottom: 1.5px solid #292524; margin: 0; box-sizing: border-box; display: table;'));
          banner.innerHTML = `<tbody><tr><td style="padding: 11px 16px; text-align: center; font-size: 15.5px; font-weight: 800; color: #1c1917; letter-spacing: 0.5px; border: none; background-color: #faece1;">${bannerText}</td></tr></tbody>`;
          wrapper.appendChild(banner);
        }

        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-retro-window-size') {
        const title = extractTableTitle(tableEl, '品牌尺码参照表');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #181818; color: #ffffff;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: 1.5px solid #1a1a1a; padding: 10px 8px; font-weight: 800; color: #ffffff; text-align: center; background-color: #181818;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #ffffff; color: #1a1a1a;'));
          tr.querySelectorAll('td').forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss('border: 1.5px solid #1a1a1a; padding: 9px 8px; font-weight: 800; color: #1a1a1a; text-align: center; background-color: #ffffff;'));
            } else {
              td.setAttribute('style', cleanCss('border: 1.5px solid #1a1a1a; padding: 9px 8px; font-weight: 600; color: #1a1a1a; text-align: center; background-color: #ffffff;'));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 2px solid #1a1a1a; background-color: #ffffff; overflow: hidden; clear: both; display: block; box-sizing: border-box; width: 100%;');

        const winHeader = doc.createElement('table');
        winHeader.setAttribute('data-material', 'true');
        winHeader.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #ffffff; border-bottom: 2px solid #1a1a1a; margin: 0; box-sizing: border-box; display: table;'));
        winHeader.innerHTML = `<tbody><tr>
          <td style="width: 25%; padding: 8px 12px; text-align: left; vertical-align: middle; border: none; background-color: #ffffff;"><span style="visibility: hidden; font-size: 11px;">_ □ ✕</span></td>
          <td style="padding: 8px 4px; text-align: center; vertical-align: middle; border: none; font-size: 14.5px; font-weight: 800; color: #1a1a1a; letter-spacing: 1px; background-color: #ffffff;">${title}</td>
          <td style="width: 25%; padding: 8px 12px; text-align: right; vertical-align: middle; border: none; font-family: monospace; font-size: 13px; font-weight: bold; letter-spacing: 2px; color: #1a1a1a; background-color: #ffffff;">_ □ ✕</td>
        </tr></tbody>`;

        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(winHeader);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-morandi-blush-size') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #ebe0e0; color: #4a3838;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: none; border-bottom: 1.5px solid #5a4848; padding: 11px 12px; font-weight: 700; color: #4a3838; text-align: center; font-size: 15px; background-color: #ebe0e0;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx, allRows) => {
          const isLast = rowIdx === allRows.length - 1;
          const borderBottom = isLast ? 'none' : '1px dashed #d9c5c5';
          tr.setAttribute('style', cleanCss('background-color: #ffffff; color: #4a3838;'));
          tr.querySelectorAll('td').forEach((td, colIdx) => {
            const fw = colIdx === 0 ? '700' : '500';
            td.setAttribute('style', cleanCss(`border: none; border-bottom: ${borderBottom}; padding: 10px 12px; font-weight: ${fw}; color: #4a3838; text-align: center; font-size: 14px; background-color: #ffffff;`));
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 1.5px solid #5a4848; border-radius: 12px; overflow: hidden; background-color: #ffffff; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-milktea-apricot-schedule') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: 2px solid #231f20;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
          font-size: 14.5px;
          text-align: center;
          box-sizing: border-box;
          margin: 0;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #faeee6; color: #231f20;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: 2px solid #231f20; padding: 12px 16px; font-weight: 800; letter-spacing: 0.5px; color: #231f20; text-align: center; background-color: #faeee6;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #ffffff; color: #231f20;'));
          tr.querySelectorAll('td').forEach((td, colIdx) => {
            const fw = colIdx === 0 ? '800' : '600';
            td.setAttribute('style', cleanCss(`border: 2px solid #231f20; padding: 11px 16px; font-weight: ${fw}; letter-spacing: 0.5px; color: #231f20; text-align: center; background-color: #ffffff;`));
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-amber-schedule') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: 1.5px solid #18181b;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
          font-size: 14.5px;
          text-align: center;
          box-sizing: border-box;
          margin: 0;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #f59e0b; color: #18181b;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: 1px solid #18181b; padding: 11px 16px; font-weight: 800; letter-spacing: 0.5px; text-align: center; color: #18181b; background-color: #f59e0b;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#f7f4ed';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; color: #18181b;`));
          tr.querySelectorAll('td').forEach((td, colIdx) => {
            const fw = colIdx === 0 ? '800' : '600';
            td.setAttribute('style', cleanCss(`border: 1px solid #18181b; padding: 10px 16px; font-weight: ${fw}; letter-spacing: 0.5px; text-align: center; color: #18181b; background-color: ${rowBg};`));
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-modern-striped') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          text-align: left;
          font-size: 13.5px;
          font-family: -apple-system, BlinkMacSystemFont, sans-serif;
          margin: 0;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #0f172a; color: #ffffff;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isLast = idx === allThs.length - 1;
          const thColor = isLast ? '#38bdf8' : '#ffffff';
          th.setAttribute('style', cleanCss(`border: none; padding: 12px 16px; font-weight: 700; color: ${thColor}; background-color: #0f172a;`));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #f1f5f9;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 16px; font-weight: 600; color: #334155; text-align: left; background-color: ${rowBg};`));
            } else if (colIdx === allTds.length - 1) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 16px; color: #16a34a; font-weight: 700; background-color: ${rowBg};`));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 16px; color: #64748b; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; display: block; box-sizing: border-box; background-color: #ffffff; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-tier-comparison') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          text-align: center;
          font-size: 13.5px;
          margin: 0;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #f8fafc; border-bottom: 2px solid #e2e8f0;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isLast = idx === allThs.length - 1;
          if (idx === 0) {
            th.setAttribute('style', cleanCss('border: none; border-bottom: 2px solid #e2e8f0; padding: 14px; text-align: left; color: #0f172a; font-weight: 700; background-color: #f8fafc;'));
          } else if (isLast) {
            th.setAttribute('style', cleanCss('border: none; border-bottom: 2px solid #e2e8f0; padding: 14px; background-color: #eff6ff; color: #2563eb; font-weight: 800;'));
          } else {
            th.setAttribute('style', cleanCss('border: none; border-bottom: 2px solid #e2e8f0; padding: 14px; color: #64748b; font-weight: 600; background-color: #f8fafc;'));
          }
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #f1f5f9;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; text-align: left; color: #334155; font-weight: 600; background-color: ${rowBg};`));
            } else if (colIdx === allTds.length - 1) {
              td.setAttribute('style', cleanCss('border: none; padding: 10px 14px; background-color: #eff6ff; color: #2563eb; font-weight: 700; text-align: center;'));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; text-align: center; color: #64748b; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,0.03); display: block; box-sizing: border-box; background-color: #ffffff; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-business-blue-compare') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          text-align: center;
          font-size: 13.5px;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #1e3a8a; color: #ffffff;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isLast = idx === allThs.length - 1;
          if (idx === 0) {
            th.setAttribute('style', cleanCss('border: none; padding: 13px 16px; text-align: left; font-weight: 700; color: #ffffff; background-color: #1e3a8a;'));
          } else if (isLast) {
            th.setAttribute('style', cleanCss('border: none; padding: 13px 16px; font-weight: 800; color: #ffffff; background-color: #2563eb;'));
          } else {
            th.setAttribute('style', cleanCss('border: none; padding: 13px 16px; font-weight: 700; color: #93c5fd; background-color: #1e3a8a;'));
          }
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #eff6ff;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; padding: 11px 16px; text-align: left; font-weight: 600; color: #1e293b; background-color: ${rowBg};`));
            } else if (colIdx === allTds.length - 1) {
              td.setAttribute('style', cleanCss('border: none; padding: 11px 16px; background-color: #eff6ff; color: #2563eb; font-weight: 700; text-align: center;'));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 11px 16px; text-align: center; color: #64748b; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; border: 1.5px solid #bfdbfe; border-radius: 12px; box-shadow: 0 4px 16px rgba(37,99,235,0.06); clear: both; display: block; box-sizing: border-box; background-color: #ffffff; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-terminal-dark-metrics') {
        const title = extractTableTitle(tableEl, 'cluster_metrics.log');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
          font-size: 13px;
          text-align: left;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #0f172a; color: #38bdf8; border-bottom: 1.5px solid #334155;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: none; padding: 10px 14px; font-weight: 700; color: #38bdf8; font-family: "JetBrains Mono", Consolas, Monaco, monospace; background-color: #0f172a;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#0f172a' : '#131d33';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #1e293b;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const isLast = colIdx === allTds.length - 1;
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; padding: 9px 14px; color: #f8fafc; font-family: "JetBrains Mono", Consolas, Monaco, monospace; font-weight: 600; background-color: ${rowBg};`));
            } else if (colIdx === 1) {
              td.setAttribute('style', cleanCss(`border: none; padding: 9px 14px; color: #10b981; font-weight: 700; font-family: "JetBrains Mono", Consolas, Monaco, monospace; background-color: ${rowBg};`));
            } else if (isLast) {
              td.setAttribute('style', cleanCss(`border: none; padding: 9px 14px; color: #10b981; font-weight: 700; font-family: "JetBrains Mono", Consolas, Monaco, monospace; background-color: ${rowBg};`));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 9px 14px; color: #f8fafc; font-family: "JetBrains Mono", Consolas, Monaco, monospace; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 1.5px solid #334155; border-radius: 10px; overflow: hidden; background-color: #0f172a; clear: both; font-family: "JetBrains Mono", Consolas, Monaco, monospace; display: block; box-sizing: border-box; width: 100%;');

        const bar = doc.createElement('table');
        bar.setAttribute('data-material', 'true');
        bar.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #1e293b; border-bottom: 1px solid #334155; margin: 0; box-sizing: border-box; display: table;'));
        bar.innerHTML = `<tbody><tr>
          <td style="padding: 9px 14px; text-align: left; vertical-align: middle; border: none; line-height: 1; background-color: #1e293b;">
            <span style="width: 10px; height: 10px; border-radius: 50%; background-color: #ef4444; display: inline-block; margin-right: 6px; vertical-align: middle;"></span><span style="width: 10px; height: 10px; border-radius: 50%; background-color: #f59e0b; display: inline-block; margin-right: 6px; vertical-align: middle;"></span><span style="width: 10px; height: 10px; border-radius: 50%; background-color: #10b981; display: inline-block; vertical-align: middle;"></span>
          </td>
          <td style="padding: 9px 14px; text-align: right; vertical-align: middle; border: none; font-family: monospace; font-size: 11px; color: #94a3b8; font-weight: 700; background-color: #1e293b;">${title}</td>
        </tr></tbody>`;

        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(bar);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-matcha-green-progress') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #2d6a4f; color: #ffffff;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: none; padding: 12px 14px; font-weight: 700; color: #ffffff; text-align: center; background-color: #2d6a4f;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#f4fbf7' : '#ffffff';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #dcfce7;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; font-weight: 700; color: #1e392a; text-align: center; background-color: ${rowBg};`));
            } else if (colIdx === allTds.length - 1) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; color: #15803d; font-weight: 800; text-align: center; background-color: ${rowBg};`));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; color: #2d4a3e; font-weight: 600; text-align: left; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; overflow-x: auto; border: 1.5px solid #bbf7d0; border-radius: 12px; overflow: hidden; clear: both; display: block; box-sizing: border-box; background-color: #ffffff; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-guofeng-crimson-classic') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif !important;
          font-size: 14px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #991b1b; color: #ffffff; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('border: 1px solid #7f1d1d; padding: 10px 12px; font-weight: 800; color: #ffffff; letter-spacing: 2px; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif; text-align: center; background-color: #991b1b;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#faf7f2';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: 1px solid #e7dfd5; padding: 10px 12px; font-weight: 800; color: #991b1b; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif; text-align: center; background-color: ${rowBg};`));
            } else if (colIdx === 1) {
              td.setAttribute('style', cleanCss(`border: 1px solid #e7dfd5; padding: 10px 12px; font-weight: 700; color: #451a03; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif; text-align: center; background-color: ${rowBg};`));
            } else {
              td.setAttribute('style', cleanCss(`border: 1px solid #e7dfd5; padding: 10px 12px; color: #292524; font-style: italic; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif; text-align: left; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 2px solid #991b1b; padding: 3px; background-color: #faf7f2; clear: both; font-family: "Songti SC", SimSun, "Source Han Serif SC", STSong, serif; display: block; box-sizing: border-box; width: 100%;');

        const innerBox = doc.createElement('div');
        innerBox.setAttribute('style', cleanCss('border: 1px solid #b91c1c; padding: 2px; display: block; box-sizing: border-box;'));

        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(innerBox);
        innerBox.appendChild(tableEl);
      } else if (tblMatId === 'tbl-handdrawn-planner-card') {
        const title = extractTableTitle(tableEl, '✨ 本周打卡清单计划表 ✨');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #fffbeb; color: #18181b; border-bottom: 1.5px solid #18181b;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isLast = idx === allThs.length - 1;
          const borderRight = isLast ? 'none' : '1.5px solid #18181b';
          th.setAttribute('style', cleanCss(`border: none; border-right: ${borderRight}; padding: 9px 8px; font-weight: 800; color: #18181b; text-align: center; background-color: #fffbeb;`));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#fffdf5';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1.5px solid #18181b;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const isLast = colIdx === allTds.length - 1;
            const borderRight = isLast ? 'none' : '1.5px solid #18181b';
            td.setAttribute('style', cleanCss(`border: none; border-right: ${borderRight}; padding: 9px 8px; font-weight: 700; color: #18181b; text-align: center; background-color: ${rowBg};`));
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 2px solid #18181b; border-radius: 12px; background-color: #ffffff; box-shadow: 4px 4px 0px #fed7aa; overflow: hidden; clear: both; display: block; box-sizing: border-box; width: 100%;');

        const banner = doc.createElement('table');
        banner.setAttribute('data-material', 'true');
        banner.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #fef08a; border-bottom: 2px solid #18181b; margin: 0; box-sizing: border-box; display: table;'));
        banner.innerHTML = `<tbody><tr>
          <td style="padding: 10px 14px; text-align: left; vertical-align: middle; border: none; font-size: 14.5px; font-weight: 900; color: #18181b; letter-spacing: 0.5px; background-color: #fef08a;">${title}</td>
          <td style="padding: 10px 14px; text-align: right; vertical-align: middle; border: none; white-space: nowrap; background-color: #fef08a;">
            <span style="display: inline-block; font-size: 12px; font-weight: 800; background-color: #ffffff; border: 1.5px solid #18181b; padding: 2px 8px; border-radius: 6px; color: #18181b;">DAY 1-7</span>
          </td>
        </tr></tbody>`;

        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(banner);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-minimal-luxury-clean') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border-top: 2px solid #0f172a;
          border-bottom: 2px solid #0f172a;
          border-left: none;
          border-right: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 14px;
          text-align: left;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('border-bottom: 1px solid #0f172a; color: #0f172a; background-color: #ffffff;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isFirst = idx === 0;
          const isLast = idx === allThs.length - 1;
          const textAlign = isFirst ? 'left' : (isLast ? 'right' : 'center');
          th.setAttribute('style', cleanCss(`border: none; padding: 12px 16px; font-weight: 800; letter-spacing: 1px; color: #0f172a; text-align: ${textAlign}; background-color: #ffffff;`));
        });
        tableEl.querySelectorAll('tbody tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('border-bottom: 1px solid #f1f5f9; background-color: #ffffff;'));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const isFirst = colIdx === 0;
            const isLast = colIdx === allTds.length - 1;
            if (isFirst) {
              td.setAttribute('style', cleanCss('border: none; padding: 11px 16px; font-weight: 600; color: #1e293b; text-align: left; background-color: #ffffff;'));
            } else if (isLast) {
              td.setAttribute('style', cleanCss('border: none; padding: 11px 16px; color: #16a34a; font-weight: 800; text-align: right; background-color: #ffffff;'));
            } else {
              td.setAttribute('style', cleanCss('border: none; padding: 11px 16px; color: #475569; text-align: center; background-color: #ffffff;'));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 28px 0; overflow-x: auto; clear: both; display: block; box-sizing: border-box; background-color: #ffffff; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-aurora-gradient-eval') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 13.5px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #4f46e5; background-image: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: #ffffff;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const isFirst = idx === 0;
          const isLast = idx === allThs.length - 1;
          if (isFirst) {
            th.setAttribute('style', cleanCss('border: none; padding: 12px 14px; font-weight: 700; color: #ffffff; text-align: left; background-color: #4f46e5; background-image: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);'));
          } else if (isLast) {
            th.setAttribute('style', cleanCss('border: none; padding: 12px 14px; font-weight: 800; color: #fde047; background-color: #6366f1; text-align: center;'));
          } else {
            th.setAttribute('style', cleanCss('border: none; padding: 12px 14px; font-weight: 700; color: #ffffff; text-align: center; background-color: #5b21b6;'));
          }
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#faf5ff';
          tr.setAttribute('style', cleanCss(`background-color: ${rowBg}; border-bottom: 1px solid #f1f5f9;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const isFirst = colIdx === 0;
            const isLast = colIdx === allTds.length - 1;
            if (isFirst) {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; text-align: left; font-weight: 600; color: #334155; background-color: ${rowBg};`));
            } else if (isLast) {
              td.setAttribute('style', cleanCss('border: none; padding: 10px 14px; text-align: center; color: #4f46e5; font-weight: 800; background-color: #f5f3ff;'));
            } else {
              td.setAttribute('style', cleanCss(`border: none; padding: 10px 14px; text-align: center; color: #64748b; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(99,102,241,0.12); border: 1px solid #e0e7ff; background-color: #ffffff; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-macaron-faq-qa') {
        const explicitTitle = extractTableTitle(tableEl, '');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 13.5px;
          text-align: left;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));

        const hasThead = !!tableEl.querySelector('thead th');

        if (explicitTitle) {
          if (hasThead) {
            tableEl.querySelectorAll('thead tr').forEach(tr => {
              tr.setAttribute('style', cleanCss('background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;'));
            });
            tableEl.querySelectorAll('th').forEach(th => {
              th.setAttribute('style', cleanCss('border: none; padding: 10px 14px; font-weight: 700; color: #64748b; text-align: left; background-color: #f8fafc;'));
            });
          }
        } else if (hasThead) {
          tableEl.querySelectorAll('thead tr').forEach(tr => {
            tr.setAttribute('style', cleanCss('background-color: #e0f2fe; color: #0369a1; border-bottom: 1.5px solid #cbd5e1;'));
          });
          tableEl.querySelectorAll('th').forEach(th => {
            th.setAttribute('style', cleanCss('border: none; padding: 11px 14px; font-weight: 800; color: #0369a1; text-align: left; background-color: #e0f2fe;'));
          });
        }

        const qaColors = [
          { bg: '#fef2f2', text: '#be123c' },
          { bg: '#fef9c3', text: '#854d0e' },
          { bg: '#f0fdf4', text: '#166534' },
          { bg: '#eff6ff', text: '#1d4ed8' }
        ];
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          tr.setAttribute('style', cleanCss('border-bottom: 1px solid #f1f5f9;'));
          const colorTheme = qaColors[rowIdx % qaColors.length];
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`padding: 11px 14px; background-color: ${colorTheme.bg}; color: ${colorTheme.text}; font-weight: 800; width: 32%; border-right: 1px solid #e2e8f0; text-align: left; border-top: none; border-left: none;`));
            } else {
              td.setAttribute('style', cleanCss('padding: 11px 14px; background-color: #ffffff; color: #334155; line-height: 1.6; text-align: left; border: none;'));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 1.5px solid #cbd5e1; border-radius: 12px; overflow: hidden; background-color: #ffffff; clear: both; display: block; box-sizing: border-box; width: 100%;');

        tableEl.parentNode.insertBefore(wrapper, tableEl);

        if (explicitTitle || !hasThead) {
          let bannerText = explicitTitle || '💡 常见核心疑问速查指南 (FAQ)';
          if (!bannerText.startsWith('💡')) bannerText = '💡 ' + bannerText;
          const banner = doc.createElement('table');
          banner.setAttribute('data-material', 'true');
          banner.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #e0f2fe; border-bottom: 1.5px solid #cbd5e1; margin: 0; box-sizing: border-box; display: table;'));
          banner.innerHTML = `<tbody><tr><td style="padding: 10px 16px; font-weight: 800; font-size: 14.5px; color: #0369a1; text-align: center; border: none; background-color: #e0f2fe;">${bannerText}</td></tr></tbody>`;
          wrapper.appendChild(banner);
        }

        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-redbook-checkin-routine') {
        const title = extractTableTitle(tableEl, '🥗 超自律 7 天掉秤食谱打卡 💖');
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 13.5px;
          text-align: center;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #fff1f2; color: #9f1239; border-bottom: 1px solid #fecdd3;'));
        });
        tableEl.querySelectorAll('th').forEach(th => {
          th.setAttribute('style', cleanCss('padding: 10px 12px; font-weight: 800; color: #9f1239; text-align: center; background-color: #fff1f2;'));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
          const rowBg = rowIdx % 2 === 0 ? '#ffffff' : '#fffbfb';
          tr.setAttribute('style', cleanCss(`border-bottom: 1px solid #fff1f2; background-color: ${rowBg};`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const isLast = colIdx === allTds.length - 1;
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss('padding: 10px 12px; font-weight: 700; color: #e11d48; background-color: #fff5f5; border-right: 1px solid #ffe4e6; text-align: center;'));
            } else if (isLast) {
              td.setAttribute('style', cleanCss(`padding: 10px 12px; color: #e11d48; font-weight: 800; text-align: center; background-color: ${rowBg};`));
            } else {
              td.setAttribute('style', cleanCss(`padding: 10px 12px; text-align: left; color: #4c0519; font-weight: 600; background-color: ${rowBg};`));
            }
          });
        });

        const wrapper = createTableWrapper('margin: 24px 0; border: 1.5px solid #fda4af; border-radius: 14px; overflow: hidden; background-color: #ffffff; box-shadow: 0 4px 14px rgba(244,63,94,0.08); clear: both; display: block; box-sizing: border-box; width: 100%;');

        const banner = doc.createElement('table');
        banner.setAttribute('data-material', 'true');
        banner.setAttribute('style', cleanCss('width: 100%; border-collapse: collapse; border: none; background-color: #f43f5e; background-image: linear-gradient(135deg, #fb7185, #f43f5e); margin: 0; box-sizing: border-box; display: table;'));
        banner.innerHTML = `<tbody><tr><td style="padding: 10px 16px; text-align: center; color: #ffffff; font-size: 15px; font-weight: 800; letter-spacing: 0.5px; border: none; background-color: #f43f5e; background-image: linear-gradient(135deg, #fb7185, #f43f5e);">${title}</td></tr></tbody>`;

        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(banner);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-atelier-booktabs') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border-top: 2px solid #1c1917;
          border-bottom: 2px solid #1c1917;
          border-left: none;
          border-right: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif;
          font-size: 13.5px;
          font-variant-numeric: tabular-nums;
          margin: 0;
          box-sizing: border-box;
          display: table;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('border-bottom: 1px solid #1c1917; background-color: transparent;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx, allThs) => {
          const align = idx === 0 ? 'left' : (idx === allThs.length - 1 ? 'right' : 'left');
          th.setAttribute('style', cleanCss(`border: none; border-bottom: 1px solid #1c1917; padding: 11px 12px; font-weight: 700; font-size: 12.5px; letter-spacing: 0.8px; color: #1c1917; text-align: ${align}; background-color: transparent;`));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx, allRows) => {
          const isLast = rowIdx === allRows.length - 1;
          const borderB = isLast ? 'none' : '1px solid #e7e2d8';
          tr.setAttribute('style', cleanCss(`border-bottom: ${borderB}; background-color: transparent;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            const align = colIdx === 0 ? 'left' : (colIdx === allTds.length - 1 ? 'right' : 'left');
            const color = colIdx === 0 ? '#1c1917' : (colIdx === allTds.length - 1 ? '#8c6d3f' : '#57534e');
            const weight = colIdx === 0 || colIdx === allTds.length - 1 ? '600' : '400';
            td.setAttribute('style', cleanCss(`border: none; border-bottom: ${borderB}; padding: 10px 12px; color: ${color}; font-weight: ${weight}; text-align: ${align}; background-color: transparent; font-variant-numeric: tabular-nums;`));
          });
        });
        const wrapper = createTableWrapper('margin: 26px 0; overflow-x: auto; clear: both; display: block; box-sizing: border-box; background-color: #faf8f4; padding: 14px 16px; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      } else if (tblMatId === 'tbl-atelier-gallery-spec') {
        tableEl.setAttribute('style', cleanCss(`
          width: 100%;
          border-collapse: collapse;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          font-size: 13.5px;
          font-variant-numeric: tabular-nums;
          margin: 0;
          box-sizing: border-box;
          display: table;
          background-color: #141416;
        `));
        tableEl.querySelectorAll('thead tr').forEach(tr => {
          tr.setAttribute('style', cleanCss('background-color: #1d1e22; border-bottom: 1px solid #4a3f2f;'));
        });
        tableEl.querySelectorAll('thead th').forEach((th, idx) => {
          th.setAttribute('style', cleanCss(`border: none; border-bottom: 1px solid #4a3f2f; padding: 11px 14px; font-weight: 600; font-size: 12px; letter-spacing: 1.5px; color: ${idx === 0 ? '#cfa86e' : '#f1ebe0'}; text-align: left; background-color: #1d1e22;`));
        });
        tableEl.querySelectorAll('tbody tr').forEach((tr, rowIdx, allRows) => {
          const isLast = rowIdx === allRows.length - 1;
          const borderB = isLast ? 'none' : '1px solid #2b2924';
          tr.setAttribute('style', cleanCss(`border-bottom: ${borderB}; background-color: #141416;`));
          const allTds = tr.querySelectorAll('td');
          allTds.forEach((td, colIdx) => {
            if (colIdx === 0) {
              td.setAttribute('style', cleanCss(`border: none; border-bottom: ${borderB}; border-right: 1px solid #2b2924; padding: 10px 14px; background-color: #191a1e; color: #dfbe87; font-weight: 600; text-align: left; width: 32%;`));
            } else {
              td.setAttribute('style', cleanCss(`border: none; border-bottom: ${borderB}; padding: 10px 14px; background-color: #141416; color: #e6e0d5; font-weight: 400; text-align: left;`));
            }
          });
        });
        const wrapper = createTableWrapper('margin: 26px 0; overflow-x: auto; border-top: 2px solid #cfa86e; border-bottom: 2px solid #cfa86e; border-left: 1px solid #2f2c25; border-right: 1px solid #2f2c25; background-color: #141416; clear: both; display: block; box-sizing: border-box; width: 100%;');
        tableEl.parentNode.insertBefore(wrapper, tableEl);
        wrapper.appendChild(tableEl);
      }
    });
  }

  // 2. Headings decoration matching theme personalities
  const isMountain = theme.id === 'classic-indigo' || theme.id.startsWith('mountain-') || !theme.typography;

  if (isMountain) {
    root.querySelectorAll('h1').forEach(el => {
      if (isMaterialEl(el)) return;
      const section = doc.createElement('section');
      copyElementId(el, section);
      section.setAttribute('data-heading', 'h1');
      section.setAttribute('style', cleanCss(`
        display: block;
        font-size: 24px;
        font-weight: bold;
        color: ${colors.primary};
        margin-top: 32px;
        margin-bottom: 16px;
        line-height: 1.5em;
        letter-spacing: 0em;
      `));
      section.innerHTML = `<span class="prefix" style="display: none;"></span><span class="content" style="font-size: 24px; color: ${colors.primary}; line-height: 1.5em; font-weight: bold; display: block;">${el.innerHTML}</span><span class="suffix" style="display: none;"></span>`;
      el.parentNode.replaceChild(section, el);
    });

    root.querySelectorAll('h2').forEach(el => {
      if (isMaterialEl(el)) return;
      const section = doc.createElement('section');
      copyElementId(el, section);
      section.setAttribute('data-heading', 'h2');
      section.setAttribute('style', cleanCss(`
        margin-top: 28px;
        margin-bottom: 16px;
        padding-bottom: 6px;
        border-bottom: 3px solid ${colors.primary};
        display: block;
        clear: both;
      `));
      section.innerHTML = `<span style="font-size: 20px; font-weight: bold; color: ${colors.primary}; line-height: 1.5; display: inline-block;">${el.innerHTML}</span>`;
      el.parentNode.replaceChild(section, el);
    });

    // H3: read theme typography config so WeChat copy stays in sync with preview
    const T = theme.typography;
    const h3Spec = (T && T.h3) || {};
    root.querySelectorAll('h3').forEach(el => {
      if (isMaterialEl(el)) return;
      const section = doc.createElement('section');
      copyElementId(el, section);
      section.setAttribute('data-heading', 'h3');
      const h3FontSize = h3Spec.size || '18px';
      const h3Color = h3Spec.color || colors.text;
      const h3Weight = h3Spec.weight || 'bold';
      const h3MarginTop = h3Spec.marginTop || '15px';
      const h3MarginBottom = h3Spec.marginBottom || '15px';
      const h3Icon = h3Spec.iconUrl || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 32' fill='none'%3E%3Cpath d='M4 28L18 8L28 22L34 14L44 28H4Z' fill='%232775b6' fill-opacity='0.18' stroke='%232775b6' stroke-width='2.5' stroke-linejoin='round'/%3E%3Ccircle cx='36' cy='8' r='3' fill='%232775b6' fill-opacity='0.45'/%3E%3C/svg%3E";
      const h3IconSize = h3Spec.iconSize || '30px';
      const h3PadTop = h3Spec.textMarginTop || '38px';
      const h3Lh = h3Spec.lineHeight || '2.4em';
      const isSvgDataIcon = /^data:image\/svg\+xml,/i.test(h3Icon);
      if (isSvgDataIcon) {
        let decodedSvg = '';
        try {
          decodedSvg = decodeURIComponent(h3Icon.replace(/^data:image\/svg\+xml,/i, ''));
        } catch {
          decodedSvg = '';
        }
        const sizedSvg = decodedSvg
          ? decodedSvg.replace(
              /<svg\b([^>]*)>/i,
              `<svg$1 width="${h3IconSize}" height="${h3IconSize}" style="display: inline-block; vertical-align: top;">`
            )
          : '';
        section.setAttribute('style', cleanCss(`
          display: block;
          font-size: ${h3FontSize};
          font-weight: ${h3Weight};
          color: ${h3Color};
          margin-top: ${h3MarginTop};
          margin-bottom: ${h3MarginBottom};
          text-align: center;
          line-height: ${h3Lh};
        `));
        section.innerHTML = sizedSvg
          ? `<section style="text-align: center; line-height: 1; margin-bottom: 6px;">${sizedSvg}</section><section>${el.innerHTML}</section>`
          : el.innerHTML;
      } else {
        section.setAttribute('style', cleanCss(`
          display: block;
          font-size: ${h3FontSize};
          font-weight: ${h3Weight};
          color: ${h3Color};
          margin-top: ${h3MarginTop};
          margin-bottom: ${h3MarginBottom};
          text-align: center;
          background-image: url("${h3Icon}");
          background-position: center top;
          background-repeat: no-repeat;
          background-size: ${h3IconSize} ${h3IconSize};
          padding-top: ${h3PadTop};
          line-height: ${h3Lh};
        `));
        section.innerHTML = el.innerHTML;
      }
      el.parentNode.replaceChild(section, el);
    });

    root.querySelectorAll('h4').forEach(el => {
      if (isMaterialEl(el)) return;
      const section = doc.createElement('section');
      copyElementId(el, section);
      section.setAttribute('data-heading', 'h4');
      section.setAttribute('style', cleanCss(`
        display: block;
        font-size: 16px;
        font-weight: bold;
        color: ${colors.text};
        margin-top: 22px;
        margin-bottom: 12px;
        border-left: 3px solid ${colors.primary};
        padding-left: 8px;
      `));
      section.innerHTML = el.innerHTML;
      el.parentNode.replaceChild(section, el);
    });
  } else {
    styleEl('h1', wechatTypo.h1 || `
      display: block;
      font-size: 24px;
      font-weight: bold;
      color: ${colors.primary};
      margin-top: 32px;
      margin-bottom: 16px;
      line-height: 1.4em;
      border-bottom: 2px solid ${colors.primary};
      padding-bottom: 8px;
    `);
    styleEl('h2', wechatTypo.h2 || `
      display: block;
      font-size: 20px;
      font-weight: bold;
      color: ${colors.primary};
      margin-top: 28px;
      margin-bottom: 14px;
      border-left: 4px solid ${colors.primary};
      padding-left: 10px;
      line-height: 1.4em;
    `);
    styleEl('h3', wechatTypo.h3 || `
      display: block;
      font-size: 17px;
      font-weight: bold;
      color: ${colors.primary};
      margin-top: 22px;
      margin-bottom: 12px;
      line-height: 1.4em;
    `);
    styleEl('h4', wechatTypo.h4 || `
      display: block;
      font-size: 15px;
      font-weight: bold;
      color: ${colors.text};
      margin-top: 18px;
      margin-bottom: 10px;
      border-left: 3px solid ${colors.primary};
      padding-left: 8px;
    `);
  }
  styleEl('h5', wechatTypo.h5 || `
    display: block;
    font-size: 15px;
    font-weight: bold;
    color: #2b2b2b;
    margin-top: 15px;
    margin-bottom: 8px;
  `);
  styleEl('h6', wechatTypo.h6 || `
    display: block;
    font-size: 14px;
    font-weight: bold;
    color: ${colors.muted};
    margin-top: 15px;
    margin-bottom: 8px;
  `);

  // 3. Paragraphs & Text Elements (preserve explicit alignment & paragraph spacing for WeChat MP Editor)
  const pCustom = customStyles?.p || {};
  const pCustomColor = pCustom.color || customStyles?.body?.color;
  root.querySelectorAll('p').forEach(p => {
    if (isMaterialEl(p)) return;
    const existingAlign = p.getAttribute('align') || p.style.textAlign || pCustom.textAlign;
    const baseStyle = cleanCss(wechatTypo.p || `
      font-size: ${bodyFontSize};
      line-height: 1.75em;
      letter-spacing: 0.08em;
      color: ${colors.text};
      margin-top: 0px;
      margin-bottom: 12px;
      padding-top: 0px;
      padding-bottom: 0px;
      text-align: justify;
    `);
    p.setAttribute('style', baseStyle);
    if (!p.style.marginTop) p.style.marginTop = '0px';
    if (!p.style.marginBottom) p.style.marginBottom = pCustom.marginBottom || '16px';
    if (!p.style.paddingTop && !p.style.padding) p.style.paddingTop = '0px';
    if (!p.style.paddingBottom && !p.style.padding) p.style.paddingBottom = '0px';
    if (pCustomColor) p.style.color = pCustomColor;
    if (pCustom.fontSize) p.style.fontSize = pCustom.fontSize;
    if (pCustom.lineHeight) p.style.lineHeight = pCustom.lineHeight;
    if (pCustom.letterSpacing) p.style.letterSpacing = pCustom.letterSpacing;
    if (pCustom.textIndent) p.style.textIndent = pCustom.textIndent;
    if (pCustom.marginBottom) p.style.marginBottom = pCustom.marginBottom;
    if (existingAlign) p.style.textAlign = existingAlign;
  });

  styleEl('strong', (wechatTypo.strong ? wechatTypo.strong + '; display: inline;' : `
    color: ${colors.primary};
    font-weight: bold;
    display: inline;
  `));

  styleEl('em', (wechatTypo.em ? wechatTypo.em + '; display: inline;' : `
    font-style: italic;
    color: ${colors.primary};
    display: inline;
  `));

  styleEl('mark', (wechatTypo.mark ? wechatTypo.mark + '; display: inline;' : `
    background-color: #fff566;
    color: #000000;
    padding: 2px 5px;
    border-radius: 3px;
    display: inline;
  `));

  styleEl('kbd', `
    font-family: Operator Mono, Consolas, Monaco, monospace;
    font-size: 12px;
    color: #24292e;
    background-color: #fafbfc;
    border: 1px solid #d1d5da;
    border-bottom-color: #c6cbd1;
    border-radius: 3px;
    box-shadow: inset 0 -1px 0 #c6cbd1;
    padding: 2px 5px;
    display: inline;
  `);

  const uCustomColor = customStyles?.u?.color || themeStyles?.u?.color || '';
  root.querySelectorAll('u, ins, span[data-tag="u"], span[data-tag="ins"]').forEach(el => {
    if (isMaterialEl(el)) return;
    const existing = el.getAttribute('style') || '';
    const hasOwnDecorationOrHighlight = /text-decoration|border-bottom|background/i.test(existing);
    const parts = [];
    if (existing) parts.push(existing.trim().replace(/;+$/, ''));
    if (!hasOwnDecorationOrHighlight) {
      parts.push('text-decoration: underline');
    }
    if (!/\bcolor\s*:/i.test(existing)) {
      parts.push(`color: ${uCustomColor || 'inherit'}`);
    }
    if (!/\bdisplay\s*:/i.test(existing)) {
      parts.push('display: inline');
    }
    el.setAttribute('style', cleanCss(parts.filter(Boolean).join('; ') + ';'));
  });
  styleEl('del', `text-decoration: line-through; color: ${colors.muted}; display: inline;`);
  styleEl('s', `text-decoration: line-through; color: ${colors.muted}; display: inline;`);
  styleEl('strike', `text-decoration: line-through; color: ${colors.muted}; display: inline;`);
  styleEl('sub', `font-size: 11px; vertical-align: sub; line-height: 0;`);
  styleEl('sup', `font-size: 11px; vertical-align: super; line-height: 0;`);

  root.querySelectorAll('hr').forEach(hr => {
    const section = doc.createElement('section');
    if (wechatTypo.hrVariant === 'morandi-dots') {
      const [c1 = '#f4f6f4', c2 = '#dfe5e1', c3 = '#6b8576'] = wechatTypo.hrDots || [];
      section.setAttribute('style', 'text-align: center; margin: 28px 0; line-height: 10px; font-size: 0; display: block;');
      const dots = [
        `display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin: 0 5.5px; vertical-align: middle; background-color: ${c1}; border: 1px solid #d4ddd7; box-sizing: border-box;`,
        `display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin: 0 5.5px; vertical-align: middle; background-color: ${c2};`,
        `display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin: 0 5.5px; vertical-align: middle; background-color: ${c3};`
      ];
      dots.forEach((dotStyle) => {
        const dot = doc.createElement('span');
        dot.setAttribute('style', dotStyle);
        section.appendChild(dot);
      });
    } else {
      section.setAttribute('style', cleanCss(wechatTypo.hr || `
        border: none;
        border-top: 1px solid ${colors.border};
        margin: 24px 0;
        display: block;
      `));
    }
    hr.parentNode.replaceChild(section, hr);
  });

  // 4. Blockquotes
  const bqCustomBg = customStyles?.blockquote?.backgroundColor;
  const bqCustomBorder = customStyles?.blockquote?.borderLeftColor || customStyles?.blockquote?.borderColor;
  const bqCustomColor = customStyles?.blockquote?.color || customStyles?.blockquote?.textColor;

  const defaultBqStyle = `
    padding: 12px 20px;
    margin: 0 0 1.2em 0;
    background-color: ${bqCustomBg || colors.accentBg};
    border-left: 4px solid ${bqCustomBorder || colors.primary};
    color: ${bqCustomColor || colors.text};
    border-radius: 4px;
  `;
  let resolvedBqStyle = wechatTypo.blockquote ? wechatTypo.blockquote : defaultBqStyle;
  if (wechatTypo.blockquote && (bqCustomBg || bqCustomBorder || bqCustomColor)) {
    const bqOverrides = [
      bqCustomBg ? `background-color: ${bqCustomBg};` : '',
      bqCustomBorder ? `border-left-color: ${bqCustomBorder};` : '',
      bqCustomColor ? `color: ${bqCustomColor};` : ''
    ].filter(Boolean).join(' ');
    resolvedBqStyle = `${resolvedBqStyle}; ${bqOverrides}`;
  }
  styleEl('blockquote', resolvedBqStyle);

  let resolvedBqPStyle = wechatTypo.blockquoteP || `
    margin-top: 0px;
    margin-bottom: 0px;
    padding-top: 0px;
    padding-bottom: 0px;
    line-height: 1.6;
    color: ${bqCustomColor || colors.text};
  `;
  if (wechatTypo.blockquoteP && bqCustomColor) {
    resolvedBqPStyle = `${resolvedBqPStyle}; color: ${bqCustomColor};`;
  }
  styleEl('blockquote p', resolvedBqPStyle);

  // 5. Lists
  styleEl('ul', `
    margin: 0 0 1.2em 0;
    padding-left: 18px;
    list-style-type: disc;
  `);

  styleEl('ol', `
    margin: 0 0 1.2em 0;
    padding-left: 18px;
    list-style-type: decimal;
  `);

  styleEl('li', `
    margin-bottom: 0.5em;
    line-height: 1.8;
    color: ${colors.text};
    height: auto;
  `);

  // Preserve compact hierarchical list spacing inside `[TOC]` directories
  root.querySelectorAll('[data-doc-toc="true"] ul').forEach(tocUl => {
    let nestedDepth = 0;
    let parent = tocUl.parentElement;
    while (parent && !parent.hasAttribute('data-doc-toc')) {
      if (parent.tagName === 'UL') nestedDepth++;
      parent = parent.parentElement;
    }
    const listTypes = ['disc', 'circle', 'square'];
    const listStyle = listTypes[Math.min(nestedDepth, listTypes.length - 1)];
    const ulMargin = nestedDepth === 0 ? '0 0 1.2em 0' : '4px 0 2px 0';
    const padLeft = nestedDepth === 0 ? '20px' : '18px';
    tocUl.setAttribute('style', cleanCss(`margin: ${ulMargin}; padding-left: ${padLeft}; list-style-type: ${listStyle};`));
  });

  // Transform <li> children into <section> block wrappers to match mdnice structure
  // This ensures WeChat MP Editor's UEditor parser treats each list item as a unified block and NEVER breaks inline formatting tags on paste.
  root.querySelectorAll('li').forEach(li => {
    const isDocToc = Boolean(li.closest('[data-doc-toc="true"]'));
    const isFootnoteItem = Boolean(li.closest('[data-footnotes="true"]'));
    if (isDocToc) {
      li.setAttribute('style', cleanCss(`margin-bottom: 3px; line-height: 1.65; color: ${colors.text}; height: auto;`));
    } else if (isFootnoteItem) {
      li.setAttribute('style', cleanCss(`margin-bottom: 4px; line-height: 1.65; font-size: 13px; color: ${colors.muted}; height: auto;`));
    }

    // 1. Convert task list checkboxes
    const checkbox = li.querySelector('input[type="checkbox"]');
    if (checkbox) {
      const isChecked = checkbox.checked || checkbox.hasAttribute('checked');
      const iconSpan = doc.createElement('span');
      if (isChecked) {
        iconSpan.innerHTML = '☑ ';
        iconSpan.setAttribute('style', 'color: #2563eb; font-weight: bold; margin-right: 4px; display: inline;');
      } else {
        iconSpan.innerHTML = '☐ ';
        iconSpan.setAttribute('style', 'color: #94a3b8; font-weight: bold; margin-right: 4px; display: inline;');
      }
      checkbox.parentNode.replaceChild(iconSpan, checkbox);
      li.setAttribute('style', cleanCss(`
        list-style: none !important;
        margin-bottom: 0.5em;
        line-height: 1.8;
        color: ${colors.text};
      `));
    }

    // 2. Wrap non-sublist content inside <li> into a <section> block (matching mdnice)
    const isCompactList = isDocToc || isFootnoteItem;
    const defaultLiFontSize = customStyles?.li?.fontSize || (theme.id === 'raw-markdown' ? bodyFontSize : '16px');
    const liSectionStyle = cleanCss(`
      margin-top: ${isCompactList ? '2px' : '5px'};
      margin-bottom: ${isCompactList ? '2px' : '5px'};
      color: ${isFootnoteItem ? colors.muted : colors.text};
      font-size: ${isFootnoteItem ? '13px' : (isDocToc ? '15px' : defaultLiFontSize)};
      line-height: ${isCompactList ? '1.65em' : '1.8em'};
      letter-spacing: 0em;
      text-align: left;
      font-weight: normal;
    `);
    const childNodes = Array.from(li.childNodes);
    let inlineGroup = [];

    const flushGroup = () => {
      if (inlineGroup.length === 0) return;
      const hasContent = inlineGroup.some(n => {
        if (n.nodeType === 3) return n.nodeValue.trim().length > 0;
        return true;
      });
      if (!hasContent) {
        inlineGroup.forEach(n => {
          if (n.nodeType === 3 && n.nodeValue.trim().length === 0) n.remove();
        });
        inlineGroup = [];
        return;
      }

      if (inlineGroup.length === 1 && inlineGroup[0].nodeType === 1 && ['P', 'SECTION', 'DIV'].includes(inlineGroup[0].tagName)) {
        const block = inlineGroup[0];
        const section = doc.createElement('section');
        section.setAttribute('style', liSectionStyle);
        while (block.firstChild) section.appendChild(block.firstChild);
        block.parentNode.replaceChild(section, block);
      } else {
        const section = doc.createElement('section');
        section.setAttribute('style', liSectionStyle);
        inlineGroup[0].parentNode.insertBefore(section, inlineGroup[0]);
        inlineGroup.forEach(node => section.appendChild(node));
      }
      inlineGroup = [];
    };

    childNodes.forEach(node => {
      if (node.nodeType === 1 && ['UL', 'OL'].includes(node.tagName)) {
        flushGroup();
      } else {
        inlineGroup.push(node);
      }
    });
    flushGroup();
  });

  // 6. Links
  styleEl('a', wechatTypo.a || `
    color: ${colors.primary};
    text-decoration: none;
  `);

  // 7. Inline Codes (Strictly isolated: ONLY target inline <code>, never code inside <pre>)
  const inlineCodeColor = customStyles?.code?.color || colors.codeTextTheme || colors.codeText || '#bb2243';
  const inlineCodeBg = customStyles?.code?.backgroundColor || colors.codeBg || 'rgba(27, 31, 35, 0.05)';
  const inlineCodeRadius = customStyles?.code?.borderRadius || '4px';
  root.querySelectorAll('code').forEach(codeEl => {
    if (codeEl.closest('pre') || isMaterialEl(codeEl)) return;
    const existing = codeEl.getAttribute('style') || '';
    const inlineStyle = cleanCss(`
      font-family: "SF Mono", Consolas, Monaco, Menlo, monospace;
      font-size: 14px;
      color: ${inlineCodeColor};
      background-color: ${inlineCodeBg};
      padding: 2px 5px;
      border-radius: ${inlineCodeRadius};
      display: inline;
      word-break: break-word;
    `);
    codeEl.setAttribute('style', existing ? existing + '; ' + inlineStyle : inlineStyle);
  });

  // 8. Code Blocks (Strictly isolated: styled according to selected codeTheme, with resilient section wrapper for WeChat MP)
  const isMacStyle = theme.id === 'raw-markdown'
    ? (customStyles?.code?.macStyle === true)
    : (customStyles?.code?.macStyle !== false);
  const showCodeLang = customStyles?.code?.showLang === true;
  const codeFontSize = customStyles?.code?.fontSize || '13.5px';
  const codeLineHeight = customStyles?.code?.lineHeight || '1.7';
  const codeLetterSpacing = customStyles?.code?.letterSpacing || '0px';
  const codeFontFamily = customStyles?.code?.fontFamily || 'Consolas, Monaco, Menlo, "Courier New", Courier, monospace';

  // Strictly isolate code block background & text from inline code colors; Mac topbar matches code background seamlessly
  const codeBg = customStyles?.pre?.backgroundColor || codeStyles.bg || '#282c34';
  const codeText = customStyles?.pre?.color || codeStyles.text || '#abb2bf';
  const macBg = codeBg; // Keep 100% unified background color to eliminate visual seams
  const macText = codeStyles.macText || '#7f848e';

  root.querySelectorAll('pre').forEach(pre => {
    // Extract language name from code class or data-lang
    let langName = '';
    const codeTag = pre.querySelector('code');
    if (codeTag) {
      const match = codeTag.className.match(/(?:language|lang)-(\w+)/);
      if (match) {
        langName = match[1].toUpperCase();
      }
    }
    if (!langName && pre.getAttribute('data-lang')) {
      langName = (pre.getAttribute('data-lang') || '').toUpperCase();
    }
    if (langName === 'TEXT') {
      langName = '';
    }

    // 1. Outer section container - prevents WeChat UEditor from stripping code block styles
    const wrapper = doc.createElement('section');
    wrapper.className = 'code-snippet__fix custom';
    wrapper.setAttribute('data-code-block', 'true');
    wrapper.setAttribute('data-material', 'true');
    wrapper.setAttribute('data-tool', 'mdnice编辑器');
    wrapper.setAttribute('data-website', 'https://www.mdnice.com');
    wrapper.setAttribute('style', cleanCss(`
      margin-top: 16px;
      margin-bottom: 16px;
      margin-left: 0px;
      margin-right: 0px;
      padding-top: 0px;
      padding-bottom: 0px;
      padding-left: 0px;
      padding-right: 0px;
      border-radius: ${theme.id === 'raw-markdown' ? '6px' : '8px'};
      box-shadow: ${theme.id === 'raw-markdown' ? 'none' : '0 4px 16px rgba(0, 0, 0, 0.12), 0 1px 4px rgba(0, 0, 0, 0.06)'};
      border: 1px solid rgba(0, 0, 0, 0.08);
      background-color: ${codeBg};
      overflow: hidden;
      display: block;
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      text-align: left;
    `));

    // 2. Mac terminal 3-dots header
    if (isMacStyle) {
      const header = doc.createElement('section');
      header.setAttribute('style', cleanCss(`
        display: block;
        height: 28px;
        background-color: ${codeBg};
        padding: 0 14px;
        line-height: 28px;
        border-top-left-radius: 8px;
        border-top-right-radius: 8px;
        box-sizing: border-box;
        overflow: hidden;
        text-align: left;
      `));

      const langSpan = (showCodeLang && langName)
        ? `<span style="float: right; font-size: 10px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: ${macText}; text-transform: uppercase; letter-spacing: 0.05em; line-height: 28px;">${langName}</span>`
        : '';

      const macDotsSvg = `<svg xmlns="http://www.w3.org/2000/svg" style="display: inline-block; vertical-align: middle; width: 44px; height: 12px; min-width: 44px; min-height: 12px;" viewBox="0 0 44 12" width="44" height="12"><circle cx="6" cy="6" r="4.5" fill="#ff5f56"></circle><circle cx="20" cy="6" r="4.5" fill="#ffbd2e"></circle><circle cx="34" cy="6" r="4.5" fill="#27c93f"></circle></svg>`;

      header.innerHTML = `
        <section style="display: inline-block; vertical-align: middle; line-height: 0; font-size: 0; margin-top: -2px;">
          ${macDotsSvg}
        </section>
        ${langSpan}
      `;
      wrapper.appendChild(header);
    } else if (showCodeLang && langName) {
      // If not Mac style but showCodeLang is enabled, render a subtle top-right badge
      const header = doc.createElement('section');
      header.setAttribute('style', cleanCss(`
        display: block;
        height: 24px;
        background-color: ${codeBg};
        padding: 0 12px;
        line-height: 24px;
        border-top-left-radius: 8px;
        border-top-right-radius: 8px;
        box-sizing: border-box;
        overflow: hidden;
        text-align: right;
      `));
      header.innerHTML = `<span style="font-size: 10px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: ${macText}; text-transform: uppercase; letter-spacing: 0.05em;">${langName}</span>`;
      wrapper.appendChild(header);
    }

    // 3. Create clean pre element
    const preNew = doc.createElement('pre');
    preNew.className = 'custom';
    preNew.setAttribute('style', cleanCss(`
      margin: 0;
      padding: ${isMacStyle ? '4px 16px 14px 16px' : '14px 16px'};
      background-color: ${codeBg};
      border-radius: ${isMacStyle ? '0 0 8px 8px' : '8px'};
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      box-sizing: border-box;
      display: block;
      width: 100%;
      text-align: left;
      white-space: pre;
      word-wrap: normal;
    `));

    // 4. Create code element with highlight styles
    const codeTagNew = doc.createElement('code');
    codeTagNew.className = 'hljs';
    codeTagNew.setAttribute('style', cleanCss(`
      display: block;
      background: transparent;
      color: ${codeText};
      font-family: ${codeFontFamily};
      font-size: ${codeFontSize};
      line-height: ${codeLineHeight};
      letter-spacing: ${codeLetterSpacing};
      white-space: pre;
      word-break: normal;
      box-sizing: border-box;
      padding: 0;
      margin: 0;
      border-radius: 0;
    `));

    // Copy children from original code tag
    if (codeTag) {
      while (codeTag.firstChild) {
        codeTagNew.appendChild(codeTag.firstChild);
      }
    } else {
      while (pre.firstChild) {
        codeTagNew.appendChild(pre.firstChild);
      }
    }

    // 5. Transform text nodes: convert multi-spaces to non-breaking spaces (\u00a0) to preserve indentation in WeChat
    const processNode = (node) => {
      if (node.nodeType === 3) {
        const raw = node.nodeValue || '';
        // Replace leading/multiple spaces with non-breaking spaces
        node.nodeValue = raw.replace(/ {2,}/g, match => '\u00a0'.repeat(match.length));
      } else if (node.nodeType === 1) {
        Array.from(node.childNodes).forEach(child => processNode(child));
      }
    };
    Array.from(codeTagNew.childNodes).forEach(child => processNode(child));

    // 6. Inline highlight.js token syntax colors with explicit font inherit
    const styleSpan = (selectors, styleStr) => {
      selectors.forEach(sel => {
        try {
          codeTagNew.querySelectorAll(sel).forEach(el => {
            const existing = el.getAttribute('style') || '';
            el.setAttribute('style', cleanCss(`${existing}; ${styleStr}`));
          });
        } catch (e) { }
      });
    };

    styleSpan(['.hljs-keyword', '.hljs-selector-tag', '.hljs-tag', '.hljs-name'], `color: ${codeStyles.keyword || '#c678dd'}; font-weight: bold;`);
    styleSpan(['.hljs-string', '.hljs-regexp', '.hljs-addition', '.hljs-attribute', '.hljs-template-variable', '.hljs-symbol'], `color: ${codeStyles.string || '#98c379'};`);
    styleSpan(['.hljs-number', '.hljs-literal'], `color: ${codeStyles.number || codeStyles.literal || '#d19a66'};`);
    styleSpan(['.hljs-type', '.hljs-built_in', '.hljs-class', '.hljs-title.class_'], `color: ${codeStyles.builtIn || codeStyles.type || codeStyles.title || '#e6c07b'};`);
    styleSpan(['.hljs-title', '.hljs-function', '.hljs-section', '.hljs-title.function_'], `color: ${codeStyles.title || '#61aeee'};`);
    styleSpan(['.hljs-attr', '.hljs-property'], `color: ${codeStyles.attr || codeStyles.property || '#d19a66'};`);
    styleSpan(['.hljs-comment', '.hljs-quote', '.hljs-deletion', '.hljs-doctag'], `color: ${codeStyles.comment || '#7f848e'}; font-style: italic;`);
    styleSpan(['.hljs-meta', '.hljs-operator', '.hljs-punctuation'], `color: ${codeStyles.meta || codeStyles.operator || '#56b6c2'};`);
    styleSpan(['.hljs-variable', '.hljs-params', '.hljs-subst', '.hljs-variable.language_'], `color: ${codeStyles.variable || codeStyles.property || '#abb2bf'};`);
    styleSpan(['.hljs-bullet'], `color: ${codeStyles.string || '#98c379'};`);
    styleSpan(['.hljs-emphasis'], `font-style: italic;`);
    styleSpan(['.hljs-strong'], `font-weight: bold;`);

    // Ensure all span tags in code maintain baseline and font inheritance
    codeTagNew.querySelectorAll('span').forEach(span => {
      const s = span.getAttribute('style') || '';
      span.setAttribute('style', cleanCss(`${s}; font-family: inherit; font-size: inherit; line-height: inherit; display: inline;`));
    });

    preNew.appendChild(codeTagNew);
    wrapper.appendChild(preNew);

    if (pre.parentNode) {
      pre.parentNode.replaceChild(wrapper, pre);
    }
  });

  // 9. Tables (wrapped in overflow container with theme-specific table architecture)
  const tableVariant = wechatTypo.tableVariant || '';
  root.querySelectorAll('table').forEach(table => {
    if (isMaterialEl(table)) return;
    if (tableVariant === 'booktabs') {
      const ruleColor = wechatTypo.tableRuleColor || colors.text;
      const rowBorder = wechatTypo.tableRowBorder || colors.border;
      const headerBg = wechatTypo.tableHeaderBg || 'transparent';
      table.setAttribute('style', cleanCss(`
        border-collapse: collapse;
        width: 100%;
        margin: 0;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
        display: table;
        text-align: left;
        border-top: 2px solid ${ruleColor};
        border-bottom: 2px solid ${ruleColor};
        border-left: none;
        border-right: none;
      `));
      table.querySelectorAll('th').forEach(cell => {
        const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
        cell.setAttribute('style', cleanCss(`
          border: none;
          border-bottom: 1px solid ${ruleColor};
          padding: 10px 12px;
          min-width: 80px;
          text-align: ${align};
          background-color: ${headerBg};
          color: ${wechatTypo.tableHeaderColor || colors.text};
          font-weight: 700;
          letter-spacing: 0.04em;
        `));
      });
      const bodyRows = table.querySelectorAll('tbody tr');
      bodyRows.forEach((tr, rowIdx) => {
        const isLast = rowIdx === bodyRows.length - 1;
        tr.setAttribute('style', 'background-color: transparent;');
        tr.querySelectorAll('td').forEach(cell => {
          const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
          cell.setAttribute('style', cleanCss(`
            border: none;
            border-bottom: ${isLast ? 'none' : `1px solid ${rowBorder}`};
            padding: 9px 12px;
            min-width: 80px;
            text-align: ${align};
            background-color: transparent;
            color: ${colors.text};
            font-weight: normal;
          `));
        });
      });
    } else if (tableVariant === 'swiss-grid') {
      const headBg = wechatTypo.tableHeaderBg || '#111111';
      const headColor = wechatTypo.tableHeaderColor || '#ffffff';
      const cellBorder = wechatTypo.tableRowBorder || '#cbd5e1';
      const stripeBg = wechatTypo.tableStripeBg || '#f8fafc';
      table.setAttribute('style', cleanCss('border-collapse: collapse; width: 100%; margin: 0; font-size: 14px; font-variant-numeric: tabular-nums; display: table; text-align: left; border: 1.5px solid #111111;'));
      table.querySelectorAll('th').forEach(cell => {
        const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
        cell.setAttribute('style', cleanCss(`border: 1px solid #111111; padding: 10px 12px; min-width: 80px; text-align: ${align}; background-color: ${headBg}; color: ${headColor}; font-weight: 700;`));
      });
      table.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
        const rowBg = rowIdx % 2 === 1 ? stripeBg : '#ffffff';
        tr.setAttribute('style', `background-color: ${rowBg};`);
        tr.querySelectorAll('td').forEach(cell => {
          const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
          cell.setAttribute('style', cleanCss(`border: 1px solid ${cellBorder}; padding: 9px 12px; min-width: 80px; text-align: ${align}; background-color: ${rowBg}; color: #18181b;`));
        });
      });
    } else if (tableVariant === 'striped-soft' || tableVariant === 'salon-soft' || tableVariant === 'obsidian-gallery') {
      const isDarkTbl = tableVariant === 'obsidian-gallery';
      const headBg = wechatTypo.tableHeaderBg || (isDarkTbl ? '#1e1f24' : '#ebe6db');
      const headColor = wechatTypo.tableHeaderColor || (isDarkTbl ? '#e2c48f' : colors.text);
      const rowBorder = wechatTypo.tableRowBorder || (isDarkTbl ? '#2e2b25' : colors.border);
      const stripeBg = wechatTypo.tableStripeBg || 'transparent';
      const topRule = isDarkTbl ? '1.5px solid #cfa86e' : `1px solid ${rowBorder}`;
      table.setAttribute('style', cleanCss(`border-collapse: collapse; width: 100%; margin: 0; font-size: 14px; font-variant-numeric: tabular-nums; display: table; text-align: left; border-top: ${topRule}; border-bottom: ${topRule}; ${isDarkTbl ? 'background-color: #17181c;' : ''}`));
      table.querySelectorAll('th').forEach(cell => {
        const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
        cell.setAttribute('style', cleanCss(`border: none; border-bottom: 1px solid ${rowBorder}; padding: 10px 12px; min-width: 80px; text-align: ${align}; background-color: ${headBg}; color: ${headColor}; font-weight: 700;`));
      });
      table.querySelectorAll('tbody tr').forEach((tr, rowIdx) => {
        const rowBg = isDarkTbl ? '#17181c' : (rowIdx % 2 === 1 ? stripeBg : 'transparent');
        tr.setAttribute('style', `background-color: ${rowBg};`);
        tr.querySelectorAll('td').forEach(cell => {
          const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
          cell.setAttribute('style', cleanCss(`border: none; border-bottom: 1px solid ${rowBorder}; padding: 9px 12px; min-width: 80px; text-align: ${align}; background-color: ${rowBg}; color: ${isDarkTbl ? '#e6e0d5' : colors.text};`));
        });
      });
    } else {
      table.setAttribute('style', cleanCss(`
        border-collapse: collapse;
        width: 100%;
        margin: 0;
        font-size: 14px;
        display: table;
        text-align: left;
      `));

      // Cell explicit styling & alignment
      table.querySelectorAll('th, td').forEach(cell => {
        const align = cell.getAttribute('align') || cell.style.textAlign || 'left';
        const isHeader = cell.tagName.toLowerCase() === 'th';
        const cellBg = isHeader ? (colors.accentBg || colors.bgLight || '#f0f0f0') : 'inherit';
        cell.setAttribute('style', cleanCss(`
          border: 1px solid ${colors.border || '#e1e4e8'};
          padding: 8px 12px;
          min-width: 85px;
          text-align: ${align};
          background-color: ${cellBg};
          font-weight: ${isHeader ? 'bold' : 'normal'};
        `));
      });

      // Zebra striping on rows
      table.querySelectorAll('tbody tr').forEach((tr, i) => {
        const rowBg = (i % 2 === 1) ? 'rgba(0, 0, 0, 0.02)' : '#ffffff';
        tr.setAttribute('style', `background-color: ${rowBg};`);
      });
    }

    // Wrap in section.table-container for mobile horizontal scrolling in WeChat MP Editor
    table.setAttribute('data-tag', 'table');
    const parent = table.parentNode;
    if (parent && !parent.classList.contains('table-container')) {
      const container = doc.createElement('section');
      container.className = 'table-container';
      container.setAttribute('data-tool', 'EasyMD编辑器');
      container.setAttribute('data-tag', 'table');
      container.setAttribute('style', cleanCss('margin: 16px 0; padding: 0; overflow-x: auto; display: block;'));
      parent.replaceChild(container, table);
      container.appendChild(table);
    }
  });

  // 11. Handle LaTeX Math Formulas:
  //     - In live preview (`options?.isPreview`), preserve .math-block / .math-inline with data-latex for crisp local KaTeX vector rendering.
  //     - In export/copy (`!options?.isPreview`), convert formulas into high-resolution transparent PNG images via CodeCogs for WeChat compatibility.
  const isLivePreviewMode = options?.isPreview === true;
  const mathColor = theme.id === 'raw-markdown' ? colors.text : colors.primary;

  if (isLivePreviewMode) {
    root.querySelectorAll('.math-block, .math-inline').forEach(el => {
      const isBlock = el.classList.contains('math-block');
      let latexCode = (el.getAttribute('data-latex') || '').trim();
      if (!latexCode) {
        const text = (el.textContent || '').trim();
        if (isBlock && text.startsWith('$$') && text.endsWith('$$')) {
          latexCode = text.slice(2, -2).trim();
        } else if (!isBlock && text.startsWith('$') && text.endsWith('$')) {
          latexCode = text.slice(1, -1).trim();
        }
        if (latexCode) {
          el.setAttribute('data-latex', latexCode);
        }
      }
      if (isBlock) {
        el.setAttribute('style', cleanCss(`
          display: block;
          margin: 1.2em 0;
          text-align: center;
          overflow-x: auto;
          color: ${mathColor};
          letter-spacing: normal;
        `));
      } else {
        el.setAttribute('style', cleanCss(`
          display: inline-block;
          vertical-align: baseline;
          margin: 0 3px;
          color: ${mathColor};
          line-height: 1.2;
          letter-spacing: normal;
        `));
      }
    });
  } else {
    // Pass A: Process any unrendered math wrappers containing raw text ($...$ or $$...$$) or data-latex
    root.querySelectorAll('.math-block, .math-inline').forEach(el => {
      const isBlock = el.classList.contains('math-block');
      let latexCode = (el.getAttribute('data-latex') || '').trim();
      if (!latexCode) {
        const text = (el.textContent || '').trim();
        const hasDelimiters = isBlock
          ? text.startsWith('$$') && text.endsWith('$$')
          : text.startsWith('$') && text.endsWith('$');
        if (hasDelimiters) {
          latexCode = (isBlock ? text.slice(2, -2) : text.slice(1, -1)).trim();
        }
      }
      if (!latexCode) return;

      const imageUrl = buildWeChatMathImageUrl(latexCode, { isBlock, color: mathColor });
      const img = doc.createElement('img');
      img.src = imageUrl;
      img.alt = latexCode;
      img.setAttribute('class', isBlock ? 'math-block-img' : 'math-inline-img');
      img.setAttribute('data-katex', isBlock ? 'block' : 'inline');

      if (isBlock) {
        img.setAttribute('style', cleanCss(`
          display: block !important;
          margin: 20px auto !important;
          max-width: 100% !important;
          height: auto !important;
        `));
      } else {
        img.setAttribute('style', cleanCss(`
          display: inline-block !important;
          vertical-align: middle !important;
          margin: 0 3px !important;
          height: 1.15em !important;
          width: auto !important;
          max-width: 100% !important;
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        `));
      }
      if (el.parentNode) {
        el.parentNode.replaceChild(img, el);
      }
    });

    // Pass B: Process already rendered KaTeX elements
    root.querySelectorAll('.katex').forEach(katexEl => {
      const latexAttr = katexEl.closest('[data-latex]')?.getAttribute('data-latex');
      const annotation = katexEl.querySelector('annotation');
      const latexCode = (latexAttr || annotation?.textContent || '').trim();
      if (!latexCode) return;

      const isBlock = Boolean(
        katexEl.closest('.math-block') ||
        katexEl.classList.contains('katex-display') ||
        katexEl.closest('.katex-display')
      );

      const imageUrl = buildWeChatMathImageUrl(latexCode, { isBlock, color: mathColor });
      const img = doc.createElement('img');
      img.src = imageUrl;
      img.alt = latexCode;
      img.setAttribute('class', isBlock ? 'math-block-img' : 'math-inline-img');
      img.setAttribute('data-katex', isBlock ? 'block' : 'inline');

      if (isBlock) {
        img.setAttribute('style', cleanCss(`
          display: block !important;
          margin: 20px auto !important;
          max-width: 100% !important;
          height: auto !important;
        `));

        const parentMathBlock = katexEl.closest('.math-block');
        if (parentMathBlock && parentMathBlock.parentNode) {
          parentMathBlock.parentNode.replaceChild(img, parentMathBlock);
        } else if (katexEl.parentNode) {
          katexEl.parentNode.replaceChild(img, katexEl);
        }
      } else {
        img.setAttribute('style', cleanCss(`
          display: inline-block !important;
          vertical-align: middle !important;
          margin: 0 3px !important;
          height: 1.15em !important;
          width: auto !important;
          max-width: 100% !important;
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        `));
        const parentMathInline = katexEl.closest('.math-inline');
        if (parentMathInline && parentMathInline.parentNode) {
          parentMathInline.parentNode.replaceChild(img, parentMathInline);
        } else if (katexEl.parentNode) {
          katexEl.parentNode.replaceChild(img, katexEl);
        }
      }
    });
  }

  // 12. Convert Mermaid Diagrams to Inline Vector SVGs for WeChat MP ONLY during export/copy (never in live preview!)
  if (!isLivePreviewMode) {
    const liveMermaids = typeof document !== 'undefined'
      ? Array.from(document.querySelectorAll('.preview-body .mermaid, .wechat-body .mermaid, .mermaid'))
      : [];

    root.querySelectorAll('.mermaid').forEach((mNode, idx) => {
      let svgEl = mNode.querySelector('svg');
      if (!svgEl && liveMermaids.length > 0) {
        const origCode = mNode.getAttribute('data-original-code');
        const matchedLive = origCode
          ? liveMermaids.find(el => el.getAttribute('data-original-code') === origCode && el.querySelector('svg'))
          : null;
        if (matchedLive) {
          svgEl = matchedLive.querySelector('svg');
        } else if (liveMermaids[idx]) {
          svgEl = liveMermaids[idx].querySelector('svg');
        }
      }

      if (svgEl) {
        const clonedSvg = svgEl.cloneNode(true);
        clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

        // Inline computed visual styles from the live SVG onto cloned SVG elements so WeChat preserves colors when <style> is stripped
        const origNodes = svgEl.querySelectorAll('*');
        const cloneNodes = clonedSvg.querySelectorAll('*');
        const svgProps = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-family', 'font-weight', 'text-anchor'];
        for (let i = 0; i < origNodes.length; i++) {
          const orig = origNodes[i];
          const clone = cloneNodes[i];
          if (!orig || !clone || typeof window === 'undefined' || !window.getComputedStyle) continue;
          try {
            const cs = window.getComputedStyle(orig);
            const inlineParts = [];
            for (const prop of svgProps) {
              const val = cs.getPropertyValue(prop);
              if (val && val !== 'none' && val !== 'normal' && val !== '0px') {
                inlineParts.push(`${prop}: ${val}`);
              } else if ((prop === 'fill' || prop === 'stroke') && val === 'none') {
                inlineParts.push(`${prop}: none`);
              }
            }
            if (inlineParts.length > 0) {
              const existing = clone.getAttribute('style') || '';
              clone.setAttribute('style', existing ? `${existing}; ${inlineParts.join('; ')}` : inlineParts.join('; '));
            }
          } catch (e) { }
        }

        // Remove <style> tags inside SVG because WeChat sanitizer strips or dumps their text
        clonedSvg.querySelectorAll('style').forEach(s => s.remove());

        // Convert any <foreignObject> labels to native SVG <text> (preserving line breaks) so WeChat never drops HTML-in-SVG labels
        clonedSvg.querySelectorAll('foreignObject').forEach(fo => {
          const rawHtml = fo.innerHTML || '';
          const normalizedLines = rawHtml
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(?:p|div|li|h[1-6])>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(Boolean);
          const lines = normalizedLines.length > 0 ? normalizedLines : [(fo.textContent || '').trim()].filter(Boolean);
          const w = parseFloat(fo.getAttribute('width') || '0') || 0;
          const h = parseFloat(fo.getAttribute('height') || '0') || 0;
          const x = (parseFloat(fo.getAttribute('x') || '0') || 0) + w / 2;
          const baseY = (parseFloat(fo.getAttribute('y') || '0') || 0) + h / 2;
          const textNode = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
          textNode.setAttribute('x', String(x));
          textNode.setAttribute('text-anchor', 'middle');
          textNode.setAttribute('fill', '#1e293b');
          textNode.setAttribute('font-size', '13px');
          textNode.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif');
          if (lines.length <= 1) {
            textNode.setAttribute('y', String(baseY + 4));
            textNode.textContent = lines[0] || '';
          } else {
            const lineHeight = 16;
            const startY = baseY - ((lines.length - 1) * lineHeight) / 2 + 4;
            textNode.setAttribute('y', String(startY));
            lines.forEach((lineText, lineIdx) => {
              const tspan = doc.createElementNS('http://www.w3.org/2000/svg', 'tspan');
              tspan.setAttribute('x', String(x));
              if (lineIdx > 0) tspan.setAttribute('dy', String(lineHeight));
              tspan.textContent = lineText;
              textNode.appendChild(tspan);
            });
          }
          if (fo.parentNode) {
            fo.parentNode.replaceChild(textNode, fo);
          }
        });

        clonedSvg.setAttribute('style', cleanCss(`
          max-width: 100% !important;
          height: auto !important;
          display: inline-block !important;
          margin: 0 auto !important;
        `));

        const wrapper = doc.createElement('section');
        wrapper.setAttribute('data-material', 'true');
        wrapper.setAttribute('style', cleanCss(`
          margin: 18px auto;
          padding: 12px 8px;
          text-align: center;
          overflow-x: auto;
          max-width: 100%;
          display: block;
          box-sizing: border-box;
        `));
        wrapper.appendChild(clonedSvg);
        mNode.parentNode.replaceChild(wrapper, mNode);
      }
    });
  }

  // 13. Images styling (Differentiate inline math images from regular images)
  root.querySelectorAll('img').forEach(img => {
    const isInlineMath = img.classList.contains('math-inline-img') || img.getAttribute('data-katex') === 'inline';
    if (isInlineMath) {
      img.setAttribute('style', cleanCss(`
        display: inline-block !important;
        vertical-align: middle !important;
        margin: 0 3px !important;
        height: 1.15em !important;
        width: auto !important;
        max-width: 100% !important;
        border: none !important;
        box-shadow: none !important;
        background: transparent !important;
      `));
    } else if (!isMaterialEl(img)) {
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');

      const src = img.getAttribute('src') || '';
      if (options?.isExport) {
        // Export/Copy mode: Strip OSS process parameters so platforms fetch pristine images
        if (src.includes('x-oss-process')) {
          img.setAttribute('src', stripOssProcessParam(src));
        }
      } else {
        // Preview mode: Accelerate Aliyun OSS large images via WebP (1200px width)
        if (src && !src.includes('x-oss-process')) {
          const isOss = src.includes('.aliyuncs.com') || src.includes('oss-cn-') || src.includes('oss-ap-') || src.includes('oss-us-');
          if (isOss) {
            const delimiter = src.includes('?') ? '&' : '?';
            img.setAttribute('src', `${src}${delimiter}x-oss-process=image/resize,w_1200/format,webp`);
          }
        }
      }

      const { widthRule, heightRule } = getWechatImgDimensionsCss(img);
      const isRawTheme = theme.id === 'raw-markdown';
      img.setAttribute('style', cleanCss(`
        ${widthRule}
        max-width: 100% !important;
        ${heightRule}
        display: block !important;
        margin: 16px auto !important;
        border-radius: ${isRawTheme ? '0px' : '8px'};
        box-shadow: ${isRawTheme ? 'none' : '0 4px 12px rgba(0,0,0,0.06)'};
      `));
    }
  });

  convertImageContainersAndMargins(root, colors);

  // 14. Extended Markdown elements (containers, definition lists, ruby pinyin, abbreviations, footnotes, details)
  const calloutMatId = customStyles?.callout?.materialTemplateId || themeStyles?.callout?.materialTemplateId;
  const calloutTemplate = calloutMatId && calloutMatId !== 'none' ? calloutTemplatesMap[calloutMatId] : null;
  root.querySelectorAll('section[data-container]').forEach(el => {
    const type = el.getAttribute('data-container');
    const titleText = el.getAttribute('data-container-title') || '';
    if (calloutTemplate && typeof calloutTemplate.render === 'function') {
      const normalizedTplBody = normalizeCalloutBodyHtml(doc, el.innerHTML, null);
      const matHtml = calloutTemplate.render(normalizedTplBody, titleText);
      if (matHtml) {
        const temp = doc.createElement('div');
        temp.innerHTML = sanitizeWeChatHtml(matHtml);
        const cardNode = temp.firstElementChild;
        if (cardNode) {
          cardNode.setAttribute('data-material', 'true');
          cardNode.setAttribute('data-tag', 'callout');
          el.parentNode.replaceChild(cardNode, el);
          return;
        }
      }
    }
    const card = buildCalloutCardElement(doc, type, titleText, el.innerHTML);
    el.parentNode.replaceChild(card, el);
  });

  root.querySelectorAll('dl').forEach(dl => {
    if (isMaterialEl(dl)) return;
    const dlSection = doc.createElement('section');
    dlSection.setAttribute('data-definition-list', 'true');
    dlSection.setAttribute('style', cleanCss('margin: 14px 0; display: block;'));
    Array.from(dl.children).forEach(child => {
      const tag = child.tagName?.toLowerCase();
      const row = doc.createElement('section');
      if (tag === 'dt') {
        row.setAttribute('style', cleanCss(`font-weight: 700; color: ${colors.text}; margin: 10px 0 4px 0; font-size: ${bodyFontSize}; line-height: 1.6;`));
      } else {
        row.setAttribute('style', cleanCss(`color: ${colors.muted}; margin: 0 0 8px 0; padding-left: 14px; border-left: 2px solid ${colors.border}; font-size: 15px; line-height: 1.7;`));
      }
      row.innerHTML = child.innerHTML;
      dlSection.appendChild(row);
    });
    dl.parentNode.replaceChild(dlSection, dl);
  });

  root.querySelectorAll('ruby').forEach(ruby => {
    ruby.setAttribute('style', cleanCss(`ruby-align: center; margin: 0 1px;`));
    ruby.querySelectorAll('rt').forEach(rt => {
      rt.setAttribute('style', cleanCss(`font-size: 0.68em; color: ${colors.muted}; font-weight: normal; line-height: 1.2;`));
    });
    ruby.querySelectorAll('rp').forEach(rp => {
      rp.setAttribute('style', 'display: none;');
    });
  });

  root.querySelectorAll('abbr').forEach(abbr => {
    const abbrStyle = cleanCss(`border-bottom: 1px dotted ${colors.muted}; text-decoration: none; cursor: help;`);
    if (options?.isExport) {
      const span = doc.createElement('span');
      span.setAttribute('style', cleanCss(`border-bottom: 1px dotted ${colors.muted};`));
      span.textContent = abbr.textContent;
      abbr.parentNode.replaceChild(span, abbr);
    } else {
      abbr.setAttribute('style', abbrStyle);
    }
  });

  root.querySelectorAll('[data-footnotes="true"]').forEach(fnBox => {
    fnBox.setAttribute('style', cleanCss(`margin: 28px 0 14px; padding-top: 12px; border-top: 1px dashed ${colors.border || '#e2e8f0'}; display: block;`));
    const ol = fnBox.querySelector('ol');
    if (ol) {
      ol.setAttribute('style', cleanCss(`margin: 0; padding-left: 18px; color: ${colors.muted}; font-size: 13px; line-height: 1.65; list-style-type: decimal;`));
    }
    if (options?.isExport) {
      fnBox.querySelectorAll('.footnote-backref').forEach(back => back.remove());
    }
  });

  if (options?.isExport) {
    root.querySelectorAll('sup.footnote-ref a').forEach(fnLink => {
      const span = doc.createElement('span');
      span.setAttribute('style', cleanCss(`color: ${colors.primary}; font-weight: 700; text-decoration: none;`));
      span.textContent = fnLink.textContent;
      fnLink.parentNode.replaceChild(span, fnLink);
    });

    // WeChat MP strips interactive <details>/<summary>; expand into static readable cards on export
    root.querySelectorAll('details').forEach(details => {
      const summaryEl = details.querySelector('summary');
      const summaryHtml = summaryEl ? summaryEl.innerHTML.trim() : '详细信息';
      if (summaryEl) summaryEl.remove();
      const bodyHtml = details.innerHTML.trim();
      const card = doc.createElement('section');
      card.setAttribute('data-material', 'true');
      card.setAttribute('style', cleanCss(`margin: 16px 0; padding: 14px 16px; background: #f8fafc; border: 1px solid ${colors.border || '#e2e8f0'}; border-radius: 8px; box-sizing: border-box;`));
      card.innerHTML = `<section style="font-size: 14px; font-weight: 700; color: ${colors.text}; margin-bottom: 6px;">▸ ${summaryHtml}</section><section style="font-size: 14px; color: ${colors.muted}; line-height: 1.7;">${bodyHtml}</section>`;
      details.parentNode.replaceChild(card, details);
    });
  }

  // Downgrade external hyperlinks to satisfy WeChat MP editor link policies by replacing them with <span> + auto-generating reference footnotes
  const externalRefs = [];
  const externalRefMap = new Map();
  root.querySelectorAll('a').forEach(a => {
    if (isMaterialEl(a)) return;
    const href = (a.getAttribute('href') || '').trim();
    if (a.closest('[data-doc-toc="true"]') || a.closest('sup.footnote-ref') || a.closest('.footnote-backref') || a.classList.contains('footnote-backref')) {
      a.setAttribute('style', cleanCss(`color: ${colors.primary}; text-decoration: none;`));
      return;
    }
    if (href.startsWith('#')) return;
    if (theme.id === 'raw-markdown' && !options?.isExport) {
      a.setAttribute('style', cleanCss(`color: ${colors.primary}; text-decoration: none;`));
      return;
    }
    const isWeChatDomain = href.includes('mp.weixin.qq.com') || href.startsWith('weixin://');
    if (!isWeChatDomain) {
      const span = doc.createElement('span');
      for (let i = 0; i < a.attributes.length; i++) {
        const attr = a.attributes[i];
        if (attr.name !== 'href' && attr.name !== 'target' && attr.name !== 'rel') {
          span.setAttribute(attr.name, attr.value);
        }
      }
      const existingStyle = span.getAttribute('style') || '';
      span.setAttribute('style', cleanCss(`${existingStyle}; border-bottom: 1px dashed ${colors.primary}; padding-bottom: 1px;`));
      const linkText = (a.textContent || '').trim();
      while (a.firstChild) {
        span.appendChild(a.firstChild);
      }

      if ((href.startsWith('http://') || href.startsWith('https://')) && linkText && linkText !== href) {
        let refIndex = externalRefMap.get(href);
        if (!refIndex) {
          externalRefs.push({ title: linkText, url: href });
          refIndex = externalRefs.length;
          externalRefMap.set(href, refIndex);
        }
        const sup = doc.createElement('sup');
        sup.setAttribute('style', `font-size: 11px; color: ${colors.primary}; font-weight: bold; margin-left: 2px; line-height: 0;`);
        sup.textContent = `[${refIndex}]`;
        span.appendChild(sup);
      }

      a.parentNode.replaceChild(span, a);
    }
  });

  if (externalRefs.length > 0 && customStyles?.globalWidgets?.disableLinkFootnotes !== true) {
    const refSection = doc.createElement('section');
    refSection.setAttribute('data-material', 'true');
    refSection.setAttribute('style', cleanCss(`
      margin: 28px 0 16px;
      padding-top: 14px;
      border-top: 1px dashed ${colors.border || '#e2e8f0'};
      display: block;
    `));
    const itemsHtml = externalRefs.map((item, idx) =>
      `<section style="font-size: 12px; color: ${colors.muted || '#64748b'}; line-height: 1.75; margin-bottom: 4px; word-break: break-all;"><span style="color: ${colors.primary}; font-weight: 700; margin-right: 4px;">[${idx + 1}]</span><span>${item.title}：</span><span style="font-family: monospace;">${item.url}</span></section>`
    ).join('');
    refSection.innerHTML = `<section style="font-size: 13px; font-weight: 700; color: ${colors.text || '#334155'}; margin-bottom: 8px;">参考链接</section>${itemsHtml}`;
    root.appendChild(refSection);
  }

  // Apply custom CSS source rules (e.g. #nice code, xiaofu code, h1) written in Theme Customizer
  applyCustomCssRules(root, customCss);

  // Stamp sequential content-image indices and apply per-image style overrides
  const docImageOverrides = normalizeDocImageOverrides(options?.imageOverrides || customStyles?.imageOverrides);
  let contentImgIndex = 0;
  root.querySelectorAll('img').forEach(img => {
    if (isMaterialEl(img)) return;
    if (
      img.classList.contains('math-inline-img') ||
      img.classList.contains('math-block-img') ||
      img.getAttribute('data-katex') === 'inline' ||
      img.getAttribute('data-katex') === 'block'
    ) {
      return;
    }
    const idx = contentImgIndex++;
    if (!options?.isExport) {
      img.setAttribute('data-easymd-img-index', String(idx));
    }
    const override = docImageOverrides[String(idx)];
    if (override) {
      const nextStyle = applySingleImageOverrideToStyleString(img.getAttribute('style') || '', override);
      img.setAttribute('style', cleanCss(nextStyle));
      const captionAlign = resolveCaptionAlignForMargin(override.margin);
      if (captionAlign) {
        const container = img.closest('[data-role="image-container"]');
        const caption = container?.querySelector('.img-caption');
        if (caption) {
          const capStyle = (caption.getAttribute('style') || '').replace(/text-align\s*:\s*[^;]+;?/gi, '');
          caption.setAttribute('style', cleanCss(`${capStyle}; text-align: ${captionAlign} !important;`));
        }
      }
    }
  });

  // Convert inline non-standard tags (mark, del, kbd, sub, sup, code, u, ins) & li p to <span> for WeChat
  convertNonStandardInlineTagsToSpans(root, options, customStyles);

  // Insert Global Header and Footer Widgets if configured in customStyles or themeStyles
  const mergedGlobalWidgets = {
    ...(themeStyles?.globalWidgets || {}),
    ...(customStyles?.globalWidgets || {})
  };
  const headerWidgetId = mergedGlobalWidgets.headerWidgetId;
  if (headerWidgetId && headerWidgetId !== 'none' && headerWidgetTemplatesMap[headerWidgetId]) {
    const tmpl = headerWidgetTemplatesMap[headerWidgetId];
    const headerHtml = tmpl.render
      ? tmpl.render(mapGlobalWidgetsToHeaderRenderOptions(mergedGlobalWidgets))
      : '';
    if (headerHtml) {
      const temp = doc.createElement('div');
      temp.innerHTML = headerHtml;
      if (temp.firstElementChild) {
        temp.firstElementChild.setAttribute('data-material', 'true');
        temp.firstElementChild.setAttribute('data-widget-slot', 'header');
        root.insertBefore(temp.firstElementChild, root.firstChild);
      }
    }
  }

  const footerWidgetId = mergedGlobalWidgets.footerWidgetId;
  if (footerWidgetId && footerWidgetId !== 'none' && footerWidgetTemplatesMap[footerWidgetId]) {
    const tmpl = footerWidgetTemplatesMap[footerWidgetId];
    const footerHtml = tmpl.render
      ? tmpl.render(mapGlobalWidgetsToFooterRenderOptions(mergedGlobalWidgets))
      : '';
    if (footerHtml) {
      const temp = doc.createElement('div');
      temp.innerHTML = footerHtml;
      if (temp.firstElementChild) {
        temp.firstElementChild.setAttribute('data-material', 'true');
        temp.firstElementChild.setAttribute('data-widget-slot', 'footer');
        root.appendChild(temp.firstElementChild);
      }
    }
  }

  // Remove top margin on first element inside article body to prevent massive blank header gap
  if (root.firstElementChild) {
    const removeTopMargin = (el) => {
      if (!el) return;
      const existingStyle = el.getAttribute('style') || '';
      let cleaned = existingStyle.replace(/margin-top\s*:\s*[^;]+;?/gi, '').trim();
      if (cleaned && !cleaned.endsWith(';')) cleaned += ';';
      el.setAttribute('style', cleanCss(cleaned + ' margin-top: 0 !important;'));
    };
    removeTopMargin(root.firstElementChild);
    if (!isMaterialEl(root.firstElementChild) && root.firstElementChild.firstElementChild) {
      removeTopMargin(root.firstElementChild.firstElementChild);
    }
  }

  root.setAttribute('id', 'nice');
  root.setAttribute('data-tool', 'EasyMD编辑器');
  root.setAttribute('data-website', 'https://github.com/chengxy-nds/nice-md');

  // Resolve all CSS variables (var(--...)) into explicit color values so WeChat MP UEditor never strips styles
  resolveAllCssVariables(root, themeStyles);

  // When exporting or copying, ensure all image URLs are clean of OSS processing parameters
  if (options?.isExport) {
    root.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src');
      if (src && src.includes('x-oss-process')) {
        img.setAttribute('src', stripOssProcessParam(src));
      }
    });
  }

  let finalHtml = root.outerHTML;
  // Clean all whitespace (spaces/tabs/newlines) between list tags so WeChat's parser doesn't create empty list items
  finalHtml = finalHtml.replace(/(<\/li>|<\/ol>|<\/ul>|<ol[^>]*>|<ul[^>]*>)\s+(<li>|<ol[^>]*>|<ul[^>]*>|<\/ol>|<\/ul>)/gi, '$1$2');
  finalHtml = finalHtml.replace(/(<\/li>|<\/ol>|<\/ul>|<ol[^>]*>|<ul[^>]*>)\s+(<li>|<ol[^>]*>|<ul[^>]*>|<\/ol>|<\/ul>)/gi, '$1$2');

  // Item 5: sanitize the compiled HTML before it reaches any sink — the
  // preview's v-html, the export containers' innerHTML, or the clipboard.
  // DOMPurify's defaults preserve everything this compiler emits (inline
  // style attributes, <section> wrappers, data-* attributes); see
  // utils/sanitizeHtml.js for the full rationale.
  return sanitizeWeChatHtml(finalHtml);
}


/**
 * Clean empty list items from raw HTML compiled from Markdown.
 */
export function cleanEmptyListItems(html) {
  if (!html) return '';
  const hasListItems = html.includes('<li') || html.includes('<LI');
  const hasGithubAlert = html.includes('[!');
  if (!hasListItems && !hasGithubAlert) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  if (hasListItems) {
    doc.querySelectorAll('li').forEach(li => {
      const text = li.textContent.replace(/[\u200B-\u200D\uFEFF\u00A0\s]/g, '');
      const hasMedia = li.querySelector('img, iframe, code, pre, svg, video, audio, canvas') !== null;
      if (text === '' && !hasMedia) {
        li.remove();
      }
    });
  }

  // Transform GitHub-style Alerts (> [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION]) into WeChat-ready Callout Cards
  if (hasGithubAlert) {
    doc.querySelectorAll('blockquote').forEach(bq => {
      const firstP = bq.querySelector('p');
      if (!firstP) return;
      const rawHtml = firstP.innerHTML.trim();
      const match = rawHtml.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:<br\s*\/?>|\s*\n|\s+)?([\s\S]*)$/i);
      if (!match) return;

      const type = match[1].toLowerCase();
      const cfg = CONTAINER_CONFIGS[type];
      if (!cfg) return;

      const remainderHtml = (match[2] || '').trim();
      if (remainderHtml) {
        firstP.innerHTML = remainderHtml;
      } else {
        firstP.remove();
      }

      const card = buildCalloutCardElement(doc, type, cfg.label, bq.innerHTML.trim());
      bq.parentNode.replaceChild(card, bq);
    });
  }

  return doc.body.innerHTML;
}

// ── WYSIWYG: capture live preview DOM → inline-styled WeChat HTML ─────────

const STYLE_PROPS = [
  // Text & font
  'font-size', 'font-family', 'font-weight', 'font-style',
  'color', 'line-height', 'letter-spacing', 'text-align',
  'text-decoration', 'text-decoration-line', 'text-decoration-color',
  'word-break', 'overflow-wrap', 'word-wrap', 'white-space',
  'text-indent', 'text-transform', 'font-variant',
  // Box model
  'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
  'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
  // Background
  'background-color', 'background-image', 'background-size',
  'background-position', 'background-repeat', 'background-origin',
  'background-clip', 'background-attachment',
  // Borders — shorthands first (useful in Chrome), then every longhand for Firefox/Safari
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left',
  'border-top-width', 'border-top-style', 'border-top-color',
  'border-right-width', 'border-right-style', 'border-right-color',
  'border-bottom-width', 'border-bottom-style', 'border-bottom-color',
  'border-left-width', 'border-left-style', 'border-left-color',
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-left-radius', 'border-bottom-right-radius',
  'border-collapse', 'border-spacing',
  // Visual
  'box-shadow', 'text-shadow', 'opacity',
  'outline', 'outline-offset',
  // Layout & flow
  'display', 'vertical-align',
  'width', 'min-width', 'max-width',
  'height', 'min-height', 'max-height',
  'overflow', 'overflow-x', 'overflow-y',
  'box-sizing',
  // Positioning
  'position', 'top', 'right', 'bottom', 'left', 'z-index',
  'float', 'clear',
  // Flex / Grid (for preview layouts that use them)
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink',
  'justify-content', 'align-items', 'align-content', 'align-self',
  'gap', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows',
  // List
  'list-style-type', 'list-style-position',
  // Table
  'table-layout',
  // Misc
  'object-fit', 'object-position',
  'visibility',
  'cursor',
  'pointer-events',
  'user-select',
];

function cleanCssInline(css) {
  return css.replace(/\s+/g, ' ').trim();
}

/**
 * Read computed styles from a live DOM element and apply as inline styles
 * to a clone element. This guarantees WYSIWYG.
 *
 * We skip default/meaningless values aggressively so the output doesn't
 * bloat — WeChat has a practical size limit for pasted HTML.
 */
function inlineComputedStyle(liveEl, cloneEl) {
  const cs = window.getComputedStyle(liveEl);
  const props = [];
  for (const prop of STYLE_PROPS) {
    const val = cs.getPropertyValue(prop);
    // Skip empty / default keyword values
    if (!val || val === 'normal' || val === 'none' || val === 'auto') continue;
    // Skip transparent / fully-transparent colors
    if (val === 'rgba(0, 0, 0, 0)' || val === 'transparent') continue;
    // Skip zero margins and paddings
    if (val === '0px' && /^(margin|padding)/.test(prop)) continue;
    // Skip zero-width borders and outlines
    if (val === '0px' && /^(border|outline)-.*width/.test(prop)) continue;
    // Skip "separate" border-collapse (the browser default)
    if (val === 'separate' && prop === 'border-collapse') continue;
    // Skip static position (default)
    if (val === 'static' && prop === 'position') continue;
    // Skip visible overflow/visibility (defaults)
    if (val === 'visible' && /^(overflow|visibility)/.test(prop)) continue;
    // Skip baseline vertical-align (default)
    if (val === 'baseline' && prop === 'vertical-align') continue;
    // Skip default cursor
    if (val === 'auto' && prop === 'cursor') continue;
    // Skip "inline" display for spans (the default) and "block" for divs
    // to reduce bloat — but keep for other elements
    if (val === 'inline' && prop === 'display') continue;
    // Skip "0s" transitions
    if (val === '0s' && /transition/.test(prop)) continue;

    // Skip fixed box sizing and positioning props on inline text elements to avoid text collision in WeChat
    const isTextTag = /^(SPAN|P|LI|CODE|STRONG|EM|MARK|KBD|A|DEL|S|INS|SUB|SUP|H1|H2|H3|H4|H5|H6)$/i.test(cloneEl.tagName);
    if (isTextTag) {
      if (/^(width|height|min-width|max-width|min-height|max-height|position|top|right|bottom|left|float|z-index)/.test(prop)) continue;
    }

    props.push(prop + ': ' + val);
  }

  // ── img fallbacks (essential for WeChat) ──
  if (cloneEl.tagName === 'IMG') {
    const isInlineFormulaImg =
      cloneEl.classList?.contains('math-inline-img') ||
      cloneEl.getAttribute('data-katex') === 'inline';
    if (isInlineFormulaImg) {
      props.push('display: inline-block !important');
      props.push('vertical-align: middle !important');
      props.push('margin: 0 2px !important');
      props.push('max-width: 100% !important');
    } else {
      if (!props.some(p => p.startsWith('max-width'))) props.push('max-width: 100% !important');
      if (!props.some(p => p.startsWith('display'))) props.push('display: block !important');
      if (!props.some(p => p.startsWith('height') || p.startsWith('max-height')))
        props.push('height: auto !important');
      props.push('margin: 0 auto !important');
      props.push('margin-top: 16px !important');
      props.push('margin-bottom: 16px !important');
    }
  }

  // Preserve existing inline style (e.g. from hljs syntax spans, mermaid diagrams)
  const existing = cloneEl.getAttribute('style');
  if (existing) {
    // Resolve any remaining var() expressions because WeChat MP Editor ignores styles with var()
    const resolvedExisting = existing.replace(/var\(--([^,\s)]+)(?:,\s*([^)]+))?\)/g, (m, varName, fallback) => {
      return fallback ? fallback.trim() : '#5f6caf';
    });
    props.push(resolvedExisting);
  }

  cloneEl.setAttribute('style', cleanCssInline(props.join('; ')));
}

/**
 * Convert image wrappers (<p> or <figure>) to <section> and apply explicit 
 * top/bottom margins and center alignment so WeChat MP Editor never strips image margins.
 */
function convertImageContainersAndMargins(root, colors = {}) {
  const doc = root.ownerDocument || document;
  const mutedColor = colors.muted || '#7f7f7f';

  root.querySelectorAll('img').forEach(img => {
    // Skip material templates
    if (isMaterialEl(img)) return;

    // Skip inline math formula images
    if (img.classList.contains('math-inline-img') || img.getAttribute('data-katex') === 'inline') return;

    const isBlockMath = img.classList.contains('math-block-img') || img.getAttribute('data-katex') === 'block';

    // Ensure img itself has explicit block & margin inline styles
    const existingStyle = img.getAttribute('style') || '';
    const cleanExisting = existingStyle
      .replace(/margin-[^;]+;?/gi, '')
      .replace(/margin:[^;]+;?/gi, '')
      .replace(/display:[^;]+;?/gi, '')
      .replace(/max-width:[^;]+;?/gi, '');

    const { widthRule, heightRule } = getWechatImgDimensionsCss(img);
    const imgStyle = `
      display: block !important;
      ${widthRule}
      max-width: 100% !important;
      ${heightRule}
      margin: 0 auto !important;
      margin-top: 12px !important;
      margin-bottom: 12px !important;
      border-radius: ${isBlockMath ? '0px' : '8px'};
      box-shadow: ${isBlockMath ? 'none' : '0 4px 12px rgba(0,0,0,0.06)'};
    `;
    img.setAttribute('style', cleanCss(cleanExisting + ';' + imgStyle));

    // Get alt text for caption (NEVER emit a caption under block math formulas!)
    const altText = (img.getAttribute('alt') || '').trim();
    const hasMeaningfulAlt = !isBlockMath && altText && !/^(image|img|photo|pic|figure|\d+|https?:\/\/)/i.test(altText);

    // Parent container check (<p>, <figure>, <div>, etc.)
    const parent = img.parentNode;
    if (!parent) return;

    const parentTag = parent.tagName.toLowerCase();

    // If parent is <p> or <figure>
    if (parentTag === 'p' || parentTag === 'figure') {
      const section = doc.createElement('section');
      section.setAttribute('data-role', 'image-container');
      section.setAttribute('style', cleanCss(`
        margin-top: 20px !important;
        margin-bottom: 20px !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        padding: 0 !important;
        text-align: center !important;
        clear: both !important;
      `));

      const figcaption = parent.querySelector('figcaption, .caption');

      while (parent.firstChild) {
        section.appendChild(parent.firstChild);
      }

      if (hasMeaningfulAlt && !figcaption && !section.querySelector('.img-caption')) {
        const captionSec = doc.createElement('section');
        captionSec.className = 'img-caption';
        captionSec.setAttribute('style', cleanCss(`
          font-size: 13px !important;
          color: ${mutedColor} !important;
          text-align: center !important;
          margin-top: 8px !important;
          margin-bottom: 4px !important;
          line-height: 1.6 !important;
          letter-spacing: 0.05em !important;
        `));
        captionSec.textContent = altText;
        section.appendChild(captionSec);
      } else if (figcaption) {
        figcaption.setAttribute('style', cleanCss(`
          font-size: 13px !important;
          color: ${mutedColor} !important;
          text-align: center !important;
          margin-top: 8px !important;
          margin-bottom: 4px !important;
          line-height: 1.6 !important;
        `));
      }

      parent.parentNode.replaceChild(section, parent);
    } else if (parentTag !== 'section' || parent.getAttribute('data-role') !== 'image-container') {
      // If image is not inside an image-container <section>, wrap it
      const section = doc.createElement('section');
      section.setAttribute('data-role', 'image-container');
      section.setAttribute('style', cleanCss(`
        margin-top: 20px !important;
        margin-bottom: 20px !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        padding: 0 !important;
        text-align: center !important;
        clear: both !important;
      `));

      parent.insertBefore(section, img);
      section.appendChild(img);

      if (hasMeaningfulAlt) {
        const captionSec = doc.createElement('section');
        captionSec.className = 'img-caption';
        captionSec.setAttribute('style', cleanCss(`
          font-size: 13px !important;
          color: ${mutedColor} !important;
          text-align: center !important;
          margin-top: 8px !important;
          margin-bottom: 4px !important;
          line-height: 1.6 !important;
          letter-spacing: 0.05em !important;
        `));
        captionSec.textContent = altText;
        section.appendChild(captionSec);
      }
    }
  });
}

/**
 * Convert headings to <section> so WeChat editor doesn't override styles.
 */
function convertHeadingsToSections(root) {
  root.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(h => {
    if (isMaterialEl(h)) return;
    const tag = h.tagName.toLowerCase();
    const section = document.createElement('section');
    copyElementId(h, section);
    section.setAttribute('data-heading', tag);
    const style = h.getAttribute('style') || '';
    section.setAttribute('style', style + (style.includes('display:') ? '' : '; display: block'));
    while (h.firstChild) section.appendChild(h.firstChild);
    h.parentNode.replaceChild(section, h);
  });
}

/**
 * Clean whitespace/newlines inside <li> and ensure native inline formatting tags carry inline styles.
 */
function convertNonStandardInlineTagsToSpans(root, options = {}, customStyles = null) {
  const doc = root.ownerDocument || document;
  const shouldNormalizeForWeChat = Boolean(options?.isExport || !options?.isPreview);
  const uCustomColor = customStyles?.u?.color || '';

  // 1. Clean all newlines recursively inside <li> text nodes so WeChat paste filter doesn't convert \n to <br> or paragraphs
  root.querySelectorAll('li').forEach(li => {
    const cleanNode = (node) => {
      if (node.nodeType === 3 /* Text Node */ && node.nodeValue) {
        node.nodeValue = node.nodeValue.replace(/[\r\n]+/g, '');
      } else if (node.nodeType === 1 /* Element Node */) {
        node.childNodes.forEach(cleanNode);
      }
    };
    li.childNodes.forEach(cleanNode);
  });

  // 1b. Clean template formatting indentation (leading/trailing newlines + spaces) inside material blocks
  // so WeChat's paste parser does not preserve template source indentation as visible inline spaces.
  root.querySelectorAll('[data-material="true"]:not([data-code-block="true"])').forEach(mat => {
    const cleanMaterialText = (node) => {
      if (node.nodeType === 3 /* Text Node */ && node.nodeValue) {
        if (/^[\r\n\s]+$/.test(node.nodeValue) && /[\r\n]/.test(node.nodeValue)) {
          node.nodeValue = '';
        } else {
          node.nodeValue = node.nodeValue
            .replace(/^[\r\n]+\s*/g, '')
            .replace(/\s*[\r\n]+\s*$/g, '');
        }
      } else if (node.nodeType === 1 /* Element Node */ && node.tagName.toLowerCase() !== 'pre' && node.tagName.toLowerCase() !== 'code') {
        Array.from(node.childNodes).forEach(cleanMaterialText);
      }
    };
    cleanMaterialText(mat);

    // Normalize legacy raw-inserted h-cyan-signpost-top spacing (margin-right: -42px paired with padding-left: 1rem)
    const signpostSvg = mat.querySelector('svg[style*="margin-right: -42px"], svg[style*="margin-right:-42px"]');
    if (signpostSvg && signpostSvg.nextElementSibling) {
      const textWrap = signpostSvg.nextElementSibling;
      const wrapStyle = textWrap.getAttribute('style') || '';
      if (/padding-left:\s*1rem/i.test(wrapStyle)) {
        textWrap.setAttribute('style', wrapStyle.replace(/padding-left:\s*1rem/gi, 'padding-left: 0px'));
      }
      const starSvg = textWrap.querySelector('svg[style*="margin-left: 9px"], svg[style*="margin-left:9px"]');
      if (starSvg) {
        const starStyle = starSvg.getAttribute('style') || '';
        starSvg.setAttribute('style', starStyle.replace(/margin-left:\s*9px/gi, 'margin-left: 3px'));
      }
    }
  });

  // 2. Ensure native inline formatting tags carry explicit inline styles for WeChat compatibility
  root.querySelectorAll('strong, b').forEach(el => {
    if (isMaterialEl(el)) return;
    const existing = el.getAttribute('style') || '';
    if (!/font-weight/i.test(existing)) {
      el.setAttribute('style', (existing ? existing + '; ' : '') + 'font-weight: bold;');
    }
  });

  root.querySelectorAll('em, i').forEach(el => {
    if (isMaterialEl(el)) return;
    const existing = el.getAttribute('style') || '';
    if (!/font-style/i.test(existing)) {
      el.setAttribute('style', (existing ? existing + '; ' : '') + 'font-style: italic;');
    }
  });

  if (shouldNormalizeForWeChat) {
    // WeChat MP Editor treats <u>/<ins> as a strict native underline mark and strips custom inline styles
    // (border-bottom, padding, background-image, linear-gradient, color). Convert all <u>/<ins> to <span>
    // and normalize wavy SVG / CSS wavy / gradient highlight declarations so styles survive 1:1 on paste.
    root.querySelectorAll('u, ins').forEach(el => {
      if (!el.parentNode) return;
      const origTag = el.tagName.toLowerCase();
      const span = doc.createElement('span');
      for (let i = 0; i < el.attributes.length; i++) {
        const attr = el.attributes[i];
        if (attr.name !== 'style') {
          span.setAttribute(attr.name, attr.value);
        }
      }
      if (!span.getAttribute('data-tag')) {
        span.setAttribute('data-tag', origTag);
      }
      const isMat = el.hasAttribute('data-material');
      const existingStyle = el.getAttribute('style') || '';
      const normalizedStyle = normalizeUnderlineStyleForWeChat(existingStyle, {
        ensureUnderlineIfEmpty: !isMat,
        defaultColor: !isMat ? uCustomColor : undefined
      });
      if (normalizedStyle) {
        span.setAttribute('style', cleanCss(normalizedStyle));
      }
      while (el.firstChild) {
        span.appendChild(el.firstChild);
      }
      el.parentNode.replaceChild(span, el);
    });

    root.querySelectorAll('span[data-tag="u"], span[data-tag="ins"], span[data-material="true"]').forEach(el => {
      const existingStyle = el.getAttribute('style') || '';
      const isTaggedUnderline = el.getAttribute('data-tag') === 'u' || el.getAttribute('data-tag') === 'ins';
      const hasUnderlineCss = /border-bottom|data:image\/svg\+xml|\bwavy\b|linear-gradient\(/i.test(existingStyle);
      if (!isTaggedUnderline && !hasUnderlineCss) return;
      const isMat = el.hasAttribute('data-material');
      const normalizedStyle = normalizeUnderlineStyleForWeChat(existingStyle, {
        ensureUnderlineIfEmpty: !isMat && isTaggedUnderline,
        defaultColor: !isMat && isTaggedUnderline ? uCustomColor : undefined
      });
      if (normalizedStyle) {
        el.setAttribute('style', cleanCss(normalizedStyle));
      }
    });
  } else {
    root.querySelectorAll('u, ins').forEach(el => {
      if (isMaterialEl(el)) return;
      const existing = el.getAttribute('style') || '';
      if (!/text-decoration|border-bottom|background/i.test(existing)) {
        el.setAttribute('style', (existing ? existing + '; ' : '') + 'text-decoration: underline;');
      }
    });
  }

  root.querySelectorAll('del, s, strike').forEach(el => {
    if (isMaterialEl(el)) return;
    const existing = el.getAttribute('style') || '';
    if (!/text-decoration/i.test(existing)) {
      el.setAttribute('style', (existing ? existing + '; ' : '') + 'text-decoration: line-through;');
    }
  });
}

/**
 * Parses custom CSS rules written in Theme Customizer Source Mode
 * and applies matching declarations as inline styles onto root elements.
 */
function applyCustomCssRules(root, customCss) {
  if (!customCss || typeof customCss !== 'string') return;

  const ruleRegex = /([^{}]+)\{([^}]+)\}/g;
  let match;
  while ((match = ruleRegex.exec(customCss)) !== null) {
    let rawSelector = match[1].trim();
    const declarations = match[2].trim();
    if (!declarations) continue;

    // Convert selector aliases like "#easymd h1", "#nice code", "xiaofu code", ".markdown-body code"
    // Also strip all comments from selector
    let cleanSelector = rawSelector
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(?:#(?:easymd|nice)|xiaofu|\.markdown-body|\.wechat-body)\s*/g, '')
      .trim();

    if (!cleanSelector) {
      cleanSelector = ':scope';
    }

    // Expand selectors so custom CSS applies cleanly to tags while strictly preserving material templates
    if (/^h[1-6]$/i.test(cleanSelector)) {
      const h = cleanSelector.toLowerCase();
      cleanSelector = `${h}:not([data-material="true"]), [data-heading="${h}"]:not([data-material="true"])`;
    } else if (cleanSelector === 'blockquote') {
      cleanSelector = 'blockquote:not([data-material="true"])';
    } else if (cleanSelector === 'hr') {
      cleanSelector = 'hr:not([data-material="true"])';
    } else if (cleanSelector === 'p') {
      cleanSelector = 'p:not([data-material="true"])';
    } else if (cleanSelector === 'code') {
      cleanSelector = 'code:not([data-material="true"]):not([data-code-block="true"]):not(.code-snippet__fix), span[data-tag="code"]:not([data-material="true"])';
    } else if (cleanSelector === 'strong' || cleanSelector === 'em' || cleanSelector === 'del' || cleanSelector === 'u' || cleanSelector === 'mark') {
      cleanSelector = `${cleanSelector}:not([data-material="true"]), span[data-tag="${cleanSelector}"]:not([data-material="true"])`;
    }

    try {
      const matchedEls = cleanSelector === ':scope'
        ? [root]
        : cleanSelector.startsWith(':scope')
          ? [root, ...root.querySelectorAll(cleanSelector.replace(/^:scope,?\s*/, ''))]
          : Array.from(root.querySelectorAll(cleanSelector));

      matchedEls.forEach(el => {
        if (!el || el.nodeType !== 1) return;
        if (isMaterialEl(el) || isFormulaOrMermaidEl(el)) return;
        declarations.split(';').forEach(decl => {
          const parts = decl.split(':');
          if (parts.length >= 2) {
            const prop = parts[0].trim();
            const val = parts.slice(1).join(':').trim().replace(/\s*!important/g, '');
            if (prop && val) {
              const camelProp = prop.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
              el.style[camelProp] = val;
            }
          }
        });
      });
    } catch (err) {
      // Ignore invalid CSS selectors safely
    }
  }
}

/**
 * Resolves all CSS variables (e.g. var(--accent-bg), var(--code-bg)) into concrete color strings
 * because WeChat Official Account UEditor strips styles containing unresolved var() expressions.
 */
function resolveAllCssVariables(root, themeStyles = {}) {
  const defaultVarMap = {
    '--accent-color': themeStyles['--accent-color'] || '#2775b6',
    '--accent-bg': themeStyles['--accent-bg'] || 'rgba(39, 117, 182, 0.05)',
    '--accent-hover': themeStyles['--accent-hover'] || '#1e5d93',
    '--code-bg': themeStyles['--code-bg'] || 'rgba(27, 31, 35, 0.05)',
    '--code-text': themeStyles['--code-text'] || '#bb2243',
    '--border-color': themeStyles['--border-color'] || '#e1e4e8',
    '--text-main': themeStyles['--text-main'] || '#2b2b2b',
    '--text-muted': themeStyles['--text-muted'] || '#595959',
    '--bg-app': themeStyles['--bg-app'] || '#fcfcfc',
    '--bg-editor': themeStyles['--bg-editor'] || '#ffffff',
    '--bg-preview': themeStyles['--bg-preview'] || '#fdfdfd',
    '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
    '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
  };

  const resolveString = (str) => {
    if (!str || !str.includes('var(')) return str;
    let maxPasses = 5;
    let current = str;
    while (current.includes('var(') && maxPasses > 0) {
      maxPasses--;
      current = current.replace(/var\(--([^,\s)]+)(?:,\s*([^)]+))?\)/g, (match, varName, fallback) => {
        const fullVarName = '--' + varName;
        if (themeStyles[fullVarName]) return themeStyles[fullVarName];
        if (defaultVarMap[fullVarName]) return defaultVarMap[fullVarName];
        if (fallback) return fallback.trim();
        return '#2775b6';
      });
    }
    return current;
  };

  const allElements = [root, ...root.querySelectorAll('*')];
  allElements.forEach(el => {
    const styleAttr = el.getAttribute('style');
    if (styleAttr && styleAttr.includes('var(')) {
      el.setAttribute('style', resolveString(styleAttr));
    }
  });
}

/**
 * Downgrade external links to <span> for WeChat MP policy compliance.
 */
function stripExternalLinks(root) {
  root.querySelectorAll('a').forEach(a => {
    if (isMaterialEl(a)) return;
    const href = a.getAttribute('href') || '';
    const isWeChat = href.includes('mp.weixin.qq.com') || href.startsWith('weixin://');
    if (!isWeChat) {
      const span = document.createElement('span');
      const style = a.getAttribute('style') || '';
      if (style) span.setAttribute('style', style);
      while (a.firstChild) span.appendChild(a.firstChild);
      a.parentNode.replaceChild(span, a);
    }
  });
}

/**
 * Restructure code blocks (<pre>) with Mac-style header and section wrapper
 * so the pasted output looks polished in WeChat. After inlineComputedStyle
 * has run, each <pre> already carries its visual styles; we move box-level
 * styles to the outer wrapper and add the decorative header.
 */
function restructureCodeBlocks(root) {
  const dotsInlineSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="42" height="12" viewBox="0 0 42 12" style="display: inline-block; vertical-align: middle; flex-shrink: 0;">' +
    '<circle cx="6" cy="6" r="4.8" fill="#ed6c60" stroke="#dc3c36" stroke-width="0.6"/>' +
    '<circle cx="21" cy="6" r="4.8" fill="#f7c151" stroke="#da9721" stroke-width="0.6"/>' +
    '<circle cx="36" cy="6" r="4.8" fill="#64c856" stroke="#1ba125" stroke-width="0.6"/>' +
    '</svg>';

  root.querySelectorAll('pre').forEach(pre => {
    const preStyle = pre.getAttribute('style') || '';

    // Extract language from code class (e.g. "language-javascript" → "JAVASCRIPT")
    let langName = '';
    const codeTag = pre.querySelector('code');
    if (codeTag) {
      const match = codeTag.className.match(/(?:language|lang)-(\w+)/);
      if (match) langName = match[1].toUpperCase();
    }

    // ── 1. Outer wrapper <section> — takes box-level visual styles ──
    const wrapper = document.createElement('section');
    const wrapperStyles = [];

    // Move box-level properties from <pre> to wrapper
    const boxProps = [
      'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
      'background-color', 'border-radius',
      'border-top-left-radius', 'border-top-right-radius',
      'border-bottom-left-radius', 'border-bottom-right-radius',
      'box-shadow', 'max-width', 'width',
    ];
    for (const bp of boxProps) {
      const m = preStyle.match(new RegExp(bp.replace(/[-]/g, '\\-') + ':\\s*([^;]+)'));
      if (m) wrapperStyles.push(bp + ': ' + m[1].trim());
    }

    // Fallback styles if none were captured (shouldn't happen, but be safe)
    if (!wrapperStyles.some(s => s.startsWith('background-color')))
      wrapperStyles.push('background-color: #282c34');
    if (!wrapperStyles.some(s => s.startsWith('border-radius')))
      wrapperStyles.push('border-radius: 5px');
    wrapperStyles.push('overflow: hidden');
    wrapperStyles.push('display: block');
    wrapperStyles.push('width: 100%');
    wrapperStyles.push('max-width: 100%');
    wrapperStyles.push('box-sizing: border-box');

    wrapper.setAttribute('style', cleanCssInline(wrapperStyles.join('; ')));

    // ── 2. Mac header <section> ──
    const header = document.createElement('section');
    const bgColor = wrapperStyles.find(s => s.startsWith('background-color'));
    const bgVal = bgColor ? bgColor.split(':')[1].trim() : '#282c34';
    header.setAttribute('style', cleanCssInline(
      'height: 28px; ' +
      'padding: 0 12px; ' +
      'background-color: ' + bgVal + '; ' +
      'border-radius: 5px 5px 0 0; ' +
      'width: 100%; ' +
      'max-width: 100%; ' +
      'box-sizing: border-box; ' +
      'display: flex; ' +
      'align-items: center; ' +
      'justify-content: space-between;'
    ));
    header.innerHTML =
      dotsInlineSvg +
      '<span style="display: inline-block; line-height: 28px; color: #5c6370; ' +
      'font-family: -apple-system, sans-serif; font-size: 11px; font-weight: 600; ' +
      'text-transform: uppercase; letter-spacing: 0.05em;">' + (langName || 'CODE') + '</span>';

    // ── 3. Keep <pre> for content — trim visual styles, keep code-layout styles ──
    const contentStyles = [];
    const contentProps = [
      'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
      'overflow-x', 'overflow-y', 'overflow',
      'white-space', 'word-break', 'word-wrap',
      'display', 'box-sizing',
    ];
    for (const cp of contentProps) {
      const m = preStyle.match(new RegExp(cp.replace(/[-]/g, '\\-') + ':\\s*([^;]+)'));
      if (m) contentStyles.push(cp + ': ' + m[1].trim());
    }
    if (!contentStyles.some(s => s.startsWith('white-space')))
      contentStyles.push('white-space: pre');
    if (!contentStyles.some(s => s.startsWith('overflow-x')))
      contentStyles.push('overflow-x: auto');
    contentStyles.push('margin: 0');
    contentStyles.push('width: 100%');
    contentStyles.push('box-sizing: border-box');
    contentStyles.push('-ms-overflow-style: none');
    contentStyles.push('scrollbar-width: none');

    // Remove old style from <pre>, set only content styles
    pre.setAttribute('style', cleanCssInline(contentStyles.join('; ')));

    // ── 4. Assemble DOM ──
    if (pre.parentNode) {
      pre.parentNode.replaceChild(wrapper, pre);
      wrapper.appendChild(header);
      wrapper.appendChild(pre);
    }
  });
}

/**
 * Convert already-rendered KaTeX elements to CodeCogs PNG images.
 * WeChat's editor often strips the complex nested <span> tree KaTeX
 * produces, so replacing with a self-contained <img> is safer.
 */
function convertKatexToImages(root, primaryColor) {
  root.querySelectorAll('.katex').forEach(katexEl => {
    const latexAttr = katexEl.closest('[data-latex]')?.getAttribute('data-latex');
    const annotation = katexEl.querySelector('annotation');
    const latexCode = (latexAttr || annotation?.textContent || '').trim();
    if (!latexCode) return;

    // Determine block vs inline
    const isBlock = Boolean(
      katexEl.closest('.math-block') ||
      katexEl.classList.contains('katex-display') ||
      katexEl.closest('.katex-display')
    );

    const imageUrl = buildWeChatMathImageUrl(latexCode, { isBlock, color: primaryColor });

    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = latexCode;
    img.setAttribute('class', isBlock ? 'math-block-img' : 'math-inline-img');
    img.setAttribute('data-katex', isBlock ? 'block' : 'inline');

    if (isBlock) {
      img.setAttribute('style', cleanCssInline(
        'display: block; max-width: 100%; height: auto;'
      ));
      const parentMathBlock = katexEl.closest('.math-block');
      if (parentMathBlock && parentMathBlock.parentNode) {
        parentMathBlock.parentNode.replaceChild(img, parentMathBlock);
      } else if (katexEl.parentNode) {
        katexEl.parentNode.replaceChild(img, katexEl);
      }
    } else {
      img.setAttribute('style', cleanCssInline(
        'display: inline-block; vertical-align: middle; margin: 0 4px; max-width: 100%; height: auto;'
      ));
      const parentMathInline = katexEl.closest('.math-inline');
      if (parentMathInline && parentMathInline.parentNode) {
        parentMathInline.parentNode.replaceChild(img, parentMathInline);
      } else if (katexEl.parentNode) {
        katexEl.parentNode.replaceChild(img, katexEl);
      }
    }
  });
}

/**
 * WYSIWYG WeChat copy — clones the live preview DOM, inlines every
 * element's computed styles, then applies WeChat-specific structural
 * transforms. Result: a self-contained HTML string matching the preview 1:1.
 *
 * @param {Element} previewEl  — live preview container DOM node
 * @param {string}  primaryColor — hex accent color (e.g. "#5f6caf") for math images
 */
export function previewDomToWechatHtml(previewEl, primaryColor, options = {}) {
  // 1. Deep clone
  const clone = previewEl.cloneNode(true);

  // 2. Walk original & clone in lockstep — inline computed styles
  inlineComputedStyle(previewEl, clone);
  const origAll = previewEl.querySelectorAll('*');
  const cloneAll = clone.querySelectorAll('*');
  for (let i = 0; i < origAll.length; i++) {
    inlineComputedStyle(origAll[i], cloneAll[i]);
  }

  // 3. Fix image src — strip localhost origin and strip OSS process query parameters
  clone.querySelectorAll('img').forEach(img => {
    let src = img.getAttribute('src') || '';
    if (src.startsWith(location.origin)) {
      src = src.slice(location.origin.length);
    }
    if (src.includes('x-oss-process')) {
      src = stripOssProcessParam(src);
    }
    img.setAttribute('src', src);
  });

  // 4. WeChat structural transforms (order matters)
  convertKatexToImages(clone, primaryColor);  // KaTeX → PNG before code restructuring
  restructureCodeBlocks(clone);               // <pre> → <section> wrapper + Mac header
  convertHeadingsToSections(clone);           // h1-h6 → <section> (WeChat overrides headings)
  convertImageContainersAndMargins(clone, { muted: '#7f7f7f' }); // img → <section> wrapper + explicit 20px margins
  convertNonStandardInlineTagsToSpans(clone, { isExport: true }); // convert inline non-standard tags & li p to <span> for WeChat
  stripExternalLinks(clone);                  // external <a> → <span> (WeChat link policy)

  // 5. Wrap in WeChat container (no background — WeChat provides its own)
  const resolvedFontSize = options?.fontSize || (typeof getComputedStyle === 'function' && previewEl ? getComputedStyle(previewEl).fontSize : '') || '16px';
  const wrapper = document.createElement('section');
  wrapper.setAttribute('style', cleanCssInline(
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", sans-serif; ' +
    `font-size: ${resolvedFontSize}; line-height: 1.8; color: #3f3f3f; ` +
    'padding: 10px 0px;'
  ));
  wrapper.setAttribute('id', 'nice');
  wrapper.setAttribute('data-tool', 'EasyMD编辑器');
  wrapper.setAttribute('data-website', 'https://github.com/chengxy-nds/nice-md');

  while (clone.firstChild) wrapper.appendChild(clone.firstChild);

  // Clean list whitespace
  let html = wrapper.outerHTML;
  html = html.replace(/(<\/li>|<\/ol>|<\/ul>|<ol[^>]*>|<ul[^>]*>)\s+(<li>|<ol[^>]*>|<ul[^>]*>|<\/ol>|<\/ul>)/gi, '$1$2');
  html = html.replace(/(<\/li>|<\/ol>|<\/ul>|<ol[^>]*>|<ul[^>]*>)\s+(<li>|<ol[^>]*>|<ul[^>]*>|<\/ol>|<\/ul>)/gi, '$1$2');

  return html;
}

/**
 * Copies styled HTML + fallback plain text to user clipboard.
 * When `previewEl` is provided, uses WYSIWYG computed-style path.
 */
export async function copyToWeChat(htmlContent, plainText, themeId = 'raw-markdown', codeThemeId = 'mdnice-classic', customCss = '', customStyles = null, livePreviewEl = null, options = {}) {
  // Always use the bulletproof compileToWeChatHtml engine to ensure zero negative margins,
  // zero floats, zero layout collisions, and 100% WeChat MP Editor compatibility.
  const effectiveCodeThemeId = customStyles?.code?.codeThemeId || codeThemeId || 'mdnice-classic';
  const finalHtml = compileToWeChatHtml(htmlContent, themeId, effectiveCodeThemeId, customCss, customStyles, livePreviewEl, {
    isExport: true,
    ...options
  });

  const cleanPlainText = stripOssProcessFromMarkdown(plainText || '');
  const htmlBlob = new Blob([finalHtml], { type: 'text/html' });
  const textBlob = new Blob([cleanPlainText], { type: 'text/plain' });

  try {
    const item = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob
    });
    await navigator.clipboard.write([item]);
    return true;
  } catch (err) {
    logger.error('Clipboard copy failed:', err);
    await navigator.clipboard.writeText(cleanPlainText);
    return false;
  }
}

/**
 * Per-theme markdown typography.
 *
 * Each theme carries a `typography` recipe (plain data). From that single
 * recipe we render TWO outputs:
 *   1. buildThemeTypoCss(theme)  → `[data-theme="<id>"]` CSS block for the
 *      web surfaces (.markdown-body in the editor + .tc-rendered-paper in the
 *      template center). The rule is non-scoped, injected at the END of <head>
 *      so it beats the components' scoped `:deep()` defaults on equal
 *      specificity.
 *   2. buildWechatTypo(theme, colors) → { selector: inlineStyleString } for the
 *      WeChat phone preview + export (WeChat strips <style>, so it needs
 *      inline styles).
 *
 * Themes without a `typography` field (e.g. runtime custom themes) produce
 * empty output and fall back to the existing static defaults everywhere.
 */

import { themes } from './themePresets.js';

// ── helpers ────────────────────────────────────────────────────────────────

const esc = (s) => String(s ?? '');

const MORANDI_THREE_DOTS_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='46' height='10' viewBox='0 0 46 10'%3E%3Ccircle cx='6' cy='5' r='3' fill='%23F4F6F4' stroke='%23D4DDD7' stroke-width='0.85'/%3E%3Ccircle cx='23' cy='5' r='3.2' fill='%23DFE5E1'/%3E%3Ccircle cx='40' cy='5' r='3.2' fill='%236B8576'/%3E%3C/svg%3E";

// Render a heading spec into CSS declarations (web surface).
function headingDecl(spec, theme, ctPrefix, tag) {
  const d = [];
  const colorVar = `var(--ct-${ctPrefix}-color, ${spec.color || `var(--accent-color)`})`;
  const sizeVar = `var(--ct-${ctPrefix}-size, ${spec.size || '1.5em'})`;
  const weightVar = `var(--ct-${ctPrefix}-weight, ${spec.weight || 700})`;
  d.push(`color: ${colorVar};`);
  d.push(`font-size: ${sizeVar};`);
  d.push(`font-weight: ${weightVar};`);
  if (spec.fontFamily) d.push(`font-family: ${spec.fontFamily};`);
  if (spec.lineHeight) d.push(`line-height: ${spec.lineHeight};`);
  if (spec.letterSpacing) d.push(`letter-spacing: ${spec.letterSpacing};`);
  if (spec.align) d.push(`text-align: ${spec.align};`);
  if (spec.marginTop) d.push(`margin-top: ${spec.marginTop};`);
  if (spec.marginBottom) d.push(`margin-bottom: ${spec.marginBottom};`);

  switch (spec.variant) {
    case 'pill':
      d.push(`display: table;`);
      d.push(`margin-left: auto;`);
      d.push(`margin-right: auto;`);
      d.push(`text-align: ${spec.align || 'center'};`);
      d.push(`background: ${spec.bg || 'var(--accent-color)'};`);
      d.push(`color: ${spec.color || '#ffffff'};`);
      d.push(`border-radius: ${spec.radius || '9999px'};`);
      d.push(`padding: ${spec.padding || '6px 22px'};`);
      d.push(`line-height: 1.5;`);
      d.push(`box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);`);
      d.push(`max-width: 90%;`);
      d.push(`word-break: break-word;`);
      break;
    case 'bar':
      d.push(`display: block;`);
      d.push(`border-left: ${spec.borderWidth || '4px'} solid ${spec.borderColor || 'var(--accent-color)'};`);
      d.push(`padding-left: ${spec.padding || '0.6em'};`);
      break;
    case 'underline':
      d.push(`display: block;`);
      d.push(`border-bottom: ${spec.borderWidth || '2px'} solid ${spec.borderColor || 'var(--accent-color)'};`);
      d.push(`padding-bottom: 0.3em;`);
      break;
    case 'editorial-double':
      d.push(`display: block;`);
      d.push(`border-top: ${spec.topBorderWidth || '2px'} solid ${spec.borderColor || 'var(--accent-color)'};`);
      d.push(`border-bottom: ${spec.bottomBorderWidth || '1px'} solid ${spec.bottomBorderColor || spec.borderColor || 'var(--border-color)'};`);
      d.push(`padding: ${spec.padding || '12px 0'};`);
      d.push(`text-align: ${spec.align || 'center'};`);
      break;
    case 'editorial-rule':
      d.push(`display: block;`);
      d.push(`border-bottom: ${spec.borderWidth || '1px'} solid ${spec.borderColor || 'var(--border-color)'};`);
      d.push(`padding: ${spec.padding || '0 0 10px 0'};`);
      break;
    case 'editorial-kicker':
      d.push(`display: block;`);
      d.push(`border-top: ${spec.borderWidth || '2px'} solid ${spec.borderColor || 'var(--accent-color)'};`);
      d.push(`padding: ${spec.padding || '10px 0 0 0'};`);
      break;
    case 'editorial-inset':
      d.push(`display: block;`);
      d.push(`background-color: ${spec.bg || '#141414'};`);
      d.push(`color: ${spec.color || '#f5f0e6'};`);
      d.push(`border-bottom: ${spec.borderWidth || '2px'} solid ${spec.borderColor || '#9a7b4f'};`);
      d.push(`border-radius: ${spec.radius || '0px'};`);
      d.push(`padding: ${spec.padding || '12px 18px'};`);
      d.push(`text-align: ${spec.align || 'left'};`);
      break;
    case 'broadsheet':
      d.push(`display: block;`);
      d.push(`border-top: 3px double ${spec.borderColor || '#181512'};`);
      d.push(`border-bottom: 1px solid ${spec.bottomBorderColor || spec.borderColor || '#181512'};`);
      d.push(`padding: ${spec.padding || '16px 8px 14px'};`);
      d.push(`text-align: ${spec.align || 'center'};`);
      break;
    case 'ornament-line':
      d.push(`display: block;`);
      d.push(`text-align: ${spec.align || 'center'};`);
      d.push(`padding: ${spec.padding || '0 0 16px 0'};`);
      d.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='10' viewBox='0 0 120 10'%3E%3Cline x1='0' y1='5' x2='48' y2='5' stroke='%23cbb89d' stroke-width='1'/%3E%3Cpolygon points='60,1 64,5 60,9 56,5' fill='%238a5a36'/%3E%3Cline x1='72' y1='5' x2='120' y2='5' stroke='%23cbb89d' stroke-width='1'/%3E%3C/svg%3E");`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: center bottom;`);
      d.push(`background-size: 120px 10px;`);
      break;
    case 'washi-seal':
      d.push(`display: table;`);
      d.push(`margin-left: auto;`);
      d.push(`margin-right: auto;`);
      d.push(`text-align: center;`);
      d.push(`background-color: ${spec.bg || '#fbf9f4'};`);
      d.push(`border: 3px double ${spec.borderColor || '#355949'};`);
      d.push(`padding: ${spec.padding || '11px 28px'};`);
      d.push(`border-radius: 2px;`);
      d.push(`max-width: 92%;`);
      break;
    case 'bamboo-dash':
      d.push(`display: block;`);
      d.push(`border-bottom: 1.5px dashed ${spec.borderColor || '#b7c4ba'};`);
      d.push(`padding: ${spec.padding || '0 0 9px 0'};`);
      break;
    case 'swiss-block':
      d.push(`display: inline-block;`);
      d.push(`background-color: ${spec.bg || '#0047ab'};`);
      d.push(`color: ${spec.color || '#ffffff'};`);
      d.push(`padding: ${spec.padding || '10px 20px'};`);
      d.push(`border-radius: 0px;`);
      d.push(`border-left: 5px solid ${spec.shadowColor || '#111111'};`);
      d.push(`text-align: left;`);
      break;
    case 'swiss-stripe':
      d.push(`display: block;`);
      d.push(`padding: ${spec.padding || '0 0 10px 0'};`);
      d.push(`background-image: linear-gradient(90deg, ${spec.borderColor || '#0047ab'} 0, ${spec.borderColor || '#0047ab'} 42px, ${spec.secondaryColor || '#e2e8f0'} 42px, ${spec.secondaryColor || '#e2e8f0'} 100%);`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: left bottom;`);
      d.push(`background-size: 100% 3px;`);
      break;
    case 'salon-crest':
      d.push(`display: block;`);
      d.push(`text-align: center;`);
      d.push(`padding: ${spec.padding || '24px 0 6px 0'};`);
      d.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='12' viewBox='0 0 96 12'%3E%3Cline x1='8' y1='6' x2='40' y2='6' stroke='%23d8b8c0' stroke-width='1'/%3E%3Cpolygon points='48,1.5 52.5,6 48,10.5 43.5,6' fill='none' stroke='%237c2d42' stroke-width='1'/%3E%3Cline x1='56' y1='6' x2='88' y2='6' stroke='%23d8b8c0' stroke-width='1'/%3E%3C/svg%3E");`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: center top;`);
      d.push(`background-size: 96px 12px;`);
      break;
    case 'salon-ribbon':
      d.push(`display: table;`);
      d.push(`margin-left: auto;`);
      d.push(`margin-right: auto;`);
      d.push(`text-align: center;`);
      d.push(`background-color: ${spec.bg || '#f8f0f2'};`);
      d.push(`border: 1px solid ${spec.borderColor || '#e8d4d9'};`);
      d.push(`border-radius: ${spec.radius || '4px'};`);
      d.push(`padding: ${spec.padding || '7px 22px'};`);
      break;
    case 'obsidian-gold':
      d.push(`display: block;`);
      d.push(`padding: ${spec.padding || '0 0 14px 0'};`);
      d.push(`background-image: linear-gradient(90deg, ${spec.borderColor || '#cfa86e'} 0%, rgba(207, 168, 110, 0.14) 100%);`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: left bottom;`);
      d.push(`background-size: 100% 2px;`);
      break;
    case 'obsidian-plate':
      d.push(`display: block;`);
      d.push(`background-color: ${spec.bg || '#1e1f24'};`);
      d.push(`color: ${spec.color || '#e5c896'};`);
      d.push(`border-top: 1.5px solid ${spec.borderColor || '#cfa86e'};`);
      d.push(`border-bottom: 1px solid ${spec.bottomBorderColor || '#2f2d28'};`);
      d.push(`padding: ${spec.padding || '10px 16px'};`);
      d.push(`border-radius: 2px;`);
      break;
    case 'morandi-dots':
      d.push(`display: block;`);
      d.push(`text-align: ${spec.align || 'center'};`);
      d.push(`padding: ${spec.padding || '26px 0 6px 0'};`);
      d.push(`background-image: url("${MORANDI_THREE_DOTS_SVG}");`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: center 4px;`);
      d.push(`background-size: 46px 10px;`);
      break;
    case 'icon':
      // mdnice 山海 style: centered heading with a decorative icon behind the text.
      // The icon sits at the top-center; text is pushed below it via padding-top.
      d.push(`display: block;`);
      d.push(`text-align: center;`);
      d.push(`background-image: url("${spec.iconUrl || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 32' fill='none'%3E%3Cpath d='M4 28L18 8L28 22L34 14L44 28H4Z' fill='%232775b6' fill-opacity='0.18' stroke='%232775b6' stroke-width='2.5' stroke-linejoin='round'/%3E%3Ccircle cx='36' cy='8' r='3' fill='%232775b6' fill-opacity='0.45'/%3E%3C/svg%3E"}");`);
      d.push(`background-position: center 0;`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-size: ${spec.iconSize || '30px'} ${spec.iconSize || '30px'};`);
      d.push(`line-height: ${spec.lineHeight || '2.4em'};`);
      d.push(`margin-top: ${spec.marginTop || '15px'};`);
      d.push(`margin-bottom: ${spec.marginBottom || '15px'};`);
      d.push(`padding-top: ${spec.textMarginTop || '38px'};`);
      d.push(`padding-bottom: 0;`);
      d.push(`padding-left: 0;`);
      d.push(`padding-right: 0;`);
      d.push(`position: relative;`);
      break;
    default: // plain
      break;
  }
  return d.join('\n');
}

// Render a blockquote spec into CSS declarations.
function blockquoteDecl(spec) {
  const d = [];
  const border = `var(--ct-bq-border, ${spec.borderColor || 'var(--accent-color)'})`;
  const bg = `var(--ct-bq-bg, ${spec.bg || 'var(--accent-bg)'})`;
  const text = `var(--ct-bq-text, ${spec.textColor || 'var(--text-muted)'})`;
  if (spec.fontFamily) d.push(`font-family: ${spec.fontFamily};`);
  if (spec.fontStyle) d.push(`font-style: ${spec.fontStyle};`);
  if (spec.align) d.push(`text-align: ${spec.align};`);
  switch (spec.variant) {
    case 'card':
      d.push(`border: 1px solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '10px'};`);
      d.push(`padding: ${spec.padding || '14px 20px'};`);
      break;
    case 'tag':
      d.push(`border-left: 4px solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '0 8px 8px 0'};`);
      d.push(`padding: ${spec.padding || '10px 18px'};`);
      break;
    case 'striped':
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '8px'};`);
      d.push(`padding: ${spec.padding || '12px 18px'};`);
      d.push(`border: none;`);
      break;
    case 'editorial-rules':
      d.push(`border-left: none;`);
      d.push(`border-right: none;`);
      d.push(`border-top: 1px solid ${border};`);
      d.push(`border-bottom: 1px solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: 0;`);
      d.push(`padding: ${spec.padding || '18px 20px'};`);
      break;
    case 'editorial-hairline':
      d.push(`border-top: none;`);
      d.push(`border-right: none;`);
      d.push(`border-bottom: none;`);
      d.push(`border-left: ${spec.borderWidth || '1.5px'} solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: 0;`);
      d.push(`padding: ${spec.padding || '14px 20px'};`);
      break;
    case 'editorial-folio':
      d.push(`border-left: none;`);
      d.push(`border-right: none;`);
      d.push(`border-top: 2px solid ${border};`);
      d.push(`border-bottom: 1px solid ${spec.bottomBorderColor || 'var(--border-color)'};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: 0;`);
      d.push(`padding: ${spec.padding || '16px 20px'};`);
      break;
    case 'pullquote-mark':
      d.push(`border: none;`);
      d.push(`background-color: transparent;`);
      d.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='22' viewBox='0 0 30 22'%3E%3Cpath d='M12.2 2C6.4 3.2 2.8 7.4 2.8 13.4V20.5H11.4V12.2H7.2C7.4 8.9 9.2 6.6 12.8 5.4L12.2 2ZM26.2 2C20.4 3.2 16.8 7.4 16.8 13.4V20.5H25.4V12.2H21.2C21.4 8.9 23.2 6.6 26.8 5.4L26.2 2Z' fill='%23c4a47c' fill-opacity='0.65'/%3E%3C/svg%3E");`);
      d.push(`background-repeat: no-repeat;`);
      d.push(`background-position: 6px 14px;`);
      d.push(`background-size: 28px 20px;`);
      d.push(`border-radius: 0;`);
      d.push(`padding: ${spec.padding || '16px 22px 16px 46px'};`);
      d.push(`font-size: 1.05em;`);
      break;
    case 'washi-card':
      d.push(`border: 1px dashed ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: 3px;`);
      d.push(`padding: ${spec.padding || '18px 22px'};`);
      break;
    case 'swiss-offset':
      d.push(`border-top: 1px solid ${spec.frameColor || '#111111'};`);
      d.push(`border-bottom: 1px solid #d4d4d8;`);
      d.push(`border-left: 3px solid ${spec.shadowColor || '#0047ab'};`);
      d.push(`border-right: none;`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: 0;`);
      d.push(`padding: ${spec.padding || '16px 20px'};`);
      break;
    case 'salon-frame':
      d.push(`border: 1px solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '12px'};`);
      d.push(`padding: ${spec.padding || '20px 24px'};`);
      d.push(`text-align: center;`);
      break;
    case 'obsidian-velvet':
      d.push(`border: 1px solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '6px'};`);
      d.push(`padding: ${spec.padding || '18px 22px'};`);
      break;
    default: // bar
      d.push(`border-left: ${spec.borderWidth || '4px'} solid ${border};`);
      d.push(`background: ${bg};`);
      d.push(`border-radius: ${spec.radius || '0 8px 8px 0'};`);
      d.push(`padding: ${spec.padding || '14px 22px'};`);
      break;
  }
  d.push(`color: ${text};`);
  return d.join('\n');
}

// ── web CSS renderer ───────────────────────────────────────────────────────

export function buildThemeTypoCss(theme) {
  const T = theme.typography;
  if (!T) return '';
  const id = theme.id;
  // Emit the same selector for both web surfaces. If the selector is a
  // comma list (e.g. "strong, b"), expand each into a fully-scoped selector.
  const sel = (s) => {
    const scoped = (base) => s.split(',').map(part => `[data-theme="${id}"] ${base} ${part.trim()}:not([data-material="true"]):not([data-material="true"] *):not(.material-block):not(.material-block *)`).join(', ');
    return `${scoped(`.markdown-body`)},\n${scoped(`.tc-rendered-paper`)}`;
  };

  const parts = [];

  if (T.body) {
    const bd = [];
    if (T.body.fontFamily) bd.push(`font-family: ${T.body.fontFamily};`);
    if (T.body.color) bd.push(`color: ${T.body.color};`);
    if (T.body.bg) bd.push(`background-color: ${T.body.bg};`);
    if (bd.length) {
      parts.push(`[data-theme="${id}"] .markdown-body,\n[data-theme="${id}"] .tc-rendered-paper {\n${bd.join('\n')}\n}`);
    }
    if (T.body.color) {
      parts.push(`${sel('li, ul, ol')} {\ncolor: ${T.body.color};\n}`);
    }
  }

  // Preview paper texture (mdnice 山海 / Washi / Swiss grid)
  if (theme.previewTexture && theme.previewTexture.bgImage) {
    const texDecl = [];
    texDecl.push(`background-image: ${theme.previewTexture.bgImage} !important;`);
    if (theme.previewTexture.bgSize) texDecl.push(`background-size: ${theme.previewTexture.bgSize} !important;`);
    texDecl.push(`background-repeat: repeat !important;`);
    texDecl.push(`background-attachment: scroll;`);
    const prefix = theme.dark ? '' : 'html:not(.dark) ';
    parts.push(`${prefix}[data-theme="${id}"] .markdown-body,\n${prefix}[data-theme="${id}"] .preview-body .markdown-body,\n${prefix}[data-theme="${id}"] .tc-rendered-paper {\n${texDecl.join('\n')}\n}`);
  }

  const heading = (tag, prefix, spec) => {
    if (!spec) return;
    parts.push(`${sel(tag)} {\n${headingDecl(spec, theme, prefix, tag)}\n}`);
  };
  heading('h1', 'h1', T.h1);
  heading('h2', 'h2', T.h2);
  heading('h3', 'h3', T.h3);
  heading('h4', 'h4', T.h4);
  heading('h5', 'h5', T.h5);
  heading('h6', 'h6', T.h6);

  if (T.p) {
    if (T.p.size) {
      parts.push(`[data-theme="${id}"] .markdown-body,\n[data-theme="${id}"] .tc-rendered-paper {\nfont-size: var(--ct-body-size, ${T.p.size});\n}`);
    }
    const d = [];
    if (T.p.color) d.push(`color: var(--ct-p-color, var(--ct-body-color, ${T.p.color}));`);
    if (T.p.size) d.push(`font-size: var(--ct-p-size, ${T.p.size});`);
    if (T.p.lineHeight) d.push(`line-height: var(--ct-p-lineheight, ${T.p.lineHeight});`);
    if (T.p.letterSpacing) d.push(`letter-spacing: ${T.p.letterSpacing};`);
    if (T.p.fontFamily) d.push(`font-family: ${T.p.fontFamily};`);
    if (T.p.justify) d.push(`text-align: justify;`);
    if (T.p.padding) d.push(`padding: ${T.p.padding};`);
    parts.push(`${sel('p')} {\n${d.join('\n')}\n}`);
  }

  if (T.strong) {
    const d = [];
    d.push(`color: var(--ct-strong-color, ${T.strong.color || 'var(--accent-color)'});`);
    d.push(`font-weight: var(--ct-strong-weight, ${T.strong.weight || 700});`);
    if (T.strong.highlightBg) {
      d.push(`background-image: linear-gradient(180deg, transparent 56%, ${T.strong.highlightBg} 56%, ${T.strong.highlightBg} 95%, transparent 95%);`);
      d.push(`padding: 0 3px;`);
      d.push(`border-radius: 2px;`);
    }
    if (T.strong.underlineColor) {
      d.push(`border-bottom: 1.5px solid ${T.strong.underlineColor};`);
      d.push(`padding-bottom: 1px;`);
    }
    parts.push(`${sel('strong, b')} {\n${d.join('\n')}\n}`);
  }

  if (T.mark) {
    const d = [];
    if (T.mark.color) d.push(`color: ${T.mark.color};`);
    if (T.mark.highlightBg) {
      d.push(`background-color: transparent;`);
      d.push(`background-image: linear-gradient(180deg, transparent 56%, ${T.mark.highlightBg} 56%, ${T.mark.highlightBg} 95%, transparent 95%);`);
      d.push(`padding: 0 3px;`);
      d.push(`border-radius: 2px;`);
    }
    if (d.length) {
      parts.push(`${sel('mark')} {\n${d.join('\n')}\n}`);
    }
  }

  if (T.a) {
    const d = [];
    if (T.a.color) d.push(`color: ${T.a.color};`);
    if (T.a.underline) d.push(`text-decoration: none; border-bottom: 1px solid ${T.a.underlineColor || T.a.color || 'currentColor'}; padding-bottom: 1px;`);
    parts.push(`${sel('a')} {\n${d.join('\n')}\n}`);
  }

  if (T.blockquote) {
    parts.push(`${sel('blockquote')} {\n${blockquoteDecl(T.blockquote)}\n}`);
    if (T.blockquote.textColor || T.blockquote.fontFamily || T.blockquote.align) {
      const bp = ['margin-bottom: 0;'];
      if (T.blockquote.textColor) bp.push(`color: ${T.blockquote.textColor};`);
      if (T.blockquote.fontFamily) bp.push(`font-family: ${T.blockquote.fontFamily};`);
      if (T.blockquote.align) bp.push(`text-align: ${T.blockquote.align};`);
      parts.push(`${sel('blockquote p')} {\n  ${bp.join('\n  ')}\n}`);
    }
  }

  if (T.code) {
    const d = [];
    d.push(`font-family: "SF Mono", Consolas, Monaco, monospace;`);
    if (T.code.color) d.push(`color: var(--ct-code-color, ${T.code.color});`);
    if (T.code.bg) d.push(`background: var(--ct-code-bg, ${T.code.bg});`);
    if (T.code.size) d.push(`font-size: var(--ct-code-size, ${T.code.size});`);
    if (T.code.radius) d.push(`border-radius: ${T.code.radius};`);
    if (T.code.padding) d.push(`padding: ${T.code.padding};`);
    if (T.code.border) d.push(`border: ${T.code.border};`);
    parts.push(`${sel(':not(pre) > code')} {\n${d.join('\n')}\n}`);
  }

  if (T.pre) {
    const d = [];
    if (T.pre.radius) d.push(`border-radius: ${T.pre.radius};`);
    parts.push(`${sel('pre')} {\n${d.join('\n')}\n}`);
  }

  if (T.table) {
    if (T.table.variant === 'booktabs') {
      const ruleColor = T.table.ruleColor || 'var(--text-main)';
      const rowBorder = T.table.borderColor || 'var(--border-color)';
      parts.push(`${sel('table')} {\n  border-collapse: collapse;\n  border-top: 2px solid ${ruleColor};\n  border-bottom: 2px solid ${ruleColor};\n  border-left: none;\n  border-right: none;\n  border-radius: 0;\n  font-variant-numeric: tabular-nums;\n}`);
      parts.push(`${sel('th')} {\n  background: ${T.table.headerBg || 'transparent'};\n  color: ${T.table.headerColor || 'var(--text-main)'};\n  border-top: none;\n  border-left: none;\n  border-right: none;\n  border-bottom: 1px solid ${ruleColor};\n  font-weight: 700;\n  letter-spacing: 0.04em;\n}`);
      parts.push(`${sel('td')} {\n  border-top: none;\n  border-left: none;\n  border-right: none;\n  border-bottom: 1px solid ${rowBorder};\n}`);
    } else if (T.table.variant === 'swiss-grid') {
      const headBg = T.table.headerBg || '#111111';
      const headColor = T.table.headerColor || '#ffffff';
      const cellBorder = T.table.borderColor || '#cbd5e1';
      parts.push(`${sel('table')} {\n  border-collapse: collapse;\n  border: 1.5px solid #111111;\n  border-radius: 0;\n  font-variant-numeric: tabular-nums;\n}`);
      parts.push(`${sel('th')} {\n  background: ${headBg};\n  color: ${headColor};\n  border: 1px solid #111111;\n  font-weight: 700;\n  letter-spacing: 0.04em;\n}`);
      parts.push(`${sel('td')} {\n  border: 1px solid ${cellBorder};\n  background: #ffffff;\n}`);
      parts.push(`${sel('tbody tr:nth-child(even) td')} {\n  background: ${T.table.stripeBg || '#f8fafc'};\n}`);
    } else if (T.table.variant === 'striped-soft') {
      const headBg = T.table.headerBg || '#ebe6db';
      const headColor = T.table.headerColor || '#2f4e40';
      const rowBorder = T.table.borderColor || '#dcd5c7';
      parts.push(`${sel('table')} {\n  border-collapse: collapse;\n  border-top: 1.5px solid ${headColor};\n  border-bottom: 1.5px solid ${headColor};\n  border-left: none;\n  border-right: none;\n  font-variant-numeric: tabular-nums;\n}`);
      parts.push(`${sel('th')} {\n  background: ${headBg};\n  color: ${headColor};\n  border: none;\n  border-bottom: 1px solid ${rowBorder};\n  font-weight: 700;\n}`);
      parts.push(`${sel('td')} {\n  border: none;\n  border-bottom: 1px solid ${rowBorder};\n}`);
      parts.push(`${sel('tbody tr:nth-child(even) td')} {\n  background: ${T.table.stripeBg || '#f1ede4'};\n}`);
    } else if (T.table.variant === 'salon-soft') {
      const headBg = T.table.headerBg || '#f8f0f2';
      const headColor = T.table.headerColor || '#5e1d2c';
      const rowBorder = T.table.borderColor || '#eadbe0';
      parts.push(`${sel('table')} {\n  border-collapse: separate;\n  border-spacing: 0;\n  border: 1px solid ${rowBorder};\n  border-radius: 10px;\n  overflow: hidden;\n  font-variant-numeric: tabular-nums;\n}`);
      parts.push(`${sel('th')} {\n  background: ${headBg};\n  color: ${headColor};\n  border: none;\n  border-bottom: 1px solid ${rowBorder};\n  font-weight: 600;\n}`);
      parts.push(`${sel('td')} {\n  border: none;\n  border-bottom: 1px solid #f3eaed;\n  background: #ffffff;\n}`);
    } else if (T.table.variant === 'obsidian-gallery') {
      const headBg = T.table.headerBg || '#1e1f24';
      const headColor = T.table.headerColor || '#e2c48f';
      const rowBorder = T.table.borderColor || '#2f2d28';
      parts.push(`${sel('table')} {\n  border-collapse: collapse;\n  border-top: 1.5px solid #cfa86e;\n  border-bottom: 1.5px solid #cfa86e;\n  border-left: 1px solid ${rowBorder};\n  border-right: 1px solid ${rowBorder};\n  background: #17181c;\n  font-variant-numeric: tabular-nums;\n}`);
      parts.push(`${sel('th')} {\n  background: ${headBg};\n  color: ${headColor};\n  border: none;\n  border-bottom: 1px solid #473d2e;\n  font-weight: 600;\n  letter-spacing: 0.05em;\n}`);
      parts.push(`${sel('td')} {\n  background: #17181c;\n  color: #e6e0d5;\n  border: none;\n  border-bottom: 1px solid ${rowBorder};\n}`);
    } else {
      const d = [];
      if (T.table.borderColor) d.push(`border-color: ${T.table.borderColor};`);
      if (T.table.radius) {
        parts.push(`${sel('table')} {\n  border-collapse: separate;\n  border-spacing: 0;\n  border-radius: ${T.table.radius};\n  overflow: hidden;\n}`);
      }
      if (T.table.headerBg) parts.push(`${sel('th')} {\n  background: ${T.table.headerBg};\n}`);
      parts.push(`${sel('th, td')} {\n${d.join('\n')}\n}`);
    }
  }

  if (T.hr) {
    const d = [];
    switch (T.hr.variant) {
      case 'dashed':
        d.push(`border: none; border-top: 1px dashed ${T.hr.color || 'var(--border-color)'};`);
        break;
      case 'gradient':
        d.push(`border: none; height: 1px; background: linear-gradient(90deg, transparent, ${T.hr.color || 'var(--accent-color)'}, transparent);`);
        break;
      case 'double':
        d.push(`border: none; border-top: 2px solid ${T.hr.color || 'var(--text-main)'}; border-bottom: 1px solid ${T.hr.secondaryColor || 'var(--border-color)'}; height: 3px; background: transparent;`);
        break;
      case 'morandi-dots':
        d.push(`border: none; height: 10px; margin: 28px 0; background-color: transparent; background-image: url("${MORANDI_THREE_DOTS_SVG}"); background-repeat: no-repeat; background-position: center center; background-size: 46px 10px;`);
        break;
      default:
        d.push(`border: none; border-top: 1px solid ${T.hr.color || 'var(--border-color)'};`);
        break;
    }
    parts.push(`${sel('hr')} {\n${d.join('\n')}\n}`);
  }

  if (T.img && T.img.radius) {
    parts.push(`${sel('img')} {\n  border-radius: ${T.img.radius};\n}`);
  }

  if (T.extraCss) parts.push(T.extraCss);

  return parts.join('\n');
}

// ── WeChat inline-style renderer ───────────────────────────────────────────

// Sub {primary} {secondary} {accentBg} {border} {text} {muted} {codeBg} {codeText} tokens.
function fill(str, colors) {
  return esc(str)
    .replace(/\{primary\}/g, colors.primary)
    .replace(/\{secondary\}/g, colors.secondary)
    .replace(/\{accentBg\}/g, colors.accentBg)
    .replace(/\{border\}/g, colors.border)
    .replace(/\{text\}/g, colors.text)
    .replace(/\{muted\}/g, colors.muted)
    .replace(/\{codeBg\}/g, colors.codeBg)
    .replace(/\{codeText\}/g, colors.codeText);
}

export function buildWechatTypo(theme, colors) {
  const T = theme.typography;
  if (!T) return {};
  const out = {};

  const heading = (tag, spec) => {
    if (!spec) return;
    const isPill = spec.variant === 'pill';
    const s = [isPill ? 'display: table' : 'display: block', `font-weight: ${spec.weight || 'bold'}`];
    if (spec.size) s.push(`font-size: ${spec.size}`);
    if (spec.fontFamily) s.push(`font-family: ${spec.fontFamily}`);
    if (spec.lineHeight) s.push(`line-height: ${spec.lineHeight}`);
    if (spec.letterSpacing) s.push(`letter-spacing: ${spec.letterSpacing}`);
    if (spec.align) s.push(`text-align: ${spec.align}`);
    if (spec.marginTop) s.push(`margin-top: ${spec.marginTop}`);
    if (spec.marginBottom) s.push(`margin-bottom: ${spec.marginBottom}`);
    switch (spec.variant) {
      case 'pill':
        s.push(`margin-left: auto`);
        s.push(`margin-right: auto`);
        s.push(`text-align: center`);
        s.push(`background-color: {primary}`);
        s.push(`color: #ffffff`);
        s.push(`border-radius: ${spec.radius || '9999px'}`);
        s.push(`padding: ${spec.padding || '6px 22px'}`);
        s.push(`line-height: 1.5`);
        s.push(`box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08)`);
        s.push(`max-width: 90%`);
        break;
      case 'bar':
        s.push(`border-left: ${spec.borderWidth || '4px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '{primary}'}`);
        s.push(`padding-left: 10px`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'underline':
        s.push(`border-bottom: ${spec.borderWidth || '2px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '{primary}'}`);
        s.push(`padding-bottom: 6px`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'editorial-double':
        s.push(`border-top: ${spec.topBorderWidth || '2px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '{primary}'}`);
        s.push(`border-bottom: ${spec.bottomBorderWidth || '1px'} solid ${spec.bottomBorderColor ? fill(spec.bottomBorderColor, colors) : (spec.borderColor ? fill(spec.borderColor, colors) : '{border}')}`);
        s.push(`padding: ${spec.padding || '12px 0'}`);
        s.push(`text-align: ${spec.align || 'center'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'editorial-rule':
        s.push(`border-bottom: ${spec.borderWidth || '1px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '{border}'}`);
        s.push(`padding: ${spec.padding || '0 0 10px 0'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'editorial-kicker':
        s.push(`border-top: ${spec.borderWidth || '2px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '{primary}'}`);
        s.push(`padding: ${spec.padding || '10px 0 0 0'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'editorial-inset':
        s.push(`background-color: ${spec.bg ? fill(spec.bg, colors) : '#141414'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '#f5f0e6'}`);
        s.push(`border-bottom: ${spec.borderWidth || '2px'} solid ${spec.borderColor ? fill(spec.borderColor, colors) : '#9a7b4f'}`);
        s.push(`border-radius: ${spec.radius || '0px'}`);
        s.push(`padding: ${spec.padding || '12px 18px'}`);
        s.push(`text-align: ${spec.align || 'left'}`);
        break;
      case 'broadsheet':
        s.push(`border-top: 3px double ${spec.borderColor ? fill(spec.borderColor, colors) : '#181512'}`);
        s.push(`border-bottom: 1px solid ${spec.bottomBorderColor ? fill(spec.bottomBorderColor, colors) : '#181512'}`);
        s.push(`padding: ${spec.padding || '16px 8px 14px'}`);
        s.push(`text-align: ${spec.align || 'center'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'ornament-line':
        s.push(`text-align: ${spec.align || 'center'}`);
        s.push(`padding: ${spec.padding || '0 0 18px 0'}`);
        s.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='10' viewBox='0 0 120 10'%3E%3Cline x1='0' y1='5' x2='48' y2='5' stroke='%23cbb89d' stroke-width='1'/%3E%3Cpolygon points='60,1 64,5 60,9 56,5' fill='%238a5a36'/%3E%3Cline x1='72' y1='5' x2='120' y2='5' stroke='%23cbb89d' stroke-width='1'/%3E%3C/svg%3E")`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: center bottom`);
        s.push(`background-size: 120px 10px`);
        s.push(`border-bottom: none`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'washi-seal':
        s.push(`display: table`);
        s.push(`margin-left: auto`);
        s.push(`margin-right: auto`);
        s.push(`text-align: center`);
        s.push(`background-color: ${spec.bg || '#fbf9f4'}`);
        s.push(`border: 3px double ${spec.borderColor ? fill(spec.borderColor, colors) : '#355949'}`);
        s.push(`padding: ${spec.padding || '11px 28px'}`);
        s.push(`border-radius: 2px`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '#2f4e40'}`);
        break;
      case 'bamboo-dash':
        s.push(`border-bottom: 1.5px dashed ${spec.borderColor ? fill(spec.borderColor, colors) : '#b7c4ba'}`);
        s.push(`padding: ${spec.padding || '0 0 9px 0'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'swiss-block':
        s.push(`display: inline-block`);
        s.push(`background-color: ${spec.bg || '#0047ab'}`);
        s.push(`color: ${spec.color || '#ffffff'}`);
        s.push(`padding: ${spec.padding || '10px 20px'}`);
        s.push(`border-left: 5px solid ${spec.shadowColor || '#111111'}`);
        s.push(`text-align: left`);
        break;
      case 'swiss-stripe':
        s.push(`padding: ${spec.padding || '0 0 10px 0'}`);
        s.push(`background-image: linear-gradient(90deg, ${spec.borderColor ? fill(spec.borderColor, colors) : '#0047ab'} 0, ${spec.borderColor ? fill(spec.borderColor, colors) : '#0047ab'} 48px, ${spec.secondaryColor || '#e2e8f0'} 48px, ${spec.secondaryColor || '#e2e8f0'} 100%)`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: left bottom`);
        s.push(`background-size: 100% 3px`);
        s.push(`border-bottom: none`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        break;
      case 'salon-crest':
        s.push(`text-align: center`);
        s.push(`padding: ${spec.padding || '24px 0 6px 0'}`);
        s.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='12' viewBox='0 0 96 12'%3E%3Cline x1='8' y1='6' x2='40' y2='6' stroke='%23d8b8c0' stroke-width='1'/%3E%3Cpolygon points='48,1.5 52.5,6 48,10.5 43.5,6' fill='none' stroke='%237c2d42' stroke-width='1'/%3E%3Cline x1='56' y1='6' x2='88' y2='6' stroke='%23d8b8c0' stroke-width='1'/%3E%3C/svg%3E")`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: center top`);
        s.push(`background-size: 96px 12px`);
        s.push(`border-top: none`);
        s.push(`border-bottom: none`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '#6d2136'}`);
        break;
      case 'salon-ribbon':
        s.push(`display: table`);
        s.push(`margin-left: auto`);
        s.push(`margin-right: auto`);
        s.push(`text-align: center`);
        s.push(`background-color: ${spec.bg || '#f8f0f2'}`);
        s.push(`border: 1px solid ${spec.borderColor || '#e8d4d9'}`);
        s.push(`border-radius: ${spec.radius || '4px'}`);
        s.push(`padding: ${spec.padding || '7px 22px'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '#6d2136'}`);
        break;
      case 'obsidian-gold':
        s.push(`padding: ${spec.padding || '0 0 14px 0'}`);
        s.push(`background-image: linear-gradient(90deg, ${spec.borderColor || '#cfa86e'} 0%, rgba(207, 168, 110, 0.14) 100%)`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: left bottom`);
        s.push(`background-size: 100% 2px`);
        s.push(`border-bottom: none`);
        s.push(`color: ${spec.color || '#f6f1e7'}`);
        break;
      case 'obsidian-plate':
        s.push(`background-color: ${spec.bg || '#1e1f24'}`);
        s.push(`color: ${spec.color || '#e5c896'}`);
        s.push(`border-top: 1.5px solid ${spec.borderColor || '#cfa86e'}`);
        s.push(`border-bottom: 1px solid ${spec.bottomBorderColor || '#2f2d28'}`);
        s.push(`padding: ${spec.padding || '10px 16px'}`);
        break;
      case 'morandi-dots':
        s.push(`text-align: ${spec.align || 'center'}`);
        s.push(`padding: ${spec.padding || '26px 0 6px 0'}`);
        s.push(`background-image: url("${MORANDI_THREE_DOTS_SVG}")`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: center 4px`);
        s.push(`background-size: 46px 10px`);
        s.push(`border-top: none`);
        s.push(`border-bottom: none`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '#222222'}`);
        break;
      case 'icon':
        s.push(`text-align: center`);
        s.push(`line-height: ${spec.lineHeight || '2.4em'}`);
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{text}'}`);
        s.push(`background-image: url("${spec.iconUrl || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 32' fill='none'%3E%3Cpath d='M4 28L18 8L28 22L34 14L44 28H4Z' fill='%232775b6' fill-opacity='0.18' stroke='%232775b6' stroke-width='2.5' stroke-linejoin='round'/%3E%3Ccircle cx='36' cy='8' r='3' fill='%232775b6' fill-opacity='0.45'/%3E%3C/svg%3E"}")`);
        s.push(`background-position: center top`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-size: ${spec.iconSize || '30px'} ${spec.iconSize || '30px'}`);
        s.push(`padding-top: ${spec.textMarginTop || '38px'}`);
        s.push(`padding-bottom: 0`);
        s.push(`padding-left: 0`);
        s.push(`padding-right: 0`);
        break;
      default:
        s.push(`color: ${spec.color ? fill(spec.color, colors) : '{primary}'}`);
        break;
    }
    out[tag] = fill(s.join('; '), colors);
  };
  heading('h1', T.h1);
  heading('h2', T.h2);
  heading('h3', T.h3);
  heading('h4', T.h4);
  heading('h5', T.h5);
  heading('h6', T.h6);

  if (T.p) {
    const s = [];
    if (T.p.fontFamily) s.push(`font-family: ${T.p.fontFamily}`);
    if (T.p.size) s.push(`font-size: ${T.p.size}`);
    if (T.p.lineHeight) s.push(`line-height: ${T.p.lineHeight}`);
    if (T.p.letterSpacing) s.push(`letter-spacing: ${T.p.letterSpacing}`);
    if (T.p.justify) s.push(`text-align: justify`);
    if (T.p.color) s.push(`color: ${fill(T.p.color, colors)}`);
    s.push(`margin-top: ${T.p.marginTop || '0px'}`);
    s.push(`margin-bottom: ${T.p.marginBottom || '12px'}`);
    if (T.p.padding) {
      s.push(`padding: ${T.p.padding}`);
    } else {
      s.push(`padding-top: 0px`);
      s.push(`padding-bottom: 0px`);
    }
    if (s.length) out['p'] = fill(s.join('; '), colors);
  }

  if (T.strong) {
    const ss = [`color: ${T.strong.color ? fill(T.strong.color, colors) : colors.primary}`, `font-weight: ${T.strong.weight || 700}`];
    if (T.strong.highlightBg) {
      ss.push(`background-image: linear-gradient(180deg, transparent 56%, ${T.strong.highlightBg} 56%, ${T.strong.highlightBg} 95%, transparent 95%)`);
      ss.push(`padding: 0 3px`);
      ss.push(`border-radius: 2px`);
    }
    if (T.strong.underlineColor) {
      ss.push(`border-bottom: 1.5px solid ${T.strong.underlineColor}`);
      ss.push(`padding-bottom: 1px`);
    }
    out['strong'] = ss.join('; ') + ';';
  }

  if (T.mark) {
    const ms = [];
    if (T.mark.color) ms.push(`color: ${fill(T.mark.color, colors)}`);
    if (T.mark.highlightBg) {
      ms.push(`background-color: transparent`);
      ms.push(`background-image: linear-gradient(180deg, transparent 56%, ${T.mark.highlightBg} 56%, ${T.mark.highlightBg} 95%, transparent 95%)`);
      ms.push(`padding: 0 3px`);
      ms.push(`border-radius: 2px`);
    }
    if (ms.length) out['mark'] = ms.join('; ') + ';';
  }

  if (T.em) {
    out['em'] = `color: ${T.em.color ? fill(T.em.color, colors) : colors.primary}; font-style: italic;`;
  }

  if (T.a) {
    const s = [];
    if (T.a.color) s.push(`color: ${fill(T.a.color, colors)}`);
    if (T.a.underline) {
      s.push(`text-decoration: none`);
      s.push(`border-bottom: 1px solid ${fill(T.a.underlineColor || T.a.color || '{primary}', colors)}`);
      s.push(`padding-bottom: 1px`);
    }
    if (s.length) out['a'] = fill(s.join('; '), colors);
  }

  if (T.blockquote) {
    const s = ['margin: 18px 0'];
    if (T.blockquote.fontFamily) s.push(`font-family: ${T.blockquote.fontFamily}`);
    if (T.blockquote.fontStyle) s.push(`font-style: ${T.blockquote.fontStyle}`);
    if (T.blockquote.align) s.push(`text-align: ${T.blockquote.align}`);
    switch (T.blockquote.variant) {
      case 'card':
        s.push(`border: 1px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{primary}'}`);
        s.push(`border-radius: ${T.blockquote.radius || '10px'}`);
        break;
      case 'striped':
        s.push(`border-radius: ${T.blockquote.radius || '8px'}`);
        break;
      case 'editorial-rules':
        s.push(`border-left: none`);
        s.push(`border-right: none`);
        s.push(`border-top: 1px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{border}'}`);
        s.push(`border-bottom: 1px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{border}'}`);
        s.push(`border-radius: 0`);
        break;
      case 'editorial-hairline':
        s.push(`border-left: ${T.blockquote.borderWidth || '1.5px'} solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{primary}'}`);
        s.push(`border-radius: 0`);
        break;
      case 'editorial-folio':
        s.push(`border-left: none`);
        s.push(`border-right: none`);
        s.push(`border-top: 2px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{primary}'}`);
        s.push(`border-bottom: 1px solid ${T.blockquote.bottomBorderColor ? fill(T.blockquote.bottomBorderColor, colors) : '{border}'}`);
        s.push(`border-radius: 0`);
        break;
      case 'pullquote-mark':
        s.push(`border: none`);
        s.push(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='22' viewBox='0 0 30 22'%3E%3Cpath d='M12.2 2C6.4 3.2 2.8 7.4 2.8 13.4V20.5H11.4V12.2H7.2C7.4 8.9 9.2 6.6 12.8 5.4L12.2 2ZM26.2 2C20.4 3.2 16.8 7.4 16.8 13.4V20.5H25.4V12.2H21.2C21.4 8.9 23.2 6.6 26.8 5.4L26.2 2Z' fill='%23b58d5e' fill-opacity='0.78'/%3E%3C/svg%3E")`);
        s.push(`background-repeat: no-repeat`);
        s.push(`background-position: 6px 14px`);
        s.push(`background-size: 28px 20px`);
        s.push(`border-radius: 0`);
        break;
      case 'washi-card':
        s.push(`border: 1px dashed ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '#b7c4ba'}`);
        s.push(`border-radius: 3px`);
        break;
      case 'swiss-offset':
        s.push(`border-top: 1px solid ${T.blockquote.frameColor || '#111111'}`);
        s.push(`border-bottom: 1px solid #d4d4d8`);
        s.push(`border-left: 3px solid ${T.blockquote.shadowColor || '#0047ab'}`);
        s.push(`border-right: none`);
        s.push(`border-radius: 0`);
        break;
      case 'salon-frame':
        s.push(`border: 1px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '#ead8dc'}`);
        s.push(`border-radius: ${T.blockquote.radius || '12px'}`);
        s.push(`text-align: center`);
        break;
      case 'obsidian-velvet':
        s.push(`border: 1px solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '#3d3324'}`);
        s.push(`border-radius: ${T.blockquote.radius || '6px'}`);
        break;
      default:
        s.push(`border-left: ${T.blockquote.borderWidth || '4px'} solid ${T.blockquote.borderColor ? fill(T.blockquote.borderColor, colors) : '{primary}'}`);
        s.push(`border-radius: ${T.blockquote.radius || '0 8px 8px 0'}`);
        break;
    }
    s.push(`background-color: ${T.blockquote.bg ? fill(T.blockquote.bg, colors) : '{accentBg}'}`);
    s.push(`color: ${T.blockquote.textColor ? fill(T.blockquote.textColor, colors) : '{muted}'}`);
    s.push(`padding: ${T.blockquote.padding || '14px 20px'}`);
    out['blockquote'] = fill(s.join('; '), colors);
    const bp = [
      'margin-top: 0px',
      'margin-bottom: 0px',
      'padding-top: 0px',
      'padding-bottom: 0px',
      `color: ${fill(T.blockquote.textColor || '{muted}', colors)}`
    ];
    if (T.blockquote.fontFamily) bp.push(`font-family: ${T.blockquote.fontFamily}`);
    if (T.blockquote.align) bp.push(`text-align: ${T.blockquote.align}`);
    out['blockquoteP'] = bp.join('; ') + ';';
  }

  if (T.code) {
    const s = [];
    s.push(`font-family: monospace`);
    if (T.code.color) s.push(`color: ${fill(T.code.color, colors)}`);
    if (T.code.bg) s.push(`background-color: ${fill(T.code.bg, colors)}`);
    if (T.code.size) s.push(`font-size: ${T.code.size}`);
    if (T.code.radius) s.push(`border-radius: ${T.code.radius}`);
    if (T.code.padding) s.push(`padding: ${T.code.padding}`);
    if (T.code.border) s.push(`border: ${fill(T.code.border, colors)}`);
    out['code'] = fill(s.join('; '), colors);
  }

  if (T.hr) {
    if (T.hr.variant === 'double') {
      out['hr'] = fill(`border: none; border-top: 2px solid ${T.hr.color || '{text}'}; border-bottom: 1px solid ${T.hr.secondaryColor || '{border}'}; height: 3px; margin: 26px 0; display: block;`, colors);
    } else if (T.hr.variant === 'dashed') {
      out['hr'] = fill(`border: none; border-top: 1px dashed ${T.hr.color || '{border}'}; margin: 24px 0; display: block;`, colors);
    } else if (T.hr.variant === 'gradient') {
      out['hr'] = fill(`border: none; height: 1px; background-color: ${T.hr.color || '{border}'}; background-image: linear-gradient(90deg, transparent, ${T.hr.color || '{primary}'}, transparent); margin: 24px 0; display: block;`, colors);
    } else if (T.hr.variant === 'morandi-dots') {
      out['hrVariant'] = 'morandi-dots';
      out['hrDots'] = [
        fill(T.hr.tertiaryColor || '#f4f6f4', colors),
        fill(T.hr.secondaryColor || '#dfe5e1', colors),
        fill(T.hr.color || '#6b8576', colors)
      ];
      out['hr'] = `border: none; height: 10px; margin: 28px 0; display: block; background-color: transparent; background-image: url("${MORANDI_THREE_DOTS_SVG}"); background-repeat: no-repeat; background-position: center center; background-size: 46px 10px;`;
    } else {
      out['hr'] = fill(`border: none; border-top: 1px solid ${T.hr.color || '{border}'}; margin: 24px 0; display: block;`, colors);
    }
  }

  if (T.table) {
    if (T.table.headerBg) {
      out['th'] = `background-color: ${fill(T.table.headerBg, colors)}; color: ${fill(T.table.headerColor || '{text}', colors)}; font-weight: bold;`;
    }
    if (['booktabs', 'swiss-grid', 'striped-soft', 'salon-soft', 'obsidian-gallery'].includes(T.table.variant)) {
      out['tableVariant'] = T.table.variant;
      out['tableRuleColor'] = fill(T.table.ruleColor || '{text}', colors);
      out['tableRowBorder'] = fill(T.table.borderColor || '{border}', colors);
      out['tableHeaderBg'] = fill(T.table.headerBg || 'transparent', colors);
      out['tableHeaderColor'] = fill(T.table.headerColor || '{text}', colors);
      out['tableStripeBg'] = fill(T.table.stripeBg || 'transparent', colors);
    }
  }

  return out;
}

// ── injector ───────────────────────────────────────────────────────────────

export function injectThemeTypographyCss() {
  const css = themes.filter((t) => t.typography).map(buildThemeTypoCss).join('\n');
  let el = document.getElementById('nicemd-theme-typography');
  if (!el) {
    el = document.createElement('style');
    el.id = 'nicemd-theme-typography';
    document.head.appendChild(el);
  }
  el.textContent = css;
}

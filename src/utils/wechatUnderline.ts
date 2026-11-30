/**
 * WeChat MP Editor Underline Style Normalizer
 *
 * WeChat Official Account's editor (UEditor / ProseMirror paste sanitizer)
 * treats `<u>` / `<ins>` strictly as native plain-underline marks and strips
 * custom inline styles (`border-bottom`, `padding`, `background`, `linear-gradient`,
 * `data:image/svg+xml`, `text-decoration: none`, etc.) from `<u>`.
 *
 * Converting underline elements to `<span>` and normalizing WeChat-stripped CSS
 * (`data:image/svg+xml`, `underline wavy`, `background` shorthands, `linear-gradient`
 * without `background-color` fallback) preserves underline materials 1:1 on paste.
 */

export interface NormalizeUnderlineOptions {
  /** Ensure a fallback `text-decoration: underline` when no underline/border/highlight is present. */
  ensureUnderlineIfEmpty?: boolean;
  /** Optional color override when an element has no explicit color. */
  defaultColor?: string;
}

function pushDeclaration(raw: string, out: Array<[string, string]>): void {
  const trimmed = raw.trim();
  if (!trimmed) return;
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx <= 0) return;
  const prop = trimmed.slice(0, colonIdx).trim().toLowerCase();
  const val = trimmed.slice(colonIdx + 1).trim();
  if (!prop || !val) return;
  out.push([prop, val]);
}

export function parseInlineStyleDeclarations(styleStr: string): Array<[string, string]> {
  if (!styleStr || typeof styleStr !== 'string') return [];
  const result: Array<[string, string]> = [];
  let current = '';
  let parenDepth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < styleStr.length; i++) {
    const ch = styleStr[i];
    if (quote) {
      if (ch === quote && styleStr[i - 1] !== '\\') {
        quote = null;
      }
      current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;

    if (ch === ';' && parenDepth === 0) {
      pushDeclaration(current, result);
      current = '';
      continue;
    }
    current += ch;
  }

  if (current.trim()) {
    pushDeclaration(current, result);
  }
  return result;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const normalized = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean;
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return hex;
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function extractColorFromSvgDataUri(value: string): string | null {
  const normalized = value.replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'");
  let decoded = normalized;
  try {
    decoded = decodeURIComponent(normalized);
  } catch {
    decoded = normalized;
  }
  const strokeMatch = decoded.match(/stroke\s*=\s*["']([^"']+)["']/i);
  if (!strokeMatch) return null;
  const stroke = strokeMatch[1].trim();
  if (!stroke || stroke.toLowerCase() === 'none') return null;
  const opacityMatch = decoded.match(/stroke-opacity\s*=\s*["']([0-9.]+)["']/i);
  if (opacityMatch && stroke.startsWith('#')) {
    const alpha = parseFloat(opacityMatch[1]);
    if (!Number.isNaN(alpha) && alpha > 0 && alpha < 1) {
      return hexToRgba(stroke, alpha);
    }
  }
  return stroke;
}

function extractFirstColorToken(value: string): string | null {
  if (!value) return null;
  const colorMatches = value.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g);
  if (!colorMatches || colorMatches.length === 0) return null;
  return colorMatches[0].trim();
}

function softenHighlightColor(color: string): string {
  const rgbaMatch = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i);
  if (rgbaMatch) {
    const [, r, g, b, aRaw] = rgbaMatch;
    const a = parseFloat(aRaw);
    if (!Number.isNaN(a)) {
      const nextA = a > 0.3 ? Math.max(0.28, Number((a * 0.58).toFixed(2))) : a;
      return `rgba(${r}, ${g}, ${b}, ${nextA})`;
    }
  }
  if (color.startsWith('#')) {
    return hexToRgba(color, 0.42);
  }
  return color;
}

export function buildWeChatWavyUnderlineImage(color: string): string {
  const safeColor = (color || '#475569').trim();
  return (
    `linear-gradient(135deg, transparent 21%, ${safeColor} 26%, ${safeColor} 40%, transparent 45%), ` +
    `linear-gradient(45deg, transparent 55%, ${safeColor} 60%, ${safeColor} 74%, transparent 79%)`
  );
}

export function buildWeChatWavyUnderlineCss(
  color: string,
  waveWidth = 8,
  waveHeight = 4
): string {
  const w = Math.max(8, Math.round(waveWidth));
  const h = Math.max(4, Math.round(waveHeight));
  const padBottom = h + 2;
  return (
    `background-image: ${buildWeChatWavyUnderlineImage(color)}; ` +
    `background-repeat: repeat-x; ` +
    `background-position: 0 100%; ` +
    `background-size: ${w}px ${h}px; ` +
    `padding-bottom: ${padBottom}px;`
  );
}

function extractWaveDimensions(rawBg: string, bgSizeAttr: string): [number, number] {
  const sizeMatch = bgSizeAttr.match(/(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/i);
  if (sizeMatch) {
    const w = Math.round(parseFloat(sizeMatch[1]));
    if (w >= 12) return [10, 5];
    return [8, 4];
  }
  const svgWMatch = rawBg.match(/width\s*=\s*["']?(\d+)/i);
  if (svgWMatch && parseInt(svgWMatch[1], 10) >= 12) {
    return [10, 5];
  }
  return [8, 4];
}

function isBottomRepeatingLineGradient(styleMap: Map<string, string>): boolean {
  const repeat = (styleMap.get('background-repeat') || '').toLowerCase();
  if (repeat.includes('repeat-x')) return true;
  const pos = (styleMap.get('background-position') || '').toLowerCase();
  if (pos.includes('100%') || pos.includes('bottom')) return true;
  const size = (styleMap.get('background-size') || '').toLowerCase();
  const sizeMatch = size.match(/(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/);
  if (sizeMatch && parseFloat(sizeMatch[2]) <= 12) return true;
  return false;
}

/**
 * Normalizes an inline style string on an underline / highlight element (`<u>`, `<ins>`,
 * or `<span data-tag="u">`) so all visual styles survive WeChat Official Account paste.
 */
export function normalizeUnderlineStyleForWeChat(
  styleAttr: string,
  options: NormalizeUnderlineOptions = {}
): string {
  const declarations = parseInlineStyleDeclarations(styleAttr);
  const styleMap = new Map<string, string>();
  for (const [prop, val] of declarations) {
    styleMap.set(prop, val);
  }

  let wavyColor: string | null = null;
  let wavyDimensions: [number, number] = [8, 4];
  let hasSvgWavy = false;
  let hasCssWavy = false;

  const existingBgSize = styleMap.get('background-size') || '';
  const bgImage = styleMap.get('background-image') || '';
  if (/data:image\/svg\+xml/i.test(bgImage)) {
    hasSvgWavy = true;
    wavyColor = extractColorFromSvgDataUri(bgImage) || '#475569';
    wavyDimensions = extractWaveDimensions(bgImage, existingBgSize);
    styleMap.delete('background-image');
    styleMap.delete('background-repeat');
    styleMap.delete('background-position');
    styleMap.delete('background-size');
  }

  const bgShorthand = styleMap.get('background') || '';
  if (bgShorthand) {
    if (/data:image\/svg\+xml/i.test(bgShorthand)) {
      hasSvgWavy = true;
      wavyColor = wavyColor || extractColorFromSvgDataUri(bgShorthand) || '#475569';
      wavyDimensions = extractWaveDimensions(bgShorthand, existingBgSize);
      styleMap.delete('background');
      styleMap.delete('background-repeat');
      styleMap.delete('background-position');
      styleMap.delete('background-size');
    } else if (/gradient\(/i.test(bgShorthand)) {
      // Split `background: linear-gradient(...)` into `background-image` + safe `background-color` fallback
      styleMap.delete('background');
      if (!styleMap.has('background-image')) {
        styleMap.set('background-image', bgShorthand);
      }
      if (!styleMap.has('background-color') && !isBottomRepeatingLineGradient(styleMap)) {
        const stopColor = extractFirstColorToken(bgShorthand);
        if (stopColor) {
          styleMap.set('background-color', softenHighlightColor(stopColor));
        }
      }
    } else if (!/url\(/i.test(bgShorthand)) {
      // Convert solid color `background: ...` shorthand into explicit `background-color`
      styleMap.delete('background');
      if (!styleMap.has('background-color')) {
        styleMap.set('background-color', bgShorthand);
      }
    }
  }

  const textDec = styleMap.get('text-decoration') || '';
  const textDecStyle = styleMap.get('text-decoration-style') || '';
  if (/\bwavy\b/i.test(textDec) || /\bwavy\b/i.test(textDecStyle)) {
    hasCssWavy = true;
    wavyColor =
      wavyColor ||
      extractFirstColorToken(textDec) ||
      styleMap.get('text-decoration-color') ||
      '#475569';
    styleMap.delete('text-decoration');
    styleMap.delete('text-decoration-line');
    styleMap.delete('text-decoration-style');
    styleMap.delete('text-decoration-color');
    styleMap.delete('text-underline-offset');
    styleMap.delete('text-decoration-thickness');
  }

  if ((hasSvgWavy || hasCssWavy) && !styleMap.has('border-bottom')) {
    const [waveW, waveH] = wavyDimensions;
    styleMap.set('background-image', buildWeChatWavyUnderlineImage(wavyColor || '#475569'));
    styleMap.set('background-repeat', 'repeat-x');
    styleMap.set('background-position', '0 100%');
    styleMap.set('background-size', `${waveW}px ${waveH}px`);
    const padBottom = styleMap.get('padding-bottom');
    const minPad = waveH + 2;
    if (!padBottom || parseFloat(padBottom) < minPad) {
      styleMap.set('padding-bottom', `${minPad}px`);
    }
  }

  const finalBgImage = styleMap.get('background-image') || '';
  if (
    /gradient\(/i.test(finalBgImage) &&
    !styleMap.has('background-color') &&
    !isBottomRepeatingLineGradient(styleMap)
  ) {
    const stopColor = extractFirstColorToken(finalBgImage);
    if (stopColor) {
      styleMap.set('background-color', softenHighlightColor(stopColor));
    }
  }

  const hasVisualUnderlineOrHighlight =
    styleMap.has('border-bottom') ||
    styleMap.has('border-bottom-style') ||
    styleMap.has('background-color') ||
    styleMap.has('background-image') ||
    styleMap.has('background');

  if (hasVisualUnderlineOrHighlight) {
    // On <span>, `text-decoration: none` is redundant and can confuse some paste filters
    if ((styleMap.get('text-decoration') || '').toLowerCase() === 'none') {
      styleMap.delete('text-decoration');
    }
  } else if (options.ensureUnderlineIfEmpty) {
    const existingDec = styleMap.get('text-decoration') || '';
    if (!existingDec) {
      styleMap.set('text-decoration', 'underline');
    }
  }

  if (options.defaultColor && !styleMap.has('color')) {
    styleMap.set('color', options.defaultColor);
  }

  if (!styleMap.has('display')) {
    styleMap.set('display', 'inline');
  }

  const orderedEntries = Array.from(styleMap.entries());
  return orderedEntries.map(([prop, val]) => `${prop}: ${val}`).join('; ') + (orderedEntries.length ? ';' : '');
}

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  dimgray: '#696969',
  dimgrey: '#696969',
  gray: '#808080',
  grey: '#808080',
  slategray: '#708090',
  darkslategray: '#2f4f4f',
  navy: '#000080',
  midnightblue: '#191970',
  maroon: '#800000',
  darkgreen: '#006400',
  brown: '#a52a2a',
  charcoal: '#36454f',
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function parseCssColor(raw: string): RgbaColor | null {
  if (!raw || typeof raw !== 'string') return null;
  let value = raw.trim().toLowerCase();
  if (!value || value === 'transparent' || value === 'inherit' || value === 'initial' || value === 'currentcolor' || value.startsWith('var(')) {
    return null;
  }
  if (NAMED_COLORS[value]) {
    value = NAMED_COLORS[value];
  }

  // Hex: #rgb, #rgba, #rrggbb, #rrggbbaa
  const hexMatch = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }

  // rgb() / rgba()
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value);
  if (rgbMatch) {
    const r = clamp(Math.round(Number(rgbMatch[1])), 0, 255);
    const g = clamp(Math.round(Number(rgbMatch[2])), 0, 255);
    const b = clamp(Math.round(Number(rgbMatch[3])), 0, 255);
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      const rawA = rgbMatch[4];
      a = rawA.endsWith('%') ? clamp(parseFloat(rawA) / 100, 0, 1) : clamp(parseFloat(rawA), 0, 1);
    }
    return { r, g, b, a };
  }

  return null;
}

/**
 * WCAG 2.1 relative luminance in [0, 1].
 */
export function relativeLuminance(c: RgbaColor): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: h * 360, s, l };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c; gp = x; bp = 0;
  } else if (hue < 120) {
    rp = x; gp = c; bp = 0;
  } else if (hue < 180) {
    rp = 0; gp = c; bp = x;
  } else if (hue < 240) {
    rp = 0; gp = x; bp = c;
  } else if (hue < 300) {
    rp = x; gp = 0; bp = c;
  } else {
    rp = c; gp = 0; bp = x;
  }

  return {
    r: clamp(Math.round((rp + m) * 255), 0, 255),
    g: clamp(Math.round((gp + m) * 255), 0, 255),
    b: clamp(Math.round((bp + m) * 255), 0, 255),
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  const hex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function rgbChroma(r: number, g: number, b: number): number {
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
}

/**
 * Identify vivid mid-bright accent badges (e.g. #f5c249, #fde047, #6ee7b7, #fbbf24)
 * that should stay vivid in dark mode and preserve dark ink inside them for contrast.
 */
export function isVividBrightAccentColor(parsed: RgbaColor): boolean {
  if (!parsed || parsed.a < 0.7) return false;
  const lum = relativeLuminance(parsed);
  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
  const { s } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  return chroma >= 0.36 && s >= 0.55 && lum >= 0.44 && lum <= 0.86;
}

/**
 * Lift low-luminance ink colors so they remain crisp and legible on dark preview canvases
 * (#191919 WeChat dark mode and #252A36 Charcoal Slate desktop preview).
 */
export function adaptTextColorForDarkPreview(rawColor: string): string {
  const parsed = parseCssColor(rawColor);
  if (!parsed || parsed.a < 0.08) return rawColor;

  const lum = relativeLuminance(parsed);
  // Already sufficiently bright for dark canvas (covers #e96900 L=0.274 so Typora Vue inline code lifts crisply)
  if (lum >= 0.33) return rawColor;

  const { h, s } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);

  // Neutral dark ink (black / charcoal / cool slate grays like #1f2328, #1e293b, #475569)
  if (chroma < 0.13 || s < 0.16) {
    if (lum < 0.05) return parsed.a < 0.99 ? `rgba(236, 241, 248, ${parsed.a})` : '#ECF1F8';
    if (lum < 0.12) return parsed.a < 0.99 ? `rgba(212, 220, 232, ${parsed.a})` : '#D4DCE8';
    return parsed.a < 0.99 ? `rgba(176, 188, 206, ${parsed.a})` : '#B0BCCE';
  }

  // Saturated dark/mid brand hue (e.g. deep indigo, forest green, crimson, warm orange #e96900)
  const targetLightness = lum < 0.08 ? 0.74 : lum < 0.22 ? 0.70 : 0.72;
  const targetSat = clamp(s * 0.92, 0.35, 0.78);
  const liftedHex = hslToHex(h, targetSat, targetLightness);
  if (parsed.a < 0.99) {
    const lifted = parseCssColor(liftedHex)!;
    return `rgba(${lifted.r}, ${lifted.g}, ${lifted.b}, ${parsed.a})`;
  }
  return liftedHex;
}

/**
 * Adapt bright light-paper backgrounds inside preview blocks and material cards
 * to refined dark surfaces (neutral slate or hue-preserving translucent dark tints).
 */
export function adaptSurfaceBgForDarkPreview(rawColor: string, isRootSurface = false): string {
  const parsed = parseCssColor(rawColor);
  if (!parsed || parsed.a < 0.05) return rawColor;

  // Vivid mid-bright accent badges stay vivid so badges/tags keep visual identity
  if (!isRootSurface && isVividBrightAccentColor(parsed)) {
    return rawColor;
  }

  const lum = relativeLuminance(parsed);
  if (lum < 0.62) return rawColor;

  if (isRootSurface) {
    return 'transparent';
  }

  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
  const { h, s } = rgbToHsl(parsed.r, parsed.g, parsed.b);

  // Neutral white / off-white / light slate card surfaces
  if (chroma < 0.07 || s < 0.14) {
    return lum > 0.94 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.07)';
  }

  // Tinted pastel paper surfaces (e.g. #f4f8ff, #fefce8, #fff5f5, #f2fbf6, #faf6f7)
  // -> preserve their hue as a tasteful translucent dark tint
  const tint = hslToRgb(h, clamp(s * 0.85, 0.42, 0.78), 0.56);
  const alpha = parsed.a < 0.9 ? clamp(parsed.a * 0.25, 0.08, 0.22) : 0.14;
  return `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${alpha})`;
}

/**
 * Soften bright white/light-gray/pastel borders or horizontal dividers so they don't glare in dark mode.
 */
export function adaptBorderColorForDarkPreview(rawColor: string, isAccentBar = false): string {
  const parsed = parseCssColor(rawColor);
  if (!parsed || parsed.a < 0.05) return rawColor;

  const lum = relativeLuminance(parsed);
  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
  const isNeutral = chroma < 0.14;

  // Neutral light borders (#d0d7de, #d8dee4, #dfe2e5, #eaecef, #e2e8f0, #ffffff) -> soft hairline
  if (isNeutral && lum > 0.45) {
    return isAccentBar ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)';
  }
  // Very dark borders (#000, #1f2328, #0f172a) -> subtle light edge
  if (isNeutral && lum < 0.08) {
    return isAccentBar ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 255, 255, 0.2)';
  }
  // Tinted pastel borders (e.g. #bfdbfe, #fed7aa, #fecaca, #bbf7d0, #dfd3bf) -> translucent hue border
  if (!isNeutral && lum > 0.62) {
    const { h, s } = rgbToHsl(parsed.r, parsed.g, parsed.b);
    const tint = hslToRgb(h, clamp(s * 0.85, 0.42, 0.78), 0.62);
    return `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${isAccentBar ? 0.46 : 0.32})`;
  }
  // Dark saturated brand border -> lift slightly
  if (lum < 0.14 && !isNeutral) {
    return adaptTextColorForDarkPreview(rawColor);
  }
  return rawColor;
}

const COLOR_TOKEN_REGEX = /(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)|\b(?:black|white|darkgray|darkgrey|dimgray|dimgrey|gray|grey|slategray|darkslategray|navy|midnightblue|maroon|darkgreen|brown)\b)/gi;

function adaptBorderShorthand(value: string, isAccentBar = false): string {
  return value.replace(COLOR_TOKEN_REGEX, (token) => adaptBorderColorForDarkPreview(token, isAccentBar));
}

function extractInlineBgColor(styleAttr: string): RgbaColor | null {
  const bgMatch = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i.exec(styleAttr);
  if (!bgMatch) return null;
  const raw = bgMatch[1].replace(/\s*!important\s*$/i, '').trim();
  if (/url\(|gradient\(/i.test(raw)) return null;
  return parseCssColor(raw);
}

function adaptGradientStopColorForDarkPreview(token: string): string {
  const parsed = parseCssColor(token);
  if (!parsed || parsed.a < 0.02) return token;

  const lum = relativeLuminance(parsed);
  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
  const { h, s } = rgbToHsl(parsed.r, parsed.g, parsed.b);

  // 1. Bright pastel highlighter or white/off-white gradient stop (e.g. rgba(254, 240, 138, 0.78), #fffdf7)
  //    Keep subtle white grid lines (a < 0.28) untouched.
  if (lum >= 0.62 && parsed.a >= 0.32) {
    if (chroma < 0.08 || s < 0.14) {
      const alpha = clamp(Number((parsed.a * 0.14).toFixed(2)), 0.06, 0.14);
      return `rgba(255, 255, 255, ${alpha})`;
    }
    const tint = hslToRgb(h, clamp(s * 0.85, 0.45, 0.78), 0.50);
    const alpha = clamp(Number(Math.min(parsed.a * 0.48, 0.34).toFixed(2)), 0.22, 0.34);
    return `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${alpha})`;
  }

  // 2. Dark translucent texture dots / stripes (e.g. cotton-weave rgba(53,89,73,0.14), prussian-grid rgba(0,71,171,0.16), gallery-ledger rgba(143,71,91,0.06))
  //    Lift luminance so subtle textures stay visible on dark paper instead of disappearing.
  if (lum < 0.26 && parsed.a > 0 && parsed.a <= 0.45) {
    if (chroma < 0.08 || s < 0.14) {
      const alpha = clamp(Number((parsed.a * 1.65).toFixed(2)), 0.14, 0.26);
      return `rgba(226, 232, 240, ${alpha})`;
    }
    const lifted = hslToRgb(h, clamp(s * 0.82, 0.32, 0.72), 0.68);
    const alpha = clamp(Number((parsed.a * 1.65).toFixed(2)), 0.16, 0.32);
    return `rgba(${lifted.r}, ${lifted.g}, ${lifted.b}, ${alpha})`;
  }

  return token;
}

/**
 * Adapt CSS gradient values (`background-image` or `background` with `gradient(...)`)
 * so pastel highlighters remain readable under light text and subtle dark textures remain visible on dark surfaces.
 */
export function adaptBackgroundImageForDarkPreview(value: string): string {
  if (!value || !/gradient\(/i.test(value)) return value;
  return value.replace(COLOR_TOKEN_REGEX, (token) => adaptGradientStopColorForDarkPreview(token));
}

function adaptBoxShadowForDarkPreview(value: string): string {
  if (!value || value === 'none') return value;
  return value.replace(COLOR_TOKEN_REGEX, (token) => {
    const parsed = parseCssColor(token);
    if (!parsed || parsed.a < 0.75) return token;
    const lum = relativeLuminance(parsed);
    const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
    // Solid dark hard-offset shadows (#000 / #111 / #18181b / #0f172a) vanish on dark cards -> subtle crisp rim
    if (lum < 0.08 && chroma < 0.14) {
      return 'rgba(255, 255, 255, 0.18)';
    }
    return token;
  });
}

function adaptStyleDeclarations(
  declBlock: string,
  options: { isRoot?: boolean; isBlockquote?: boolean; isDivider?: boolean; preserveDarkInk?: boolean } = {}
): string {
  if (!declBlock) return declBlock;
  return declBlock
    .split(';')
    .map((entry) => {
      const colonIdx = entry.indexOf(':');
      if (colonIdx === -1) return entry;
      const rawProp = entry.slice(0, colonIdx);
      const prop = rawProp.trim().toLowerCase();
      const rawVal = entry.slice(colonIdx + 1).trim();
      if (!rawVal) return entry;

      const hasImportant = /!important\s*$/i.test(rawVal);
      const cleanVal = rawVal.replace(/\s*!important\s*$/i, '').trim();
      let nextVal = cleanVal;

      if (prop === 'color') {
        nextVal = options.preserveDarkInk ? cleanVal : adaptTextColorForDarkPreview(cleanVal);
      } else if (prop === 'background-image') {
        nextVal = /gradient\(/i.test(cleanVal)
          ? adaptBackgroundImageForDarkPreview(cleanVal)
          : cleanVal;
      } else if (prop === 'background' && /gradient\(/i.test(cleanVal)) {
        nextVal = adaptBackgroundImageForDarkPreview(cleanVal);
      } else if (prop === 'background-color' || (prop === 'background' && !/url\(|gradient\(/i.test(cleanVal))) {
        nextVal = options.isDivider
          ? adaptBorderColorForDarkPreview(cleanVal, true)
          : adaptSurfaceBgForDarkPreview(cleanVal, Boolean(options.isRoot));
      } else if (prop === 'box-shadow' || prop === '-webkit-box-shadow') {
        nextVal = adaptBoxShadowForDarkPreview(cleanVal);
      } else if (
        prop === 'border-color' ||
        prop === 'border-top-color' ||
        prop === 'border-bottom-color' ||
        prop === 'border-left-color' ||
        prop === 'border-right-color'
      ) {
        nextVal = adaptBorderColorForDarkPreview(cleanVal, prop === 'border-left-color' && Boolean(options.isBlockquote));
      } else if (
        prop === 'border' ||
        prop === 'border-top' ||
        prop === 'border-bottom' ||
        prop === 'border-left' ||
        prop === 'border-right'
      ) {
        nextVal = adaptBorderShorthand(cleanVal, prop === 'border-left' && Boolean(options.isBlockquote));
      }

      if (nextVal === cleanVal) return entry;
      return `${rawProp}: ${nextVal}${hasImportant ? ' !important' : ''}`;
    })
    .join(';');
}

/**
 * Adapt decorative inline SVGs (not Mermaid diagrams) so dark neutral/slate strokes/fills
 * remain visible on dark backgrounds without touching SVGs that contain vivid light badges.
 */
function adaptDecorativeSvgForDarkPreview(svgBlock: string): string {
  // Keep Mermaid / chart diagrams untouched
  if (/aria-roledescription|id\s*=\s*["']mermaid|class\s*=\s*["'][^"']*(?:flowchart|mermaid)/i.test(svgBlock)) {
    return svgBlock;
  }
  // If the SVG paints its own vivid bright surface (e.g. mint signpost, yellow highlight), keep inner dark text untouched
  if (/fill\s*=\s*["'](?:#6ee7b7|#fde047|#f5c249|#fef3c7|#fbbf24)/i.test(svgBlock)) {
    return svgBlock;
  }
  return svgBlock.replace(/\b(fill|stroke)\s*=\s*(["'])([^"']+)\2/gi, (full, attr: string, quote: string, val: string) => {
    const parsed = parseCssColor(val);
    if (!parsed || parsed.a < 0.08) return full;
    const lum = relativeLuminance(parsed);
    const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);
    if (lum < 0.24 && chroma < 0.22) {
      return `${attr}=${quote}${adaptTextColorForDarkPreview(val)}${quote}`;
    }
    return full;
  });
}

/**
 * Transform injected custom theme CSS so light-mode custom themes remain crisp and
 * readable when rendered on dark preview canvases.
 */
export function adaptCssForDarkPreview(css: string): string {
  if (!css || typeof css !== 'string') return '';
  return css.replace(/([^{}]+)\{([^}]+)\}/g, (_match, selector: string, body: string) => {
    const selLower = selector.toLowerCase();
    const isRoot =
      selLower.includes('.preview-body') &&
      !/(?:h[1-6]|blockquote|code|pre|table|th|td|hr|mark|kbd)\b/.test(selLower) &&
      (selLower.includes('> section:first-child') || !/\s[a-z]/i.test(selLower.replace(/\.preview-body|\.wechat-body|\.tc-rendered-paper|:not\([^)]*\)/g, '')));
    const isBlockquote = selLower.includes('blockquote');
    const isDivider = /\bhr\b/.test(selLower);
    const adaptedBody = adaptStyleDeclarations(body, { isRoot, isBlockquote, isDivider });
    return `${selector}{\n${adaptedBody}\n}`;
  });
}

/**
 * Adapt compiled WeChat inline HTML styles and decorative material blocks for dark preview readability.
 * Never mutates source markdown or WeChat export output.
 * Preserves syntax-highlighted code blocks (<pre>/data-code-block) and dark ink inside vivid accent badges.
 */
export function adaptInlineHtmlStylesForDarkPreview(html: string): string {
  if (!html || typeof html !== 'string') return '';

  // Split around <pre ...>...</pre> and <svg ...>...</svg>
  const protectedBlockRegex = /(<pre\b[\s\S]*?<\/pre>|<svg\b[\s\S]*?<\/svg>)/gi;
  const segments = html.split(protectedBlockRegex);

  // Track depth inside elements with vivid bright accent backgrounds so dark ink inside stays dark
  let vividBadgeDepth = 0;

  return segments
    .map((segment, idx) => {
      // Odd indices are matched <pre> / <svg> blocks
      if (idx % 2 === 1) {
        if (/^<svg\b/i.test(segment)) {
          return adaptDecorativeSvgForDarkPreview(segment);
        }
        return segment;
      }

      return segment.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (fullTag, slash: string, tagName: string, attrs: string) => {
        const tag = tagName.toLowerCase();
        const isClosing = slash === '/';
        const isSelfClosing =
          /\/\s*$/.test(attrs) ||
          /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag);

        if (isClosing) {
          if (vividBadgeDepth > 0) vividBadgeDepth--;
          return fullTag;
        }

        const isCodeBlockAttr = /data-code-block\s*=\s*["']true["']/i.test(attrs) || /code-snippet__fix/i.test(attrs);
        const styleMatch = /\bstyle\s*=\s*(["'])([\s\S]*?)\1/i.exec(attrs);

        const bgColor = styleMatch ? extractInlineBgColor(styleMatch[2]) : null;
        const entersVividBadge = Boolean(bgColor && isVividBrightAccentColor(bgColor));
        const inVividBadge = vividBadgeDepth > 0 || entersVividBadge;

        if (!isSelfClosing) {
          if (vividBadgeDepth > 0) {
            vividBadgeDepth++;
          } else if (entersVividBadge) {
            vividBadgeDepth = 1;
          }
        }

        if (isCodeBlockAttr || !styleMatch) {
          return fullTag;
        }

        const quote = styleMatch[1];
        const originalStyle = styleMatch[2];
        const isRootSection = tag === 'section' && /\bid\s*=\s*["']nice["']/i.test(attrs);
        const isBlockquote = tag === 'blockquote' || /data-tag\s*=\s*["']blockquote["']/i.test(attrs);
        const isThinDivider =
          tag === 'hr' ||
          (/\bheight\s*:\s*(?:[0-3](?:\.\d+)?|4)px\b/i.test(originalStyle) && !/\bpadding\s*:/i.test(originalStyle));

        let adaptedStyle = adaptStyleDeclarations(originalStyle, {
          isRoot: isRootSection,
          isBlockquote,
          isDivider: isThinDivider,
          preserveDarkInk: inVividBadge,
        });

        // Guard vivid bright <mark> highlights so they never inherit light dark-mode text when no color is specified
        if (tag === 'mark' && entersVividBadge && !/(?:^|;)\s*color\s*:/i.test(adaptedStyle)) {
          adaptedStyle = `${adaptedStyle.replace(/;?\s*$/, ';')} color: #18181b;`;
        }

        if (adaptedStyle === originalStyle) return fullTag;
        const nextAttrs = attrs.replace(styleMatch[0], `style=${quote}${adaptedStyle}${quote}`);
        return `<${tagName}${nextAttrs}>`;
      });
    })
    .join('');
}

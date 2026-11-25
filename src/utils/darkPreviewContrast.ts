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

function hslToHex(h: number, s: number, l: number): string {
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

  const hex = (v: number) => clamp(Math.round((v + m) * 255), 0, 255).toString(16).padStart(2, '0');
  return `#${hex(rp)}${hex(gp)}${hex(bp)}`;
}

function rgbChroma(r: number, g: number, b: number): number {
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
}

/**
 * Lift low-luminance ink colors so they remain crisp and legible on the
 * breathable Charcoal Slate dark preview canvas (#252A36).
 */
export function adaptTextColorForDarkPreview(rawColor: string): string {
  const parsed = parseCssColor(rawColor);
  if (!parsed || parsed.a < 0.08) return rawColor;

  const lum = relativeLuminance(parsed);
  // Already sufficiently bright for dark canvas
  if (lum >= 0.24) return rawColor;

  const { h, s } = rgbToHsl(parsed.r, parsed.g, parsed.b);
  const chroma = rgbChroma(parsed.r, parsed.g, parsed.b);

  // Neutral dark ink (black / charcoal / cool slate grays like #1f2328, #1e293b, #475569)
  if (chroma < 0.13 || s < 0.16) {
    if (lum < 0.05) return parsed.a < 0.99 ? `rgba(236, 241, 248, ${parsed.a})` : '#ECF1F8';
    if (lum < 0.12) return parsed.a < 0.99 ? `rgba(212, 220, 232, ${parsed.a})` : '#D4DCE8';
    return parsed.a < 0.99 ? `rgba(176, 188, 206, ${parsed.a})` : '#B0BCCE';
  }

  // Saturated dark brand hue (e.g. deep indigo, forest green, crimson, warm brown)
  const targetLightness = lum < 0.08 ? 0.74 : 0.70;
  const targetSat = clamp(s * 0.92, 0.35, 0.78);
  const liftedHex = hslToHex(h, targetSat, targetLightness);
  if (parsed.a < 0.99) {
    const lifted = parseCssColor(liftedHex)!;
    return `rgba(${lifted.r}, ${lifted.g}, ${lifted.b}, ${parsed.a})`;
  }
  return liftedHex;
}

/**
 * Adapt bright light-paper backgrounds inside preview blocks to subtle dark surfaces.
 */
export function adaptSurfaceBgForDarkPreview(rawColor: string, isRootSurface = false): string {
  const parsed = parseCssColor(rawColor);
  if (!parsed || parsed.a < 0.05) return rawColor;

  const lum = relativeLuminance(parsed);
  if (lum < 0.62) return rawColor;

  if (isRootSurface || lum > 0.94) {
    return isRootSurface ? 'transparent' : 'rgba(255, 255, 255, 0.045)';
  }
  return 'rgba(255, 255, 255, 0.055)';
}

/**
 * Soften bright white/light-gray borders or horizontal dividers so they don't glare in dark mode.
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
  // Very dark borders (#000, #1f2328) -> subtle light edge
  if (isNeutral && lum < 0.08) {
    return isAccentBar ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 255, 255, 0.16)';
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

function adaptStyleDeclarations(declBlock: string, options: { isRoot?: boolean; isBlockquote?: boolean; isDivider?: boolean } = {}): string {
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
        nextVal = adaptTextColorForDarkPreview(cleanVal);
      } else if (prop === 'background-color' || (prop === 'background' && !/url\(|gradient\(/i.test(cleanVal))) {
        nextVal = options.isDivider
          ? adaptBorderColorForDarkPreview(cleanVal, false)
          : adaptSurfaceBgForDarkPreview(cleanVal, Boolean(options.isRoot));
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
 * Transform injected custom theme CSS so light-mode custom themes remain crisp and
 * readable when rendered on the dark desktop preview canvas.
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

function hasOpaqueLightBackground(styleAttr: string): boolean {
  const bgMatch = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i.exec(styleAttr);
  if (!bgMatch) return false;
  const raw = bgMatch[1].replace(/\s*!important\s*$/i, '').trim();
  if (/gradient\(/i.test(raw)) return true;
  const parsed = parseCssColor(raw);
  return Boolean(parsed && parsed.a >= 0.45 && relativeLuminance(parsed) >= 0.55);
}

/**
 * Adapt compiled WeChat inline HTML styles for dark desktop preview readability ONLY.
 * Never mutates source markdown or WeChat export output.
 * Preserves syntax-highlighted code blocks (<pre>/data-code-block) and decorative
 * material cards that carry their own opaque light card background.
 */
export function adaptInlineHtmlStylesForDarkPreview(html: string): string {
  if (!html || typeof html !== 'string') return '';

  // Split around <pre ...>...</pre> and <svg ...>...</svg> so code blocks & diagrams stay pristine
  const protectedBlockRegex = /(<pre\b[\s\S]*?<\/pre>|<svg\b[\s\S]*?<\/svg>)/gi;
  const segments = html.split(protectedBlockRegex);

  return segments
    .map((segment, idx) => {
      // Odd indices are matched <pre> / <svg> blocks
      if (idx % 2 === 1) return segment;

      let materialCardDepth = 0;

      return segment.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (fullTag, slash: string, tagName: string, attrs: string) => {
        const tag = tagName.toLowerCase();
        const isClosing = slash === '/';
        const isSelfClosing = /\/\s*$/.test(attrs) || tag === 'hr' || tag === 'br' || tag === 'img' || tag === 'input';

        if (isClosing) {
          if (materialCardDepth > 0) materialCardDepth--;
          return fullTag;
        }

        const isCodeBlockAttr = /data-code-block\s*=\s*["']true["']/i.test(attrs) || /code-snippet__fix/i.test(attrs);
        const isMaterial = /data-material\s*=\s*["']true["']|material-block/i.test(attrs);
        const styleMatch = /\bstyle\s*=\s*(["'])([\s\S]*?)\1/i.exec(attrs);

        // If entering a decorative material card with its own opaque light background, keep it intact
        if (materialCardDepth > 0) {
          if (!isSelfClosing) materialCardDepth++;
          return fullTag;
        }

        if (isMaterial && styleMatch && hasOpaqueLightBackground(styleMatch[2])) {
          if (!isSelfClosing) materialCardDepth = 1;
          return fullTag;
        }

        if (isCodeBlockAttr || !styleMatch) {
          return fullTag;
        }

        const quote = styleMatch[1];
        const originalStyle = styleMatch[2];
        const isRootSection = tag === 'section' && /\bid\s*=\s*["']nice["']/i.test(attrs);
        const isBlockquote = tag === 'blockquote' || /data-tag\s*=\s*["']blockquote["']/i.test(attrs);
        const adaptedStyle = adaptStyleDeclarations(originalStyle, {
          isRoot: isRootSection,
          isBlockquote,
        });

        if (adaptedStyle === originalStyle) return fullTag;
        const nextAttrs = attrs.replace(styleMatch[0], `style=${quote}${adaptedStyle}${quote}`);
        return `<${tagName}${nextAttrs}>`;
      });
    })
    .join('');
}

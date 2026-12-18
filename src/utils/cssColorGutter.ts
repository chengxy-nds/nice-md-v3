import { gutter, GutterMarker, type EditorView } from '@codemirror/view';

export interface CssColorMatch {
  raw: string;
  cssValue: string;
  hex6: string;
  alpha: number;
  start: number;
  end: number;
}

export interface LineColorScanResult {
  colors: CssColorMatch[];
  endInBlockComment: boolean;
}

const HEX_PATTERN = /#([0-9a-fA-F]{3,8})\b/g;
const FUNC_PATTERN = /\b(rgba?|hsla?)\(\s*([^()]+?)\s*\)/gi;

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHexByte(n: number): string {
  return clampByte(n).toString(16).padStart(2, '0');
}

function parseAlphaToken(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? Math.max(0, Math.min(1, pct / 100)) : 1;
  }
  const num = parseFloat(trimmed);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
}

function parseRgbChannel(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? clampByte((pct / 100) * 255) : null;
  }
  const num = parseFloat(trimmed);
  return Number.isFinite(num) ? clampByte(num) : null;
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const sector = h / 60;
  const x = c * (1 - Math.abs((sector % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (sector < 1) {
    [r1, g1, b1] = [c, x, 0];
  } else if (sector < 2) {
    [r1, g1, b1] = [x, c, 0];
  } else if (sector < 3) {
    [r1, g1, b1] = [0, c, x];
  } else if (sector < 4) {
    [r1, g1, b1] = [0, x, c];
  } else if (sector < 5) {
    [r1, g1, b1] = [x, 0, c];
  } else {
    [r1, g1, b1] = [c, 0, x];
  }

  return [
    clampByte((r1 + m) * 255),
    clampByte((g1 + m) * 255),
    clampByte((b1 + m) * 255),
  ];
}

export function parseHexColor(rawHex: string): { hex6: string; alpha: number } | null {
  const clean = rawHex.startsWith('#') ? rawHex.slice(1) : rawHex;
  if (!/^[0-9a-fA-F]+$/.test(clean)) return null;

  if (clean.length === 3) {
    const [r, g, b] = clean.split('');
    return { hex6: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(), alpha: 1 };
  }
  if (clean.length === 4) {
    const [r, g, b, a] = clean.split('');
    const alphaByte = parseInt(`${a}${a}`, 16);
    return { hex6: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(), alpha: Number((alphaByte / 255).toFixed(3)) };
  }
  if (clean.length === 6) {
    return { hex6: `#${clean}`.toLowerCase(), alpha: 1 };
  }
  if (clean.length === 8) {
    const alphaByte = parseInt(clean.slice(6, 8), 16);
    return {
      hex6: `#${clean.slice(0, 6)}`.toLowerCase(),
      alpha: Number((alphaByte / 255).toFixed(3)),
    };
  }
  return null;
}

export function parseFunctionalColor(fnName: string, argsStr: string): { hex6: string; alpha: number } | null {
  const lower = fnName.toLowerCase();
  // Support both comma-separated (`rgba(0, 0, 0, 0.5)`) and CSS Color 4 space/slash (`rgb(0 0 0 / 50%)`)
  let mainPart = argsStr;
  let alphaPart: string | undefined;
  if (argsStr.includes('/')) {
    const parts = argsStr.split('/');
    if (parts.length !== 2) return null;
    mainPart = parts[0].trim();
    alphaPart = parts[1].trim();
  }
  const tokens = mainPart.includes(',')
    ? mainPart.split(',').map((t) => t.trim()).filter(Boolean)
    : mainPart.split(/\s+/).map((t) => t.trim()).filter(Boolean);

  if (tokens.length < 3 || tokens.length > 4) return null;
  if (tokens.length === 4 && !alphaPart) {
    alphaPart = tokens[3];
  }

  const alpha = parseAlphaToken(alphaPart);

  if (lower === 'rgb' || lower === 'rgba') {
    const r = parseRgbChannel(tokens[0]);
    const g = parseRgbChannel(tokens[1]);
    const b = parseRgbChannel(tokens[2]);
    if (r === null || g === null || b === null) return null;
    return { hex6: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`, alpha };
  }

  if (lower === 'hsl' || lower === 'hsla') {
    const hRaw = tokens[0].replace(/deg$/i, '');
    const h = parseFloat(hRaw);
    const s = parseFloat(tokens[1].replace(/%$/, ''));
    const l = parseFloat(tokens[2].replace(/%$/, ''));
    if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l)) return null;
    const [r, g, b] = hslToRgb(h, s, l);
    return { hex6: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`, alpha };
  }

  return null;
}

/**
 * Strip CSS block comments from a single line while preserving character offsets
 * (replacing comment characters with spaces) so match indices stay exact.
 */
function maskLineComments(lineText: string, startInComment: boolean): { masked: string; endInComment: boolean } {
  let inComment = startInComment;
  let out = '';
  let i = 0;
  while (i < lineText.length) {
    if (inComment) {
      if (lineText[i] === '*' && lineText[i + 1] === '/') {
        out += '  ';
        inComment = false;
        i += 2;
      } else {
        out += ' ';
        i += 1;
      }
    } else if (lineText[i] === '/' && lineText[i + 1] === '*') {
      out += '  ';
      inComment = true;
      i += 2;
    } else {
      out += lineText[i];
      i += 1;
    }
  }
  return { masked: out, endInComment: inComment };
}

/**
 * Extract all valid CSS color literals from a single CSS line, skipping block comments.
 */
export function extractCssColorsFromLine(lineText: string, startInBlockComment = false): LineColorScanResult {
  const { masked, endInComment } = maskLineComments(lineText, startInBlockComment);
  const matches: CssColorMatch[] = [];

  // Skip selector lines like `#easymd h1 {` where `#` is an ID selector (not preceded by CSS value delimiter)
  HEX_PATTERN.lastIndex = 0;
  let hexMatch: RegExpExecArray | null;
  while ((hexMatch = HEX_PATTERN.exec(masked)) !== null) {
    const start = hexMatch.index;
    const prevChar = start > 0 ? masked[start - 1] : '';
    // In CSS values, hex colors follow `:`, whitespace, `(`, or `,` — never a selector combinator at line start before `{`
    if (prevChar && !/[\s:(,]/.test(prevChar)) continue;
    // If the line looks like a bare ID selector (`#abc {` or `#abc,`), skip
    const after = masked.slice(start + hexMatch[0].length);
    if (!masked.slice(0, start).includes(':') && /^\s*[{,]/.test(after)) continue;

    const parsed = parseHexColor(hexMatch[0]);
    if (!parsed) continue;
    matches.push({
      raw: hexMatch[0],
      cssValue: hexMatch[0],
      hex6: parsed.hex6,
      alpha: parsed.alpha,
      start,
      end: start + hexMatch[0].length,
    });
  }

  FUNC_PATTERN.lastIndex = 0;
  let fnMatch: RegExpExecArray | null;
  while ((fnMatch = FUNC_PATTERN.exec(masked)) !== null) {
    const parsed = parseFunctionalColor(fnMatch[1], fnMatch[2]);
    if (!parsed) continue;
    matches.push({
      raw: fnMatch[0],
      cssValue: fnMatch[0],
      hex6: parsed.hex6,
      alpha: parsed.alpha,
      start: fnMatch.index,
      end: fnMatch.index + fnMatch[0].length,
    });
  }

  matches.sort((a, b) => a.start - b.start);
  return { colors: matches, endInBlockComment: endInComment };
}

/**
 * Compute whether the given line number (1-based) starts inside a multi-line block comment.
 */
export function isLineStartInBlockComment(docText: string, targetLineStartOffset: number): boolean {
  let inComment = false;
  let i = 0;
  const limit = Math.min(docText.length, targetLineStartOffset);
  while (i < limit) {
    if (inComment) {
      if (docText[i] === '*' && docText[i + 1] === '/') {
        inComment = false;
        i += 2;
      } else {
        i += 1;
      }
    } else if (docText[i] === '/' && docText[i + 1] === '*') {
      inComment = true;
      i += 2;
    } else {
      i += 1;
    }
  }
  return inComment;
}

/**
 * Format replacement CSS color token while preserving alpha when editing rgba/hsla/8-digit hex.
 */
export function formatReplacementColor(original: CssColorMatch, newHex6: string): string {
  const normalizedHex = newHex6.toLowerCase();
  if (original.alpha < 1 && /^#[0-9a-f]{6}$/.test(normalizedHex)) {
    const r = parseInt(normalizedHex.slice(1, 3), 16);
    const g = parseInt(normalizedHex.slice(3, 5), 16);
    const b = parseInt(normalizedHex.slice(5, 7), 16);
    const alphaStr = Number(original.alpha.toFixed(2)).toString();
    return `rgba(${r}, ${g}, ${b}, ${alphaStr})`;
  }
  return normalizedHex;
}

class CssColorGutterMarker extends GutterMarker {
  readonly colors: CssColorMatch[];
  readonly lineNumber: number;

  constructor(colors: CssColorMatch[], lineNumber: number) {
    super();
    this.colors = colors;
    this.lineNumber = lineNumber;
  }

  eq(other: GutterMarker): boolean {
    if (!(other instanceof CssColorGutterMarker)) return false;
    if (other.lineNumber !== this.lineNumber) return false;
    if (other.colors.length !== this.colors.length) return false;
    return this.colors.every((c, idx) => c.raw === other.colors[idx].raw);
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-css-color-swatch-wrap';

    const primary = this.colors[0];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cm-css-color-swatch';
    btn.setAttribute('aria-label', `预览并编辑颜色 ${primary.raw}`);
    btn.title = this.colors.length > 1
      ? `${this.colors.map((c) => c.raw).join(' / ')}（点击修改主色）`
      : `${primary.raw}（点击取色）`;

    const fill = document.createElement('span');
    fill.className = 'cm-css-color-swatch-fill';
    if (this.colors.length >= 2) {
      fill.style.background = `linear-gradient(135deg, ${this.colors[0].cssValue} 50%, ${this.colors[1].cssValue} 50%)`;
    } else {
      fill.style.backgroundColor = primary.cssValue;
    }
    btn.appendChild(fill);

    // Hidden native color input anchored right over the swatch for instant live color picking
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.className = 'cm-css-color-native-input';
    picker.value = primary.hex6;
    picker.tabIndex = -1;
    picker.setAttribute('aria-hidden', 'true');

    let activeMatch = primary;

    const applyPickedColor = (nextHex: string) => {
      if (!view || this.lineNumber > view.state.doc.lines) return;
      const line = view.state.doc.line(this.lineNumber);
      const docText = view.state.doc.toString();
      const inComment = isLineStartInBlockComment(docText, line.from);
      const latest = extractCssColorsFromLine(line.text, inComment).colors[0] || activeMatch;
      const replacement = formatReplacementColor(latest, nextHex);
      if (replacement === latest.raw) return;

      const from = line.from + latest.start;
      const to = line.from + latest.end;
      if (from < 0 || to > view.state.doc.length || from > to) return;

      activeMatch = {
        ...latest,
        raw: replacement,
        cssValue: replacement,
        hex6: nextHex.toLowerCase(),
        end: latest.start + replacement.length,
      };
      fill.style.backgroundColor = replacement;
      view.dispatch({
        changes: { from, to, insert: replacement },
      });
    };

    picker.addEventListener('input', () => {
      applyPickedColor(picker.value);
    });
    picker.addEventListener('change', () => {
      applyPickedColor(picker.value);
    });

    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      picker.value = activeMatch.hex6;
      if (typeof picker.showPicker === 'function') {
        try {
          picker.showPicker();
          return;
        } catch {
          // Fallback to click() below
        }
      }
      picker.click();
    });

    wrap.appendChild(btn);
    wrap.appendChild(picker);
    return wrap;
  }
}

/**
 * CodeMirror 6 left-gutter extension that displays interactive color preview swatches
 * beside CSS lines containing hex / rgb / rgba / hsl / hsla values (IDEA / VS Code style).
 */
export function createCssColorGutterExtension() {
  return gutter({
    class: 'cm-css-color-gutter',
    lineMarker(view, line) {
      const docLine = view.state.doc.lineAt(line.from);
      // Only show on the first visual line of a wrapped logical line
      if (line.from !== docLine.from) return null;
      if (!/[#()]/.test(docLine.text)) return null;

      const inComment = isLineStartInBlockComment(view.state.doc.toString(), docLine.from);
      const { colors } = extractCssColorsFromLine(docLine.text, inComment);
      if (colors.length === 0) return null;
      return new CssColorGutterMarker(colors, docLine.number);
    },
    initialSpacer() {
      const spacer = document.createElement('span');
      spacer.className = 'cm-css-color-swatch-spacer';
      return spacer;
    },
  });
}

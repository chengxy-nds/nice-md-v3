import type { ZhuqueCategory, ZhuqueSegment } from './zhuqueDetect';

export type MinimapLineKind =
  | 'blank'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'code-fence'
  | 'code'
  | 'quote'
  | 'list'
  | 'hr'
  | 'text';

export interface MinimapChunk {
  /** Normalized start column in [0, 1] */
  startRatio: number;
  /** Normalized width in (0, 1] */
  widthRatio: number;
  /** Subtle syntax accent (e.g. markdown punctuation, list marker, keyword) */
  accent?: boolean;
}

export interface MinimapLineHighlight {
  segmentId: string;
  category: ZhuqueCategory;
  isActive: boolean;
  startRatio: number;
  endRatio: number;
  from: number;
  to: number;
}

export interface MinimapLineModel {
  lineIndex: number;
  startOffset: number;
  endOffset: number;
  kind: MinimapLineKind;
  indentRatio: number;
  lengthRatio: number;
  chunks: MinimapChunk[];
  highlights: MinimapLineHighlight[];
  dominantCategory: ZhuqueCategory | null;
  hasActiveHighlight: boolean;
}

export interface MinimapLayoutInput {
  lineCount: number;
  canvasHeight: number;
  editorScrollTop: number;
  editorScrollHeight: number;
  editorClientHeight: number;
  paddingTop?: number;
  paddingBottom?: number;
}

export interface MinimapLayoutMetrics {
  lineStep: number;
  lineHeight: number;
  paddingTop: number;
  paddingBottom: number;
  contentHeight: number;
  minimapScrollTop: number;
  maxMinimapScrollTop: number;
  sliderTop: number;
  sliderHeight: number;
  scrollRatio: number;
  canScroll: boolean;
}

const MAX_VISUAL_COLUMNS = 76;
const CATEGORY_PRIORITY: Record<ZhuqueCategory, number> = {
  human: 1,
  suspected: 2,
  ai: 3
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getCharVisualWidth(code: number): number {
  if (code === 9) return 2; // tab
  // CJK Unified Ideographs, Hiragana, Katakana, Hangul, Fullwidth punctuation
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
  ) {
    return 1.75;
  }
  return 1;
}

function measureVisualSpan(text: string): number {
  let cols = 0;
  for (let i = 0; i < text.length; i += 1) {
    cols += getCharVisualWidth(text.charCodeAt(i));
  }
  return cols;
}

function buildLineChunks(rawLine: string, kind: MinimapLineKind): {
  indentRatio: number;
  lengthRatio: number;
  chunks: MinimapChunk[];
} {
  if (kind === 'blank') {
    return { indentRatio: 0, lengthRatio: 0, chunks: [] };
  }

  if (kind === 'hr') {
    return {
      indentRatio: 0,
      lengthRatio: 0.72,
      chunks: [{ startRatio: 0, widthRatio: 0.72, accent: true }]
    };
  }

  let leadingCols = 0;
  let idx = 0;
  while (idx < rawLine.length) {
    const ch = rawLine.charCodeAt(idx);
    if (ch === 32) {
      leadingCols += 1;
      idx += 1;
    } else if (ch === 9) {
      leadingCols += 2;
      idx += 1;
    } else {
      break;
    }
  }

  const trimmedRight = rawLine.slice(idx).replace(/[ \t]+$/, '');
  if (!trimmedRight) {
    return { indentRatio: 0, lengthRatio: 0, chunks: [] };
  }

  const chunks: MinimapChunk[] = [];
  let cursorCol = Math.min(leadingCols, MAX_VISUAL_COLUMNS * 0.45);
  let runStartCol = -1;
  let runCols = 0;
  let runIsAccent = false;

  const flushRun = () => {
    if (runStartCol < 0 || runCols <= 0) return;
    const startRatio = clamp(runStartCol / MAX_VISUAL_COLUMNS, 0, 0.96);
    const endRatio = clamp((runStartCol + runCols) / MAX_VISUAL_COLUMNS, startRatio + 0.015, 1);
    chunks.push({
      startRatio,
      widthRatio: endRatio - startRatio,
      accent: runIsAccent
    });
    runStartCol = -1;
    runCols = 0;
    runIsAccent = false;
  };

  for (let i = 0; i < trimmedRight.length; i += 1) {
    const code = trimmedRight.charCodeAt(i);
    const isSpace = code === 32 || code === 9;
    const width = getCharVisualWidth(code);

    if (isSpace) {
      flushRun();
      cursorCol += width;
      if (cursorCol >= MAX_VISUAL_COLUMNS) break;
      continue;
    }

    // Break long CJK prose into crisp miniature phrase chunks (~10-14 visual cols)
    // so Chinese text reads with natural typographic rhythm instead of one solid slab.
    const isBreakPunct =
      code === 0x3002 || // 。
      code === 0xff0c || // ，
      code === 0x3001 || // 、
      code === 0xff1b || // ；
      code === 0xff1a || // ：
      code === 44 || // ,
      code === 46; // .

    const isSyntaxToken =
      (i === 0 && (kind === 'heading1' || kind === 'heading2' || kind === 'heading3' || kind === 'list' || kind === 'quote')) ||
      code === 96; // `

    if (runStartCol < 0) {
      runStartCol = cursorCol;
      runIsAccent = isSyntaxToken;
    } else if (runCols >= 15 && (isBreakPunct || width > 1.2)) {
      runCols += width;
      cursorCol += width;
      flushRun();
      cursorCol += 1.2;
      if (cursorCol >= MAX_VISUAL_COLUMNS) break;
      continue;
    }

    runCols += width;
    cursorCol += width;
    if (cursorCol >= MAX_VISUAL_COLUMNS) {
      flushRun();
      break;
    }
  }
  flushRun();

  // Merge excessive micro-chunks if a line has many short tokens
  const compactChunks: MinimapChunk[] = [];
  for (const chunk of chunks) {
    const prev = compactChunks[compactChunks.length - 1];
    if (
      prev &&
      compactChunks.length >= 10 &&
      chunk.startRatio - (prev.startRatio + prev.widthRatio) < 0.025
    ) {
      prev.widthRatio = Math.min(1 - prev.startRatio, chunk.startRatio + chunk.widthRatio - prev.startRatio);
    } else {
      compactChunks.push(chunk);
    }
  }

  const indentRatio = clamp(leadingCols / MAX_VISUAL_COLUMNS, 0, 0.45);
  const totalCols = leadingCols + measureVisualSpan(trimmedRight);
  const lengthRatio = clamp(totalCols / MAX_VISUAL_COLUMNS, 0.06, 1);

  return { indentRatio, lengthRatio, chunks: compactChunks };
}

function classifyMarkdownLine(rawLine: string, inFence: boolean): {
  kind: MinimapLineKind;
  nextInFence: boolean;
} {
  const trimmed = rawLine.trim();
  if (/^(`{3,}|~{3,})/.test(trimmed)) {
    return { kind: 'code-fence', nextInFence: !inFence };
  }
  if (inFence) {
    return { kind: trimmed.length === 0 ? 'blank' : 'code', nextInFence: true };
  }
  if (trimmed.length === 0) {
    return { kind: 'blank', nextInFence: false };
  }
  if (/^#\s+/.test(trimmed)) {
    return { kind: 'heading1', nextInFence: false };
  }
  if (/^##\s+/.test(trimmed)) {
    return { kind: 'heading2', nextInFence: false };
  }
  if (/^#{3,6}\s+/.test(trimmed)) {
    return { kind: 'heading3', nextInFence: false };
  }
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
    return { kind: 'hr', nextInFence: false };
  }
  if (/^>\s?/.test(trimmed)) {
    return { kind: 'quote', nextInFence: false };
  }
  if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
    return { kind: 'list', nextInFence: false };
  }
  return { kind: 'text', nextInFence: false };
}

export function buildMinimapLines(
  markdown: string,
  segments: ReadonlyArray<Partial<ZhuqueSegment>> = [],
  activeSegmentId = ''
): MinimapLineModel[] {
  const source = typeof markdown === 'string' ? markdown : '';
  const lines: MinimapLineModel[] = [];
  let inFence = false;
  let offset = 0;
  let lineIndex = 0;

  while (offset <= source.length) {
    const nlIndex = source.indexOf('\n', offset);
    const rawEnd = nlIndex === -1 ? source.length : nlIndex;
    const hasCr = rawEnd > offset && source.charCodeAt(rawEnd - 1) === 13;
    const contentEnd = hasCr ? rawEnd - 1 : rawEnd;
    const rawLine = source.slice(offset, contentEnd);

    const { kind, nextInFence } = classifyMarkdownLine(rawLine, inFence);
    inFence = nextInFence;
    const { indentRatio, lengthRatio, chunks } = buildLineChunks(rawLine, kind);

    lines.push({
      lineIndex,
      startOffset: offset,
      endOffset: contentEnd,
      kind,
      indentRatio,
      lengthRatio,
      chunks,
      highlights: [],
      dominantCategory: null,
      hasActiveHighlight: false
    });

    if (nlIndex === -1) break;
    offset = nlIndex + 1;
    lineIndex += 1;
  }

  if (lines.length === 0) {
    return lines;
  }

  // Normalize & sort Zhuque segments for linear two-pointer overlay mapping
  const docLength = source.length;
  const normalizedSegments = (Array.isArray(segments) ? segments : [])
    .map((seg, idx) => {
      const from = clamp(Number(seg?.from ?? 0), 0, docLength);
      const to = clamp(Number(seg?.to ?? 0), 0, docLength);
      const category: ZhuqueCategory =
        seg?.category === 'ai' || seg?.category === 'suspected' ? seg.category : 'human';
      return {
        id: String(seg?.id || `seg-${idx}`),
        from,
        to,
        category
      };
    })
    .filter((seg) => seg.to > seg.from)
    .sort((a, b) => (a.from !== b.from ? a.from - b.from : a.to - b.to));

  if (normalizedSegments.length === 0) {
    return lines;
  }

  let lineCursor = 0;
  for (const seg of normalizedSegments) {
    while (lineCursor < lines.length && lines[lineCursor].endOffset <= seg.from) {
      lineCursor += 1;
    }

    let scan = lineCursor;
    while (scan < lines.length && lines[scan].startOffset < seg.to) {
      const line = lines[scan];
      const lineLen = line.endOffset - line.startOffset;
      if (lineLen > 0 && line.kind !== 'blank') {
        const overlapFrom = Math.max(line.startOffset, seg.from);
        const overlapTo = Math.min(line.endOffset, seg.to);
        if (overlapTo > overlapFrom) {
          const relStart = (overlapFrom - line.startOffset) / lineLen;
          const relEnd = (overlapTo - line.startOffset) / lineLen;
          const spanWidth = Math.max(0.08, line.lengthRatio - line.indentRatio);
          const startRatio = clamp(line.indentRatio + relStart * spanWidth, 0, 0.96);
          const endRatio = clamp(line.indentRatio + relEnd * spanWidth, startRatio + 0.04, 1);
          const isActive = Boolean(activeSegmentId && seg.id === activeSegmentId);

          line.highlights.push({
            segmentId: seg.id,
            category: seg.category,
            isActive,
            startRatio,
            endRatio,
            from: seg.from,
            to: seg.to
          });

          if (isActive) {
            line.hasActiveHighlight = true;
          }
          if (
            !line.dominantCategory ||
            CATEGORY_PRIORITY[seg.category] > CATEGORY_PRIORITY[line.dominantCategory]
          ) {
            line.dominantCategory = seg.category;
          }
        }
      }
      scan += 1;
    }
  }

  return lines;
}

export function computeMinimapLayout(input: MinimapLayoutInput): MinimapLayoutMetrics {
  const lineCount = Math.max(1, Math.floor(input.lineCount || 0));
  const canvasHeight = Math.max(1, Number(input.canvasHeight || 0));
  const paddingTop = input.paddingTop ?? 10;
  const paddingBottom = input.paddingBottom ?? 16;

  // Compact IDE cadence: 3.2px per line for normal articles, gently denser for huge docs
  const lineStep = lineCount > 1800 ? 2 : lineCount > 900 ? 2.5 : 3.2;
  const lineHeight = lineStep <= 2 ? 1.4 : lineStep <= 2.5 ? 1.7 : 2;
  const contentHeight = paddingTop + lineCount * lineStep + paddingBottom;

  const editorScrollHeight = Math.max(1, Number(input.editorScrollHeight || 0));
  const editorClientHeight = Math.max(1, Number(input.editorClientHeight || 0));
  const maxEditorScroll = Math.max(0, editorScrollHeight - editorClientHeight);
  const canScroll = maxEditorScroll > 1;
  const scrollRatio = canScroll
    ? clamp(Number(input.editorScrollTop || 0) / maxEditorScroll, 0, 1)
    : 0;

  const viewportRatio = clamp(editorClientHeight / editorScrollHeight, 0.04, 1);
  const maxMinimapScrollTop = Math.max(0, contentHeight - canvasHeight);
  const minimapScrollTop = canScroll ? scrollRatio * maxMinimapScrollTop : 0;

  const visibleContentSpan = Math.min(contentHeight, canvasHeight);
  const minSliderHeight = Math.min(28, visibleContentSpan);
  const rawSliderHeight =
    maxMinimapScrollTop > 0
      ? viewportRatio * canvasHeight
      : viewportRatio * contentHeight;
  const sliderHeight = clamp(rawSliderHeight, minSliderHeight, visibleContentSpan);

  const sliderTrack = Math.max(0, visibleContentSpan - sliderHeight);
  const sliderTop = canScroll ? scrollRatio * sliderTrack : 0;

  return {
    lineStep,
    lineHeight,
    paddingTop,
    paddingBottom,
    contentHeight,
    minimapScrollTop,
    maxMinimapScrollTop,
    sliderTop,
    sliderHeight,
    scrollRatio,
    canScroll
  };
}

export function minimapYToEditorScrollTop(
  pointerY: number,
  layout: MinimapLayoutMetrics,
  editorScrollHeight: number,
  editorClientHeight: number
): number {
  const maxEditorScroll = Math.max(0, editorScrollHeight - editorClientHeight);
  if (maxEditorScroll <= 0) return 0;

  const visibleSpan = Math.min(layout.contentHeight, layout.sliderTop + layout.sliderHeight + Math.max(0, (layout.contentHeight - layout.minimapScrollTop) - (layout.sliderTop + layout.sliderHeight)));
  const trackHeight = Math.max(1, Math.min(layout.contentHeight, visibleSpan) - layout.sliderHeight);

  if (layout.maxMinimapScrollTop > 0) {
    // Long document: map pointer center along the slider track
    const effectiveTrack = Math.max(
      1,
      (layout.contentHeight - layout.maxMinimapScrollTop) - layout.sliderHeight
    );
    const centered = clamp(pointerY - layout.sliderHeight / 2, 0, effectiveTrack);
    return (centered / effectiveTrack) * maxEditorScroll;
  }

  // Short document: map pointer center within rendered document content
  const centered = clamp(pointerY - layout.sliderHeight / 2, 0, trackHeight);
  return (centered / trackHeight) * maxEditorScroll;
}

export function minimapYToLineIndex(
  pointerY: number,
  layout: MinimapLayoutMetrics,
  lineCount: number
): number {
  if (lineCount <= 1) return 0;
  const docY = pointerY + layout.minimapScrollTop - layout.paddingTop;
  const idx = Math.floor(docY / Math.max(0.5, layout.lineStep));
  return clamp(idx, 0, lineCount - 1);
}

export function findHighlightAtMinimapY(
  pointerY: number,
  layout: MinimapLayoutMetrics,
  lines: ReadonlyArray<MinimapLineModel>
): MinimapLineHighlight | null {
  if (!lines.length) return null;
  const centerIdx = minimapYToLineIndex(pointerY, layout, lines.length);
  // Check exact line first, then +/-1 neighbor for comfortable click targeting
  for (const offset of [0, -1, 1]) {
    const idx = centerIdx + offset;
    if (idx < 0 || idx >= lines.length) continue;
    const line = lines[idx];
    if (line.highlights.length > 0) {
      // Prefer highest priority category on that line
      let best = line.highlights[0];
      for (const h of line.highlights) {
        if (CATEGORY_PRIORITY[h.category] > CATEGORY_PRIORITY[best.category]) {
          best = h;
        }
      }
      return best;
    }
  }
  return null;
}

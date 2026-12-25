/**
 * Typora-style Live / WYSIWYG single-pane Markdown extension for CodeMirror 6.
 *
 * Design goals:
 * - Pure viewport-only decoration pass (`view.visibleRanges`) so large files stay instant.
 * - Inactive lines hide syntax markers and render rich visual hierarchy (headings,
 *   emphasis, inline code, links, blockquotes, rules, interactive task checkboxes,
 *   compact image chips).
 * - Active cursor/selection lines reveal raw Markdown syntax smoothly for editing.
 */

import { Compartment, EditorSelection, RangeSetBuilder, type Extension } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from '@codemirror/view';

export interface LiveTokenRange {
  kind:
    | 'hide'
    | 'bold'
    | 'italic'
    | 'strike'
    | 'highlight'
    | 'underline'
    | 'code'
    | 'link'
    | 'image-chip';
  from: number;
  to: number;
  label?: string;
  url?: string;
}

export interface LiveLineParseResult {
  lineClass?: string;
  isHr?: boolean;
  task?: {
    from: number;
    to: number;
    checked: boolean;
    markIndex: number; // offset inside line of ' ' or 'x'/'X'
  };
  tokens: LiveTokenRange[];
  isFenceDelimiter?: boolean;
}

const HEADING_RE = /^(#{1,6})(\s+)(.*)$/;
const BLOCKQUOTE_RE = /^(\s*>\s?)+/;
const TASK_RE = /^(\s*[-*+]\s+)\[([ xX])\](\s+)/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_RE = /^\s*(?:```|~~~)/;

function parseInlineLiveTokens(lineText: string, startOffset = 0): LiveTokenRange[] {
  const tokens: LiveTokenRange[] = [];
  const len = lineText.length;
  let i = startOffset;

  while (i < len) {
    const ch = lineText[i];

    // Escaped char
    if (ch === '\\' && i + 1 < len) {
      i += 2;
      continue;
    }

    // Inline code: `...` (highest priority, skip inner markers)
    if (ch === '`') {
      const close = lineText.indexOf('`', i + 1);
      if (close > i + 1) {
        tokens.push({ kind: 'hide', from: i, to: i + 1 });
        tokens.push({ kind: 'code', from: i + 1, to: close });
        tokens.push({ kind: 'hide', from: close, to: close + 1 });
        i = close + 1;
        continue;
      }
    }

    // Image: ![alt](url)
    if (ch === '!' && lineText[i + 1] === '[') {
      const closeBracket = lineText.indexOf(']', i + 2);
      if (closeBracket !== -1 && lineText[closeBracket + 1] === '(') {
        const closeParen = lineText.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const alt = lineText.slice(i + 2, closeBracket).trim();
          const url = lineText.slice(closeBracket + 2, closeParen).trim();
          tokens.push({
            kind: 'image-chip',
            from: i,
            to: closeParen + 1,
            label: alt || '图片',
            url
          });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Link: [label](url)
    if (ch === '[') {
      const closeBracket = lineText.indexOf(']', i + 1);
      if (closeBracket > i + 1 && lineText[closeBracket + 1] === '(') {
        const closeParen = lineText.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const url = lineText.slice(closeBracket + 2, closeParen).trim();
          tokens.push({ kind: 'hide', from: i, to: i + 1 });
          tokens.push({ kind: 'link', from: i + 1, to: closeBracket, url });
          tokens.push({ kind: 'hide', from: closeBracket, to: closeParen + 1 });
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Double-char paired markers: **bold**, ~~strike~~, ==highlight==, ++underline++
    const two = lineText.slice(i, i + 2);
    if (two === '**' || two === '~~' || two === '==' || two === '++') {
      const close = lineText.indexOf(two, i + 2);
      if (close > i + 2 && lineText[i + 2] !== ' ' && lineText[close - 1] !== ' ') {
        const kind: LiveTokenRange['kind'] =
          two === '**' ? 'bold' : two === '~~' ? 'strike' : two === '==' ? 'highlight' : 'underline';
        tokens.push({ kind: 'hide', from: i, to: i + 2 });
        tokens.push({ kind, from: i + 2, to: close });
        tokens.push({ kind: 'hide', from: close, to: close + 2 });
        i = close + 2;
        continue;
      }
    }

    // Single *italic* (avoid matching ** or list bullet "* ")
    if (ch === '*' && lineText[i + 1] !== '*' && lineText[i + 1] !== ' ' && lineText[i - 1] !== '*') {
      const close = lineText.indexOf('*', i + 1);
      if (close > i + 1 && lineText[close - 1] !== ' ' && lineText[close + 1] !== '*') {
        tokens.push({ kind: 'hide', from: i, to: i + 1 });
        tokens.push({ kind: 'italic', from: i + 1, to: close });
        tokens.push({ kind: 'hide', from: close, to: close + 1 });
        i = close + 1;
        continue;
      }
    }

    i += 1;
  }

  return tokens;
}

/**
 * Pure parser for a single Markdown line in live WYSIWYG mode.
 * Unit-testable without CodeMirror or DOM.
 */
export function parseLiveMarkdownLine(lineText: string, inCodeBlock = false): LiveLineParseResult {
  if (FENCE_RE.test(lineText)) {
    return {
      lineClass: 'cm-live-code-fence',
      tokens: [],
      isFenceDelimiter: true
    };
  }

  if (inCodeBlock) {
    return {
      lineClass: 'cm-live-code-line',
      tokens: []
    };
  }

  if (HR_RE.test(lineText)) {
    return {
      lineClass: 'cm-live-hr-line',
      isHr: true,
      tokens: []
    };
  }

  const tokens: LiveTokenRange[] = [];
  let lineClass: string | undefined;
  let inlineStart = 0;

  const headingMatch = HEADING_RE.exec(lineText);
  if (headingMatch) {
    const level = headingMatch[1].length;
    const markerLen = headingMatch[1].length + headingMatch[2].length;
    lineClass = `cm-live-heading cm-live-h${level}`;
    tokens.push({ kind: 'hide', from: 0, to: markerLen });
    inlineStart = markerLen;
  } else {
    const taskMatch = TASK_RE.exec(lineText);
    if (taskMatch) {
      const prefixLen = taskMatch[1].length;
      const checked = taskMatch[2].toLowerCase() === 'x';
      const totalPrefix = prefixLen + 3 + taskMatch[3].length;
      return {
        lineClass: checked ? 'cm-live-task-line is-checked' : 'cm-live-task-line',
        task: {
          from: 0,
          to: totalPrefix,
          checked,
          markIndex: prefixLen + 1
        },
        tokens: parseInlineLiveTokens(lineText, totalPrefix)
      };
    }

    const quoteMatch = BLOCKQUOTE_RE.exec(lineText);
    if (quoteMatch) {
      lineClass = 'cm-live-blockquote';
      tokens.push({ kind: 'hide', from: 0, to: quoteMatch[0].length });
      inlineStart = quoteMatch[0].length;
    }
  }

  tokens.push(...parseInlineLiveTokens(lineText, inlineStart));
  return { lineClass, tokens };
}

class LiveHrWidget extends WidgetType {
  toDOM(): HTMLElement {
    const hr = document.createElement('span');
    hr.className = 'cm-live-hr-widget';
    hr.setAttribute('aria-hidden', 'true');
    return hr;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

class LiveCheckboxWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly markDocPos: number
  ) {
    super();
  }

  eq(other: LiveCheckboxWidget): boolean {
    return this.checked === other.checked && this.markDocPos === other.markDocPos;
  }

  toDOM(view: EditorView): HTMLElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cm-live-checkbox${this.checked ? ' is-checked' : ''}`;
    btn.setAttribute('aria-label', this.checked ? '取消完成' : '标记完成');
    btn.setAttribute('aria-pressed', String(this.checked));
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const nextChar = this.checked ? ' ' : 'x';
      view.dispatch({
        changes: { from: this.markDocPos, to: this.markDocPos + 1, insert: nextChar }
      });
    });
    return btn;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

class LiveImageChipWidget extends WidgetType {
  constructor(
    private readonly label: string,
    private readonly url: string
  ) {
    super();
  }

  eq(other: LiveImageChipWidget): boolean {
    return this.label === other.label && this.url === other.url;
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-live-image-chip';
    const isPreviewable = /^https?:|^data:image\/|^blob:/i.test(this.url);
    if (isPreviewable && this.url.length < 350000) {
      const thumb = document.createElement('img');
      thumb.src = this.url;
      thumb.alt = this.label;
      thumb.className = 'cm-live-image-thumb';
      thumb.loading = 'lazy';
      wrap.appendChild(thumb);
    }
    const text = document.createElement('span');
    text.className = 'cm-live-image-label';
    text.textContent = this.label || '图片';
    wrap.appendChild(text);
    return wrap;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

function getActiveLineNumbers(selection: EditorSelection, doc: EditorView['state']['doc']): Set<number> {
  const active = new Set<number>();
  for (const range of selection.ranges) {
    const startLine = doc.lineAt(range.from).number;
    const endLine = doc.lineAt(range.to).number;
    for (let n = startLine; n <= endLine; n++) {
      active.add(n);
    }
  }
  return active;
}

/**
 * Counts fence delimiters before a given line so code blocks inside visible ranges
 * are detected accurately without scanning huge documents in full when avoidable.
 */
function isInsideCodeFenceAtLine(doc: EditorView['state']['doc'], targetLineNum: number): boolean {
  // Cap lookback on massive docs so opening large files stays instantaneous.
  const startLine = Math.max(1, targetLineNum - 600);
  let open = false;
  for (let n = startLine; n < targetLineNum; n++) {
    if (FENCE_RE.test(doc.line(n).text)) {
      open = !open;
    }
  }
  return open;
}

function buildLiveDecorations(view: EditorView): DecorationSet {
  const { doc, selection } = view.state;
  const activeLines = getActiveLineNumbers(selection, doc);
  const builder = new RangeSetBuilder<Decoration>();
  const collected: Array<{ from: number; to: number; deco: Decoration }> = [];

  for (const { from, to } of view.visibleRanges) {
    const firstLine = doc.lineAt(from).number;
    const lastLine = doc.lineAt(to).number;
    let inFence = isInsideCodeFenceAtLine(doc, firstLine);

    for (let n = firstLine; n <= lastLine; n++) {
      const line = doc.line(n);
      const parsed = parseLiveMarkdownLine(line.text, inFence);
      if (parsed.isFenceDelimiter) {
        inFence = !inFence;
      }

      if (parsed.lineClass) {
        collected.push({
          from: line.from,
          to: line.from,
          deco: Decoration.line({ class: parsed.lineClass })
        });
      }

      // Active cursor line always reveals raw Markdown syntax for effortless editing.
      if (activeLines.has(n)) continue;

      if (parsed.isHr && line.length > 0) {
        collected.push({
          from: line.from,
          to: line.to,
          deco: Decoration.replace({ widget: new LiveHrWidget() })
        });
        continue;
      }

      if (parsed.task) {
        collected.push({
          from: line.from + parsed.task.from,
          to: line.from + parsed.task.to,
          deco: Decoration.replace({
            widget: new LiveCheckboxWidget(parsed.task.checked, line.from + parsed.task.markIndex)
          })
        });
      }

      for (const tok of parsed.tokens) {
        const absFrom = line.from + tok.from;
        const absTo = line.from + tok.to;
        if (absFrom >= absTo) continue;

        if (tok.kind === 'hide') {
          collected.push({ from: absFrom, to: absTo, deco: Decoration.replace({}) });
        } else if (tok.kind === 'image-chip') {
          collected.push({
            from: absFrom,
            to: absTo,
            deco: Decoration.replace({ widget: new LiveImageChipWidget(tok.label || '图片', tok.url || '') })
          });
        } else {
          const cls =
            tok.kind === 'bold'
              ? 'cm-live-bold'
              : tok.kind === 'italic'
                ? 'cm-live-italic'
                : tok.kind === 'strike'
                  ? 'cm-live-strike'
                  : tok.kind === 'highlight'
                    ? 'cm-live-highlight'
                    : tok.kind === 'underline'
                      ? 'cm-live-underline'
                      : tok.kind === 'code'
                        ? 'cm-live-inline-code'
                        : 'cm-live-link';
          collected.push({
            from: absFrom,
            to: absTo,
            deco: Decoration.mark({ class: cls })
          });
        }
      }
    }
  }

  // RangeSetBuilder requires sorted ranges by (from, startSide, to).
  collected.sort((a, b) => a.from - b.from || a.deco.startSide - b.deco.startSide || a.to - b.to);
  for (const item of collected) {
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}

const liveMarkdownPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildLiveDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = buildLiveDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations
  }
);

const liveMarkdownTheme = EditorView.baseTheme({
  '&.cm-live-wysiwyg .cm-gutters': {
    display: 'none'
  },
  '&.cm-live-wysiwyg .cm-content': {
    maxWidth: '760px',
    margin: '0 auto',
    padding: '28px 36px 96px'
  },
  '&.cm-live-wysiwyg .cm-line': {
    padding: '0 4px'
  },
  '.cm-live-heading': {
    fontWeight: '700',
    letterSpacing: '-0.015em',
    paddingTop: '0.45em !important',
    paddingBottom: '0.2em !important'
  },
  '.cm-live-h1': { fontSize: '1.68em', lineHeight: '1.35' },
  '.cm-live-h2': { fontSize: '1.38em', lineHeight: '1.4' },
  '.cm-live-h3': { fontSize: '1.16em', lineHeight: '1.45' },
  '.cm-live-h4': { fontSize: '1.05em' },
  '.cm-live-h5': { fontSize: '0.96em' },
  '.cm-live-h6': { fontSize: '0.9em', opacity: '0.78' },
  '.cm-live-bold': { fontWeight: '700' },
  '.cm-live-italic': { fontStyle: 'italic' },
  '.cm-live-strike': { textDecoration: 'line-through', opacity: '0.68' },
  '.cm-live-highlight': {
    backgroundColor: 'rgba(250, 204, 21, 0.28)',
    borderRadius: '3px',
    padding: '0 2px'
  },
  '.cm-live-underline': {
    textDecoration: 'underline',
    textUnderlineOffset: '3px'
  },
  '.cm-live-inline-code': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: '0.88em',
    backgroundColor: 'rgba(127, 127, 127, 0.16)',
    borderRadius: '4px',
    padding: '1px 5px'
  },
  '.cm-live-link': {
    color: 'var(--accent-color, #3b82f6)',
    textDecoration: 'underline',
    textDecorationColor: 'color-mix(in srgb, var(--accent-color, #3b82f6) 40%, transparent)',
    textUnderlineOffset: '3px'
  },
  '.cm-live-blockquote': {
    borderLeft: '3px solid rgba(127, 127, 127, 0.42)',
    paddingLeft: '14px !important',
    opacity: '0.84'
  },
  '.cm-live-code-fence': {
    opacity: '0.45',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: '0.86em'
  },
  '.cm-live-code-line': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: '0.9em',
    backgroundColor: 'rgba(127, 127, 127, 0.08)'
  },
  '.cm-live-hr-widget': {
    display: 'inline-block',
    width: '100%',
    height: '1px',
    backgroundColor: 'rgba(127, 127, 127, 0.34)',
    verticalAlign: 'middle',
    margin: '10px 0'
  },
  '.cm-live-task-line.is-checked': {
    opacity: '0.62',
    textDecoration: 'line-through'
  },
  '.cm-live-checkbox': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '15px',
    height: '15px',
    marginRight: '8px',
    borderRadius: '4px',
    border: '1.5px solid rgba(127, 127, 127, 0.55)',
    backgroundColor: 'transparent',
    verticalAlign: '-2px',
    cursor: 'pointer',
    padding: '0',
    transition: 'background-color 0.14s ease, border-color 0.14s ease'
  },
  '.cm-live-checkbox.is-checked': {
    backgroundColor: 'var(--accent-color, #3b82f6)',
    borderColor: 'var(--accent-color, #3b82f6)'
  },
  '.cm-live-checkbox.is-checked::after': {
    content: '""',
    width: '4px',
    height: '8px',
    borderRight: '1.8px solid #fff',
    borderBottom: '1.8px solid #fff',
    transform: 'rotate(42deg) translate(-0.5px, -1px)'
  },
  '.cm-live-image-chip': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '2px 8px 2px 3px',
    borderRadius: '6px',
    border: '1px solid rgba(127, 127, 127, 0.25)',
    backgroundColor: 'rgba(127, 127, 127, 0.08)',
    fontSize: '0.86em',
    verticalAlign: 'middle'
  },
  '.cm-live-image-thumb': {
    width: '22px',
    height: '22px',
    objectFit: 'cover',
    borderRadius: '4px'
  },
  '.cm-live-image-label': {
    maxWidth: '220px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  }
});

export const liveMarkdownCompartment = new Compartment();

export function getLiveMarkdownExtension(enabled: boolean): Extension {
  if (!enabled) return [];
  return [
    liveMarkdownPlugin,
    liveMarkdownTheme,
    EditorView.editorAttributes.of({ class: 'cm-live-wysiwyg' })
  ];
}

export interface MermaidInitOptions {
  startOnLoad: boolean;
  theme: string;
  securityLevel: 'strict' | 'loose' | 'antiscript' | 'sandbox';
  suppressErrorRendering: boolean;
  flowchart: { useMaxWidth: boolean; htmlLabels: boolean };
  sequence: { useMaxWidth: boolean };
  gantt: { useMaxWidth: boolean };
  journey: { useMaxWidth: boolean };
  class: { useMaxWidth: boolean };
  state: { useMaxWidth: boolean };
  er: { useMaxWidth: boolean };
  pie: { useMaxWidth: boolean };
  quadrantChart: { useMaxWidth: boolean };
  requirement: { useMaxWidth: boolean };
  gitGraph: { useMaxWidth: boolean };
  c4: { useMaxWidth: boolean };
  mindmap: { useMaxWidth: boolean };
  timeline: { useMaxWidth: boolean };
  sankey: { useMaxWidth: boolean };
  xyChart: { useMaxWidth: boolean };
  block: { useMaxWidth: boolean };
  packet: { useMaxWidth: boolean };
  kanban: { useMaxWidth: boolean };
  architecture: { useMaxWidth: boolean };
  radar: { useMaxWidth: boolean };
}

export const MERMAID_INIT_CONFIG: MermaidInitOptions = {
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
  suppressErrorRendering: true,
  flowchart: { useMaxWidth: true, htmlLabels: true },
  sequence: { useMaxWidth: true },
  gantt: { useMaxWidth: true },
  journey: { useMaxWidth: true },
  class: { useMaxWidth: true },
  state: { useMaxWidth: true },
  er: { useMaxWidth: true },
  pie: { useMaxWidth: true },
  quadrantChart: { useMaxWidth: true },
  requirement: { useMaxWidth: true },
  gitGraph: { useMaxWidth: true },
  c4: { useMaxWidth: true },
  mindmap: { useMaxWidth: true },
  timeline: { useMaxWidth: true },
  sankey: { useMaxWidth: true },
  xyChart: { useMaxWidth: true },
  block: { useMaxWidth: true },
  packet: { useMaxWidth: true },
  kanban: { useMaxWidth: true },
  architecture: { useMaxWidth: true },
  radar: { useMaxWidth: true }
};

export function decodeMermaidCode(rawEncoded: string | null | undefined, fallbackText = ''): string {
  if (rawEncoded) {
    try {
      return decodeURIComponent(rawEncoded);
    } catch {
      return rawEncoded;
    }
  }
  return fallbackText || '';
}

export function isMermaidCodeLang(lang: string | null | undefined): boolean {
  const normalized = String(lang || '').trim().toLowerCase().split(/\s+/)[0];
  return normalized === 'mermaid' || normalized === 'mmd';
}

export function matchInlineMathPrefix(src: string): { raw: string; text: string } | null {
  if (!src || src[0] !== '$' || src[1] === '$') return null;
  const match = src.match(/^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/);
  if (!match) return null;
  const text = match[1].trim();
  if (!text) return null;
  return { raw: match[0], text: match[1] };
}

export function matchBlockMathPrefix(src: string): { raw: string; text: string } | null {
  if (!src || !src.startsWith('$$')) return null;
  const match = src.match(/^\$\$[ \t]*\r?\n?([\s\S]+?)\r?\n?[ \t]*\$\$/);
  if (!match) return null;
  const text = match[1].trim();
  if (!text) return null;
  return { raw: match[0], text };
}

export function matchParenInlineMathPrefix(src: string): { raw: string; text: string } | null {
  if (!src || !src.startsWith('\\(')) return null;
  const match = src.match(/^\\\(([^\n]+?)\\\)/);
  if (!match) return null;
  const text = match[1].trim();
  if (!text) return null;
  return { raw: match[0], text };
}

export function matchBracketBlockMathPrefix(src: string): { raw: string; text: string } | null {
  if (!src || !src.startsWith('\\[')) return null;
  const match = src.match(/^\\\[[ \t]*\r?\n?([\s\S]+?)\r?\n?[ \t]*\\\](?!\()/);
  if (!match) return null;
  const text = match[1].trim();
  if (!text) return null;
  return { raw: match[0], text };
}

export function normalizeHexColorForLatex(color: string | null | undefined, fallback = '2775B6'): string {
  const raw = String(color || '').trim();
  if (!raw) return fallback;
  const hexMatch = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
    }
    return h.toUpperCase();
  }
  const rgbMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const toHex = (n: string) => Math.max(0, Math.min(255, Number(n) || 0)).toString(16).padStart(2, '0').toUpperCase();
    return `${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
  }
  return fallback;
}

export function buildWeChatMathImageUrl(
  latexCode: string,
  options: { isBlock?: boolean; color?: string } = {}
): string {
  const hexColor = normalizeHexColorForLatex(options.color, '2775B6');
  const dpi = options.isBlock ? '140' : '130';
  const fullLatex = `\\dpi{${dpi}} \\bg{transparent} \\fg{${hexColor}} ${String(latexCode || '').trim()}`;
  const encodedLatex = encodeURIComponent(fullLatex)
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `https://latex.codecogs.com/png.image?${encodedLatex}`;
}

export function escapeInlineTextForHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMathElementsWithKatex(
  container: Element | null | undefined,
  katexLib: { render: (tex: string, el: Element, opts: Record<string, unknown>) => void } | null,
  katexAutoRender?: ((el: Element, opts: Record<string, unknown>) => void) | null
): void {
  if (!container) return;

  if (katexLib && typeof katexLib.render === 'function') {
    const mathNodes = container.querySelectorAll('.math-block[data-latex], .math-inline[data-latex]');
    mathNodes.forEach((node) => {
      if (node.getAttribute('data-math-rendered') === 'true' && node.querySelector('.katex')) {
        return;
      }
      const latex = (node.getAttribute('data-latex') || '').trim();
      if (!latex) return;
      const isBlock = node.classList.contains('math-block');
      try {
        katexLib.render(latex, node, {
          displayMode: isBlock,
          throwOnError: false,
          strict: 'ignore',
          output: 'html'
        });
        node.setAttribute('data-math-rendered', 'true');
      } catch {
        // leave text untouched on unexpected KaTeX runtime error
      }
    });
  }

  if (typeof katexAutoRender === 'function') {
    katexAutoRender(container, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      ignoredClasses: ['mermaid', 'mermaid-render-error', 'math-block', 'math-inline', 'katex'],
      output: 'html',
      throwOnError: false,
      strict: 'ignore'
    });
  }
}

let globalMermaidRenderSeq = 0;

export async function renderMermaidNodeList(
  mermaidLib: {
    render: (id: string, code: string, container?: Element) => Promise<{ svg: string; bindFunctions?: (el: Element) => void }>;
  },
  items: Array<{ node: Element; code: string }>,
  options: {
    cache?: { set: (k: string, v: string) => void } | null;
    shouldAbort?: () => boolean;
  } = {}
): Promise<void> {
  if (!mermaidLib || !items.length) return;

  for (const item of items) {
    if (options.shouldAbort?.()) return;
    const { node, code } = item;
    if (!node || !node.isConnected || !code.trim()) continue;

    const renderId = `easymd-mmd-${++globalMermaidRenderSeq}`;
    try {
      const result = await mermaidLib.render(renderId, code);
      if (options.shouldAbort?.() || !node.isConnected) return;
      node.innerHTML = result.svg;
      if (typeof result.bindFunctions === 'function') {
        try {
          result.bindFunctions(node);
        } catch {
          // ignore optional interaction binder failures
        }
      }
      node.setAttribute('data-processed', 'true');
      node.removeAttribute('data-mermaid-error');
      options.cache?.set(code, result.svg);
    } catch (err: any) {
      if (typeof document !== 'undefined') {
        const orphan = document.getElementById(`d${renderId}`) || document.getElementById(renderId);
        if (orphan && !node.contains(orphan)) {
          orphan.remove();
        }
      }
      if (!node.isConnected || options.shouldAbort?.()) continue;
      const msg = escapeInlineTextForHtml(err?.message || err?.str || 'Mermaid 图表语法解析失败');
      node.innerHTML = `<div class="mermaid-render-error" role="alert"><div class="mermaid-render-error-title">Mermaid 语法提示</div><div class="mermaid-render-error-msg">${msg}</div></div>`;
      node.setAttribute('data-mermaid-error', 'true');
      node.removeAttribute('data-processed');
    }
  }
}

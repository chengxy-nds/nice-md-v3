export interface LruCache<V> {
  get: (key: string) => V | undefined;
  set: (key: string, value: V) => void;
  has: (key: string) => boolean;
  delete: (key: string) => boolean;
  clear: () => void;
  size: () => number;
}

export function createLruCache<V>(maxEntries = 24): LruCache<V> {
  const limit = Math.max(1, Math.floor(maxEntries));
  const map = new Map<string, V>();

  return {
    get(key: string): V | undefined {
      if (!map.has(key)) return undefined;
      const val = map.get(key) as V;
      map.delete(key);
      map.set(key, val);
      return val;
    },
    set(key: string, value: V): void {
      if (map.has(key)) {
        map.delete(key);
      } else if (map.size >= limit) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) {
          map.delete(oldestKey);
        }
      }
      map.set(key, value);
    },
    has(key: string): boolean {
      return map.has(key);
    },
    delete(key: string): boolean {
      return map.delete(key);
    },
    clear(): void {
      map.clear();
    },
    size(): number {
      return map.size;
    }
  };
}

export interface PreviewRenderKeyInput {
  markdown: string;
  themeId: string;
  codeThemeId: string;
  customCss?: string;
  customStylesJson?: string;
}

/**
 * Compact length + dual 32-bit FNV-1a hash so LRU cache keys stay small (~60 bytes)
 * instead of retaining full concatenated markdown + CSS strings per entry.
 */
export function hashStringPair(value: string): string {
  const s = value || '';
  const len = s.length;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    const ch = s.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h2 << 5) ^ (h2 >>> 2));
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${len.toString(36)}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
}

export function buildPreviewRenderKey(input: PreviewRenderKeyInput): string {
  return [
    input.themeId || 'raw-markdown',
    input.codeThemeId || 'mdnice-classic',
    hashStringPair(input.customCss || ''),
    hashStringPair(input.customStylesJson || '{}'),
    hashStringPair(input.markdown || '')
  ].join('\u0000');
}

export function rewriteCachedMermaidSvgIds(svgHtml: string, uniqueSuffix: string): string {
  if (!svgHtml || !uniqueSuffix) return svgHtml;
  const idMatch = svgHtml.match(/<svg\b[^>]*\bid=["']([^"']+)["']/i);
  if (!idMatch || !idMatch[1]) return svgHtml;
  const originalId = idMatch[1];
  const nextId = `mermaid-cached-${uniqueSuffix}`;
  if (originalId === nextId) return svgHtml;
  const escaped = originalId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return svgHtml.replace(new RegExp(escaped, 'g'), nextId);
}

export function previewHtmlNeedsPostProcess(html: string): {
  mayHaveMermaid: boolean;
  mayHaveMath: boolean;
} {
  if (!html) {
    return { mayHaveMermaid: false, mayHaveMath: false };
  }
  const mayHaveMermaid = html.includes('mermaid');
  const mayHaveMath =
    html.includes('math-inline') ||
    html.includes('math-block') ||
    html.includes('$') ||
    html.includes('\\(') ||
    html.includes('\\[');
  return { mayHaveMermaid, mayHaveMath };
}

export function hasLikelyLatexMath(text: string): boolean {
  if (!text) return false;
  if (text.includes('\\(') || text.includes('\\[')) return true;
  if (/\$\$[\s\S]+?\$\$/.test(text)) return true;
  // Match balanced inline $...$ without crossing newlines and without matching lone currency like "$100"
  return /(^|[^\\$])\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/m.test(text);
}

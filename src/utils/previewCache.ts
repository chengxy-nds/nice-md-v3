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

export function buildPreviewRenderKey(input: PreviewRenderKeyInput): string {
  return [
    input.themeId || 'raw-markdown',
    input.codeThemeId || 'mdnice-classic',
    input.customCss || '',
    input.customStylesJson || '{}',
    input.markdown || ''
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

export function hasLikelyLatexMath(text: string): boolean {
  if (!text) return false;
  if (text.includes('\\(') || text.includes('\\[')) return true;
  if (/\$\$[\s\S]+?\$\$/.test(text)) return true;
  // Match balanced inline $...$ without crossing newlines and without matching lone currency like "$100"
  return /(^|[^\\$])\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/m.test(text);
}

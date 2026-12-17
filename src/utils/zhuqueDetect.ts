/**
 * Tencent Zhuque AI content detection configuration, Markdown-to-plain offset
 * mapping, response normalization, donut geometry, and proxy request helpers.
 */

export const ZHUQUE_CONFIG_STORAGE_KEY = 'easymd_zhuque_ai_detect_config_v1';
export const ZHUQUE_CONFIG_UPDATED_EVENT = 'easymd-zhuque-config-updated';
export const DEFAULT_ZHUQUE_ENDPOINT = 'https://ai-gateway.edgeone.link/v1/providers/zhuque-text/classify';

export type ZhuqueCategory = 'human' | 'suspected' | 'ai';
export type ZhuqueHighlightFilter = 'all' | 'risk' | 'ai' | 'suspected' | 'human';

export interface ZhuqueConfig {
  enabled: boolean;
  isDefault: boolean;
  endpoint: string;
  apiKey: string;
  skipCodeAndFrontMatter: boolean;
}

export interface DetectableTextExtraction {
  plainText: string;
  map: number[];
}

export interface ZhuqueSegment {
  id: string;
  order: number;
  from: number;
  to: number;
  category: ZhuqueCategory;
  conf: number;
  text: string;
}

export interface ZhuqueRatios {
  human: number;
  suspected: number;
  ai: number;
}

export interface ZhuqueDetectResult {
  status: string;
  softmaxConfidence: number;
  ratios: ZhuqueRatios;
  segments: ZhuqueSegment[];
  counts: {
    human: number;
    suspected: number;
    ai: number;
    total: number;
  };
  detectedAt: number;
  plainLength: number;
}

export const ZHUQUE_HISTORY_STORAGE_KEY = 'easymd_zhuque_detect_history_v1';
export const MAX_ZHUQUE_HISTORY_PER_DOC = 12;

export interface ZhuqueHistoryEntry {
  id: string;
  detectedAt: number;
  ratios: ZhuqueRatios;
  segmentCount: number;
  plainLength: number;
}

export interface ZhuqueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DonutArcItem {
  category: ZhuqueCategory;
  label: string;
  color: string;
  percent: number;
  percentText: string;
  dashArray: string;
  dashOffset: number;
}

export const ZHUQUE_CATEGORY_META: Record<
  ZhuqueCategory,
  { label: string; shortLabel: string; color: string; strokeColor: string }
> = {
  human: {
    label: '人工特征',
    shortLabel: '人工',
    color: '#BFE3B4',
    strokeColor: '#5B9A4A'
  },
  suspected: {
    label: '疑似AI',
    shortLabel: '疑似',
    color: '#F5D8A9',
    strokeColor: '#C58524'
  },
  ai: {
    label: 'AI特征',
    shortLabel: 'AI',
    color: '#F8C4C4',
    strokeColor: '#D6555B'
  }
};

export function createDefaultZhuqueConfig(): ZhuqueConfig {
  return {
    enabled: false,
    isDefault: true,
    endpoint: DEFAULT_ZHUQUE_ENDPOINT,
    apiKey: '',
    skipCodeAndFrontMatter: true
  };
}

export function normalizeZhuqueEndpoint(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return DEFAULT_ZHUQUE_ENDPOINT;
  if (/^https?:\/\//i.test(trimmed)) {
    // Allow users to enter either full classify URL or gateway baseURL like https://ai-gateway.edgeone.link/v1
    const clean = trimmed.replace(/\/+$/, '');
    if (/\/v1\/providers\/zhuque-text\/classify$/i.test(clean)) {
      return clean;
    }
    if (/\/v1$/i.test(clean)) {
      return `${clean}/providers/zhuque-text/classify`;
    }
    if (/^https?:\/\/[^/]+$/i.test(clean)) {
      return `${clean}/v1/providers/zhuque-text/classify`;
    }
    return clean;
  }
  return DEFAULT_ZHUQUE_ENDPOINT;
}

export function loadZhuqueConfig(): ZhuqueConfig {
  const fallback = createDefaultZhuqueConfig();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(ZHUQUE_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      enabled: Boolean(parsed.enabled),
      isDefault: parsed.isDefault !== false,
      endpoint: String(parsed.endpoint || DEFAULT_ZHUQUE_ENDPOINT).trim() || DEFAULT_ZHUQUE_ENDPOINT,
      apiKey: String(parsed.apiKey || '').trim(),
      skipCodeAndFrontMatter: parsed.skipCodeAndFrontMatter !== false
    };
  } catch {
    return fallback;
  }
}

export function saveZhuqueConfig(partial: Partial<ZhuqueConfig>): ZhuqueConfig {
  const current = loadZhuqueConfig();
  const next: ZhuqueConfig = {
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : current.enabled,
    isDefault: partial.isDefault !== undefined ? Boolean(partial.isDefault) : current.isDefault,
    endpoint:
      partial.endpoint !== undefined
        ? (String(partial.endpoint || '').trim() || DEFAULT_ZHUQUE_ENDPOINT)
        : current.endpoint,
    apiKey: partial.apiKey !== undefined ? String(partial.apiKey || '').trim() : current.apiKey,
    skipCodeAndFrontMatter:
      partial.skipCodeAndFrontMatter !== undefined
        ? Boolean(partial.skipCodeAndFrontMatter)
        : current.skipCodeAndFrontMatter
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ZHUQUE_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(ZHUQUE_CONFIG_UPDATED_EVENT, { detail: { enabled: next.enabled, isDefault: next.isDefault } }));
  }
  return next;
}

export function isZhuqueReady(config: ZhuqueConfig | null | undefined, serverHasDefault = false): boolean {
  if (!config) return Boolean(serverHasDefault);
  if (!config.enabled) return Boolean(serverHasDefault);
  return Boolean((config.apiKey && config.apiKey.trim()) || serverHasDefault);
}

/**
 * Extract plain readable prose from Markdown while keeping a character-level
 * map (`map[plainIdx] = sourceIdx`) back into the original Markdown string.
 */
export function extractDetectableTextWithMap(
  markdown: string,
  options: { skipCodeAndFrontMatter?: boolean } = {}
): DetectableTextExtraction {
  const src = String(markdown ?? '');
  if (!src) return { plainText: '', map: [] };

  const skipNoise = options.skipCodeAndFrontMatter !== false;
  if (!skipNoise) {
    const map = new Array<number>(src.length);
    for (let i = 0; i < src.length; i += 1) map[i] = i;
    return { plainText: src, map };
  }

  const chars: string[] = [];
  const map: number[] = [];
  let idx = 0;
  const len = src.length;

  // 1. Skip leading YAML front matter (--- ... ---)
  if (src.startsWith('---\n') || src.startsWith('---\r\n')) {
    const fmEndMatch = src.slice(3).match(/\r?\n---(?:\r?\n|$)/);
    if (fmEndMatch && typeof fmEndMatch.index === 'number') {
      idx = 3 + fmEndMatch.index + fmEndMatch[0].length;
    }
  }

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  while (idx < len) {
    // Line-by-line scan so block prefixes and fenced blocks are handled accurately
    let lineEnd = src.indexOf('\n', idx);
    const hasNewline = lineEnd !== -1;
    if (!hasNewline) lineEnd = len;
    const rawLine = src.slice(idx, lineEnd);
    const trimmedStart = rawLine.trimStart();

    // Fenced code block toggle
    const fenceMatch = trimmedStart.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        idx = hasNewline ? lineEnd + 1 : len;
        continue;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && trimmedStart.slice(marker.length).trim() === '') {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        idx = hasNewline ? lineEnd + 1 : len;
        continue;
      }
    }

    if (inFence) {
      idx = hasNewline ? lineEnd + 1 : len;
      continue;
    }

    // Pure horizontal rule or empty line
    if (/^\s*(?:[-*_]\s*){3,}$/.test(rawLine)) {
      idx = hasNewline ? lineEnd + 1 : len;
      continue;
    }

    // Blank line -> preserve paragraph break if we already emitted prose
    if (rawLine.trim() === '') {
      if (chars.length > 0 && chars[chars.length - 1] !== '\n') {
        chars.push('\n');
        map.push(idx);
      }
      idx = hasNewline ? lineEnd + 1 : len;
      continue;
    }

    // Skip standalone Markdown block prefixes (#, >, -, *, +, 1., [x])
    let cursor = idx;
    const prefixMatch = rawLine.match(/^\s*(?:(?:>\s*)+)?(?:#{1,6}\s+|(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?)?/);
    if (prefixMatch && prefixMatch[0]) {
      cursor += prefixMatch[0].length;
    }

    // Scan inline tokens inside the line
    let lineEmitted = false;
    while (cursor < lineEnd) {
      const ch = src[cursor];

      // HTML comments <!-- ... -->
      if (ch === '<' && src.startsWith('<!--', cursor)) {
        const commentClose = src.indexOf('-->', cursor + 4);
        if (commentClose !== -1 && commentClose < lineEnd) {
          cursor = commentClose + 3;
          continue;
        }
      }

      // Skip Markdown image ![alt](url) completely so URLs/captions don't distort AI score
      if (ch === '!' && src[cursor + 1] === '[') {
        const closeBracket = src.indexOf(']', cursor + 2);
        if (closeBracket !== -1 && closeBracket < lineEnd && src[closeBracket + 1] === '(') {
          const closeParen = src.indexOf(')', closeBracket + 2);
          if (closeParen !== -1 && closeParen < lineEnd) {
            cursor = closeParen + 1;
            continue;
          }
        }
      }

      // Markdown link [label](url) -> keep label text, skip brackets and (url)
      if (ch === '[') {
        const closeBracket = src.indexOf(']', cursor + 1);
        if (closeBracket !== -1 && closeBracket < lineEnd && src[closeBracket + 1] === '(') {
          const closeParen = src.indexOf(')', closeBracket + 2);
          if (closeParen !== -1 && closeParen < lineEnd) {
            for (let k = cursor + 1; k < closeBracket; k += 1) {
              chars.push(src[k]);
              map.push(k);
              lineEmitted = true;
            }
            cursor = closeParen + 1;
            continue;
          }
        }
      }

      // Skip inline formatting markers **, __, ~~, ==, `
      if (
        (ch === '*' && src[cursor + 1] === '*') ||
        (ch === '_' && src[cursor + 1] === '_') ||
        (ch === '~' && src[cursor + 1] === '~') ||
        (ch === '=' && src[cursor + 1] === '=')
      ) {
        cursor += 2;
        continue;
      }
      if (ch === '`') {
        cursor += 1;
        continue;
      }

      // Skip carriage return
      if (ch === '\r') {
        cursor += 1;
        continue;
      }

      chars.push(ch);
      map.push(cursor);
      lineEmitted = true;
      cursor += 1;
    }

    if (lineEmitted && hasNewline) {
      chars.push('\n');
      map.push(lineEnd);
    }

    idx = hasNewline ? lineEnd + 1 : len;
  }

  // Trim trailing newlines
  while (chars.length > 0 && chars[chars.length - 1] === '\n') {
    chars.pop();
    map.pop();
  }

  return {
    plainText: chars.join(''),
    map
  };
}

export function normalizeZhuqueCategory(rawLabel: unknown): ZhuqueCategory {
  if (rawLabel === 2 || rawLabel === '2') return 'ai';
  if (rawLabel === 1 || rawLabel === '1') return 'suspected';
  if (rawLabel === 0 || rawLabel === '0') return 'human';

  const str = String(rawLabel ?? '').trim().toLowerCase();
  if (!str) return 'human';
  if (str.includes('疑似') || str.includes('suspect') || str.includes('mixed') || str.includes('uncertain')) {
    return 'suspected';
  }
  if (str === 'ai' || str.includes('ai特征') || str.includes('ai生成') || str.includes('machine') || str.includes('generated')) {
    return 'ai';
  }
  if (str.includes('人工') || str.includes('人类') || str.includes('human')) {
    return 'human';
  }
  return 'human';
}

function toSafeRatioNumber(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export function normalizeRatiosToPercent(rawRatios: Record<string, unknown> | null | undefined, segments: ZhuqueSegment[]): ZhuqueRatios {
  let human = 0;
  let suspected = 0;
  let ai = 0;

  if (rawRatios && typeof rawRatios === 'object') {
    human = toSafeRatioNumber(
      rawRatios['0'] ?? rawRatios.human ?? rawRatios.Human ?? rawRatios['人工特征'] ?? rawRatios['人工'] ?? 0
    );
    suspected = toSafeRatioNumber(
      rawRatios['1'] ?? rawRatios.suspected ?? rawRatios.Suspected ?? rawRatios['疑似AI'] ?? rawRatios['疑似'] ?? 0
    );
    ai = toSafeRatioNumber(
      rawRatios['2'] ?? rawRatios.ai ?? rawRatios.AI ?? rawRatios['AI特征'] ?? rawRatios['AI生成'] ?? 0
    );
  }

  let total = human + suspected + ai;

  // Fallback: compute weighted character proportions from segments
  if (total <= 0 && segments.length > 0) {
    for (const seg of segments) {
      const weight = Math.max(1, (seg.text || '').length || (seg.to - seg.from));
      if (seg.category === 'human') human += weight;
      else if (seg.category === 'suspected') suspected += weight;
      else ai += weight;
    }
    total = human + suspected + ai;
  }

  if (total <= 0) {
    return { human: 0, suspected: 0, ai: 0 };
  }

  const hPct = Math.round((human / total) * 10000) / 100;
  const sPct = Math.round((suspected / total) * 10000) / 100;
  const aPct = Math.max(0, Math.round((100 - hPct - sPct) * 100) / 100);

  return {
    human: hPct,
    suspected: sPct,
    ai: aPct
  };
}

function locateSegmentInSource(
  segText: string,
  position: unknown,
  sourceMarkdown: string,
  extraction: DetectableTextExtraction,
  searchFromSourceIdx: number
): { from: number; to: number } | null {
  const srcLen = sourceMarkdown.length;
  const { plainText, map } = extraction;

  // 1. Primary: use Zhuque position [start, end] mapped through extraction.map
  if (Array.isArray(position) && position.length >= 2) {
    const startRaw = Number(position[0]);
    const endRaw = Number(position[1]);
    if (Number.isFinite(startRaw) && Number.isFinite(endRaw) && endRaw > startRaw && map.length > 0) {
      const clampedStart = Math.max(0, Math.min(Math.floor(startRaw), map.length - 1));
      const clampedEndIdx = Math.max(clampedStart, Math.min(Math.floor(endRaw) - 1, map.length - 1));
      const from = map[clampedStart];
      const to = Math.min(srcLen, map[clampedEndIdx] + 1);
      if (to > from) {
        // Sanity-check against segText when available so misaligned offsets fall through cleanly
        const cleanSeg = String(segText || '').trim();
        if (!cleanSeg) {
          return { from, to };
        }
        const plainSlice = plainText.slice(clampedStart, clampedEndIdx + 1).trim();
        const probe = cleanSeg.slice(0, Math.min(8, cleanSeg.length));
        if (plainSlice.includes(probe) || cleanSeg.includes(plainSlice.slice(0, Math.min(8, plainSlice.length)))) {
          return { from, to };
        }
      }
    }
  }

  // 2. Fallback: search segText inside plainText then map back to source
  const cleanSeg = String(segText || '').trim();
  if (!cleanSeg) return null;

  const plainSearchStart = map.findIndex((srcPos) => srcPos >= searchFromSourceIdx);
  const startInPlain = plainSearchStart >= 0 ? plainSearchStart : 0;
  let foundPlain = plainText.indexOf(cleanSeg, startInPlain);
  if (foundPlain === -1 && cleanSeg.length > 12) {
    foundPlain = plainText.indexOf(cleanSeg.slice(0, 12), startInPlain);
  }
  if (foundPlain === -1) {
    foundPlain = plainText.indexOf(cleanSeg);
  }
  if (foundPlain !== -1 && map.length > 0) {
    const endPlain = Math.min(map.length - 1, foundPlain + cleanSeg.length - 1);
    const from = map[foundPlain];
    const to = Math.min(srcLen, map[endPlain] + 1);
    if (to > from) return { from, to };
  }

  // 3. Direct substring fallback inside sourceMarkdown
  const directIdx = sourceMarkdown.indexOf(cleanSeg, Math.max(0, searchFromSourceIdx));
  if (directIdx !== -1) {
    return { from: directIdx, to: Math.min(srcLen, directIdx + cleanSeg.length) };
  }

  return null;
}

export function sanitizeNonOverlappingZhuqueSegments<T extends { from: number; to: number }>(
  segments: T[],
  maxLength?: number
): T[] {
  if (!Array.isArray(segments) || segments.length === 0) return [];
  const cap = typeof maxLength === 'number' && Number.isFinite(maxLength) && maxLength >= 0
    ? maxLength
    : Infinity;

  const sorted = segments
    .map((seg) => {
      const from = Math.max(0, Math.min(cap, Number(seg?.from ?? 0)));
      const to = Math.max(0, Math.min(cap, Number(seg?.to ?? 0)));
      return { ...seg, from, to };
    })
    .filter((seg) => seg.to > seg.from)
    .sort((a, b) => (a.from !== b.from ? a.from - b.from : a.to - b.to));

  const nonOverlapping: T[] = [];
  let lastTo = 0;
  for (const seg of sorted) {
    const start = Math.max(seg.from, lastTo);
    if (seg.to <= start) continue;
    nonOverlapping.push({
      ...seg,
      from: start,
      to: seg.to
    });
    lastTo = seg.to;
  }
  return nonOverlapping;
}

export function normalizeZhuqueResponse(
  rawResponse: any,
  sourceMarkdown: string,
  extraction: DetectableTextExtraction
): ZhuqueDetectResult {
  const payload = rawResponse?.data && typeof rawResponse.data === 'object'
    ? rawResponse.data
    : (rawResponse?.result && typeof rawResponse.result === 'object' ? rawResponse.result : rawResponse || {});

  const rawSegmentsInput = Array.isArray(payload.segment_labels)
    ? payload.segment_labels
    : (Array.isArray(payload.segments) ? payload.segments : []);

  const rawSegments = rawSegmentsInput
    .map((item: any, idx: number) => ({ item, idx }))
    .sort((a, b) => {
      const aPos = Array.isArray(a.item?.position) && Number.isFinite(Number(a.item.position[0]))
        ? Number(a.item.position[0])
        : null;
      const bPos = Array.isArray(b.item?.position) && Number.isFinite(Number(b.item.position[0]))
        ? Number(b.item.position[0])
        : null;
      if (aPos !== null && bPos !== null && aPos !== bPos) return aPos - bPos;
      const aOrd = Number.isFinite(Number(a.item?.order)) ? Number(a.item.order) : a.idx;
      const bOrd = Number.isFinite(Number(b.item?.order)) ? Number(b.item.order) : b.idx;
      return aOrd !== bOrd ? aOrd - bOrd : a.idx - b.idx;
    });

  const rawMapped: ZhuqueSegment[] = [];
  let cursorSourceIdx = 0;

  for (let i = 0; i < rawSegments.length; i += 1) {
    const { item, idx } = rawSegments[i];
    if (!item || typeof item !== 'object') continue;
    const text = String(item.text ?? item.content ?? '');
    const category = normalizeZhuqueCategory(item.label ?? item.label_name ?? item.category);
    const confRaw = Number(item.conf ?? item.confidence ?? item.score ?? 0);
    const conf = Number.isFinite(confRaw) ? Math.max(0, Math.min(1, confRaw > 1 ? confRaw / 100 : confRaw)) : 0;
    const range = locateSegmentInSource(text, item.position, sourceMarkdown, extraction, cursorSourceIdx);
    if (!range || range.to <= range.from) continue;

    // Prevent overlapping ranges which would stack highlight colors in CodeMirror
    const adjustedFrom = Math.max(range.from, cursorSourceIdx);
    if (range.to <= adjustedFrom) continue;

    rawMapped.push({
      id: `zq-seg-${idx + 1}`,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : i + 1,
      from: adjustedFrom,
      to: range.to,
      category,
      conf,
      text: text.trim() || sourceMarkdown.slice(adjustedFrom, range.to).trim()
    });
    cursorSourceIdx = range.to;
  }

  const mappedSegments = sanitizeNonOverlappingZhuqueSegments(rawMapped, sourceMarkdown.length);

  const ratios = normalizeRatiosToPercent(payload.labels_ratio, mappedSegments);
  const counts = {
    human: 0,
    suspected: 0,
    ai: 0,
    total: mappedSegments.length
  };
  for (const seg of mappedSegments) {
    counts[seg.category] += 1;
  }

  const rawConf = Number(payload.softmax_confidence ?? payload.confidence ?? 0);
  const softmaxConfidence = Number.isFinite(rawConf)
    ? Math.max(0, Math.min(1, rawConf > 1 ? rawConf / 100 : rawConf))
    : ratios.ai / 100;

  return {
    status: String(payload.status || 'success'),
    softmaxConfidence,
    ratios,
    segments: mappedSegments,
    counts,
    detectedAt: Date.now(),
    plainLength: extraction.plainText.length
  };
}

export function formatPercent(val: number): string {
  const n = Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0;
  return `${n.toFixed(2)}%`;
}

export function buildDonutChartArcs(ratios: ZhuqueRatios, radius = 42): DonutArcItem[] {
  const circumference = 2 * Math.PI * radius;
  const order: ZhuqueCategory[] = ['human', 'suspected', 'ai'];
  const items: DonutArcItem[] = [];
  let accumulated = 0;

  for (const category of order) {
    const pct = Math.max(0, Math.min(100, Number(ratios?.[category] ?? 0)));
    const arcLen = (pct / 100) * circumference;
    const meta = ZHUQUE_CATEGORY_META[category];
    items.push({
      category,
      label: meta.label,
      color: meta.color,
      percent: pct,
      percentText: formatPercent(pct),
      dashArray: `${arcLen.toFixed(2)} ${circumference.toFixed(2)}`,
      dashOffset: -accumulated
    });
    accumulated += arcLen;
  }

  return items;
}

export function filterZhuqueSegments(
  segments: ZhuqueSegment[],
  filter: ZhuqueHighlightFilter
): ZhuqueSegment[] {
  if (!Array.isArray(segments) || segments.length === 0) return [];
  if (filter === 'all') return segments;
  if (filter === 'risk') {
    return segments.filter((s) => s.category === 'ai' || s.category === 'suspected');
  }
  return segments.filter((s) => s.category === filter);
}

export async function checkZhuqueProxyStatus(): Promise<{ available: boolean; hasDefaultKey: boolean; defaultEndpoint: string }> {
  try {
    const res = await fetch('/api/zhuque-detect', { method: 'GET' });
    if (!res.ok) {
      return { available: false, hasDefaultKey: false, defaultEndpoint: DEFAULT_ZHUQUE_ENDPOINT };
    }
    const data = await res.json();
    return {
      available: true,
      hasDefaultKey: Boolean(data?.hasDefaultKey),
      defaultEndpoint: String(data?.defaultEndpoint || DEFAULT_ZHUQUE_ENDPOINT)
    };
  } catch {
    return { available: false, hasDefaultKey: false, defaultEndpoint: DEFAULT_ZHUQUE_ENDPOINT };
  }
}

export async function requestZhuqueDetect({
  markdown,
  config,
  signal
}: {
  markdown: string;
  config: ZhuqueConfig;
  signal?: AbortSignal;
}): Promise<ZhuqueDetectResult> {
  const extraction = extractDetectableTextWithMap(markdown, {
    skipCodeAndFrontMatter: config?.skipCodeAndFrontMatter !== false
  });
  const plain = extraction.plainText.trim();
  if (!plain) {
    throw new Error('当前文档缺少可检测的正文内容');
  }

  const endpoint = normalizeZhuqueEndpoint(config?.endpoint);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (config?.apiKey && config.apiKey.trim()) {
    headers['X-Zhuque-Api-Key'] = config.apiKey.trim();
  }

  const response = await fetch('/api/zhuque-detect', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      text: extraction.plainText,
      is_merge: false,
      endpoint
    })
  });

  const rawText = await response.text();
  let data: any = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errMsg =
      data?.error ||
      data?.message ||
      data?.msg ||
      `朱雀检测接口请求失败（HTTP ${response.status}）`;
    throw new Error(String(errMsg));
  }

  if (data?.status && String(data.status).toLowerCase() !== 'success' && !Array.isArray(data.segment_labels)) {
    throw new Error(String(data.error || data.message || `检测返回异常状态：${data.status}`));
  }

  return normalizeZhuqueResponse(data, markdown, extraction);
}

function getZhuqueStorage(storage?: ZhuqueStorageLike | null): ZhuqueStorageLike | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function readAllZhuqueHistoryMap(storage?: ZhuqueStorageLike | null): Record<string, ZhuqueHistoryEntry[]> {
  const store = getZhuqueStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(ZHUQUE_HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, ZhuqueHistoryEntry[]>;
  } catch {
    return {};
  }
}

function writeAllZhuqueHistoryMap(
  map: Record<string, ZhuqueHistoryEntry[]>,
  storage?: ZhuqueStorageLike | null
): void {
  const store = getZhuqueStorage(storage);
  if (!store) return;
  try {
    store.setItem(ZHUQUE_HISTORY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function sanitizeHistoryEntry(raw: unknown): ZhuqueHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const detectedAt = Number(item.detectedAt);
  const ratiosObj = item.ratios && typeof item.ratios === 'object' ? (item.ratios as Record<string, unknown>) : null;
  if (!Number.isFinite(detectedAt) || detectedAt <= 0 || !ratiosObj) return null;
  const clampPct = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n * 100) / 100));
  };
  return {
    id: String(item.id || `zq-h-${detectedAt}`),
    detectedAt,
    ratios: {
      human: clampPct(ratiosObj.human),
      suspected: clampPct(ratiosObj.suspected),
      ai: clampPct(ratiosObj.ai)
    },
    segmentCount: Math.max(0, Math.floor(Number(item.segmentCount) || 0)),
    plainLength: Math.max(0, Math.floor(Number(item.plainLength) || 0))
  };
}

export function loadZhuqueHistory(
  docId: string,
  storage?: ZhuqueStorageLike | null
): ZhuqueHistoryEntry[] {
  const key = String(docId || '').trim();
  if (!key) return [];
  const all = readAllZhuqueHistoryMap(storage);
  const rawList = Array.isArray(all[key]) ? all[key] : [];
  return rawList
    .map(sanitizeHistoryEntry)
    .filter((entry): entry is ZhuqueHistoryEntry => entry !== null)
    .slice(0, MAX_ZHUQUE_HISTORY_PER_DOC);
}

export function appendZhuqueHistory(
  docId: string,
  result: Pick<ZhuqueDetectResult, 'ratios' | 'detectedAt' | 'plainLength'> & {
    segments?: unknown[];
    counts?: { total?: number };
  },
  storage?: ZhuqueStorageLike | null
): ZhuqueHistoryEntry[] {
  const key = String(docId || '').trim();
  if (!key || !result) return [];
  const detectedAt = Number.isFinite(Number(result.detectedAt)) && Number(result.detectedAt) > 0
    ? Number(result.detectedAt)
    : Date.now();
  const entry = sanitizeHistoryEntry({
    id: `zq-h-${detectedAt}-${Math.random().toString(36).slice(2, 6)}`,
    detectedAt,
    ratios: result.ratios,
    segmentCount: Array.isArray(result.segments)
      ? result.segments.length
      : Number(result.counts?.total || 0),
    plainLength: result.plainLength
  });
  if (!entry) return loadZhuqueHistory(key, storage);

  const all = readAllZhuqueHistoryMap(storage);
  const existing = loadZhuqueHistory(key, storage);
  const next = [entry, ...existing].slice(0, MAX_ZHUQUE_HISTORY_PER_DOC);
  all[key] = next;
  writeAllZhuqueHistoryMap(all, storage);
  return next;
}

export function clearZhuqueHistory(
  docId: string,
  storage?: ZhuqueStorageLike | null
): void {
  const key = String(docId || '').trim();
  if (!key) return;
  const all = readAllZhuqueHistoryMap(storage);
  if (key in all) {
    delete all[key];
    writeAllZhuqueHistoryMap(all, storage);
  }
}

export function computeZhuqueAiDelta(history: ZhuqueHistoryEntry[]): number | null {
  if (!Array.isArray(history) || history.length < 2) return null;
  const latest = Number(history[0]?.ratios?.ai);
  const previous = Number(history[1]?.ratios?.ai);
  if (!Number.isFinite(latest) || !Number.isFinite(previous)) return null;
  return Math.round((latest - previous) * 10) / 10;
}

export function formatZhuqueHistoryTime(timestamp: number, now: number = Date.now()): string {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || ts <= 0) return '--:--';
  const d = new Date(ts);
  const ref = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay =
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate();
  if (sameDay) return hhmm;
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${hhmm}`;
}

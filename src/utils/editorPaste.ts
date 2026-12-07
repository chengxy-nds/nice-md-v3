export interface ClipboardLikeFile {
  name?: string;
  type: string;
}

export interface ClipboardLikeItem {
  type: string;
  getAsFile?: () => ClipboardLikeFile | null;
}

export interface ClipboardLikeData {
  files?: Iterable<ClipboardLikeFile> | ArrayLike<ClipboardLikeFile> | null;
  items?: Iterable<ClipboardLikeItem> | ArrayLike<ClipboardLikeItem> | null;
  getData: (format: string) => string;
}

export type PastePayload =
  | { kind: 'image'; file: ClipboardLikeFile }
  | { kind: 'text'; text: string }
  | { kind: 'none' };

/**
 * Normalize Windows (\r\n) and legacy Mac (\r) line endings to \n so CodeMirror 6
 * document lengths and selection offsets always match 1:1.
 */
export function normalizeLineEndings(text: string): string {
  if (!text) return '';
  return text.replace(/\r\n?/g, '\n');
}

function findClipboardImageFile(clipboardData: ClipboardLikeData): ClipboardLikeFile | null {
  const files = clipboardData.files;
  if (files) {
    for (const file of Array.from(files)) {
      if (file && typeof file.type === 'string' && file.type.startsWith('image/')) {
        return file;
      }
    }
  }
  const items = clipboardData.items;
  if (items) {
    for (const item of Array.from(items)) {
      if (item && typeof item.type === 'string' && item.type.startsWith('image/') && typeof item.getAsFile === 'function') {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }
  return null;
}

function safeGetData(clipboardData: ClipboardLikeData, format: string): string {
  try {
    return clipboardData.getData(format) || '';
  } catch {
    return '';
  }
}

/**
 * Resolve clipboard paste intent cleanly across Windows, macOS, browsers, Word/WPS/Excel,
 * WeChat, Feishu, Notion, and screenshot tools:
 * - Pure images (screenshots, browser "Copy Image") or Finder-copied image files -> 'image'
 * - Rich text copied from Office/WPS/Excel/WeChat (which attach BOTH text/plain AND an image/png preview) -> 'text'
 * - HTML-only clipboard payloads (without text/plain) -> converted to Markdown/text via htmlConverter
 */
export function resolveClipboardPastePayload(
  clipboardData: ClipboardLikeData | null | undefined,
  htmlConverter?: (html: string) => string
): PastePayload {
  if (!clipboardData) return { kind: 'none' };

  const imageFile = findClipboardImageFile(clipboardData);
  const plainText = safeGetData(clipboardData, 'text/plain') || safeGetData(clipboardData, 'text');
  const htmlText = safeGetData(clipboardData, 'text/html');
  const trimmedPlain = plainText.trim();

  // Image wins when there is no real text, or when macOS Finder puts only the image filename in text/plain.
  const isImageFileNameOnly =
    Boolean(imageFile?.name) &&
    trimmedPlain.length > 0 &&
    trimmedPlain === (imageFile?.name || '').trim();

  if (imageFile && (!trimmedPlain || isImageFileNameOnly)) {
    return { kind: 'image', file: imageFile };
  }

  if (plainText.length > 0) {
    return { kind: 'text', text: normalizeLineEndings(plainText) };
  }

  if (htmlText.trim().length > 0) {
    let converted = '';
    if (htmlConverter) {
      try {
        converted = htmlConverter(htmlText) || '';
      } catch {
        converted = '';
      }
    }
    if (!converted) {
      converted = htmlText.replace(/<[^>]+>/g, '');
    }
    const normalized = normalizeLineEndings(converted);
    if (normalized.length > 0) {
      return { kind: 'text', text: normalized };
    }
  }

  if (imageFile) {
    return { kind: 'image', file: imageFile };
  }

  return { kind: 'none' };
}

/**
 * Compute guaranteed in-bounds change and cursor offset after pasting into a document.
 */
export function computeSafePasteRange(
  docLength: number,
  from: number,
  to: number,
  rawText: string
): { from: number; to: number; insert: string; nextPos: number } {
  const safeDocLen = Math.max(0, docLength);
  const safeFrom = Math.max(0, Math.min(from, safeDocLen));
  const safeTo = Math.max(safeFrom, Math.min(to, safeDocLen));
  const insert = normalizeLineEndings(rawText);
  const nextDocLen = safeDocLen - (safeTo - safeFrom) + insert.length;
  const nextPos = Math.min(nextDocLen, safeFrom + insert.length);
  return { from: safeFrom, to: safeTo, insert, nextPos };
}

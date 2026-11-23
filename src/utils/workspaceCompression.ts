/**
 * Compact JSON + Gzip Compression Utilities for Cloud Object Storage Sync
 * Uses native Web Streams CompressionStream/DecompressionStream with zero external deps,
 * while remaining 100% backward-compatible with legacy uncompressed UTF-8 JSON snapshots.
 */

export interface EncodedWorkspacePayload {
  bodyBytes: Uint8Array;
  contentType: string;
  compressed: boolean;
  rawBytes: number;
  encodedBytes: number;
}

export interface WorkspaceUploadStats {
  compressed: boolean;
  rawBytes: number;
  uploadedBytes: number;
  savedBytes: number;
  savedPercent: number;
}

const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;

function concatUint8Arrays(chunks: Uint8Array[], totalLength: number): Uint8Array {
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function runTransformStream(
  input: Uint8Array,
  transform: CompressionStream | DecompressionStream
): Promise<Uint8Array> {
  const writer = transform.writable.getWriter();
  const reader = transform.readable.getReader();

  const writePromise = (async () => {
    await writer.write(input as unknown as BufferSource);
    await writer.close();
  })();

  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  const readPromise = (async () => {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
        chunks.push(chunk);
        totalLength += chunk.byteLength;
      }
    }
  })();

  await Promise.all([writePromise, readPromise]);
  return concatUint8Arrays(chunks, totalLength);
}

export function isGzipBytes(bytes: Uint8Array | null | undefined): boolean {
  return Boolean(bytes && bytes.byteLength >= 2 && bytes[0] === GZIP_MAGIC_0 && bytes[1] === GZIP_MAGIC_1);
}

export async function encodeWorkspacePayload(
  payload: unknown,
  options: { allowCompression?: boolean } = {}
): Promise<EncodedWorkspacePayload> {
  const compactJson = JSON.stringify(payload);
  const rawBytesArr = new TextEncoder().encode(compactJson);
  const rawBytes = rawBytesArr.byteLength;
  const allowCompression = options.allowCompression !== false;

  if (allowCompression && typeof CompressionStream === 'function' && rawBytes > 0) {
    try {
      const compressedBytes = await runTransformStream(rawBytesArr, new CompressionStream('gzip'));
      if (compressedBytes.byteLength > 0 && compressedBytes.byteLength < rawBytes) {
        return {
          bodyBytes: compressedBytes,
          contentType: 'application/octet-stream',
          compressed: true,
          rawBytes,
          encodedBytes: compressedBytes.byteLength,
        };
      }
    } catch {
      // Fallback safely to compact UTF-8 JSON if CompressionStream fails on this runtime.
    }
  }

  return {
    bodyBytes: rawBytesArr,
    contentType: 'application/json',
    compressed: false,
    rawBytes,
    encodedBytes: rawBytes,
  };
}

export async function decodeWorkspacePayload(
  input: ArrayBuffer | Uint8Array | string | null | undefined,
  providerLabel = '云端'
): Promise<Record<string, unknown> | null> {
  if (input === null || input === undefined) return null;

  let text = '';
  if (typeof input === 'string') {
    text = input;
  } else {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.byteLength === 0) return null;

    if (isGzipBytes(bytes)) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error(`当前运行环境不支持解压 Gzip ${providerLabel}同步文件，请升级浏览器或客户端`);
      }
      let decompressed: Uint8Array;
      try {
        decompressed = await runTransformStream(bytes, new DecompressionStream('gzip'));
      } catch {
        throw new Error(`云端 ${providerLabel} 压缩同步文件损坏，无法解压`);
      }
      text = new TextDecoder().decode(decompressed);
    } else {
      text = new TextDecoder().decode(bytes);
    }
  }

  if (!text || !text.trim()) return null;

  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid root type');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new Error(`云端 ${providerLabel} 同步文件格式损坏，无法解析 JSON`);
  }
}

export function buildUploadStats(encoded: EncodedWorkspacePayload): WorkspaceUploadStats {
  const savedBytes = Math.max(0, encoded.rawBytes - encoded.encodedBytes);
  const savedPercent =
    encoded.rawBytes > 0 ? Math.round((savedBytes / encoded.rawBytes) * 100) : 0;
  return {
    compressed: encoded.compressed,
    rawBytes: encoded.rawBytes,
    uploadedBytes: encoded.encodedBytes,
    savedBytes,
    savedPercent,
  };
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatUploadCompressionSuffix(stats?: WorkspaceUploadStats | null): string {
  if (!stats || !stats.compressed || stats.uploadedBytes <= 0) return '';
  return `（Gzip ${formatByteSize(stats.uploadedBytes)}，缩减 ${stats.savedPercent}%）`;
}

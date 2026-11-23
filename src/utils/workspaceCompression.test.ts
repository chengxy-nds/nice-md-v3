import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUploadStats,
  decodeWorkspacePayload,
  encodeWorkspacePayload,
  formatByteSize,
  formatUploadCompressionSuffix,
  isGzipBytes,
} from './workspaceCompression';

function createRealisticWorkspace(docCount = 25) {
  const longBody = [
    '# 测试同步文章标题',
    '',
    '这是一篇包含代码块、列表、表格和重复结构的 Markdown 文档，用于验证云端同步压缩率与完整性。',
    '',
    '```typescript',
    'export async function syncWorkspace(payload: Record<string, unknown>) {',
    '  return JSON.stringify(payload);',
    '}',
    '```',
    '',
    '| 列A | 列B | 列C |',
    '| --- | --- | --- |',
    '| 示例数据 1 | 示例数据 2 | 示例数据 3 |',
    '| 示例数据 4 | 示例数据 5 | 示例数据 6 |',
  ].join('\n');

  const docs = Array.from({ length: docCount }, (_, i) => ({
    id: `doc-${i + 1}`,
    title: `测试文档 ${i + 1}`,
    content: `${longBody}\n\n段落编号：${i + 1}`,
    groupId: i % 3 === 0 ? null : `group-${(i % 2) + 1}`,
    updatedAt: 1730000000000 + i * 1000,
    isDeleted: false,
  }));

  return {
    version: 1,
    updatedAt: 1730000999000,
    docs,
    groups: [
      { id: 'group-1', name: '技术笔记', updatedAt: 1730000000000 },
      { id: 'group-2', name: '周报归档', updatedAt: 1730000001000 },
    ],
    histories: docs.slice(0, 10).map((d, idx) => ({
      id: `hist-${idx}`,
      docId: d.id,
      content: d.content,
      createdAt: d.updatedAt,
      updatedAt: d.updatedAt,
    })),
    customThemes: [
      { id: 'custom-1', name: '极简灰', isCustom: true, css: '.markdown-body { color: #222; line-height: 1.75; }' },
    ],
    customPlatforms: [],
    tombstones: { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
  };
}

test('encodeWorkspacePayload compresses realistic workspace via gzip and shrinks size by >70%', async () => {
  const workspace = createRealisticWorkspace(30);
  const prettyLegacySize = new TextEncoder().encode(JSON.stringify(workspace, null, 2)).byteLength;

  const encoded = await encodeWorkspacePayload(workspace);
  assert.equal(encoded.compressed, true);
  assert.equal(encoded.contentType, 'application/octet-stream');
  assert.equal(isGzipBytes(encoded.bodyBytes), true);
  assert.ok(encoded.encodedBytes < encoded.rawBytes);
  assert.ok(encoded.encodedBytes < prettyLegacySize * 0.3, `Expected >70% reduction vs pretty JSON, got ${encoded.encodedBytes} vs ${prettyLegacySize}`);

  const decoded = await decodeWorkspacePayload(encoded.bodyBytes, '阿里云 OSS');
  assert.deepEqual(decoded, workspace);

  const decodedFromArrayBuffer = await decodeWorkspacePayload(encoded.bodyBytes.buffer.slice(0), '阿里云 OSS');
  assert.deepEqual(decodedFromArrayBuffer, workspace);
});

test('decodeWorkspacePayload stays 100% backward compatible with legacy pretty/compact JSON strings and bytes', async () => {
  const legacyPayload = createRealisticWorkspace(3);
  const prettyJson = JSON.stringify(legacyPayload, null, 2);

  assert.deepEqual(await decodeWorkspacePayload(prettyJson, '阿里云 OSS'), legacyPayload);

  const rawUtf8Bytes = new TextEncoder().encode(prettyJson);
  assert.equal(isGzipBytes(rawUtf8Bytes), false);
  assert.deepEqual(await decodeWorkspacePayload(rawUtf8Bytes, '腾讯云 COS'), legacyPayload);
  assert.deepEqual(await decodeWorkspacePayload(rawUtf8Bytes.buffer, '七牛云 Kodo'), legacyPayload);
});

test('decodeWorkspacePayload handles empty inputs safely and throws clear error on corrupt payloads', async () => {
  assert.equal(await decodeWorkspacePayload(null, '阿里云 OSS'), null);
  assert.equal(await decodeWorkspacePayload(new Uint8Array(0), '阿里云 OSS'), null);
  assert.equal(await decodeWorkspacePayload('   ', '阿里云 OSS'), null);

  const fakeGzip = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xde, 0xad, 0xbe, 0xef]);
  await assert.rejects(
    () => decodeWorkspacePayload(fakeGzip, '阿里云 OSS'),
    /压缩同步文件损坏，无法解压/
  );

  await assert.rejects(
    () => decodeWorkspacePayload(new TextEncoder().encode('{broken json'), '华为云 OBS'),
    /同步文件格式损坏，无法解析 JSON/
  );
});

test('encodeWorkspacePayload falls back cleanly when compression is disabled or payload is tiny', async () => {
  const tiny = { version: 1, docs: [] };
  const encodedTiny = await encodeWorkspacePayload(tiny);
  assert.equal(encodedTiny.compressed, false);
  assert.equal(encodedTiny.contentType, 'application/json');
  assert.deepEqual(await decodeWorkspacePayload(encodedTiny.bodyBytes), tiny);

  const large = createRealisticWorkspace(5);
  const encodedNoGzip = await encodeWorkspacePayload(large, { allowCompression: false });
  assert.equal(encodedNoGzip.compressed, false);
  assert.equal(encodedNoGzip.contentType, 'application/json');
  assert.deepEqual(await decodeWorkspacePayload(encodedNoGzip.bodyBytes), large);
});

test('buildUploadStats & formatting helpers report accurate byte reduction', async () => {
  const workspace = createRealisticWorkspace(15);
  const encoded = await encodeWorkspacePayload(workspace);
  const stats = buildUploadStats(encoded);
  assert.equal(stats.compressed, true);
  assert.ok(stats.savedBytes > 0);
  assert.ok(stats.savedPercent >= 60);
  assert.match(formatByteSize(512), /^512 B$/);
  assert.match(formatByteSize(1536), /^1\.5 KB$/);
  assert.match(formatUploadCompressionSuffix(stats), /Gzip .*缩减 \d+%/);
  assert.equal(formatUploadCompressionSuffix({ compressed: false, rawBytes: 10, uploadedBytes: 10, savedBytes: 0, savedPercent: 0 }), '');
});

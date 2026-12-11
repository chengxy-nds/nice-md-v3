/**
 * Aliyun OSS (Object Storage) Per-Document Incremental Bidirectional Cloud Sync Engine (v2)
 *
 * Architecture:
 * - Compact Gzip-compressed `manifest-v2.json` holds lightweight doc/history hashes,
 *   groups, custom themes, custom platforms, and deletion tombstones.
 * - Each document (`docs/<id>.bin`) and per-doc history bucket (`histories/<id>.bin`)
 *   is stored as an independent Gzip-compressed object so edits only transfer changed items.
 * - Conditional `If-None-Match` (`ETag` -> `304 Not Modified`) eliminates redundant manifest
 *   downloads when the remote bucket has not changed (with automatic CORS fallback).
 * - Seamlessly reads and migrates legacy single-file `workspace-v1.json` snapshots on first sync.
 */

import { builtInThemeIds } from './themePresets.js';
import { isCustomPlatform, normalizeCustomPlatform, loadCustomPlatforms } from './customPlatforms.js';
import {
  mergeAllTombstones,
  loadSyncTombstones as loadLocalTombstones,
  saveSyncTombstones as saveLocalTombstones,
  recordEntityTimestamps as recordKnownTimestamps,
  recordDeletedTombstone as recordOssTombstone,
} from './syncTombstones.js';
import { injectCachedSecrets, blankSecretsForSave } from './secureCredentials.js';
import {
  decodeWorkspacePayload,
  encodeWorkspacePayload,
} from './workspaceCompression';
import {
  OSS_DOCS_DIR,
  OSS_HISTORIES_DIR,
  OSS_LEGACY_V1_FILENAME,
  OSS_MANIFEST_V2_FILENAME,
  aggregateIncrementalUploadStats,
  buildFullObjectKey,
  buildRelativeShardKey,
  computeEntityHash,
  computeHistoryBucketMeta,
  createEmptyTombstones,
  groupHistoriesByDocId,
  hasManifestChanged,
  isValidManifestV2,
  normalizeTombstones,
  planIncrementalDocSync,
  planIncrementalHistorySync,
  runWithConcurrency,
} from './ossIncrementalSync';
import { logger } from './logger.js';
import { desktopResilientFetch } from './desktopHttp.js';

export { recordOssTombstone };

const OSS_SYNC_CONFIG_KEY = 'nicemd_oss_sync_config_v1';
const OSS_LAST_SYNC_KEY = 'nicemd_oss_last_sync_timestamp';
const OSS_MANIFEST_CACHE_PREFIX = 'nicemd_oss_manifest_cache_v2::';
const DEFAULT_SYNC_BASE_PATH = 'easymd-sync';
const SHARD_CONCURRENCY = 6;

let syncTaskChain = Promise.resolve();
let etagHeaderBlockedInSession = false;

function enqueueOssTask(taskFn) {
  const run = syncTaskChain.then(taskFn, taskFn);
  syncTaskChain = run.catch(() => {});
  return run;
}

export function sanitizeOssBasePath(basePath = '') {
  if (!basePath || typeof basePath !== 'string') return DEFAULT_SYNC_BASE_PATH;
  const trimmed = basePath.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  if (!trimmed || trimmed === '1' || trimmed === '0' || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'null') {
    return DEFAULT_SYNC_BASE_PATH;
  }
  const cleaned = trimmed
    .split('/')
    .map(s => s.trim())
    .filter(s => s && s !== '.' && s !== '..')
    .join('/');
  return cleaned || DEFAULT_SYNC_BASE_PATH;
}

export function getOssSyncConfig() {
  try {
    const raw = localStorage.getItem(OSS_SYNC_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      injectCachedSecrets(parsed, 'oss_sync');
      return {
        __secured: parsed.__secured === true,
        enabled: Boolean(parsed.enabled),
        accessKey: String(parsed.accessKey || ''),
        secretKey: String(parsed.secretKey || ''),
        bucketName: String(parsed.bucketName || ''),
        endPoint: String(parsed.endPoint || ''),
        basePath: String(parsed.basePath || DEFAULT_SYNC_BASE_PATH),
        autoSync: parsed.autoSync !== false,
        lastSyncTime: Number(parsed.lastSyncTime) || 0,
      };
    }
  } catch (e) {
    logger.warn('[OSS Sync] Failed to load config:', e);
  }
  return {
    enabled: false,
    accessKey: '',
    secretKey: '',
    bucketName: '',
    endPoint: '',
    basePath: DEFAULT_SYNC_BASE_PATH,
    autoSync: true,
    lastSyncTime: 0,
  };
}

export function hasOssSyncCredentials(config = null) {
  const cfg = config || getOssSyncConfig();
  return Boolean(
    String(cfg?.accessKey || '').trim() &&
    String(cfg?.secretKey || '').trim() &&
    String(cfg?.bucketName || '').trim() &&
    String(cfg?.endPoint || '').trim()
  );
}

export function saveOssSyncConfig(config) {
  try {
    const normalized = {
      enabled: Boolean(config.enabled),
      accessKey: String(config.accessKey || '').trim(),
      secretKey: String(config.secretKey || '').trim(),
      bucketName: String(config.bucketName || '').trim(),
      endPoint: String(config.endPoint || '').trim(),
      basePath: sanitizeOssBasePath(config.basePath || DEFAULT_SYNC_BASE_PATH),
      autoSync: config.autoSync !== false,
      lastSyncTime: Number(config.lastSyncTime) || getOssLastSyncTime(),
      __secured: Boolean(config.__secured),
    };
    const toPersist = { ...normalized };
    blankSecretsForSave(toPersist, 'oss_sync');
    localStorage.setItem(OSS_SYNC_CONFIG_KEY, JSON.stringify(toPersist));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nicemd-oss-sync-config-updated', { detail: normalized }));
    }
  } catch (e) {
    logger.error('[OSS Sync] Failed to save config:', e);
  }
}

export function isOssSyncEnabled() {
  const cfg = getOssSyncConfig();
  return Boolean(cfg.enabled && hasOssSyncCredentials(cfg));
}

export function getOssLastSyncTime() {
  try {
    const t = localStorage.getItem(OSS_LAST_SYNC_KEY);
    return t ? parseInt(t, 10) : 0;
  } catch {
    return 0;
  }
}

export function setOssLastSyncTime(timestamp = Date.now()) {
  try {
    localStorage.setItem(OSS_LAST_SYNC_KEY, String(timestamp));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-completed', { detail: { provider: 'oss', timestamp } }));
    }
  } catch {}
}

// ── ETag Manifest Cache Helpers ──

function getManifestCacheStorageKey(ctx) {
  return `${OSS_MANIFEST_CACHE_PREFIX}${ctx.bucketHost}::${ctx.basePath}`;
}

function loadCachedManifest(ctx) {
  try {
    const raw = localStorage.getItem(getManifestCacheStorageKey(ctx));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.etag === 'string' && parsed.etag && isValidManifestV2(parsed.manifest)) {
      return { etag: parsed.etag, manifest: parsed.manifest };
    }
  } catch {}
  return null;
}

function saveCachedManifest(ctx, etag, manifest) {
  const key = getManifestCacheStorageKey(ctx);
  try {
    if (!etag || !isValidManifestV2(manifest)) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(
      key,
      JSON.stringify({
        etag: String(etag),
        manifest,
        cachedAt: Date.now(),
      })
    );
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {}
  }
}

export function clearOssManifestCache(rawConfig = null) {
  try {
    const ctx = buildOssContext(rawConfig || getOssSyncConfig());
    localStorage.removeItem(getManifestCacheStorageKey(ctx));
  } catch {}
}

// ── Web Crypto Signing Helpers ──

function toBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function utf8ToBase64(str) {
  return toBase64(new TextEncoder().encode(str));
}

async function hmacSha1Base64(secret, message) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
  return toBase64(new Uint8Array(sig));
}

function buildBucketHost(bucketName, endPoint) {
  let host = String(endPoint || '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .trim();
  const bucket = String(bucketName || '').trim();
  if (host.startsWith(`${bucket}.`)) {
    return host;
  }
  return `${bucket}.${host}`;
}

function buildOssContext(rawConfig) {
  const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : getOssSyncConfig();
  const accessKey = String(cfg.accessKey || '').trim();
  const secretKey = String(cfg.secretKey || '').trim();
  const bucketName = String(cfg.bucketName || '').trim();
  const endPoint = String(cfg.endPoint || '').trim();
  const basePath = sanitizeOssBasePath(cfg.basePath || DEFAULT_SYNC_BASE_PATH);

  if (!accessKey || !secretKey) {
    throw new Error('请填写阿里云 OSS 的 AccessKey ID 与 AccessKey Secret');
  }
  if (!bucketName || !endPoint) {
    throw new Error('请填写阿里云 OSS 的 Bucket 名称与地域节点 Endpoint');
  }

  const bucketHost = buildBucketHost(bucketName, endPoint);
  const manifestKey = `${basePath}/${OSS_MANIFEST_V2_FILENAME}`;
  const legacyObjectKey = `${basePath}/${OSS_LEGACY_V1_FILENAME}`;

  return {
    accessKey,
    secretKey,
    bucketName,
    endPoint,
    basePath,
    bucketHost,
    objectKey: manifestKey,
    manifestKey,
    legacyObjectKey,
  };
}

function encodeObjectKeyPath(objectKey) {
  return objectKey
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

function parseOssXmlError(xmlText = '') {
  if (!xmlText) return '';
  const codeMatch = xmlText.match(/<Code>([^<]+)<\/Code>/i);
  const msgMatch = xmlText.match(/<Message>([^<]+)<\/Message>/i);
  if (codeMatch || msgMatch) {
    return `${codeMatch ? codeMatch[1] : 'OSS Error'}${msgMatch ? `: ${msgMatch[1]}` : ''}`;
  }
  return xmlText.slice(0, 240);
}

function wrapCorsNetworkError(err) {
  if (err?.message?.includes('Failed to fetch') || err?.name === 'TypeError') {
    return new Error(
      '浏览器跨域请求被拦截 (CORS)。请在阿里云 OSS 控制台「数据安全 -> 跨域设置」中添加规则：\n' +
      '• 来源 (Origin): *\n' +
      '• 允许 Methods: GET, POST, PUT, DELETE, HEAD, OPTIONS\n' +
      '• 允许 Headers: *\n' +
      '• 暴露 Headers: ETag'
    );
  }
  return err;
}

async function buildPresignedUrl(ctx, method, objectKey, ttlSeconds = 300) {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const canonicalResource = `/${ctx.bucketName}/${objectKey}`;
  const stringToSign = `${method}\n\n\n${expires}\n${canonicalResource}`;
  const signature = await hmacSha1Base64(ctx.secretKey, stringToSign);
  const encodedPath = encodeObjectKeyPath(objectKey);
  return (
    `https://${ctx.bucketHost}/${encodedPath}` +
    `?OSSAccessKeyId=${encodeURIComponent(ctx.accessKey)}` +
    `&Expires=${expires}` +
    `&Signature=${encodeURIComponent(signature)}`
  );
}

async function readRemoteObject(ctx, objectKey, { ifNoneMatch = '' } = {}) {
  const url = await buildPresignedUrl(ctx, 'GET', objectKey, 300);
  const shouldSendEtag = Boolean(ifNoneMatch && !etagHeaderBlockedInSession);

  let response;
  try {
    response = await desktopResilientFetch(url, {
      method: 'GET',
      cache: 'no-store',
      ...(shouldSendEtag ? { headers: { 'If-None-Match': ifNoneMatch } } : {}),
    });
  } catch (networkErr) {
    // Graceful fallback if user's browser CORS does not allow If-None-Match preflight
    if (shouldSendEtag) {
      etagHeaderBlockedInSession = true;
      try {
        response = await desktopResilientFetch(url, {
          method: 'GET',
          cache: 'no-store',
        });
      } catch (retryErr) {
        throw wrapCorsNetworkError(retryErr);
      }
    } else {
      throw wrapCorsNetworkError(networkErr);
    }
  }

  if (response.status === 304) {
    return {
      status: 304,
      notModified: true,
      notFound: false,
      etag: response.headers?.get('etag') || ifNoneMatch || null,
      data: null,
    };
  }

  if (response.status === 404) {
    return { status: 404, notModified: false, notFound: true, etag: null, data: null };
  }

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const parsedErr = parseOssXmlError(errBody);
    if (response.status === 403 && /NoSuchKey/i.test(errBody)) {
      return { status: 404, notModified: false, notFound: true, etag: null, data: null };
    }
    throw new Error(`OSS 读取失败 (${response.status}): ${parsedErr || response.statusText}`);
  }

  const etag = response.headers?.get('etag') || null;
  const buffer = await response.arrayBuffer();
  const data = await decodeWorkspacePayload(buffer, 'OSS');
  return {
    status: 200,
    notModified: false,
    notFound: !data,
    etag,
    data,
  };
}

async function writeRemoteObject(ctx, objectKey, content, contentType = 'application/json') {
  const expiration = new Date(Date.now() + 3600 * 1000).toISOString();
  const policyObj = {
    expiration,
    conditions: [
      { bucket: ctx.bucketName },
      ['eq', '$key', objectKey],
      ['content-length-range', 0, 100 * 1024 * 1024],
    ],
  };
  const policyBase64 = utf8ToBase64(JSON.stringify(policyObj));
  const signature = await hmacSha1Base64(ctx.secretKey, policyBase64);

  const blob = new Blob([content], { type: contentType });
  const file = new File([blob], objectKey.split('/').pop() || OSS_MANIFEST_V2_FILENAME, { type: contentType });

  const formData = new FormData();
  formData.append('key', objectKey);
  formData.append('policy', policyBase64);
  formData.append('OSSAccessKeyId', ctx.accessKey);
  formData.append('success_action_status', '200');
  formData.append('Content-Type', contentType);
  formData.append('Signature', signature);
  formData.append('file', file);

  const uploadUrl = `https://${ctx.bucketHost}/`;
  let response;
  try {
    response = await desktopResilientFetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });
  } catch (networkErr) {
    throw wrapCorsNetworkError(networkErr);
  }

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const parsedErr = parseOssXmlError(errBody);
    throw new Error(`OSS 写入失败 (${response.status}): ${parsedErr || response.statusText}`);
  }

  return {
    etag: response.headers?.get('etag') || null,
  };
}

async function deleteRemoteObjectBestEffort(ctx, objectKey) {
  try {
    const url = await buildPresignedUrl(ctx, 'DELETE', objectKey, 180);
    await desktopResilientFetch(url, { method: 'DELETE' });
  } catch {
    // Non-fatal: RAM policy or CORS may not grant DELETE permission
  }
}

async function writeEncodedObject(ctx, objectKey, payload) {
  const encoded = await encodeWorkspacePayload(payload);
  const { etag } = await writeRemoteObject(ctx, objectKey, encoded.bodyBytes, encoded.contentType);
  return { encoded, etag };
}

function normalizeCustomThemesList(list = []) {
  return (Array.isArray(list) ? list : []).filter(
    t => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || String(t.id).startsWith('custom-'))
  );
}

function normalizeCustomPlatformsList(list = null) {
  const raw = Array.isArray(list) ? list : loadCustomPlatforms();
  return raw
    .filter(isCustomPlatform)
    .map((p) => normalizeCustomPlatform(p))
    .filter(Boolean);
}

function normalizeManifestV2(raw) {
  return {
    version: 2,
    updatedAt: Number(raw?.updatedAt) || 0,
    docs: raw?.docs && typeof raw.docs === 'object' && !Array.isArray(raw.docs) ? raw.docs : {},
    histories: raw?.histories && typeof raw.histories === 'object' && !Array.isArray(raw.histories) ? raw.histories : {},
    groups: Array.isArray(raw?.groups) ? raw.groups : [],
    customThemes: normalizeCustomThemesList(raw?.customThemes),
    customPlatforms: normalizeCustomPlatformsList(raw?.customPlatforms || []),
    tombstones: normalizeTombstones(raw?.tombstones),
  };
}

function normalizeLegacyV1State(data) {
  if (!data) {
    return {
      isEmpty: true,
      docs: [],
      groups: [],
      histories: [],
      customThemes: [],
      customPlatforms: [],
      tombstones: createEmptyTombstones(),
    };
  }
  return {
    isEmpty: false,
    docs: Array.isArray(data.docs) ? data.docs : [],
    groups: Array.isArray(data.groups) ? data.groups : [],
    histories: Array.isArray(data.histories) ? data.histories : [],
    customThemes: normalizeCustomThemesList(data.customThemes),
    customPlatforms: normalizeCustomPlatformsList(data.customPlatforms || []),
    tombstones: normalizeTombstones(data.tombstones),
  };
}

/**
 * Read manifest-v2.json using ETag (304 Not Modified) caching; fall back seamlessly
 * to legacy workspace-v1.json if manifest-v2.json does not exist yet.
 */
async function readRemoteManifestOrLegacy(ctx) {
  const cached = loadCachedManifest(ctx);
  const res = await readRemoteObject(ctx, ctx.manifestKey, {
    ifNoneMatch: cached?.etag || '',
  });

  if (res.notModified && cached?.manifest) {
    return {
      mode: 'v2',
      isEmpty: false,
      cacheHit304: true,
      etag: res.etag || cached.etag,
      manifest: normalizeManifestV2(cached.manifest),
      legacyState: null,
    };
  }

  if (!res.notFound && isValidManifestV2(res.data)) {
    const manifest = normalizeManifestV2(res.data);
    saveCachedManifest(ctx, res.etag, manifest);
    return {
      mode: 'v2',
      isEmpty: false,
      cacheHit304: false,
      etag: res.etag,
      manifest,
      legacyState: null,
    };
  }

  // Manifest v2 not present -> check legacy single-file workspace-v1.json
  const legacyRes = await readRemoteObject(ctx, ctx.legacyObjectKey);
  if (!legacyRes.notFound && legacyRes.data) {
    return {
      mode: 'legacy-v1',
      isEmpty: false,
      cacheHit304: false,
      etag: null,
      manifest: null,
      legacyState: normalizeLegacyV1State(legacyRes.data),
    };
  }

  return {
    mode: 'empty',
    isEmpty: true,
    cacheHit304: false,
    etag: null,
    manifest: null,
    legacyState: normalizeLegacyV1State(null),
  };
}

async function readDocShard(ctx, fullKey) {
  const res = await readRemoteObject(ctx, fullKey);
  if (res.notFound || !res.data) return null;
  if (res.data.doc && typeof res.data.doc === 'object') {
    return res.data.doc;
  }
  if (res.data.id) {
    return res.data;
  }
  return null;
}

async function readHistoryShard(ctx, fullKey) {
  const res = await readRemoteObject(ctx, fullKey);
  if (res.notFound || !res.data) return [];
  if (Array.isArray(res.data.items)) {
    return res.data.items;
  }
  return [];
}

function reconcileEntities(
  localItems = [],
  cloudItems = [],
  localTombstoneBucket = {},
  cloudTombstoneBucket = {},
  getTs = item => item.updatedAt || 0,
  isClearedFn = null
) {
  const localMap = new Map(localItems.filter(Boolean).map(item => [item.id, item]));
  const cloudMap = new Map(cloudItems.filter(Boolean).map(item => [item.id, item]));
  const merged = [];
  let hasUploadNeed = false;
  const allIds = new Set([...localMap.keys(), ...cloudMap.keys()]);

  for (const id of allIds) {
    const local = localMap.get(id);
    const cloud = cloudMap.get(id);
    const localDeletedAt = Number(localTombstoneBucket?.[id]) || 0;
    const cloudDeletedAt = Number(cloudTombstoneBucket?.[id]) || 0;

    if (local && cloud) {
      const localTs = Number(getTs(local)) || 0;
      const cloudTs = Number(getTs(cloud)) || 0;
      if (localTs >= cloudTs) {
        merged.push(local);
        if (localTs > cloudTs || computeEntityHash(local) !== computeEntityHash(cloud)) {
          hasUploadNeed = true;
        }
      } else {
        merged.push(cloud);
      }
    } else if (local && !cloud) {
      const localTs = Number(getTs(local)) || 0;
      if (cloudDeletedAt > localTs || (isClearedFn && isClearedFn(local, localTs, 'cloud'))) {
        continue;
      }
      merged.push(local);
      hasUploadNeed = true;
    } else if (!local && cloud) {
      const cloudTs = Number(getTs(cloud)) || 0;
      if (localDeletedAt >= cloudTs || (isClearedFn && isClearedFn(cloud, cloudTs, 'local'))) {
        hasUploadNeed = true;
        continue;
      }
      merged.push(cloud);
    }
  }

  return { merged, hasUploadNeed };
}

/**
 * Test Aliyun OSS bucket read & write permissions using lightweight manifest-v2 metadata
 * (zero document bodies downloaded!).
 */
export async function testOssSyncConnection(rawConfig) {
  const ctx = buildOssContext(rawConfig || getOssSyncConfig());
  const remote = await readRemoteManifestOrLegacy(ctx);

  // Verify write permission with a lightweight probe object inside basePath
  const probeKey = `${ctx.basePath}/.connection-probe.json`;
  await writeRemoteObject(
    ctx,
    probeKey,
    JSON.stringify({ ok: true, testedAt: Date.now() }),
    'application/json'
  );

  if (remote.mode === 'v2' && remote.manifest) {
    const m = remote.manifest;
    const activeDocCount = Object.values(m.docs).filter((d) => d && !d.isDeleted).length;
    const historyCount = Object.values(m.histories).reduce((sum, h) => sum + (Number(h?.count) || 0), 0);
    return {
      bucketName: ctx.bucketName,
      endPoint: ctx.endPoint,
      basePath: ctx.basePath,
      objectKey: ctx.manifestKey,
      isEmpty: false,
      docCount: activeDocCount,
      groupCount: m.groups.length,
      historyCount,
      themeCount: m.customThemes.length,
      platformCount: m.customPlatforms.length,
    };
  }

  const state = remote.legacyState || normalizeLegacyV1State(null);
  const activeDocs = state.docs.filter(d => d && !d.isDeleted && !d.is_deleted);
  return {
    bucketName: ctx.bucketName,
    endPoint: ctx.endPoint,
    basePath: ctx.basePath,
    objectKey: ctx.manifestKey,
    isEmpty: remote.isEmpty,
    docCount: activeDocs.length,
    groupCount: state.groups.length,
    historyCount: state.histories.length,
    themeCount: state.customThemes.length,
    platformCount: state.customPlatforms.length,
  };
}

/**
 * Pull all documents, groups, histories, custom themes & custom platforms from Aliyun OSS bucket.
 */
export async function pullFromOss(rawConfig) {
  const ctx = buildOssContext(rawConfig || getOssSyncConfig());
  const remote = await readRemoteManifestOrLegacy(ctx);

  if (remote.mode === 'v2' && remote.manifest) {
    const m = remote.manifest;
    const docEntries = Object.entries(m.docs || {});
    const historyEntries = Object.entries(m.histories || {});

    const downloadedDocs = (
      await runWithConcurrency(docEntries, SHARD_CONCURRENCY, async ([docId, entry]) => {
        const relKey = entry?.key || buildRelativeShardKey(OSS_DOCS_DIR, docId);
        return await readDocShard(ctx, buildFullObjectKey(ctx.basePath, relKey));
      })
    ).filter(Boolean);

    const downloadedHistoryArrays = await runWithConcurrency(
      historyEntries,
      SHARD_CONCURRENCY,
      async ([docId, entry]) => {
        const relKey = entry?.key || buildRelativeShardKey(OSS_HISTORIES_DIR, docId);
        return await readHistoryShard(ctx, buildFullObjectKey(ctx.basePath, relKey));
      }
    );
    const downloadedHistories = downloadedHistoryArrays.flat();

    recordKnownTimestamps(
      downloadedDocs,
      m.groups,
      downloadedHistories,
      m.customThemes,
      m.customPlatforms
    );
    setOssLastSyncTime();
    return {
      docs: downloadedDocs,
      groups: m.groups,
      histories: downloadedHistories,
      customThemes: m.customThemes,
      customPlatforms: m.customPlatforms,
    };
  }

  const state = remote.legacyState || normalizeLegacyV1State(null);
  recordKnownTimestamps(state.docs, state.groups, state.histories, state.customThemes, state.customPlatforms);
  setOssLastSyncTime();
  return {
    docs: state.docs,
    groups: state.groups,
    histories: state.histories,
    customThemes: state.customThemes,
    customPlatforms: state.customPlatforms,
  };
}

/**
 * Push local state to Aliyun OSS using per-document incremental sharding:
 * only modified/new doc & history shards are uploaded before updating manifest-v2.json.
 */
export function pushAllToOss(
  rawConfig,
  localDocs = [],
  localGroups = [],
  localHistories = [],
  localCustomThemes = [],
  localCustomPlatforms = null
) {
  return enqueueOssTask(async () => {
    const ctx = buildOssContext(rawConfig || getOssSyncConfig());
    const remote = await readRemoteManifestOrLegacy(ctx);
    const remoteTombstones =
      remote.mode === 'v2' && remote.manifest
        ? remote.manifest.tombstones
        : remote.legacyState?.tombstones || createEmptyTombstones();
    const tombstones = normalizeTombstones(mergeAllTombstones(loadLocalTombstones(), remoteTombstones));

    const validThemes = normalizeCustomThemesList(localCustomThemes);
    const validPlatforms = normalizeCustomPlatformsList(localCustomPlatforms);
    const existingDocsIndex = remote.mode === 'v2' && remote.manifest ? remote.manifest.docs : {};
    const existingHistIndex = remote.mode === 'v2' && remote.manifest ? remote.manifest.histories : {};

    const nextDocsIndex = {};
    const docsToUpload = [];
    let skippedDocs = 0;

    for (const doc of localDocs) {
      if (!doc || !doc.id) continue;
      const id = String(doc.id);
      const hash = computeEntityHash(doc);
      const prev = existingDocsIndex[id];
      const relKey = prev?.key || buildRelativeShardKey(OSS_DOCS_DIR, id);
      const entry = {
        key: relKey,
        updatedAt: Number(doc.updatedAt) || 0,
        hash,
        isDeleted: Boolean(doc.isDeleted || doc.is_deleted),
      };
      nextDocsIndex[id] = entry;
      if (prev && prev.hash === hash) {
        skippedDocs += 1;
      } else {
        docsToUpload.push({ doc, fullKey: buildFullObjectKey(ctx.basePath, relKey) });
      }
    }

    const groupedHistories = groupHistoriesByDocId(localHistories);
    const nextHistIndex = {};
    const historiesToUpload = [];
    let skippedHistoryBuckets = 0;

    for (const [docId, items] of groupedHistories.entries()) {
      if (!items.length) continue;
      const meta = computeHistoryBucketMeta(items);
      const prev = existingHistIndex[docId];
      const relKey = prev?.key || buildRelativeShardKey(OSS_HISTORIES_DIR, docId);
      nextHistIndex[docId] = {
        key: relKey,
        updatedAt: meta.updatedAt,
        hash: meta.hash,
        count: meta.count,
      };
      if (prev && prev.hash === meta.hash) {
        skippedHistoryBuckets += 1;
      } else {
        historiesToUpload.push({ docId, items, fullKey: buildFullObjectKey(ctx.basePath, relKey) });
      }
    }

    // Collect stale remote shards that no longer exist locally
    const staleKeys = [];
    for (const [id, entry] of Object.entries(existingDocsIndex)) {
      if (!nextDocsIndex[id] && entry?.key) {
        staleKeys.push(buildFullObjectKey(ctx.basePath, entry.key));
      }
    }
    for (const [docId, entry] of Object.entries(existingHistIndex)) {
      if (!nextHistIndex[docId] && entry?.key) {
        staleKeys.push(buildFullObjectKey(ctx.basePath, entry.key));
      }
    }

    // 1. Upload changed doc & history shards first (atomic-order safety)
    const encodedUploads = [];
    const docUploadResults = await runWithConcurrency(docsToUpload, SHARD_CONCURRENCY, async (item) => {
      const { encoded } = await writeEncodedObject(ctx, item.fullKey, { version: 2, doc: item.doc });
      return encoded;
    });
    encodedUploads.push(...docUploadResults);

    const histUploadResults = await runWithConcurrency(historiesToUpload, SHARD_CONCURRENCY, async (bucket) => {
      const { encoded } = await writeEncodedObject(ctx, bucket.fullKey, {
        version: 2,
        docId: bucket.docId,
        items: bucket.items,
      });
      return encoded;
    });
    encodedUploads.push(...histUploadResults);

    // 2. Commit manifest-v2.json only after all shards succeeded
    const nextManifest = {
      version: 2,
      updatedAt: Date.now(),
      docs: nextDocsIndex,
      histories: nextHistIndex,
      groups: localGroups,
      customThemes: validThemes,
      customPlatforms: validPlatforms,
      tombstones,
    };
    const { encoded: manifestEncoded, etag: manifestEtag } = await writeEncodedObject(
      ctx,
      ctx.manifestKey,
      nextManifest
    );
    encodedUploads.push(manifestEncoded);
    saveCachedManifest(ctx, manifestEtag, nextManifest);

    // 3. Best-effort cleanup of obsolete remote shards
    if (staleKeys.length > 0) {
      await runWithConcurrency(staleKeys, SHARD_CONCURRENCY, (k) => deleteRemoteObjectBestEffort(ctx, k));
    }

    recordKnownTimestamps(localDocs, localGroups, localHistories, validThemes, validPlatforms);
    saveLocalTombstones(tombstones);
    setOssLastSyncTime();

    const uploadStats = aggregateIncrementalUploadStats(encodedUploads, {
      uploadedDocs: docsToUpload.length,
      skippedDocs,
      uploadedHistoryBuckets: historiesToUpload.length,
      skippedHistoryBuckets,
      downloadedDocs: 0,
      downloadedHistoryBuckets: 0,
      cacheHit304: remote.cacheHit304,
    });

    return {
      pushedDocs: localDocs.length,
      pushedGroups: localGroups.length,
      pushedHistories: localHistories.length,
      pushedThemes: validThemes.length,
      pushedPlatforms: validPlatforms.length,
      uploadStats,
    };
  });
}

/**
 * Intelligent Two-Way Per-Document Incremental Sync + ETag (304) with Aliyun OSS Bucket.
 */
export function syncOssBidirectional(
  rawConfig,
  localDocs = [],
  localGroups = [],
  localHistories = [],
  localCustomThemes = [],
  localCustomPlatforms = null
) {
  return enqueueOssTask(async () => {
    const ctx = buildOssContext(rawConfig || getOssSyncConfig());
    const remote = await readRemoteManifestOrLegacy(ctx);
    const localTombstones = normalizeTombstones(loadLocalTombstones());
    const validLocalThemes = normalizeCustomThemesList(localCustomThemes);
    const validLocalPlatforms = normalizeCustomPlatformsList(localCustomPlatforms);

    // ── Path A: Empty bucket OR first-time seamless migration from legacy workspace-v1.json ──
    if (remote.mode !== 'v2' || !remote.manifest) {
      const legacy = remote.legacyState || normalizeLegacyV1State(null);
      const mergedTombstones = normalizeTombstones(mergeAllTombstones(localTombstones, legacy.tombstones));

      const groupRes = reconcileEntities(localGroups, legacy.groups, localTombstones.groups, legacy.tombstones.groups);
      const docRes = reconcileEntities(localDocs, legacy.docs, localTombstones.docs, legacy.tombstones.docs);
      const historyRes = reconcileEntities(
        localHistories,
        legacy.histories,
        localTombstones.histories,
        legacy.tombstones.histories,
        item => item.updatedAt || item.createdAt || 0,
        (item, ts, deletedSide) => {
          const clearedBucket = deletedSide === 'cloud'
            ? legacy.tombstones.clearedHistoryDocs
            : localTombstones.clearedHistoryDocs;
          const clearedAt = Number(clearedBucket?.[item.docId]) || 0;
          return deletedSide === 'cloud' ? clearedAt > ts : clearedAt >= ts;
        }
      );
      const themeRes = reconcileEntities(validLocalThemes, legacy.customThemes, localTombstones.themes, legacy.tombstones.themes);
      const platformRes = reconcileEntities(
        validLocalPlatforms,
        legacy.customPlatforms,
        localTombstones.platforms,
        legacy.tombstones.platforms
      );

      const mergedDocs = docRes.merged;
      const mergedGroups = groupRes.merged;
      const mergedHistories = historyRes.merged;
      const mergedThemes = themeRes.merged;
      const mergedPlatforms = platformRes.merged;

      const nextDocsIndex = {};
      const docsToUpload = [];
      for (const doc of mergedDocs) {
        if (!doc || !doc.id) continue;
        const id = String(doc.id);
        const relKey = buildRelativeShardKey(OSS_DOCS_DIR, id);
        nextDocsIndex[id] = {
          key: relKey,
          updatedAt: Number(doc.updatedAt) || 0,
          hash: computeEntityHash(doc),
          isDeleted: Boolean(doc.isDeleted || doc.is_deleted),
        };
        docsToUpload.push({ doc, fullKey: buildFullObjectKey(ctx.basePath, relKey) });
      }

      const groupedMergedHistories = groupHistoriesByDocId(mergedHistories);
      const nextHistIndex = {};
      const historiesToUpload = [];
      for (const [docId, items] of groupedMergedHistories.entries()) {
        if (!items.length) continue;
        const meta = computeHistoryBucketMeta(items);
        const relKey = buildRelativeShardKey(OSS_HISTORIES_DIR, docId);
        nextHistIndex[docId] = {
          key: relKey,
          updatedAt: meta.updatedAt,
          hash: meta.hash,
          count: meta.count,
        };
        historiesToUpload.push({ docId, items, fullKey: buildFullObjectKey(ctx.basePath, relKey) });
      }

      const encodedUploads = [];
      const uploadedDocEncs = await runWithConcurrency(docsToUpload, SHARD_CONCURRENCY, async (item) => {
        const { encoded } = await writeEncodedObject(ctx, item.fullKey, { version: 2, doc: item.doc });
        return encoded;
      });
      encodedUploads.push(...uploadedDocEncs);

      const uploadedHistEncs = await runWithConcurrency(historiesToUpload, SHARD_CONCURRENCY, async (bucket) => {
        const { encoded } = await writeEncodedObject(ctx, bucket.fullKey, {
          version: 2,
          docId: bucket.docId,
          items: bucket.items,
        });
        return encoded;
      });
      encodedUploads.push(...uploadedHistEncs);

      const nextManifest = {
        version: 2,
        updatedAt: Date.now(),
        docs: nextDocsIndex,
        histories: nextHistIndex,
        groups: mergedGroups,
        customThemes: mergedThemes,
        customPlatforms: mergedPlatforms,
        tombstones: mergedTombstones,
      };
      const { encoded: manifestEnc, etag: manifestEtag } = await writeEncodedObject(
        ctx,
        ctx.manifestKey,
        nextManifest
      );
      encodedUploads.push(manifestEnc);
      saveCachedManifest(ctx, manifestEtag, nextManifest);

      saveLocalTombstones(mergedTombstones);
      recordKnownTimestamps(mergedDocs, mergedGroups, mergedHistories, mergedThemes, mergedPlatforms);
      setOssLastSyncTime();

      const uploadStats = aggregateIncrementalUploadStats(encodedUploads, {
        uploadedDocs: docsToUpload.length,
        skippedDocs: 0,
        uploadedHistoryBuckets: historiesToUpload.length,
        skippedHistoryBuckets: 0,
        downloadedDocs: 0,
        downloadedHistoryBuckets: 0,
        cacheHit304: false,
      });

      return {
        docs: mergedDocs,
        groups: mergedGroups,
        histories: mergedHistories,
        customThemes: mergedThemes,
        customPlatforms: mergedPlatforms,
        uploadStats,
        stats: {
          totalDocs: mergedDocs.length,
          totalGroups: mergedGroups.length,
          totalHistories: mergedHistories.length,
          totalThemes: mergedThemes.length,
          totalPlatforms: mergedPlatforms.length,
          migratedFromV1: remote.mode === 'legacy-v1',
          cacheHit304: false,
        },
      };
    }

    // ── Path B: Native Manifest v2 Per-Document Incremental Sync (+ ETag 304) ──
    const remoteManifest = remote.manifest;
    const mergedTombstones = normalizeTombstones(mergeAllTombstones(localTombstones, remoteManifest.tombstones));

    const groupRes = reconcileEntities(
      localGroups,
      remoteManifest.groups,
      localTombstones.groups,
      remoteManifest.tombstones.groups
    );
    const themeRes = reconcileEntities(
      validLocalThemes,
      remoteManifest.customThemes,
      localTombstones.themes,
      remoteManifest.tombstones.themes
    );
    const platformRes = reconcileEntities(
      validLocalPlatforms,
      remoteManifest.customPlatforms,
      localTombstones.platforms,
      remoteManifest.tombstones.platforms
    );

    const docPlan = planIncrementalDocSync({
      localDocs,
      remoteManifestDocs: remoteManifest.docs,
      localTombstones: localTombstones.docs,
      remoteTombstones: remoteManifest.tombstones.docs,
      basePath: ctx.basePath,
    });

    const historyPlan = planIncrementalHistorySync({
      localHistories,
      remoteManifestHistories: remoteManifest.histories,
      localHistoryTombstones: localTombstones.histories,
      remoteHistoryTombstones: remoteManifest.tombstones.histories,
      localClearedHistoryDocs: localTombstones.clearedHistoryDocs,
      remoteClearedHistoryDocs: remoteManifest.tombstones.clearedHistoryDocs,
      basePath: ctx.basePath,
    });

    // 1. Download ONLY changed/missing doc shards
    const downloadedDocsResults = await runWithConcurrency(
      docPlan.docsToDownload,
      SHARD_CONCURRENCY,
      async (item) => {
        const doc = await readDocShard(ctx, item.fullKey);
        return { item, doc };
      }
    );

    // 2. Download ONLY differing per-doc history shards and reconcile at item level
    const downloadedHistoryResults = await runWithConcurrency(
      historyPlan.bucketsToDownload,
      SHARD_CONCURRENCY,
      async (bucket) => {
        const cloudItems = await readHistoryShard(ctx, bucket.fullKey);
        const reconciled = reconcileEntities(
          bucket.localItems,
          cloudItems,
          localTombstones.histories,
          remoteManifest.tombstones.histories,
          item => item.updatedAt || item.createdAt || 0,
          (item, ts, deletedSide) => {
            const clearedBucket = deletedSide === 'cloud'
              ? remoteManifest.tombstones.clearedHistoryDocs
              : localTombstones.clearedHistoryDocs;
            const clearedAt = Number(clearedBucket?.[item.docId]) || 0;
            return deletedSide === 'cloud' ? clearedAt > ts : clearedAt >= ts;
          }
        );
        return { bucket, mergedItems: reconciled.merged };
      }
    );

    // Build final merged docs & manifest doc index
    const mergedDocs = [];
    const nextDocsIndex = {};

    for (const kept of docPlan.keptLocalDocs) {
      mergedDocs.push(kept.doc);
      nextDocsIndex[String(kept.doc.id)] = kept.entry;
    }

    for (const toUpload of docPlan.docsToUpload) {
      mergedDocs.push(toUpload.doc);
      nextDocsIndex[toUpload.id] = {
        key: toUpload.relKey,
        updatedAt: toUpload.updatedAt,
        hash: toUpload.hash,
        isDeleted: toUpload.isDeleted,
      };
    }

    for (const { item, doc } of downloadedDocsResults) {
      if (doc && doc.id) {
        mergedDocs.push(doc);
        nextDocsIndex[String(doc.id)] = item.remoteEntry;
      }
    }

    // Build final merged histories & manifest history index
    const mergedHistories = [];
    const nextHistIndex = {};
    const finalHistoryBucketsToUpload = [...historyPlan.bucketsToUpload];
    const staleKeysToDelete = [
      ...docPlan.staleRemoteKeysToDelete,
      ...historyPlan.staleRemoteKeysToDelete,
    ];

    for (const kept of historyPlan.keptLocalBuckets) {
      mergedHistories.push(...kept.items);
      nextHistIndex[kept.docId] = kept.entry;
    }

    for (const toUpload of historyPlan.bucketsToUpload) {
      mergedHistories.push(...toUpload.items);
      nextHistIndex[toUpload.docId] = {
        key: toUpload.relKey,
        updatedAt: toUpload.updatedAt,
        hash: toUpload.hash,
        count: toUpload.count,
      };
    }

    for (const { bucket, mergedItems } of downloadedHistoryResults) {
      if (mergedItems.length === 0) {
        staleKeysToDelete.push(bucket.fullKey);
        continue;
      }
      mergedHistories.push(...mergedItems);
      const meta = computeHistoryBucketMeta(mergedItems);
      nextHistIndex[bucket.docId] = {
        key: bucket.relKey,
        updatedAt: meta.updatedAt,
        hash: meta.hash,
        count: meta.count,
      };
      if (meta.hash !== bucket.remoteEntry.hash) {
        finalHistoryBucketsToUpload.push({
          docId: bucket.docId,
          items: mergedItems,
          relKey: bucket.relKey,
          fullKey: bucket.fullKey,
          hash: meta.hash,
          updatedAt: meta.updatedAt,
          count: meta.count,
        });
      }
    }

    const nextManifest = {
      version: 2,
      updatedAt: Date.now(),
      docs: nextDocsIndex,
      histories: nextHistIndex,
      groups: groupRes.merged,
      customThemes: themeRes.merged,
      customPlatforms: platformRes.merged,
      tombstones: mergedTombstones,
    };

    const needsManifestUpload =
      docPlan.docsToUpload.length > 0 ||
      finalHistoryBucketsToUpload.length > 0 ||
      groupRes.hasUploadNeed ||
      themeRes.hasUploadNeed ||
      platformRes.hasUploadNeed ||
      hasManifestChanged(remoteManifest, nextManifest);

    let uploadStats = null;
    if (needsManifestUpload) {
      // 3. Upload ONLY changed doc & history shards first
      const encodedUploads = [];
      const uploadedDocEncs = await runWithConcurrency(
        docPlan.docsToUpload,
        SHARD_CONCURRENCY,
        async (item) => {
          const { encoded } = await writeEncodedObject(ctx, item.fullKey, {
            version: 2,
            doc: item.doc,
          });
          return encoded;
        }
      );
      encodedUploads.push(...uploadedDocEncs);

      const uploadedHistEncs = await runWithConcurrency(
        finalHistoryBucketsToUpload,
        SHARD_CONCURRENCY,
        async (bucket) => {
          const { encoded } = await writeEncodedObject(ctx, bucket.fullKey, {
            version: 2,
            docId: bucket.docId,
            items: bucket.items,
          });
          return encoded;
        }
      );
      encodedUploads.push(...uploadedHistEncs);

      // 4. Commit manifest-v2.json atomically last & update ETag cache
      const { encoded: manifestEnc, etag: manifestEtag } = await writeEncodedObject(
        ctx,
        ctx.manifestKey,
        nextManifest
      );
      encodedUploads.push(manifestEnc);
      saveCachedManifest(ctx, manifestEtag, nextManifest);

      // 5. Best-effort cleanup of permanently deleted shards
      if (staleKeysToDelete.length > 0) {
        const uniqueStale = Array.from(new Set(staleKeysToDelete));
        await runWithConcurrency(uniqueStale, SHARD_CONCURRENCY, (k) =>
          deleteRemoteObjectBestEffort(ctx, k)
        );
      }

      uploadStats = aggregateIncrementalUploadStats(encodedUploads, {
        uploadedDocs: docPlan.docsToUpload.length,
        skippedDocs: docPlan.keptLocalDocs.length,
        uploadedHistoryBuckets: finalHistoryBucketsToUpload.length,
        skippedHistoryBuckets: historyPlan.keptLocalBuckets.length,
        downloadedDocs: docPlan.docsToDownload.length,
        downloadedHistoryBuckets: historyPlan.bucketsToDownload.length,
        cacheHit304: remote.cacheHit304,
      });
    }

    saveLocalTombstones(mergedTombstones);
    recordKnownTimestamps(mergedDocs, groupRes.merged, mergedHistories, themeRes.merged, platformRes.merged);
    setOssLastSyncTime();

    return {
      docs: mergedDocs,
      groups: groupRes.merged,
      histories: mergedHistories,
      customThemes: themeRes.merged,
      customPlatforms: platformRes.merged,
      uploadStats,
      stats: {
        totalDocs: mergedDocs.length,
        totalGroups: groupRes.merged.length,
        totalHistories: mergedHistories.length,
        totalThemes: themeRes.merged.length,
        totalPlatforms: platformRes.merged.length,
        uploadedDocs: docPlan.docsToUpload.length,
        downloadedDocs: docPlan.docsToDownload.length,
        skippedDocs: docPlan.keptLocalDocs.length,
        cacheHit304: remote.cacheHit304,
      },
    };
  });
}

export function scheduleOssRealtimeSync() {
  if (!isOssSyncEnabled()) return;
  const cfg = getOssSyncConfig();
  if (!cfg.autoSync) return;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nicemd-request-auto-sync'));
  }
}

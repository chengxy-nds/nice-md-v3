/**
 * Aliyun OSS (Object Storage) Bidirectional Cloud Sync Engine
 * Synchronizes documents, groups, version histories, custom themes, and deletion tombstones
 * to an Aliyun OSS bucket as an atomic JSON workspace snapshot using Web Crypto HMAC-SHA1 signing.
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
  buildUploadStats,
  decodeWorkspacePayload,
  encodeWorkspacePayload,
} from './workspaceCompression';
import { logger } from './logger.js';
import { desktopResilientFetch } from './desktopHttp.js';

export { recordOssTombstone };

const OSS_SYNC_CONFIG_KEY = 'nicemd_oss_sync_config_v1';
const OSS_LAST_SYNC_KEY = 'nicemd_oss_last_sync_timestamp';
const DEFAULT_SYNC_BASE_PATH = 'easymd-sync';
const WORKSPACE_FILENAME = 'workspace-v1.json';

let syncTaskChain = Promise.resolve();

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
  const objectKey = `${basePath}/${WORKSPACE_FILENAME}`;

  return {
    accessKey,
    secretKey,
    bucketName,
    endPoint,
    basePath,
    bucketHost,
    objectKey,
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
      '• 允许 Methods: GET, POST, PUT, HEAD, OPTIONS\n' +
      '• 允许 Headers: *\n' +
      '• 暴露 Headers: ETag'
    );
  }
  return err;
}

async function readRemoteWorkspace(ctx) {
  const expires = Math.floor(Date.now() / 1000) + 300;
  const canonicalResource = `/${ctx.bucketName}/${ctx.objectKey}`;
  const stringToSign = `GET\n\n\n${expires}\n${canonicalResource}`;
  const signature = await hmacSha1Base64(ctx.secretKey, stringToSign);

  const encodedPath = encodeObjectKeyPath(ctx.objectKey);
  const url =
    `https://${ctx.bucketHost}/${encodedPath}` +
    `?OSSAccessKeyId=${encodeURIComponent(ctx.accessKey)}` +
    `&Expires=${expires}` +
    `&Signature=${encodeURIComponent(signature)}`;

  let response;
  try {
    response = await desktopResilientFetch(url, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch (networkErr) {
    throw wrapCorsNetworkError(networkErr);
  }

  if (response.status === 404) {
    return {
      isEmpty: true,
      docs: [],
      groups: [],
      histories: [],
      customThemes: [],
      customPlatforms: [],
      tombstones: { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
    };
  }

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const parsedErr = parseOssXmlError(errBody);
    if (response.status === 403 && /NoSuchKey/i.test(errBody)) {
      return {
        isEmpty: true,
        docs: [],
        groups: [],
        histories: [],
        customThemes: [],
        customPlatforms: [],
        tombstones: { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
      };
    }
    throw new Error(`OSS 读取失败 (${response.status}): ${parsedErr || response.statusText}`);
  }

  const buffer = await response.arrayBuffer();
  const data = await decodeWorkspacePayload(buffer, 'OSS');
  if (!data) {
    return {
      isEmpty: true,
      docs: [],
      groups: [],
      histories: [],
      customThemes: [],
      customPlatforms: [],
      tombstones: { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
    };
  }

  return {
    isEmpty: false,
    docs: Array.isArray(data.docs) ? data.docs : [],
    groups: Array.isArray(data.groups) ? data.groups : [],
    histories: Array.isArray(data.histories) ? data.histories : [],
    customThemes: Array.isArray(data.customThemes) ? data.customThemes : [],
    customPlatforms: Array.isArray(data.customPlatforms)
      ? data.customPlatforms.filter(isCustomPlatform).map((p) => normalizeCustomPlatform(p)).filter(Boolean)
      : [],
    tombstones: data.tombstones && typeof data.tombstones === 'object'
      ? data.tombstones
      : { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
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
  const file = new File([blob], objectKey.split('/').pop() || WORKSPACE_FILENAME, { type: contentType });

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
}

async function writeRemoteWorkspace(ctx, payload) {
  const encoded = await encodeWorkspacePayload({
    version: 1,
    updatedAt: Date.now(),
    docs: payload.docs || [],
    groups: payload.groups || [],
    histories: payload.histories || [],
    customThemes: payload.customThemes || [],
    customPlatforms: payload.customPlatforms || [],
    tombstones: payload.tombstones || {},
  });
  await writeRemoteObject(ctx, ctx.objectKey, encoded.bodyBytes, encoded.contentType);
  return buildUploadStats(encoded);
}

/**
 * Test Aliyun OSS bucket read & write permissions and return workspace metrics.
 */
export async function testOssSyncConnection(rawConfig) {
  const ctx = buildOssContext(rawConfig || getOssSyncConfig());
  const state = await readRemoteWorkspace(ctx);

  // Verify write permission with a lightweight probe object inside basePath
  const probeKey = `${ctx.basePath}/.connection-probe.json`;
  await writeRemoteObject(
    ctx,
    probeKey,
    JSON.stringify({ ok: true, testedAt: Date.now() }),
    'application/json'
  );

  const activeDocs = state.docs.filter(d => d && !d.isDeleted && !d.is_deleted);
  return {
    bucketName: ctx.bucketName,
    endPoint: ctx.endPoint,
    basePath: ctx.basePath,
    objectKey: ctx.objectKey,
    isEmpty: state.isEmpty,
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
  const state = await readRemoteWorkspace(ctx);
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
 * Push all local documents, groups, histories, custom themes & custom platforms to Aliyun OSS bucket.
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
    const remoteState = await readRemoteWorkspace(ctx);
    const tombstones = mergeAllTombstones(loadLocalTombstones(), remoteState.tombstones);

    const validThemes = (localCustomThemes || []).filter(
      t => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || String(t.id).startsWith('custom-'))
    );
    const rawPlatforms = Array.isArray(localCustomPlatforms) ? localCustomPlatforms : loadCustomPlatforms();
    const validPlatforms = rawPlatforms
      .filter(isCustomPlatform)
      .map((p) => normalizeCustomPlatform(p))
      .filter(Boolean);

    const uploadStats = await writeRemoteWorkspace(ctx, {
      docs: localDocs,
      groups: localGroups,
      histories: localHistories,
      customThemes: validThemes,
      customPlatforms: validPlatforms,
      tombstones,
    });

    recordKnownTimestamps(localDocs, localGroups, localHistories, validThemes, validPlatforms);
    saveLocalTombstones(tombstones);
    setOssLastSyncTime();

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
        if (localTs > cloudTs) hasUploadNeed = true;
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
 * Intelligent Two-Way Incremental Sync with Aliyun OSS Bucket.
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
    const remoteState = await readRemoteWorkspace(ctx);
    const localTombstones = loadLocalTombstones();
    const mergedTombstones = mergeAllTombstones(localTombstones, remoteState.tombstones);

    const validLocalThemes = (localCustomThemes || []).filter(
      t => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || String(t.id).startsWith('custom-'))
    );
    const rawLocalPlatforms = Array.isArray(localCustomPlatforms) ? localCustomPlatforms : loadCustomPlatforms();
    const validLocalPlatforms = rawLocalPlatforms
      .filter(isCustomPlatform)
      .map((p) => normalizeCustomPlatform(p))
      .filter(Boolean);

    const groupRes = reconcileEntities(localGroups, remoteState.groups, localTombstones.groups, remoteState.tombstones.groups);
    const docRes = reconcileEntities(localDocs, remoteState.docs, localTombstones.docs, remoteState.tombstones.docs);
    const historyRes = reconcileEntities(
      localHistories,
      remoteState.histories,
      localTombstones.histories,
      remoteState.tombstones.histories,
      item => item.updatedAt || item.createdAt || 0,
      (item, ts, deletedSide) => {
        const clearedBucket = deletedSide === 'cloud'
          ? remoteState.tombstones.clearedHistoryDocs
          : localTombstones.clearedHistoryDocs;
        const clearedAt = Number(clearedBucket?.[item.docId]) || 0;
        return deletedSide === 'cloud' ? clearedAt > ts : clearedAt >= ts;
      }
    );
    const themeRes = reconcileEntities(validLocalThemes, remoteState.customThemes, localTombstones.themes, remoteState.tombstones.themes);
    const platformRes = reconcileEntities(
      validLocalPlatforms,
      remoteState.customPlatforms,
      localTombstones.platforms,
      remoteState.tombstones.platforms
    );

    const mergedGroups = groupRes.merged;
    const mergedDocs = docRes.merged;
    const mergedHistories = historyRes.merged;
    const mergedThemes = themeRes.merged;
    const mergedPlatforms = platformRes.merged;

    const needsUpload =
      remoteState.isEmpty ||
      groupRes.hasUploadNeed ||
      docRes.hasUploadNeed ||
      historyRes.hasUploadNeed ||
      themeRes.hasUploadNeed ||
      platformRes.hasUploadNeed;

    let uploadStats = null;
    if (needsUpload) {
      uploadStats = await writeRemoteWorkspace(ctx, {
        docs: mergedDocs,
        groups: mergedGroups,
        histories: mergedHistories,
        customThemes: mergedThemes,
        customPlatforms: mergedPlatforms,
        tombstones: mergedTombstones,
      });
    }

    saveLocalTombstones(mergedTombstones);
    recordKnownTimestamps(mergedDocs, mergedGroups, mergedHistories, mergedThemes, mergedPlatforms);
    setOssLastSyncTime();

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

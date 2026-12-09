/**
 * Multi-Provider Object Storage Bidirectional Cloud Sync Engine
 * Supports Tencent COS, Qiniu Kodo, Upyun USS, Huawei OBS, and S3-compatible buckets
 * using atomic `workspace-v1.json` snapshots with tombstone-aware bidirectional merging.
 */

import md5 from 'js-md5';
import { builtInThemeIds } from './themePresets.js';
import { isCustomPlatform, normalizeCustomPlatform, loadCustomPlatforms } from './customPlatforms.js';
import {
  mergeAllTombstones,
  loadSyncTombstones as loadLocalTombstones,
  saveSyncTombstones as saveLocalTombstones,
  recordEntityTimestamps as recordKnownTimestamps,
  recordDeletedTombstone as recordObjectStorageTombstone,
} from './syncTombstones.js';
import { injectCachedSecrets, blankSecretsForSave } from './secureCredentials.js';
import { sanitizeOssBasePath } from './ossSyncStorage.js';
import { sanitizeDomain } from './fileStorage.js';
import {
  buildUploadStats,
  decodeWorkspacePayload,
  encodeWorkspacePayload,
} from './workspaceCompression';
import { logger } from './logger.js';
import { desktopResilientFetch } from './desktopHttp.js';

export { recordObjectStorageTombstone };

const DEFAULT_SYNC_BASE_PATH = 'easymd-sync';
const WORKSPACE_FILENAME = 'workspace-v1.json';

const PROVIDER_SPECS = {
  cos: {
    id: 'cos',
    label: '腾讯云 COS',
    configKey: 'nicemd_cos_sync_config_v1',
    lastSyncKey: 'nicemd_cos_last_sync_timestamp',
    secureId: 'cos_sync',
    defaults: () => ({
      enabled: false,
      bucketName: '',
      region: '',
      secretId: '',
      secretKey: '',
      basePath: DEFAULT_SYNC_BASE_PATH,
      autoSync: true,
      lastSyncTime: 0,
    }),
    requiredFields: ['bucketName', 'region', 'secretId', 'secretKey'],
    corsHint: '请在腾讯云 COS 控制台跨域访问 CORS 中允许 GET、PUT、HEAD、OPTIONS 方法，来源 Origin 为 *。',
  },
  qiniu: {
    id: 'qiniu',
    label: '七牛云 Kodo',
    configKey: 'nicemd_qiniu_sync_config_v1',
    lastSyncKey: 'nicemd_qiniu_last_sync_timestamp',
    secureId: 'qiniu_sync',
    defaults: () => ({
      enabled: false,
      bucketName: '',
      region: 'z0',
      accessKey: '',
      secretKey: '',
      domain: '',
      basePath: DEFAULT_SYNC_BASE_PATH,
      autoSync: true,
      lastSyncTime: 0,
    }),
    requiredFields: ['bucketName', 'region', 'accessKey', 'secretKey', 'domain'],
    corsHint: '请在七牛云空间与访问域名中开启允许当前站点跨域（GET、POST、OPTIONS）。',
  },
  upyun: {
    id: 'upyun',
    label: '又拍云 USS',
    configKey: 'nicemd_upyun_sync_config_v1',
    lastSyncKey: 'nicemd_upyun_last_sync_timestamp',
    secureId: 'upyun_sync',
    defaults: () => ({
      enabled: false,
      bucketName: '',
      domain: '',
      operator: '',
      password: '',
      basePath: DEFAULT_SYNC_BASE_PATH,
      autoSync: true,
      lastSyncTime: 0,
    }),
    requiredFields: ['bucketName', 'domain', 'operator', 'password'],
    corsHint: '请在又拍云服务及绑定域名中允许当前站点跨域（GET、POST、OPTIONS）。',
  },
  obs: {
    id: 'obs',
    label: '华为云 OBS',
    configKey: 'nicemd_obs_sync_config_v1',
    lastSyncKey: 'nicemd_obs_last_sync_timestamp',
    secureId: 'obs_sync',
    defaults: () => ({
      enabled: false,
      bucketName: '',
      endPoint: '',
      accessKey: '',
      secretKey: '',
      basePath: DEFAULT_SYNC_BASE_PATH,
      autoSync: true,
      lastSyncTime: 0,
    }),
    requiredFields: ['bucketName', 'endPoint', 'accessKey', 'secretKey'],
    corsHint: '请在华为云 OBS 桶跨域规则中允许 GET、POST、PUT、HEAD、OPTIONS 方法，来源 Origin 为 *。',
  },
  s3: {
    id: 's3',
    label: '兼容 S3',
    configKey: 'nicemd_s3_sync_config_v1',
    lastSyncKey: 'nicemd_s3_last_sync_timestamp',
    secureId: 's3_sync',
    defaults: () => ({
      enabled: false,
      bucketName: '',
      endPoint: '',
      accessKey: '',
      secretKey: '',
      region: 'us-east-1',
      basePath: DEFAULT_SYNC_BASE_PATH,
      autoSync: true,
      lastSyncTime: 0,
    }),
    requiredFields: ['bucketName', 'endPoint', 'accessKey', 'secretKey'],
    corsHint: '请在 S3 存储桶 CORS 规则中允许 GET、PUT、HEAD、OPTIONS 方法及 Authorization、x-amz-* 请求头。',
  },
};

export const EXTRA_OBJECT_STORAGE_PROVIDERS = Object.keys(PROVIDER_SPECS);

const taskChains = new Map();

function enqueueProviderTask(providerId, taskFn) {
  const prev = taskChains.get(providerId) || Promise.resolve();
  const run = prev.then(taskFn, taskFn);
  taskChains.set(providerId, run.catch(() => {}));
  return run;
}

function getSpec(providerId) {
  const spec = PROVIDER_SPECS[providerId];
  if (!spec) throw new Error(`不支持的对象存储同步渠道: ${providerId}`);
  return spec;
}

// ── Config & Timestamp Persistence ──────────────────────────────────────

export function getObjectStorageSyncConfig(providerId) {
  const spec = getSpec(providerId);
  const defaults = spec.defaults();
  try {
    const raw = localStorage.getItem(spec.configKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      injectCachedSecrets(parsed, spec.secureId);
      const merged = { ...defaults, ...parsed };
      merged.__secured = parsed.__secured === true;
      merged.enabled = Boolean(parsed.enabled);
      merged.autoSync = parsed.autoSync !== false;
      merged.lastSyncTime = Number(parsed.lastSyncTime) || 0;
      merged.basePath = String(parsed.basePath || DEFAULT_SYNC_BASE_PATH);
      for (const key of Object.keys(defaults)) {
        if (typeof defaults[key] === 'string') {
          merged[key] = String(merged[key] ?? defaults[key]);
        }
      }
      return merged;
    }
  } catch (e) {
    logger.warn(`[${spec.label} Sync] Failed to load config:`, e);
  }
  return defaults;
}

export function hasObjectStorageSyncCredentials(providerId, config = null) {
  const spec = getSpec(providerId);
  const cfg = config || getObjectStorageSyncConfig(providerId);
  return spec.requiredFields.every((field) => Boolean(String(cfg?.[field] || '').trim()));
}

export function saveObjectStorageSyncConfig(providerId, config) {
  const spec = getSpec(providerId);
  const defaults = spec.defaults();
  try {
    const normalized = { ...defaults };
    for (const key of Object.keys(defaults)) {
      if (typeof defaults[key] === 'string') {
        normalized[key] = String(config?.[key] ?? defaults[key]).trim();
      }
    }
    normalized.enabled = Boolean(config?.enabled);
    normalized.autoSync = config?.autoSync !== false;
    normalized.basePath = sanitizeOssBasePath(config?.basePath || DEFAULT_SYNC_BASE_PATH);
    if (providerId === 'qiniu' && !normalized.region) normalized.region = 'z0';
    if (providerId === 's3' && !normalized.region) normalized.region = 'us-east-1';
    normalized.lastSyncTime = Number(config?.lastSyncTime) || getObjectStorageLastSyncTime(providerId);
    normalized.__secured = Boolean(config?.__secured);

    const toPersist = { ...normalized };
    blankSecretsForSave(toPersist, spec.secureId);
    localStorage.setItem(spec.configKey, JSON.stringify(toPersist));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('nicemd-cloud-sync-config-updated', {
          detail: { provider: providerId, config: normalized },
        })
      );
    }
  } catch (e) {
    logger.error(`[${spec.label} Sync] Failed to save config:`, e);
  }
}

export function isObjectStorageSyncEnabled(providerId) {
  const cfg = getObjectStorageSyncConfig(providerId);
  return Boolean(cfg.enabled && hasObjectStorageSyncCredentials(providerId, cfg));
}

export function getObjectStorageLastSyncTime(providerId) {
  const spec = getSpec(providerId);
  try {
    const t = localStorage.getItem(spec.lastSyncKey);
    return t ? parseInt(t, 10) : 0;
  } catch {
    return 0;
  }
}

export function setObjectStorageLastSyncTime(providerId, timestamp = Date.now()) {
  const spec = getSpec(providerId);
  try {
    localStorage.setItem(spec.lastSyncKey, String(timestamp));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('nicemd-cloud-sync-completed', {
          detail: { provider: providerId, timestamp },
        })
      );
    }
  } catch {}
}

export function scheduleObjectStorageRealtimeSync(providerId) {
  if (!isObjectStorageSyncEnabled(providerId)) return;
  const cfg = getObjectStorageSyncConfig(providerId);
  if (!cfg.autoSync) return;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nicemd-request-auto-sync'));
  }
}

// ── Shared Crypto & Encoding Helpers ────────────────────────────────────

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

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_');
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function digestBytes(algorithm, value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return new Uint8Array(await crypto.subtle.digest(algorithm, bytes));
}

async function hmacBytes(algorithm, key, value) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    typeof key === 'string' ? new TextEncoder().encode(key) : key,
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(value)));
}

async function hmacSha1Base64(secret, message) {
  return toBase64(await hmacBytes('SHA-1', secret, message));
}

function encodeObjectKeyPath(objectKey) {
  return objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function awsEncode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function parseXmlError(xmlText = '') {
  if (!xmlText) return '';
  const codeMatch = xmlText.match(/<Code>([^<]+)<\/Code>/i);
  const msgMatch = xmlText.match(/<Message>([^<]+)<\/Message>/i);
  if (codeMatch || msgMatch) {
    return `${codeMatch ? codeMatch[1] : 'Storage Error'}${msgMatch ? `: ${msgMatch[1]}` : ''}`;
  }
  return xmlText.slice(0, 240);
}

function wrapNetworkError(spec, err) {
  if (err?.message?.includes('Failed to fetch') || err?.name === 'TypeError') {
    return new Error(`浏览器跨域请求被拦截 (CORS)。${spec.corsHint}`);
  }
  return err;
}

function emptyWorkspaceState() {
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

async function parseWorkspaceData(providerLabel, rawPayload) {
  const data = await decodeWorkspacePayload(rawPayload, providerLabel);
  if (!data) return emptyWorkspaceState();
  return {
    isEmpty: false,
    docs: Array.isArray(data.docs) ? data.docs : [],
    groups: Array.isArray(data.groups) ? data.groups : [],
    histories: Array.isArray(data.histories) ? data.histories : [],
    customThemes: Array.isArray(data.customThemes) ? data.customThemes : [],
    customPlatforms: Array.isArray(data.customPlatforms)
      ? data.customPlatforms.filter(isCustomPlatform).map((p) => normalizeCustomPlatform(p)).filter(Boolean)
      : [],
    tombstones:
      data.tombstones && typeof data.tombstones === 'object'
        ? data.tombstones
        : { docs: {}, groups: {}, histories: {}, themes: {}, platforms: {}, clearedHistoryDocs: {} },
  };
}

// ── Per-Provider Low-Level Transport (Read / Write) ─────────────────────

async function cosReadObject(cfg, objectKey) {
  const module = await import('cos-js-sdk-v5');
  const COS = module.default || module;
  const cos = new COS({ SecretId: cfg.secretId.trim(), SecretKey: cfg.secretKey.trim() });
  try {
    const data = await new Promise((resolve, reject) => {
      cos.getObject(
        {
          Bucket: cfg.bucketName.trim(),
          Region: cfg.region.trim(),
          Key: objectKey,
          DataType: 'blob',
        },
        (error, res) => (error ? reject(error) : resolve(res))
      );
    });
    if (data?.Body instanceof Blob) {
      return await data.Body.arrayBuffer();
    }
    if (data?.Body instanceof ArrayBuffer || ArrayBuffer.isView(data?.Body)) {
      return data.Body;
    }
    return typeof data?.Body === 'string' ? data.Body : '';
  } catch (err) {
    const status = err?.statusCode || err?.status;
    const code = String(err?.code || err?.error?.Code || '');
    if (status === 404 || /NoSuchKey/i.test(code)) {
      return null;
    }
    throw wrapNetworkError(PROVIDER_SPECS.cos, new Error(err?.message || `COS 读取失败 (${status || 'unknown'})`));
  }
}

async function cosWriteObject(cfg, objectKey, content, contentType = 'application/json') {
  const module = await import('cos-js-sdk-v5');
  const COS = module.default || module;
  const cos = new COS({ SecretId: cfg.secretId.trim(), SecretKey: cfg.secretKey.trim() });
  try {
    await new Promise((resolve, reject) => {
      cos.putObject(
        {
          Bucket: cfg.bucketName.trim(),
          Region: cfg.region.trim(),
          Key: objectKey,
          Body: new Blob([content], { type: contentType }),
          ContentType: contentType,
        },
        (error, res) => (error ? reject(error) : resolve(res))
      );
    });
  } catch (err) {
    throw wrapNetworkError(PROVIDER_SPECS.cos, new Error(err?.message || 'COS 写入失败'));
  }
}

const QINIU_UPLOAD_HOSTS = {
  z0: 'https://upload.qiniup.com',
  z1: 'https://up-z1.qiniup.com',
  z2: 'https://up-z2.qiniup.com',
  na0: 'https://up-na0.qiniup.com',
  as0: 'https://up-as0.qiniup.com',
};

async function qiniuReadObject(cfg, objectKey) {
  const cleanDomain = sanitizeDomain(cfg.domain, '');
  if (!cleanDomain || cleanDomain === 'https://') {
    throw new Error('请填写有效的七牛云访问域名');
  }
  const encodedKey = encodeObjectKeyPath(objectKey);
  const expires = Math.floor(Date.now() / 1000) + 300;
  const baseUrl = `${cleanDomain}/${encodedKey}?v=${Date.now()}&e=${expires}`;
  const sign = toBase64Url(await hmacBytes('SHA-1', cfg.secretKey.trim(), baseUrl));
  const downloadUrl = `${baseUrl}&token=${encodeURIComponent(cfg.accessKey.trim())}:${sign}`;

  let response;
  try {
    response = await desktopResilientFetch(downloadUrl, { method: 'GET', cache: 'no-store' });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.qiniu, networkErr);
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`七牛云读取失败 (${response.status}): ${errBody.slice(0, 240) || response.statusText}`);
  }
  return await response.arrayBuffer();
}

async function qiniuWriteObject(cfg, objectKey, content, contentType = 'application/json') {
  const policy = {
    scope: `${cfg.bucketName.trim()}:${objectKey}`,
    deadline: Math.floor(Date.now() / 1000) + 3600,
    returnBody: '{"key":"$(key)"}',
  };
  const encodedPolicy = toBase64Url(new TextEncoder().encode(JSON.stringify(policy)));
  const signature = toBase64Url(await hmacBytes('SHA-1', cfg.secretKey.trim(), encodedPolicy));
  const token = `${cfg.accessKey.trim()}:${signature}:${encodedPolicy}`;

  const blob = new Blob([content], { type: contentType });
  const file = new File([blob], objectKey.split('/').pop() || WORKSPACE_FILENAME, { type: contentType });

  const body = new FormData();
  body.append('token', token);
  body.append('key', objectKey);
  body.append('file', file, file.name);

  let response;
  try {
    response = await desktopResilientFetch(QINIU_UPLOAD_HOSTS[cfg.region] || QINIU_UPLOAD_HOSTS.z0, {
      method: 'POST',
      body,
    });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.qiniu, networkErr);
  }
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`七牛云写入失败 (${response.status}): ${errBody.slice(0, 240) || response.statusText}`);
  }
}

async function upyunReadObject(cfg, objectKey) {
  const cleanDomain = sanitizeDomain(cfg.domain, '');
  if (!cleanDomain || cleanDomain === 'https://') {
    throw new Error('请填写有效的又拍云绑定域名');
  }
  const url = `${cleanDomain}/${encodeObjectKeyPath(objectKey)}?_t=${Date.now()}`;
  let response;
  try {
    response = await desktopResilientFetch(url, { method: 'GET', cache: 'no-store' });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.upyun, networkErr);
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`又拍云读取失败 (${response.status}): ${errBody.slice(0, 240) || response.statusText}`);
  }
  return await response.arrayBuffer();
}

async function upyunWriteObject(cfg, objectKey, content, contentType = 'application/json') {
  const bucket = cfg.bucketName.trim();
  const saveKey = `/${objectKey}`;
  const date = new Date().toUTCString();
  const policy = utf8ToBase64(
    JSON.stringify({
      bucket,
      'save-key': saveKey,
      expiration: String(Math.floor(Date.now() / 1000) + 1800),
      date,
      'content-type': contentType,
    })
  );
  const passwordMd5 = Uint8Array.from(md5.array(cfg.password));
  const signature = toBase64(await hmacBytes('SHA-1', passwordMd5, `POST&/${bucket}&${date}&${policy}&`));

  const blob = new Blob([content], { type: contentType });
  const file = new File([blob], objectKey.split('/').pop() || WORKSPACE_FILENAME, { type: contentType });

  const body = new FormData();
  body.append('policy', policy);
  body.append('authorization', `UPYUN ${cfg.operator.trim()}:${signature}`);
  body.append('file', file, file.name);

  let response;
  try {
    response = await desktopResilientFetch(`https://v0.api.upyun.com/${encodeURIComponent(bucket)}`, {
      method: 'POST',
      body,
    });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.upyun, networkErr);
  }
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`又拍云写入失败 (${response.status}): ${errBody.slice(0, 240) || response.statusText}`);
  }
}

function buildObsHost(bucketName, endPoint) {
  const host = String(endPoint || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '').trim();
  const bucket = String(bucketName || '').trim();
  return host.startsWith(`${bucket}.`) ? host : `${bucket}.${host}`;
}

async function obsReadObject(cfg, objectKey) {
  const bucket = cfg.bucketName.trim();
  const host = buildObsHost(bucket, cfg.endPoint);
  const expires = Math.floor(Date.now() / 1000) + 300;
  const canonicalResource = `/${bucket}/${objectKey}`;
  const stringToSign = `GET\n\n\n${expires}\n${canonicalResource}`;
  const signature = await hmacSha1Base64(cfg.secretKey.trim(), stringToSign);

  const url =
    `https://${host}/${encodeObjectKeyPath(objectKey)}` +
    `?AccessKeyId=${encodeURIComponent(cfg.accessKey.trim())}` +
    `&Expires=${expires}` +
    `&Signature=${encodeURIComponent(signature)}`;

  let response;
  try {
    response = await desktopResilientFetch(url, { method: 'GET', cache: 'no-store' });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.obs, networkErr);
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    if (response.status === 403 && /NoSuchKey/i.test(errBody)) return null;
    throw new Error(`华为云 OBS 读取失败 (${response.status}): ${parseXmlError(errBody) || response.statusText}`);
  }
  return await response.arrayBuffer();
}

async function obsWriteObject(cfg, objectKey, content, contentType = 'application/json') {
  const bucket = cfg.bucketName.trim();
  const host = buildObsHost(bucket, cfg.endPoint);
  const policyJson = JSON.stringify({
    expiration: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    conditions: [
      { bucket },
      ['eq', '$key', objectKey],
      ['content-length-range', 0, 100 * 1024 * 1024],
    ],
  });
  const policy = utf8ToBase64(policyJson);
  const signature = await hmacSha1Base64(cfg.secretKey.trim(), policy);

  const blob = new Blob([content], { type: contentType });
  const file = new File([blob], objectKey.split('/').pop() || WORKSPACE_FILENAME, { type: contentType });

  const body = new FormData();
  body.append('key', objectKey);
  body.append('AccessKeyId', cfg.accessKey.trim());
  body.append('policy', policy);
  body.append('signature', signature);
  body.append('content-type', contentType);
  body.append('file', file, file.name);

  let response;
  try {
    response = await desktopResilientFetch(`https://${host}/`, { method: 'POST', body });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.obs, networkErr);
  }
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`华为云 OBS 写入失败 (${response.status}): ${parseXmlError(errBody) || response.statusText}`);
  }
}

async function s3SignedFetch(cfg, method, objectKey, content = null, contentType = 'application/json') {
  const endpoint = new URL(cfg.endPoint.trim());
  if (!['http:', 'https:'].includes(endpoint.protocol)) {
    throw new Error('S3 Endpoint 必须以 http:// 或 https:// 开头');
  }
  const path = `${endpoint.pathname.replace(/\/$/, '')}/${awsEncode(cfg.bucketName.trim())}/${objectKey
    .split('/')
    .map(awsEncode)
    .join('/')}`.replace(/^$/, '/');
  const url = new URL(endpoint.origin);
  url.pathname = path.startsWith('/') ? path : `/${path}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = (cfg.region || 'us-east-1').trim() || 'us-east-1';

  const payloadBytes =
    content === null || content === undefined
      ? new Uint8Array(0)
      : content instanceof Uint8Array
        ? content
        : ArrayBuffer.isView(content)
          ? new Uint8Array(content.buffer, content.byteOffset, content.byteLength)
          : content instanceof ArrayBuffer
            ? new Uint8Array(content)
            : new TextEncoder().encode(String(content));
  const payloadHash = bytesToHex(await digestBytes('SHA-256', payloadBytes));

  const headerEntries = [
    ['host', url.host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  if (content !== null && content !== undefined) {
    headerEntries.unshift(['content-type', contentType]);
  }
  headerEntries.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerEntries.map(([k]) => k).join(';');
  const canonicalRequest = [method, url.pathname, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${bytesToHex(await digestBytes('SHA-256', canonicalRequest))}`;

  const dateKey = await hmacBytes('SHA-256', `AWS4${cfg.secretKey.trim()}`, dateStamp);
  const regionKey = await hmacBytes('SHA-256', dateKey, region);
  const serviceKey = await hmacBytes('SHA-256', regionKey, 's3');
  const signingKey = await hmacBytes('SHA-256', serviceKey, 'aws4_request');
  const signature = bytesToHex(await hmacBytes('SHA-256', signingKey, stringToSign));
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey.trim()}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = {
    Authorization: authorization,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (content !== null && content !== undefined) {
    headers['Content-Type'] = contentType;
  }

  try {
    return await desktopResilientFetch(url, {
      method,
      headers,
      body: content !== null && content !== undefined ? new Blob([payloadBytes], { type: contentType }) : undefined,
      cache: 'no-store',
    });
  } catch (networkErr) {
    throw wrapNetworkError(PROVIDER_SPECS.s3, networkErr);
  }
}

async function s3ReadObject(cfg, objectKey) {
  const response = await s3SignedFetch(cfg, 'GET', objectKey, null);
  if (response.status === 404) return null;
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    if (response.status === 403 && /NoSuchKey/i.test(errBody)) return null;
    throw new Error(`S3 读取失败 (${response.status}): ${parseXmlError(errBody) || response.statusText}`);
  }
  return await response.arrayBuffer();
}

async function s3WriteObject(cfg, objectKey, content, contentType = 'application/json') {
  const response = await s3SignedFetch(cfg, 'PUT', objectKey, content, contentType);
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`S3 写入失败 (${response.status}): ${parseXmlError(errBody) || response.statusText}`);
  }
}

const TRANSPORTS = {
  cos: { read: cosReadObject, write: cosWriteObject },
  qiniu: { read: qiniuReadObject, write: qiniuWriteObject },
  upyun: { read: upyunReadObject, write: upyunWriteObject },
  obs: { read: obsReadObject, write: obsWriteObject },
  s3: { read: s3ReadObject, write: s3WriteObject },
};

function buildContext(providerId, rawConfig) {
  const spec = getSpec(providerId);
  const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : getObjectStorageSyncConfig(providerId);
  if (!hasObjectStorageSyncCredentials(providerId, cfg)) {
    throw new Error(`请先完整填写 ${spec.label} 的必填连接配置`);
  }
  const basePath = sanitizeOssBasePath(cfg.basePath || DEFAULT_SYNC_BASE_PATH);
  const objectKey = `${basePath}/${WORKSPACE_FILENAME}`;
  return { spec, cfg, basePath, objectKey, transport: TRANSPORTS[providerId] };
}

async function readRemoteWorkspace(ctx) {
  const rawPayload = await ctx.transport.read(ctx.cfg, ctx.objectKey);
  if (rawPayload === null) return emptyWorkspaceState();
  return await parseWorkspaceData(ctx.spec.label, rawPayload);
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
  await ctx.transport.write(ctx.cfg, ctx.objectKey, encoded.bodyBytes, encoded.contentType);
  return buildUploadStats(encoded);
}

// ── Public Sync Operations ──────────────────────────────────────────────

export async function testObjectStorageSyncConnection(providerId, rawConfig) {
  const ctx = buildContext(providerId, rawConfig);
  const state = await readRemoteWorkspace(ctx);

  const probeKey = `${ctx.basePath}/.connection-probe.json`;
  await ctx.transport.write(ctx.cfg, probeKey, JSON.stringify({ ok: true, testedAt: Date.now() }));

  const activeDocs = state.docs.filter((d) => d && !d.isDeleted && !d.is_deleted);
  return {
    provider: providerId,
    bucketName: String(ctx.cfg.bucketName || '').trim(),
    location: String(ctx.cfg.endPoint || ctx.cfg.region || ctx.cfg.domain || '').trim(),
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

export async function pullFromObjectStorage(providerId, rawConfig) {
  const ctx = buildContext(providerId, rawConfig);
  const state = await readRemoteWorkspace(ctx);
  recordKnownTimestamps(state.docs, state.groups, state.histories, state.customThemes, state.customPlatforms);
  setObjectStorageLastSyncTime(providerId);
  return {
    docs: state.docs,
    groups: state.groups,
    histories: state.histories,
    customThemes: state.customThemes,
    customPlatforms: state.customPlatforms,
  };
}

export function pushAllToObjectStorage(
  providerId,
  rawConfig,
  localDocs = [],
  localGroups = [],
  localHistories = [],
  localCustomThemes = [],
  localCustomPlatforms = null
) {
  return enqueueProviderTask(providerId, async () => {
    const ctx = buildContext(providerId, rawConfig);
    const remoteState = await readRemoteWorkspace(ctx);
    const tombstones = mergeAllTombstones(loadLocalTombstones(), remoteState.tombstones);

    const validThemes = (localCustomThemes || []).filter(
      (t) => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || String(t.id).startsWith('custom-'))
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
    setObjectStorageLastSyncTime(providerId);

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
  getTs = (item) => item.updatedAt || 0,
  isClearedFn = null
) {
  const localMap = new Map(localItems.filter(Boolean).map((item) => [item.id, item]));
  const cloudMap = new Map(cloudItems.filter(Boolean).map((item) => [item.id, item]));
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

export function syncObjectStorageBidirectional(
  providerId,
  rawConfig,
  localDocs = [],
  localGroups = [],
  localHistories = [],
  localCustomThemes = [],
  localCustomPlatforms = null
) {
  return enqueueProviderTask(providerId, async () => {
    const ctx = buildContext(providerId, rawConfig);
    const remoteState = await readRemoteWorkspace(ctx);
    const localTombstones = loadLocalTombstones();
    const mergedTombstones = mergeAllTombstones(localTombstones, remoteState.tombstones);

    const validLocalThemes = (localCustomThemes || []).filter(
      (t) => t && t.id && !builtInThemeIds.has(t.id) && (t.isCustom || String(t.id).startsWith('custom-'))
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
      (item) => item.updatedAt || item.createdAt || 0,
      (item, ts, deletedSide) => {
        const clearedBucket =
          deletedSide === 'cloud'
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
        docs: docRes.merged,
        groups: groupRes.merged,
        histories: historyRes.merged,
        customThemes: themeRes.merged,
        customPlatforms: platformRes.merged,
        tombstones: mergedTombstones,
      });
    }

    saveLocalTombstones(mergedTombstones);
    recordKnownTimestamps(docRes.merged, groupRes.merged, historyRes.merged, themeRes.merged, platformRes.merged);
    setObjectStorageLastSyncTime(providerId);

    return {
      docs: docRes.merged,
      groups: groupRes.merged,
      histories: historyRes.merged,
      customThemes: themeRes.merged,
      customPlatforms: platformRes.merged,
      uploadStats,
      stats: {
        totalDocs: docRes.merged.length,
        totalGroups: groupRes.merged.length,
        totalHistories: historyRes.merged.length,
        totalThemes: themeRes.merged.length,
        totalPlatforms: platformRes.merged.length,
      },
    };
  });
}

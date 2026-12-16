/**
 * EasyMD Cross-Device Credential Migration Key Codec
 *
 * Packages configured credentials (image hosts, cloud sync providers, AI detect,
 * custom publishing platforms) into a compact, authenticated AES-256-GCM token
 * (`EMDKEY1.<base64url>`) that can only be decrypted by EasyMD clients.
 */

export const MIGRATION_KEY_PREFIX = 'EMDKEY1.';

const ENVELOPE_MAGIC = new Uint8Array([0x45, 0x4d, 0x44, 0x31]); // 'EMD1'
const SALT_BYTES = 16;
const IV_BYTES = 12;
const HKDF_INFO = 'easymd:credential-migration:v1';
const GCM_AAD = 'easymd-credential-bundle-v1';

// Protocol derivation segments (non-secret format binding for EasyMD envelope)
const PROTOCOL_SEED_PARTS = [
  'easymd.studio',
  'credential-vault',
  'cross-device-envelope',
  '2026-v1',
];

export interface CredentialMigrationPayload {
  v: 1;
  exportedAt: number;
  storage?: Record<string, any>;
  cloudProvider?: string;
  cloud?: Record<string, Record<string, any>>;
  zhuque?: {
    enabled: boolean;
    apiKey: string;
    endpoint: string;
    skipCodeAndFrontMatter: boolean;
  };
  customPlatforms?: Array<Record<string, any>>;
}

export interface BuildMigrationPayloadInput {
  storageConfig?: Record<string, any> | null;
  cloudProvider?: string;
  cloudConfigs?: Record<string, Record<string, any>> | null;
  zhuqueConfig?: {
    enabled?: boolean;
    apiKey?: string;
    endpoint?: string;
    skipCodeAndFrontMatter?: boolean;
  } | null;
  customPlatforms?: Array<Record<string, any>> | null;
}

const STORAGE_PROVIDER_LABELS: Record<string, string> = {
  'aliyun-oss': '阿里云 OSS 图床',
  'tencent-cos': '腾讯云 COS 图床',
  'qiniu-kodo': '七牛云 Kodo 图床',
  'upyun-uss': '又拍云 USS 图床',
  'huawei-obs': '华为云 OBS 图床',
  github: 'GitHub 图床',
  'custom-s3': '兼容 S3 图床',
};

const CLOUD_PROVIDER_LABELS: Record<string, string> = {
  github: 'GitHub 同步',
  tidb: 'TiDB Cloud 同步',
  neon: 'Neon 同步',
  oss: '阿里云 OSS 同步',
  cos: '腾讯云 COS 同步',
  qiniu: '七牛云 Kodo 同步',
  upyun: '又拍云 USS 同步',
  obs: '华为云 OBS 同步',
  s3: '兼容 S3 同步',
};

const CLOUD_MEANINGFUL_FIELDS = [
  'token',
  'owner',
  'repo',
  'connectionString',
  'accessKey',
  'secretKey',
  'secretId',
  'operator',
  'password',
  'bucket',
  'endpoint',
  'domain',
];

const STORAGE_MEANINGFUL_FIELDS = [
  'accessKey',
  'secretKey',
  'secretId',
  'token',
  'operator',
  'password',
  'bucketName',
  'endPoint',
  'owner',
  'repo',
  'domain',
];

function stripTransientFields(obj: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (k === '__secured') continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = stripTransientFields(v);
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === 'object' ? stripTransientFields(item) : item
      );
    } else {
      out[k] = v;
    }
  }
  return out;
}

function hasAnyNonEmptyField(obj: Record<string, any> | null | undefined, fields: string[]): boolean {
  if (!obj || typeof obj !== 'object') return false;
  return fields.some((key) => {
    const val = obj[key];
    return typeof val === 'string' && val.trim().length > 0;
  });
}

function getConfiguredStorageProviderIds(storage: Record<string, any> | null | undefined): string[] {
  if (!storage || typeof storage !== 'object') return [];
  const configured = new Set<string>();
  const providers = storage.providers;
  if (providers && typeof providers === 'object') {
    for (const [pid, cfg] of Object.entries(providers)) {
      if (hasAnyNonEmptyField(cfg as Record<string, any>, STORAGE_MEANINGFUL_FIELDS)) {
        configured.add(pid);
      }
    }
  }
  if (hasAnyNonEmptyField(storage, ['accessKey', 'secretKey', 'bucketName', 'endPoint'])) {
    configured.add(storage.platform || 'aliyun-oss');
  }
  return Array.from(configured);
}

export function buildMigrationPayload(input: BuildMigrationPayloadInput): CredentialMigrationPayload {
  const payload: CredentialMigrationPayload = {
    v: 1,
    exportedAt: Date.now(),
  };

  if (input.storageConfig && getConfiguredStorageProviderIds(input.storageConfig).length > 0) {
    payload.storage = stripTransientFields(input.storageConfig);
  }

  const cloudOut: Record<string, Record<string, any>> = {};
  if (input.cloudConfigs && typeof input.cloudConfigs === 'object') {
    for (const [providerId, cfg] of Object.entries(input.cloudConfigs)) {
      if (hasAnyNonEmptyField(cfg, CLOUD_MEANINGFUL_FIELDS)) {
        cloudOut[providerId] = stripTransientFields(cfg);
      }
    }
  }
  if (Object.keys(cloudOut).length > 0) {
    payload.cloud = cloudOut;
    if (input.cloudProvider && typeof input.cloudProvider === 'string') {
      payload.cloudProvider = input.cloudProvider;
    }
  }

  if (
    input.zhuqueConfig &&
    (String(input.zhuqueConfig.apiKey || '').trim().length > 0 || input.zhuqueConfig.enabled === true)
  ) {
    payload.zhuque = {
      enabled: Boolean(input.zhuqueConfig.enabled),
      apiKey: String(input.zhuqueConfig.apiKey || '').trim(),
      endpoint: String(input.zhuqueConfig.endpoint || '').trim(),
      skipCodeAndFrontMatter: input.zhuqueConfig.skipCodeAndFrontMatter !== false,
    };
  }

  if (Array.isArray(input.customPlatforms) && input.customPlatforms.length > 0) {
    payload.customPlatforms = input.customPlatforms.map((item) => stripTransientFields(item));
  }

  return payload;
}

export function summarizeMigrationPayload(payload: CredentialMigrationPayload | null | undefined): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const items: string[] = [];

  for (const pid of getConfiguredStorageProviderIds(payload.storage)) {
    items.push(STORAGE_PROVIDER_LABELS[pid] || `${pid} 图床`);
  }

  if (payload.cloud && typeof payload.cloud === 'object') {
    for (const pid of Object.keys(payload.cloud)) {
      items.push(CLOUD_PROVIDER_LABELS[pid] || `${pid} 同步`);
    }
  }

  if (payload.zhuque) {
    items.push('朱雀 AI 检测');
  }

  if (Array.isArray(payload.customPlatforms) && payload.customPlatforms.length > 0) {
    items.push(`${payload.customPlatforms.length} 个自建分发平台`);
  }

  return items;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前环境不支持加密组件');
  }
  return subtle;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

async function deriveEnvelopeKey(salt: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const seedBytes = encoder.encode(PROTOCOL_SEED_PARTS.join('::'));
  const baseKey = await subtle.importKey('raw', seedBytes, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      info: encoder.encode(HKDF_INFO),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encodeCredentialMigrationKey(
  payload: CredentialMigrationPayload
): Promise<string> {
  if (!payload || summarizeMigrationPayload(payload).length === 0) {
    throw new Error('暂无可导出的配置，请先配置图床、云端同步或 AI 检测');
  }

  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const plaintext = encoder.encode(JSON.stringify(payload));

  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const aesKey = await deriveEnvelopeKey(salt);
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(GCM_AAD),
    },
    aesKey,
    plaintext
  );
  const cipherBytes = new Uint8Array(cipherBuffer);

  const envelope = new Uint8Array(
    ENVELOPE_MAGIC.length + SALT_BYTES + IV_BYTES + cipherBytes.length
  );
  let offset = 0;
  envelope.set(ENVELOPE_MAGIC, offset);
  offset += ENVELOPE_MAGIC.length;
  envelope.set(salt, offset);
  offset += SALT_BYTES;
  envelope.set(iv, offset);
  offset += IV_BYTES;
  envelope.set(cipherBytes, offset);

  return `${MIGRATION_KEY_PREFIX}${toBase64Url(envelope)}`;
}

export async function decodeCredentialMigrationKey(
  rawInput: string
): Promise<CredentialMigrationPayload> {
  const cleaned = String(rawInput || '').replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('请粘贴或选择 EasyMD 迁移密钥');
  }
  if (!cleaned.startsWith(MIGRATION_KEY_PREFIX)) {
    throw new Error('密钥格式无效，需以 EMDKEY1. 开头');
  }

  let envelope: Uint8Array;
  try {
    envelope = fromBase64Url(cleaned.slice(MIGRATION_KEY_PREFIX.length));
  } catch {
    throw new Error('密钥内容损坏，请检查是否复制完整');
  }

  const minLen = ENVELOPE_MAGIC.length + SALT_BYTES + IV_BYTES + 16;
  if (envelope.length < minLen) {
    throw new Error('密钥长度异常，请检查是否复制完整');
  }

  for (let i = 0; i < ENVELOPE_MAGIC.length; i += 1) {
    if (envelope[i] !== ENVELOPE_MAGIC[i]) {
      throw new Error('非 EasyMD 迁移密钥，无法解密');
    }
  }

  const saltStart = ENVELOPE_MAGIC.length;
  const ivStart = saltStart + SALT_BYTES;
  const cipherStart = ivStart + IV_BYTES;

  const salt = envelope.slice(saltStart, ivStart);
  const iv = envelope.slice(ivStart, cipherStart);
  const cipherBytes = envelope.slice(cipherStart);

  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const aesKey = await deriveEnvelopeKey(salt);

  let decrypted: ArrayBuffer;
  try {
    decrypted = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: encoder.encode(GCM_AAD),
      },
      aesKey,
      cipherBytes
    );
  } catch {
    throw new Error('密钥校验失败或已损坏，无法解密');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(new TextDecoder().decode(decrypted));
  } catch {
    throw new Error('密钥数据解析失败');
  }

  if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
    throw new Error('不支持的密钥版本');
  }

  if (summarizeMigrationPayload(parsed).length === 0) {
    throw new Error('密钥中未包含有效配置');
  }

  return parsed as CredentialMigrationPayload;
}

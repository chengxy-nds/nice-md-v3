export type CloudProviderCategory = 'database' | 'repository' | 'storage';

export type CloudProviderId =
  | 'tidb'
  | 'neon'
  | 'github'
  | 'oss'
  | 'cos'
  | 'qiniu'
  | 'upyun'
  | 'obs'
  | 's3';

export type ImageHostProviderId =
  | 'aliyun-oss'
  | 'tencent-cos'
  | 'qiniu-kodo'
  | 'upyun-uss'
  | 'huawei-obs'
  | 'github'
  | 'custom-s3';

export interface CloudFieldOption {
  value: string;
  label: string;
}

export interface CloudFieldSchema {
  key: string;
  label: string;
  type: 'text' | 'secret' | 'url' | 'select';
  required?: boolean;
  fullWidth?: boolean;
  placeholder?: string;
  options?: CloudFieldOption[];
}

export interface CloudProviderMeta {
  id: CloudProviderId;
  name: string;
  shortLabel: string;
  subtitle: string;
  category: CloudProviderCategory;
  targetLabel: string;
  secureId: string;
  imageHostId?: ImageHostProviderId;
  defaultBasePath?: string;
  helperText: string;
  autoDesc: string;
  activeDesc: string;
  pushDesc: string;
  pullDesc: string;
  fields: CloudFieldSchema[];
}

export interface CloudProviderGroup {
  id: CloudProviderCategory;
  label: string;
  providerIds: CloudProviderId[];
}

export const QINIU_REGION_OPTIONS: CloudFieldOption[] = [
  { value: 'z0', label: '华东-浙江 (z0)' },
  { value: 'z1', label: '华北-河北 (z1)' },
  { value: 'z2', label: '华南-广东 (z2)' },
  { value: 'na0', label: '北美-洛杉矶 (na0)' },
  { value: 'as0', label: '亚太-新加坡 (as0)' },
];

export const CLOUD_SYNC_PROVIDER_GROUPS: CloudProviderGroup[] = [
  { id: 'database', label: '数据库', providerIds: ['tidb', 'neon'] },
  { id: 'repository', label: '代码仓库', providerIds: ['github'] },
  { id: 'storage', label: '对象存储', providerIds: ['oss', 'cos', 'qiniu', 'upyun', 'obs', 's3'] },
];

export const CLOUD_SYNC_PROVIDERS: Record<CloudProviderId, CloudProviderMeta> = {
  tidb: {
    id: 'tidb',
    name: 'TiDB Cloud',
    shortLabel: 'TiDB',
    subtitle: 'MySQL',
    category: 'database',
    targetLabel: 'TiDB 云端',
    secureId: 'tidb',
    helperText: '从 TiDB Cloud 控制台复制连接串，仅保存在当前设备。',
    autoDesc: '停止编辑约 2 秒后同步到数据库。',
    activeDesc: '文档、分组、历史与主题会自动同步。',
    pushDesc: '本地数据全量覆盖到云端。',
    pullDesc: '从云端拉取并还原到本地。',
    fields: [
      {
        key: 'connectionString',
        label: '数据库连接地址',
        type: 'text',
        required: true,
        fullWidth: true,
        placeholder: 'mysql://user:password@gateway01.region.prod.aws.tidbcloud.com:4000/test',
      },
    ],
  },
  neon: {
    id: 'neon',
    name: 'Neon',
    shortLabel: 'Neon',
    subtitle: 'PostgreSQL',
    category: 'database',
    targetLabel: 'Neon 云端',
    secureId: 'neon',
    helperText: '从 Neon 控制台复制 PostgreSQL 连接串；浏览器直连，仅保存在当前设备。',
    autoDesc: '停止编辑约 2 秒后同步到数据库。',
    activeDesc: '文档、分组、历史与主题会自动同步。',
    pushDesc: '本地数据全量覆盖到云端。',
    pullDesc: '从云端拉取并还原到本地。',
    fields: [
      {
        key: 'connectionString',
        label: '数据库连接地址',
        type: 'text',
        required: true,
        fullWidth: true,
        placeholder: 'postgresql://user:password@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require',
      },
    ],
  },
  github: {
    id: 'github',
    name: 'GitHub',
    shortLabel: 'GitHub',
    subtitle: '代码仓库',
    category: 'repository',
    targetLabel: 'GitHub 仓库',
    secureId: 'github',
    imageHostId: 'github',
    defaultBasePath: 'notes',
    helperText: '文档按分组目录以可读 .md 文件提交到仓库；Token 需具备 Contents 读写权限。',
    autoDesc: '停止编辑约 20 秒后合并提交到仓库。',
    activeDesc: '文档与分组会同步到 GitHub 仓库。',
    pushDesc: '本地文档与分组全量推送到仓库。',
    pullDesc: '从 GitHub 仓库拉取并还原。',
    fields: [
      {
        key: 'token',
        label: 'GitHub Token (PAT)',
        type: 'secret',
        required: true,
        fullWidth: true,
        placeholder: 'github_pat_... 或 ghp_...',
      },
      {
        key: 'owner',
        label: '仓库拥有者',
        type: 'text',
        required: true,
        placeholder: '用户名或组织名',
      },
      {
        key: 'repo',
        label: '仓库名称',
        type: 'text',
        required: true,
        placeholder: '如 my-notes',
      },
      {
        key: 'branch',
        label: '分支名称',
        type: 'text',
        required: false,
        placeholder: '留空使用默认分支',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        placeholder: '如 notes，留空为根目录',
      },
    ],
  },
  oss: {
    id: 'oss',
    name: '阿里云 OSS',
    shortLabel: 'OSS',
    subtitle: '对象存储',
    category: 'storage',
    targetLabel: '阿里云 OSS',
    secureId: 'oss_sync',
    imageHostId: 'aliyun-oss',
    defaultBasePath: 'easymd-sync',
    helperText: '密钥加密保存在本地；请在 OSS 跨域规则中允许 GET、POST、PUT、OPTIONS。',
    autoDesc: '停止编辑约 2 秒后同步到 OSS 存储桶。',
    activeDesc: '工作区快照会自动同步到阿里云 OSS。',
    pushDesc: '本地数据全量备份到 OSS 存储桶。',
    pullDesc: '从阿里云 OSS 拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: 'Bucket 名称',
        type: 'text',
        required: true,
        placeholder: '如 my-markdown-bucket',
      },
      {
        key: 'endPoint',
        label: '地域节点 (Endpoint)',
        type: 'text',
        required: true,
        placeholder: '如 oss-cn-hangzhou.aliyuncs.com',
      },
      {
        key: 'accessKey',
        label: 'AccessKey ID',
        type: 'text',
        required: true,
        placeholder: '阿里云 AccessKey ID',
      },
      {
        key: 'secretKey',
        label: 'AccessKey Secret',
        type: 'secret',
        required: true,
        placeholder: '阿里云 AccessKey Secret',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        fullWidth: true,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
  cos: {
    id: 'cos',
    name: '腾讯云 COS',
    shortLabel: 'COS',
    subtitle: '对象存储',
    category: 'storage',
    targetLabel: '腾讯云 COS',
    secureId: 'cos_sync',
    imageHostId: 'tencent-cos',
    defaultBasePath: 'easymd-sync',
    helperText: 'Bucket 需含 APPID（bucket-appid）；请在 COS 跨域设置中允许 GET、PUT、OPTIONS。',
    autoDesc: '停止编辑约 2 秒后同步到 COS 存储桶。',
    activeDesc: '工作区快照会自动同步到腾讯云 COS。',
    pushDesc: '本地数据全量备份到 COS 存储桶。',
    pullDesc: '从腾讯云 COS 拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: 'Bucket 名称',
        type: 'text',
        required: true,
        placeholder: '如 bucket-1250000000',
      },
      {
        key: 'region',
        label: '所属地域 (Region)',
        type: 'text',
        required: true,
        placeholder: '如 ap-shanghai',
      },
      {
        key: 'secretId',
        label: 'SecretId',
        type: 'text',
        required: true,
        placeholder: '腾讯云 SecretId',
      },
      {
        key: 'secretKey',
        label: 'SecretKey',
        type: 'secret',
        required: true,
        placeholder: '腾讯云 SecretKey',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        fullWidth: true,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
  qiniu: {
    id: 'qiniu',
    name: '七牛云 Kodo',
    shortLabel: '七牛云',
    subtitle: '对象存储',
    category: 'storage',
    targetLabel: '七牛云 Kodo',
    secureId: 'qiniu_sync',
    imageHostId: 'qiniu-kodo',
    defaultBasePath: 'easymd-sync',
    helperText: '需绑定访问域名并允许当前站点跨域请求，支持私有/公开空间读取。',
    autoDesc: '停止编辑约 2 秒后同步到七牛云空间。',
    activeDesc: '工作区快照会自动同步到七牛云 Kodo。',
    pushDesc: '本地数据全量备份到七牛云空间。',
    pullDesc: '从七牛云 Kodo 拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: '空间名称 (Bucket)',
        type: 'text',
        required: true,
        placeholder: '七牛云空间名称',
      },
      {
        key: 'region',
        label: '存储区域',
        type: 'select',
        required: true,
        options: QINIU_REGION_OPTIONS,
      },
      {
        key: 'accessKey',
        label: 'AccessKey',
        type: 'text',
        required: true,
        placeholder: '七牛云 AccessKey',
      },
      {
        key: 'secretKey',
        label: 'SecretKey',
        type: 'secret',
        required: true,
        placeholder: '七牛云 SecretKey',
      },
      {
        key: 'domain',
        label: '访问域名',
        type: 'url',
        required: true,
        placeholder: 'https://cdn.example.com',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
  upyun: {
    id: 'upyun',
    name: '又拍云 USS',
    shortLabel: '又拍云',
    subtitle: '对象存储',
    category: 'storage',
    targetLabel: '又拍云 USS',
    secureId: 'upyun_sync',
    imageHostId: 'upyun-uss',
    defaultBasePath: 'easymd-sync',
    helperText: '使用操作员凭据写入并经绑定域名读取；请在服务与域名中允许跨域访问。',
    autoDesc: '停止编辑约 2 秒后同步到又拍云服务。',
    activeDesc: '工作区快照会自动同步到又拍云 USS。',
    pushDesc: '本地数据全量备份到又拍云服务。',
    pullDesc: '从又拍云 USS 拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: '服务名称',
        type: 'text',
        required: true,
        placeholder: '又拍云存储服务名称',
      },
      {
        key: 'domain',
        label: '绑定域名',
        type: 'url',
        required: true,
        placeholder: 'https://files.example.com',
      },
      {
        key: 'operator',
        label: '操作员',
        type: 'text',
        required: true,
        placeholder: '操作员账号',
      },
      {
        key: 'password',
        label: '操作员密码',
        type: 'secret',
        required: true,
        placeholder: '操作员密码',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        fullWidth: true,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
  obs: {
    id: 'obs',
    name: '华为云 OBS',
    shortLabel: '华为 OBS',
    subtitle: '对象存储',
    category: 'storage',
    targetLabel: '华为云 OBS',
    secureId: 'obs_sync',
    imageHostId: 'huawei-obs',
    defaultBasePath: 'easymd-sync',
    helperText: '请在 OBS 桶跨域规则中允许 GET、POST、PUT、OPTIONS 方法。',
    autoDesc: '停止编辑约 2 秒后同步到 OBS 桶。',
    activeDesc: '工作区快照会自动同步到华为云 OBS。',
    pushDesc: '本地数据全量备份到 OBS 桶。',
    pullDesc: '从华为云 OBS 拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: '桶名称',
        type: 'text',
        required: true,
        placeholder: '华为云 OBS 桶名称',
      },
      {
        key: 'endPoint',
        label: '地域节点 (Endpoint)',
        type: 'text',
        required: true,
        placeholder: 'obs.cn-north-4.myhuaweicloud.com',
      },
      {
        key: 'accessKey',
        label: 'Access Key ID',
        type: 'text',
        required: true,
        placeholder: '华为云 Access Key ID',
      },
      {
        key: 'secretKey',
        label: 'Secret Access Key',
        type: 'secret',
        required: true,
        placeholder: '华为云 Secret Access Key',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        fullWidth: true,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
  s3: {
    id: 's3',
    name: '兼容 S3',
    shortLabel: 'S3',
    subtitle: 'R2 / MinIO / S3',
    category: 'storage',
    targetLabel: 'S3 存储桶',
    secureId: 's3_sync',
    imageHostId: 'custom-s3',
    defaultBasePath: 'easymd-sync',
    helperText: '支持 AWS S3、Cloudflare R2、MinIO 等；请在桶中允许 GET、PUT、OPTIONS 跨域。',
    autoDesc: '停止编辑约 2 秒后同步到 S3 存储桶。',
    activeDesc: '工作区快照会自动同步到兼容 S3 存储桶。',
    pushDesc: '本地数据全量备份到 S3 存储桶。',
    pullDesc: '从 S3 存储桶拉取并还原数据。',
    fields: [
      {
        key: 'bucketName',
        label: 'Bucket 名称',
        type: 'text',
        required: true,
        placeholder: 'Bucket 名称',
      },
      {
        key: 'endPoint',
        label: 'S3 Endpoint',
        type: 'url',
        required: true,
        placeholder: 'https://s3.example.com',
      },
      {
        key: 'accessKey',
        label: 'Access Key ID',
        type: 'text',
        required: true,
        placeholder: 'Access Key ID',
      },
      {
        key: 'secretKey',
        label: 'Secret Access Key',
        type: 'secret',
        required: true,
        placeholder: 'Secret Access Key',
      },
      {
        key: 'region',
        label: 'Region',
        type: 'text',
        required: false,
        placeholder: '默认 us-east-1',
      },
      {
        key: 'basePath',
        label: '同步目录',
        type: 'text',
        required: false,
        placeholder: '默认 easymd-sync',
      },
    ],
  },
};

export const ALL_CLOUD_PROVIDER_IDS: CloudProviderId[] = [
  'tidb',
  'neon',
  'github',
  'oss',
  'cos',
  'qiniu',
  'upyun',
  'obs',
  's3',
];

export const OBJECT_STORAGE_SYNC_PROVIDER_IDS: CloudProviderId[] = [
  'cos',
  'qiniu',
  'upyun',
  'obs',
  's3',
];

export interface CloudValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  missingLabels: string[];
  firstErrorKey: string | null;
  summaryMessage: string;
}

function isValidHostOrUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed) || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateCloudField(
  providerId: CloudProviderId,
  field: CloudFieldSchema,
  rawValue: unknown
): string {
  const value = String(rawValue ?? '').trim();
  if (field.required && !value) {
    return field.type === 'select' ? `请选择${field.label}` : `请填写${field.label}`;
  }
  if (!value) return '';

  if (providerId === 'tidb' && field.key === 'connectionString') {
    if (!/^mysql2?:\/\/.+/i.test(value)) {
      return '连接地址需以 mysql:// 开头';
    }
  } else if (providerId === 'neon' && field.key === 'connectionString') {
    if (!/^postgres(?:ql)?:\/\/.+/i.test(value)) {
      return '连接地址需以 postgres:// 或 postgresql:// 开头';
    }
  } else if (providerId === 's3' && field.key === 'endPoint') {
    if (!isValidHttpUrl(value)) {
      return 'S3 Endpoint 需以 http:// 或 https:// 开头';
    }
  } else if ((providerId === 'qiniu' || providerId === 'upyun') && field.key === 'domain') {
    if (!isValidHostOrUrl(value)) {
      return '请输入有效的访问域名';
    }
  } else if ((providerId === 'oss' || providerId === 'obs') && field.key === 'endPoint') {
    if (!isValidHostOrUrl(value)) {
      return '请输入有效的 Endpoint 域名';
    }
  }

  return '';
}

export function validateCloudProviderConfig(
  providerId: CloudProviderId,
  config: Record<string, unknown> | null | undefined
): CloudValidationResult {
  const meta = CLOUD_SYNC_PROVIDERS[providerId];
  if (!meta) {
    return {
      valid: false,
      errors: {},
      missingLabels: [],
      firstErrorKey: null,
      summaryMessage: '不支持的同步渠道',
    };
  }

  const cfg = config || {};
  const errors: Record<string, string> = {};
  const missingLabels: string[] = [];
  let firstErrorKey: string | null = null;

  for (const field of meta.fields) {
    const err = validateCloudField(providerId, field, cfg[field.key]);
    if (err) {
      errors[field.key] = err;
      if (!firstErrorKey) firstErrorKey = field.key;
      if (field.required && !String(cfg[field.key] ?? '').trim()) {
        missingLabels.push(field.label);
      }
    }
  }

  const valid = Object.keys(errors).length === 0;
  let summaryMessage = '';
  if (!valid) {
    if (missingLabels.length > 0) {
      summaryMessage = `请先填写必填项：${missingLabels.join('、')}`;
    } else if (firstErrorKey) {
      summaryMessage = errors[firstErrorKey];
    }
  }

  return {
    valid,
    errors,
    missingLabels,
    firstErrorKey,
    summaryMessage,
  };
}

export function hasCloudProviderRequiredFields(
  providerId: CloudProviderId,
  config: Record<string, unknown> | null | undefined
): boolean {
  return validateCloudProviderConfig(providerId, config).valid;
}

export function hasAnyCloudProviderInput(
  providerId: CloudProviderId,
  config: Record<string, unknown> | null | undefined
): boolean {
  const meta = CLOUD_SYNC_PROVIDERS[providerId];
  if (!meta || !config) return false;
  return meta.fields.some((field) => {
    if (field.key === 'basePath' || field.key === 'region') {
      // Ignore default values for optional basePath / select defaults
      const raw = String(config[field.key] ?? '').trim();
      if (field.key === 'basePath' && (raw === '' || raw === (meta.defaultBasePath || ''))) return false;
      if (field.key === 'region' && (providerId === 'qiniu' || providerId === 's3')) return false;
    }
    return Boolean(String(config[field.key] ?? '').trim());
  });
}

function readImageHostSource(
  storageConfig: Record<string, any> | null | undefined,
  imageHostId: ImageHostProviderId
): Record<string, any> {
  const cfg = storageConfig || {};
  const part = cfg.providers?.[imageHostId] || {};
  if (imageHostId === 'aliyun-oss') {
    return {
      accessKey: String(part.accessKey || cfg.accessKey || '').trim(),
      secretKey: String(part.secretKey || cfg.secretKey || '').trim(),
      bucketName: String(part.bucketName || cfg.bucketName || '').trim(),
      endPoint: String(part.endPoint || cfg.endPoint || '').trim(),
    };
  }
  return { ...part };
}

const IMAGE_HOST_REUSE_KEYS: Partial<Record<CloudProviderId, string[]>> = {
  github: ['token', 'owner', 'repo', 'branch'],
  oss: ['bucketName', 'endPoint', 'accessKey', 'secretKey'],
  cos: ['bucketName', 'region', 'secretId', 'secretKey'],
  qiniu: ['bucketName', 'region', 'accessKey', 'secretKey', 'domain'],
  upyun: ['bucketName', 'domain', 'operator', 'password'],
  obs: ['bucketName', 'endPoint', 'accessKey', 'secretKey'],
  s3: ['bucketName', 'endPoint', 'accessKey', 'secretKey', 'region'],
};

export function hasReusableImageHostConfig(
  storageConfig: Record<string, any> | null | undefined,
  providerId: CloudProviderId
): { supported: boolean; available: boolean; complete: boolean } {
  const meta = CLOUD_SYNC_PROVIDERS[providerId];
  if (!meta?.imageHostId) {
    return { supported: false, available: false, complete: false };
  }
  const source = readImageHostSource(storageConfig, meta.imageHostId);
  const keys = IMAGE_HOST_REUSE_KEYS[providerId] || [];
  const checkKeys = keys.filter((k) => {
    // qiniu/s3 default region alone should not count as configured
    if (k === 'region' && (providerId === 'qiniu' || providerId === 's3')) return false;
    return true;
  });
  const available = checkKeys.some((k) => Boolean(String(source[k] ?? '').trim()));
  const requiredKeys = meta.fields.filter((f) => f.required).map((f) => f.key);
  const complete = requiredKeys.every((k) => Boolean(String(source[k] ?? '').trim()));
  return { supported: true, available, complete };
}

export function mapImageHostToCloudConfig(
  storageConfig: Record<string, any> | null | undefined,
  providerId: CloudProviderId,
  currentCloudConfig: Record<string, any> = {}
): { patched: Record<string, any>; copiedCount: number; complete: boolean } {
  const meta = CLOUD_SYNC_PROVIDERS[providerId];
  if (!meta?.imageHostId) {
    return { patched: { ...currentCloudConfig }, copiedCount: 0, complete: false };
  }

  const source = readImageHostSource(storageConfig, meta.imageHostId);
  const keys = IMAGE_HOST_REUSE_KEYS[providerId] || [];
  const patched: Record<string, any> = { ...currentCloudConfig };
  let copiedCount = 0;

  for (const key of keys) {
    const val = String(source[key] ?? '').trim();
    if (val) {
      patched[key] = val;
      if (!(key === 'region' && (providerId === 'qiniu' || providerId === 's3'))) {
        copiedCount += 1;
      }
    }
  }

  if (meta.defaultBasePath && !String(patched.basePath || '').trim()) {
    patched.basePath = meta.defaultBasePath;
  }

  const complete = validateCloudProviderConfig(providerId, patched).valid;
  return { patched, copiedCount, complete };
}

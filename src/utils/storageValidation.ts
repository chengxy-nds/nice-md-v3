export interface StorageFieldOption {
  value: string;
  label: string;
}

export interface StorageFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'secret' | 'url' | 'select';
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: StorageFieldOption[];
}

export interface StorageProviderMeta {
  id: string;
  name: string;
  subtitle: string;
}

export interface StorageValidationResult {
  valid: boolean;
  providerId: string;
  providerName: string;
  missingKeys: string[];
  missingLabels: string[];
  fieldErrors: Record<string, string>;
  firstErrorKey: string;
  summaryMessage: string;
}

export const STORAGE_PROVIDERS: StorageProviderMeta[] = [
  { id: 'aliyun-oss', name: '阿里云 OSS', subtitle: '对象存储' },
  { id: 'tencent-cos', name: '腾讯云 COS', subtitle: '对象存储' },
  { id: 'qiniu-kodo', name: '七牛云 Kodo', subtitle: '对象存储' },
  { id: 'upyun-uss', name: '又拍云 USS', subtitle: '云存储' },
  { id: 'huawei-obs', name: '华为云 OBS', subtitle: '对象存储' },
  { id: 'github', name: 'GitHub', subtitle: '代码仓库' },
  { id: 'custom-s3', name: '兼容 S3 的存储', subtitle: 'S3 API' },
];

export const STORAGE_FIELD_DEFINITIONS: Record<string, StorageFieldDefinition[]> = {
  'aliyun-oss': [
    { key: 'accessKey', label: 'AccessKey ID', type: 'text', required: true, placeholder: '输入 AccessKey ID' },
    { key: 'secretKey', label: 'AccessKey Secret', type: 'secret', required: true, placeholder: '输入 AccessKey Secret' },
    { key: 'bucketName', label: 'Bucket 名称', type: 'text', required: true, placeholder: '例如：my-image-bucket' },
    { key: 'endPoint', label: '地域节点 Endpoint', type: 'text', required: true, placeholder: 'oss-cn-hangzhou.aliyuncs.com' },
    { key: 'domain', label: '访问域名', type: 'url', placeholder: 'Bucket 域名或 CDN 域名', help: '留空时使用 Bucket 默认访问域名' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
  'tencent-cos': [
    { key: 'secretId', label: 'SecretId', type: 'text', required: true, placeholder: '输入 SecretId' },
    { key: 'secretKey', label: 'SecretKey', type: 'secret', required: true, placeholder: '输入 SecretKey' },
    { key: 'bucketName', label: '存储桶名称', type: 'text', required: true, placeholder: 'bucket-appid' },
    { key: 'region', label: '存储桶地域', type: 'text', required: true, placeholder: '例如：ap-shanghai' },
    { key: 'domain', label: '访问域名', type: 'url', placeholder: 'COS 默认域名或 CDN 域名' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
  'qiniu-kodo': [
    { key: 'accessKey', label: 'AccessKey', type: 'text', required: true, placeholder: '输入 AccessKey' },
    { key: 'secretKey', label: 'SecretKey', type: 'secret', required: true, placeholder: '输入 SecretKey' },
    { key: 'bucketName', label: '空间名称', type: 'text', required: true, placeholder: '七牛云存储空间名称' },
    {
      key: 'region',
      label: '存储区域',
      type: 'select',
      required: true,
      options: [
        { value: 'z0', label: '华东（z0）' },
        { value: 'z1', label: '华北（z1）' },
        { value: 'z2', label: '华南（z2）' },
        { value: 'na0', label: '北美（na0）' },
        { value: 'as0', label: '东南亚（as0）' },
      ],
    },
    { key: 'domain', label: '绑定域名', type: 'url', required: true, placeholder: 'https://image.example.com' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
  'upyun-uss': [
    { key: 'operator', label: '操作员', type: 'text', required: true, placeholder: '输入又拍云操作员名称' },
    { key: 'password', label: '操作员密码', type: 'secret', required: true, placeholder: '输入操作员密码' },
    { key: 'bucketName', label: '服务名称', type: 'text', required: true, placeholder: '又拍云存储服务名称' },
    { key: 'domain', label: '绑定域名', type: 'url', required: true, placeholder: 'https://image.example.com' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
  'huawei-obs': [
    { key: 'accessKey', label: 'Access Key ID', type: 'text', required: true, placeholder: '输入 Access Key ID' },
    { key: 'secretKey', label: 'Secret Access Key', type: 'secret', required: true, placeholder: '输入 Secret Access Key' },
    { key: 'bucketName', label: '桶名称', type: 'text', required: true, placeholder: '华为云 OBS 桶名称' },
    { key: 'endPoint', label: 'Endpoint', type: 'text', required: true, placeholder: 'obs.cn-north-4.myhuaweicloud.com' },
    { key: 'domain', label: '访问域名', type: 'url', placeholder: 'OBS 默认域名或 CDN 域名' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
  github: [
    { key: 'token', label: 'Fine-grained Token', type: 'secret', required: true, placeholder: '输入仓库内容写入权限的 Token' },
    { key: 'owner', label: '仓库所有者', type: 'text', required: true, placeholder: '用户名或组织名' },
    { key: 'repo', label: '仓库名称', type: 'text', required: true, placeholder: '公开仓库名称' },
    { key: 'branch', label: '分支', type: 'text', placeholder: '留空使用默认分支' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
    { key: 'domain', label: '图片访问域名', type: 'url', placeholder: '留空使用 GitHub 文件地址' },
  ],
  'custom-s3': [
    { key: 'accessKey', label: 'Access Key ID', type: 'text', required: true, placeholder: '输入 Access Key ID' },
    { key: 'secretKey', label: 'Secret Access Key', type: 'secret', required: true, placeholder: '输入 Secret Access Key' },
    { key: 'bucketName', label: 'Bucket 名称', type: 'text', required: true, placeholder: '输入 Bucket 名称' },
    { key: 'endPoint', label: 'S3 Endpoint', type: 'url', required: true, placeholder: 'https://s3.example.com' },
    { key: 'region', label: 'Region', type: 'text', placeholder: '默认 us-east-1' },
    { key: 'domain', label: '公开访问域名', type: 'url', placeholder: 'CDN 或 Bucket 公开域名' },
    { key: 'basePath', label: '存储路径', type: 'text', placeholder: '例如：images/articles' },
  ],
};

export function getStorageProviderMeta(platform: string | null | undefined): StorageProviderMeta {
  const id = platform || 'aliyun-oss';
  return STORAGE_PROVIDERS.find((provider) => provider.id === id) || STORAGE_PROVIDERS[0];
}

export function getStorageFieldDefinitions(platform: string | null | undefined): StorageFieldDefinition[] {
  const id = platform || 'aliyun-oss';
  return STORAGE_FIELD_DEFINITIONS[id] || STORAGE_FIELD_DEFINITIONS['aliyun-oss'];
}

export function validateStorageField(field: StorageFieldDefinition, value: unknown): string {
  if (!field.required) return '';
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return field.type === 'select' ? `请选择${field.label}` : `请填写${field.label}`;
  }
  return '';
}

/**
 * Validates all required form fields for an image storage provider before testing connection.
 * Never bypasses validation with hidden server defaults so empty Aliyun OSS or other provider
 * forms always produce explicit, actionable missing-field feedback.
 */
export function validateStorageProviderConfig(
  platform: string | null | undefined,
  providerConfig: Record<string, unknown> | null | undefined,
): StorageValidationResult {
  const meta = getStorageProviderMeta(platform);
  const fields = getStorageFieldDefinitions(meta.id);
  const cfg = providerConfig || {};

  const missingKeys: string[] = [];
  const missingLabels: string[] = [];
  const fieldErrors: Record<string, string> = {};

  for (const field of fields) {
    const error = validateStorageField(field, cfg[field.key]);
    if (error) {
      missingKeys.push(field.key);
      missingLabels.push(field.label);
      fieldErrors[field.key] = error;
    }
  }

  const valid = missingKeys.length === 0;
  const firstErrorKey = missingKeys[0] || '';
  const summaryMessage = valid
    ? ''
    : `请先填写 ${meta.name} 必填信息：${missingLabels.join('、')}`;

  return {
    valid,
    providerId: meta.id,
    providerName: meta.name,
    missingKeys,
    missingLabels,
    fieldErrors,
    firstErrorKey,
    summaryMessage,
  };
}

/**
 * Maps SettingsModal top-level tab IDs to the 0..2 mobile segmented glider index.
 * Returns -1 for tabs outside the 3-item mobile segmented bar (e.g., publishing platforms).
 */
export function getSettingsTabGliderIndex(activeTab: string | null | undefined): number {
  if (activeTab === 'general') return 0;
  if (activeTab === 'storage') return 1;
  if (activeTab === 'cloud' || activeTab === 'neon') return 2;
  if (activeTab === 'ai-detect') return 3;
  if (activeTab === 'credentials') return 4;
  return -1;
}

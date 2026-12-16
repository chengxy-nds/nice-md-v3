import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_PROVIDERS,
  STORAGE_FIELD_DEFINITIONS,
  validateStorageField,
  validateStorageProviderConfig,
  getSettingsTabGliderIndex,
} from './storageValidation';

test('aliyun-oss with empty fields fails validation and lists all 4 required fields', () => {
  const result = validateStorageProviderConfig('aliyun-oss', {
    accessKey: '',
    secretKey: '   ',
    bucketName: '',
    endPoint: '',
  });
  assert.equal(result.valid, false);
  assert.equal(result.providerId, 'aliyun-oss');
  assert.deepEqual(result.missingKeys, ['accessKey', 'secretKey', 'bucketName', 'endPoint']);
  assert.deepEqual(result.missingLabels, [
    'AccessKey ID',
    'AccessKey Secret',
    'Bucket 名称',
    '地域节点 Endpoint',
  ]);
  assert.equal(result.firstErrorKey, 'accessKey');
  assert.match(result.summaryMessage, /请先填写 阿里云 OSS 必填信息/);
  assert.match(result.summaryMessage, /AccessKey ID/);
  assert.match(result.summaryMessage, /地域节点 Endpoint/);
});

test('aliyun-oss with partial fields reports only the remaining missing fields', () => {
  const result = validateStorageProviderConfig('aliyun-oss', {
    accessKey: 'LTAI_test',
    secretKey: 'secret_test',
    bucketName: '',
    endPoint: '  ',
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.missingKeys, ['bucketName', 'endPoint']);
  assert.equal(result.firstErrorKey, 'bucketName');
  assert.equal(result.fieldErrors.accessKey, undefined);
  assert.equal(result.fieldErrors.bucketName, '请填写Bucket 名称');
  assert.equal(result.fieldErrors.endPoint, '请填写地域节点 Endpoint');
});

test('aliyun-oss with all required fields filled passes validation even without optional domain/basePath', () => {
  const result = validateStorageProviderConfig('aliyun-oss', {
    accessKey: 'LTAI_test',
    secretKey: 'secret_test',
    bucketName: 'my-bucket',
    endPoint: 'oss-cn-hangzhou.aliyuncs.com',
    domain: '',
    basePath: '',
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.missingKeys, []);
  assert.equal(result.summaryMessage, '');
});

test('every other storage provider fails with clear missing fields when empty', () => {
  const expectedRequired: Record<string, string[]> = {
    'tencent-cos': ['secretId', 'secretKey', 'bucketName', 'region'],
    'qiniu-kodo': ['accessKey', 'secretKey', 'bucketName', 'region', 'domain'],
    'upyun-uss': ['operator', 'password', 'bucketName', 'domain'],
    'huawei-obs': ['accessKey', 'secretKey', 'bucketName', 'endPoint'],
    github: ['token', 'owner', 'repo'],
    'custom-s3': ['accessKey', 'secretKey', 'bucketName', 'endPoint'],
  };

  for (const provider of STORAGE_PROVIDERS) {
    if (provider.id === 'aliyun-oss') continue;
    const result = validateStorageProviderConfig(provider.id, {});
    assert.equal(result.valid, false, `${provider.id} must fail when empty`);
    assert.deepEqual(result.missingKeys, expectedRequired[provider.id]);
    assert.ok(result.summaryMessage.includes(provider.name));
    assert.equal(result.firstErrorKey, expectedRequired[provider.id][0]);
  }
});

test('qiniu-kodo with default region z0 still reports remaining 4 empty required fields', () => {
  const result = validateStorageProviderConfig('qiniu-kodo', { region: 'z0' });
  assert.equal(result.valid, false);
  assert.deepEqual(result.missingKeys, ['accessKey', 'secretKey', 'bucketName', 'domain']);
});

test('validateStorageField handles optional vs required text and select fields', () => {
  const qiniuFields = STORAGE_FIELD_DEFINITIONS['qiniu-kodo'];
  const regionField = qiniuFields.find((f) => f.key === 'region')!;
  const basePathField = qiniuFields.find((f) => f.key === 'basePath')!;
  assert.equal(validateStorageField(regionField, ''), '请选择存储区域');
  assert.equal(validateStorageField(regionField, 'z0'), '');
  assert.equal(validateStorageField(basePathField, ''), '');
});

test('getSettingsTabGliderIndex maps top-level tabs accurately', () => {
  assert.equal(getSettingsTabGliderIndex('general'), 0);
  assert.equal(getSettingsTabGliderIndex('storage'), 1);
  assert.equal(getSettingsTabGliderIndex('cloud'), 2);
  assert.equal(getSettingsTabGliderIndex('neon'), 2);
  assert.equal(getSettingsTabGliderIndex('ai-detect'), 3);
  assert.equal(getSettingsTabGliderIndex('wechat'), -1);
  assert.equal(getSettingsTabGliderIndex(null), -1);
});

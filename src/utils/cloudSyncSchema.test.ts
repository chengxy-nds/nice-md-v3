import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CLOUD_PROVIDER_IDS,
  CLOUD_SYNC_PROVIDER_GROUPS,
  CLOUD_SYNC_PROVIDERS,
  hasReusableImageHostConfig,
  mapImageHostToCloudConfig,
  validateCloudProviderConfig,
} from './cloudSyncSchema';

test('all 9 providers are grouped cleanly with zero omissions', () => {
  const groupedIds = CLOUD_SYNC_PROVIDER_GROUPS.flatMap((g) => g.providerIds);
  assert.deepEqual(groupedIds, ALL_CLOUD_PROVIDER_IDS);
  assert.equal(ALL_CLOUD_PROVIDER_IDS.length, 9);
  for (const id of ALL_CLOUD_PROVIDER_IDS) {
    assert.ok(CLOUD_SYNC_PROVIDERS[id], `missing provider meta for ${id}`);
  }
});

test('validateCloudProviderConfig flags all missing required fields and keeps optional fields optional', () => {
  const ossEmpty = validateCloudProviderConfig('oss', {});
  assert.equal(ossEmpty.valid, false);
  assert.deepEqual(Object.keys(ossEmpty.errors).sort(), ['accessKey', 'bucketName', 'endPoint', 'secretKey']);
  assert.equal(ossEmpty.firstErrorKey, 'bucketName');
  assert.match(ossEmpty.summaryMessage, /Bucket 名称/);

  const ossValid = validateCloudProviderConfig('oss', {
    bucketName: 'my-bucket',
    endPoint: 'oss-cn-hangzhou.aliyuncs.com',
    accessKey: 'LTAI123',
    secretKey: 'secret123',
    basePath: '',
  });
  assert.equal(ossValid.valid, true);
  assert.deepEqual(ossValid.errors, {});

  const cosEmpty = validateCloudProviderConfig('cos', {});
  assert.equal(cosEmpty.valid, false);
  assert.deepEqual(Object.keys(cosEmpty.errors).sort(), ['bucketName', 'region', 'secretId', 'secretKey']);

  const qiniuEmpty = validateCloudProviderConfig('qiniu', { region: 'z0' });
  assert.equal(qiniuEmpty.valid, false);
  assert.deepEqual(Object.keys(qiniuEmpty.errors).sort(), ['accessKey', 'bucketName', 'domain', 'secretKey']);

  const upyunEmpty = validateCloudProviderConfig('upyun', {});
  assert.equal(upyunEmpty.valid, false);
  assert.deepEqual(Object.keys(upyunEmpty.errors).sort(), ['bucketName', 'domain', 'operator', 'password']);

  const obsEmpty = validateCloudProviderConfig('obs', {});
  assert.equal(obsEmpty.valid, false);
  assert.deepEqual(Object.keys(obsEmpty.errors).sort(), ['accessKey', 'bucketName', 'endPoint', 'secretKey']);

  const s3Empty = validateCloudProviderConfig('s3', {});
  assert.equal(s3Empty.valid, false);
  assert.deepEqual(Object.keys(s3Empty.errors).sort(), ['accessKey', 'bucketName', 'endPoint', 'secretKey']);
});

test('validateCloudProviderConfig enforces protocol and domain format checks', () => {
  const badTidb = validateCloudProviderConfig('tidb', { connectionString: 'https://example.com' });
  assert.equal(badTidb.valid, false);
  assert.match(badTidb.errors.connectionString, /mysql:\/\//);

  const goodTidb = validateCloudProviderConfig('tidb', { connectionString: 'mysql://u:p@host:4000/db' });
  assert.equal(goodTidb.valid, true);

  const badNeon = validateCloudProviderConfig('neon', { connectionString: 'mysql://u:p@host/db' });
  assert.equal(badNeon.valid, false);
  assert.match(badNeon.errors.connectionString, /postgres:\/\//);

  const goodNeon = validateCloudProviderConfig('neon', { connectionString: 'postgresql://u:p@ep.neon.tech/db' });
  assert.equal(goodNeon.valid, true);

  const badS3 = validateCloudProviderConfig('s3', {
    bucketName: 'docs',
    endPoint: 's3.example.com',
    accessKey: 'ak',
    secretKey: 'sk',
  });
  assert.equal(badS3.valid, false);
  assert.match(badS3.errors.endPoint, /http:\/\//);

  const goodS3 = validateCloudProviderConfig('s3', {
    bucketName: 'docs',
    endPoint: 'https://s3.example.com',
    accessKey: 'ak',
    secretKey: 'sk',
  });
  assert.equal(goodS3.valid, true);

  const badQiniuDomain = validateCloudProviderConfig('qiniu', {
    bucketName: 'docs',
    region: 'z0',
    accessKey: 'ak',
    secretKey: 'sk',
    domain: 'localhost',
  });
  assert.equal(badQiniuDomain.valid, false);
  assert.match(badQiniuDomain.errors.domain, /访问域名/);
});

test('image-host reuse works across all 7 image-host-backed channels and isolates sync basePath', () => {
  const storageConfig = {
    accessKey: 'oss-ak',
    secretKey: 'oss-sk',
    bucketName: 'oss-bucket',
    endPoint: 'oss-cn-shanghai.aliyuncs.com',
    basePath: 'images/blog',
    providers: {
      'aliyun-oss': {},
      'tencent-cos': {
        bucketName: 'notes-1250000000',
        region: 'ap-shanghai',
        secretId: 'cos-id',
        secretKey: 'cos-key',
        basePath: 'img',
      },
      'qiniu-kodo': {
        bucketName: 'qn-bucket',
        region: 'z2',
        accessKey: 'qn-ak',
        secretKey: 'qn-sk',
        domain: 'https://qn.example.com',
      },
      'upyun-uss': {
        bucketName: 'up-svc',
        domain: 'https://up.example.com',
        operator: 'op',
        password: 'pw',
      },
      'huawei-obs': {
        bucketName: 'obs-bucket',
        endPoint: 'obs.cn-north-4.myhuaweicloud.com',
        accessKey: 'obs-ak',
        secretKey: 'obs-sk',
      },
      github: {
        token: 'ghp_123',
        owner: 'alice',
        repo: 'notes',
        branch: 'main',
        basePath: 'images',
      },
      'custom-s3': {
        bucketName: 'r2-bucket',
        endPoint: 'https://r2.example.com',
        accessKey: 's3-ak',
        secretKey: 's3-sk',
        region: 'auto',
      },
    },
  };

  assert.equal(hasReusableImageHostConfig(storageConfig, 'tidb').supported, false);

  for (const id of ['oss', 'cos', 'qiniu', 'upyun', 'obs', 'github', 's3'] as const) {
    const check = hasReusableImageHostConfig(storageConfig, id);
    assert.equal(check.supported, true, id);
    assert.equal(check.available, true, id);
    assert.equal(check.complete, true, id);

    const mapped = mapImageHostToCloudConfig(storageConfig, id, {});
    assert.equal(mapped.complete, true, id);
    assert.ok(mapped.copiedCount >= 3, id);
    assert.equal(mapped.patched.basePath, id === 'github' ? 'notes' : 'easymd-sync');
  }
});

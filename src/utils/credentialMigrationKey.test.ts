import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIGRATION_KEY_PREFIX,
  buildMigrationPayload,
  summarizeMigrationPayload,
  encodeCredentialMigrationKey,
  decodeCredentialMigrationKey,
} from './credentialMigrationKey';

test('round-trips Aliyun OSS, GitHub sync, Zhuque AI, and custom platforms through encrypted key', async () => {
  const payload = buildMigrationPayload({
    storageConfig: {
      platform: 'aliyun-oss',
      accessKey: 'LTAI5tDemoKey',
      secretKey: 'super-secret-oss-key',
      bucketName: 'my-bucket',
      endPoint: 'oss-cn-hangzhou.aliyuncs.com',
      __secured: true,
      providers: {
        'aliyun-oss': {
          accessKey: 'LTAI5tDemoKey',
          secretKey: 'super-secret-oss-key',
          bucketName: 'my-bucket',
          endPoint: 'oss-cn-hangzhou.aliyuncs.com',
        },
      },
    },
    cloudProvider: 'github',
    cloudConfigs: {
      github: {
        enabled: true,
        token: 'ghp_exampleToken123',
        owner: 'alice',
        repo: 'notes',
        branch: 'main',
        __secured: true,
      },
      tidb: {
        enabled: false,
        connectionString: '',
      },
    },
    zhuqueConfig: {
      enabled: true,
      apiKey: 'zq_secret_999',
      endpoint: 'https://example.com/zhuque',
      skipCodeAndFrontMatter: true,
    },
    customPlatforms: [
      {
        id: 'custom_1',
        name: '独立博客',
        writeUrl: 'https://blog.example.com/new',
      },
    ],
  });

  assert.equal('__secured' in (payload.storage || {}), false);
  assert.equal('tidb' in (payload.cloud || {}), false);
  assert.deepEqual(summarizeMigrationPayload(payload), [
    '阿里云 OSS 图床',
    'GitHub 同步',
    '朱雀 AI 检测',
    '1 个自建分发平台',
  ]);

  const key1 = await encodeCredentialMigrationKey(payload);
  const key2 = await encodeCredentialMigrationKey(payload);
  assert.ok(key1.startsWith(MIGRATION_KEY_PREFIX));
  assert.notEqual(key1, key2, 'random salt/IV should produce distinct ciphertexts each time');
  assert.equal(key1.includes('ghp_exampleToken123'), false, 'plaintext secret must never appear in key');
  assert.equal(key1.includes('super-secret-oss-key'), false);

  // Supports pasted whitespace / newlines cleanly
  const wrapped = `${key1.slice(0, 40)}\n  ${key1.slice(40)}  \n`;
  const decoded = await decodeCredentialMigrationKey(wrapped);
  assert.equal(decoded.v, 1);
  assert.equal(decoded.cloudProvider, 'github');
  assert.equal(decoded.cloud?.github?.token, 'ghp_exampleToken123');
  assert.equal(decoded.storage?.secretKey, 'super-secret-oss-key');
  assert.equal(decoded.zhuque?.apiKey, 'zq_secret_999');
  assert.equal(decoded.customPlatforms?.[0]?.name, '独立博客');
});

test('rejects empty payload on encode and rejects tampered or foreign keys on decode', async () => {
  const empty = buildMigrationPayload({
    storageConfig: { platform: 'aliyun-oss', accessKey: '', secretKey: '' },
    cloudConfigs: { github: { token: '' } },
    zhuqueConfig: { enabled: false, apiKey: '' },
    customPlatforms: [],
  });
  assert.deepEqual(summarizeMigrationPayload(empty), []);
  await assert.rejects(() => encodeCredentialMigrationKey(empty), /暂无可导出的配置/);

  const valid = buildMigrationPayload({
    cloudProvider: 'oss',
    cloudConfigs: {
      oss: {
        enabled: true,
        accessKey: 'ak_123',
        secretKey: 'sk_456',
        bucket: 'bkt',
        endpoint: 'oss-cn-shanghai.aliyuncs.com',
      },
    },
  });
  const encoded = await encodeCredentialMigrationKey(valid);
  const lastChar = encoded[encoded.length - 1];
  const tampered = encoded.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');

  await assert.rejects(() => decodeCredentialMigrationKey(tampered), /校验失败|损坏/);
  await assert.rejects(() => decodeCredentialMigrationKey('RANDOM_FOREIGN_KEY'), /格式无效/);
  await assert.rejects(() => decodeCredentialMigrationKey(''), /请粘贴/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAvailableCloudChannels,
  clearCloudConnectionVerified,
  computeCloudConfigFingerprint,
  isCloudConnectionVerified,
  markCloudConnectionFailed,
  recordCloudConnectionVerified,
} from './cloudSyncChannels';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test('computeCloudConfigFingerprint ignores enabled/autoSync flags and whitespace', () => {
  const fp1 = computeCloudConfigFingerprint('github', {
    token: 'ghp_123',
    owner: 'alice',
    repo: 'notes',
    enabled: true,
    autoSync: false,
  });
  const fp2 = computeCloudConfigFingerprint('github', {
    token: ' ghp_123 ',
    owner: 'alice',
    repo: 'notes',
    enabled: false,
    autoSync: true,
  });
  const fp3 = computeCloudConfigFingerprint('github', {
    token: 'ghp_123',
    owner: 'alice',
    repo: 'other-repo',
    enabled: true,
  });

  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fp3);
  assert.ok(!fp1.includes('ghp_123'));
});

test('recordCloudConnectionVerified persists verified status and invalidates when config edits or test fails', () => {
  const storage = createMemoryStorage();
  const cfg = { connectionString: 'mysql://user:pass@host:4000/db', enabled: true };

  assert.equal(isCloudConnectionVerified('tidb', cfg, 0, storage), false);

  recordCloudConnectionVerified('tidb', cfg, 1700000000000, storage);
  assert.equal(isCloudConnectionVerified('tidb', cfg, 0, storage), true);

  // Editing connection details requires re-testing
  const editedCfg = { connectionString: 'mysql://user:newpass@host:4000/db', enabled: true };
  assert.equal(isCloudConnectionVerified('tidb', editedCfg, 0, storage), false);

  // Explicit test failure overrides historical sync timestamp for same config
  markCloudConnectionFailed('tidb', cfg, storage);
  assert.equal(isCloudConnectionVerified('tidb', cfg, 1700000001000, storage), false);

  // Clearing removes record cleanly
  recordCloudConnectionVerified('tidb', cfg, 1700000002000, storage);
  assert.equal(isCloudConnectionVerified('tidb', cfg, 0, storage), true);
  clearCloudConnectionVerified('tidb', storage);
  assert.equal(isCloudConnectionVerified('tidb', cfg, 0, storage), false);
});

test('buildAvailableCloudChannels includes configured channels and orders verified ones first', () => {
  const storage = createMemoryStorage();
  const now = new Date(2026, 10, 19, 15, 0, 0);
  const syncedAt = new Date(2026, 10, 19, 14, 39, 0).getTime();

  const ossCfg = { bucketName: 'bk', endPoint: 'oss-cn-hangzhou.aliyuncs.com', accessKey: 'ak', secretKey: 'sk' };
  const githubCfg = { token: 'pat', owner: 'me', repo: 'notes' };
  const tidbCfg = { connectionString: 'mysql://u:p@h:4000/d' };

  recordCloudConnectionVerified('oss', ossCfg, syncedAt, storage);

  const channels = buildAvailableCloudChannels({
    activeProvider: 'github',
    storage,
    nowDate: now,
    providers: [
      { id: 'tidb', config: tidbCfg, hasCredentials: true, enabled: false, lastSyncTime: 0 },
      { id: 'neon', config: { connectionString: '' }, hasCredentials: false, enabled: false, lastSyncTime: 0 },
      { id: 'github', config: githubCfg, hasCredentials: true, enabled: true, lastSyncTime: syncedAt },
      { id: 'oss', config: ossCfg, hasCredentials: true, enabled: false, lastSyncTime: 0 },
    ],
  });

  // Neon has no credentials so it must be excluded; GitHub (synced) and OSS (tested) appear before untested TiDB.
  assert.equal(channels.length, 3);
  assert.deepEqual(channels.map((c) => c.id), ['github', 'oss', 'tidb']);

  assert.equal(channels[0].active, true);
  assert.equal(channels[0].verified, true);
  assert.equal(channels[0].shortTime, '14:39');

  assert.equal(channels[1].active, false);
  assert.equal(channels[1].verified, true);
  assert.equal(channels[1].label, 'OSS');

  assert.equal(channels[2].verified, false);
  assert.equal(channels[2].label, 'TiDB');
});

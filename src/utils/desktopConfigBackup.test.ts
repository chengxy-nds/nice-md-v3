import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPersistedConfigKey,
  collectPersistedConfigEntries,
  restoreMissingConfigEntries,
} from './desktopConfigBackup';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test('isPersistedConfigKey whitelists exact config keys and secure/cloud prefixes', () => {
  assert.equal(isPersistedConfigKey('nicemd_file_storage'), true);
  assert.equal(isPersistedConfigKey('nicemd_enabled_platforms_v3'), true);
  assert.equal(isPersistedConfigKey('easymd_local_folder_config_v1'), true);
  assert.equal(isPersistedConfigKey('nicemd_object_storage_sync_r2'), true);
  assert.equal(isPersistedConfigKey('nicemd_secure_oss'), true);
  assert.equal(isPersistedConfigKey('nicemd_documents'), false);
  assert.equal(isPersistedConfigKey('random_transient_key'), false);
  assert.equal(isPersistedConfigKey(''), false);
});

test('collectPersistedConfigEntries collects only whitelisted config entries', () => {
  const storage = createMemoryStorage({
    nicemd_file_storage: '{"platform":"aliyun"}',
    easymd_local_folder_config_v1: '{"enabled":true,"folderPath":"/tmp/docs"}',
    nicemd_documents: '[{"id":"1"}]',
    ephemeral_ui_state: 'foo',
  });

  const collected = collectPersistedConfigEntries(storage);
  assert.deepEqual(collected, {
    nicemd_file_storage: '{"platform":"aliyun"}',
    easymd_local_folder_config_v1: '{"enabled":true,"folderPath":"/tmp/docs"}',
  });
});

test('restoreMissingConfigEntries restores missing keys without overwriting existing values', () => {
  const storage = createMemoryStorage({
    nicemd_appearance_mode: 'dark',
    nicemd_tidb_config: '',
  });

  const restored = restoreMissingConfigEntries(storage, {
    nicemd_appearance_mode: 'light',
    nicemd_tidb_config: '{"host":"db.example.com"}',
    nicemd_file_storage: '{"platform":"cos"}',
    nicemd_documents: '[{"id":"should-not-restore"}]',
    nicemd_github_config: 12345 as unknown as string,
  });

  assert.deepEqual(restored.sort(), ['nicemd_file_storage', 'nicemd_tidb_config']);
  assert.equal(storage.getItem('nicemd_appearance_mode'), 'dark');
  assert.equal(storage.getItem('nicemd_tidb_config'), '{"host":"db.example.com"}');
  assert.equal(storage.getItem('nicemd_file_storage'), '{"platform":"cos"}');
  assert.equal(storage.getItem('nicemd_documents'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CUSTOM_PLATFORMS_STORAGE_KEY,
  CUSTOM_PLATFORMS_UPDATED_EVENT,
  isCustomPlatform,
  normalizeCustomPlatform,
  createDefaultCustomPlatform,
  loadCustomPlatforms,
  saveCustomPlatforms,
  mergeCustomPlatforms,
  mergeWithBuiltInPlatforms,
} from './customPlatforms.js';
import {
  recordDeletedTombstone,
  clearDeletedTombstone,
  loadSyncTombstones,
} from './syncTombstones.js';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, val: string) {
      store.set(key, String(val));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

test('isCustomPlatform identifies custom channels and excludes built-ins', () => {
  assert.equal(isCustomPlatform({ id: 'custom_abc', name: 'My Blog' }), true);
  assert.equal(isCustomPlatform({ id: 'company_wiki', isCustom: true }), true);
  assert.equal(isCustomPlatform({ id: 'wechat', name: '微信公众号' }), false);
  assert.equal(isCustomPlatform({ id: 'juejin', isCustom: false }), false);
  assert.equal(isCustomPlatform(null), false);
  assert.equal(isCustomPlatform({}), false);
});

test('normalizeCustomPlatform sanitizes matchHosts, selectors, format, and timestamps', () => {
  const normalized = normalizeCustomPlatform(
    {
      id: ' custom_blog ',
      name: '  团队技术站  ',
      color: ' #10b981 ',
      writeUrl: ' https://blog.team.dev/new ',
      matchHosts: 'blog.team.dev, cms.team.dev, ',
      selectors: {
        title: 'input.title',
        editor: '.ProseMirror',
        format: 'text/html',
      },
      createdAt: 1000,
      updatedAt: 2500,
    },
    9999
  );

  assert.deepEqual(normalized, {
    id: 'custom_blog',
    name: '团队技术站',
    color: '#10b981',
    writeUrl: 'https://blog.team.dev/new',
    matchHosts: ['blog.team.dev', 'cms.team.dev'],
    selectors: {
      title: 'input.title',
      editor: '.ProseMirror',
      format: 'text/html',
    },
    isCustom: true,
    createdAt: 1000,
    updatedAt: 2500,
  });

  const fallback = normalizeCustomPlatform({ id: 'custom_minimal' }, 5000);
  assert.equal(fallback?.name, '自建平台');
  assert.equal(fallback?.selectors.format, 'text/plain');
  assert.equal(fallback?.createdAt, 5000);
  assert.equal(fallback?.updatedAt, 5000);
});

test('saveCustomPlatforms & loadCustomPlatforms persist only custom entries and emit update event', () => {
  const prevStorage = globalThis.localStorage;
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevCustomEvent = (globalThis as Record<string, unknown>).CustomEvent;

  const storage = createMemoryStorage();
  const dispatched: Array<{ type: string; detail: unknown }> = [];

  (globalThis as Record<string, unknown>).localStorage = storage;
  (globalThis as Record<string, unknown>).CustomEvent = class MockCustomEvent {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  (globalThis as Record<string, unknown>).window = {
    dispatchEvent(evt: { type: string; detail: unknown }) {
      dispatched.push(evt);
    },
  };

  try {
    const created = createDefaultCustomPlatform(1700000000000);
    assert.ok(created && created.id.startsWith('custom_'));

    const saved = saveCustomPlatforms([
      { id: 'wechat', name: '微信公众号' },
      created,
      { ...created, name: 'Duplicate Should Be Dropped' },
    ]);

    assert.equal(saved.length, 1);
    assert.equal(saved[0].id, created.id);
    assert.ok(storage.getItem(CUSTOM_PLATFORMS_STORAGE_KEY));
    assert.equal(dispatched.length, 1);
    assert.equal(dispatched[0].type, CUSTOM_PLATFORMS_UPDATED_EVENT);

    const loaded = loadCustomPlatforms();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, created.id);
    assert.equal(loaded[0].isCustom, true);
  } finally {
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).CustomEvent = prevCustomEvent;
  }
});

test('mergeCustomPlatforms resolves newer timestamps and respects deletion tombstones', () => {
  const prevStorage = globalThis.localStorage;
  const storage = createMemoryStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;

  try {
    const t0 = Date.now() - 10_000;
    const t1 = Date.now() - 5_000;

    saveCustomPlatforms(
      [
        { id: 'custom_a', name: 'Local Old', updatedAt: t0, createdAt: t0 },
        { id: 'custom_b', name: 'Local New', updatedAt: t1, createdAt: t0 },
      ],
      { emit: false }
    );

    // Tombstone custom_deleted so older cloud copy cannot resurrect it
    recordDeletedTombstone('platforms', 'custom_deleted');
    const tombs = loadSyncTombstones();
    assert.ok(tombs.platforms.custom_deleted > 0);

    const merged = mergeCustomPlatforms([
      { id: 'custom_a', name: 'Cloud Newer', updatedAt: t1, createdAt: t0 },
      { id: 'custom_b', name: 'Cloud Stale', updatedAt: t0, createdAt: t0 },
      { id: 'custom_deleted', name: 'Should Stay Deleted', updatedAt: t0, createdAt: t0 },
      { id: 'custom_c', name: 'Cloud Added', updatedAt: t1, createdAt: t1 },
    ]);

    const byId = new Map(merged.map((p) => [p.id, p]));
    assert.equal(byId.get('custom_a')?.name, 'Cloud Newer');
    assert.equal(byId.get('custom_b')?.name, 'Local New');
    assert.equal(byId.get('custom_c')?.name, 'Cloud Added');
    assert.equal(byId.has('custom_deleted'), false);

    // Clearing tombstone allows future cloud restore
    clearDeletedTombstone('platforms', 'custom_deleted');
    const restored = mergeCustomPlatforms(
      [{ id: 'custom_deleted', name: 'Restored', updatedAt: Date.now(), createdAt: t0 }],
      { replace: true }
    );
    assert.equal(restored.length, 1);
    assert.equal(restored[0].id, 'custom_deleted');
  } finally {
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
  }
});

test('mergeWithBuiltInPlatforms keeps built-ins intact and appends deduplicated custom platforms', () => {
  const builtIns = [
    { id: 'wechat', name: '微信公众号', writeUrl: 'https://mp.weixin.qq.com/' },
    { id: 'juejin', name: '稀土掘金', writeUrl: 'https://juejin.cn/editor/drafts/new' },
  ];
  const customs = [
    { id: 'wechat', name: 'Collision', isCustom: true },
    { id: 'custom_1', name: '我的博客', writeUrl: 'https://me.dev/new' },
    { id: 'custom_1', name: 'Duplicate', writeUrl: 'https://me.dev/new' },
  ];

  const merged = mergeWithBuiltInPlatforms(builtIns, customs);
  assert.deepEqual(
    merged.map((p) => p.id),
    ['wechat', 'juejin', 'custom_1']
  );
  assert.equal(merged[0].name, '微信公众号');
  assert.equal(merged[2].isCustom, true);
});

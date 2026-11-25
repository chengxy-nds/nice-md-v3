import { logger } from './logger.js';
import { resolveAutoSyncDebounceMs } from './githubSyncOptimization';
import {
  getTidbConfig,
  saveTidbConfig,
  isTidbSyncEnabled,
  getTidbLastSyncTime,
  setTidbLastSyncTime,
  testTidbConnection,
  pushAllToTidb,
  pullFromTidb,
  syncTidbBidirectional,
  syncSingleDocToTidb,
  syncSingleGroupToTidb,
  syncSingleHistoryToTidb,
  syncSingleCustomThemeToTidb,
  deleteDocInTidb,
  permanentDeleteDocInTidb,
  permanentDeleteDocsInTidb,
  deleteGroupInTidb,
  deleteHistoryInTidb,
  clearDocHistoriesInTidb,
  deleteCustomThemeInTidb,
  syncSingleCustomPlatformToTidb,
  deleteCustomPlatformInTidb
} from './tidbStorage';

import {
  getNeonConfig,
  saveNeonConfig,
  isNeonSyncEnabled,
  getLastSyncTime as getNeonLastSyncTime,
  setLastSyncTime as setNeonLastSyncTime,
  testNeonConnection,
  pushAllToNeon,
  pullFromNeon,
  syncNeonBidirectional,
  syncSingleDocToNeon,
  syncSingleGroupToNeon,
  syncSingleHistoryToNeon,
  syncSingleCustomThemeToNeon,
  deleteDocInNeon,
  permanentDeleteDocInNeon,
  permanentDeleteDocsInNeon,
  deleteGroupInNeon,
  deleteHistoryInNeon,
  clearDocHistoriesInNeon,
  deleteCustomThemeInNeon,
  syncSingleCustomPlatformToNeon,
  deleteCustomPlatformInNeon
} from './neonStorage';

import {
  getGithubConfig,
  saveGithubConfig,
  isGithubSyncEnabled,
  hasGithubCredentials,
  getGithubLastSyncTime,
  setGithubLastSyncTime,
  testGithubConnection,
  pushAllToGithub,
  pullFromGithub,
  syncGithubBidirectional,
  recordGithubTombstone,
  scheduleGithubRealtimeSync
} from './githubStorage';

import {
  getOssSyncConfig,
  saveOssSyncConfig,
  isOssSyncEnabled,
  hasOssSyncCredentials,
  getOssLastSyncTime,
  setOssLastSyncTime,
  testOssSyncConnection,
  pushAllToOss,
  pullFromOss,
  syncOssBidirectional,
  recordOssTombstone,
  scheduleOssRealtimeSync
} from './ossSyncStorage';

import {
  EXTRA_OBJECT_STORAGE_PROVIDERS,
  getObjectStorageSyncConfig,
  saveObjectStorageSyncConfig,
  isObjectStorageSyncEnabled,
  hasObjectStorageSyncCredentials,
  getObjectStorageLastSyncTime,
  setObjectStorageLastSyncTime,
  testObjectStorageSyncConnection,
  pushAllToObjectStorage,
  pullFromObjectStorage,
  syncObjectStorageBidirectional,
  recordObjectStorageTombstone,
  scheduleObjectStorageRealtimeSync
} from './objectStorageSync';

import {
  recordDeletedTombstone,
  recordDeletedTombstonesBatch
} from './syncTombstones';
import { loadCustomPlatforms } from './customPlatforms';

import {
  buildAvailableCloudChannels,
  recordCloudConnectionVerified,
  markCloudConnectionFailed,
  clearCloudConnectionVerified
} from './cloudSyncChannels';

const CLOUD_SYNC_PROVIDER_KEY = 'nicemd_cloud_sync_provider_v1';
const SUPPORTED_PROVIDERS = ['tidb', 'neon', 'github', 'oss', ...EXTRA_OBJECT_STORAGE_PROVIDERS];

export {
  getTidbConfig,
  saveTidbConfig,
  isTidbSyncEnabled,
  getNeonConfig,
  saveNeonConfig,
  isNeonSyncEnabled,
  getGithubConfig,
  saveGithubConfig,
  isGithubSyncEnabled,
  hasGithubCredentials,
  getGithubLastSyncTime,
  getOssSyncConfig,
  saveOssSyncConfig,
  isOssSyncEnabled,
  hasOssSyncCredentials,
  getOssLastSyncTime,
  getObjectStorageSyncConfig,
  saveObjectStorageSyncConfig,
  isObjectStorageSyncEnabled,
  hasObjectStorageSyncCredentials,
  getObjectStorageLastSyncTime,
  recordCloudConnectionVerified,
  markCloudConnectionFailed,
  clearCloudConnectionVerified
};

// Normalize credential input so TiDB/Neon accept string or config object, while GitHub/OSS use config object.
const asConnStr = (cfgOrConn, fallbackCfg) =>
  typeof cfgOrConn === 'string' ? cfgOrConn : (cfgOrConn?.connectionString ?? fallbackCfg.connectionString);

const asGithubCfg = (cfgOrConn) =>
  cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getGithubConfig();

const asOssCfg = (cfgOrConn) =>
  cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getOssSyncConfig();

const PROVIDER_ADAPTERS = {
  tidb: {
    getConfig: getTidbConfig,
    saveConfig: saveTidbConfig,
    hasCredentials: (cfg) => Boolean(cfg?.connectionString?.trim()),
    isEnabled: isTidbSyncEnabled,
    getLastSyncTime: getTidbLastSyncTime,
    setLastSyncTime: setTidbLastSyncTime,
    canAutoSync: (cfg) => Boolean(cfg.autoSync && cfg.connectionString?.trim()),
    testConnection: (cfgOrConn) => testTidbConnection(asConnStr(cfgOrConn, getTidbConfig())),
    pushAll: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      pushAllToTidb(asConnStr(cfgOrConn, getTidbConfig()), docs, groups, histories, themes, platforms),
    pull: (cfgOrConn) => pullFromTidb(asConnStr(cfgOrConn, getTidbConfig())),
    syncBidirectional: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      syncTidbBidirectional(asConnStr(cfgOrConn, getTidbConfig()), docs, groups, histories, themes, platforms),
    getSyncArg: (cfg) => cfg.connectionString,
    syncDoc: (cfg, doc) => syncSingleDocToTidb(cfg.connectionString, doc),
    syncGroup: (cfg, group) => syncSingleGroupToTidb(cfg.connectionString, group),
    syncHistory: (cfg, history) => syncSingleHistoryToTidb(cfg.connectionString, history),
    syncTheme: (cfg, theme) => syncSingleCustomThemeToTidb(cfg.connectionString, theme),
    syncPlatform: (cfg, platform) => syncSingleCustomPlatformToTidb(cfg.connectionString, platform),
    deleteDoc: (cfg, docId) => deleteDocInTidb(cfg.connectionString, docId),
    permanentDeleteDoc: (cfg, docId) => permanentDeleteDocInTidb(cfg.connectionString, docId),
    permanentDeleteDocsBatch: (cfg, docIds) => permanentDeleteDocsInTidb(cfg.connectionString, docIds),
    deleteGroup: (cfg, groupId) => deleteGroupInTidb(cfg.connectionString, groupId),
    deleteHistory: (cfg, historyId) => deleteHistoryInTidb(cfg.connectionString, historyId),
    clearDocHistories: (cfg, docId) => clearDocHistoriesInTidb(cfg.connectionString, docId),
    deleteTheme: (cfg, themeId) => deleteCustomThemeInTidb(cfg.connectionString, themeId),
    deletePlatform: (cfg, platformId) => deleteCustomPlatformInTidb(cfg.connectionString, platformId),
  },
  neon: {
    getConfig: getNeonConfig,
    saveConfig: saveNeonConfig,
    hasCredentials: (cfg) => Boolean(cfg?.connectionString?.trim()),
    isEnabled: isNeonSyncEnabled,
    getLastSyncTime: getNeonLastSyncTime,
    setLastSyncTime: setNeonLastSyncTime,
    canAutoSync: (cfg) => Boolean(cfg.autoSync && cfg.connectionString?.trim()),
    testConnection: (cfgOrConn) => testNeonConnection(asConnStr(cfgOrConn, getNeonConfig())),
    pushAll: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      pushAllToNeon(asConnStr(cfgOrConn, getNeonConfig()), docs, groups, histories, themes, platforms),
    pull: (cfgOrConn) => pullFromNeon(asConnStr(cfgOrConn, getNeonConfig())),
    syncBidirectional: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      syncNeonBidirectional(asConnStr(cfgOrConn, getNeonConfig()), docs, groups, histories, themes, platforms),
    getSyncArg: (cfg) => cfg.connectionString,
    syncDoc: (cfg, doc) => syncSingleDocToNeon(cfg.connectionString, doc),
    syncGroup: (cfg, group) => syncSingleGroupToNeon(cfg.connectionString, group),
    syncHistory: (cfg, history) => syncSingleHistoryToNeon(cfg.connectionString, history),
    syncTheme: (cfg, theme) => syncSingleCustomThemeToNeon(cfg.connectionString, theme),
    syncPlatform: (cfg, platform) => syncSingleCustomPlatformToNeon(cfg.connectionString, platform),
    deleteDoc: (cfg, docId) => deleteDocInNeon(cfg.connectionString, docId),
    permanentDeleteDoc: (cfg, docId) => permanentDeleteDocInNeon(cfg.connectionString, docId),
    permanentDeleteDocsBatch: (cfg, docIds) => permanentDeleteDocsInNeon(cfg.connectionString, docIds),
    deleteGroup: (cfg, groupId) => deleteGroupInNeon(cfg.connectionString, groupId),
    deleteHistory: (cfg, historyId) => deleteHistoryInNeon(cfg.connectionString, historyId),
    clearDocHistories: (cfg, docId) => clearDocHistoriesInNeon(cfg.connectionString, docId),
    deleteTheme: (cfg, themeId) => deleteCustomThemeInNeon(cfg.connectionString, themeId),
    deletePlatform: (cfg, platformId) => deleteCustomPlatformInNeon(cfg.connectionString, platformId),
  },
  github: {
    getConfig: getGithubConfig,
    saveConfig: saveGithubConfig,
    hasCredentials: (cfg) => hasGithubCredentials(cfg),
    isEnabled: isGithubSyncEnabled,
    getLastSyncTime: getGithubLastSyncTime,
    setLastSyncTime: setGithubLastSyncTime,
    canAutoSync: (cfg) => Boolean(cfg.autoSync && hasGithubCredentials(cfg)),
    testConnection: (cfgOrConn) => testGithubConnection(asGithubCfg(cfgOrConn)),
    pushAll: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      pushAllToGithub(asGithubCfg(cfgOrConn), docs, groups, histories, themes, platforms),
    pull: (cfgOrConn) => pullFromGithub(asGithubCfg(cfgOrConn)),
    syncBidirectional: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      syncGithubBidirectional(asGithubCfg(cfgOrConn), docs, groups, histories, themes, platforms),
    getSyncArg: (cfg) => cfg,
    // Docs/groups changes are handled by App.vue's debounced watch -> syncBidirectional so typing never spams commits.
    syncDoc: () => {},
    syncGroup: () => {},
    syncHistory: () => scheduleGithubRealtimeSync(),
    syncTheme: () => scheduleGithubRealtimeSync(),
    syncPlatform: () => scheduleGithubRealtimeSync(),
    deleteDoc: () => {},
    permanentDeleteDoc: (_cfg, docId) => recordGithubTombstone('docs', docId),
    permanentDeleteDocsBatch: (_cfg, docIds) => recordDeletedTombstonesBatch('docs', docIds),
    deleteGroup: (_cfg, groupId) => recordGithubTombstone('groups', groupId),
    deleteHistory: (_cfg, historyId) => {
      recordGithubTombstone('histories', historyId);
      scheduleGithubRealtimeSync();
    },
    clearDocHistories: (_cfg, docId) => {
      recordGithubTombstone('clearedHistoryDocs', docId);
      scheduleGithubRealtimeSync();
    },
    deleteTheme: (_cfg, themeId) => {
      recordGithubTombstone('themes', themeId);
      scheduleGithubRealtimeSync();
    },
    deletePlatform: (_cfg, platformId) => {
      recordGithubTombstone('platforms', platformId);
      scheduleGithubRealtimeSync();
    },
  },
  oss: {
    getConfig: getOssSyncConfig,
    saveConfig: saveOssSyncConfig,
    hasCredentials: (cfg) => hasOssSyncCredentials(cfg),
    isEnabled: isOssSyncEnabled,
    getLastSyncTime: getOssLastSyncTime,
    setLastSyncTime: setOssLastSyncTime,
    canAutoSync: (cfg) => Boolean(cfg.autoSync && hasOssSyncCredentials(cfg)),
    testConnection: (cfgOrConn) => testOssSyncConnection(asOssCfg(cfgOrConn)),
    pushAll: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      pushAllToOss(asOssCfg(cfgOrConn), docs, groups, histories, themes, platforms),
    pull: (cfgOrConn) => pullFromOss(asOssCfg(cfgOrConn)),
    syncBidirectional: (cfgOrConn, docs, groups, histories, themes, platforms) =>
      syncOssBidirectional(asOssCfg(cfgOrConn), docs, groups, histories, themes, platforms),
    getSyncArg: (cfg) => cfg,
    syncDoc: () => {},
    syncGroup: () => {},
    syncHistory: () => scheduleOssRealtimeSync(),
    syncTheme: () => scheduleOssRealtimeSync(),
    syncPlatform: () => scheduleOssRealtimeSync(),
    deleteDoc: () => {},
    permanentDeleteDoc: (_cfg, docId) => recordOssTombstone('docs', docId),
    permanentDeleteDocsBatch: (_cfg, docIds) => recordDeletedTombstonesBatch('docs', docIds),
    deleteGroup: (_cfg, groupId) => recordOssTombstone('groups', groupId),
    deleteHistory: (_cfg, historyId) => {
      recordOssTombstone('histories', historyId);
      scheduleOssRealtimeSync();
    },
    clearDocHistories: (_cfg, docId) => {
      recordOssTombstone('clearedHistoryDocs', docId);
      scheduleOssRealtimeSync();
    },
    deleteTheme: (_cfg, themeId) => {
      recordOssTombstone('themes', themeId);
      scheduleOssRealtimeSync();
    },
    deletePlatform: (_cfg, platformId) => {
      recordOssTombstone('platforms', platformId);
      scheduleOssRealtimeSync();
    },
  },
  ...Object.fromEntries(
    EXTRA_OBJECT_STORAGE_PROVIDERS.map((providerId) => [
      providerId,
      {
        getConfig: () => getObjectStorageSyncConfig(providerId),
        saveConfig: (cfg) => saveObjectStorageSyncConfig(providerId, cfg),
        hasCredentials: (cfg) => hasObjectStorageSyncCredentials(providerId, cfg),
        isEnabled: () => isObjectStorageSyncEnabled(providerId),
        getLastSyncTime: () => getObjectStorageLastSyncTime(providerId),
        setLastSyncTime: (ts) => setObjectStorageLastSyncTime(providerId, ts),
        canAutoSync: (cfg) => Boolean(cfg?.autoSync && hasObjectStorageSyncCredentials(providerId, cfg)),
        testConnection: (cfgOrConn) =>
          testObjectStorageSyncConnection(
            providerId,
            cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getObjectStorageSyncConfig(providerId)
          ),
        pushAll: (cfgOrConn, docs, groups, histories, themes, platforms) =>
          pushAllToObjectStorage(
            providerId,
            cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getObjectStorageSyncConfig(providerId),
            docs,
            groups,
            histories,
            themes,
            platforms
          ),
        pull: (cfgOrConn) =>
          pullFromObjectStorage(
            providerId,
            cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getObjectStorageSyncConfig(providerId)
          ),
        syncBidirectional: (cfgOrConn, docs, groups, histories, themes, platforms) =>
          syncObjectStorageBidirectional(
            providerId,
            cfgOrConn && typeof cfgOrConn === 'object' ? cfgOrConn : getObjectStorageSyncConfig(providerId),
            docs,
            groups,
            histories,
            themes,
            platforms
          ),
        getSyncArg: (cfg) => cfg,
        syncDoc: () => {},
        syncGroup: () => {},
        syncHistory: () => scheduleObjectStorageRealtimeSync(providerId),
        syncTheme: () => scheduleObjectStorageRealtimeSync(providerId),
        syncPlatform: () => scheduleObjectStorageRealtimeSync(providerId),
        deleteDoc: () => {},
        permanentDeleteDoc: (_cfg, docId) => recordObjectStorageTombstone('docs', docId),
        permanentDeleteDocsBatch: (_cfg, docIds) => recordDeletedTombstonesBatch('docs', docIds),
        deleteGroup: (_cfg, groupId) => recordObjectStorageTombstone('groups', groupId),
        deleteHistory: (_cfg, historyId) => {
          recordObjectStorageTombstone('histories', historyId);
          scheduleObjectStorageRealtimeSync(providerId);
        },
        clearDocHistories: (_cfg, docId) => {
          recordObjectStorageTombstone('clearedHistoryDocs', docId);
          scheduleObjectStorageRealtimeSync(providerId);
        },
        deleteTheme: (_cfg, themeId) => {
          recordObjectStorageTombstone('themes', themeId);
          scheduleObjectStorageRealtimeSync(providerId);
        },
        deletePlatform: (_cfg, platformId) => {
          recordObjectStorageTombstone('platforms', platformId);
          scheduleObjectStorageRealtimeSync(providerId);
        },
      },
    ])
  ),
};

function getAdapter(provider) {
  return PROVIDER_ADAPTERS[provider] || PROVIDER_ADAPTERS.tidb;
}

// Track sync epoch and in-flight delete mutations so stale sync responses never resurrect deleted items.
let syncGeneration = 0;
const activeMutationPromises = new Set();

export function bumpSyncGeneration() {
  syncGeneration += 1;
  return syncGeneration;
}

function trackMutationPromise(promise) {
  if (promise && typeof promise.then === 'function') {
    activeMutationPromises.add(promise);
    const cleanup = () => activeMutationPromises.delete(promise);
    promise.then(cleanup, cleanup);
  }
  return promise;
}

async function waitForPendingMutations() {
  if (activeMutationPromises.size === 0) return;
  await Promise.allSettled(Array.from(activeMutationPromises));
}

const CLOUD_SYNC_MANUALLY_DISABLED_KEY = 'nicemd_cloud_sync_manually_disabled_v1';

function isManuallyDisabled() {
  try {
    return localStorage.getItem(CLOUD_SYNC_MANUALLY_DISABLED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Get active cloud provider ('tidb' | 'neon' | 'github' | 'oss')
 */
export function getActiveCloudProvider() {
  let saved = null;
  try {
    saved = localStorage.getItem(CLOUD_SYNC_PROVIDER_KEY);
  } catch {}

  if (SUPPORTED_PROVIDERS.includes(saved) && PROVIDER_ADAPTERS[saved].isEnabled()) {
    return saved;
  }
  for (const id of SUPPORTED_PROVIDERS) {
    if (PROVIDER_ADAPTERS[id].isEnabled()) return id;
  }
  if (SUPPORTED_PROVIDERS.includes(saved)) {
    const adapter = PROVIDER_ADAPTERS[saved];
    if (adapter.hasCredentials(adapter.getConfig())) return saved;
  }
  for (const id of SUPPORTED_PROVIDERS) {
    const adapter = PROVIDER_ADAPTERS[id];
    if (adapter.hasCredentials(adapter.getConfig())) return id;
  }
  return SUPPORTED_PROVIDERS.includes(saved) ? saved : 'tidb';
}

/**
 * Set active cloud provider and ensure only ONE provider is enabled at a time (mutual exclusion)
 */
export function setActiveCloudProvider(provider, enable = true) {
  try {
    if (!SUPPORTED_PROVIDERS.includes(provider)) return;
    localStorage.setItem(CLOUD_SYNC_PROVIDER_KEY, provider);

    if (enable) {
      localStorage.removeItem(CLOUD_SYNC_MANUALLY_DISABLED_KEY);
      for (const id of SUPPORTED_PROVIDERS) {
        const adapter = PROVIDER_ADAPTERS[id];
        const cfg = adapter.getConfig();
        if (id === provider) {
          if (!cfg.enabled) {
            cfg.enabled = true;
            adapter.saveConfig(cfg);
          }
        } else if (cfg.enabled) {
          cfg.enabled = false;
          adapter.saveConfig(cfg);
        }
      }
    }

    window.dispatchEvent(new CustomEvent('nicemd-cloud-provider-changed', { detail: { provider, enable } }));
  } catch (e) {
    logger.error('Failed to set active cloud provider', e);
  }
}

/**
 * Disable all cloud synchronization providers
 */
export function disableAllCloudSync() {
  try {
    localStorage.setItem(CLOUD_SYNC_MANUALLY_DISABLED_KEY, '1');
    for (const id of SUPPORTED_PROVIDERS) {
      const adapter = PROVIDER_ADAPTERS[id];
      const cfg = adapter.getConfig();
      if (cfg.enabled) {
        cfg.enabled = false;
        adapter.saveConfig(cfg);
      }
    }
    window.dispatchEvent(new CustomEvent('nicemd-cloud-provider-changed', { detail: { provider: null, enable: false } }));
  } catch (e) {
    logger.error('Failed to disable cloud sync', e);
  }
}

function ensureConfiguredProviderEnabled() {
  if (isManuallyDisabled()) return false;
  for (const id of SUPPORTED_PROVIDERS) {
    if (PROVIDER_ADAPTERS[id].isEnabled()) return true;
  }
  const candidate = getActiveCloudProvider();
  const adapter = getAdapter(candidate);
  const cfg = adapter.getConfig();
  if (adapter.hasCredentials(cfg)) {
    cfg.enabled = true;
    adapter.saveConfig(cfg);
    try {
      localStorage.setItem(CLOUD_SYNC_PROVIDER_KEY, candidate);
    } catch {}
    return true;
  }
  return false;
}

/**
 * Check if active cloud sync is enabled
 */
export function isCloudSyncEnabled() {
  const activeAdapter = getAdapter(getActiveCloudProvider());
  if (activeAdapter.isEnabled()) return true;
  return ensureConfiguredProviderEnabled();
}

/**
 * Get active provider config
 */
export function getActiveCloudConfig() {
  return getAdapter(getActiveCloudProvider()).getConfig();
}

/**
 * Inspect whether any custom cloud sync channel is configured (enabled or has valid credentials).
 */
export function getConfiguredCloudSyncInfo() {
  ensureConfiguredProviderEnabled();
  for (const id of SUPPORTED_PROVIDERS) {
    const adapter = getAdapter(id);
    if (adapter.isEnabled()) {
      const cfg = adapter.getConfig();
      return {
        configured: true,
        enabled: true,
        provider: id,
        config: cfg,
        syncArg: adapter.getSyncArg(cfg),
        lastSyncTime: adapter.getLastSyncTime ? adapter.getLastSyncTime() : 0,
      };
    }
  }

  const active = getActiveCloudProvider();
  const activeAdapter = getAdapter(active);
  const activeCfg = activeAdapter.getConfig();
  if (activeAdapter.hasCredentials(activeCfg)) {
    return {
      configured: true,
      enabled: false,
      provider: active,
      config: activeCfg,
      syncArg: activeAdapter.getSyncArg(activeCfg),
      lastSyncTime: activeAdapter.getLastSyncTime ? activeAdapter.getLastSyncTime() : 0,
    };
  }

  for (const id of SUPPORTED_PROVIDERS) {
    const adapter = getAdapter(id);
    const cfg = adapter.getConfig();
    if (adapter.hasCredentials(cfg)) {
      return {
        configured: true,
        enabled: false,
        provider: id,
        config: cfg,
        syncArg: adapter.getSyncArg(cfg),
        lastSyncTime: adapter.getLastSyncTime ? adapter.getLastSyncTime() : 0,
      };
    }
  }

  return {
    configured: false,
    enabled: false,
    provider: active,
    config: activeCfg,
    syncArg: null,
    lastSyncTime: 0,
  };
}

/**
 * List all configured & connection-verified cloud sync channels for quick switching.
 */
export function getAvailableCloudSyncChannels() {
  const activeInfo = getConfiguredCloudSyncInfo();
  const providers = SUPPORTED_PROVIDERS.map((id) => {
    const adapter = getAdapter(id);
    const cfg = adapter.getConfig();
    return {
      id,
      config: cfg,
      hasCredentials: Boolean(adapter.hasCredentials(cfg)),
      enabled: Boolean(adapter.isEnabled()),
      lastSyncTime: adapter.getLastSyncTime ? adapter.getLastSyncTime() : 0,
    };
  });
  return buildAvailableCloudChannels({
    activeProvider: activeInfo.configured ? activeInfo.provider : '',
    providers,
  });
}

function resolveProviderConfigForVerification(provider, credentialsOrConn) {
  const adapter = getAdapter(provider);
  const savedCfg = adapter.getConfig();
  if (credentialsOrConn && typeof credentialsOrConn === 'object') {
    return credentialsOrConn;
  }
  if (typeof credentialsOrConn === 'string' && (provider === 'tidb' || provider === 'neon')) {
    return { ...savedCfg, connectionString: credentialsOrConn };
  }
  return savedCfg;
}

/**
 * Test Connection for a provider
 */
export async function testCloudConnection(provider, credentialsOrConn) {
  const cfg = resolveProviderConfigForVerification(provider, credentialsOrConn);
  try {
    const info = await getAdapter(provider).testConnection(credentialsOrConn);
    if (provider === 'github' && info?.canPush === false) {
      markCloudConnectionFailed(provider, cfg);
    } else {
      recordCloudConnectionVerified(provider, cfg);
    }
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider } }));
    return info;
  } catch (err) {
    markCloudConnectionFailed(provider, cfg);
    window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider } }));
    throw err;
  }
}

/**
 * Push all local data to active cloud provider
 */
export async function pushAllToCloud(credentialsOrConn, docs, groups, histories, customThemes, provider = null, customPlatforms = null) {
  cancelPendingAutoSync();
  await waitForPendingMutations();
  const targetProvider = provider || getActiveCloudProvider();
  const platformsPayload = Array.isArray(customPlatforms) ? customPlatforms : loadCustomPlatforms();
  const res = await getAdapter(targetProvider).pushAll(credentialsOrConn, docs, groups, histories, customThemes, platformsPayload);
  recordCloudConnectionVerified(targetProvider, resolveProviderConfigForVerification(targetProvider, credentialsOrConn));
  window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: targetProvider } }));
  return res;
}

/**
 * Pull all cloud data from active provider
 */
export async function pullFromCloud(credentialsOrConn, provider = null) {
  cancelPendingAutoSync();
  await waitForPendingMutations();
  const targetProvider = provider || getActiveCloudProvider();
  const res = await getAdapter(targetProvider).pull(credentialsOrConn);
  recordCloudConnectionVerified(targetProvider, resolveProviderConfigForVerification(targetProvider, credentialsOrConn));
  window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: targetProvider } }));
  return res;
}

/**
 * Bi-directional Sync with active cloud provider
 */
export async function syncCloudBidirectional(credentialsOrConn, localDocs, localGroups, localHistories, localThemes, provider = null, localPlatforms = null) {
  cancelPendingAutoSync();
  await waitForPendingMutations();
  const targetProvider = provider || getActiveCloudProvider();
  const platformsPayload = Array.isArray(localPlatforms) ? localPlatforms : loadCustomPlatforms();
  const res = await getAdapter(targetProvider).syncBidirectional(credentialsOrConn, localDocs, localGroups, localHistories, localThemes, platformsPayload);
  recordCloudConnectionVerified(targetProvider, resolveProviderConfigForVerification(targetProvider, credentialsOrConn));
  window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-config-updated', { detail: { provider: targetProvider } }));
  return res;
}

// ── Realtime sync: debounce high-frequency writes (item 1) ──────────────
// Before this change every keystroke triggered an immediate cloud write
// (via App.vue's markdownContent setter -> realtimeSyncDoc) plus a full
// localStorage serialisation. Deletes stay immediate: they are rare and
// correctness-critical, and must not be delayed behind a later write.
// Debounced actions coalesce per entity id and flush after 1200ms of
// inactivity; flushPendingRealtimeSync() forces the pending writes out
// (used by the beforeunload handler in App.vue so no edit is lost).
const REALTIME_DEBOUNCE_MS = 1200;
const DEBOUNCED_REALTIME_ACTIONS = new Set(['syncDoc', 'syncGroup', 'syncTheme', 'syncHistory', 'syncPlatform']);
const pendingRealtime = new Map(); // key -> { action, payload, timer, resolvers }

function realtimeKey(action, payload) {
  const id = payload && typeof payload === 'object' ? (payload.id || payload.docId || payload.themeId || '') : String(payload ?? '');
  return `${action}:${id}`;
}

function flushRealtimeEntry(key) {
  const entry = pendingRealtime.get(key);
  if (!entry) return Promise.resolve();
  pendingRealtime.delete(key);
  clearTimeout(entry.timer);
  if (!isCloudSyncEnabled()) {
    entry.resolvers.forEach((r) => r(undefined));
    return Promise.resolve();
  }
  const adapter = getAdapter(getActiveCloudProvider());
  const rawResult = adapter[entry.action](adapter.getConfig(), entry.payload);
  const promise = trackMutationPromise(
    rawResult && typeof rawResult.then === 'function' ? rawResult : Promise.resolve(rawResult)
  );
  promise.then(
    (v) => {
      if (v !== false && adapter.setLastSyncTime) {
        adapter.setLastSyncTime(Date.now());
      }
      entry.resolvers.forEach((r) => r(v));
    },
    () => entry.resolvers.forEach((r) => r(undefined)),
  );
  return promise;
}

export function flushPendingRealtimeSync() {
  return Promise.all([...pendingRealtime.keys()].map((key) => flushRealtimeEntry(key)));
}

export function cancelPendingRealtimeSync() {
  for (const entry of pendingRealtime.values()) {
    clearTimeout(entry.timer);
    entry.resolvers.forEach((r) => r(undefined));
  }
  pendingRealtime.clear();
}

function dispatchRealtime(action, payload) {
  if (!isCloudSyncEnabled() || !payload) return;
  if (DEBOUNCED_REALTIME_ACTIONS.has(action)) {
    const key = realtimeKey(action, payload);
    const existing = pendingRealtime.get(key);
    if (existing) {
      clearTimeout(existing.timer);
      existing.payload = payload;
      existing.timer = setTimeout(() => { void flushRealtimeEntry(key); }, REALTIME_DEBOUNCE_MS);
      return new Promise((resolve) => existing.resolvers.push(resolve));
    }
    const entry = { action, payload, timer: null, resolvers: [] };
    entry.timer = setTimeout(() => { void flushRealtimeEntry(key); }, REALTIME_DEBOUNCE_MS);
    pendingRealtime.set(key, entry);
    return new Promise((resolve) => entry.resolvers.push(resolve));
  }
  const adapter = getAdapter(getActiveCloudProvider());
  return trackMutationPromise(adapter[action](adapter.getConfig(), payload));
}

export const realtimeSyncDoc = (doc) => dispatchRealtime('syncDoc', doc);
export const realtimeSyncGroup = (group) => dispatchRealtime('syncGroup', group);
export const realtimeSyncHistory = (history) => dispatchRealtime('syncHistory', history);
export const realtimeSyncCustomTheme = (theme) => dispatchRealtime('syncTheme', theme);
export const realtimeSyncCustomPlatform = (platform) => dispatchRealtime('syncPlatform', platform);

export const realtimeDeleteDoc = (docId) => {
  if (!docId) return;
  bumpSyncGeneration();
  return dispatchRealtime('deleteDoc', docId);
};

export const realtimePermanentDeleteDoc = (docId) => {
  if (!docId) return;
  recordDeletedTombstone('docs', docId);
  bumpSyncGeneration();
  return dispatchRealtime('permanentDeleteDoc', docId);
};

export const realtimePermanentDeleteDocsBatch = (docIds = []) => {
  const cleanIds = (Array.isArray(docIds) ? docIds : []).filter(Boolean);
  if (cleanIds.length === 0) return;
  recordDeletedTombstonesBatch('docs', cleanIds);
  bumpSyncGeneration();
  cancelPendingAutoSync();
  return dispatchRealtime('permanentDeleteDocsBatch', cleanIds);
};

export const realtimeDeleteGroup = (groupId) => {
  if (!groupId) return;
  recordDeletedTombstone('groups', groupId);
  bumpSyncGeneration();
  return dispatchRealtime('deleteGroup', groupId);
};

export const realtimeDeleteHistory = (historyId) => {
  if (!historyId) return;
  recordDeletedTombstone('histories', historyId);
  return dispatchRealtime('deleteHistory', historyId);
};

export const realtimeClearDocHistories = (docId) => {
  if (!docId) return;
  recordDeletedTombstone('clearedHistoryDocs', docId);
  return dispatchRealtime('clearDocHistories', docId);
};

export const realtimeDeleteCustomTheme = (themeId) => {
  if (!themeId) return;
  recordDeletedTombstone('themes', themeId);
  return dispatchRealtime('deleteTheme', themeId);
};

export const realtimeDeleteCustomPlatform = (platformId) => {
  if (!platformId) return;
  recordDeletedTombstone('platforms', platformId);
  return dispatchRealtime('deletePlatform', platformId);
};

// Background auto sync debounce & Auth error guard
let cloudAutoSyncTimer = null;
let pendingAutoSyncJob = null;
const cloudAuthErrorProviders = new Set();

window.addEventListener('nicemd-tidb-config-updated', () => {
  cloudAuthErrorProviders.delete('tidb');
});
window.addEventListener('nicemd-neon-config-updated', () => {
  cloudAuthErrorProviders.delete('neon');
});
window.addEventListener('nicemd-github-config-updated', () => {
  cloudAuthErrorProviders.delete('github');
});
window.addEventListener('nicemd-oss-sync-config-updated', () => {
  cloudAuthErrorProviders.delete('oss');
});
window.addEventListener('nicemd-cloud-sync-config-updated', (e) => {
  const provider = e?.detail?.provider;
  if (provider) cloudAuthErrorProviders.delete(provider);
});
window.addEventListener('nicemd-cloud-provider-changed', () => {
  cloudAuthErrorProviders.clear();
});

export function cancelPendingAutoSync() {
  if (cloudAutoSyncTimer) {
    clearTimeout(cloudAutoSyncTimer);
    cloudAutoSyncTimer = null;
  }
  pendingAutoSyncJob = null;
}

export function flushPendingAutoSync() {
  if (!pendingAutoSyncJob) return Promise.resolve();
  const job = pendingAutoSyncJob;
  cancelPendingAutoSync();
  return job.execute();
}

function isAuthError(errMsg = '') {
  return (
    errMsg.includes('1045') ||
    errMsg.includes('401') ||
    errMsg.includes('403 权限不足') ||
    errMsg.includes('28P01') ||
    errMsg.includes('Access denied') ||
    errMsg.includes('password authentication failed')
  );
}

export function triggerAutoSyncDebounced(docs, groups, histories = [], customThemes = [], onSyncStart, onSyncEnd) {
  if (!isCloudSyncEnabled()) return;
  const provider = getActiveCloudProvider();
  if (cloudAuthErrorProviders.has(provider)) return;

  const adapter = getAdapter(provider);
  const config = adapter.getConfig();
  if (!adapter.canAutoSync(config)) return;

  cancelPendingAutoSync();

  const debounceMs = resolveAutoSyncDebounceMs(provider, config);
  const execute = async () => {
    cloudAutoSyncTimer = null;
    pendingAutoSyncJob = null;
    await waitForPendingMutations();
    const myGen = syncGeneration;
    try {
      if (typeof onSyncStart === 'function') onSyncStart();
      const res = await adapter.syncBidirectional(adapter.getSyncArg(config), docs, groups, histories, customThemes, loadCustomPlatforms());
      if (myGen !== syncGeneration) {
        if (typeof onSyncEnd === 'function') onSyncEnd(null, null);
        return;
      }
      if (typeof onSyncEnd === 'function') onSyncEnd(null, res);
    } catch (err) {
      if (myGen !== syncGeneration) {
        if (typeof onSyncEnd === 'function') onSyncEnd(null, null);
        return;
      }
      const errMsg = err?.message || String(err);
      if (isAuthError(errMsg)) {
        cloudAuthErrorProviders.add(provider);
        logger.warn(`[${provider.toUpperCase()} Auto-Sync] 鉴权或权限验证失败 (${errMsg})。后台自动同步已暂停，请在「设置 -> 云端同步」中更新凭证。`);
      } else {
        logger.warn(`[${provider.toUpperCase()} Auto-Sync] Sync failed:`, err);
      }
      if (typeof onSyncEnd === 'function') onSyncEnd(err);
    }
  };

  pendingAutoSyncJob = { provider, execute };
  cloudAutoSyncTimer = setTimeout(() => {
    void execute();
  }, debounceMs);
}

/**
 * Immediate bidirectional auto-sync (e.g. on application boot)
 */
export async function triggerAutoSyncImmediate(docs, groups, histories = [], customThemes = [], onSyncStart, onSyncEnd) {
  if (!isCloudSyncEnabled()) return;
  const provider = getActiveCloudProvider();
  if (cloudAuthErrorProviders.has(provider)) return;

  const adapter = getAdapter(provider);
  const config = adapter.getConfig();
  if (!adapter.canAutoSync(config)) return;

  cancelPendingAutoSync();
  await waitForPendingMutations();
  const myGen = syncGeneration;
  try {
    if (typeof onSyncStart === 'function') onSyncStart();
    const res = await adapter.syncBidirectional(adapter.getSyncArg(config), docs, groups, histories, customThemes, loadCustomPlatforms());
    if (myGen !== syncGeneration) {
      if (typeof onSyncEnd === 'function') onSyncEnd(null, null);
      return;
    }
    if (typeof onSyncEnd === 'function') onSyncEnd(null, res);
    return res;
  } catch (err) {
    if (myGen !== syncGeneration) {
      if (typeof onSyncEnd === 'function') onSyncEnd(null, null);
      return;
    }
    const errMsg = err?.message || String(err);
    if (isAuthError(errMsg)) {
      cloudAuthErrorProviders.add(provider);
    }
    if (typeof onSyncEnd === 'function') onSyncEnd(err);
  }
}

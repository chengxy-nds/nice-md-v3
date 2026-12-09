/**
 * Desktop Persistent Config Mirror (`userData/easymd-desktop-config.json`)
 *
 * Ensures user settings (OSS image storage, cloud sync credentials/envelopes,
 * enabled channels, custom themes, editor preferences, local folder path)
 * survive desktop app upgrades, reinstalls, or fallback loopback port shifts.
 */

const PERSISTED_EXACT_KEYS = new Set([
  'nicemd_file_storage',
  'nicemd_cloud_sync_provider_v1',
  'nicemd_tidb_config',
  'nicemd_neon_config',
  'nicemd_github_config',
  'nicemd_oss_sync_config',
  'nicemd_enabled_platforms_v3',
  'nicemd_custom_themes',
  'nicemd_custom_platforms',
  'nicemd_editor_preferences',
  'nicemd_appearance_mode',
  'easymd_update_repo_v1',
  'easymd_local_folder_config_v1',
  'easymd_desktop_close_to_tray_v1',
]);

const PERSISTED_PREFIXES = [
  'nicemd_object_storage_sync_',
  'nicemd_cloud_verified_',
  'nicemd_secure_',
  'easymd_secure_',
];

export function isPersistedConfigKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (PERSISTED_EXACT_KEYS.has(key)) return true;
  return PERSISTED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function collectPersistedConfigEntries(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'>
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!storage) return out;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k || !isPersistedConfigKey(k)) continue;
      const val = storage.getItem(k);
      if (typeof val === 'string') {
        out[k] = val;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return out;
}

export function restoreMissingConfigEntries(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  backupEntries: Record<string, unknown> | null | undefined
): string[] {
  const restored: string[] = [];
  if (!storage || !backupEntries || typeof backupEntries !== 'object') return restored;
  for (const [key, val] of Object.entries(backupEntries)) {
    if (!isPersistedConfigKey(key) || typeof val !== 'string') continue;
    try {
      const existing = storage.getItem(key);
      if (existing === null || existing === '') {
        storage.setItem(key, val);
        restored.push(key);
      }
    } catch {
      // ignore quota/access errors
    }
  }
  return restored;
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let bridgeInstalled = false;

export async function flushDesktopConfigBackup(): Promise<void> {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const api = (window as any).electronAPI;
  if (!api?.writeDesktopConfig) return;
  const entries = collectPersistedConfigEntries(localStorage);
  if (Object.keys(entries).length === 0) return;
  try {
    await api.writeDesktopConfig(entries);
  } catch {
    // non-fatal
  }
}

export function scheduleDesktopConfigBackup(delayMs = 400): void {
  if (typeof window === 'undefined' || !(window as any).electronAPI?.writeDesktopConfig) return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushDesktopConfigBackup();
  }, delayMs);
}

/**
 * Call once before mounting Vue in `main.js`.
 * Restores any missing settings from Electron's `userData` disk mirror and
 * hooks `localStorage.setItem` / `beforeunload` so future config edits are
 * mirrored automatically to disk.
 */
export async function initDesktopConfigBackup(): Promise<{ restoredCount: number }> {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { restoredCount: 0 };
  }
  const api = (window as any).electronAPI;
  if (!api?.readDesktopConfig || !api?.writeDesktopConfig) {
    return { restoredCount: 0 };
  }

  let restoredCount = 0;
  try {
    const res = await api.readDesktopConfig();
    if (res?.success && res.data && typeof res.data === 'object') {
      const restored = restoreMissingConfigEntries(localStorage, res.data);
      restoredCount = restored.length;
    }
  } catch {
    // non-fatal
  }

  if (!bridgeInstalled) {
    bridgeInstalled = true;
    try {
      const proto = Object.getPrototypeOf(localStorage);
      const origSetItem = proto?.setItem || localStorage.setItem.bind(localStorage);
      const origRemoveItem = proto?.removeItem || localStorage.removeItem.bind(localStorage);

      localStorage.setItem = function patchedSetItem(key: string, value: string) {
        origSetItem.call(localStorage, key, value);
        if (isPersistedConfigKey(key)) {
          scheduleDesktopConfigBackup();
        }
      };

      localStorage.removeItem = function patchedRemoveItem(key: string) {
        origRemoveItem.call(localStorage, key);
        if (isPersistedConfigKey(key)) {
          void api.writeDesktopConfig({ [key]: null }).catch(() => {});
        }
      };
    } catch {
      // Fallback: still flush on pagehide/beforeunload
    }

    window.addEventListener('beforeunload', () => {
      void flushDesktopConfigBackup();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void flushDesktopConfigBackup();
      }
    });

    // Seed disk backup on startup if localStorage already had configs
    scheduleDesktopConfigBackup(1000);
  }

  return { restoredCount };
}

export type AppearanceMode = 'system' | 'light' | 'dark';
export type EffectiveColorMode = 'light' | 'dark';
export type DarkThemeStyle = 'graphite' | 'idea';

export const APPEARANCE_MODE_STORAGE_KEY = 'easymd_appearance_mode_v1';
export const APPEARANCE_MODE_UPDATED_EVENT = 'easymd-appearance-mode-updated';
export const DEFAULT_APPEARANCE_MODE: AppearanceMode = 'system';

export const DARK_THEME_STYLE_STORAGE_KEY = 'easymd_dark_theme_style_v1';
export const DEFAULT_DARK_THEME_STYLE: DarkThemeStyle = 'graphite';

export interface AppearanceModeOption {
  value: AppearanceMode;
  label: string;
  shortLabel: string;
}

export interface DarkThemeStyleOption {
  value: DarkThemeStyle;
  label: string;
  desc: string;
}

export const APPEARANCE_MODE_OPTIONS: readonly AppearanceModeOption[] = [
  { value: 'system', label: '跟随系统', shortLabel: '跟随系统' },
  { value: 'light', label: '浅色主题', shortLabel: '浅色' },
  { value: 'dark', label: '暗色主题', shortLabel: '暗色' }
] as const;

export const DARK_THEME_STYLE_OPTIONS: readonly DarkThemeStyleOption[] = [
  { value: 'graphite', label: '暖石墨', desc: '柔和暖灰，低眩光' },
  { value: 'idea', label: 'IDEA 暗色', desc: '冷灰分层，清晰聚焦' }
] as const;

export function normalizeAppearanceMode(raw: unknown): AppearanceMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return DEFAULT_APPEARANCE_MODE;
}

export function normalizeDarkThemeStyle(raw: unknown): DarkThemeStyle {
  if (raw === 'idea' || raw === 'graphite') {
    return raw;
  }
  return DEFAULT_DARK_THEME_STYLE;
}

export function resolveEffectiveColorMode(
  mode: AppearanceMode,
  systemPrefersDark: boolean
): EffectiveColorMode {
  const normalized = normalizeAppearanceMode(mode);
  if (normalized === 'dark') return 'dark';
  if (normalized === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function loadAppearanceMode(storage?: Pick<Storage, 'getItem'> | null): AppearanceMode {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return DEFAULT_APPEARANCE_MODE;
  try {
    return normalizeAppearanceMode(store.getItem(APPEARANCE_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_APPEARANCE_MODE;
  }
}

export function saveAppearanceMode(
  mode: AppearanceMode,
  storage?: Pick<Storage, 'setItem'> | null
): AppearanceMode {
  const normalized = normalizeAppearanceMode(mode);
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (store) {
    try {
      store.setItem(APPEARANCE_MODE_STORAGE_KEY, normalized);
    } catch {
      // Ignore private-mode storage quota errors
    }
  }
  return normalized;
}

export function loadDarkThemeStyle(storage?: Pick<Storage, 'getItem'> | null): DarkThemeStyle {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return DEFAULT_DARK_THEME_STYLE;
  try {
    return normalizeDarkThemeStyle(store.getItem(DARK_THEME_STYLE_STORAGE_KEY));
  } catch {
    return DEFAULT_DARK_THEME_STYLE;
  }
}

export function saveDarkThemeStyle(
  style: DarkThemeStyle,
  storage?: Pick<Storage, 'setItem'> | null
): DarkThemeStyle {
  const normalized = normalizeDarkThemeStyle(style);
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (store) {
    try {
      store.setItem(DARK_THEME_STYLE_STORAGE_KEY, normalized);
    } catch {
      // Ignore private-mode storage quota errors
    }
  }
  return normalized;
}

function syncThemeColorMeta(effective: EffectiveColorMode, darkStyle: DarkThemeStyle = DEFAULT_DARK_THEME_STYLE): void {
  if (typeof document === 'undefined') return;
  const color =
    effective === 'dark'
      ? (darkStyle === 'idea' ? '#2b2d30' : '#262624')
      : '#F3F6F8';
  let meta = document.querySelector('meta[name="theme-color"][data-dynamic-theme="true"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('data-dynamic-theme', 'true');
    document.head?.appendChild(meta);
  }
  meta.setAttribute('content', color);
}

let themeSwitchCleanupRaf1 = 0;
let themeSwitchCleanupRaf2 = 0;
let themeSwitchCleanupTimer: ReturnType<typeof setTimeout> | null = null;

function clearThemeSwitchingFlag(root: HTMLElement): void {
  if (themeSwitchCleanupRaf1 && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(themeSwitchCleanupRaf1);
    themeSwitchCleanupRaf1 = 0;
  }
  if (themeSwitchCleanupRaf2 && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(themeSwitchCleanupRaf2);
    themeSwitchCleanupRaf2 = 0;
  }
  if (themeSwitchCleanupTimer !== null) {
    clearTimeout(themeSwitchCleanupTimer);
    themeSwitchCleanupTimer = null;
  }
  root.removeAttribute('data-theme-switching');
}

function runWithInstantThemeSnap(root: HTMLElement, mutate: () => void): void {
  clearThemeSwitchingFlag(root);
  // Use a dedicated data attribute (not `class`) so class-watching MutationObservers
  // do not fire spurious extra callbacks on add/remove.
  root.setAttribute('data-theme-switching', '1');
  mutate();
  if (typeof requestAnimationFrame === 'function') {
    themeSwitchCleanupRaf1 = requestAnimationFrame(() => {
      themeSwitchCleanupRaf1 = 0;
      themeSwitchCleanupRaf2 = requestAnimationFrame(() => {
        themeSwitchCleanupRaf2 = 0;
        clearThemeSwitchingFlag(root);
      });
    });
  }
  themeSwitchCleanupTimer = setTimeout(() => {
    clearThemeSwitchingFlag(root);
  }, 80);
}

export function applyDarkThemeStyle(
  style: DarkThemeStyle,
  options?: { persist?: boolean; emit?: boolean; instantSnap?: boolean }
): DarkThemeStyle {
  const normalized = normalizeDarkThemeStyle(style);
  const persist = options?.persist ?? false;
  const emit = options?.emit ?? true;
  const instantSnap = options?.instantSnap ?? true;
  if (persist) {
    saveDarkThemeStyle(normalized);
  }

  let effective: EffectiveColorMode = 'light';
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    const prevStyle = root.getAttribute('data-dark-style');
    const applyAttr = () => {
      root.setAttribute('data-dark-style', normalized);
      effective =
        root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark'
          ? 'dark'
          : 'light';
      syncThemeColorMeta(effective, normalized);
    };
    if (instantSnap && prevStyle && prevStyle !== normalized) {
      runWithInstantThemeSnap(root, applyAttr);
    } else {
      applyAttr();
    }
  }

  if (typeof window !== 'undefined') {
    const setTitleBarTheme = (window as any).electronAPI?.setTitleBarTheme;
    if (typeof setTitleBarTheme === 'function') {
      try {
        Promise.resolve(setTitleBarTheme(effective, normalized)).catch(() => {});
      } catch {
        // Ignore bridge errors in non-desktop environments
      }
    }
  }

  if (emit && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(APPEARANCE_MODE_UPDATED_EVENT, {
        detail: { mode: loadAppearanceMode(), effective, darkStyle: normalized }
      })
    );
  }

  return normalized;
}

export function applyAppearanceMode(
  mode: AppearanceMode,
  options?: { persist?: boolean; emit?: boolean; systemPrefersDark?: boolean; darkStyle?: DarkThemeStyle }
): EffectiveColorMode {
  const normalized = normalizeAppearanceMode(mode);
  const persist = options?.persist ?? false;
  const emit = options?.emit ?? true;
  if (persist) {
    saveAppearanceMode(normalized);
  }

  const darkStyle = normalizeDarkThemeStyle(options?.darkStyle ?? loadDarkThemeStyle());
  const prefersDark =
    typeof options?.systemPrefersDark === 'boolean'
      ? options.systemPrefersDark
      : getSystemPrefersDark();
  const effective = resolveEffectiveColorMode(normalized, prefersDark);

  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    root.classList.toggle('dark', effective === 'dark');
    root.setAttribute('data-color-mode', effective);
    root.setAttribute('data-appearance-mode', normalized);
    root.setAttribute('data-dark-style', darkStyle);
    root.style.colorScheme = effective;
    syncThemeColorMeta(effective, darkStyle);
  }

  if (typeof window !== 'undefined') {
    const setTitleBarTheme = (window as any).electronAPI?.setTitleBarTheme;
    if (typeof setTitleBarTheme === 'function') {
      try {
        Promise.resolve(setTitleBarTheme(effective, darkStyle)).catch(() => {});
      } catch {
        // Ignore bridge errors in non-desktop environments
      }
    }
  }

  if (emit && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(APPEARANCE_MODE_UPDATED_EVENT, {
        detail: { mode: normalized, effective, darkStyle }
      })
    );
  }

  return effective;
}

export function applyAppearanceModeWithTransition(
  mode: AppearanceMode,
  options?: { persist?: boolean; emit?: boolean; systemPrefersDark?: boolean }
): EffectiveColorMode {
  const normalized = normalizeAppearanceMode(mode);
  const prefersDark =
    typeof options?.systemPrefersDark === 'boolean'
      ? options.systemPrefersDark
      : getSystemPrefersDark();
  const nextEffective = resolveEffectiveColorMode(normalized, prefersDark);

  if (typeof document === 'undefined' || !document.documentElement) {
    return applyAppearanceMode(normalized, options);
  }

  const root = document.documentElement;
  const prevEffective: EffectiveColorMode =
    root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark'
      ? 'dark'
      : 'light';

  if (prevEffective === nextEffective) {
    return applyAppearanceMode(normalized, options);
  }

  // Never freeze the live viewport with document.startViewTransition():
  // full-page raster snapshots block the segmented glider's compositor slide for 260ms+.
  // Instead, snap non-glider colors atomically in 1 frame so the glider animates immediately at 60fps.
  let result: EffectiveColorMode = nextEffective;
  runWithInstantThemeSnap(root, () => {
    result = applyAppearanceMode(normalized, options);
  });
  return result;
}

let systemMediaQuery: MediaQueryList | null = null;
let systemChangeListener: ((e: MediaQueryListEvent) => void) | null = null;
let storageListener: ((e: StorageEvent) => void) | null = null;

export function initAppearanceMode(): EffectiveColorMode {
  const initialMode = loadAppearanceMode();
  const effective = applyAppearanceMode(initialMode, { persist: false, emit: false });

  if (typeof window === 'undefined') {
    return effective;
  }

  if (!systemMediaQuery && typeof window.matchMedia === 'function') {
    try {
      systemMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      systemChangeListener = (event: MediaQueryListEvent) => {
        const currentMode = loadAppearanceMode();
        if (currentMode === 'system') {
          applyAppearanceMode('system', {
            persist: false,
            emit: true,
            systemPrefersDark: event.matches
          });
        }
      };
      if (typeof systemMediaQuery.addEventListener === 'function') {
        systemMediaQuery.addEventListener('change', systemChangeListener);
      } else if (typeof (systemMediaQuery as any).addListener === 'function') {
        (systemMediaQuery as any).addListener(systemChangeListener);
      }
    } catch {
      // Ignore environments without matchMedia listener support
    }
  }

  if (!storageListener) {
    storageListener = (event: StorageEvent) => {
      if (event.key === APPEARANCE_MODE_STORAGE_KEY || event.key === DARK_THEME_STYLE_STORAGE_KEY) {
        applyAppearanceMode(loadAppearanceMode(), { persist: false, emit: true });
      }
    };
    window.addEventListener('storage', storageListener);
  }

  return effective;
}

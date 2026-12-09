declare const __APP_VERSION__: string | undefined;
declare const __APP_GITHUB_REPO__: string | undefined;

export interface GithubAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  content_type?: string;
}

export interface GithubRelease {
  tag_name: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: GithubAsset[];
}

export interface AppRuntimeInfo {
  version: string;
  platform: string;
  arch: string;
  repository: string;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'unconfigured' | 'error';
  repoSlug: string;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  notesSummary: string;
  primaryAsset: GithubAsset | null;
  secondaryAssets: GithubAsset[];
  allAssets: GithubAsset[];
  error?: string;
}

export const UPDATE_REPO_STORAGE_KEY = 'easymd_update_repo_v1';

export function parseGithubRepoSlug(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let text = input.trim();
  if (!text) return '';
  text = text.replace(/^git\+/, '').replace(/\.git$/i, '');
  text = text.replace(/^https?:\/\/github\.com\//i, '');
  text = text.replace(/^git@github\.com:/i, '');
  text = text.replace(/^\/+/, '');
  const parts = text.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const slug = `${parts[0]}/${parts[1]}`;
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug) ? slug : '';
}

export function normalizeSemver(raw: string): [number, number, number] | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
  const parts = cleaned.split('.');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = [
    Number.parseInt(parts[0] || '0', 10),
    Number.parseInt(parts[1] || '0', 10),
    Number.parseInt(parts[2] || '0', 10),
  ];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return [nums[0], nums[1], nums[2]];
}

export function compareSemver(a: string, b: string): number {
  const va = normalizeSemver(a);
  const vb = normalizeSemver(b);
  if (!va && !vb) return 0;
  if (!va) return -1;
  if (!vb) return 1;
  for (let i = 0; i < 3; i++) {
    if (va[i] > vb[i]) return 1;
    if (va[i] < vb[i]) return -1;
  }
  return 0;
}

export function isUpdateAvailable(currentVersion: string, releaseTag: string): boolean {
  return compareSemver(releaseTag, currentVersion) > 0;
}

export function formatAssetSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

export function formatPublishedDate(iso?: string): string {
  if (!iso || typeof iso !== 'string') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function selectInstallerAssets(
  assets: GithubAsset[] = [],
  platform: string = '',
  arch: string = ''
): { primary: GithubAsset | null; secondary: GithubAsset[] } {
  const downloadable = (Array.isArray(assets) ? assets : []).filter((a) => {
    const name = String(a?.name || '').toLowerCase();
    return Boolean(a?.browser_download_url) &&
      (name.endsWith('.dmg') || name.endsWith('.exe') || name.endsWith('.zip')) &&
      !name.endsWith('.blockmap');
  });

  if (downloadable.length === 0) {
    return { primary: null, secondary: [] };
  }

  const normalizedPlatform = String(platform || '').toLowerCase();
  const normalizedArch = String(arch || '').toLowerCase();

  let primary: GithubAsset | null = null;
  let ordered: GithubAsset[] = downloadable;

  if (normalizedPlatform === 'darwin') {
    const macAssets = downloadable.filter((a) => {
      const n = a.name.toLowerCase();
      return n.includes('mac') || n.endsWith('.dmg') || n.endsWith('.zip');
    });
    const archTag = normalizedArch === 'arm64' ? 'arm64' : 'x64';
    primary =
      macAssets.find((a) => a.name.toLowerCase().endsWith('.dmg') && a.name.toLowerCase().includes(archTag)) ||
      macAssets.find((a) => a.name.toLowerCase().endsWith('.dmg')) ||
      macAssets.find((a) => a.name.toLowerCase().endsWith('.zip') && a.name.toLowerCase().includes(archTag)) ||
      macAssets[0] ||
      downloadable[0];
    ordered = macAssets.length > 0 ? macAssets : downloadable;
  } else if (normalizedPlatform === 'win32') {
    const winAssets = downloadable.filter((a) => a.name.toLowerCase().endsWith('.exe'));
    primary =
      winAssets.find((a) => a.name.toLowerCase().includes('-nsis.exe')) ||
      winAssets.find((a) => a.name.toLowerCase().includes('-portable.exe')) ||
      winAssets[0] ||
      downloadable[0];
    ordered = winAssets.length > 0 ? winAssets : downloadable;
  } else {
    primary =
      downloadable.find((a) => a.name.toLowerCase().endsWith('.dmg')) ||
      downloadable.find((a) => a.name.toLowerCase().endsWith('.exe')) ||
      downloadable[0];
  }

  const secondary = ordered.filter((a) => a !== primary);
  return { primary, secondary };
}

export function extractReleaseNotesSummary(body?: string, maxLines = 8): string {
  if (!body || typeof body !== 'string') return '';
  const skipSectionHeaders = [
    /^###\s+macOS 安装包/,
    /^###\s+Windows 安装包/,
    /^###\s+内置完整能力/,
    /^##\s+EasyMD\s+v[\d.]+\s+桌面客户端安装包/,
    /^>\s*本次构建由\s*GitHub Actions/,
  ];

  const lines = body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd());

  const kept: string[] = [];
  let skippingAutoTemplate = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (kept.length > 0 && kept[kept.length - 1] !== '' && !skippingAutoTemplate) {
        kept.push('');
      }
      continue;
    }

    if (skipSectionHeaders.some((re) => re.test(trimmed))) {
      skippingAutoTemplate = true;
      continue;
    }

    if (/^##\s+What's Changed/i.test(trimmed) || /^###\s+更新内容/.test(trimmed)) {
      skippingAutoTemplate = false;
      continue;
    }

    if (trimmed.startsWith('**Full Changelog**')) {
      skippingAutoTemplate = false;
      continue;
    }

    if (skippingAutoTemplate) {
      if (/^##\s+/.test(trimmed)) {
        skippingAutoTemplate = false;
        kept.push(trimmed.replace(/^#+\s*/, ''));
      }
      continue;
    }

    // Simplify GitHub PR links cleanly for compact display
    const compact = trimmed
      .replace(/^[-*]\s+/, '• ')
      .replace(/\s+by\s+@\S+\s+in\s+https?:\/\/\S+$/i, '')
      .replace(/\s*\(#\d+\)$/, '');
    if (compact) kept.push(compact);
    if (kept.filter(Boolean).length >= maxLines) break;
  }

  return kept.join('\n').trim();
}

export function getSavedUpdateRepoOverride(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return parseGithubRepoSlug(localStorage.getItem(UPDATE_REPO_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveUpdateRepoOverride(rawRepo: string): string {
  const slug = parseGithubRepoSlug(rawRepo);
  try {
    if (typeof localStorage !== 'undefined') {
      if (slug) {
        localStorage.setItem(UPDATE_REPO_STORAGE_KEY, slug);
      } else {
        localStorage.removeItem(UPDATE_REPO_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage quota errors
  }
  return slug;
}

export function getBuildTimeAppVersion(): string {
  return (typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__) ? String(__APP_VERSION__).replace(/^v/i, '') : '1.0.0';
}

export function getBuildTimeRepoSlug(): string {
  return (typeof __APP_GITHUB_REPO__ !== 'undefined' && __APP_GITHUB_REPO__)
    ? parseGithubRepoSlug(String(__APP_GITHUB_REPO__))
    : '';
}

export function resolveRuntimePlatformFallback(): { platform: string; arch: string } {
  if (typeof navigator === 'undefined') return { platform: '', arch: '' };
  const ua = navigator.userAgent || '';
  if (/Mac/i.test(ua)) {
    return { platform: 'darwin', arch: 'arm64' };
  }
  if (/Win/i.test(ua)) {
    return { platform: 'win32', arch: 'x64' };
  }
  return { platform: '', arch: '' };
}

export async function getDesktopAppInfo(): Promise<AppRuntimeInfo> {
  const buildVersion = getBuildTimeAppVersion();
  const buildRepo = getBuildTimeRepoSlug();
  const fallbackPlat = resolveRuntimePlatformFallback();

  if (typeof window !== 'undefined' && (window as any).electronAPI?.getAppInfo) {
    try {
      const info = await (window as any).electronAPI.getAppInfo();
      return {
        version: String(info?.version || buildVersion).replace(/^v/i, ''),
        platform: String(info?.platform || (window as any).electronAPI?.platform || fallbackPlat.platform),
        arch: String(info?.arch || (window as any).electronAPI?.arch || fallbackPlat.arch),
        repository: parseGithubRepoSlug(info?.repository || '') || buildRepo,
      };
    } catch {
      // fall through to build metadata
    }
  }

  return {
    version: buildVersion,
    platform: (typeof window !== 'undefined' && (window as any).electronAPI?.platform) || fallbackPlat.platform,
    arch: (typeof window !== 'undefined' && (window as any).electronAPI?.arch) || fallbackPlat.arch,
    repository: buildRepo,
  };
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url.trim())) return false;
  const cleanUrl = url.trim();
  if (typeof window !== 'undefined' && (window as any).electronAPI?.openExternal) {
    try {
      const res = await (window as any).electronAPI.openExternal(cleanUrl);
      if (res?.success) return true;
    } catch {
      // fall back below
    }
  }
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = cleanUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }
  return false;
}

export function formatAssetDisplayLabel(asset: GithubAsset): string {
  const name = String(asset?.name || '').toLowerCase();
  const size = formatAssetSize(asset?.size);
  const suffix = size ? ` · ${size}` : '';
  if (name.endsWith('.dmg')) {
    if (name.includes('arm64')) return `macOS Apple Silicon (.dmg)${suffix}`;
    if (name.includes('x64')) return `macOS Intel (.dmg)${suffix}`;
    return `macOS 安装包 (.dmg)${suffix}`;
  }
  if (name.endsWith('-nsis.exe')) return `Windows 安装版 (.exe)${suffix}`;
  if (name.endsWith('-portable.exe')) return `Windows 便携版 (.exe)${suffix}`;
  if (name.endsWith('.exe')) return `Windows (.exe)${suffix}`;
  if (name.endsWith('.zip')) {
    if (name.includes('arm64')) return `macOS Apple Silicon (.zip)${suffix}`;
    if (name.includes('x64')) return `macOS Intel (.zip)${suffix}`;
    return `macOS 压缩包 (.zip)${suffix}`;
  }
  return `${asset?.name || '安装包'}${suffix}`;
}

export async function checkGithubReleaseUpdate(options: {
  currentVersion: string;
  repoSlug: string;
  platform?: string;
  arch?: string;
  fetchImpl?: typeof fetch;
}): Promise<UpdateCheckResult> {
  const currentVersion = String(options.currentVersion || '1.0.0').replace(/^v/i, '');
  const repoSlug = parseGithubRepoSlug(options.repoSlug || '');
  const fetchFn = options.fetchImpl || fetch;

  if (!repoSlug) {
    return {
      status: 'unconfigured',
      repoSlug: '',
      currentVersion,
      latestVersion: '',
      releaseName: '',
      releaseUrl: '',
      publishedAt: '',
      notesSummary: '',
      primaryAsset: null,
      secondaryAssets: [],
      allAssets: [],
    };
  }

  const headers = {
    Accept: 'application/vnd.github+json',
  };

  try {
    let release: GithubRelease | null = null;
    let res = await fetchFn(`https://api.github.com/repos/${repoSlug}/releases/latest`, { headers });

    if (res.status === 404) {
      res = await fetchFn(`https://api.github.com/repos/${repoSlug}/releases?per_page=1`, { headers });
      if (res.ok) {
        const list = (await res.json()) as GithubRelease[];
        release = Array.isArray(list) ? (list.find((r) => !r.draft) || null) : null;
      }
    } else if (res.ok) {
      release = (await res.json()) as GithubRelease;
    }

    if (!res.ok) {
      const msg = res.status === 403
        ? 'GitHub API 请求频率受限，请稍后再试'
        : res.status === 404
          ? '无法读取 Release（仓库为私有或暂无已发布版本）'
          : `检查失败 (HTTP ${res.status})`;
      return {
        status: 'error',
        repoSlug,
        currentVersion,
        latestVersion: '',
        releaseName: '',
        releaseUrl: `https://github.com/${repoSlug}/releases`,
        publishedAt: '',
        notesSummary: '',
        primaryAsset: null,
        secondaryAssets: [],
        allAssets: [],
        error: msg,
      };
    }

    if (!release || !release.tag_name) {
      return {
        status: 'error',
        repoSlug,
        currentVersion,
        latestVersion: '',
        releaseName: '',
        releaseUrl: `https://github.com/${repoSlug}/releases`,
        publishedAt: '',
        notesSummary: '',
        primaryAsset: null,
        secondaryAssets: [],
        allAssets: [],
        error: '仓库暂无已发布的 Release 版本',
      };
    }

    const latestVersion = String(release.tag_name).replace(/^v/i, '');
    const hasUpdate = isUpdateAvailable(currentVersion, release.tag_name);
    const allAssets = Array.isArray(release.assets) ? release.assets : [];
    const { primary, secondary } = selectInstallerAssets(
      allAssets,
      options.platform || '',
      options.arch || ''
    );

    return {
      status: hasUpdate ? 'update-available' : 'up-to-date',
      repoSlug,
      currentVersion,
      latestVersion,
      releaseName: release.name || release.tag_name,
      releaseUrl: release.html_url || `https://github.com/${repoSlug}/releases/tag/${release.tag_name}`,
      publishedAt: formatPublishedDate(release.published_at),
      notesSummary: extractReleaseNotesSummary(release.body),
      primaryAsset: primary,
      secondaryAssets: secondary,
      allAssets,
    };
  } catch (err: any) {
    return {
      status: 'error',
      repoSlug,
      currentVersion,
      latestVersion: '',
      releaseName: '',
      releaseUrl: `https://github.com/${repoSlug}/releases`,
      publishedAt: '',
      notesSummary: '',
      primaryAsset: null,
      secondaryAssets: [],
      allAssets: [],
      error: err?.message ? `网络请求失败：${err.message}` : '网络请求失败，请检查网络连接',
    };
  }
}

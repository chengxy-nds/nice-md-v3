import { desktopResilientFetch } from './desktopHttp.js';

declare const __APP_VERSION__: string | undefined;
declare const __APP_GITHUB_REPO__: string | undefined;

export interface GithubAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  content_type?: string;
  sha256?: string;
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
export const DEFAULT_UPDATE_SITE_URL = 'https://easymd.xiaofucode.com';
export const DEFAULT_GITHUB_REPO_SLUG = 'chengxy-nds/nice-md-v3';

export interface UpdateDownloadProgress {
  state: 'idle' | 'downloading' | 'completed' | 'error' | 'canceled';
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  fileName: string;
  filePath: string;
  version: string;
  error?: string;
}

export function computeDownloadPercent(receivedBytes: number, totalBytes: number): number {
  if (!Number.isFinite(receivedBytes) || receivedBytes <= 0) return 0;
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return 0;
  const raw = Math.round((receivedBytes / totalBytes) * 100);
  return Math.max(0, Math.min(100, raw));
}

export function formatDownloadBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

export function formatDownloadSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || !Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  if (bytesPerSecond >= 1024) return `${Math.round(bytesPerSecond / 1024)} KB/s`;
  return `${Math.round(bytesPerSecond)} B/s`;
}

export function buildBorderProgressDashOffset(percent: number, perimeter: number): number {
  if (!Number.isFinite(perimeter) || perimeter <= 0) return 0;
  const clamped = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
  return Number((perimeter * (1 - clamped / 100)).toFixed(2));
}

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
      !name.includes('extension') &&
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
      return !n.includes('extension') && (n.includes('mac') || n.endsWith('.dmg') || n.endsWith('.zip'));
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
    /^###\s+浏览器插件/,
    /^###\s+内置完整能力/,
    /^##\s+EasyMD\s+v[\d.]+\s+桌面客户端/,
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
  const fromBuild =
    typeof __APP_GITHUB_REPO__ !== 'undefined' && __APP_GITHUB_REPO__
      ? parseGithubRepoSlug(String(__APP_GITHUB_REPO__))
      : '';
  return fromBuild || DEFAULT_GITHUB_REPO_SLUG;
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
    if (name.includes('extension')) return `Chrome / Edge 浏览器插件 (.zip)${suffix}`;
    if (name.includes('arm64')) return `macOS Apple Silicon (.zip)${suffix}`;
    if (name.includes('x64')) return `macOS Intel (.zip)${suffix}`;
    return `macOS 压缩包 (.zip)${suffix}`;
  }
  return `${asset?.name || '安装包'}${suffix}`;
}

export function synthesizeReleaseAssets(repoSlug: string, tag: string): GithubAsset[] {
  const cleanTag = String(tag || '').trim();
  const version = cleanTag.replace(/^v/i, '');
  if (!repoSlug || !version) return [];
  const base = `https://github.com/${repoSlug}/releases/download/${encodeURIComponent(cleanTag)}`;
  const names = [
    `EasyMD-${version}-mac-arm64.dmg`,
    `EasyMD-${version}-mac-x64.dmg`,
    `EasyMD-${version}-mac-arm64.zip`,
    `EasyMD-${version}-mac-x64.zip`,
    `EasyMD-${version}-win-x64-nsis.exe`,
    `EasyMD-${version}-win-x64-portable.exe`,
  ];
  return names.map((name) => ({
    name,
    browser_download_url: `${base}/${encodeURIComponent(name)}`,
  }));
}

export function parseLatestManifestJson(raw: unknown, repoSlug: string): GithubRelease | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, any>;
  const tag = String(obj.tag || obj.tag_name || (obj.version ? `v${String(obj.version).replace(/^v/i, '')}` : '')).trim();
  if (!tag || !normalizeSemver(tag)) return null;
  const assets = Array.isArray(obj.assets)
    ? obj.assets
        .filter((a) => a && typeof a.name === 'string' && typeof a.browser_download_url === 'string')
        .map((a) => ({
          name: a.name,
          browser_download_url: a.browser_download_url,
          size: typeof a.size === 'number' ? a.size : undefined,
          ...(typeof a.sha256 === 'string' && a.sha256.trim() ? { sha256: a.sha256.trim() } : {}),
        }))
    : [];
  return {
    tag_name: tag,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `EasyMD ${tag}`,
    body: typeof obj.notes === 'string' ? obj.notes : (typeof obj.body === 'string' ? obj.body : ''),
    html_url: typeof obj.releaseUrl === 'string' && obj.releaseUrl.trim()
      ? obj.releaseUrl.trim()
      : `https://github.com/${repoSlug}/releases/tag/${tag}`,
    published_at: typeof obj.publishedAt === 'string'
      ? obj.publishedAt
      : (typeof obj.published_at === 'string' ? obj.published_at : ''),
    assets: assets.length > 0 ? assets : synthesizeReleaseAssets(repoSlug, tag),
  };
}

export function parseReleasesAtomFeed(xml: string, repoSlug: string): GithubRelease | null {
  if (!xml || typeof xml !== 'string') return null;
  const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  for (const entry of entries) {
    const linkMatch =
      entry.match(/<link[^>]+href=["']([^"']*\/releases\/tag\/([^"'/?#]+))["']/i) ||
      entry.match(/<id>[^<]*\/Repository\/\d+\/([^<\s]+)<\/id>/i);
    if (!linkMatch) continue;
    const rawTag = decodeURIComponent((linkMatch[2] || linkMatch[1] || '').trim());
    if (!rawTag || !normalizeSemver(rawTag)) continue;
    const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const updatedMatch = entry.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i);
    const releaseName = titleMatch
      ? titleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()
      : rawTag;
    const publishedAt = updatedMatch ? updatedMatch[1].trim() : '';
    return {
      tag_name: rawTag,
      name: releaseName || rawTag,
      body: '',
      html_url: `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(rawTag)}`,
      published_at: publishedAt,
      assets: synthesizeReleaseAssets(repoSlug, rawTag),
    };
  }
  return null;
}

function buildSuccessUpdateResult(
  release: GithubRelease,
  repoSlug: string,
  currentVersion: string,
  platform: string,
  arch: string
): UpdateCheckResult {
  const latestVersion = String(release.tag_name).replace(/^v/i, '');
  const hasUpdate = isUpdateAvailable(currentVersion, release.tag_name);
  const allAssets = Array.isArray(release.assets) && release.assets.length > 0
    ? release.assets
    : synthesizeReleaseAssets(repoSlug, release.tag_name);
  const { primary, secondary } = selectInstallerAssets(allAssets, platform, arch);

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
}

export async function checkGithubReleaseUpdate(options: {
  currentVersion: string;
  repoSlug: string;
  platform?: string;
  arch?: string;
  manifestBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<UpdateCheckResult> {
  const currentVersion = String(options.currentVersion || '1.0.0').replace(/^v/i, '');
  const repoSlug = parseGithubRepoSlug(options.repoSlug || '');
  const fetchFn = options.fetchImpl || (desktopResilientFetch as unknown as typeof fetch);
  const platform = options.platform || '';
  const arch = options.arch || '';
  const manifestBaseUrl =
    options.manifestBaseUrl !== undefined
      ? String(options.manifestBaseUrl).trim().replace(/\/+$/, '')
      : DEFAULT_UPDATE_SITE_URL;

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

  let lastNetworkError = '';

  // Tier 0: Self-hosted version endpoint on easymd.xiaofucode.com (CDN cached, zero GitHub API rate limit)
  if (manifestBaseUrl) {
    const siteEndpoints = [
      `${manifestBaseUrl}/api/latest-version?repo=${encodeURIComponent(repoSlug)}`,
      `${manifestBaseUrl}/latest-version.json`,
    ];
    for (const endpoint of siteEndpoints) {
      try {
        const siteRes = await fetchFn(endpoint, {
          headers: { Accept: 'application/json' },
        });
        if (siteRes.ok) {
          const json = await siteRes.json().catch(() => null);
          const siteRelease = parseLatestManifestJson(json, repoSlug);
          if (siteRelease) {
            return buildSuccessUpdateResult(siteRelease, repoSlug, currentVersion, platform, arch);
          }
        }
      } catch (err: any) {
        if (!lastNetworkError && err?.message) {
          lastNetworkError = err.message;
        }
      }
    }
  }

  // Tier 1: Rate-limit-free GitHub Releases CDN manifest (`latest.json` uploaded by CI) + VPN-free domestic mirrors
  const manifestUrls = [
    `https://github.com/${repoSlug}/releases/latest/download/latest.json`,
    `https://gh-proxy.com/https://github.com/${repoSlug}/releases/latest/download/latest.json`,
    `https://ghfast.top/https://github.com/${repoSlug}/releases/latest/download/latest.json`,
  ];
  for (const manifestUrl of manifestUrls) {
    try {
      const manifestRes = await fetchFn(manifestUrl, {
        headers: { Accept: 'application/json' },
      });
      if (manifestRes.ok) {
        const json = await manifestRes.json().catch(() => null);
        const manifestRelease = parseLatestManifestJson(json, repoSlug);
        if (manifestRelease) {
          return buildSuccessUpdateResult(manifestRelease, repoSlug, currentVersion, platform, arch);
        }
      }
    } catch {
      // Try next mirror / fall through to Tier 2
    }
  }

  // Tier 2: Rate-limit-free public GitHub Releases Atom feed (bypasses 60/hr REST API 403 limit)
  try {
    const atomRes = await fetchFn(`https://github.com/${repoSlug}/releases.atom`, {
      headers: { Accept: 'application/atom+xml, application/xml, text/xml' },
    });
    if (atomRes.ok) {
      const xml = await atomRes.text();
      const atomRelease = parseReleasesAtomFeed(xml, repoSlug);
      if (atomRelease) {
        return buildSuccessUpdateResult(atomRelease, repoSlug, currentVersion, platform, arch);
      }
    }
  } catch (err: any) {
    if (!lastNetworkError && err?.message) {
      lastNetworkError = err.message;
    }
  }

  // Tier 3: GitHub Releases REST API fallback
  const apiHeaders = {
    Accept: 'application/vnd.github+json',
  };
  let apiErrorStatus = 0;

  try {
    let release: GithubRelease | null = null;
    let res = await fetchFn(`https://api.github.com/repos/${repoSlug}/releases/latest`, { headers: apiHeaders });

    if (res.status === 404) {
      res = await fetchFn(`https://api.github.com/repos/${repoSlug}/releases?per_page=1`, { headers: apiHeaders });
      if (res.ok) {
        const list = (await res.json()) as GithubRelease[];
        release = Array.isArray(list) ? (list.find((r) => !r.draft) || null) : null;
      }
    } else if (res.ok) {
      release = (await res.json()) as GithubRelease;
    }

    if (res.ok && release && release.tag_name) {
      return buildSuccessUpdateResult(release, repoSlug, currentVersion, platform, arch);
    }
    apiErrorStatus = res.status;
  } catch (err: any) {
    lastNetworkError = err?.message || lastNetworkError;
  }

  const msg = apiErrorStatus === 403 || apiErrorStatus === 429
    ? '暂时无法连接更新服务，请稍后重试'
    : apiErrorStatus === 404
      ? '暂未检测到已发布的客户端版本'
      : apiErrorStatus
        ? `检查更新失败 (HTTP ${apiErrorStatus})`
        : (lastNetworkError ? `网络请求失败：${lastNetworkError}` : '网络请求失败，请检查网络连接');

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

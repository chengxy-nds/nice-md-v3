export const config = {
  runtime: 'edge',
};

/**
 * Self-hosted Desktop Update Version Check Endpoint (`https://easymd.xiaofucode.com/api/latest-version`).
 *
 * Clients query this CDN-cached endpoint instead of hitting GitHub's 60 req/hr
 * unauthenticated REST API directly, completely eliminating 403 rate-limit errors.
 * Installers are still downloaded directly from GitHub Releases CDN (`browser_download_url`).
 */

const DEFAULT_REPO_SLUG = 'chengxy-nds/nice-md-v3';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400',
};

function parseRepoSlug(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();
  if (!text) return '';
  text = text.replace(/^git\+/, '').replace(/\.git$/i, '');
  text = text.replace(/^https?:\/\/github\.com\//i, '').replace(/^git@github\.com:/i, '');
  const parts = text.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const slug = `${parts[0]}/${parts[1]}`;
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug) ? slug : '';
}

function synthesizeReleaseAssets(repoSlug, tag) {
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

function normalizeManifestPayload(raw, repoSlug) {
  if (!raw || typeof raw !== 'object') return null;
  const tag = String(
    raw.tag || raw.tag_name || (raw.version ? `v${String(raw.version).replace(/^v/i, '')}` : '')
  ).trim();
  const version = tag.replace(/^v/i, '');
  if (!version || !/^\d+\.\d+(\.\d+)?/.test(version)) return null;

  const assets = Array.isArray(raw.assets)
    ? raw.assets
        .filter((a) => a && typeof a.name === 'string' && typeof a.browser_download_url === 'string')
        .map((a) => ({
          name: a.name,
          browser_download_url: a.browser_download_url,
          ...(typeof a.size === 'number' ? { size: a.size } : {}),
          ...(typeof a.sha256 === 'string' && a.sha256.trim() ? { sha256: a.sha256.trim() } : {}),
        }))
    : [];

  return {
    version,
    tag,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `EasyMD ${tag}`,
    publishedAt:
      typeof raw.publishedAt === 'string'
        ? raw.publishedAt
        : typeof raw.published_at === 'string'
          ? raw.published_at
          : '',
    releaseUrl:
      typeof raw.releaseUrl === 'string' && raw.releaseUrl.trim()
        ? raw.releaseUrl.trim()
        : typeof raw.html_url === 'string' && raw.html_url.trim()
          ? raw.html_url.trim()
          : `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(tag)}`,
    notes: typeof raw.notes === 'string' ? raw.notes : typeof raw.body === 'string' ? raw.body : '',
    assets: assets.length > 0 ? assets : synthesizeReleaseAssets(repoSlug, tag),
  };
}

function parseAtomFeed(xml, repoSlug) {
  if (!xml || typeof xml !== 'string') return null;
  const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  for (const entry of entries) {
    const linkMatch =
      entry.match(/<link[^>]+href=["']([^"']*\/releases\/tag\/([^"'/?#]+))["']/i) ||
      entry.match(/<id>[^<]*\/Repository\/\d+\/([^<\s]+)<\/id>/i);
    if (!linkMatch) continue;
    const rawTag = decodeURIComponent((linkMatch[2] || linkMatch[1] || '').trim());
    const version = rawTag.replace(/^v/i, '');
    if (!/^\d+\.\d+(\.\d+)?/.test(version)) continue;
    const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const updatedMatch = entry.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i);
    const name = titleMatch
      ? titleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()
      : rawTag;
    const publishedAt = updatedMatch ? updatedMatch[1].trim() : '';
    return {
      version,
      tag: rawTag,
      name: name || rawTag,
      publishedAt,
      releaseUrl: `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(rawTag)}`,
      notes: '',
      assets: synthesizeReleaseAssets(repoSlug, rawTag),
    };
  }
  return null;
}

async function fetchLatestManifestForRepo(repoSlug, origin = '') {
  // 1. GitHub Releases CDN `latest.json` (no API rate limit, exact sizes & URLs)
  try {
    const res = await fetch(`https://github.com/${repoSlug}/releases/latest/download/latest.json`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'EasyMD-Version-Service/1.0',
      },
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      const manifest = normalizeManifestPayload(json, repoSlug);
      if (manifest) return manifest;
    }
  } catch {
    // Fall through
  }

  // 2. GitHub Releases Atom feed (public, no 60/hr API rate limit)
  try {
    const atomRes = await fetch(`https://github.com/${repoSlug}/releases.atom`, {
      headers: {
        Accept: 'application/atom+xml, application/xml, text/xml',
        'User-Agent': 'EasyMD-Version-Service/1.0',
      },
    });
    if (atomRes.ok) {
      const xml = await atomRes.text();
      const manifest = parseAtomFeed(xml, repoSlug);
      if (manifest) return manifest;
    }
  } catch {
    // Fall through
  }

  // 3. GitHub REST API (uses GITHUB_TOKEN on server if configured)
  try {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'EasyMD-Version-Service/1.0',
    };
    const token =
      typeof process !== 'undefined' && process.env
        ? process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ''
        : '';
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const apiRes = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, {
      headers,
    });
    if (apiRes.ok) {
      const json = await apiRes.json().catch(() => null);
      const manifest = normalizeManifestPayload(json, repoSlug);
      if (manifest) return manifest;
    }
  } catch {
    // Fall through
  }

  // 4. Static site manifest fallback (`/latest-version.json`)
  if (origin) {
    try {
      const staticRes = await fetch(`${origin}/latest-version.json`, {
        headers: { Accept: 'application/json' },
      });
      if (staticRes.ok) {
        const json = await staticRes.json().catch(() => null);
        const manifest = normalizeManifestPayload(json, repoSlug);
        if (manifest) return manifest;
      }
    } catch {
      // Fall through
    }
  }

  return null;
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...CORS_HEADERS,
      },
    });
  }

  const reqUrl = new URL(req.url);
  const requestedRepo = parseRepoSlug(reqUrl.searchParams.get('repo') || '');
  const envRepo =
    typeof process !== 'undefined' && process.env
      ? parseRepoSlug(process.env.GITHUB_REPOSITORY || process.env.VITE_GITHUB_REPO || '')
      : '';
  const repoSlug = requestedRepo || envRepo || DEFAULT_REPO_SLUG;

  const manifest = await fetchLatestManifestForRepo(repoSlug, reqUrl.origin);
  if (!manifest) {
    return new Response(
      JSON.stringify({ error: '暂时无法获取最新版本信息，请稍后再试', repoSlug }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
          ...CORS_HEADERS,
        },
      }
    );
  }

  return new Response(
    JSON.stringify({
      ...manifest,
      repoSlug,
      source: 'easymd-site',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        // Cache at Vercel Edge CDN for 5 minutes so thousands of desktop clients never hit GitHub rate limits
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
        ...CORS_HEADERS,
      },
    }
  );
}

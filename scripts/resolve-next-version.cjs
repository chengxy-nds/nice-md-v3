/**
 * Automatically resolves the next semantic Release version for GitHub Actions.
 * - On manual `v*` tag push: uses that exact tag version.
 * - On every branch push / manual dispatch: increments the patch version above
 *   the highest existing `vX.Y.Z` tag (or `package.json` version), so every push
 *   publishes an upgraded GitHub Release without extra bot commits to main.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^refs\/tags\//, '').replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function formatSemver(v) {
  return `${v.major}.${v.minor}.${v.patch}`;
}

function computeNextVersion({ packageVersion = '1.0.0', existingTags = [], ref = '' }) {
  const refTag = typeof ref === 'string' && ref.startsWith('refs/tags/v')
    ? parseSemver(ref)
    : null;
  if (refTag) {
    const version = formatSemver(refTag);
    return { version, tag: `v${version}`, fromTag: true };
  }

  const pkgVer = parseSemver(packageVersion) || { major: 1, minor: 0, patch: 0 };
  let maxTagVer = null;

  for (const tag of existingTags) {
    const parsed = parseSemver(tag);
    if (!parsed) continue;
    if (!maxTagVer || compareSemver(parsed, maxTagVer) > 0) {
      maxTagVer = parsed;
    }
  }

  let nextVer;
  if (!maxTagVer) {
    nextVer = { major: pkgVer.major, minor: pkgVer.minor, patch: pkgVer.patch + 1 };
  } else if (compareSemver(pkgVer, maxTagVer) > 0) {
    nextVer = pkgVer;
  } else {
    nextVer = { major: maxTagVer.major, minor: maxTagVer.minor, patch: maxTagVer.patch + 1 };
  }

  const version = formatSemver(nextVer);
  return { version, tag: `v${version}`, fromTag: false };
}

function collectGitTags(cwd) {
  const tags = new Set();

  try {
    const remoteOut = execFileSync('git', ['ls-remote', '--tags', '--refs', 'origin', 'v*'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 15000,
    });
    for (const line of remoteOut.split(/\r?\n/)) {
      const m = /refs\/tags\/(v\d+\.\d+\.\d+)$/.exec(line.trim());
      if (m) tags.add(m[1]);
    }
  } catch {}

  try {
    const localOut = execFileSync('git', ['tag', '-l', 'v*'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });
    for (const line of localOut.split(/\r?\n/)) {
      const t = line.trim();
      if (t) tags.add(t);
    }
  } catch {}

  return Array.from(tags);
}

async function collectGitHubReleaseTags(repo, token) {
  if (!repo || !token) return [];
  const tags = [];
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=50`, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'EasyMD-Release-Resolver',
      },
    });
    if (!res.ok) return [];
    const list = await res.json();
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item && typeof item.tag_name === 'string') {
          tags.push(item.tag_name);
        }
      }
    }
  } catch {}
  return tags;
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const gitTags = collectGitTags(rootDir);
  const apiTags = await collectGitHubReleaseTags(
    process.env.GITHUB_REPOSITORY,
    process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  );

  const result = computeNextVersion({
    packageVersion: pkg.version || '1.0.0',
    existingTags: [...gitTags, ...apiTags],
    ref: process.env.GITHUB_REF || '',
  });

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${result.version}\ntag=${result.tag}\nfrom_tag=${result.fromTag}\n`,
      'utf8'
    );
  }

  console.log(`[release-version] resolved version=${result.version} tag=${result.tag} (existing tags checked: ${gitTags.length + apiTags.length})`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[release-version] failed:', err);
    process.exit(1);
  });
}

module.exports = {
  parseSemver,
  compareSemver,
  formatSemver,
  computeNextVersion,
};

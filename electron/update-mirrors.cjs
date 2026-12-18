/**
 * VPN-free GitHub Release Mirror Resolver & Happy-Eyeballs Downloader
 *
 * Allows desktop clients in Mainland China (without VPN) to download GitHub
 * Release installers reliably and at full speed:
 *   1. Starts direct GitHub download first (zero overhead when VPN/direct works).
 *   2. If direct does not establish valid headers within `directGraceMs` (or fails),
 *      races domestic GitHub Release acceleration mirrors in parallel and picks the
 *      first valid binary response (rejecting HTML error pages), aborting all losers.
 *   3. Verifies downloaded file SHA-256 against the signed `latest.json` digest so
 *      even mirror-accelerated downloads are cryptographically tamper-proof.
 */
const fs = require('node:fs');
const crypto = require('node:crypto');

const DEFAULT_GITHUB_RELEASE_MIRRORS = [
  { id: 'gh-proxy', label: '国内镜像 1', prefix: 'https://gh-proxy.com/' },
  { id: 'ghfast', label: '国内镜像 2', prefix: 'https://ghfast.top/' },
  { id: 'ghproxy-net', label: '国内镜像 3', prefix: 'https://ghproxy.net/' },
];

const GITHUB_RELEASE_DOWNLOAD_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/download\/.+/i;

function isGithubReleaseDownloadUrl(rawUrl) {
  return GITHUB_RELEASE_DOWNLOAD_RE.test(String(rawUrl || '').trim());
}

/**
 * Build ordered download candidates for an installer URL.
 * Only wraps canonical `https://github.com/{owner}/{repo}/releases/download/...` URLs.
 */
function buildUpdateDownloadCandidates(rawUrl, mirrors = DEFAULT_GITHUB_RELEASE_MIRRORS) {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return [];

  const candidates = [
    { id: 'direct', label: 'GitHub 直连', url: cleanUrl, isMirror: false },
  ];

  if (!isGithubReleaseDownloadUrl(cleanUrl)) {
    return candidates;
  }

  for (const m of mirrors) {
    if (!m || !m.prefix) continue;
    const prefix = m.prefix.endsWith('/') ? m.prefix : `${m.prefix}/`;
    candidates.push({
      id: m.id || prefix,
      label: m.label || '国内镜像',
      url: `${prefix}${cleanUrl}`,
      isMirror: true,
    });
  }

  return candidates;
}

/**
 * Guard against proxy/mirror services that return HTTP 200 with an HTML error/challenge page.
 */
function isValidInstallerResponse(status, contentType = '') {
  if (status < 200 || status >= 300) return false;
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) {
    return false;
  }
  return true;
}

/**
 * Happy-Eyeballs race: try direct GitHub first; if it fails fast or does not
 * respond within `directGraceMs`, launch domestic mirror candidates in parallel
 * and return the first valid binary response, aborting all losing requests.
 */
async function openFastestDownloadResponse({
  candidates,
  fetchImpl,
  validateUrl,
  signal,
  directGraceMs = 1800,
  connectTimeoutMs = 12000,
}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('没有可用的下载地址');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('缺少网络请求实现');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let mirrorsLaunched = false;
    let graceTimer = null;
    const controllers = [];
    const errors = [];
    let pendingCount = 0;

    const cleanupTimers = () => {
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
    };

    const abortAllExcept = (winnerController) => {
      for (const item of controllers) {
        if (item.controller !== winnerController) {
          try {
            item.controller.abort();
          } catch {
            // ignore
          }
        }
      }
    };

    const onParentAbort = () => {
      if (settled) return;
      settled = true;
      cleanupTimers();
      abortAllExcept(null);
      const err = new Error('DOWNLOAD_CANCELED');
      err.name = 'AbortError';
      reject(err);
    };

    if (signal) {
      if (signal.aborted) {
        onParentAbort();
        return;
      }
      signal.addEventListener('abort', onParentAbort, { once: true });
    }

    const maybeFinishWithError = () => {
      if (settled) return;
      if (!mirrorsLaunched && candidates.length > 1) {
        launchMirrors();
        return;
      }
      if (pendingCount === 0) {
        settled = true;
        cleanupTimers();
        if (signal) signal.removeEventListener('abort', onParentAbort);
        const detail = errors.length > 0 ? errors[errors.length - 1] : '所有下载线路均不可达';
        reject(new Error(`安装包下载失败（已尝试直连与国内加速镜像）：${detail}`));
      }
    };

    const attemptCandidate = (candidate) => {
      if (settled) return;
      if (typeof validateUrl === 'function') {
        const check = validateUrl(candidate.url);
        if (!check || !check.ok) {
          errors.push(`${candidate.label}: ${check?.error || '地址校验未通过'}`);
          return;
        }
      }

      const localController = new AbortController();
      controllers.push({ candidate, controller: localController });
      pendingCount += 1;

      const timeoutId = setTimeout(() => {
        try {
          localController.abort();
        } catch {
          // ignore
        }
      }, connectTimeoutMs);

      Promise.resolve()
        .then(() =>
          fetchImpl(candidate.url, {
            method: 'GET',
            redirect: 'follow',
            signal: localController.signal,
          })
        )
        .then((res) => {
          clearTimeout(timeoutId);
          if (settled) {
            try {
              res?.body?.cancel?.();
            } catch {
              // ignore
            }
            return;
          }

          if (typeof validateUrl === 'function') {
            const finalCheck = validateUrl(res.url || candidate.url);
            if (!finalCheck || !finalCheck.ok) {
              try {
                res?.body?.cancel?.();
              } catch {
                // ignore
              }
              throw new Error(`重定向目标不安全: ${finalCheck?.error || ''}`);
            }
          }

          const contentType = res.headers?.get?.('content-type') || '';
          if (!isValidInstallerResponse(res.status, contentType) || !res.body) {
            try {
              res?.body?.cancel?.();
            } catch {
              // ignore
            }
            throw new Error(`HTTP ${res.status}${contentType ? ` (${contentType})` : ''}`);
          }

          settled = true;
          cleanupTimers();
          abortAllExcept(localController);

          // Forward subsequent parent cancellation to the winning stream's controller
          if (signal) {
            signal.removeEventListener('abort', onParentAbort);
            signal.addEventListener(
              'abort',
              () => {
                try {
                  localController.abort();
                } catch {
                  // ignore
                }
              },
              { once: true }
            );
          }

          resolve({ response: res, candidate, controller: localController });
        })
        .catch((err) => {
          clearTimeout(timeoutId);
          pendingCount -= 1;
          if (!settled) {
            errors.push(`${candidate.label}: ${err?.message || '连接失败'}`);
            maybeFinishWithError();
          }
        });
    };

    const launchMirrors = () => {
      if (mirrorsLaunched || settled) return;
      mirrorsLaunched = true;
      cleanupTimers();
      for (let i = 1; i < candidates.length; i += 1) {
        attemptCandidate(candidates[i]);
      }
      if (pendingCount === 0) {
        maybeFinishWithError();
      }
    };

    // Start candidate 0 (direct) first
    attemptCandidate(candidates[0]);

    if (candidates.length > 1) {
      if (pendingCount === 0) {
        launchMirrors();
      } else {
        graceTimer = setTimeout(launchMirrors, directGraceMs);
      }
    } else if (pendingCount === 0) {
      maybeFinishWithError();
    }
  });
}

function normalizeSha256(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(clean) ? clean : '';
}

/**
 * Compute SHA-256 of a downloaded file and compare with expected digest (if provided).
 */
function verifyFileSha256(filePath, expectedSha256) {
  const expected = normalizeSha256(expectedSha256);
  if (!expected) {
    return { verified: false, skipped: true, actual: '' };
  }
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  const actual = hash.digest('hex').toLowerCase();
  if (actual !== expected) {
    return { verified: false, skipped: false, actual, expected };
  }
  return { verified: true, skipped: false, actual, expected };
}

module.exports = {
  DEFAULT_GITHUB_RELEASE_MIRRORS,
  isGithubReleaseDownloadUrl,
  buildUpdateDownloadCandidates,
  isValidInstallerResponse,
  openFastestDownloadResponse,
  normalizeSha256,
  verifyFileSha256,
};

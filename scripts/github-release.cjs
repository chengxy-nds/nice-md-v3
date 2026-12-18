/**
 * Zero-dependency GitHub Releases uploader & publisher for EasyMD desktop CI.
 *
 * Uploads macOS (.dmg/.zip) and Windows (.exe) installers directly to a draft
 * GitHub Release via the GitHub Releases REST API, completely bypassing
 * GitHub Actions Artifact storage (which has a strict 500 MB free-tier quota).
 *
 * Subcommands:
 *   node scripts/github-release.cjs create-draft
 *   node scripts/github-release.cjs upload-assets <dir>
 *   node scripts/github-release.cjs finalize
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const API_BASE = 'https://api.github.com';
const UPLOAD_BASE = 'https://uploads.github.com';
const INSTALLER_PATTERN = /\.(dmg|exe|zip)$/i;

function buildHeaders(token, extra = {}) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'EasyMD-Desktop-Release',
    ...extra,
  };
}

function appendGithubOutput(entries, outputFile = process.env.GITHUB_OUTPUT) {
  if (!outputFile) return;
  const lines = [];
  for (const [key, rawValue] of Object.entries(entries)) {
    const value = String(rawValue ?? '');
    if (value.includes('\n')) {
      const delimiter = `EOF_${crypto.randomBytes(8).toString('hex')}`;
      lines.push(`${key}<<${delimiter}\n${value}\n${delimiter}\n`);
    } else {
      lines.push(`${key}=${value}\n`);
    }
  }
  fs.appendFileSync(outputFile, lines.join(''), 'utf8');
}

function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return { sha256: hash.digest('hex'), size: buf.length, buffer: buf };
}

function buildChecksums(assetsMeta) {
  return (
    [...assetsMeta]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((item) => `${item.sha256}  ${item.name}`)
      .join('\n') + '\n'
  );
}

function buildLatestManifest({ repo, tag, version, assetsMeta, publishedAt = new Date().toISOString() }) {
  const sorted = [...assetsMeta]
    .filter((item) => INSTALLER_PATTERN.test(item.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    version,
    tag,
    name: `EasyMD ${tag}`,
    publishedAt,
    releaseUrl: `https://github.com/${repo}/releases/tag/${tag}`,
    assets: sorted.map((item) => ({
      name: item.name,
      size: item.size,
      ...(item.sha256 ? { sha256: item.sha256 } : {}),
      browser_download_url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(item.name)}`,
    })),
  };
}

function buildReleaseBody({ version, tag, sha }) {
  return [
    `## EasyMD ${tag} 桌面客户端与浏览器插件（macOS / Windows / Chrome）`,
    '',
    `> 本次构建由 GitHub Actions 自动完成（提交：\`${sha || ''}\`）。`,
    '',
    '### macOS 安装包（免费自签名版，无需购买苹果开发者账号）',
    `- **Apple Silicon（M1 / M2 / M3 / M4 芯片）**：下载 \`EasyMD-${version}-mac-arm64.dmg\``,
    `- **Intel 芯片 Mac**：下载 \`EasyMD-${version}-mac-x64.dmg\``,
    '- 双击打开 `.dmg`，将 **EasyMD** 拖入「应用程序 (Applications)」文件夹（不要直接在 DMG 里双击运行）。',
    '- **首次打开说明**：免费版未经过 $99/年苹果公证，首次打开若提示拦截，可在 **系统设置 → 隐私与安全性** 底部点「仍要打开」；或将应用先拖到桌面执行下方命令后再移入应用程序：',
    '  ```bash',
    '  xattr -rd com.apple.quarantine ~/Desktop/EasyMD.app',
    '  ```',
    '',
    '### Windows 安装包',
    `- **标准安装版（推荐）**：下载 \`EasyMD-${version}-win-x64-nsis.exe\`（可自选安装目录，自动创建桌面快捷方式）`,
    `- **免安装绿色版**：下载 \`EasyMD-${version}-win-x64-portable.exe\`（双击即用，无需安装）`,
    '',
    '### 浏览器插件（Chrome / Edge）',
    `- **完整扩展包**：下载 \`EasyMD-${version}-chrome-extension.zip\`（已内置完整 EasyMD 排版工作台）`,
    '- 解压后打开浏览器 `chrome://extensions`（或 `edge://extensions`），开启右上角「开发者模式」，点击「加载已解压的扩展程序」选择解压目录即可。',
    '- 默认小窗一键提取当前网页正文并预览/分发；点击「放大工作台」或「放大完整编辑」即可在浏览器内直接展开完整编辑器、主题配置与多平台一键同步。',
    '',
    '### 内置完整能力',
    '- 可视化自定义样式编辑 & 全套暗色兼容素材库',
    '- 公众号 / 网页文章链接采集（自动提取封面、转存图床、支持保留原样排版）',
    '- 43 个主流平台一键分发草稿（客户端免插件，浏览器插件同享）',
    '',
  ].join('\n');
}

async function apiRequest(url, options = {}, fetchImpl = globalThis.fetch, retries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchImpl(url, options);
      if (res.ok || res.status === 404) {
        return res;
      }
      const text = await res.text().catch(() => '');
      const retryable = res.status >= 500 || res.status === 429 || res.status === 408;
      if (!retryable || attempt === retries) {
        throw new Error(`GitHub API ${options.method || 'GET'} ${url} failed (${res.status}): ${text}`);
      }
      lastError = new Error(`HTTP ${res.status}: ${text}`);
    } catch (err) {
      if (attempt === retries) throw err;
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, attempt * 1500));
  }
  throw lastError;
}

async function purgeStaleArtifacts({ repo, token, fetchImpl = globalThis.fetch }) {
  try {
    const res = await fetchImpl(`${API_BASE}/repos/${repo}/actions/artifacts?per_page=100`, {
      headers: buildHeaders(token),
    });
    if (!res.ok) return 0;
    const data = await res.json();
    const artifacts = Array.isArray(data.artifacts) ? data.artifacts : [];
    let deleted = 0;
    for (const art of artifacts) {
      if (!art || !art.id || art.expired) continue;
      const delRes = await fetchImpl(`${API_BASE}/repos/${repo}/actions/artifacts/${art.id}`, {
        method: 'DELETE',
        headers: buildHeaders(token),
      });
      if (delRes.ok || delRes.status === 204) {
        deleted += 1;
      }
    }
    if (deleted > 0) {
      console.log(`[github-release] Cleaned up ${deleted} stale Actions artifact(s) to free storage quota`);
    }
    return deleted;
  } catch (err) {
    console.warn(`[github-release] Skipping stale artifact cleanup: ${err.message}`);
    return 0;
  }
}

async function ensureDraftRelease({ repo, token, tag, version, sha, fetchImpl = globalThis.fetch }) {
  const listRes = await apiRequest(
    `${API_BASE}/repos/${repo}/releases?per_page=30`,
    { headers: buildHeaders(token) },
    fetchImpl
  );
  const releases = listRes.ok ? await listRes.json() : [];
  const existing = Array.isArray(releases)
    ? releases.find((r) => r && r.tag_name === tag)
    : null;

  const body = buildReleaseBody({ version, tag, sha });

  if (existing) {
    console.log(`[github-release] Reusing existing release #${existing.id} for ${tag} (draft=${existing.draft})`);
    if (existing.draft && sha) {
      const patchRes = await apiRequest(
        `${API_BASE}/repos/${repo}/releases/${existing.id}`,
        {
          method: 'PATCH',
          headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            target_commitish: sha,
            name: `EasyMD ${tag}`,
            body,
          }),
        },
        fetchImpl
      );
      if (patchRes.ok) {
        return patchRes.json();
      }
    }
    return existing;
  }

  const createRes = await apiRequest(
    `${API_BASE}/repos/${repo}/releases`,
    {
      method: 'POST',
      headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        tag_name: tag,
        target_commitish: sha || undefined,
        name: `EasyMD ${tag}`,
        body,
        draft: true,
        prerelease: false,
      }),
    },
    fetchImpl
  );
  if (!createRes.ok) {
    throw new Error(`Failed to create draft release for ${tag}: HTTP ${createRes.status}`);
  }
  const created = await createRes.json();
  console.log(`[github-release] Created draft release #${created.id} for ${tag}`);
  return created;
}

async function listReleaseAssets({ repo, token, releaseId, fetchImpl = globalThis.fetch }) {
  const res = await apiRequest(
    `${API_BASE}/repos/${repo}/releases/${releaseId}/assets?per_page=100`,
    { headers: buildHeaders(token) },
    fetchImpl
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

async function uploadSingleBuffer({
  repo,
  token,
  releaseId,
  name,
  buffer,
  contentType = 'application/octet-stream',
  existingAssets = [],
  fetchImpl = globalThis.fetch,
}) {
  const dup = existingAssets.find((a) => a && a.name === name);
  if (dup && dup.id) {
    await apiRequest(
      `${API_BASE}/repos/${repo}/releases/assets/${dup.id}`,
      {
        method: 'DELETE',
        headers: buildHeaders(token),
      },
      fetchImpl
    );
  }

  const uploadUrl = `${UPLOAD_BASE}/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`;
  const res = await apiRequest(
    uploadUrl,
    {
      method: 'POST',
      headers: buildHeaders(token, {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
      }),
      body: buffer,
    },
    fetchImpl
  );
  if (!res.ok) {
    throw new Error(`Failed to upload asset "${name}": HTTP ${res.status}`);
  }
  const uploaded = await res.json();
  const sizeMb = (buffer.length / (1024 * 1024)).toFixed(2);
  console.log(`[github-release] Uploaded ${name} (${sizeMb} MB) to release #${releaseId}`);
  return uploaded;
}

async function uploadAssetsFromDir({ repo, token, releaseId, dir, fetchImpl = globalThis.fetch }) {
  const absDir = path.resolve(dir);
  if (!fs.existsSync(absDir)) {
    throw new Error(`Asset directory does not exist: ${absDir}`);
  }
  const files = fs
    .readdirSync(absDir)
    .filter((name) => INSTALLER_PATTERN.test(name))
    .sort();

  if (files.length === 0) {
    throw new Error(`No installer files (.dmg/.exe/.zip) found in ${absDir}`);
  }

  const existingAssets = await listReleaseAssets({ repo, token, releaseId, fetchImpl });
  const assetsMeta = [];

  for (const name of files) {
    const filePath = path.join(absDir, name);
    const { sha256, size, buffer } = computeFileSha256(filePath);
    await uploadSingleBuffer({
      repo,
      token,
      releaseId,
      name,
      buffer,
      contentType: 'application/octet-stream',
      existingAssets,
      fetchImpl,
    });
    assetsMeta.push({ name, size, sha256 });
  }

  return assetsMeta;
}

async function finalizeRelease({
  repo,
  token,
  releaseId,
  tag,
  version,
  sha,
  publish = true,
  macAssetsMeta = [],
  winAssetsMeta = [],
  extAssetsMeta = [],
  fetchImpl = globalThis.fetch,
}) {
  const merged = [...macAssetsMeta, ...winAssetsMeta, ...extAssetsMeta]
    .filter((item) => item && item.name && item.sha256)
    .sort((a, b) => a.name.localeCompare(b.name));

  const remoteAssets = await listReleaseAssets({ repo, token, releaseId, fetchImpl });
  const remoteByName = new Map(remoteAssets.map((a) => [a.name, a]));

  // Merge remote sizes in case any asset already existed on the release
  const installerMeta = merged.map((item) => ({
    name: item.name,
    size: remoteByName.get(item.name)?.size ?? item.size,
    sha256: item.sha256,
  }));

  if (installerMeta.length === 0) {
    throw new Error('No uploaded installer metadata found to finalize release');
  }

  const checksumsText = buildChecksums(installerMeta);
  const manifest = buildLatestManifest({ repo, tag, version, assetsMeta: installerMeta });
  const manifestText = JSON.stringify(manifest, null, 2) + '\n';

  console.log('[github-release] SHA256SUMS.txt:\n' + checksumsText.trim());
  console.log('[github-release] latest.json:\n' + manifestText.trim());

  await uploadSingleBuffer({
    repo,
    token,
    releaseId,
    name: 'SHA256SUMS.txt',
    buffer: Buffer.from(checksumsText, 'utf8'),
    contentType: 'text/plain; charset=utf-8',
    existingAssets: remoteAssets,
    fetchImpl,
  });

  await uploadSingleBuffer({
    repo,
    token,
    releaseId,
    name: 'latest.json',
    buffer: Buffer.from(manifestText, 'utf8'),
    contentType: 'application/json; charset=utf-8',
    existingAssets: remoteAssets,
    fetchImpl,
  });

  const patchPayload = {
    name: `EasyMD ${tag}`,
    body: buildReleaseBody({ version, tag, sha }),
    prerelease: false,
    ...(publish ? { draft: false, make_latest: 'true' } : { draft: true }),
  };

  const patchRes = await apiRequest(
    `${API_BASE}/repos/${repo}/releases/${releaseId}`,
    {
      method: 'PATCH',
      headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(patchPayload),
    },
    fetchImpl
  );
  if (!patchRes.ok) {
    throw new Error(`Failed to finalize release #${releaseId}: HTTP ${patchRes.status}`);
  }
  const finalized = await patchRes.json();
  console.log(
    `[github-release] Release ${tag} (#${releaseId}) ${publish ? 'PUBLISHED as Latest' : 'updated as Draft'}`
  );
  return { release: finalized, manifest, checksumsText };
}

function parseMetaJson(raw) {
  if (!raw || !raw.trim()) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function main() {
  const command = process.argv[2];
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) {
    throw new Error('GITHUB_REPOSITORY and GITHUB_TOKEN environment variables are required');
  }

  if (command === 'create-draft') {
    const tag = process.env.RELEASE_TAG;
    const version = process.env.RELEASE_VERSION;
    const sha = process.env.GITHUB_SHA || '';
    if (!tag || !version) throw new Error('RELEASE_TAG and RELEASE_VERSION are required');

    await purgeStaleArtifacts({ repo, token });
    const release = await ensureDraftRelease({ repo, token, tag, version, sha });
    appendGithubOutput({ release_id: release.id });
    return;
  }

  if (command === 'upload-assets') {
    const dir = process.argv[3] || 'dist_electron';
    const releaseId = process.env.RELEASE_ID;
    if (!releaseId) throw new Error('RELEASE_ID is required');

    const assetsMeta = await uploadAssetsFromDir({ repo, token, releaseId, dir });
    appendGithubOutput({ assets_meta: JSON.stringify(assetsMeta) });
    return;
  }

  if (command === 'finalize') {
    const releaseId = process.env.RELEASE_ID;
    const tag = process.env.RELEASE_TAG;
    const version = process.env.RELEASE_VERSION;
    const sha = process.env.GITHUB_SHA || '';
    const publish = process.env.PUBLISH_RELEASE !== 'false';
    const macAssetsMeta = parseMetaJson(process.env.MAC_ASSETS_META);
    const winAssetsMeta = parseMetaJson(process.env.WIN_ASSETS_META);
    const extAssetsMeta = parseMetaJson(process.env.EXT_ASSETS_META);
    if (!releaseId || !tag || !version) {
      throw new Error('RELEASE_ID, RELEASE_TAG, and RELEASE_VERSION are required');
    }

    await finalizeRelease({
      repo,
      token,
      releaseId,
      tag,
      version,
      sha,
      publish,
      macAssetsMeta,
      winAssetsMeta,
      extAssetsMeta,
    });
    return;
  }

  throw new Error(`Unknown command "${command}". Expected: create-draft | upload-assets | finalize`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[github-release] Error:', err);
    process.exit(1);
  });
}

module.exports = {
  buildChecksums,
  buildLatestManifest,
  buildReleaseBody,
  ensureDraftRelease,
  uploadAssetsFromDir,
  finalizeRelease,
  purgeStaleArtifacts,
};

<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import {
  X,
  ArrowUpCircle,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  ExternalLink
} from '@lucide/vue';
import {
  formatAssetDisplayLabel,
  formatDownloadBytes,
  formatDownloadSpeed,
  openExternalUrl
} from '../utils/appUpdater';

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  updateState: {
    type: Object,
    default: () => ({
      status: 'idle',
      hasUpdate: false,
      checking: false,
      currentVersion: '1.0.0',
      latestVersion: '',
      repoSlug: '',
      platform: '',
      arch: '',
      result: null,
      download: {
        state: 'idle',
        percent: 0,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        fileName: '',
        filePath: '',
        version: '',
        error: ''
      }
    })
  }
});

const emit = defineEmits([
  'close',
  'check-now',
  'start-download',
  'cancel-download',
  'install-downloaded',
  'reveal-downloaded'
]);

const result = computed(() => props.updateState?.result || null);
const download = computed(() => props.updateState?.download || { state: 'idle', percent: 0 });
const currentVersionLabel = computed(() => `v${props.updateState?.currentVersion || '1.0.0'}`);
const latestVersionLabel = computed(() => (props.updateState?.latestVersion ? `v${props.updateState.latestVersion}` : ''));

const hasUpdate = computed(() => Boolean(props.updateState?.hasUpdate && props.updateState?.latestVersion));
const isChecking = computed(() => Boolean(props.updateState?.checking));
const isError = computed(() => props.updateState?.status === 'error' && !isChecking.value);
const isDownloading = computed(() => download.value?.state === 'downloading');
const isInstalling = computed(() => download.value?.state === 'installing');
const isDownloaded = computed(() => download.value?.state === 'completed');

const primaryAsset = computed(() => result.value?.primaryAsset || null);
const secondaryAssets = computed(() => result.value?.secondaryAssets || []);
const notesSummary = computed(() => result.value?.notesSummary || '');
const releaseUrl = computed(() => result.value?.releaseUrl || '');
const publishedAt = computed(() => result.value?.publishedAt || '');
const showUnsignedMacTip = computed(() => hasUpdate.value && props.updateState?.platform === 'darwin');

const downloadProgressMeta = computed(() => {
  const d = download.value;
  if (!d) return '';
  const parts = [];
  if (d.totalBytes > 0) {
    parts.push(`${formatDownloadBytes(d.receivedBytes)} / ${formatDownloadBytes(d.totalBytes)}`);
  } else if (d.receivedBytes > 0) {
    parts.push(formatDownloadBytes(d.receivedBytes));
  }
  const speed = formatDownloadSpeed(d.bytesPerSecond);
  if (speed) parts.push(speed);
  return parts.join(' · ');
});

function handleDownloadAsset(asset) {
  emit('start-download', asset || primaryAsset.value || null);
}

function handleOpenExternalAsset(asset) {
  if (!asset?.browser_download_url) return;
  void openExternalUrl(asset.browser_download_url);
}

function handleOpenReleasePage() {
  if (!releaseUrl.value) return;
  void openExternalUrl(releaseUrl.value);
}

function handleKeydown(e) {
  if (e.key === 'Escape' && props.isOpen) {
    emit('close');
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="nx-modal">
      <div v-if="isOpen" class="modal-overlay" @click.self="emit('close')">
        <div
          class="modal-card update-modal-card nx-modal-card"
          :class="{ 'is-compact': !hasUpdate }"
          role="dialog"
          aria-modal="true"
          aria-labelledby="update-modal-title"
        >
          <div class="modal-header">
            <div class="title-area">
              <ArrowUpCircle :size="17" class="update-header-icon" aria-hidden="true" />
              <h2 id="update-modal-title">客户端更新</h2>
            </div>
            <button type="button" class="btn-close" @click="emit('close')" aria-label="关闭">
              <X :size="17" />
            </button>
          </div>

          <!-- 精简态：已是最新版本 / 检查中 / 异常 -->
          <div v-if="!hasUpdate" class="update-compact-body">
            <div class="update-current-block">
              <span class="update-version-kicker">当前版本</span>
              <span class="update-version-hero">{{ currentVersionLabel }}</span>
            </div>

            <div
              class="update-compact-status"
              :class="{
                'is-latest': !isChecking && !isError,
                'is-error': isError
              }"
            >
              <RefreshCw v-if="isChecking" :size="14" class="update-status-icon is-spinning" />
              <AlertCircle v-else-if="isError" :size="14" class="update-status-icon" />
              <CheckCircle2 v-else :size="14" class="update-status-icon" />
              <span>
                {{
                  isChecking
                    ? '正在检查新版本…'
                    : isError
                      ? (result?.error || '检查更新失败，请稍后重试')
                      : '当前已是最新版本'
                }}
              </span>
            </div>

            <button
              type="button"
              class="update-check-btn is-full"
              :disabled="isChecking"
              @click="emit('check-now')"
            >
              <RefreshCw :size="13.5" :class="{ 'is-spinning': isChecking }" />
              <span>{{ isChecking ? '检查中…' : '检查更新' }}</span>
            </button>
          </div>

          <!-- 升级态：发现新版本 -->
          <template v-else>
            <div class="update-modal-body">
              <div class="update-release-hero">
                <div class="update-release-versions">
                  <span class="update-ver-old">{{ currentVersionLabel }}</span>
                  <span class="update-ver-arrow" aria-hidden="true">→</span>
                  <span class="update-ver-new">{{ latestVersionLabel }}</span>
                </div>
                <span v-if="publishedAt" class="update-release-date">{{ publishedAt }}</span>
              </div>

              <div v-if="notesSummary" class="update-notes-box">
                <div class="update-notes-title">更新内容</div>
                <pre class="update-notes-content">{{ notesSummary }}</pre>
              </div>

              <!-- 实时下载进度区 -->
              <div v-if="isDownloading" class="update-download-box">
                <div class="update-download-top">
                  <span class="update-download-label">正在下载安装包，完成后自动静默安装…</span>
                  <span class="update-download-pct">{{ download.percent }}%</span>
                </div>
                <div class="update-progress-track">
                  <div
                    class="update-progress-fill"
                    :style="{ width: `${Math.max(4, download.percent || 0)}%` }"
                  ></div>
                </div>
                <div class="update-download-bottom">
                  <span class="update-download-meta">{{ downloadProgressMeta || '正在连接下载节点…' }}</span>
                  <button
                    type="button"
                    class="update-cancel-link"
                    @click="emit('cancel-download')"
                  >
                    取消下载
                  </button>
                </div>
              </div>

              <!-- 静默安装中 -->
              <div v-else-if="isInstalling" class="update-download-box">
                <div class="update-download-top">
                  <span class="update-download-label update-installing-row">
                    <RefreshCw :size="13.5" class="is-spinning" />
                    <span>正在静默安装 {{ latestVersionLabel }}…</span>
                  </span>
                  <span class="update-download-pct">100%</span>
                </div>
                <div class="update-progress-track">
                  <div class="update-progress-fill" style="width: 100%"></div>
                </div>
                <div class="update-download-bottom">
                  <span class="update-download-meta">安装完成后将自动重启，桌面快捷方式会自动保留</span>
                </div>
              </div>

              <!-- 下载完成区（仅在需手动触发或重试时展示） -->
              <div v-else-if="isDownloaded" class="update-actions-block">
                <button
                  type="button"
                  class="update-primary-btn is-emerald"
                  @click="emit('install-downloaded')"
                >
                  <CheckCircle2 :size="15" />
                  <span>立即静默安装并重启</span>
                </button>
                <div class="update-secondary-links">
                  <button
                    type="button"
                    class="update-link-btn"
                    @click="emit('reveal-downloaded')"
                  >
                    <FolderOpen :size="12.5" />
                    <span>打开所在文件夹</span>
                  </button>
                </div>
              </div>

              <!-- 待下载操作区 -->
              <div v-else class="update-actions-block">
                <button
                  type="button"
                  class="update-primary-btn is-emerald"
                  @click="handleDownloadAsset(primaryAsset)"
                >
                  <Download :size="15" />
                  <span>
                    {{
                      primaryAsset
                        ? `一键更新 · ${formatAssetDisplayLabel(primaryAsset)}`
                        : `下载并自动更新 ${latestVersionLabel}`
                    }}
                  </span>
                </button>

                <p v-if="download.state === 'error' && download.error" class="update-download-error">
                  {{ download.error }}
                </p>

                <div v-if="secondaryAssets.length > 0 || releaseUrl" class="update-secondary-links">
                  <button
                    v-for="asset in secondaryAssets"
                    :key="asset.name"
                    type="button"
                    class="update-link-btn"
                    @click="handleOpenExternalAsset(asset)"
                  >
                    <span>{{ formatAssetDisplayLabel(asset) }}</span>
                  </button>
                  <button
                    v-if="releaseUrl"
                    type="button"
                    class="update-link-btn"
                    @click="handleOpenReleasePage"
                  >
                    <span>Release 页面</span>
                    <ExternalLink :size="12" />
                  </button>
                </div>
              </div>

              <p v-if="showUnsignedMacTip" class="update-mac-tip">
                安装覆盖后若提示无法验证开发者，执行：<code>xattr -cr /Applications/EasyMD.app</code>
              </p>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.44);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

html.dark .modal-overlay,
html[data-color-mode="dark"] .modal-overlay {
  background: rgba(12, 12, 11, 0.58);
}

.update-modal-card {
  width: 420px;
  max-width: 100%;
  background: var(--glass-modal-bg);
  backdrop-filter: var(--glass-modal-blur);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  border: 1px solid var(--glass-modal-border);
  border-radius: 16px;
  box-shadow: var(--glass-modal-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: var(--font-sans);
  color: var(--text-main, #18181b);
}

.update-modal-card.is-compact {
  width: 344px;
}

.modal-header {
  padding: 13px 16px;
  border-bottom: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.48);
}

html.dark .modal-header {
  background: rgba(255, 255, 255, 0.025);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.title-area {
  display: flex;
  align-items: center;
  gap: 8px;
}

.update-header-icon {
  color: var(--brand-primary, #18181b);
  flex-shrink: 0;
}

html.dark .update-header-icon {
  color: #f4f3ef;
}

.title-area h2 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-main, #18181b);
}

html.dark .title-area h2 {
  color: #f4f4f5;
}

.btn-close {
  background: transparent;
  border: none;
  color: var(--modal-close-fg, #71717a);
  width: 30px;
  height: 30px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease;
}

.btn-close:hover {
  background: var(--modal-close-bg-hover, rgba(24, 24, 27, 0.06));
  color: var(--modal-close-fg-hover, #18181b);
}

.btn-close:active {
  transform: scale(0.94);
}

/* ── 极简最新态 ── */
.update-compact-body {
  padding: 22px 20px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
}

.update-current-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.update-version-kicker {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-muted, #71717a);
}

.update-version-hero {
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  color: var(--text-main, #18181b);
}

html.dark .update-version-hero {
  color: #f4f4f5;
}

.update-compact-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-muted, #52525b);
  line-height: 1.4;
}

.update-compact-status.is-latest .update-status-icon {
  color: #10b981;
}

.update-compact-status.is-error {
  color: #b91c1c;
}

html.dark .update-compact-status {
  color: #d4d4d8;
}

html.dark .update-compact-status.is-error {
  color: #fca5a5;
}

.update-status-icon {
  flex-shrink: 0;
}

.update-check-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 16px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  border: 1px solid rgba(24, 24, 27, 0.12);
  background: linear-gradient(180deg, #ffffff 0%, #f6f5f1 100%);
  color: #18181b;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 1px 2px rgba(24, 24, 27, 0.05);
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease, opacity 0.15s ease;
}

.update-check-btn.is-full {
  width: 100%;
  margin-top: 4px;
}

.update-check-btn:hover:not(:disabled) {
  border-color: rgba(24, 24, 27, 0.22);
  background: #ffffff;
}

.update-check-btn:active:not(:disabled) {
  transform: scale(0.985);
}

.update-check-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

html.dark .update-check-btn {
  border-color: rgba(255, 255, 255, 0.14);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.06) 100%);
  color: #f4f4f5;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

html.dark .update-check-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.22);
}

/* ── 升级态 ── */
.update-modal-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.update-release-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 11px;
  background: rgba(16, 185, 129, 0.07);
  border: 1px solid rgba(16, 185, 129, 0.18);
}

html.dark .update-release-hero {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(52, 211, 153, 0.24);
}

.update-release-versions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.update-ver-old {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-muted, #71717a);
}

.update-ver-arrow {
  font-size: 13px;
  color: var(--text-muted, #a1a1aa);
}

.update-ver-new {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: #047857;
}

html.dark .update-ver-new {
  color: #34d399;
}

.update-release-date {
  font-size: 11.5px;
  color: var(--text-muted, #71717a);
  font-variant-numeric: tabular-nums;
}

.update-notes-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--bg-subtle, rgba(24, 24, 27, 0.03));
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.075));
}

html.dark .update-notes-box {
  background: rgba(255, 255, 255, 0.035);
  border-color: rgba(255, 255, 255, 0.08);
}

.update-notes-title {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-muted, #71717a);
}

.update-notes-content {
  margin: 0;
  font-family: var(--font-sans);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-main, #27272a);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 148px;
  overflow-y: auto;
}

html.dark .update-notes-content {
  color: #d4d4d8;
}

.update-download-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(24, 24, 27, 0.03);
  border: 1px solid rgba(24, 24, 27, 0.08);
}

html.dark .update-download-box {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.09);
}

.update-download-top,
.update-download-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.update-download-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-main, #18181b);
}

.update-installing-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

html.dark .update-download-label {
  color: #f4f4f5;
}

.update-download-pct {
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: #059669;
}

html.dark .update-download-pct {
  color: #34d399;
}

.update-progress-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.08);
  overflow: hidden;
}

html.dark .update-progress-track {
  background: rgba(255, 255, 255, 0.12);
}

.update-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: #10b981;
  transition: width 160ms ease-out;
}

.update-download-meta {
  font-size: 11.5px;
  color: var(--text-muted, #71717a);
  font-variant-numeric: tabular-nums;
}

.update-cancel-link {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 11.5px;
  font-family: inherit;
  color: var(--text-muted, #71717a);
  cursor: pointer;
}

.update-cancel-link:hover {
  color: #dc2626;
}

.update-actions-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.update-primary-btn {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border: none;
  border-radius: var(--btn-primary-radius, 10px);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-size: 13.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  box-shadow: var(--btn-primary-shadow);
  transition: background-color 0.14s ease, box-shadow 0.14s ease, transform 0.12s ease;
}

.update-primary-btn:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.update-primary-btn:active {
  transform: scale(0.985);
}

.update-download-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

html.dark .update-download-error {
  color: #fca5a5;
}

.update-secondary-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  padding-top: 2px;
}

.update-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: var(--text-muted, #71717a);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.15s ease;
}

.update-link-btn:hover {
  color: var(--text-main, #18181b);
  text-decoration: underline;
  text-underline-offset: 3px;
}

html.dark .update-link-btn:hover {
  color: #f4f4f5;
}

.update-mac-tip {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-muted, #71717a);
}

.update-mac-tip code {
  font-family: var(--font-mono);
  font-size: 11px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(24, 24, 27, 0.06);
  color: var(--text-main, #18181b);
  user-select: all;
}

html.dark .update-mac-tip code {
  background: rgba(255, 255, 255, 0.1);
  color: #f4f4f5;
}

@keyframes updateSpin {
  to {
    transform: rotate(360deg);
  }
}

.is-spinning {
  animation: updateSpin 0.9s linear infinite;
}
</style>

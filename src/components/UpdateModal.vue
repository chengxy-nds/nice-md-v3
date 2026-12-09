<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import {
  X,
  ArrowUpCircle,
  Download,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle
} from '@lucide/vue';
import {
  parseGithubRepoSlug,
  formatAssetDisplayLabel,
  saveUpdateRepoOverride,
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
      result: null
    })
  }
});

const emit = defineEmits(['close', 'check-now', 'repo-updated']);

const isEditingRepo = ref(false);
const repoInput = ref('');
const repoError = ref('');

const result = computed(() => props.updateState?.result || null);
const currentVersionLabel = computed(() => `v${props.updateState?.currentVersion || '1.0.0'}`);
const latestVersionLabel = computed(() => {
  if (props.updateState?.checking) return '检查中…';
  if (result.value?.latestVersion) return `v${result.value.latestVersion}`;
  if (props.updateState?.status === 'unconfigured') return '未关联';
  return '—';
});

const primaryAsset = computed(() => result.value?.primaryAsset || null);
const secondaryAssets = computed(() => result.value?.secondaryAssets || []);
const notesSummary = computed(() => result.value?.notesSummary || '');
const releaseUrl = computed(() => result.value?.releaseUrl || '');
const publishedAt = computed(() => result.value?.publishedAt || '');
const activeRepoSlug = computed(() => props.updateState?.repoSlug || '');
const showUnsignedMacTip = computed(() =>
  props.updateState?.hasUpdate && props.updateState?.platform === 'darwin'
);

const statusHeadline = computed(() => {
  if (props.updateState?.checking) return '正在连接 GitHub Releases 检查更新';
  if (props.updateState?.status === 'update-available') {
    return publishedAt.value
      ? `发现新版本 v${props.updateState.latestVersion} · 发布于 ${publishedAt.value}`
      : `发现新版本 v${props.updateState.latestVersion}`;
  }
  if (props.updateState?.status === 'up-to-date') return '当前已是最新版本';
  if (props.updateState?.status === 'unconfigured') return '请关联 GitHub 仓库（owner/repo）';
  if (props.updateState?.status === 'error') return result.value?.error || '检查更新失败';
  return '可随时检查最新版本';
});

watch(() => props.isOpen, (open) => {
  if (open) {
    repoInput.value = activeRepoSlug.value || '';
    repoError.value = '';
    isEditingRepo.value = props.updateState?.status === 'unconfigured' && !activeRepoSlug.value;
  }
});

watch(() => props.updateState?.status, (nextStatus) => {
  if (props.isOpen && nextStatus === 'unconfigured' && !activeRepoSlug.value) {
    isEditingRepo.value = true;
  }
});

function handleStartEditRepo() {
  repoInput.value = activeRepoSlug.value || '';
  repoError.value = '';
  isEditingRepo.value = true;
}

function handleSaveRepo() {
  const trimmed = repoInput.value.trim();
  if (!trimmed) {
    saveUpdateRepoOverride('');
    repoError.value = '';
    isEditingRepo.value = false;
    emit('repo-updated', '');
    return;
  }
  const slug = parseGithubRepoSlug(trimmed);
  if (!slug) {
    repoError.value = '格式示例：owner/repo 或 GitHub 仓库地址';
    return;
  }
  saveUpdateRepoOverride(slug);
  repoError.value = '';
  isEditingRepo.value = false;
  emit('repo-updated', slug);
}

function handleDownloadAsset(asset) {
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="update-modal-title"
        >
          <div class="modal-header">
            <div class="title-area">
              <ArrowUpCircle :size="18" class="update-header-icon" aria-hidden="true" />
              <h2 id="update-modal-title">客户端更新</h2>
            </div>
            <button type="button" class="btn-close" @click="emit('close')" aria-label="关闭">
              <X :size="18" />
            </button>
          </div>

          <div class="update-modal-body">
            <!-- 版本对比 -->
            <div class="update-version-grid">
              <div class="update-version-cell">
                <span class="update-version-label">当前版本</span>
                <span class="update-version-num">{{ currentVersionLabel }}</span>
              </div>
              <div class="update-version-divider" aria-hidden="true"></div>
              <div class="update-version-cell">
                <span class="update-version-label">最新版本</span>
                <span
                  class="update-version-num"
                  :class="{ 'is-highlight': updateState?.hasUpdate }"
                >
                  {{ latestVersionLabel }}
                </span>
              </div>
            </div>

            <!-- 状态栏 -->
            <div
              class="update-status-row"
              :class="{
                'is-available': updateState?.status === 'update-available',
                'is-latest': updateState?.status === 'up-to-date',
                'is-error': updateState?.status === 'error'
              }"
            >
              <CheckCircle2
                v-if="updateState?.status === 'up-to-date'"
                :size="15"
                class="update-status-icon"
              />
              <AlertCircle
                v-else-if="updateState?.status === 'error' || updateState?.status === 'unconfigured'"
                :size="15"
                class="update-status-icon"
              />
              <RefreshCw
                v-else-if="updateState?.checking"
                :size="15"
                class="update-status-icon is-spinning"
              />
              <ArrowUpCircle
                v-else
                :size="15"
                class="update-status-icon"
              />
              <span class="update-status-text">{{ statusHeadline }}</span>
            </div>

            <!-- 更新说明 -->
            <div v-if="notesSummary" class="update-notes-box">
              <div class="update-notes-title">更新内容</div>
              <pre class="update-notes-content">{{ notesSummary }}</pre>
            </div>

            <!-- 安装包下载操作区 -->
            <div v-if="updateState?.hasUpdate && (primaryAsset || releaseUrl)" class="update-actions-block">
              <button
                v-if="primaryAsset"
                type="button"
                class="update-primary-btn"
                @click="handleDownloadAsset(primaryAsset)"
              >
                <Download :size="15" />
                <span>下载 {{ formatAssetDisplayLabel(primaryAsset) }}</span>
              </button>

              <div v-if="secondaryAssets.length > 0 || releaseUrl" class="update-secondary-links">
                <button
                  v-for="asset in secondaryAssets"
                  :key="asset.name"
                  type="button"
                  class="update-link-btn"
                  @click="handleDownloadAsset(asset)"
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

              <p v-if="showUnsignedMacTip" class="update-mac-tip">
                安装覆盖后若提示无法验证开发者，执行：<code>xattr -cr /Applications/EasyMD.app</code>
              </p>
            </div>

            <!-- 仓库来源配置（CI 构建已自动写入，仅在需要时展示/修改） -->
            <div v-if="isEditingRepo" class="update-repo-editor">
              <div class="update-repo-row">
                <input
                  v-model="repoInput"
                  type="text"
                  class="update-repo-input"
                  placeholder="owner/repo 或 GitHub 仓库地址"
                  spellcheck="false"
                  @keydown.enter="handleSaveRepo"
                />
                <button type="button" class="update-repo-save-btn" @click="handleSaveRepo">
                  确定
                </button>
                <button
                  v-if="activeRepoSlug"
                  type="button"
                  class="update-repo-cancel-btn"
                  @click="isEditingRepo = false; repoError = ''"
                >
                  取消
                </button>
              </div>
              <p v-if="repoError" class="update-repo-error">{{ repoError }}</p>
            </div>
          </div>

          <div class="update-modal-footer">
            <div class="update-repo-meta">
              <span class="update-repo-slug">{{ activeRepoSlug || '未绑定仓库' }}</span>
              <button
                v-if="!isEditingRepo"
                type="button"
                class="update-repo-edit-btn"
                @click="handleStartEditRepo"
              >
                {{ activeRepoSlug ? '更改' : '配置仓库' }}
              </button>
            </div>

            <div class="update-footer-btns">
              <button
                v-if="!updateState?.hasUpdate && releaseUrl"
                type="button"
                class="update-secondary-btn"
                @click="handleOpenReleasePage"
              >
                <span>历史版本</span>
                <ExternalLink :size="13" />
              </button>
              <button
                type="button"
                class="update-check-btn"
                :disabled="updateState?.checking"
                @click="emit('check-now')"
              >
                <RefreshCw :size="13.5" :class="{ 'is-spinning': updateState?.checking }" />
                <span>{{ updateState?.checking ? '检查中' : '检查更新' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

html.dark .modal-overlay {
  background: rgba(2, 6, 23, 0.65);
}

.update-modal-card {
  width: 460px;
  max-width: 100%;
  background: var(--glass-modal-bg);
  backdrop-filter: var(--glass-modal-blur);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  border: 1px solid var(--glass-modal-border);
  border-radius: 18px;
  box-shadow: var(--glass-modal-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: var(--font-sans);
  color: var(--text-main, #18181b);
}

.modal-header {
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-color, #e5eaf0);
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
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-main, #0f172a);
}

html.dark .title-area h2 {
  color: #f4f4f5;
}

.btn-close {
  background: transparent;
  border: none;
  color: var(--modal-close-fg, #64748b);
  width: 34px;
  height: 34px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease;
}

.btn-close:hover {
  background: var(--modal-close-bg-hover, rgba(15, 23, 42, 0.06));
  color: var(--modal-close-fg-hover, #0f172a);
}

.btn-close:active {
  transform: scale(0.94);
}

.update-modal-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.update-version-grid {
  display: grid;
  grid-template-columns: 1fr 1px 1fr;
  align-items: center;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-subtle, rgba(24, 24, 27, 0.035));
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
}

html.dark .update-version-grid {
  background: rgba(255, 255, 255, 0.035);
  border-color: rgba(255, 255, 255, 0.08);
}

.update-version-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0 8px;
}

.update-version-divider {
  width: 1px;
  height: 34px;
  background: var(--border-color, rgba(24, 24, 27, 0.09));
}

html.dark .update-version-divider {
  background: rgba(255, 255, 255, 0.1);
}

.update-version-label {
  font-size: 12px;
  color: var(--text-muted, #64748b);
}

.update-version-num {
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main, #18181b);
}

html.dark .update-version-num {
  color: #f4f4f5;
}

.update-version-num.is-highlight {
  color: #059669;
}

html.dark .update-version-num.is-highlight {
  color: #34d399;
}

.update-status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.4;
  background: var(--bg-subtle, rgba(24, 24, 27, 0.03));
  color: var(--text-main, #334155);
  border: 1px solid transparent;
}

html.dark .update-status-row {
  background: rgba(255, 255, 255, 0.04);
  color: #e2e8f0;
}

.update-status-row.is-available {
  background: rgba(16, 185, 129, 0.09);
  border-color: rgba(16, 185, 129, 0.22);
  color: #065f46;
}

html.dark .update-status-row.is-available {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(52, 211, 153, 0.28);
  color: #a7f3d0;
}

.update-status-row.is-latest {
  color: var(--text-main, #1e293b);
}

.update-status-row.is-latest .update-status-icon {
  color: #10b981;
}

.update-status-row.is-error {
  background: rgba(239, 68, 68, 0.08);
  border-color: rgba(239, 68, 68, 0.2);
  color: #b91c1c;
}

html.dark .update-status-row.is-error {
  background: rgba(239, 68, 68, 0.15);
  border-color: rgba(248, 113, 113, 0.25);
  color: #fecaca;
}

.update-status-icon {
  flex-shrink: 0;
}

.update-status-text {
  font-variant-numeric: tabular-nums;
}

.update-notes-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--bg-subtle, rgba(24, 24, 27, 0.025));
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
}

html.dark .update-notes-box {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.08);
}

.update-notes-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted, #64748b);
}

.update-notes-content {
  margin: 0;
  font-family: var(--font-sans);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-main, #334155);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 150px;
  overflow-y: auto;
}

html.dark .update-notes-content {
  color: #cbd5e1;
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
  gap: 8px;
  padding: 10px 16px;
  border: none;
  border-radius: 10px;
  background: #18181b;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.12s ease;
}

.update-primary-btn:hover {
  opacity: 0.9;
}

.update-primary-btn:active {
  transform: scale(0.985);
}

html.dark .update-primary-btn {
  background: #f4f3ef;
  color: #18181b;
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
  color: var(--text-muted, #64748b);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.15s ease;
}

.update-link-btn:hover {
  color: var(--text-main, #0f172a);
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
  color: var(--text-muted, #64748b);
}

.update-mac-tip code {
  font-family: var(--font-mono, ui-monospace, monospace);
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

.update-repo-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.update-repo-row {
  display: flex;
  gap: 8px;
}

.update-repo-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border-color, #d4d4d8);
  background: var(--bg-input, #ffffff);
  color: var(--text-main, #18181b);
  font-size: 12.5px;
  font-family: var(--font-mono, ui-monospace, monospace);
  outline: none;
}

.update-repo-input:focus {
  border-color: #18181b;
}

html.dark .update-repo-input {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.14);
  color: #f4f4f5;
}

html.dark .update-repo-input:focus {
  border-color: #f4f3ef;
}

.update-repo-save-btn,
.update-repo-cancel-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 12.5px;
  font-family: inherit;
  cursor: pointer;
}

.update-repo-save-btn {
  border: none;
  background: #18181b;
  color: #ffffff;
  font-weight: 500;
}

html.dark .update-repo-save-btn {
  background: #f4f3ef;
  color: #18181b;
}

.update-repo-cancel-btn {
  border: 1px solid var(--border-color, #e4e4e7);
  background: transparent;
  color: var(--text-muted, #64748b);
}

.update-repo-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

.update-modal-footer {
  padding: 12px 18px;
  border-top: 1px solid var(--border-color, #e5eaf0);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(255, 255, 255, 0.35);
}

html.dark .update-modal-footer {
  border-top-color: rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.update-repo-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.update-repo-slug {
  font-size: 12px;
  color: var(--text-muted, #64748b);
  font-family: var(--font-mono, ui-monospace, monospace);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.update-repo-edit-btn {
  border: none;
  background: transparent;
  padding: 2px 4px;
  font-size: 12px;
  font-family: inherit;
  color: var(--text-muted, #64748b);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
  flex-shrink: 0;
}

.update-repo-edit-btn:hover {
  color: var(--text-main, #0f172a);
}

html.dark .update-repo-edit-btn:hover {
  color: #f4f4f5;
}

.update-footer-btns {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.update-secondary-btn,
.update-check-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.update-secondary-btn {
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.12));
  background: transparent;
  color: var(--text-main, #334155);
}

.update-secondary-btn:hover {
  background: rgba(24, 24, 27, 0.05);
}

html.dark .update-secondary-btn {
  border-color: rgba(255, 255, 255, 0.14);
  color: #e2e8f0;
}

html.dark .update-secondary-btn:hover {
  background: rgba(255, 255, 255, 0.08);
}

.update-check-btn {
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.12));
  background: rgba(24, 24, 27, 0.05);
  color: var(--text-main, #18181b);
}

.update-check-btn:hover:not(:disabled) {
  background: rgba(24, 24, 27, 0.09);
}

.update-check-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

html.dark .update-check-btn {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}

html.dark .update-check-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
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

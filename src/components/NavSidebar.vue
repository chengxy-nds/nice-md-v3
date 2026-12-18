<!-- 左侧导航栏：只有窄图标列，不再有宽栏。
     顶部是放大的 logo（BrandLogo 32px），点一下回首页。
     滑过有效果：灰色圆片跟右侧栏一样，只在滑过时出现，
     滑到哪个图标就到哪个图标后面，鼠标离开就消失；每个图标
     本身还有自己的微动效（跟右侧栏的图标微动效一个做法），
     每个图标滑过还出文字提示。 -->
<template>
  <div
    class="nav-sidebar"
    :class="[
      currentView === 'editor' && docsOpen ? 'is-unified-with-docs' : 'has-right-shadow',
      { 'is-tooltip-suppressed': suppressTooltips }
    ]"
    ref="railRef"
    @mouseleave="handleRailMouseLeave"
  >
    <div ref="gliderRef" class="nav-glider"></div>

    <!-- Brand Logo：放大到 32px，点一下回首页 -->
    <div
      class="nav-brand nav-target"
      data-key="brand"
      @click="emit('go-home')"
      @mouseenter="onButtonHover"
      @focus="onButtonHover"
      role="button"
      tabindex="0"
      aria-label="EasyMD"
    >
      <div class="brand-inner">
        <BrandLogo :size="32" />
      </div>
    </div>

    <span class="nav-divider"></span>

    <div class="nav-rail">
      <button
        type="button" class="nav-rail-btn nav-target" data-key="home"
        :class="{ 'is-active': currentView === 'home' }"
        aria-label="首页"
        @click="handleNavClick($event, 'go-home')"
        @mouseenter="onButtonHover" @focus="onButtonHover"
      >
        <span class="nav-btn-icon ic-home"><House size="18" stroke-width="1.7" /></span>
        <div class="nav-tooltip" role="tooltip"><span class="nav-tooltip-label">首页</span></div>
      </button>
      <!-- 文档：点一下，文档列表挨着图标栏弹出 -->
      <button
        type="button" class="nav-rail-btn nav-target" data-key="docs"
        :class="{ 'is-active': currentView === 'editor' && docsOpen }"
        aria-label="我的文档"
        @click="handleNavClick($event, 'toggle-docs')"
        @mouseenter="onButtonHover" @focus="onButtonHover"
      >
        <span class="nav-btn-icon ic-docs"><FileText size="18" stroke-width="1.7" /></span>
        <div class="nav-tooltip" role="tooltip">
          <span class="nav-tooltip-label">我的文档</span>
        </div>
      </button>
      <button
        type="button" class="nav-rail-btn nav-target" data-key="templates"
        :class="{ 'is-active': currentView === 'templates' }"
        aria-label="模板中心"
        @click="handleNavClick($event, 'open-templates')"
        @mouseenter="onButtonHover" @focus="onButtonHover"
      >
        <span class="nav-btn-icon ic-templates"><LayoutTemplate size="18" stroke-width="1.7" /></span>
        <div class="nav-tooltip" role="tooltip"><span class="nav-tooltip-label">模板中心</span></div>
      </button>
      <button
        type="button" class="nav-rail-btn nav-target" data-key="materials"
        :class="{ 'is-active': currentView === 'materials' }"
        aria-label="素材中心"
        @click="handleNavClick($event, 'open-materials')"
        @mouseenter="onButtonHover" @focus="onButtonHover"
      >
        <span class="nav-btn-icon ic-materials"><Boxes size="18" stroke-width="1.7" /></span>
        <div class="nav-tooltip" role="tooltip"><span class="nav-tooltip-label">素材中心</span></div>
      </button>
    </div>

    <div class="nav-rail-bottom">
      <!-- 云端同步：上下结构（上方同步图标 + 下方状态绿点与精简时间） -->
      <div class="nav-sync-wrapper" ref="syncMenuRef">
        <button
          type="button"
          class="nav-rail-btn nav-target nav-sync-btn"
          data-key="sync"
          :class="{
            'is-active': showSyncMenu,
            'is-syncing': isCloudSyncing,
            'is-configured': cloudSyncInfo.configured
          }"
          aria-label="云同步"
          :aria-expanded="cloudSyncInfo.configured ? showSyncMenu : undefined"
          :disabled="isCloudSyncing"
          @click="handleSyncTriggerClick"
          @mouseenter="onButtonHover"
          @focus="onButtonHover"
        >
          <span class="nav-btn-icon ic-sync" :class="{ 'is-spinning': isCloudSyncing }">
            <RefreshCw size="16" stroke-width="1.8" />
          </span>
          <span class="nav-sync-caption">
            <span class="nav-sync-caption-text">{{ railSyncShortText }}</span>
          </span>
          <div v-show="!showSyncMenu" class="nav-tooltip nav-sync-tooltip" role="tooltip">
            <span class="nav-tooltip-label">{{ syncTooltipLabel }}</span>
            <span v-if="syncTooltipMeta" class="nav-tooltip-meta">{{ syncTooltipMeta }}</span>
          </div>
        </button>

        <Transition name="nav-sync-pop">
          <div v-if="showSyncMenu && cloudSyncInfo.configured" class="nav-sync-dropdown" role="menu">
            <div class="nav-sync-header">
              <span class="nav-sync-provider">
                <span class="nav-sync-status-dot" aria-hidden="true"></span>
                {{ currentProviderLabel }}
              </span>
              <span v-if="formattedLastSyncTime" class="nav-sync-time">{{ formattedLastSyncTime }}</span>
            </div>

            <div v-if="availableChannels.length > 0" class="nav-sync-channels-section">
              <div class="nav-sync-section-label">同步渠道</div>
              <div class="nav-sync-channels" role="group" aria-label="切换同步渠道">
                <button
                  v-for="ch in availableChannels"
                  :key="ch.id"
                  type="button"
                  class="nav-sync-channel"
                  :class="{ 'is-active': ch.active }"
                  :aria-pressed="ch.active"
                  @click="handleSelectChannel(ch.id)"
                >
                  <ProviderIcon :provider="ch.id" :size="13" class="nav-sync-channel-icon" />
                  <span class="nav-sync-channel-name">{{ ch.label }}</span>
                  <span class="nav-sync-channel-meta">
                    <span class="nav-sync-channel-state" :class="ch.verified ? 'is-verified' : 'is-pending'">
                      {{ ch.verified ? '已连通' : '未测试' }}
                    </span>
                    <Check v-if="ch.active" size="12" stroke-width="2.4" class="nav-sync-channel-check" aria-hidden="true" />
                  </span>
                </button>
              </div>
              <div class="nav-sync-divider"></div>
            </div>

            <button
              v-for="item in syncMenuOptions"
              :key="item.action"
              type="button"
              class="nav-sync-item"
              role="menuitem"
              @click="handleSelectSyncAction(item.action)"
            >
              <component :is="item.icon" size="14" stroke-width="1.75" class="nav-sync-item-svg" />
              <span class="nav-sync-item-title">{{ item.title }}</span>
            </button>
            <div class="nav-sync-divider"></div>
            <button
              type="button"
              class="nav-sync-item"
              role="menuitem"
              @click="handleOpenCloudSettings"
            >
              <Settings size="14" stroke-width="1.75" class="nav-sync-item-svg" />
              <span class="nav-sync-item-title">同步设置</span>
            </button>
          </div>
        </Transition>
      </div>

      <div v-if="showUpdateButton" class="nav-update-wrapper" ref="updatePopoverRef">
        <button
          type="button"
          class="nav-rail-btn nav-target nav-update-btn"
          data-key="update"
          :class="{
            'is-active': isUpdateOpen || showUpdateCard,
            'has-update': updateInfo?.hasUpdate && !isUpdateDownloading && !isUpdateInstalling && !isUpdateDownloaded,
            'is-downloading': isUpdateDownloading,
            'is-installing': isUpdateInstalling,
            'is-downloaded': isUpdateDownloaded,
            'is-checking': updateInfo?.checking
          }"
          :aria-label="updateTooltipLabel"
          @click="handleUpdateButtonClick($event)"
          @mouseenter="onButtonHover"
          @focus="onButtonHover"
        >
          <!-- Precision rounded-rect perimeter border progress ring -->
          <svg
            v-if="isUpdateDownloading || isUpdateInstalling || isUpdateDownloaded"
            class="nav-update-ring"
            viewBox="0 0 38 38"
            aria-hidden="true"
          >
            <rect
              class="nav-update-ring-track"
              x="1.5"
              y="1.5"
              width="35"
              height="35"
              rx="10"
              ry="10"
            />
            <rect
              class="nav-update-ring-progress"
              :class="{ 'is-indeterminate': (isUpdateDownloading && updateDownloadPercent <= 0) || isUpdateInstalling }"
              x="1.5"
              y="1.5"
              width="35"
              height="35"
              rx="10"
              ry="10"
              :stroke-dasharray="UPDATE_RING_PERIMETER"
              :stroke-dashoffset="updateRingDashOffset"
            />
          </svg>

          <span
            v-if="updateInfo?.hasUpdate && !isUpdateDownloading && !isUpdateInstalling && !isUpdateDownloaded"
            class="nav-update-dot"
            aria-hidden="true"
          ></span>

          <span v-if="isUpdateInstalling" class="nav-btn-icon ic-sync is-spinning">
            <RefreshCw size="16" stroke-width="2" />
          </span>
          <span v-else-if="isUpdateDownloading && updateDownloadPercent > 0" class="nav-update-pct">
            {{ updateDownloadPercent }}%
          </span>
          <span v-else-if="isUpdateDownloaded" class="nav-btn-icon ic-update-done">
            <Check size="17" stroke-width="2.2" />
          </span>
          <span v-else-if="isUpdateDownloading" class="nav-btn-icon ic-update-dl">
            <Download size="16" stroke-width="1.9" />
          </span>
          <span v-else class="nav-btn-icon ic-update">
            <ArrowUpCircle size="18" stroke-width="1.75" />
          </span>

          <div v-show="!showUpdateCard" class="nav-tooltip" role="tooltip">
            <span class="nav-tooltip-label">{{ updateTooltipLabel }}</span>
            <span v-if="updateTooltipMeta" class="nav-tooltip-meta">{{ updateTooltipMeta }}</span>
          </div>
        </button>

        <!-- Downloading / Installing / Downloaded compact popover beside rail -->
        <Transition name="nav-sync-pop">
          <div
            v-if="showUpdateCard && (isUpdateDownloading || isUpdateInstalling || isUpdateDownloaded)"
            class="nav-update-popover"
            role="status"
            aria-live="polite"
          >
            <div class="nav-update-pop-head">
              <span class="nav-update-pop-title">
                {{
                  isUpdateInstalling
                    ? `正在静默安装 v${updateDownloadVersion}`
                    : isUpdateDownloaded
                      ? `v${updateDownloadVersion} 已下载完成`
                      : `正在下载 v${updateDownloadVersion}`
                }}
              </span>
              <span v-if="isUpdateDownloading" class="nav-update-pop-pct">
                {{ updateDownloadPercent }}%
              </span>
            </div>

            <div v-if="isUpdateDownloading || isUpdateInstalling" class="nav-update-pop-bar">
              <div
                class="nav-update-pop-bar-fill"
                :class="{ 'is-installing': isUpdateInstalling }"
                :style="{ width: `${isUpdateInstalling ? 100 : Math.max(4, updateDownloadPercent)}%` }"
              ></div>
            </div>

            <div v-if="updateDownloadDetailMeta" class="nav-update-pop-meta">
              {{ updateDownloadDetailMeta }}
            </div>

            <div v-if="!isUpdateInstalling" class="nav-update-pop-actions">
              <template v-if="isUpdateDownloaded">
                <button
                  type="button"
                  class="nav-update-pop-primary"
                  @click="handleInstallDownloaded"
                >
                  立即安装
                </button>
                <button
                  type="button"
                  class="nav-update-pop-ghost"
                  @click="handleRevealDownloaded"
                >
                  打开目录
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="nav-update-pop-ghost"
                  @click="handleOpenUpdateDetails"
                >
                  更新详情
                </button>
                <button
                  type="button"
                  class="nav-update-pop-ghost is-danger"
                  @click="handleCancelUpdateDownload"
                >
                  取消
                </button>
              </template>
            </div>
          </div>
        </Transition>
      </div>

      <button
        type="button" class="nav-rail-btn nav-target" data-key="settings"
        aria-label="设置"
        @click="handleNavClick($event, 'open-settings')"
        @mouseenter="onButtonHover" @focus="onButtonHover"
      >
        <span class="nav-btn-icon ic-settings"><Settings size="18" stroke-width="1.7" /></span>
        <div class="nav-tooltip" role="tooltip"><span class="nav-tooltip-label">设置</span></div>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import {
  House,
  FileText,
  LayoutTemplate,
  Boxes,
  Settings,
  RefreshCw,
  Upload,
  Download,
  Check,
  ArrowUpCircle
} from '@lucide/vue';
import BrandLogo from './BrandLogo.vue';
import ProviderIcon from './ProviderIcon.vue';
import {
  getConfiguredCloudSyncInfo,
  getAvailableCloudSyncChannels,
  setActiveCloudProvider
} from '../utils/cloudSync';
import {
  formatCompactSyncTime,
  formatSyncHHMM,
  getCloudProviderLabel
} from '../utils/cloudSyncDisplay';
import {
  buildBorderProgressDashOffset,
  formatDownloadBytes,
  formatDownloadSpeed
} from '../utils/appUpdater';

const props = defineProps({
  currentView: { type: String, default: 'editor' },
  docsOpen: { type: Boolean, default: false },
  isCloudSyncing: { type: Boolean, default: false },
  showUpdateButton: { type: Boolean, default: false },
  isUpdateOpen: { type: Boolean, default: false },
  updateInfo: {
    type: Object,
    default: () => ({
      status: 'idle',
      hasUpdate: false,
      checking: false,
      currentVersion: '',
      latestVersion: '',
      download: {
        state: 'idle',
        percent: 0,
        receivedBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        fileName: '',
        filePath: '',
        version: ''
      }
    })
  }
});

const emit = defineEmits([
  'go-home', 'open-templates', 'open-materials',
  'open-settings', 'open-update', 'toggle-docs',
  'cloud-sync-action', 'open-cloud-settings',
  'start-update-download', 'cancel-update-download',
  'install-downloaded-update', 'reveal-downloaded-update'
]);

const cloudSyncInfo = ref(getConfiguredCloudSyncInfo());
const availableChannels = ref(getAvailableCloudSyncChannels());
const showSyncMenu = ref(false);
const syncMenuRef = ref(null);

const currentProviderLabel = computed(() =>
  getCloudProviderLabel(cloudSyncInfo.value.provider)
);

const formattedLastSyncTime = computed(() =>
  cloudSyncInfo.value.configured ? formatCompactSyncTime(cloudSyncInfo.value.lastSyncTime) : ''
);

const railSyncShortText = computed(() => {
  if (props.isCloudSyncing) return '同步中';
  if (!cloudSyncInfo.value.configured) return '未配置';
  const hhmm = formatSyncHHMM(cloudSyncInfo.value.lastSyncTime);
  return hhmm || '已就绪';
});

const syncTooltipLabel = computed(() => {
  if (props.isCloudSyncing) return '正在同步...';
  if (!cloudSyncInfo.value.configured) return '云同步';
  return currentProviderLabel.value;
});

const syncTooltipMeta = computed(() => {
  if (props.isCloudSyncing) return '';
  if (!cloudSyncInfo.value.configured) return '点击配置';
  return formattedLastSyncTime.value || '已就绪';
});

// Perimeter of 35x35 rounded rect with rx=10: 4*(35 - 20) + 2*pi*10 ≈ 122.83
const UPDATE_RING_PERIMETER = 122.84;
const showUpdateCard = ref(false);
const updatePopoverRef = ref(null);

const updateDownload = computed(() => props.updateInfo?.download || { state: 'idle', percent: 0 });
const isUpdateDownloading = computed(() => updateDownload.value?.state === 'downloading');
const isUpdateInstalling = computed(() => updateDownload.value?.state === 'installing');
const isUpdateDownloaded = computed(() => updateDownload.value?.state === 'completed');
const updateDownloadPercent = computed(() => {
  if (isUpdateDownloaded.value || isUpdateInstalling.value) return 100;
  return Number(updateDownload.value?.percent) || 0;
});
const updateDownloadVersion = computed(
  () => updateDownload.value?.version || props.updateInfo?.latestVersion || ''
);
const updateRingDashOffset = computed(() => {
  if (isUpdateDownloaded.value || isUpdateInstalling.value) return 0;
  if (isUpdateDownloading.value && updateDownloadPercent.value <= 0) {
    return buildBorderProgressDashOffset(22, UPDATE_RING_PERIMETER);
  }
  return buildBorderProgressDashOffset(updateDownloadPercent.value, UPDATE_RING_PERIMETER);
});

const updateDownloadDetailMeta = computed(() => {
  const d = updateDownload.value;
  if (!d) return '';
  if (isUpdateInstalling.value) {
    return '安装完成后将自动重启，无需手动操作';
  }
  if (isUpdateDownloaded.value) {
    return d.fileName || '点击立即安装并重启';
  }
  const parts = [];
  if (d.totalBytes > 0) {
    parts.push(`${formatDownloadBytes(d.receivedBytes)} / ${formatDownloadBytes(d.totalBytes)}`);
  } else if (d.receivedBytes > 0) {
    parts.push(formatDownloadBytes(d.receivedBytes));
  }
  const speed = formatDownloadSpeed(d.bytesPerSecond);
  if (speed) parts.push(speed);
  return parts.join(' · ') || '下载完将自动静默安装并重启…';
});

const updateTooltipLabel = computed(() => {
  if (isUpdateInstalling.value) return `正在静默安装 v${updateDownloadVersion.value}`;
  if (isUpdateDownloading.value) return `正在下载 v${updateDownloadVersion.value}`;
  if (isUpdateDownloaded.value) return '安装包已就绪';
  if (props.updateInfo?.checking) return '正在检查更新';
  if (props.updateInfo?.hasUpdate) return '点击一键更新';
  return '检查更新';
});

const updateTooltipMeta = computed(() => {
  if (isUpdateInstalling.value) return '即将自动重启';
  if (isUpdateDownloading.value) return `${updateDownloadPercent.value}%`;
  if (isUpdateDownloaded.value) return '点击安装';
  if (props.updateInfo?.checking) return '';
  if (props.updateInfo?.hasUpdate && props.updateInfo?.latestVersion) {
    return `v${props.updateInfo.latestVersion}`;
  }
  if (props.updateInfo?.currentVersion) {
    return `v${props.updateInfo.currentVersion}`;
  }
  return '';
});

function handleUpdateButtonClick(e) {
  const target = e?.currentTarget;
  suppressTooltips.value = true;
  lastClickedKey.value = target?.dataset?.key || '';
  if (target && typeof target.blur === 'function') {
    target.blur();
  }
  if (gliderRef.value) {
    gliderRef.value.classList.remove('is-visible');
  }

  if (isUpdateDownloading.value || isUpdateInstalling.value) {
    showUpdateCard.value = !showUpdateCard.value;
    return;
  }
  if (isUpdateDownloaded.value) {
    showUpdateCard.value = false;
    emit('install-downloaded-update');
    return;
  }
  if (props.updateInfo?.hasUpdate) {
    showUpdateCard.value = true;
    emit('start-update-download');
    return;
  }
  emit('open-update');
}

function handleCancelUpdateDownload() {
  showUpdateCard.value = false;
  emit('cancel-update-download');
}

function handleInstallDownloaded() {
  showUpdateCard.value = false;
  emit('install-downloaded-update');
}

function handleRevealDownloaded() {
  showUpdateCard.value = false;
  emit('reveal-downloaded-update');
}

function handleOpenUpdateDetails() {
  showUpdateCard.value = false;
  emit('open-update');
}

watch(
  () => updateDownload.value?.state,
  (nextState, prevState) => {
    if (nextState === 'installing' || (nextState === 'completed' && prevState === 'downloading')) {
      showUpdateCard.value = true;
    } else if (nextState === 'idle' || nextState === 'canceled' || nextState === 'error') {
      showUpdateCard.value = false;
    }
  }
);

const syncMenuOptions = [
  {
    action: 'bidirectional',
    title: '双向同步',
    icon: RefreshCw,
  },
  {
    action: 'push',
    title: '推送备份',
    icon: Upload,
  },
  {
    action: 'pull',
    title: '拉取恢复',
    icon: Download,
  },
];

function refreshCloudSyncState() {
  cloudSyncInfo.value = getConfiguredCloudSyncInfo();
  availableChannels.value = getAvailableCloudSyncChannels();
}

function handleSyncTriggerClick() {
  if (props.isCloudSyncing) return;
  refreshCloudSyncState();
  if (!cloudSyncInfo.value.configured) {
    showSyncMenu.value = false;
    emit('open-cloud-settings');
    return;
  }
  showSyncMenu.value = !showSyncMenu.value;
}

function handleSelectChannel(providerId) {
  if (!providerId || providerId === cloudSyncInfo.value.provider) return;
  setActiveCloudProvider(providerId, true);
  refreshCloudSyncState();
}

function handleSelectSyncAction(action) {
  showSyncMenu.value = false;
  emit('cloud-sync-action', action, cloudSyncInfo.value.provider);
}

function handleOpenCloudSettings() {
  showSyncMenu.value = false;
  emit('open-cloud-settings');
}

function handleSyncMenuPointerDown(e) {
  if (showSyncMenu.value && syncMenuRef.value && !syncMenuRef.value.contains(e.target)) {
    showSyncMenu.value = false;
  }
  if (showUpdateCard.value && updatePopoverRef.value && !updatePopoverRef.value.contains(e.target)) {
    showUpdateCard.value = false;
  }
}

function handleSyncMenuKeyDown(e) {
  if (e.key === 'Escape') {
    if (showSyncMenu.value) showSyncMenu.value = false;
    if (showUpdateCard.value) showUpdateCard.value = false;
  }
}

watch(() => props.isCloudSyncing, (syncing) => {
  if (!syncing) {
    refreshCloudSyncState();
  }
});

/* ── 液体滑块：与右侧栏（PreviewPanel 的 right-glider）100% 同步算法：
      实色圆片（#ECEFF2）+ 距离自适应 scaleY 纵向拉伸 + 210ms 弹性回缩，
      彻底消除径向渐变拉伸发虚的问题，丝滑度与右侧栏完全一致。 ── */
const railRef = ref(null);
const gliderRef = ref(null);
const suppressTooltips = ref(false);
const lastClickedKey = ref('');
let stretchTimer = null;

function handleNavClick(e, eventName) {
  const target = e?.currentTarget;
  suppressTooltips.value = true;
  lastClickedKey.value = target?.dataset?.key || '';
  if (target && typeof target.blur === 'function') {
    target.blur();
  }
  if (gliderRef.value) {
    gliderRef.value.classList.remove('is-visible');
  }
  emit(eventName);
}

function moveGliderToEl(btn, stretch = true) {
  if (!btn || !gliderRef.value || !railRef.value) return;
  const barRect = railRef.value.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  const top = btnRect.top - barRect.top;
  const left = btnRect.left - barRect.left;

  const prevY = parseFloat(gliderRef.value.dataset.y || String(top));
  const dist = Math.abs(top - prevY);
  gliderRef.value.dataset.y = String(top);

  const stretchY = stretch ? 1 + Math.min(dist / 500, 0.16) : 1;

  gliderRef.value.style.width = `${btnRect.width}px`;
  gliderRef.value.style.height = `${btnRect.height}px`;
  gliderRef.value.style.borderRadius = btn.classList.contains('nav-brand') ? '999px' : '11px';
  gliderRef.value.style.transform = `translate(${left}px, ${top}px) scaleY(${stretchY})`;
  gliderRef.value.classList.add('is-visible');

  clearTimeout(stretchTimer);
  if (stretchY > 1.01) {
    stretchTimer = setTimeout(() => {
      if (gliderRef.value) {
        gliderRef.value.style.transform = `translate(${left}px, ${top}px) scaleY(1)`;
      }
    }, 380 * 0.55);
  }
}

function onButtonHover(e) {
  const target = e.currentTarget;
  if (target) {
    const key = target.dataset?.key || '';
    if (key && key !== lastClickedKey.value) {
      suppressTooltips.value = false;
      lastClickedKey.value = '';
    }
    moveGliderToEl(target, true);
  }
}

function handleRailMouseLeave() {
  clearTimeout(stretchTimer);
  suppressTooltips.value = false;
  lastClickedKey.value = '';
  if (gliderRef.value) {
    gliderRef.value.classList.remove('is-visible');
  }
}

onMounted(() => {
  refreshCloudSyncState();
  window.addEventListener('nicemd-cloud-provider-changed', refreshCloudSyncState);
  window.addEventListener('nicemd-cloud-sync-completed', refreshCloudSyncState);
  window.addEventListener('nicemd-tidb-config-updated', refreshCloudSyncState);
  window.addEventListener('nicemd-neon-config-updated', refreshCloudSyncState);
  window.addEventListener('nicemd-github-config-updated', refreshCloudSyncState);
  window.addEventListener('nicemd-oss-sync-config-updated', refreshCloudSyncState);
  window.addEventListener('nicemd-cloud-sync-config-updated', refreshCloudSyncState);
  window.addEventListener('storage', refreshCloudSyncState);
  document.addEventListener('mousedown', handleSyncMenuPointerDown);
  document.addEventListener('keydown', handleSyncMenuKeyDown);
});

onUnmounted(() => {
  clearTimeout(stretchTimer);
  window.removeEventListener('nicemd-cloud-provider-changed', refreshCloudSyncState);
  window.removeEventListener('nicemd-cloud-sync-completed', refreshCloudSyncState);
  window.removeEventListener('nicemd-tidb-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-neon-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-github-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-oss-sync-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-cloud-sync-config-updated', refreshCloudSyncState);
  window.removeEventListener('storage', refreshCloudSyncState);
  document.removeEventListener('mousedown', handleSyncMenuPointerDown);
  document.removeEventListener('keydown', handleSyncMenuKeyDown);
});
</script>

<style scoped>
.nav-sidebar {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 54px;
  min-width: 54px;
  height: 100%;
  padding: 2px 0 14px;
  background: transparent;
  border-right: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  flex-shrink: 0;
  z-index: 70;
  transition: border-color 260ms var(--ease-out);
}
.nav-sidebar::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--glass-chrome-bg);
  backdrop-filter: var(--glass-chrome-blur);
  -webkit-backdrop-filter: var(--glass-chrome-blur);
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.82);
  pointer-events: none;
  z-index: -1;
  transition: background 260ms var(--ease-out), box-shadow 260ms var(--ease-out);
}
.nav-sidebar.has-right-shadow {
  border-right-color: var(--border-color);
}
.nav-sidebar.has-right-shadow::before {
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.84), 2px 0 12px -6px rgba(15, 23, 42, 0.08);
}
.nav-sidebar.is-unified-with-docs {
  border-right-color: transparent;
}
.nav-sidebar.is-unified-with-docs::before {
  background: linear-gradient(175deg, rgba(246, 245, 241, 0.94) 0%, rgba(243, 242, 237, 0.88) 100%);
  box-shadow: inset -1px 0 0 rgba(24, 24, 27, 0.045);
}
html.dark .nav-sidebar {
  border-right-color: rgba(255, 255, 255, 0.07);
}
html.dark .nav-sidebar::before {
  background: var(--glass-chrome-bg);
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.07);
}
html.dark .nav-sidebar.has-right-shadow {
  border-right-color: rgba(255, 255, 255, 0.09);
}
html.dark .nav-sidebar.has-right-shadow::before {
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.08), 2px 0 14px -4px rgba(0, 0, 0, 0.34);
}
html.dark .nav-sidebar.is-unified-with-docs {
  border-right-color: transparent;
}
html.dark .nav-sidebar.is-unified-with-docs::before {
  background: var(--bg-rail, #21211f);
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.055);
}
.nav-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  position: relative;
  z-index: 2;
}
.nav-rail-bottom {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle, #EDEDF0);
  position: relative;
  z-index: 2;
  transition: border-color 220ms var(--ease-out);
}
.nav-sidebar.is-unified-with-docs .nav-rail-bottom {
  border-top-color: transparent;
}
html.dark .nav-rail-bottom {
  border-top-color: rgba(255, 255, 255, 0.1);
}
html.dark .nav-sidebar.is-unified-with-docs .nav-rail-bottom {
  border-top-color: transparent;
}

/* ★ 左侧栏液态玻璃水滴滑块 (Luminous Liquid Glass Bead) ★ */
.nav-glider {
  position: absolute;
  top: 0;
  left: 0;
  width: 38px;
  height: 38px;
  border-radius: 999px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(245, 243, 238, 0.92) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(24, 24, 27, 0.045),
    0 3px 10px -2px rgba(24, 24, 27, 0.10),
    0 0 0 1px rgba(24, 24, 27, 0.06);
  opacity: 0;
  pointer-events: none;
  z-index: 1;
  transition: transform 380ms cubic-bezier(0.22, 1.24, 0.34, 1),
              width 300ms var(--ease-glide),
              height 300ms var(--ease-glide),
              border-radius 300ms var(--ease-glide),
              opacity 200ms ease;
  will-change: transform;
}
.nav-glider.is-visible {
  opacity: 1;
}
html.dark .nav-glider {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.08) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    inset 0 -1px 0 rgba(0, 0, 0, 0.38),
    0 4px 12px rgba(0, 0, 0, 0.36);
}

/* ── Logo：32px，滑过有果冻弹动 ── */
.nav-brand {
  position: relative;
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  cursor: pointer;
  background: transparent;
  outline: none;
  z-index: 2;
  transition: transform 0.12s var(--ease-glide);
  -webkit-tap-highlight-color: transparent;
  flex-shrink: 0;
}
.nav-brand:active {
  transform: scale(0.93);
}
.brand-inner {
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform;
}
@keyframes brandSquash {
  0% { transform: scale(1, 1); }
  30% { transform: scale(1.12, 0.88); }
  55% { transform: scale(0.94, 1.06); }
  75% { transform: scale(1.03, 0.98); }
  100% { transform: scale(1, 1); }
}
.nav-brand:hover .brand-inner {
  animation: brandSquash 0.55s var(--ease-out);
}

.nav-divider {
  width: 22px;
  height: 1px;
  background: var(--border-color, #E2E8F0);
  margin: 8px 0;
  flex-shrink: 0;
  position: relative;
  z-index: 2;
}

.nav-rail-btn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 11px;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, transform 0.12s;
  z-index: 2;
  outline: none;
  -webkit-tap-highlight-color: transparent;
}
.nav-rail-btn:hover {
  color: var(--text-main, #18181B);
}
html.dark .nav-rail-btn {
  color: var(--text-secondary, #B2AFA7);
}
html.dark .nav-rail-btn:hover {
  color: var(--text-main, #ECEAE4);
}
/* 水滴按压微形变回弹 */
.nav-rail-btn:active {
  transform: scale(0.91, 0.96);
}
.nav-rail-btn.is-active {
  color: var(--brand-primary, #18181B);
  background: rgba(24, 24, 27, 0.075);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    0 1px 3px rgba(24, 24, 27, 0.06);
}
html.dark .nav-rail-btn.is-active {
  color: var(--text-main, #ECEAE4);
  background: var(--surface-active, #31312E);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 0 0 1px var(--border-color, rgba(255, 255, 255, 0.14)),
    0 2px 8px -1px rgba(0, 0, 0, 0.36);
}

/* ── 云同步按钮：上下结构（上方同步图标变色表征状态 + 下方精简时间） ── */
.nav-sync-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.nav-rail-btn.nav-sync-btn {
  width: 44px;
  height: auto;
  min-height: 44px;
  padding: 6px 2px 5px;
  border-radius: 11px;
  flex-direction: column;
  gap: 3px;
}
.nav-sync-btn .nav-btn-icon {
  width: 18px;
  height: 18px;
  transition: color 0.2s ease;
}
.nav-sync-btn.is-configured .ic-sync {
  color: #10b981;
}
.nav-sync-btn.is-configured:hover .ic-sync,
.nav-sync-btn.is-configured.is-active .ic-sync {
  color: #059669;
}
.nav-sync-caption {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  line-height: 1;
}
.nav-sync-caption-text {
  font-size: 9.5px;
  font-weight: 500;
  color: var(--text-muted, #64748B);
  line-height: 1;
  letter-spacing: -0.2px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: color 0.2s ease;
}
.nav-sync-btn:hover .nav-sync-caption-text,
.nav-sync-btn.is-active .nav-sync-caption-text {
  color: var(--text-main, #0F172A);
}
.nav-sync-btn.is-syncing,
.nav-sync-btn.is-syncing .ic-sync,
.nav-sync-btn.is-syncing .nav-sync-caption-text {
  color: var(--brand-primary, #00B8C9);
  cursor: wait;
}
html.dark .nav-sync-btn.is-configured .ic-sync {
  color: #34d399;
}
html.dark .nav-sync-btn.is-configured:hover .ic-sync,
html.dark .nav-sync-btn.is-configured.is-active .ic-sync {
  color: #6ee7b7;
}
html.dark .nav-sync-caption-text {
  color: #94A3B8;
}
html.dark .nav-sync-btn:hover .nav-sync-caption-text,
html.dark .nav-sync-btn.is-active .nav-sync-caption-text {
  color: #F1F5F9;
}
html.dark .nav-sync-btn.is-syncing,
html.dark .nav-sync-btn.is-syncing .ic-sync,
html.dark .nav-sync-btn.is-syncing .nav-sync-caption-text {
  color: var(--brand-primary, #1FD1E0);
}

/* 同步图标微动效 & 旋转 */
@keyframes syncRotateOnce {
  0% { transform: rotate(0deg); }
  70% { transform: rotate(195deg); }
  100% { transform: rotate(180deg); }
}
.nav-rail-btn:hover .ic-sync:not(.is-spinning) {
  animation: syncRotateOnce 0.55s var(--ease-out);
}
@keyframes syncSpinLoop {
  to { transform: rotate(360deg); }
}
.ic-sync.is-spinning {
  animation: syncSpinLoop 0.9s linear infinite;
}

/* 同步右侧极简弹出菜单（液态玻璃浮层质感） */
.nav-sync-dropdown {
  position: absolute;
  left: calc(100% + 12px);
  bottom: 0;
  width: 202px;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 14px;
  padding: 6px;
  box-shadow: var(--glass-popover-shadow);
  z-index: 120;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-sync-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 7px 6px;
  border-bottom: 1px solid var(--border-color, rgba(0, 0, 0, 0.06));
  margin-bottom: 2px;
}
.nav-sync-provider {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-main, #1e293b);
  line-height: 1.2;
}
.nav-sync-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  flex-shrink: 0;
}
.nav-sync-time {
  font-size: 11px;
  font-weight: 400;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}
.nav-sync-channels-section {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-sync-section-label {
  padding: 2px 7px 1px;
  font-size: 10.5px;
  font-weight: 500;
  color: #94a3b8;
  line-height: 1.2;
}
.nav-sync-channels {
  display: flex;
  flex-direction: column;
  gap: 1px;
  max-height: 146px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.nav-sync-channel {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-main, #18181b);
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.14s var(--ease-out), color 0.14s var(--ease-out);
}
.nav-sync-channel:hover {
  background: var(--bg-capsule, #f4f4f5);
}
.nav-sync-channel.is-active {
  background: rgba(16, 185, 129, 0.09);
}
.nav-sync-channel-icon {
  flex-shrink: 0;
  color: #64748b;
}
.nav-sync-channel-name {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.nav-sync-channel.is-active .nav-sync-channel-name {
  font-weight: 500;
  color: #047857;
}
.nav-sync-channel-meta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.nav-sync-channel-state {
  font-size: 10.5px;
  line-height: 1;
  font-weight: 500;
}
.nav-sync-channel-state.is-verified {
  color: #059669;
}
.nav-sync-channel-state.is-pending {
  color: #94a3b8;
}
.nav-sync-channel-check {
  color: #059669;
  flex-shrink: 0;
}
.nav-sync-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-main, #18181b);
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.14s var(--ease-out), color 0.14s var(--ease-out);
}
.nav-sync-item:hover {
  background: var(--bg-capsule, #f4f4f5);
}
.nav-sync-item-svg {
  color: #64748b;
  flex-shrink: 0;
  transition: color 0.14s var(--ease-out);
}
.nav-sync-item:hover .nav-sync-item-svg {
  color: var(--text-main, #0f172a);
}
.nav-sync-item-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-main, #18181b);
  line-height: 1.2;
  white-space: nowrap;
}
.nav-sync-divider {
  height: 1px;
  background: var(--border-color, rgba(0, 0, 0, 0.06));
  margin: 3px 4px;
}
.nav-sync-channel,
.nav-sync-item {
  position: relative;
}
.nav-sync-pop-enter-active {
  transform-origin: bottom left;
  animation: nav-sync-droplet-in 360ms cubic-bezier(0.20, 1.24, 0.32, 1) both;
}
.nav-sync-pop-leave-active {
  transform-origin: bottom left;
  animation: nav-sync-droplet-out 160ms cubic-bezier(0.4, 0, 0.2, 1) both;
}
@keyframes nav-sync-droplet-in {
  0% {
    opacity: 0;
    transform: translate(-10px, 6px) scale(0.78, 0.72);
  }
  58% {
    opacity: 1;
    transform: translate(1.5px, -1px) scale(1.025, 1.016);
  }
  100% {
    opacity: 1;
    transform: translate(0, 0) scale(1, 1);
  }
}
@keyframes nav-sync-droplet-out {
  0% {
    opacity: 1;
    transform: translate(0, 0) scale(1, 1);
  }
  100% {
    opacity: 0;
    transform: translate(-8px, 4px) scale(0.88, 0.85);
  }
}
html.dark .nav-sync-dropdown,
html[data-color-mode="dark"] .nav-sync-dropdown {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
}
html.dark .nav-sync-header,
html.dark .nav-sync-divider {
  border-bottom-color: rgba(255, 255, 255, 0.08);
  background-color: transparent;
}
html.dark .nav-sync-divider {
  background: rgba(255, 255, 255, 0.08);
}
html.dark .nav-sync-provider,
html.dark .nav-sync-item-title,
html.dark .nav-sync-channel-name {
  color: #f3f4f6;
}
html.dark .nav-sync-channel:hover {
  background: rgba(255, 255, 255, 0.08);
}
html.dark .nav-sync-channel.is-active {
  background: rgba(52, 211, 153, 0.14);
}
html.dark .nav-sync-channel.is-active .nav-sync-channel-name {
  color: #6ee7b7;
}
html.dark .nav-sync-channel-state.is-verified,
html.dark .nav-sync-channel-check {
  color: #34d399;
}
html.dark .nav-sync-channel-state.is-pending,
html.dark .nav-sync-section-label {
  color: #9ca3af;
}
html.dark .nav-sync-item-svg {
  color: #9ca3af;
}
html.dark .nav-sync-item:hover {
  background: rgba(255, 255, 255, 0.08);
}
html.dark .nav-sync-item:hover .nav-sync-item-svg {
  color: #ffffff;
}

/* ── 左侧图标微动效（和右侧栏一个做法）：滑过时图标自己动一下，
      播一次就完，带过冲回稳的晃动才显得好玩自然；不是定住一个
      倾斜角的 transition——定住不动又硬又容易抖。 ── */
.nav-btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  will-change: transform;
}

/* 首页房子：蹦一下，带挤压回弹 */
@keyframes homeHop {
  0%, 100% { transform: translateY(0) scale(1, 1); }
  35% { transform: translateY(-3px) scale(1.08, 0.92); }
  65% { transform: translateY(0) scale(0.96, 1.05); }
  85% { transform: translateY(-1px) scale(1.03, 0.98); }
}
.nav-rail-btn:hover .ic-home {
  animation: homeHop 0.55s var(--ease-out);
}

/* 我的文档：纸页左右晃一下再稳住，点击切换时带轻快回弹 */
.ic-docs {
  transition: transform 280ms var(--ease-spring);
}
.nav-rail-btn.is-active .ic-docs {
  transform: rotate(-2deg);
}
@keyframes docWiggle {
  0%, 100% { transform: rotate(0deg); }
  30% { transform: rotate(-12deg); }
  60% { transform: rotate(9deg); }
}
.nav-rail-btn:hover .ic-docs {
  animation: docWiggle 0.6s var(--ease-out);
}

/* 模板中心：版式左右晃 */
@keyframes templateWiggle {
  0%, 100% { transform: rotate(0deg) scale(1, 1); }
  30% { transform: rotate(-10deg) scale(1.08); }
  60% { transform: rotate(8deg) scale(1.03); }
}
.nav-rail-btn:hover .ic-templates {
  animation: templateWiggle 0.6s var(--ease-out);
}

/* 素材中心：照片翘一下 */
@keyframes imageWiggle {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  35% { transform: rotate(-14deg) translateY(-2px); }
  70% { transform: rotate(7deg) translateY(0); }
}
.nav-rail-btn:hover .ic-materials {
  animation: imageWiggle 0.6s var(--ease-out);
}

/* 设置齿轮：转一下，带一点过冲回稳 */
@keyframes gearSpin {
  0% { transform: rotate(0deg); }
  60% { transform: rotate(100deg); }
  100% { transform: rotate(90deg); }
}
.nav-rail-btn:hover .ic-settings {
  animation: gearSpin 0.6s var(--ease-out);
}

/* 客户端升级按钮：新版本克制质感绿 + 精准圆角边框进度轨 + 悬浮详情卡片 */
.nav-update-wrapper {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-update-btn.has-update {
  color: #047857;
  background: rgba(16, 185, 129, 0.14);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.65),
    0 0 0 1px rgba(16, 185, 129, 0.28);
}

.nav-update-btn.has-update:hover {
  color: #065f46;
  background: rgba(16, 185, 129, 0.21);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 0 0 1px rgba(16, 185, 129, 0.38);
}

.nav-update-dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 6.5px;
  height: 6.5px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 1.5px var(--bg-main, #faf9f6);
  pointer-events: none;
}

html.dark .nav-update-dot {
  background: #34d399;
  box-shadow: 0 0 0 1.5px #1c1c1a;
}

.nav-update-btn.is-downloading,
.nav-update-btn.is-installing {
  color: #047857;
  background: rgba(16, 185, 129, 0.08);
}

.nav-update-btn.is-downloaded {
  color: #ffffff;
  background: linear-gradient(180deg, #10b981 0%, #059669 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    0 2px 6px rgba(5, 150, 105, 0.28);
}

.nav-update-btn.is-downloaded:hover {
  color: #ffffff;
  filter: brightness(1.04);
}

html.dark .nav-update-btn.has-update {
  color: #34d399;
  background: rgba(16, 185, 129, 0.18);
  box-shadow:
    inset 0 1px 0 rgba(52, 211, 153, 0.16),
    0 0 0 1px rgba(52, 211, 153, 0.32);
}

html.dark .nav-update-btn.has-update:hover {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.25);
  box-shadow:
    inset 0 1px 0 rgba(52, 211, 153, 0.22),
    0 0 0 1px rgba(52, 211, 153, 0.44);
}

html.dark .nav-update-btn.is-downloading,
html.dark .nav-update-btn.is-installing {
  color: #34d399;
  background: rgba(16, 185, 129, 0.12);
}

html.dark .nav-update-btn.is-downloaded {
  color: #052e16;
  background: linear-gradient(180deg, #34d399 0%, #10b981 100%);
}

.nav-update-ring {
  position: absolute;
  inset: 0;
  width: 38px;
  height: 38px;
  pointer-events: none;
  overflow: visible;
}

.nav-update-ring-track {
  fill: none;
  stroke: rgba(16, 185, 129, 0.2);
  stroke-width: 2;
}

.nav-update-ring-progress {
  fill: none;
  stroke: #10b981;
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke-dashoffset 180ms ease-out;
}

html.dark .nav-update-ring-track {
  stroke: rgba(52, 211, 153, 0.22);
}

html.dark .nav-update-ring-progress {
  stroke: #34d399;
}

.nav-update-btn.is-downloaded .nav-update-ring-track,
.nav-update-btn.is-downloaded .nav-update-ring-progress {
  stroke: transparent;
}

@keyframes updateRingPulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}

.nav-update-ring-progress.is-indeterminate {
  animation: updateRingPulse 1.1s ease-in-out infinite;
}

.nav-update-pct {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.nav-update-popover {
  position: absolute;
  left: calc(100% + 12px);
  bottom: 0;
  width: 224px;
  padding: 10px 12px;
  border-radius: 13px;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
  z-index: 120;
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-align: left;
}

.nav-update-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nav-update-pop-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-main, #18181b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

html.dark .nav-update-pop-title {
  color: #f4f4f5;
}

.nav-update-pop-pct {
  font-size: 11.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: #059669;
  flex-shrink: 0;
}

html.dark .nav-update-pop-pct {
  color: #34d399;
}

.nav-update-pop-bar {
  width: 100%;
  height: 3.5px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.08);
  overflow: hidden;
}

html.dark .nav-update-pop-bar {
  background: rgba(255, 255, 255, 0.12);
}

.nav-update-pop-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: #10b981;
  transition: width 160ms ease-out;
}

.nav-update-pop-meta {
  font-size: 11px;
  color: var(--text-muted, #71717a);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

html.dark .nav-update-pop-meta {
  color: #a1a1aa;
}

.nav-update-pop-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding-top: 2px;
}

.nav-update-pop-primary {
  flex: 1;
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: #059669;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: filter 0.14s ease;
}

.nav-update-pop-primary:hover {
  filter: brightness(1.06);
}

.nav-update-pop-ghost {
  height: 26px;
  padding: 0 8px;
  border: 1px solid rgba(24, 24, 27, 0.1);
  border-radius: 7px;
  background: transparent;
  color: var(--text-main, #3f3f46);
  font-size: 11.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.nav-update-pop-ghost:hover {
  background: rgba(24, 24, 27, 0.055);
}

.nav-update-pop-ghost.is-danger:hover {
  color: #dc2626;
  border-color: rgba(220, 38, 38, 0.25);
  background: rgba(220, 38, 38, 0.06);
}

html.dark .nav-update-pop-ghost {
  border-color: rgba(255, 255, 255, 0.14);
  color: #d4d4d8;
}

html.dark .nav-update-pop-ghost:hover {
  background: rgba(255, 255, 255, 0.08);
}

html.dark .nav-update-pop-ghost.is-danger:hover {
  color: #f87171;
  border-color: rgba(248, 113, 113, 0.3);
  background: rgba(248, 113, 113, 0.12);
}

@keyframes updateLift {
  0%, 100% { transform: translateY(0); }
  45% { transform: translateY(-2.5px); }
}
.nav-rail-btn:hover .ic-update {
  animation: updateLift 0.5s var(--ease-out);
}

/* ── 文字提示：滑过图标，右边浮出单行轻量液态玻璃胶囊 ── */
.nav-tooltip {
  position: absolute;
  left: calc(100% + 12px);
  top: 50%;
  transform: translateY(-50%) translateX(-6px) scale(0.94);
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  color: var(--text-main, #1F2937);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.25;
  padding: 6px 11px;
  border-radius: 10px;
  box-shadow: var(--glass-popover-shadow);
  border: 1px solid var(--glass-popover-border);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.1s var(--ease-glide) 0ms, transform 0.18s var(--ease-out) 0ms;
  z-index: 10;
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}
.nav-sidebar:not(.is-tooltip-suppressed) .nav-target:hover .nav-tooltip,
.nav-sidebar:not(.is-tooltip-suppressed) .nav-target:focus-visible .nav-tooltip {
  opacity: 1;
  transform: translateY(-50%) translateX(0) scale(1);
  transition: opacity 0.14s var(--ease-glide) 220ms, transform 0.26s var(--ease-spring) 220ms;
}
.nav-tooltip-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  flex-shrink: 0;
}
.nav-tooltip-meta {
  font-size: 11.5px;
  color: #94a3b8;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
html.dark .nav-tooltip,
html[data-color-mode="dark"] .nav-tooltip {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  color: #F3F4F6;
  box-shadow: var(--glass-popover-shadow);
}
html.dark .nav-tooltip-meta,
html[data-color-mode="dark"] .nav-tooltip-meta {
  color: #9CA3AF;
}
</style>

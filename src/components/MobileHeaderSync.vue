<template>
  <div class="header-sync-wrapper" :class="{ 'is-footer': placement === 'footer' }" ref="syncMenuRef">
    <button
      type="button"
      class="btn-header-sync"
      :class="{
        'is-footer': placement === 'footer',
        'is-active': showSyncMenu,
        'is-syncing': isCloudSyncing,
        'is-configured': cloudSyncInfo.configured
      }"
      :aria-label="syncAriaLabel"
      :aria-expanded="cloudSyncInfo.configured ? showSyncMenu : undefined"
      :disabled="isCloudSyncing"
      @click="handleSyncTriggerClick"
    >
      <span class="header-sync-icon" :class="{ 'is-spinning': isCloudSyncing }">
        <RefreshCw :size="placement === 'footer' ? 12.5 : 15" stroke-width="1.9" />
      </span>
      <span class="header-sync-text">{{ syncShortText }}</span>
    </button>

    <Transition :name="placement === 'footer' ? 'header-sync-pop-up' : 'header-sync-pop'">
      <div
        v-if="showSyncMenu && cloudSyncInfo.configured"
        class="header-sync-dropdown"
        :class="{ 'is-drop-up': placement === 'footer' }"
        role="menu"
      >
        <div class="header-sync-header">
          <span class="header-sync-provider">
            <span class="header-sync-status-dot" aria-hidden="true"></span>
            {{ currentProviderLabel }}
          </span>
          <span v-if="formattedLastSyncTime" class="header-sync-time">{{ formattedLastSyncTime }}</span>
        </div>

        <div v-if="availableChannels.length > 0" class="header-sync-channels-section">
          <div class="header-sync-section-label">同步渠道</div>
          <div class="header-sync-channels" role="group" aria-label="切换同步渠道">
            <button
              v-for="ch in availableChannels"
              :key="ch.id"
              type="button"
              class="header-sync-channel"
              :class="{ 'is-active': ch.active }"
              :aria-pressed="ch.active"
              @click="handleSelectChannel(ch.id)"
            >
              <ProviderIcon :provider="ch.id" :size="13" class="header-sync-channel-icon" />
              <span class="header-sync-channel-name">{{ ch.label }}</span>
              <span class="header-sync-channel-meta">
                <span class="header-sync-channel-state" :class="ch.verified ? 'is-verified' : 'is-pending'">
                  {{ ch.verified ? '已连通' : '未测试' }}
                </span>
                <Check v-if="ch.active" size="12" stroke-width="2.4" class="header-sync-channel-check" aria-hidden="true" />
              </span>
            </button>
          </div>
          <div class="header-sync-divider"></div>
        </div>

        <button
          v-for="item in syncMenuOptions"
          :key="item.action"
          type="button"
          class="header-sync-item"
          role="menuitem"
          @click="handleSelectSyncAction(item.action)"
        >
          <component :is="item.icon" size="14" stroke-width="1.75" class="header-sync-item-svg" />
          <span class="header-sync-item-title">{{ item.title }}</span>
        </button>
        <div class="header-sync-divider"></div>
        <button
          type="button"
          class="header-sync-item"
          role="menuitem"
          @click="handleOpenCloudSettings"
        >
          <Settings size="14" stroke-width="1.75" class="header-sync-item-svg" />
          <span class="header-sync-item-title">同步设置</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { RefreshCw, Upload, Download, Settings, Check } from '@lucide/vue';
import ProviderIcon from './ProviderIcon.vue';
import {
  getConfiguredCloudSyncInfo,
  getAvailableCloudSyncChannels,
  setActiveCloudProvider
} from '../utils/cloudSync';
import {
  formatCompactSyncTime,
  getCloudProviderLabel,
  getSyncAriaLabel,
  getSyncShortText
} from '../utils/cloudSyncDisplay';

const props = defineProps({
  isCloudSyncing: { type: Boolean, default: false },
  placement: { type: String, default: 'header' }
});

const emit = defineEmits(['cloud-sync-action', 'open-cloud-settings']);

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

const syncShortText = computed(() =>
  getSyncShortText(cloudSyncInfo.value, props.isCloudSyncing)
);

const syncAriaLabel = computed(() =>
  getSyncAriaLabel(cloudSyncInfo.value, props.isCloudSyncing)
);

const syncMenuOptions = [
  { action: 'bidirectional', title: '双向同步', icon: RefreshCw },
  { action: 'push', title: '推送备份', icon: Upload },
  { action: 'pull', title: '拉取恢复', icon: Download }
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

function handlePointerDownOutside(e) {
  if (showSyncMenu.value && syncMenuRef.value && !syncMenuRef.value.contains(e.target)) {
    showSyncMenu.value = false;
  }
}

function handleKeyDown(e) {
  if (e.key === 'Escape' && showSyncMenu.value) {
    showSyncMenu.value = false;
  }
}

watch(() => props.isCloudSyncing, (syncing) => {
  if (!syncing) {
    refreshCloudSyncState();
  }
});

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
  document.addEventListener('mousedown', handlePointerDownOutside);
  document.addEventListener('touchstart', handlePointerDownOutside, { passive: true });
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('nicemd-cloud-provider-changed', refreshCloudSyncState);
  window.removeEventListener('nicemd-cloud-sync-completed', refreshCloudSyncState);
  window.removeEventListener('nicemd-tidb-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-neon-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-github-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-oss-sync-config-updated', refreshCloudSyncState);
  window.removeEventListener('nicemd-cloud-sync-config-updated', refreshCloudSyncState);
  window.removeEventListener('storage', refreshCloudSyncState);
  document.removeEventListener('mousedown', handlePointerDownOutside);
  document.removeEventListener('touchstart', handlePointerDownOutside);
  document.removeEventListener('keydown', handleKeyDown);
});
</script>

<style scoped>
.header-sync-wrapper {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.btn-header-sync {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 40px;
  /* iOS 26：34 高玻璃胶囊钮，图标 + 文字保留。 */
  height: 34px;
  box-sizing: border-box;
  padding: 3px 8px;
  border: 1px solid var(--ios-glass-stroke);
  border-radius: 999px;
  background: var(--ios-glass-fallback);
  background: var(--ios-glass-bg);
  -webkit-backdrop-filter: var(--ios-glass-blur);
  backdrop-filter: var(--ios-glass-blur);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    0 2px 8px rgba(24, 24, 27, 0.06);
  color: #52525b;
  font-family: inherit;
  cursor: pointer;
  flex-shrink: 0;
  outline: none;
  -webkit-tap-highlight-color: transparent;
  transition: background 180ms ease, color 180ms ease, transform 280ms var(--ios-ease-droplet);
}

.btn-header-sync:hover,
.btn-header-sync.is-active {
  background: var(--ios-accent-soft);
  border-color: var(--ios-accent-border);
  color: var(--ios-accent);
}

.btn-header-sync:active {
  transform: scale(0.91, 0.95);
}

html.dark .btn-header-sync,
html[data-color-mode="dark"] .btn-header-sync {
  background: var(--ios-glass-fallback-dark);
  background: var(--ios-glass-bg-dark);
  border-color: var(--ios-glass-stroke-dark);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  color: #cbd5e1;
}

.header-sync-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  transition: color 0.18s ease;
}

.btn-header-sync.is-configured .header-sync-icon {
  color: #10b981;
}

.btn-header-sync.is-configured:hover .header-sync-icon,
.btn-header-sync.is-configured.is-active .header-sync-icon {
  color: #059669;
}

.header-sync-text {
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.2px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: #52525b;
  transition: color 0.18s ease;
}

.btn-header-sync:hover .header-sync-text,
.btn-header-sync.is-active .header-sync-text {
  color: #111215;
}

.btn-header-sync.is-footer {
  position: relative;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
  min-width: 0;
  /* 底部工具条高度 32px，胶囊钮 26px 高并通过 ::after 扩到 38px 触控热区 */
  height: 26px;
  padding: 0 9px;
  margin-left: -4px;
  border-radius: 999px;
  color: #52525b;
}

.btn-header-sync.is-footer::after {
  content: '';
  position: absolute;
  inset: -6px -4px;
}

.btn-header-sync.is-footer .header-sync-icon {
  width: 13px;
  height: 13px;
}

.btn-header-sync.is-footer .header-sync-text {
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: 0;
  color: inherit;
}

.btn-header-sync.is-footer.is-configured .header-sync-text {
  color: #3f3f46;
}

.btn-header-sync.is-syncing,
.btn-header-sync.is-syncing .header-sync-icon,
.btn-header-sync.is-syncing .header-sync-text {
  color: var(--brand-primary-hover);
  cursor: wait;
}

@keyframes headerSyncSpin {
  to { transform: rotate(360deg); }
}

.header-sync-icon.is-spinning {
  animation: headerSyncSpin 0.9s linear infinite;
}

.header-sync-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 218px;
  max-width: calc(100vw - 24px);
  max-height: min(68vh, 380px);
  overflow-y: auto;
  /* 高密冷雾晶白表面：防透底且与全局中性液态玻璃色系一致 */
  background: linear-gradient(175deg, rgba(255, 255, 255, 0.97) 0%, rgba(244, 248, 251, 0.95) 100%);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid rgba(15, 23, 42, 0.09);
  border-radius: 22px;
  padding: 7px;
  box-shadow:
    inset 0 1.25px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(15, 23, 42, 0.055),
    0 22px 50px -10px rgba(15, 23, 42, 0.22),
    0 6px 18px rgba(15, 23, 42, 0.08);
  z-index: 220;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.header-sync-dropdown.is-drop-up {
  top: auto;
  bottom: calc(100% + 10px);
  left: 0;
  right: auto;
}

.header-sync-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px 7px;
  border-bottom: 0.5px solid rgba(24, 24, 27, 0.08);
  margin-bottom: 3px;
}

.header-sync-provider {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: #111215;
  line-height: 1.2;
}

.header-sync-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.16);
  flex-shrink: 0;
}

.header-sync-time {
  font-size: 11px;
  font-weight: 400;
  color: #71717a;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.header-sync-channels-section {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.header-sync-section-label {
  padding: 3px 9px 2px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #71717a;
  line-height: 1.2;
}

.header-sync-channels {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 148px;
  overflow-y: auto;
  scrollbar-width: thin;
}

.header-sync-channel {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 9px;
  border: 0;
  border-radius: 13px;
  background: transparent;
  color: #18181b;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: background 180ms ease, color 180ms ease, transform 260ms var(--ios-ease-droplet);
  animation: sync-item-glide 280ms var(--ios-ease-liquid-out) both;
}

.header-sync-channel:active {
  transform: scale(0.97);
}

.header-sync-channel:hover {
  background: rgba(24, 24, 27, 0.055);
}

.header-sync-channel.is-active {
  background: var(--brand-primary-subtle);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.header-sync-channel-icon {
  flex-shrink: 0;
  color: #64748b;
}

.header-sync-channel.is-active .header-sync-channel-icon {
  color: var(--brand-primary-hover);
}

.header-sync-channel-name {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-sync-channel.is-active .header-sync-channel-name {
  font-weight: 600;
  color: #0f172a;
}

.header-sync-channel-meta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.header-sync-channel-state {
  font-size: 10.5px;
  line-height: 1;
  font-weight: 500;
}

.header-sync-channel-state.is-verified {
  color: #059669;
}

.header-sync-channel-state.is-pending {
  color: #94a3b8;
}

.header-sync-channel-check {
  color: var(--brand-primary-hover);
  flex-shrink: 0;
}

.header-sync-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  border: 0;
  border-radius: 13px;
  background: transparent;
  color: #18181b;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: background 180ms ease, color 180ms ease, transform 260ms var(--ios-ease-droplet);
  animation: sync-item-glide 300ms var(--ios-ease-liquid-out) both;
}

.header-sync-item:nth-of-type(1) { animation-delay: 20ms; }
.header-sync-item:nth-of-type(2) { animation-delay: 42ms; }
.header-sync-item:nth-of-type(3) { animation-delay: 64ms; }
.header-sync-item:nth-of-type(4) { animation-delay: 86ms; }

@keyframes sync-item-glide {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.header-sync-item:hover {
  background: rgba(24, 24, 27, 0.055);
}

.header-sync-item:active {
  transform: scale(0.965);
  background: rgba(24, 24, 27, 0.085);
}

.header-sync-item-svg {
  color: #52525b;
  flex-shrink: 0;
}

.header-sync-item:hover .header-sync-item-svg {
  color: #111215;
}

.header-sync-item-title {
  font-size: 13px;
  font-weight: 500;
  color: #18181b;
  line-height: 1.2;
  white-space: nowrap;
}

.header-sync-divider {
  height: 0.5px;
  background: rgba(24, 24, 27, 0.08);
  margin: 4px 6px;
}

.header-sync-pop-enter-active {
  transition: opacity 0.22s ease, transform 0.34s var(--ios-ease-menu);
  transform-origin: top right;
}

.header-sync-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.18s ease;
  transform-origin: top right;
}

.header-sync-pop-enter-from,
.header-sync-pop-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.9);
}

.header-sync-pop-up-enter-active {
  transition: opacity 0.22s ease, transform 0.34s var(--ios-ease-menu);
  transform-origin: bottom left;
}

.header-sync-pop-up-leave-active {
  transition: opacity 0.16s ease, transform 0.18s ease;
  transform-origin: bottom left;
}

.header-sync-pop-up-enter-from,
.header-sync-pop-up-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.9);
}

html.dark .btn-header-sync,
html[data-color-mode="dark"] .btn-header-sync {
  color: #a1a1aa;
}

html.dark .btn-header-sync:hover,
html.dark .btn-header-sync.is-active,
html[data-color-mode="dark"] .btn-header-sync:hover,
html[data-color-mode="dark"] .btn-header-sync.is-active {
  background: rgba(255, 255, 255, 0.12);
  color: #fafafa;
}

html.dark .btn-header-sync.is-configured .header-sync-icon,
html[data-color-mode="dark"] .btn-header-sync.is-configured .header-sync-icon {
  color: #34d399;
}

html.dark .btn-header-sync.is-configured:hover .header-sync-icon,
html.dark .btn-header-sync.is-configured.is-active .header-sync-icon,
html[data-color-mode="dark"] .btn-header-sync.is-configured:hover .header-sync-icon,
html[data-color-mode="dark"] .btn-header-sync.is-configured.is-active .header-sync-icon {
  color: #6ee7b7;
}

html.dark .header-sync-text,
html[data-color-mode="dark"] .header-sync-text {
  color: #a1a1aa;
}

html.dark .btn-header-sync:hover .header-sync-text,
html.dark .btn-header-sync.is-active .header-sync-text,
html[data-color-mode="dark"] .btn-header-sync:hover .header-sync-text,
html[data-color-mode="dark"] .btn-header-sync.is-active .header-sync-text {
  color: #fafafa;
}

html.dark .btn-header-sync.is-syncing,
html.dark .btn-header-sync.is-syncing .header-sync-icon,
html.dark .btn-header-sync.is-syncing .header-sync-text,
html[data-color-mode="dark"] .btn-header-sync.is-syncing,
html[data-color-mode="dark"] .btn-header-sync.is-syncing .header-sync-icon,
html[data-color-mode="dark"] .btn-header-sync.is-syncing .header-sync-text {
  color: var(--brand-primary);
}

html.dark .header-sync-dropdown,
html[data-color-mode="dark"] .header-sync-dropdown {
  background: linear-gradient(175deg, rgba(30, 34, 42, 0.97) 0%, rgba(19, 21, 27, 0.96) 100%);
  border-color: rgba(255, 255, 255, 0.13);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.15),
    0 22px 52px rgba(0, 0, 0, 0.65);
}

html.dark .header-sync-header,
html[data-color-mode="dark"] .header-sync-header {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

html.dark .header-sync-divider,
html[data-color-mode="dark"] .header-sync-divider {
  background: rgba(255, 255, 255, 0.08);
}

html.dark .header-sync-provider,
html.dark .header-sync-item-title,
html.dark .header-sync-channel-name,
html[data-color-mode="dark"] .header-sync-provider,
html[data-color-mode="dark"] .header-sync-item-title,
html[data-color-mode="dark"] .header-sync-channel-name {
  color: #f1f5f9;
}

html.dark .header-sync-channel:hover,
html[data-color-mode="dark"] .header-sync-channel:hover {
  background: rgba(255, 255, 255, 0.08);
}

html.dark .header-sync-channel.is-active,
html[data-color-mode="dark"] .header-sync-channel.is-active {
  background: var(--brand-primary-subtle);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

html.dark .header-sync-channel.is-active .header-sync-channel-icon,
html.dark .header-sync-channel-check,
html[data-color-mode="dark"] .header-sync-channel.is-active .header-sync-channel-icon,
html[data-color-mode="dark"] .header-sync-channel-check {
  color: var(--brand-primary);
}

html.dark .header-sync-channel.is-active .header-sync-channel-name,
html[data-color-mode="dark"] .header-sync-channel.is-active .header-sync-channel-name {
  color: #ffffff;
}

html.dark .header-sync-channel-state.is-verified,
html[data-color-mode="dark"] .header-sync-channel-state.is-verified {
  color: #34d399;
}

html.dark .header-sync-channel-check,
html[data-color-mode="dark"] .header-sync-channel-check {
  color: #fafafa;
}

html.dark .header-sync-channel-state.is-pending,
html.dark .header-sync-section-label,
html[data-color-mode="dark"] .header-sync-channel-state.is-pending,
html[data-color-mode="dark"] .header-sync-section-label {
  color: #a1a1aa;
}

html.dark .header-sync-item-svg,
html[data-color-mode="dark"] .header-sync-item-svg {
  color: #a1a1aa;
}

html.dark .header-sync-item:hover,
html[data-color-mode="dark"] .header-sync-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

html.dark .header-sync-item:hover .header-sync-item-svg,
html[data-color-mode="dark"] .header-sync-item:hover .header-sync-item-svg {
  color: #ffffff;
}
</style>

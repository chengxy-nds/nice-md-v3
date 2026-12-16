<template>
  <div class="doc-save-status-wrap hide-on-narrow" :class="{ 'is-footer': placement === 'footer' }">
    <button
      type="button"
      class="doc-save-status-btn"
      :class="[`is-${status.kind}`, { 'is-footer': placement === 'footer' }]"
      :aria-label="status.ariaLabel"
      :disabled="status.kind === 'syncing'"
      @click="$emit('save-now')"
    >
      <span class="doc-save-icon" :class="{ 'is-spinning': status.kind === 'saving' || status.kind === 'syncing' }">
        <Loader2 v-if="status.kind === 'saving'" size="13.5" stroke-width="2.1" />
        <RefreshCw v-else-if="status.kind === 'syncing'" size="13.5" stroke-width="2" />
        <CloudCheck v-else-if="status.kind === 'backed-up'" size="14.5" stroke-width="1.95" />
        <CloudUpload v-else-if="status.kind === 'pending-backup'" size="14.5" stroke-width="1.95" />
        <AlertCircle v-else-if="status.kind === 'error'" size="14" stroke-width="2" />
        <CheckCircle2 v-else size="13.5" stroke-width="2" />
      </span>
      <span class="doc-save-label">{{ status.shortLabel }}</span>
      <span v-if="placement === 'footer' && status.timeLabel" class="doc-save-time">· {{ status.timeLabel }}</span>
    </button>

    <div class="doc-save-popover" role="tooltip">
      <div class="doc-save-row">
        <span class="doc-save-row-key">本地</span>
        <span class="doc-save-row-val">{{ status.localDetail }}</span>
      </div>
      <div class="doc-save-row">
        <span class="doc-save-row-key">云端</span>
        <span class="doc-save-row-val" :class="{ 'is-error': status.kind === 'error', 'is-ok': status.kind === 'backed-up' }">
          {{ status.cloudDetail }}
        </span>
      </div>
      <div class="doc-save-hint">{{ status.actionHint }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import {
  CheckCircle2,
  CloudCheck,
  CloudUpload,
  Loader2,
  RefreshCw,
  AlertCircle
} from '@lucide/vue';
import { resolveDocSaveStatus } from '../utils/docSaveStatus';

const props = defineProps({
  localState: { type: String, default: 'saved' },
  localSavedAt: { type: Number, default: null },
  cloudConfigured: { type: Boolean, default: false },
  cloudEnabled: { type: Boolean, default: false },
  cloudAutoSync: { type: Boolean, default: false },
  cloudProvider: { type: String, default: '' },
  cloudState: { type: String, default: 'idle' },
  cloudSyncedAt: { type: Number, default: null },
  docUpdatedAt: { type: Number, default: null },
  cloudError: { type: String, default: '' },
  placement: { type: String, default: 'toolbar' }
});

defineEmits(['save-now']);

const status = computed(() => resolveDocSaveStatus({
  localState: props.localState,
  localSavedAt: props.localSavedAt,
  cloudConfigured: props.cloudConfigured,
  cloudEnabled: props.cloudEnabled,
  cloudAutoSync: props.cloudAutoSync,
  cloudProvider: props.cloudProvider,
  cloudState: props.cloudState,
  cloudSyncedAt: props.cloudSyncedAt,
  docUpdatedAt: props.docUpdatedAt,
  cloudError: props.cloudError
}));
</script>

<style scoped>
.doc-save-status-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.doc-save-status-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 12px;
  font-weight: 500;
  font-family: var(--font-sans, inherit);
  white-space: nowrap;
  cursor: pointer;
  outline: none;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s var(--ease-spring);
}

.doc-save-status-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.85);
  border-color: rgba(15, 23, 42, 0.08);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
  color: var(--text-main, #0F172A);
}

@media (hover: hover) and (min-width: 961px) {
  .doc-save-status-btn:hover:not(:disabled),
  html.dark .doc-save-status-btn:hover:not(:disabled) {
    background: transparent;
    border-color: transparent;
    box-shadow: none;
  }

  .doc-save-status-btn:hover:not(:disabled) .doc-save-icon:not(.is-spinning) {
    transform: scale(1.1);
  }
}

.doc-save-icon {
  transition: transform 0.22s var(--ease-spring, cubic-bezier(0.22, 1.24, 0.34, 1));
}

.doc-save-status-btn:active:not(:disabled) {
  transform: scale(0.94, 0.97);
}

.doc-save-status-btn:disabled {
  cursor: wait;
}

.doc-save-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: color 0.16s ease;
}

.doc-save-status-btn.is-saved-local .doc-save-icon,
.doc-save-status-btn.is-backed-up .doc-save-icon {
  color: #10b981;
}

.doc-save-status-btn.is-saving .doc-save-icon,
.doc-save-status-btn.is-pending-backup .doc-save-icon,
.doc-save-status-btn.is-syncing .doc-save-icon {
  color: var(--text-muted, #64748B);
}

.doc-save-status-btn.is-error {
  color: #dc2626;
}

.doc-save-status-btn.is-error .doc-save-icon {
  color: #dc2626;
}

.doc-save-label {
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.doc-save-time {
  line-height: 1;
  font-size: 11px;
  font-weight: 400;
  color: var(--text-muted, #94A3B8);
  opacity: 0.82;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}

@keyframes docSaveSpin {
  to { transform: rotate(360deg); }
}

.doc-save-icon.is-spinning {
  animation: docSaveSpin 0.9s linear infinite;
}

.doc-save-status-btn.is-footer {
  height: 22px;
  padding: 0 6px;
  gap: 4.5px;
  border-radius: 5px;
  font-size: 11.5px;
  color: var(--text-muted, #64748B);
}

.doc-save-status-btn.is-footer:hover:not(:disabled) {
  background: rgba(15, 23, 42, 0.06);
  border-color: transparent;
  box-shadow: none;
  color: var(--text-main, #0F172A);
}

html.dark .doc-save-status-btn.is-footer:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
  color: #f1f5f9;
}

.doc-save-popover {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  min-width: 204px;
  max-width: calc(100vw - 32px);
  padding: 10px 12px 9px;
  border-radius: 13px;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
  z-index: 120;
  display: flex;
  flex-direction: column;
  gap: 5px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-7px) scale(0.84, 0.78);
  transform-origin: top left;
  transition:
    opacity 0.18s ease,
    transform 0.34s cubic-bezier(0.20, 1.24, 0.32, 1),
    visibility 0.18s ease;
}

.doc-save-status-wrap.is-footer .doc-save-popover {
  top: auto;
  bottom: calc(100% + 8px);
  transform: translateY(7px) scale(0.84, 0.78);
  transform-origin: bottom left;
}

.doc-save-status-wrap:hover .doc-save-popover,
.doc-save-status-wrap:focus-within .doc-save-popover {
  opacity: 1;
  visibility: visible;
  transform: translateY(0) scale(1, 1);
}

.doc-save-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  font-size: 12px;
  line-height: 1.35;
}

.doc-save-row-key {
  color: #94a3b8;
  font-weight: 500;
  flex-shrink: 0;
}

.doc-save-row-val {
  color: #1e293b;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.doc-save-row-val.is-ok {
  color: #059669;
}

.doc-save-row-val.is-error {
  color: #dc2626;
}

.doc-save-hint {
  margin-top: 2px;
  padding-top: 5px;
  border-top: 1px solid #eef2f6;
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.25;
  white-space: nowrap;
}

html.dark .doc-save-status-btn {
  color: #94a3b8;
}

html.dark .doc-save-status-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
  color: #f1f5f9;
}

html.dark .doc-save-status-btn.is-saved-local .doc-save-icon,
html.dark .doc-save-status-btn.is-backed-up .doc-save-icon {
  color: #34d399;
}

html.dark .doc-save-status-btn.is-error {
  color: #f87171;
}

html.dark .doc-save-status-btn.is-error .doc-save-icon {
  color: #f87171;
}

html.dark .doc-save-popover {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
}

html.dark .doc-save-row-val {
  color: #f1f5f9;
}

html.dark .doc-save-row-val.is-ok {
  color: #34d399;
}

html.dark .doc-save-row-val.is-error {
  color: #f87171;
}

html.dark .doc-save-hint {
  border-top-color: rgba(255, 255, 255, 0.08);
  color: #94a3b8;
}

@media (max-width: 960px) {
  .doc-save-status-wrap.is-footer {
    display: none;
  }
}
</style>

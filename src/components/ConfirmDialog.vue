<script setup>
import { onMounted, onUnmounted } from 'vue';
import { useConfirmState } from '../utils/confirmDialog';
import { AlertCircle } from '@lucide/vue';

const state = useConfirmState();

function confirm() {
  state.value.resolve?.(true);
  state.value.open = false;
}

function chooseAction(value) {
  state.value.resolve?.(value);
  state.value.open = false;
}

function cancel() {
  state.value.resolve?.(Array.isArray(state.value.actions) ? null : false);
  state.value.open = false;
}

function handleKeydown(e) {
  if (e.key === 'Escape' && state.value.open) {
    e.preventDefault();
    cancel();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Transition name="nx-modal-sm">
  <div v-if="state.open" class="dialog-overlay" @click.self="cancel">
    <div
      class="dialog-card nx-modal-card"
      :class="{ 'has-multi-actions': Array.isArray(state.actions) && state.actions.length > 0 }"
      role="dialog"
      aria-modal="true"
    >
      <div class="dialog-header">
        <div v-if="state.danger" class="danger-icon-box">
          <AlertCircle size="14" stroke-width="2.2" />
        </div>
        <h3 class="dialog-title">{{ state.title }}</h3>
      </div>
      <p class="dialog-message">{{ state.message }}</p>
      <div
        class="dialog-actions"
        :class="{ 'is-multi': Array.isArray(state.actions) && state.actions.length > 0 }"
      >
        <button class="btn-cancel nx-press" @click="cancel">{{ state.cancelText }}</button>
        <template v-if="Array.isArray(state.actions) && state.actions.length > 0">
          <button
            v-for="act in state.actions"
            :key="act.value"
            class="nx-press"
            :class="[
              act.variant === 'secondary' ? 'btn-secondary' : 'btn-confirm',
              { 'is-danger': act.variant === 'danger' }
            ]"
            @click="chooseAction(act.value)"
          >{{ act.label }}</button>
        </template>
        <button
          v-else
          class="btn-confirm nx-press"
          :class="{ 'is-danger': state.danger }"
          @click="confirm"
        >{{ state.confirmText }}</button>
      </div>
    </div>
  </div>
</Transition>
</template>

<style scoped>
.dialog-overlay {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

/* Unified Liquid Glass Dialog Card */
.dialog-card {
  background: var(--glass-modal-bg);
  backdrop-filter: var(--glass-modal-blur);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  border: 1px solid var(--glass-modal-border);
  border-radius: 18px;
  box-shadow: var(--glass-modal-shadow);
  padding: 20px 22px;
  width: 360px;
  max-width: 92vw;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-family: var(--font-sans);
  box-sizing: border-box;
}

.dialog-card.has-multi-actions {
  width: 416px;
}

.dialog-header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.danger-icon-box {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dialog-title {
  font-family: var(--font-sans);
  font-size: 16.5px;
  font-weight: 600;
  color: var(--text-main, #1F2937);
  letter-spacing: -0.01em;
  margin: 0;
}

.dialog-message {
  font-size: 13px;
  color: var(--text-muted, #6B7280);
  line-height: 1.5;
  margin: 0;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

/* UI Kit Action Buttons */
.btn-cancel {
  padding: 7px 14px;
  border: 1px solid var(--border-color, #E2E8F0);
  border-radius: 8px;
  background: var(--bg-card, #FFFFFF);
  color: var(--text-main, #374151);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
}

.btn-cancel:hover {
  background: var(--bg-capsule, #F3F4F6);
  border-color: var(--border-strong, #CBD5E1);
  color: var(--text-main, #1F2937);
}

.btn-secondary {
  padding: 7px 14px;
  border: 1px solid rgba(24, 24, 27, 0.16);
  border-radius: 8px;
  background: rgba(24, 24, 27, 0.05);
  color: var(--text-main, #18181B);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out);
}

.btn-secondary:hover {
  background: rgba(24, 24, 27, 0.1);
  border-color: rgba(24, 24, 27, 0.24);
}

.btn-confirm {
  padding: 7px 16px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--brand-primary, #18181B);
  color: var(--brand-on-primary, #FAFAF9);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
  box-shadow: 0 1px 2px rgba(24, 24, 27, 0.16);
}

.btn-confirm:hover {
  background: var(--brand-primary-hover, #27272A);
  box-shadow: 0 4px 12px rgba(24, 24, 27, 0.22);
}

.btn-confirm.is-danger {
  background: #ef4444;
  box-shadow: 0 1px 2px rgba(239, 68, 68, 0.18);
}

.btn-confirm.is-danger:hover {
  background: #dc2626;
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.28);
}

/* Dark Mode Adaptation */
html.dark .dialog-card,
html[data-color-mode="dark"] .dialog-card {
  background: var(--glass-modal-bg);
  border-color: var(--glass-modal-border);
  box-shadow: var(--glass-modal-shadow);
}

html.dark .dialog-title,
html[data-color-mode="dark"] .dialog-title {
  color: #f4f4f5;
}

html.dark .dialog-message,
html[data-color-mode="dark"] .dialog-message {
  color: #a1a1aa;
}

html.dark .btn-cancel,
html[data-color-mode="dark"] .btn-cancel {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
  color: #e4e4e7;
}

html.dark .btn-cancel:hover,
html[data-color-mode="dark"] .btn-cancel:hover {
  background: rgba(255, 255, 255, 0.14);
}

html.dark .btn-secondary,
html[data-color-mode="dark"] .btn-secondary {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.18);
  color: #f4f4f5;
}

html.dark .btn-secondary:hover,
html[data-color-mode="dark"] .btn-secondary:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.26);
}

@media (max-width: 640px) {
  .dialog-overlay {
    padding: 16px;
    padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    background: rgba(17, 18, 21, 0.36);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
  }

  .dialog-card {
    width: 100%;
    max-width: 344px;
    padding: 20px 18px 18px;
    border-radius: 26px;
    gap: 10px;
    background: var(--glass-modal-bg);
    backdrop-filter: var(--glass-modal-blur);
    -webkit-backdrop-filter: var(--glass-modal-blur);
    border: 1px solid var(--glass-modal-border);
    box-shadow: var(--glass-modal-shadow);
  }

  html.dark .dialog-card,
  html[data-color-mode="dark"] .dialog-card {
    background: var(--glass-modal-bg);
    border-color: var(--glass-modal-border);
    box-shadow: var(--glass-modal-shadow);
  }

  .danger-icon-box {
    width: 26px;
    height: 26px;
    border-radius: 999px;
  }

  .dialog-title {
    font-size: 16px;
    line-height: 1.35;
    color: var(--text-main);
  }

  .dialog-message {
    font-size: 13px;
    line-height: 1.55;
    color: var(--text-muted);
  }

  .dialog-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 8px;
  }

  .dialog-actions.is-multi {
    grid-template-columns: 1fr;
  }

  .btn-cancel,
  .btn-secondary,
  .btn-confirm {
    width: 100%;
    height: 42px;
    padding: 0 12px;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: none;
    transition: transform 240ms cubic-bezier(0.22, 1.15, 0.36, 1), background-color 180ms ease;
  }

  .btn-cancel:active,
  .btn-secondary:active,
  .btn-confirm:active {
    transform: scale(0.95);
  }

  .btn-cancel {
    background: rgba(15, 23, 42, 0.06);
    border-color: rgba(15, 23, 42, 0.07);
    color: #334155;
  }

  .btn-confirm {
    background: var(--btn-primary-bg);
    color: #ffffff;
    border-color: var(--btn-primary-border);
    box-shadow: var(--btn-primary-shadow);
  }

  .btn-confirm:hover {
    background: var(--btn-primary-hover);
    box-shadow: var(--btn-primary-hover-shadow);
  }

  .btn-confirm.is-danger {
    background: linear-gradient(180deg, #ef4444 0%, #dc2626 100%);
    color: #ffffff;
    box-shadow: 0 6px 16px -4px rgba(220, 38, 38, 0.34);
  }

  html.dark .btn-cancel,
  html[data-color-mode="dark"] .btn-cancel {
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(255, 255, 255, 0.12);
    color: #e2e8f0;
  }

  html.dark .btn-confirm:not(.is-danger),
  html[data-color-mode="dark"] .btn-confirm:not(.is-danger) {
    background: var(--btn-primary-bg);
    color: #ffffff;
    border-color: var(--btn-primary-border);
    box-shadow: var(--btn-primary-shadow);
  }
}
</style>

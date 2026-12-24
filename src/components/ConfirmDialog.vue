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

/* UI Kit Action Buttons — Nav-Rail Matte Raised Tile (Option A) */
.btn-cancel,
.btn-secondary {
  padding: 7px 14px;
  border: none;
  border-radius: 9px;
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.btn-cancel:hover,
.btn-secondary:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: var(--text-main);
}

.btn-cancel:active,
.btn-secondary:active,
.btn-confirm:active {
  transform: scale(0.96);
}

.btn-confirm {
  padding: 7px 16px;
  border: none;
  border-radius: 10px;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: var(--btn-primary-shadow);
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease, transform 120ms ease;
}

.btn-confirm:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.btn-confirm.is-danger {
  background: #dc2626;
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 0 0 1px rgba(220, 38, 38, 0.45),
    0 3px 10px -1px rgba(220, 38, 38, 0.34);
}

.btn-confirm.is-danger:hover {
  background: #b91c1c;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.26),
    0 0 0 1px rgba(220, 38, 38, 0.55),
    0 4px 12px -1px rgba(220, 38, 38, 0.42);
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
html[data-color-mode="dark"] .btn-cancel,
html.dark .btn-secondary,
html[data-color-mode="dark"] .btn-secondary {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
}

html.dark .btn-cancel:hover,
html[data-color-mode="dark"] .btn-cancel:hover,
html.dark .btn-secondary:hover,
html[data-color-mode="dark"] .btn-secondary:hover {
  background: var(--tile-hover-bg);
  color: #ffffff;
  box-shadow: var(--tile-hover-shadow);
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
    border-radius: 10px;
    font-size: 14px;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: transform 140ms ease, background-color 160ms ease, box-shadow 160ms ease;
  }

  .btn-cancel:active,
  .btn-secondary:active,
  .btn-confirm:active {
    transform: scale(0.96);
  }

  .btn-cancel,
  .btn-secondary {
    background: var(--tile-bg);
    color: var(--tile-text, var(--text-main));
    box-shadow: var(--tile-shadow);
  }

  .btn-confirm {
    background: var(--btn-primary-bg);
    color: var(--btn-primary-text);
    box-shadow: var(--btn-primary-shadow);
  }

  .btn-confirm:hover {
    background: var(--btn-primary-hover);
    box-shadow: var(--btn-primary-hover-shadow);
  }

  .btn-confirm.is-danger {
    background: #dc2626;
    color: #ffffff;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.22),
      0 0 0 1px rgba(220, 38, 38, 0.45),
      0 3px 10px -1px rgba(220, 38, 38, 0.34);
  }

  html.dark .btn-cancel,
  html[data-color-mode="dark"] .btn-cancel,
  html.dark .btn-secondary,
  html[data-color-mode="dark"] .btn-secondary {
    background: var(--tile-bg);
    color: var(--tile-text, var(--text-main));
    box-shadow: var(--tile-shadow);
  }

  html.dark .btn-confirm:not(.is-danger),
  html[data-color-mode="dark"] .btn-confirm:not(.is-danger) {
    background: var(--btn-primary-bg);
    color: var(--btn-primary-text);
    box-shadow: var(--btn-primary-shadow);
  }
}
</style>

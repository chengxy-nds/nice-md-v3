<script setup>
import { useConfirmState } from '../utils/confirmDialog';
import { AlertCircle } from '@lucide/vue';

const state = useConfirmState();

function confirm() {
  state.value.resolve?.(true);
  state.value.open = false;
}

function cancel() {
  state.value.resolve?.(false);
  state.value.open = false;
}
</script>

<template>
  <Transition name="nx-modal-sm">
  <div v-if="state.open" class="dialog-overlay" @click.self="cancel">
    <div class="dialog-card nx-modal-card">
      <div class="dialog-header">
        <div v-if="state.danger" class="danger-icon-box">
          <AlertCircle size="14" stroke-width="2.2" />
        </div>
        <h3 class="dialog-title">{{ state.title }}</h3>
      </div>
      <p class="dialog-message">{{ state.message }}</p>
      <div class="dialog-actions">
        <button class="btn-cancel nx-press" @click="cancel">{{ state.cancelText }}</button>
        <button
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
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

/* Figma UI Kit Dialog Card */
.dialog-card {
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, #E2E8F0);
  border-radius: 12px;
  box-shadow: 
    0 12px 36px rgba(19, 10, 46, 0.12),
    0 2px 8px rgba(19, 10, 46, 0.04);
  padding: 20px 22px;
  width: 360px;
  max-width: 92vw;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-family: var(--font-sans);
  box-sizing: border-box;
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
  font-size: 17px;
  font-weight: 700;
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

.btn-confirm {
  padding: 7px 16px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--brand-primary, #00C8D7);
  color: #ffffff;
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
  box-shadow: 0 1px 2px rgba(0, 200, 215, 0.18);
}

.btn-confirm:hover {
  background: var(--brand-primary-hover, #00A9B8);
  box-shadow: 0 4px 12px rgba(0, 200, 215, 0.28);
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
  background: #17171b;
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.56);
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
    background: linear-gradient(180deg, rgba(253, 253, 251, 0.98) 0%, rgba(246, 245, 240, 0.96) 100%);
    backdrop-filter: blur(28px) saturate(180%);
    -webkit-backdrop-filter: blur(28px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.94);
    box-shadow:
      0 24px 54px -10px rgba(17, 18, 21, 0.24),
      0 0 0 0.5px rgba(24, 24, 27, 0.06),
      inset 0 1px 0 rgba(255, 255, 255, 0.98);
  }

  html.dark .dialog-card,
  html[data-color-mode="dark"] .dialog-card {
    background: linear-gradient(180deg, rgba(28, 28, 33, 0.98) 0%, rgba(19, 19, 23, 0.96) 100%);
    border-color: rgba(255, 255, 255, 0.14);
    box-shadow:
      0 24px 54px -10px rgba(0, 0, 0, 0.62),
      inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }

  .danger-icon-box {
    width: 26px;
    height: 26px;
    border-radius: 999px;
  }

  .dialog-title {
    font-size: 16px;
    line-height: 1.35;
    color: #111215;
  }

  .dialog-message {
    font-size: 13px;
    line-height: 1.55;
    color: #52525b;
  }

  .dialog-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 8px;
  }

  .btn-cancel,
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
  .btn-confirm:active {
    transform: scale(0.95);
  }

  .btn-cancel {
    background: rgba(24, 24, 27, 0.06);
    border-color: rgba(24, 24, 27, 0.065);
    color: #27272a;
  }

  .btn-confirm {
    background: linear-gradient(180deg, #2b2b30 0%, #141417 100%);
    color: #ffffff;
    box-shadow: 0 6px 16px -4px rgba(17, 18, 21, 0.36);
  }

  .btn-confirm:hover {
    background: linear-gradient(180deg, #27272a 0%, #111215 100%);
    box-shadow: 0 6px 16px -4px rgba(17, 18, 21, 0.42);
  }

  .btn-confirm.is-danger {
    background: linear-gradient(180deg, #ef4444 0%, #dc2626 100%);
    color: #ffffff;
    box-shadow: 0 6px 16px -4px rgba(220, 38, 38, 0.34);
  }

  html.dark .btn-cancel,
  html[data-color-mode="dark"] .btn-cancel {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.12);
    color: #e4e4e7;
  }

  html.dark .btn-confirm:not(.is-danger),
  html[data-color-mode="dark"] .btn-confirm:not(.is-danger) {
    background: linear-gradient(180deg, #ffffff 0%, #e4e4e7 100%);
    color: #111215;
    box-shadow: 0 6px 18px -4px rgba(0, 0, 0, 0.5);
  }
}
</style>

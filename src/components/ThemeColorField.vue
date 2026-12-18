<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { Pipette } from '@lucide/vue';
import { normalizeHexColor } from '../utils/themeInspectorHelpers';

const props = defineProps({
  modelValue: { type: String, default: '' },
  fallback: { type: String, default: '#18181b' },
  swatches: { type: Array, default: () => [] },
  ariaLabel: { type: String, default: '颜色选择' }
});

const emit = defineEmits(['update:modelValue']);

const rootRef = ref(null);
const popoverRef = ref(null);
const popoverOpen = ref(false);
const popoverStyle = ref({});

const displayColor = computed(() => {
  const raw = String(props.modelValue || '').trim();
  return raw || props.fallback;
});

const isTransparent = computed(() => {
  const raw = String(props.modelValue || '').trim().toLowerCase();
  if (!raw) return false;
  if (raw === 'transparent' || raw === 'none') return true;
  if (/^(rgba|hsla)\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(raw)) return true;
  if (/^#[0-9a-f]{8}$/.test(raw) && raw.endsWith('00')) return true;
  return false;
});

const safeHex = computed(() => {
  return (normalizeHexColor(props.modelValue) || normalizeHexColor(props.fallback) || '#18181B').toLowerCase();
});

const normalizedSwatches = computed(() => {
  const list = Array.isArray(props.swatches) ? props.swatches : [];
  return list.slice(0, 12);
});

function positionPopover() {
  if (!rootRef.value || typeof window === 'undefined') return;
  const rect = rootRef.value.getBoundingClientRect();
  const popWidth = 248;
  const popHeight = 166;
  const margin = 10;

  let left = rect.left;
  if (left + popWidth > window.innerWidth - margin) {
    left = Math.max(margin, window.innerWidth - popWidth - margin);
  }
  if (left < margin) {
    left = margin;
  }

  const spaceBelow = window.innerHeight - rect.bottom;
  let top = rect.bottom + 6;
  if (spaceBelow < popHeight + 16 && rect.top > popHeight + 16) {
    top = rect.top - popHeight - 6;
  }

  popoverStyle.value = {
    position: 'fixed',
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    width: `${popWidth}px`,
    zIndex: 4200
  };
}

function togglePopover() {
  popoverOpen.value = !popoverOpen.value;
  if (popoverOpen.value) {
    nextTick(() => {
      positionPopover();
    });
  }
}

function closePopover() {
  popoverOpen.value = false;
}

function selectSwatch(hex) {
  emit('update:modelValue', hex.toLowerCase());
  closePopover();
}

function handleTextInput(e) {
  emit('update:modelValue', e.target.value);
}

function handleNativeColorInput(e) {
  emit('update:modelValue', e.target.value);
}

function handleDocMouseDown(e) {
  if (!popoverOpen.value) return;
  const target = e.target;
  if (rootRef.value?.contains(target) || popoverRef.value?.contains(target)) {
    return;
  }
  closePopover();
}

function handleDocKeyDown(e) {
  if (e.key === 'Escape' && popoverOpen.value) {
    closePopover();
  }
}

function handleWindowScrollOrResize() {
  if (popoverOpen.value) {
    positionPopover();
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocMouseDown);
  document.addEventListener('keydown', handleDocKeyDown);
  window.addEventListener('resize', handleWindowScrollOrResize);
  window.addEventListener('scroll', handleWindowScrollOrResize, true);
});

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocMouseDown);
  document.removeEventListener('keydown', handleDocKeyDown);
  window.removeEventListener('resize', handleWindowScrollOrResize);
  window.removeEventListener('scroll', handleWindowScrollOrResize, true);
});
</script>

<template>
  <div ref="rootRef" class="theme-color-field" :class="{ 'is-open': popoverOpen }">
    <button
      type="button"
      class="theme-color-swatch-btn"
      :aria-label="`${ariaLabel}色板`"
      :aria-expanded="popoverOpen"
      @click="togglePopover"
    >
      <span
        class="theme-color-swatch-fill"
        :class="{ 'is-transparent': isTransparent }"
        :style="isTransparent ? undefined : { backgroundColor: safeHex }"
      ></span>
    </button>
    <input
      type="text"
      :value="displayColor"
      :aria-label="ariaLabel"
      class="theme-color-hex-input"
      @input="handleTextInput"
      @focus="() => { if (!popoverOpen) togglePopover(); }"
    />

    <Teleport to="body">
      <Transition name="tc-palette-pop">
        <div
          v-if="popoverOpen"
          ref="popoverRef"
          class="theme-palette-popover"
          :style="popoverStyle"
          role="dialog"
          aria-label="当前主题色板"
          @mousedown.stop
        >
          <div class="theme-palette-header">
            <span class="theme-palette-title">当前主题色板</span>
            <span class="theme-palette-hint">快速吸色</span>
          </div>
          <div class="theme-palette-grid">
            <button
              v-for="hex in normalizedSwatches"
              :key="hex"
              type="button"
              class="theme-palette-chip"
              :class="{ 'is-selected': safeHex === hex.toLowerCase() }"
              :style="{ backgroundColor: hex }"
              :aria-label="`选用颜色 ${hex}`"
              :title="hex"
              @click="selectSwatch(hex)"
            ></button>
          </div>
          <div class="theme-palette-footer">
            <span class="theme-palette-custom-label">自定义取色</span>
            <label class="theme-palette-custom-trigger">
              <input
                type="color"
                :value="safeHex"
                aria-label="自定义取色器"
                class="theme-palette-native-input"
                @input="handleNativeColorInput"
              />
              <span class="theme-palette-custom-dot" :style="{ backgroundColor: safeHex }"></span>
              <span class="theme-palette-custom-hex">{{ safeHex.toUpperCase() }}</span>
              <Pipette :size="11" class="theme-palette-pipette" />
            </label>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.theme-color-field {
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 0 6px;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.09);
  background: #F6F5F1;
  box-shadow: inset 0 1px 2px rgba(24, 24, 27, 0.045);
  display: flex;
  align-items: center;
  gap: 5px;
  box-sizing: border-box;
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.theme-color-field:hover {
  border-color: rgba(24, 24, 27, 0.16);
  background: #FAF9F6;
}

.theme-color-field:focus-within,
.theme-color-field.is-open {
  border-color: rgba(24, 24, 27, 0.36);
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(24, 24, 27, 0.075);
}

.theme-color-swatch-btn {
  width: 15px;
  height: 15px;
  padding: 0;
  border-radius: 4px;
  border: none;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.12s ease;
}

.theme-color-swatch-btn:hover {
  transform: scale(1.06);
}

.theme-color-swatch-fill {
  width: 100%;
  height: 100%;
  display: block;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgba(24, 24, 27, 0.16);
}

.theme-color-swatch-fill.is-transparent {
  background-color: #ffffff;
  background-image: conic-gradient(
    #d4d4d8 90deg,
    #ffffff 90deg 180deg,
    #d4d4d8 180deg 270deg,
    #ffffff 270deg
  );
  background-size: 8px 8px;
}

.theme-color-hex-input {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: #18181b;
  font-size: 11.5px;
  font-weight: 400;
  letter-spacing: -0.02em;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  padding: 0;
}

html.dark .theme-color-field,
html[data-color-mode="dark"] .theme-color-field {
  background: rgba(0, 0, 0, 0.26);
  border-color: rgba(255, 255, 255, 0.095);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.36);
}

html.dark .theme-color-field:hover,
html[data-color-mode="dark"] .theme-color-field:hover {
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.18);
}

html.dark .theme-color-field:focus-within,
html.dark .theme-color-field.is-open,
html[data-color-mode="dark"] .theme-color-field:focus-within,
html[data-color-mode="dark"] .theme-color-field.is-open {
  border-color: rgba(244, 243, 239, 0.36);
  background: rgba(255, 255, 255, 0.07);
  box-shadow: 0 0 0 2.5px rgba(244, 243, 239, 0.09);
}

html.dark .theme-color-swatch-fill,
html[data-color-mode="dark"] .theme-color-swatch-fill {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
}

html.dark .theme-color-swatch-fill.is-transparent,
html[data-color-mode="dark"] .theme-color-swatch-fill.is-transparent {
  background-color: #27272a;
  background-image: conic-gradient(
    #52525b 90deg,
    #27272a 90deg 180deg,
    #52525b 180deg 270deg,
    #27272a 270deg
  );
}

html.dark .theme-color-hex-input,
html[data-color-mode="dark"] .theme-color-hex-input {
  color: #f4f4f5;
}

@media (max-width: 640px) {
  .theme-color-field {
    height: 2.5rem;
    min-height: 2.5rem;
  }
  .theme-color-hex-input {
    font-size: 0.9375rem;
  }
}
</style>

<style>
.theme-palette-popover {
  padding: 11px 12px;
  border-radius: 12px;
  background: var(--glass-popover-bg, rgba(255, 255, 255, 0.96));
  backdrop-filter: var(--glass-popover-blur, blur(26px) saturate(145%));
  -webkit-backdrop-filter: var(--glass-popover-blur, blur(26px) saturate(145%));
  border: 1px solid rgba(24, 24, 27, 0.09);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    0 16px 38px -8px rgba(24, 24, 27, 0.18),
    0 2px 8px rgba(24, 24, 27, 0.06);
  box-sizing: border-box;
  user-select: none;
}

html.dark .theme-palette-popover,
html[data-color-mode="dark"] .theme-palette-popover {
  background: var(--glass-popover-bg, rgba(32, 32, 30, 0.96));
  border-color: rgba(255, 255, 255, 0.14);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 20px 44px rgba(0, 0, 0, 0.55);
}

.theme-palette-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;
}

.theme-palette-title {
  font-size: 12px;
  font-weight: 500;
  color: #18181b;
}

.theme-palette-hint {
  font-size: 11px;
  color: #8c8c94;
}

html.dark .theme-palette-title,
html[data-color-mode="dark"] .theme-palette-title {
  color: #f4f4f5;
}

.theme-palette-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 7px;
  margin-bottom: 10px;
}

.theme-palette-chip {
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.12);
  padding: 0;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.theme-palette-chip:hover {
  transform: scale(1.08);
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.14);
}

.theme-palette-chip.is-selected {
  box-shadow: 0 0 0 2px #ffffff, 0 0 0 3.5px #18181b;
}

html.dark .theme-palette-chip,
html[data-color-mode="dark"] .theme-palette-chip {
  border-color: rgba(255, 255, 255, 0.16);
}

html.dark .theme-palette-chip.is-selected,
html[data-color-mode="dark"] .theme-palette-chip.is-selected {
  box-shadow: 0 0 0 2px var(--surface-modal-solid, #222220), 0 0 0 3.5px var(--text-main, #f4f3ef);
}

.theme-palette-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 9px;
  border-top: 1px solid rgba(24, 24, 27, 0.08);
}

html.dark .theme-palette-footer,
html[data-color-mode="dark"] .theme-palette-footer {
  border-top-color: rgba(255, 255, 255, 0.09);
}

.theme-palette-custom-label {
  font-size: 11.5px;
  color: #71717a;
}

html.dark .theme-palette-custom-label,
html[data-color-mode="dark"] .theme-palette-custom-label {
  color: #a1a1aa;
}

.theme-palette-custom-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid rgba(24, 24, 27, 0.10);
  background: rgba(24, 24, 27, 0.035);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.theme-palette-custom-trigger:hover {
  background: rgba(24, 24, 27, 0.07);
  border-color: rgba(24, 24, 27, 0.18);
}

html.dark .theme-palette-custom-trigger,
html[data-color-mode="dark"] .theme-palette-custom-trigger {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.14);
}

.theme-palette-native-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.theme-palette-custom-dot {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(24, 24, 27, 0.16);
}

.theme-palette-custom-hex {
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: #18181b;
}

.theme-palette-pipette {
  color: #71717a;
}

html.dark .theme-palette-custom-hex,
html[data-color-mode="dark"] .theme-palette-custom-hex {
  color: #f4f4f5;
}

.tc-palette-pop-enter-active,
.tc-palette-pop-leave-active {
  transition: opacity 140ms ease, transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.tc-palette-pop-enter-from,
.tc-palette-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}
</style>

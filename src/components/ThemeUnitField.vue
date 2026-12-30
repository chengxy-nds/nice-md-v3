<script setup>
import { computed, ref, onBeforeUnmount } from 'vue';
import { MoveHorizontal } from '@lucide/vue';
import {
  splitCssUnitValue,
  composeCssUnitValue,
  resolvePresetCssValue,
  isPresetCssMatch,
  cycleCssUnitValue
} from '../utils/themeInspectorHelpers';

const props = defineProps({
  label: { type: String, required: true },
  modelValue: { type: String, default: '' },
  defaultUnit: { type: String, default: 'px' },
  displayUnit: { type: String, default: '' },
  units: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
  presets: { type: Array, default: () => [] },
  step: { type: Number, default: 1 },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 120 },
  precision: { type: Number, default: 0 }
});

const emit = defineEmits(['update:modelValue']);

const parsed = computed(() => splitCssUnitValue(props.modelValue || props.placeholder, props.defaultUnit));
const isScrubbing = ref(false);

const suffixText = computed(() => {
  if (parsed.value.isRaw) return '';
  if (parsed.value.unit) return parsed.value.unit;
  return props.displayUnit || '';
});

const canCycleUnits = computed(() =>
  Array.isArray(props.units) && props.units.length > 1 && Boolean(suffixText.value)
);

function isPresetActive(presetVal) {
  return isPresetCssMatch(props.modelValue || props.placeholder, presetVal, props.defaultUnit);
}

function selectPreset(presetVal) {
  const next = resolvePresetCssValue(presetVal, props.defaultUnit);
  emit('update:modelValue', next);
}

function cycleUnit() {
  if (!canCycleUnits.value) return;
  const next = cycleCssUnitValue(props.modelValue, props.units, props.defaultUnit, props.placeholder);
  emit('update:modelValue', next);
}

function handleInput(e) {
  const raw = e.target.value;
  if (!String(raw).trim()) {
    emit('update:modelValue', '');
    return;
  }
  const next = composeCssUnitValue(raw, props.defaultUnit, props.modelValue || props.placeholder);
  emit('update:modelValue', next);
}

function handleKeyDown(e) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  const startNum = Number.parseFloat(parsed.value.num);
  if (!Number.isFinite(startNum)) return;
  e.preventDefault();
  const mult = e.shiftKey ? 5 : 1;
  const dir = e.key === 'ArrowUp' ? 1 : -1;
  const clamped = Math.max(props.min, Math.min(props.max, startNum + dir * props.step * mult));
  const formatted = props.precision > 0
    ? Number(clamped.toFixed(props.precision)).toString()
    : String(Math.round(clamped));
  const next = composeCssUnitValue(formatted, props.defaultUnit, props.modelValue || props.placeholder);
  emit('update:modelValue', next);
}

let dragStartX = 0;
let dragStartVal = 0;
let activeMoveHandler = null;
let activeUpHandler = null;

function stopScrub() {
  isScrubbing.value = false;
  if (activeMoveHandler) {
    window.removeEventListener('mousemove', activeMoveHandler);
    activeMoveHandler = null;
  }
  if (activeUpHandler) {
    window.removeEventListener('mouseup', activeUpHandler);
    activeUpHandler = null;
  }
  if (typeof document !== 'undefined') {
    document.body.style.cursor = '';
  }
}

function startScrub(e) {
  if (e.button !== 0) return;
  const startNum = Number.parseFloat(parsed.value.num);
  if (!Number.isFinite(startNum)) return;

  e.preventDefault();
  isScrubbing.value = true;
  dragStartX = e.clientX;
  dragStartVal = startNum;
  if (typeof document !== 'undefined') {
    document.body.style.cursor = 'ew-resize';
  }

  activeMoveHandler = (moveEvt) => {
    const deltaPx = moveEvt.clientX - dragStartX;
    const stepsDelta = Math.round(deltaPx / 4);
    const rawNext = dragStartVal + stepsDelta * props.step;
    const clamped = Math.max(props.min, Math.min(props.max, rawNext));
    const formatted = props.precision > 0
      ? Number(clamped.toFixed(props.precision)).toString()
      : String(Math.round(clamped));
    const next = composeCssUnitValue(formatted, props.defaultUnit, props.modelValue || props.placeholder);
    emit('update:modelValue', next);
  };

  activeUpHandler = () => {
    stopScrub();
  };

  window.addEventListener('mousemove', activeMoveHandler);
  window.addEventListener('mouseup', activeUpHandler);
}

onBeforeUnmount(() => {
  stopScrub();
});
</script>

<template>
  <div class="theme-unit-field">
    <div class="theme-unit-top">
      <span
        class="theme-unit-label"
        :class="{ 'is-scrubbing': isScrubbing }"
        title="按住左右拖拽可微调数值"
        @mousedown="startScrub"
      >
        <span>{{ label }}</span>
        <MoveHorizontal :size="10" class="theme-unit-scrub-icon" />
      </span>

      <div v-if="presets.length" class="theme-unit-presets">
        <button
          v-for="p in presets"
          :key="p"
          type="button"
          class="theme-unit-preset-btn"
          :class="{ 'is-active': isPresetActive(p) }"
          @click="selectPreset(p)"
        >{{ p }}</button>
      </div>
    </div>

    <div class="theme-unit-input-box">
      <input
        type="text"
        :value="parsed.num"
        :placeholder="splitCssUnitValue(placeholder, defaultUnit).num"
        :aria-label="label"
        class="theme-unit-input"
        @input="handleInput"
        @keydown="handleKeyDown"
      />
      <button
        v-if="canCycleUnits"
        type="button"
        class="theme-unit-suffix theme-unit-suffix-btn"
        title="点击切换单位"
        @click="cycleUnit"
      >{{ suffixText }}</button>
      <span v-else-if="suffixText" class="theme-unit-suffix">{{ suffixText }}</span>
    </div>
  </div>
</template>

<style scoped>
.theme-unit-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.theme-unit-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  min-height: 16px;
}

.theme-unit-label {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11.5px;
  font-weight: 400;
  color: #71717a;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: ew-resize;
  user-select: none;
  transition: color 0.14s ease;
}

.theme-unit-label:hover,
.theme-unit-label.is-scrubbing {
  color: #18181b;
}

.theme-unit-scrub-icon {
  opacity: 0.5;
  flex-shrink: 0;
}

.theme-unit-presets {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1px;
  min-width: 0;
  flex-shrink: 1;
  flex-wrap: nowrap;
}

.theme-unit-preset-btn {
  border: none;
  background: transparent;
  padding: 1px 2.5px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: #a1a1aa;
  cursor: pointer;
  line-height: 1.25;
  flex-shrink: 0;
  white-space: nowrap;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.theme-unit-preset-btn:hover {
  color: #18181b;
  background: rgba(24, 24, 27, 0.055);
}

.theme-unit-preset-btn.is-active {
  color: #18181b;
  background: rgba(24, 24, 27, 0.09);
  font-weight: 500;
}

.theme-unit-input-box {
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.09);
  background: #F6F5F1;
  box-shadow: inset 0 1px 2px rgba(24, 24, 27, 0.045);
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.theme-unit-input-box:hover {
  border-color: rgba(24, 24, 27, 0.16);
  background: #FAF9F6;
}

.theme-unit-input-box:focus-within {
  border-color: rgba(24, 24, 27, 0.36);
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(24, 24, 27, 0.075);
}

.theme-unit-input {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: #18181b;
  font-size: 12px;
  font-weight: 400;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  padding: 0;
}

.theme-unit-suffix {
  font-size: 11px;
  color: #a1a1aa;
  flex-shrink: 0;
  user-select: none;
}

.theme-unit-suffix-btn {
  border: none;
  background: transparent;
  padding: 2px 4px;
  margin-right: -3px;
  border-radius: 4px;
  cursor: pointer;
  line-height: 1.1;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.theme-unit-suffix-btn:hover {
  background: rgba(24, 24, 27, 0.06);
  color: #18181b;
}

html.dark .theme-unit-label,
html[data-color-mode="dark"] .theme-unit-label {
  color: #a1a1aa;
}

html.dark .theme-unit-label:hover,
html.dark .theme-unit-label.is-scrubbing,
html[data-color-mode="dark"] .theme-unit-label:hover,
html[data-color-mode="dark"] .theme-unit-label.is-scrubbing {
  color: #f4f4f5;
}

html.dark .theme-unit-preset-btn,
html[data-color-mode="dark"] .theme-unit-preset-btn {
  color: #71717a;
}

html.dark .theme-unit-preset-btn:hover,
html[data-color-mode="dark"] .theme-unit-preset-btn:hover {
  color: #f4f4f5;
  background: rgba(255, 255, 255, 0.08);
}

html.dark .theme-unit-preset-btn.is-active,
html[data-color-mode="dark"] .theme-unit-preset-btn.is-active {
  color: #f4f4f5;
  background: rgba(255, 255, 255, 0.14);
}

html.dark .theme-unit-input-box,
html[data-color-mode="dark"] .theme-unit-input-box {
  background: rgba(0, 0, 0, 0.26);
  border-color: rgba(255, 255, 255, 0.095);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.36);
}

html.dark .theme-unit-input-box:hover,
html[data-color-mode="dark"] .theme-unit-input-box:hover {
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.18);
}

html.dark .theme-unit-input-box:focus-within,
html[data-color-mode="dark"] .theme-unit-input-box:focus-within {
  border-color: rgba(244, 243, 239, 0.36);
  background: rgba(255, 255, 255, 0.07);
  box-shadow: 0 0 0 2.5px rgba(244, 243, 239, 0.09);
}

html.dark .theme-unit-input,
html[data-color-mode="dark"] .theme-unit-input {
  color: #f4f4f5;
}

html.dark .theme-unit-suffix,
html[data-color-mode="dark"] .theme-unit-suffix {
  color: #71717a;
}

html.dark .theme-unit-suffix-btn:hover,
html[data-color-mode="dark"] .theme-unit-suffix-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}

@media (max-width: 640px) {
  .theme-unit-input-box {
    height: 2.5rem;
    min-height: 2.5rem;
  }
  .theme-unit-input {
    font-size: 0.9375rem;
  }
}
</style>

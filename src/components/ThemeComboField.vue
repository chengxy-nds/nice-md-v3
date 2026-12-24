<script setup>
import { computed, ref, nextTick, onBeforeUnmount } from 'vue';
import { ChevronDown, Check } from '@lucide/vue';
import { matchComboOptionLabel } from '../utils/themeInspectorHelpers';

const props = defineProps({
  label: { type: String, required: true },
  modelValue: { type: String, default: 'none' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
  emptyValue: { type: String, default: 'none' }
});

const emit = defineEmits(['update:modelValue']);

const isFocused = ref(false);
const draftValue = ref('');
const isOpen = ref(false);
const triggerBoxRef = ref(null);
const inputRef = ref(null);
const menuRef = ref(null);
const menuStyle = ref({
  top: '-9999px',
  left: '-9999px',
  width: '180px',
  visibility: 'hidden'
});

const normalizedValue = computed(() => String(props.modelValue ?? '').trim() || props.emptyValue);

const displayValue = computed(() => {
  if (isFocused.value) return draftValue.value;
  return matchComboOptionLabel(normalizedValue.value, props.options, props.emptyValue);
});

function isOptionSelected(optVal) {
  return normalizedValue.value === String(optVal).trim();
}

function handleFocus() {
  isFocused.value = true;
  draftValue.value = normalizedValue.value === props.emptyValue ? '' : normalizedValue.value;
  nextTick(() => {
    inputRef.value?.select();
  });
}

function handleInput(e) {
  draftValue.value = e.target.value;
  const trimmed = draftValue.value.trim();
  emit('update:modelValue', trimmed || props.emptyValue);
}

function handleBlur() {
  const trimmed = draftValue.value.trim();
  emit('update:modelValue', trimmed || props.emptyValue);
  isFocused.value = false;
}

function handleKeyDown(e) {
  if (e.key === 'Enter') {
    inputRef.value?.blur();
    closeMenu();
  } else if (e.key === 'Escape') {
    isFocused.value = false;
    closeMenu();
    inputRef.value?.blur();
  } else if (e.key === 'ArrowDown' && !isOpen.value) {
    e.preventDefault();
    openMenu();
  }
}

function handleOutsideMouseDown(e) {
  if (!isOpen.value) return;
  if (menuRef.value?.contains(e.target) || triggerBoxRef.value?.contains(e.target)) return;
  closeMenu();
}

function handleViewportScroll(e) {
  if (!isOpen.value) return;
  if (menuRef.value?.contains(e.target)) return;
  closeMenu();
}

function attachListeners() {
  window.addEventListener('mousedown', handleOutsideMouseDown, true);
  window.addEventListener('scroll', handleViewportScroll, true);
  window.addEventListener('resize', closeMenu);
}

function detachListeners() {
  window.removeEventListener('mousedown', handleOutsideMouseDown, true);
  window.removeEventListener('scroll', handleViewportScroll, true);
  window.removeEventListener('resize', closeMenu);
}

async function openMenu() {
  if (!props.options.length) return;
  isOpen.value = true;
  menuStyle.value = { top: '-9999px', left: '-9999px', width: '160px', visibility: 'hidden' };
  attachListeners();

  await nextTick();
  if (!isOpen.value || !triggerBoxRef.value || !menuRef.value) return;

  const boxRect = triggerBoxRef.value.getBoundingClientRect();
  const menuRect = menuRef.value.getBoundingClientRect();
  const padding = 8;
  const gap = 4;
  const width = Math.max(Math.round(boxRect.width), 144);
  const spaceBelow = window.innerHeight - boxRect.bottom - padding;
  const spaceAbove = boxRect.top - padding;
  const flipUp = spaceBelow < menuRect.height + gap && spaceAbove > spaceBelow;
  const top = flipUp
    ? Math.max(padding, boxRect.top - menuRect.height - gap)
    : Math.min(boxRect.bottom + gap, Math.max(padding, window.innerHeight - menuRect.height - padding));
  const left = Math.min(
    Math.max(boxRect.left, padding),
    Math.max(padding, window.innerWidth - width - padding)
  );

  menuStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    width: `${width}px`,
    visibility: 'visible'
  };
}

function closeMenu() {
  isOpen.value = false;
  detachListeners();
}

function toggleMenu() {
  if (isOpen.value) {
    closeMenu();
  } else {
    openMenu();
  }
}

function selectOption(opt) {
  emit('update:modelValue', opt.value);
  draftValue.value = opt.value === props.emptyValue ? '' : opt.value;
  isFocused.value = false;
  closeMenu();
}

onBeforeUnmount(() => {
  detachListeners();
});
</script>

<template>
  <div class="theme-combo-field">
    <div class="theme-combo-top">
      <span class="theme-combo-label">{{ label }}</span>
    </div>

    <div
      ref="triggerBoxRef"
      class="theme-combo-input-box"
      :class="{ 'is-open': isOpen }"
    >
      <input
        ref="inputRef"
        type="text"
        class="theme-combo-input"
        :value="displayValue"
        :placeholder="placeholder"
        :aria-label="label"
        :title="normalizedValue === emptyValue ? '' : normalizedValue"
        @focus="handleFocus"
        @input="handleInput"
        @blur="handleBlur"
        @keydown="handleKeyDown"
      />
      <button
        type="button"
        class="theme-combo-chevron"
        :class="{ 'is-open': isOpen }"
        :aria-label="`选择${label}预设`"
        @mousedown.prevent
        @click="toggleMenu"
      >
        <ChevronDown :size="13" />
      </button>
    </div>

    <Teleport v-if="isOpen" to="body">
      <div
        ref="menuRef"
        class="theme-combo-popover"
        :style="menuStyle"
        role="listbox"
        @mousedown.prevent
      >
        <button
          v-for="opt in options"
          :key="opt.value"
          type="button"
          class="theme-combo-option"
          :class="{ 'is-selected': isOptionSelected(opt.value) }"
          role="option"
          :aria-selected="isOptionSelected(opt.value)"
          @click="selectOption(opt)"
        >
          <span class="theme-combo-option-label">{{ opt.label }}</span>
          <Check v-if="isOptionSelected(opt.value)" :size="12" class="theme-combo-check" />
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.theme-combo-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.theme-combo-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 16px;
}

.theme-combo-label {
  font-size: 11.5px;
  font-weight: 400;
  color: #71717a;
  white-space: nowrap;
  user-select: none;
}

.theme-combo-input-box {
  width: 100%;
  height: 30px;
  padding: 0 3px 0 8px;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.09);
  background: #F6F5F1;
  box-shadow: inset 0 1px 2px rgba(24, 24, 27, 0.045);
  display: flex;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.theme-combo-input-box:hover {
  border-color: rgba(24, 24, 27, 0.16);
  background: #FAF9F6;
}

.theme-combo-input-box:focus-within,
.theme-combo-input-box.is-open {
  border-color: rgba(24, 24, 27, 0.36);
  background: #ffffff;
  box-shadow: 0 0 0 2.5px rgba(24, 24, 27, 0.075);
}

.theme-combo-input {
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
  font-family: var(--font-sans);
  padding: 0;
  text-overflow: ellipsis;
}

.theme-combo-input:focus {
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.theme-combo-input::placeholder {
  color: #a1a1aa;
  font-family: var(--font-sans);
  font-size: 11px;
}

.theme-combo-chevron {
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #71717a;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease, transform 0.14s ease;
}

.theme-combo-chevron:hover {
  background: rgba(24, 24, 27, 0.06);
  color: #18181b;
}

.theme-combo-chevron.is-open {
  transform: rotate(180deg);
  color: #18181b;
}

html.dark .theme-combo-label,
html[data-color-mode="dark"] .theme-combo-label {
  color: #a1a1aa;
}

html.dark .theme-combo-input-box,
html[data-color-mode="dark"] .theme-combo-input-box {
  background: rgba(0, 0, 0, 0.26);
  border-color: rgba(255, 255, 255, 0.095);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.36);
}

html.dark .theme-combo-input-box:hover,
html[data-color-mode="dark"] .theme-combo-input-box:hover {
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.18);
}

html.dark .theme-combo-input-box:focus-within,
html[data-color-mode="dark"] .theme-combo-input-box:focus-within,
html.dark .theme-combo-input-box.is-open,
html[data-color-mode="dark"] .theme-combo-input-box.is-open {
  border-color: rgba(244, 243, 239, 0.36);
  background: rgba(255, 255, 255, 0.07);
  box-shadow: 0 0 0 2.5px rgba(244, 243, 239, 0.09);
}

html.dark .theme-combo-input,
html[data-color-mode="dark"] .theme-combo-input {
  color: #f4f4f5;
}

html.dark .theme-combo-chevron,
html[data-color-mode="dark"] .theme-combo-chevron {
  color: #8c8c85;
}

html.dark .theme-combo-chevron:hover,
html[data-color-mode="dark"] .theme-combo-chevron:hover,
html.dark .theme-combo-chevron.is-open,
html[data-color-mode="dark"] .theme-combo-chevron.is-open {
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}
</style>

<style>
.theme-combo-popover {
  position: fixed;
  z-index: 2200;
  padding: 4px;
  border-radius: 10px;
  background: var(--surface-popover-solid, #ffffff);
  border: 1px solid var(--border-color, rgba(24, 24, 27, 0.1));
  box-shadow:
    0 12px 28px -8px rgba(15, 23, 42, 0.16),
    0 2px 6px rgba(15, 23, 42, 0.06);
  display: flex;
  flex-direction: column;
  gap: 1px;
  box-sizing: border-box;
}

.theme-combo-option {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: #334155;
  font-size: 12px;
  font-weight: 400;
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.theme-combo-option:hover {
  background: rgba(24, 24, 27, 0.055);
  color: #18181b;
}

.theme-combo-option.is-selected {
  background: rgba(24, 24, 27, 0.075);
  color: #18181b;
  font-weight: 500;
}

.theme-combo-check {
  flex-shrink: 0;
  opacity: 0.78;
}

html.dark .theme-combo-popover,
html[data-color-mode="dark"] .theme-combo-popover {
  background: var(--surface-popover-solid, #2B2B28);
  border-color: var(--border-strong, rgba(255, 255, 255, 0.14));
  box-shadow:
    0 14px 36px -6px rgba(0, 0, 0, 0.56),
    0 2px 8px rgba(0, 0, 0, 0.32);
}

html.dark .theme-combo-option,
html[data-color-mode="dark"] .theme-combo-option {
  color: #d4d4d8;
}

html.dark .theme-combo-option:hover,
html[data-color-mode="dark"] .theme-combo-option:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}

html.dark .theme-combo-option.is-selected,
html[data-color-mode="dark"] .theme-combo-option.is-selected {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}
</style>

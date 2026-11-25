<script setup>
import { ref } from 'vue';

defineProps({
  text: { type: String, required: true }
});

const wrapper = ref(null);
const show = ref(false);
const pos = ref({ top: 0, left: 0 });

function onEnter() {
  if (!wrapper.value) return;
  if (typeof window !== 'undefined' && (window.innerWidth <= 960 || window.matchMedia('(hover: none), (pointer: coarse)').matches)) {
    return;
  }
  const rect = wrapper.value.getBoundingClientRect();
  pos.value = {
    top: rect.top - 6,
    left: rect.left + rect.width / 2
  };
  show.value = true;
}
function onLeave() {
  show.value = false;
}
</script>

<template>
  <span class="tooltip-wrapper" ref="wrapper" @mouseenter="onEnter" @mouseleave="onLeave">
    <slot />
  </span>
  <Teleport to="body">
    <Transition name="liquid-pop-up">
      <span
        v-if="show"
        class="tooltip-text"
        :style="{ top: pos.top + 'px', left: pos.left + 'px' }"
      >{{ text }}</span>
    </Transition>
  </Teleport>
</template>

<style>
.tooltip-wrapper {
  display: inline-flex;
}

.tooltip-text {
  position: fixed;
  transform: translate(-50%, -100%);
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
  color: var(--text-main, #0F172A);
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 500;
  padding: 5px 10px;
  border-radius: 9px;
  white-space: nowrap;
  pointer-events: none;
  z-index: 9999;
  line-height: 1.35;
}

html.dark .tooltip-text,
html[data-color-mode="dark"] .tooltip-text {
  color: #F1F5F9;
}

@media (hover: none), (pointer: coarse), (max-width: 960px) {
  .tooltip-text {
    display: none !important;
  }
}
</style>

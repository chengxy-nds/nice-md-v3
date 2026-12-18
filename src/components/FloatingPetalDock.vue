<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { Palette, Upload, Download, ImagePlus, Copy, Send } from '@lucide/vue';
import { computeRadialPetals } from '../utils/radialPetalMenu';

const props = defineProps({
  themePanelOpen: {
    type: Boolean,
    default: false,
  },
  previewVisible: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits([
  'toggle-theme',
  'import-doc',
  'export-doc',
  'upload-image',
  'copy-doc',
  'open-publish',
]);

const isExpanded = ref(false);
const hoveredPetalId = ref(null);
const centerHovered = ref(false);
const reducedMotion = ref(false);
const dockRef = ref(null);

let closeTimer = null;

const PETAL_RADIUS = 62;

const petalItems = [
  {
    id: 'import',
    label: '导入文档',
    icon: Upload,
    tone: 'teal',
    event: 'import-doc',
  },
  {
    id: 'export',
    label: '导出 MD',
    icon: Download,
    tone: 'blue',
    event: 'export-doc',
  },
  {
    id: 'publish',
    label: '多渠道发布',
    icon: Send,
    tone: 'indigo',
    event: 'open-publish',
  },
  {
    id: 'copy',
    label: '复制全文',
    icon: Copy,
    tone: 'emerald',
    event: 'copy-doc',
  },
  {
    id: 'image',
    label: '上传图片',
    icon: ImagePlus,
    tone: 'amber',
    event: 'upload-image',
  },
];

const petalSlots = computed(() => {
  const slots = computeRadialPetals(petalItems.length, {
    radius: PETAL_RADIUS,
    startAngleDeg: -90,
    sweepDeg: 360,
    openStepMs: 46,
    closeStepMs: 26,
    reducedMotion: reducedMotion.value,
  });

  return petalItems.map((item, idx) => ({
    ...item,
    slot: slots[idx],
  }));
});

const shiftForThemeDrawer = computed(() => props.themePanelOpen && props.previewVisible);

function clearCloseTimer() {
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function openFlower() {
  clearCloseTimer();
  isExpanded.value = true;
}

function scheduleCloseFlower() {
  clearCloseTimer();
  closeTimer = setTimeout(() => {
    isExpanded.value = false;
    hoveredPetalId.value = null;
    centerHovered.value = false;
  }, 190);
}

function handleFocusOut(event) {
  const nextTarget = event.relatedTarget;
  if (dockRef.value && nextTarget && dockRef.value.contains(nextTarget)) {
    return;
  }
  scheduleCloseFlower();
}

function handleKeyDown(event) {
  if (event.key === 'Escape' && isExpanded.value) {
    clearCloseTimer();
    isExpanded.value = false;
    hoveredPetalId.value = null;
  }
}

function handleCenterClick() {
  emit('toggle-theme');
}

function handlePetalClick(item) {
  emit(item.event);
  clearCloseTimer();
  isExpanded.value = false;
  hoveredPetalId.value = null;
}

function getPetalStyle(item) {
  const { x, y, openDelayMs, closeDelayMs, petalRotateDeg } = item.slot;
  return {
    '--petal-x': `${x}px`,
    '--petal-y': `${y}px`,
    '--petal-rot': `${petalRotateDeg}deg`,
    '--petal-delay': `${isExpanded.value ? openDelayMs : closeDelayMs}ms`,
  };
}

let mediaQueryList = null;
function syncReducedMotion() {
  if (mediaQueryList) {
    reducedMotion.value = mediaQueryList.matches;
  }
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQueryList = window.matchMedia('(prefers-reduced-motion: reduce)');
    syncReducedMotion();
    mediaQueryList.addEventListener?.('change', syncReducedMotion);
  }
});

onUnmounted(() => {
  clearCloseTimer();
  mediaQueryList?.removeEventListener?.('change', syncReducedMotion);
});
</script>

<template>
  <div
    ref="dockRef"
    class="floating-petal-dock"
    :class="{
      'is-expanded': isExpanded,
      'is-theme-active': themePanelOpen,
      'is-shifted-for-drawer': shiftForThemeDrawer,
    }"
    data-testid="floating-petal-dock"
    @mouseenter="openFlower"
    @mouseleave="scheduleCloseFlower"
    @focusin="openFlower"
    @focusout="handleFocusOut"
    @keydown="handleKeyDown"
  >
    <!-- Seamless invisible circular hover bridge so moving from center to any petal never collapses -->
    <div class="petal-hover-aura" aria-hidden="true"></div>

    <!-- Subtle decorative liquid glass halo ring visible only when bloomed -->
    <div class="petal-bloom-ring" aria-hidden="true"></div>

    <!-- 5 Staggered Liquid Glass Petals -->
    <div class="petal-orbit" role="group" aria-label="快捷工具花瓣菜单">
      <button
        v-for="item in petalSlots"
        :key="item.id"
        type="button"
        class="petal-node-btn"
        :class="[
          `tone-${item.tone}`,
          `tip-${item.slot.tooltipPlacement}`,
          { 'is-hovered': hoveredPetalId === item.id }
        ]"
        :style="getPetalStyle(item)"
        :aria-label="item.label"
        :tabindex="isExpanded ? 0 : -1"
        data-no-tooltip="true"
        @mouseenter="hoveredPetalId = item.id"
        @mouseleave="hoveredPetalId = null"
        @click="handlePetalClick(item)"
      >
        <span class="petal-glass-sheen" aria-hidden="true"></span>
        <component :is="item.icon" :size="17" :stroke-width="1.85" class="petal-icon" />
        <span class="petal-tip" aria-hidden="true">{{ item.label }}</span>
      </button>
    </div>

    <!-- Center Orb: Click directly opens/toggles Theme Customizer -->
    <button
      type="button"
      class="petal-center-btn"
      :class="{ 'is-active': themePanelOpen }"
      aria-label="打开主题编辑"
      :aria-expanded="isExpanded"
      :aria-pressed="themePanelOpen"
      data-no-tooltip="true"
      @mouseenter="centerHovered = true"
      @mouseleave="centerHovered = false"
      @click="handleCenterClick"
    >
      <span class="petal-center-specular" aria-hidden="true"></span>
      <Palette :size="19" :stroke-width="1.85" class="petal-center-icon" />
      <span class="petal-center-tip" :class="{ 'is-visible': centerHovered && !hoveredPetalId }" aria-hidden="true">
        {{ themePanelOpen ? '收起主题编辑' : '主题编辑' }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.floating-petal-dock {
  position: fixed;
  right: 158px;
  bottom: 118px;
  width: 48px;
  height: 48px;
  z-index: 940;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
}

.floating-petal-dock.is-shifted-for-drawer {
  transform: translateX(-348px);
}

/* Invisible radial bridge keeping pointer hover uninterrupted across the flower */
.petal-hover-aura {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 58px;
  height: 58px;
  border-radius: 999px;
  transform: translate(-50%, -50%);
  pointer-events: auto;
  transition: width 260ms ease, height 260ms ease;
}

.floating-petal-dock.is-expanded .petal-hover-aura {
  width: 196px;
  height: 196px;
}

/* Subtle frosted glass orbit ring that breathes open behind the petals */
.petal-bloom-ring {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 126px;
  height: 126px;
  border-radius: 999px;
  transform: translate(-50%, -50%) scale(0.42);
  opacity: 0;
  pointer-events: none;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background: radial-gradient(
    circle at 50% 42%,
    rgba(255, 255, 255, 0.24) 0%,
    rgba(241, 245, 249, 0.10) 58%,
    rgba(255, 255, 255, 0.02) 100%
  );
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 12px 32px -12px rgba(15, 23, 42, 0.12);
  backdrop-filter: blur(8px) saturate(140%);
  -webkit-backdrop-filter: blur(8px) saturate(140%);
  transition:
    transform 420ms cubic-bezier(0.22, 1.24, 0.36, 1),
    opacity 260ms ease;
}

.floating-petal-dock.is-expanded .petal-bloom-ring {
  transform: translate(-50%, -50%) scale(1);
  opacity: 1;
}

.petal-orbit {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* Individual sculpted Liquid Glass petal button */
.petal-node-btn {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 42px;
  height: 42px;
  margin-top: -21px;
  margin-left: -21px;
  border-radius: 50%;
  overflow: visible;
  border: 1px solid rgba(255, 255, 255, 0.96);
  background: linear-gradient(
    152deg,
    rgba(255, 255, 255, 0.96) 0%,
    rgba(232, 240, 249, 0.80) 56%,
    rgba(255, 255, 255, 0.92) 100%
  );
  backdrop-filter: blur(24px) saturate(195%);
  -webkit-backdrop-filter: blur(24px) saturate(195%);
  color: #334155;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  outline: none;
  pointer-events: none;
  opacity: 0;
  filter: blur(4px);
  transform: translate3d(0, 0, 0) scale(0.32) rotate(-22deg);
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 1),
    inset 0 -3px 5px rgba(15, 23, 42, 0.08),
    inset 0 0 0 1px rgba(255, 255, 255, 0.58),
    0 12px 26px -6px rgba(15, 23, 42, 0.22),
    0 3px 8px rgba(15, 23, 42, 0.08);
  transition:
    transform 460ms cubic-bezier(0.22, 1.32, 0.36, 1) var(--petal-delay),
    opacity 240ms ease var(--petal-delay),
    filter 280ms ease var(--petal-delay),
    background 180ms ease,
    border-color 180ms ease,
    color 180ms ease,
    box-shadow 220ms ease;
  will-change: transform, opacity;
}

.floating-petal-dock.is-expanded .petal-node-btn {
  opacity: 1;
  filter: blur(0px);
  pointer-events: auto;
  transform: translate3d(var(--petal-x), var(--petal-y), 0) scale(1) rotate(0deg);
}

.floating-petal-dock.is-expanded .petal-node-btn:hover,
.floating-petal-dock.is-expanded .petal-node-btn:focus-visible {
  transform: translate3d(var(--petal-x), var(--petal-y), 0) scale(1.13) rotate(0deg);
  transition-delay: 0ms;
  background: linear-gradient(
    152deg,
    rgba(255, 255, 255, 0.99) 0%,
    rgba(241, 248, 252, 0.90) 60%,
    rgba(255, 255, 255, 0.97) 100%
  );
  border-color: var(--brand-primary-border, rgba(24, 24, 27, 0.24));
  color: var(--brand-primary, #18181B);
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 1),
    inset 0 -3px 5px rgba(24, 24, 27, 0.06),
    0 16px 32px -6px rgba(24, 24, 27, 0.2),
    0 0 0 3px var(--brand-primary-ring, rgba(24, 24, 27, 0.10));
  z-index: 3;
}

.floating-petal-dock.is-expanded .petal-node-btn:active {
  transform: translate3d(var(--petal-x), var(--petal-y), 0) scale(0.96) rotate(0deg);
  transition-delay: 0ms;
}

.petal-glass-sheen {
  position: absolute;
  inset: 2px;
  border-radius: 50%;
  background:
    radial-gradient(
      ellipse 72% 46% at 38% 18%,
      rgba(255, 255, 255, 0.95) 0%,
      rgba(255, 255, 255, 0.28) 54%,
      rgba(255, 255, 255, 0) 100%
    ),
    radial-gradient(
      ellipse 64% 30% at 50% 92%,
      rgba(148, 163, 184, 0.20) 0%,
      rgba(255, 255, 255, 0) 80%
    );
  pointer-events: none;
}

.petal-icon {
  position: relative;
  z-index: 1;
  transition: transform 220ms cubic-bezier(0.22, 1.32, 0.36, 1);
}

.petal-node-btn:hover .petal-icon {
  transform: scale(1.06);
}

/* Crisp floating petal micro-label positioned radially outside the petal */
.petal-tip {
  position: absolute;
  white-space: nowrap;
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.01em;
  line-height: 1.2;
  color: #0f172a;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(244, 248, 252, 0.92) 100%);
  border: 1px solid rgba(15, 23, 42, 0.08);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.98),
    0 8px 20px -6px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px) saturate(170%);
  -webkit-backdrop-filter: blur(16px) saturate(170%);
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1.24, 0.36, 1);
}

.petal-node-btn.tip-top .petal-tip {
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translate(-50%, 4px) scale(0.92);
}

.petal-node-btn.tip-bottom .petal-tip {
  top: calc(100% + 8px);
  left: 50%;
  transform: translate(-50%, -4px) scale(0.92);
}

.petal-node-btn.tip-right .petal-tip {
  left: calc(100% + 8px);
  top: 50%;
  transform: translate(-4px, -50%) scale(0.92);
}

.petal-node-btn.tip-left .petal-tip {
  right: calc(100% + 8px);
  top: 50%;
  transform: translate(4px, -50%) scale(0.92);
}

.petal-node-btn:hover .petal-tip,
.petal-node-btn:focus-visible .petal-tip {
  opacity: 1;
}

.petal-node-btn.tip-top:hover .petal-tip,
.petal-node-btn.tip-top:focus-visible .petal-tip {
  transform: translate(-50%, 0) scale(1);
}

.petal-node-btn.tip-bottom:hover .petal-tip,
.petal-node-btn.tip-bottom:focus-visible .petal-tip {
  transform: translate(-50%, 0) scale(1);
}

.petal-node-btn.tip-right:hover .petal-tip,
.petal-node-btn.tip-right:focus-visible .petal-tip {
  transform: translate(0, -50%) scale(1);
}

.petal-node-btn.tip-left:hover .petal-tip,
.petal-node-btn.tip-left:focus-visible .petal-tip {
  transform: translate(0, -50%) scale(1);
}

/* Center Liquid Glass Orb — 3D Convex Water-Droplet Lens */
.petal-center-btn {
  position: relative;
  z-index: 4;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.97);
  background: linear-gradient(
    155deg,
    rgba(255, 255, 255, 0.98) 0%,
    rgba(229, 239, 249, 0.84) 55%,
    rgba(255, 255, 255, 0.94) 100%
  );
  backdrop-filter: blur(26px) saturate(200%);
  -webkit-backdrop-filter: blur(26px) saturate(200%);
  color: #0f172a;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  outline: none;
  box-shadow:
    inset 0 2px 4px rgba(255, 255, 255, 1),
    inset 0 -3px 6px rgba(15, 23, 42, 0.09),
    inset 0 0 0 1px rgba(255, 255, 255, 0.65),
    0 14px 32px -8px rgba(15, 23, 42, 0.24),
    0 4px 10px rgba(15, 23, 42, 0.09);
  transition:
    transform 300ms cubic-bezier(0.22, 1.32, 0.36, 1),
    background 200ms ease,
    border-color 200ms ease,
    color 200ms ease,
    box-shadow 220ms ease;
}

.floating-petal-dock.is-expanded .petal-center-btn {
  transform: scale(1.05);
  border-color: var(--brand-primary-border, rgba(24, 24, 27, 0.28));
  color: var(--brand-primary, #18181B);
  box-shadow:
    inset 0 2px 4px rgba(255, 255, 255, 1),
    inset 0 -3px 6px rgba(24, 24, 27, 0.08),
    0 16px 36px -8px rgba(24, 24, 27, 0.22),
    0 0 0 4px var(--brand-primary-ring, rgba(24, 24, 27, 0.10));
}

.petal-center-btn.is-active {
  background: linear-gradient(155deg, #27272A 0%, #18181B 58%, #1F1F22 100%);
  border-color: rgba(244, 243, 239, 0.28);
  color: #FAFAF9;
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 0.2),
    inset 0 -3px 6px rgba(0, 0, 0, 0.45),
    0 16px 34px -8px rgba(0, 0, 0, 0.42),
    0 0 0 3px rgba(24, 24, 27, 0.16);
}

.petal-center-btn:active {
  transform: scale(0.93);
}

.petal-center-specular {
  position: absolute;
  inset: 2px;
  border-radius: 50%;
  background:
    radial-gradient(
      ellipse 74% 46% at 38% 18%,
      rgba(255, 255, 255, 0.98) 0%,
      rgba(255, 255, 255, 0.32) 55%,
      rgba(255, 255, 255, 0) 100%
    ),
    radial-gradient(
      ellipse 64% 30% at 50% 92%,
      rgba(24, 24, 27, 0.08) 0%,
      rgba(255, 255, 255, 0) 80%
    );
  pointer-events: none;
}

.petal-center-btn.is-active .petal-center-specular {
  background:
    radial-gradient(
      ellipse 74% 44% at 38% 18%,
      rgba(255, 255, 255, 0.34) 0%,
      rgba(255, 255, 255, 0.06) 58%,
      rgba(255, 255, 255, 0) 100%
    ),
    radial-gradient(
      ellipse 64% 30% at 50% 92%,
      rgba(45, 212, 191, 0.24) 0%,
      rgba(255, 255, 255, 0) 80%
    );
}

.petal-center-icon {
  position: relative;
  z-index: 1;
  transition: transform 340ms cubic-bezier(0.22, 1.32, 0.36, 1);
}

.floating-petal-dock.is-expanded .petal-center-icon {
  transform: rotate(16deg) scale(1.04);
}

.petal-center-tip {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translate(-50%, -4px) scale(0.94);
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 500;
  color: #0f172a;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(244, 248, 252, 0.92) 100%);
  border: 1px solid rgba(15, 23, 42, 0.08);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.98),
    0 8px 20px -6px rgba(15, 23, 42, 0.16);
  opacity: 0;
  pointer-events: none;
  z-index: 6;
  transition:
    opacity 160ms ease,
    top 260ms cubic-bezier(0.22, 1.24, 0.36, 1),
    transform 200ms cubic-bezier(0.22, 1.24, 0.36, 1);
}

.floating-petal-dock.is-expanded .petal-center-tip {
  top: calc(100% + 78px);
}

.petal-center-tip.is-visible {
  opacity: 1;
  transform: translate(-50%, 0) scale(1);
}

/* Hide on compact mobile viewports so typing area stays completely clean and unobstructed */
@media (max-width: 960px) {
  .floating-petal-dock {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .floating-petal-dock,
  .petal-bloom-ring,
  .petal-node-btn,
  .petal-center-btn,
  .petal-center-icon,
  .petal-tip,
  .petal-center-tip {
    transition-duration: 0.01ms !important;
    transition-delay: 0ms !important;
  }
}
</style>

<style>
/* ── Dark Mode (Breathable Charcoal Slate Liquid Glass) ── */
html.dark .floating-petal-dock .petal-bloom-ring,
html[data-color-mode="dark"] .floating-petal-dock .petal-bloom-ring {
  border-color: rgba(255, 255, 255, 0.16);
  background: radial-gradient(
    circle at 50% 42%,
    rgba(66, 78, 100, 0.38) 0%,
    rgba(44, 52, 68, 0.20) 60%,
    rgba(30, 36, 48, 0.04) 100%
  );
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 14px 36px -10px rgba(0, 0, 0, 0.42);
}

html.dark .floating-petal-dock .petal-node-btn,
html[data-color-mode="dark"] .floating-petal-dock .petal-node-btn {
  border-color: rgba(255, 255, 255, 0.18);
  background: linear-gradient(
    152deg,
    rgba(60, 71, 92, 0.92) 0%,
    rgba(43, 50, 66, 0.86) 58%,
    rgba(50, 59, 77, 0.90) 100%
  );
  color: #e2e8f0;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.20),
    inset 0 -1px 1px rgba(0, 0, 0, 0.30),
    0 12px 26px -6px rgba(0, 0, 0, 0.44),
    0 2px 6px rgba(0, 0, 0, 0.24);
}

html.dark .floating-petal-dock .petal-glass-sheen,
html[data-color-mode="dark"] .floating-petal-dock .petal-glass-sheen,
html.dark .floating-petal-dock .petal-center-specular,
html[data-color-mode="dark"] .floating-petal-dock .petal-center-specular {
  background: radial-gradient(
    circle at 30% 22%,
    rgba(255, 255, 255, 0.24) 0%,
    rgba(255, 255, 255, 0) 56%
  );
}

html.dark .floating-petal-dock.is-expanded .petal-node-btn:hover,
html[data-color-mode="dark"] .floating-petal-dock.is-expanded .petal-node-btn:hover,
html.dark .floating-petal-dock.is-expanded .petal-node-btn:focus-visible,
html[data-color-mode="dark"] .floating-petal-dock.is-expanded .petal-node-btn:focus-visible {
  background: var(--surface-hover, rgba(74, 87, 112, 0.96));
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.52));
  color: var(--brand-primary, #5eead4);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.26),
    0 14px 30px -6px rgba(0, 0, 0, 0.52),
    0 0 0 3px var(--brand-primary-subtle, rgba(45, 212, 191, 0.16));
}

html.dark .floating-petal-dock .petal-center-btn,
html[data-color-mode="dark"] .floating-petal-dock .petal-center-btn {
  border-color: rgba(255, 255, 255, 0.22);
  background: var(--surface-elevated, rgba(56, 66, 86, 0.92));
  color: var(--text-main, #f1f5f9);
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.22),
    inset 0 -1px 2px rgba(0, 0, 0, 0.34),
    0 14px 30px -8px rgba(0, 0, 0, 0.46),
    0 2px 8px rgba(0, 0, 0, 0.28);
}

html.dark .floating-petal-dock.is-expanded .petal-center-btn,
html[data-color-mode="dark"] .floating-petal-dock.is-expanded .petal-center-btn {
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.48));
  color: var(--brand-primary, #5eead4);
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.24),
    0 14px 34px -8px rgba(0, 0, 0, 0.52),
    0 0 0 4px var(--brand-primary-subtle, rgba(45, 212, 191, 0.14));
}

html.dark .floating-petal-dock .petal-center-btn.is-active,
html[data-color-mode="dark"] .floating-petal-dock .petal-center-btn.is-active {
  background: var(--surface-active, #2c2c2a);
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.56));
  color: var(--brand-primary, #5eead4);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 14px 30px -8px rgba(0, 0, 0, 0.50),
    0 0 0 3px var(--brand-primary-subtle, rgba(45, 212, 191, 0.18));
}

html.dark .floating-petal-dock .petal-tip,
html[data-color-mode="dark"] .floating-petal-dock .petal-tip,
html.dark .floating-petal-dock .petal-center-tip,
html[data-color-mode="dark"] .floating-petal-dock .petal-center-tip {
  color: var(--text-main, #f5f4f0);
  background: var(--surface-popover-solid, #262624);
  border-color: var(--border-color, rgba(255, 255, 255, 0.14));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 10px 24px -6px rgba(0, 0, 0, 0.46);
}
</style>

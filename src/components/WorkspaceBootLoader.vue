<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import BrandLogo from './BrandLogo.vue';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';

defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  phase: {
    type: String,
    default: 'local'
  },
  statusText: {
    type: String,
    default: '正在读取本地工作区…'
  }
});

const isDark = ref(
  typeof document !== 'undefined' &&
    (document.documentElement.classList.contains('dark') ||
      document.documentElement.getAttribute('data-color-mode') === 'dark')
);

let rootObserver = null;

function syncDarkState() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  isDark.value =
    root.classList.contains('dark') ||
    root.getAttribute('data-color-mode') === 'dark';
}

onMounted(() => {
  syncDarkState();
  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkState);
  if (typeof MutationObserver !== 'undefined') {
    rootObserver = new MutationObserver(syncDarkState);
    rootObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode']
    });
  }
});

onBeforeUnmount(() => {
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkState);
  if (rootObserver) {
    rootObserver.disconnect();
    rootObserver = null;
  }
});
</script>

<template>
  <Transition name="boot-curtain" appear>
    <div
      v-if="visible"
      class="boot-loader-overlay"
      :class="{ 'is-dark': isDark }"
      data-testid="workspace-boot-loader"
      :data-boot-phase="phase"
      role="status"
      aria-live="polite"
      :aria-label="statusText || '正在加载工作区'"
    >
      <!-- Ambient Hairline Grid + Soft Refractive Aura -->
      <div class="boot-ambient-grid" aria-hidden="true"></div>
      <div class="boot-ambient-aura" aria-hidden="true"></div>

      <!-- Ghosted Architectural Workspace Skeleton (prevents empty-state illusion) -->
      <div class="boot-ghost-workspace" aria-hidden="true">
        <div class="ghost-rail">
          <div class="ghost-rail-badge"></div>
          <div class="ghost-rail-dot"></div>
          <div class="ghost-rail-dot"></div>
          <div class="ghost-rail-dot"></div>
          <div class="ghost-rail-dot"></div>
        </div>

        <div class="ghost-sidebar">
          <div class="ghost-bar ghost-bar-title"></div>
          <div class="ghost-bar ghost-bar-search"></div>
          <div class="ghost-doc-list">
            <div class="ghost-doc-card is-active">
              <div class="ghost-line w-72"></div>
              <div class="ghost-line w-40 muted"></div>
            </div>
            <div class="ghost-doc-card">
              <div class="ghost-line w-85"></div>
              <div class="ghost-line w-34 muted"></div>
            </div>
            <div class="ghost-doc-card">
              <div class="ghost-line w-64"></div>
              <div class="ghost-line w-45 muted"></div>
            </div>
            <div class="ghost-doc-card">
              <div class="ghost-line w-78"></div>
              <div class="ghost-line w-30 muted"></div>
            </div>
          </div>
        </div>

        <div class="ghost-main">
          <div class="ghost-tabs-bar">
            <div class="ghost-tab-chip is-active"></div>
            <div class="ghost-tab-chip"></div>
          </div>
          <div class="ghost-toolbar-bar">
            <div class="ghost-tool-group"></div>
            <div class="ghost-tool-group short"></div>
            <div class="ghost-tool-group"></div>
          </div>
          <div class="ghost-split-panes">
            <div class="ghost-editor-pane">
              <div class="ghost-line w-45 h-lg"></div>
              <div class="ghost-line w-85"></div>
              <div class="ghost-line w-72"></div>
              <div class="ghost-line w-64"></div>
              <div class="ghost-code-block"></div>
              <div class="ghost-line w-78"></div>
              <div class="ghost-line w-52"></div>
            </div>
            <div class="ghost-preview-pane">
              <div class="ghost-preview-sheet">
                <div class="ghost-line w-60 h-xl"></div>
                <div class="ghost-line w-90"></div>
                <div class="ghost-line w-85"></div>
                <div class="ghost-quote-card"></div>
                <div class="ghost-line w-78"></div>
                <div class="ghost-line w-64"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="ghost-shimmer-beam"></div>
      </div>

      <!-- Foreground Centered Liquid Glass Focal Stage -->
      <div class="boot-glass-stage">
        <div class="boot-stage-sheen" aria-hidden="true"></div>

        <div class="boot-prism-emblem" aria-hidden="true">
          <svg class="boot-orbital-svg" viewBox="0 0 112 112" fill="none">
            <circle
              class="orbital-track"
              cx="56"
              cy="56"
              r="50"
              stroke-width="1.25"
            />
            <circle
              class="orbital-arc-primary"
              cx="56"
              cy="56"
              r="50"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-dasharray="92 224"
            />
            <circle
              class="orbital-arc-secondary"
              cx="56"
              cy="56"
              r="42"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-dasharray="46 218"
            />
          </svg>

          <div class="boot-logo-squircle">
            <BrandLogo :size="38" />
          </div>
        </div>

        <div class="boot-wordmark">EASY MD</div>

        <Transition name="boot-label-swap" mode="out-in">
          <div :key="statusText" class="boot-status-text">
            {{ statusText }}
          </div>
        </Transition>

        <div class="boot-progress-track" aria-hidden="true">
          <div class="boot-progress-beam"></div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.boot-loader-overlay {
  --bl-bg: #eef2f7;
  --bl-grid: rgba(15, 23, 42, 0.042);
  --bl-aura-cyan: rgba(0, 184, 201, 0.14);
  --bl-aura-slate: rgba(56, 189, 248, 0.09);
  --bl-ghost-rail: rgba(255, 255, 255, 0.56);
  --bl-ghost-sidebar: rgba(255, 255, 255, 0.44);
  --bl-ghost-pane: rgba(255, 255, 255, 0.52);
  --bl-ghost-sheet: rgba(255, 255, 255, 0.80);
  --bl-ghost-line: rgba(148, 163, 184, 0.24);
  --bl-ghost-line-muted: rgba(148, 163, 184, 0.14);
  --bl-ghost-border: rgba(15, 23, 42, 0.07);
  --bl-shimmer: linear-gradient(
    110deg,
    transparent 24%,
    rgba(255, 255, 255, 0.52) 48%,
    rgba(0, 184, 201, 0.08) 54%,
    transparent 74%
  );
  --bl-stage-bg: linear-gradient(
    152deg,
    rgba(255, 255, 255, 0.88) 0%,
    rgba(244, 248, 252, 0.78) 56%,
    rgba(235, 244, 248, 0.85) 100%
  );
  --bl-stage-border: rgba(255, 255, 255, 0.86);
  --bl-stage-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.96),
    inset 0 -1px 0 rgba(15, 23, 42, 0.05),
    0 24px 64px -16px rgba(15, 23, 42, 0.16),
    0 0 0 1px rgba(15, 23, 42, 0.06);
  --bl-squircle-bg: linear-gradient(155deg, rgba(255, 255, 255, 0.96), rgba(238, 245, 250, 0.9));
  --bl-squircle-border: rgba(15, 23, 42, 0.08);
  --bl-squircle-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    0 10px 24px -8px rgba(0, 159, 176, 0.22);
  --bl-ink: #0f172a;
  --bl-muted: #526277;
  --bl-accent: #009fb0;
  --bl-accent-soft: rgba(0, 184, 201, 0.34);
  --bl-track: rgba(15, 23, 42, 0.09);

  position: fixed;
  inset: 0;
  z-index: 9500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow: hidden;
  background-color: var(--bl-bg);
  font-family: 'Plus Jakarta Sans', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif;
  user-select: none;
}

.boot-loader-overlay.is-dark,
:global(html.dark) .boot-loader-overlay,
:global(html[data-color-mode='dark']) .boot-loader-overlay {
  --bl-bg: #1b1f27;
  --bl-grid: rgba(255, 255, 255, 0.036);
  --bl-aura-cyan: rgba(31, 209, 224, 0.15);
  --bl-aura-slate: rgba(148, 163, 184, 0.09);
  --bl-ghost-rail: rgba(36, 42, 54, 0.85);
  --bl-ghost-sidebar: rgba(32, 38, 49, 0.72);
  --bl-ghost-pane: rgba(36, 42, 54, 0.56);
  --bl-ghost-sheet: rgba(44, 52, 67, 0.78);
  --bl-ghost-line: rgba(148, 163, 184, 0.16);
  --bl-ghost-line-muted: rgba(148, 163, 184, 0.095);
  --bl-ghost-border: rgba(255, 255, 255, 0.075);
  --bl-shimmer: linear-gradient(
    110deg,
    transparent 24%,
    rgba(255, 255, 255, 0.07) 47%,
    rgba(31, 209, 224, 0.11) 53%,
    transparent 74%
  );
  --bl-stage-bg: linear-gradient(
    152deg,
    rgba(49, 57, 73, 0.84) 0%,
    rgba(36, 42, 54, 0.78) 58%,
    rgba(41, 49, 63, 0.82) 100%
  );
  --bl-stage-border: rgba(255, 255, 255, 0.16);
  --bl-stage-shadow:
    inset 0 1.25px 0 rgba(255, 255, 255, 0.22),
    inset 0 -1px 0 rgba(0, 0, 0, 0.30),
    0 28px 72px -14px rgba(0, 0, 0, 0.54),
    0 0 0 1px rgba(255, 255, 255, 0.07);
  --bl-squircle-bg: linear-gradient(155deg, rgba(58, 67, 86, 0.95), rgba(40, 47, 60, 0.92));
  --bl-squircle-border: rgba(255, 255, 255, 0.15);
  --bl-squircle-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 12px 28px -8px rgba(0, 0, 0, 0.42);
  --bl-ink: #f1f5f9;
  --bl-muted: #9fb0c7;
  --bl-accent: #22d3ee;
  --bl-accent-soft: rgba(34, 211, 238, 0.32);
  --bl-track: rgba(255, 255, 255, 0.11);
}

.boot-ambient-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, var(--bl-grid) 1px, transparent 1px),
    linear-gradient(to bottom, var(--bl-grid) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(ellipse 72% 72% at 50% 50%, #000 35%, transparent 100%);
  pointer-events: none;
}

.boot-ambient-aura {
  position: absolute;
  inset: -12%;
  background:
    radial-gradient(ellipse 46% 36% at 24% 18%, var(--bl-aura-cyan), transparent 68%),
    radial-gradient(ellipse 44% 38% at 78% 76%, var(--bl-aura-slate), transparent 68%);
  pointer-events: none;
}

/* ── Ghosted Architectural Workspace Skeleton ── */
.boot-ghost-workspace {
  position: absolute;
  inset: 0;
  display: flex;
  pointer-events: none;
  opacity: 0.78;
}

.ghost-rail {
  width: 60px;
  flex-shrink: 0;
  background: var(--bl-ghost-rail);
  border-right: 1px solid var(--bl-ghost-border);
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

.ghost-rail-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--bl-ghost-line);
}

.ghost-rail-dot {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: var(--bl-ghost-line-muted);
}

.ghost-sidebar {
  width: 256px;
  flex-shrink: 0;
  background: var(--bl-ghost-sidebar);
  border-right: 1px solid var(--bl-ghost-border);
  padding: 18px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ghost-bar {
  border-radius: 8px;
  background: var(--bl-ghost-line-muted);
}

.ghost-bar-title {
  width: 44%;
  height: 16px;
}

.ghost-bar-search {
  width: 100%;
  height: 34px;
  border-radius: 10px;
}

.ghost-doc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 4px;
}

.ghost-doc-card {
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--bl-ghost-border);
  background: rgba(255, 255, 255, 0.04);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ghost-doc-card.is-active {
  border-color: var(--bl-accent-soft);
}

.ghost-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.ghost-tabs-bar {
  height: 44px;
  border-bottom: 1px solid var(--bl-ghost-border);
  background: var(--bl-ghost-rail);
  padding: 0 16px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.ghost-tab-chip {
  width: 112px;
  height: 26px;
  border-radius: 8px;
  background: var(--bl-ghost-line-muted);
}

.ghost-tab-chip.is-active {
  width: 132px;
  background: var(--bl-ghost-line);
}

.ghost-toolbar-bar {
  height: 42px;
  border-bottom: 1px solid var(--bl-ghost-border);
  background: var(--bl-ghost-sidebar);
  padding: 0 18px;
  display: flex;
  align-items: center;
  gap: 14px;
}

.ghost-tool-group {
  width: 136px;
  height: 22px;
  border-radius: 7px;
  background: var(--bl-ghost-line-muted);
}

.ghost-tool-group.short {
  width: 88px;
}

.ghost-split-panes {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.ghost-editor-pane {
  padding: 36px 42px;
  background: var(--bl-ghost-pane);
  border-right: 1px solid var(--bl-ghost-border);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ghost-preview-pane {
  padding: 28px 36px;
  background: var(--bl-ghost-sidebar);
  display: flex;
  justify-content: center;
}

.ghost-preview-sheet {
  width: 100%;
  max-width: 520px;
  border-radius: 16px;
  border: 1px solid var(--bl-ghost-border);
  background: var(--bl-ghost-sheet);
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.ghost-line {
  height: 11px;
  border-radius: 6px;
  background: var(--bl-ghost-line);
}

.ghost-line.muted {
  height: 8px;
  background: var(--bl-ghost-line-muted);
}

.ghost-line.h-lg {
  height: 18px;
  margin-bottom: 4px;
}

.ghost-line.h-xl {
  height: 22px;
  margin-bottom: 6px;
}

.ghost-code-block {
  height: 86px;
  border-radius: 10px;
  background: var(--bl-ghost-line-muted);
  margin: 4px 0;
}

.ghost-quote-card {
  height: 54px;
  border-radius: 10px;
  background: var(--bl-ghost-line-muted);
}

.w-30 { width: 30%; }
.w-34 { width: 34%; }
.w-40 { width: 40%; }
.w-45 { width: 45%; }
.w-52 { width: 52%; }
.w-60 { width: 60%; }
.w-64 { width: 64%; }
.w-72 { width: 72%; }
.w-78 { width: 78%; }
.w-85 { width: 85%; }
.w-90 { width: 90%; }

.ghost-shimmer-beam {
  position: absolute;
  inset: 0;
  background: var(--bl-shimmer);
  transform: translate3d(-100%, 0, 0);
  animation: bootGhostShimmer 2.1s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

/* ── Foreground Centered Liquid Glass Focal Stage ── */
.boot-glass-stage {
  position: relative;
  z-index: 2;
  width: min(340px, 100%);
  padding: 34px 28px 30px;
  border-radius: 22px;
  background: var(--bl-stage-bg);
  border: 1px solid var(--bl-stage-border);
  box-shadow: var(--bl-stage-shadow);
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  overflow: hidden;
  animation: bootStageArrive 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.boot-stage-sheen {
  position: absolute;
  top: -30%;
  left: -60%;
  width: 65%;
  height: 160%;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.24),
    transparent
  );
  transform: rotate(18deg) translate3d(-120%, 0, 0);
  animation: bootGlassSheen 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

.boot-prism-emblem {
  position: relative;
  width: 108px;
  height: 108px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.boot-orbital-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.orbital-track {
  stroke: var(--bl-track);
}

.orbital-arc-primary {
  stroke: var(--bl-accent);
  transform-origin: 56px 56px;
  animation: bootSpinCW 1.45s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

.orbital-arc-secondary {
  stroke: var(--bl-accent-soft);
  transform-origin: 56px 56px;
  animation: bootSpinCCW 2.2s linear infinite;
}

.boot-logo-squircle {
  position: relative;
  z-index: 1;
  width: 64px;
  height: 64px;
  border-radius: 18px;
  background: var(--bl-squircle-bg);
  border: 1px solid var(--bl-squircle-border);
  box-shadow: var(--bl-squircle-shadow);
  display: flex;
  align-items: center;
  justify-content: center;
}

.boot-wordmark {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--bl-ink);
  margin-bottom: 6px;
}

.boot-status-text {
  font-size: 13px;
  font-weight: 500;
  color: var(--bl-muted);
  min-height: 20px;
  margin-bottom: 18px;
}

.boot-progress-track {
  position: relative;
  width: 168px;
  height: 3px;
  border-radius: 999px;
  background: var(--bl-track);
  overflow: hidden;
}

.boot-progress-beam {
  position: absolute;
  inset: 0 auto 0 0;
  width: 46%;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, var(--bl-accent), transparent);
  transform: translate3d(-110%, 0, 0);
  animation: bootProgressGlide 1.3s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

/* ── Curtain Dissolve Transitions ── */
.boot-curtain-leave-active {
  pointer-events: none;
  transition: opacity 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.boot-curtain-leave-active .boot-glass-stage {
  transition:
    opacity 280ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.boot-curtain-leave-to {
  opacity: 0;
}

.boot-curtain-leave-to .boot-glass-stage {
  opacity: 0;
  transform: scale(1.024);
}

.boot-label-swap-enter-active,
.boot-label-swap-leave-active {
  transition: opacity 160ms ease, transform 160ms ease;
}

.boot-label-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.boot-label-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@keyframes bootStageArrive {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.975);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes bootSpinCW {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes bootSpinCCW {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}

@keyframes bootGhostShimmer {
  0% { transform: translate3d(-100%, 0, 0); }
  100% { transform: translate3d(100%, 0, 0); }
}

@keyframes bootGlassSheen {
  0% { transform: rotate(18deg) translate3d(-140%, 0, 0); }
  55%, 100% { transform: rotate(18deg) translate3d(380%, 0, 0); }
}

@keyframes bootProgressGlide {
  0% { transform: translate3d(-110%, 0, 0); }
  100% { transform: translate3d(240%, 0, 0); }
}

@media (max-width: 960px) {
  .ghost-rail,
  .ghost-sidebar,
  .ghost-preview-pane {
    display: none;
  }

  .ghost-split-panes {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .boot-glass-stage,
  .boot-stage-sheen,
  .orbital-arc-primary,
  .orbital-arc-secondary,
  .ghost-shimmer-beam,
  .boot-progress-beam {
    animation: none;
  }

  .boot-progress-beam {
    width: 100%;
    transform: none;
    opacity: 0.7;
  }

  .boot-curtain-leave-active,
  .boot-curtain-leave-active .boot-glass-stage {
    transition: opacity 120ms linear;
    transform: none;
  }
}
</style>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { getDesktopMenuGroups } from '../utils/desktopTitlebar';

const props = defineProps({
  config: {
    type: Object,
    required: true,
  },
  isElectron: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['menu-command']);

const openMenuId = ref(null);
const barRef = ref(null);

const menuGroups = computed(() =>
  getDesktopMenuGroups({ isElectron: props.isElectron })
);

function toggleMenu(menuId) {
  openMenuId.value = openMenuId.value === menuId ? null : menuId;
}

function handleTriggerEnter(menuId) {
  if (openMenuId.value && openMenuId.value !== menuId) {
    openMenuId.value = menuId;
  }
}

function handleSelectItem(item) {
  if (!item || item.type === 'separator') return;
  openMenuId.value = null;
  emit('menu-command', item);
}

function handleDocumentPointerDown(e) {
  if (!openMenuId.value) return;
  const target = e.target;
  if (barRef.value && target instanceof Node && barRef.value.contains(target)) {
    return;
  }
  openMenuId.value = null;
}

function handleDocumentKeydown(e) {
  if (e.key === 'Escape' && openMenuId.value) {
    openMenuId.value = null;
  }
}

function handleWindowBlur() {
  openMenuId.value = null;
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown);
  document.addEventListener('keydown', handleDocumentKeydown);
  window.addEventListener('blur', handleWindowBlur);
});

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown);
  document.removeEventListener('keydown', handleDocumentKeydown);
  window.removeEventListener('blur', handleWindowBlur);
});

defineExpose({
  closeMenus: () => {
    openMenuId.value = null;
  },
});
</script>

<template>
  <div
    ref="barRef"
    class="desktop-titlebar"
    :class="{ 'is-mac': config.isMac }"
    role="banner"
    aria-label="桌面端标题栏"
  >
    <div v-if="config.showMenus" class="desktop-menubar" role="menubar" aria-label="应用菜单">
      <div
        v-for="group in menuGroups"
        :key="group.id"
        class="desktop-menu-slot"
      >
        <button
          type="button"
          class="desktop-menu-trigger"
          :class="{ 'is-open': openMenuId === group.id }"
          role="menuitem"
          aria-haspopup="menu"
          :aria-expanded="openMenuId === group.id"
          @click="toggleMenu(group.id)"
          @mouseenter="handleTriggerEnter(group.id)"
        >
          {{ group.label }}
        </button>

        <Transition name="desktop-menu-pop">
          <div
            v-if="openMenuId === group.id"
            class="desktop-menu-dropdown"
            role="menu"
            :aria-label="group.label"
          >
            <template v-for="(item, idx) in group.items" :key="item.id || `sep-${idx}`">
              <div v-if="item.type === 'separator'" class="desktop-menu-sep" role="separator"></div>
              <button
                v-else
                type="button"
                class="desktop-menu-item"
                role="menuitem"
                @click="handleSelectItem(item)"
              >
                <span class="desktop-menu-item-label">{{ item.label }}</span>
                <span v-if="item.shortcut" class="desktop-menu-item-shortcut">{{ item.shortcut }}</span>
              </button>
            </template>
          </div>
        </Transition>
      </div>
    </div>

    <div class="desktop-titlebar-drag" aria-hidden="true"></div>

    <!-- Real Electron Windows/Linux uses native OS titleBarOverlay; reserve its click area -->
    <div
      v-if="!config.isMac && !config.showSimulatedControls"
      class="desktop-titlebar-overlay-spacer"
      aria-hidden="true"
    ></div>

    <!-- Browser ?desktop=1 preview renders subtle matching window glyphs -->
    <div
      v-else-if="config.showSimulatedControls"
      class="desktop-window-controls-preview"
      aria-hidden="true"
    >
      <span class="desktop-win-glyph">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M1 5H9" stroke="currentColor" stroke-width="1" />
        </svg>
      </span>
      <span class="desktop-win-glyph">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <rect x="1.5" y="2.5" width="6" height="6" rx="0.6" stroke="currentColor" stroke-width="1" />
          <path d="M3.5 2.5V1.5H8.5V6.5H7.5" stroke="currentColor" stroke-width="1" />
        </svg>
      </span>
      <span class="desktop-win-glyph is-close">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" />
        </svg>
      </span>
    </div>
  </div>
</template>

<style scoped>
.desktop-titlebar {
  position: relative;
  z-index: 900;
  height: 36px;
  width: 100%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding-left: 10px;
  box-sizing: border-box;
  background: transparent;
  user-select: none;
  -webkit-app-region: drag;
}

.desktop-titlebar.is-mac {
  padding-left: 78px;
}

.desktop-menubar {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  -webkit-app-region: no-drag;
}

.desktop-menu-slot {
  position: relative;
}

.desktop-menu-trigger {
  appearance: none;
  border: none;
  background: transparent;
  color: #6f6e69;
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 400;
  line-height: 1;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: default;
  transition: background-color 110ms ease, color 110ms ease;
}

.desktop-menu-trigger:hover,
.desktop-menu-trigger.is-open {
  background: rgba(24, 24, 23, 0.06);
  color: #1c1917;
}

.desktop-titlebar-drag {
  flex: 1;
  height: 100%;
  min-width: 24px;
  -webkit-app-region: drag;
}

.desktop-titlebar-overlay-spacer {
  width: 138px;
  height: 100%;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.desktop-window-controls-preview {
  display: inline-flex;
  align-items: stretch;
  height: 100%;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.desktop-win-glyph {
  width: 46px;
  height: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #52525b;
  transition: background-color 110ms ease, color 110ms ease;
}

.desktop-win-glyph:hover {
  background: rgba(24, 24, 27, 0.06);
  color: #18181b;
}

.desktop-win-glyph.is-close:hover {
  background: #e81123;
  color: #ffffff;
}

.desktop-menu-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 214px;
  padding: 5px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  border: 1px solid rgba(24, 24, 27, 0.09);
  box-shadow: 0 12px 32px -6px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.05);
  display: flex;
  flex-direction: column;
  gap: 1px;
  z-index: 910;
  -webkit-app-region: no-drag;
}

.desktop-menu-item {
  appearance: none;
  border: none;
  background: transparent;
  width: 100%;
  height: 29px;
  padding: 0 10px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  color: #27272a;
  font-family: var(--font-sans);
  font-size: 12.5px;
  font-weight: 400;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 90ms ease, color 90ms ease;
}

.desktop-menu-item:hover {
  background: rgba(24, 24, 27, 0.06);
  color: #09090b;
}

.desktop-menu-item-shortcut {
  font-size: 11px;
  color: #a1a1aa;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  letter-spacing: -0.01em;
}

.desktop-menu-sep {
  height: 1px;
  margin: 4px 6px;
  background: rgba(24, 24, 27, 0.08);
}

.desktop-menu-pop-enter-active,
.desktop-menu-pop-leave-active {
  transition: opacity 110ms ease, transform 120ms cubic-bezier(0.2, 0, 0, 1);
  transform-origin: top left;
}

.desktop-menu-pop-enter-from,
.desktop-menu-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

/* Dark mode */
:global(html.dark) .desktop-menu-trigger,
:global(html[data-color-mode="dark"]) .desktop-menu-trigger {
  color: #a1a1aa;
}

:global(html.dark) .desktop-menu-trigger:hover,
:global(html.dark) .desktop-menu-trigger.is-open,
:global(html[data-color-mode="dark"]) .desktop-menu-trigger:hover,
:global(html[data-color-mode="dark"]) .desktop-menu-trigger.is-open {
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}

:global(html.dark) .desktop-win-glyph,
:global(html[data-color-mode="dark"]) .desktop-win-glyph {
  color: #a1a1aa;
}

:global(html.dark) .desktop-win-glyph:hover,
:global(html[data-color-mode="dark"]) .desktop-win-glyph:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #fafafa;
}

:global(html.dark) .desktop-win-glyph.is-close:hover,
:global(html[data-color-mode="dark"]) .desktop-win-glyph.is-close:hover {
  background: #e81123;
  color: #ffffff;
}

:global(html.dark) .desktop-menu-dropdown,
:global(html[data-color-mode="dark"]) .desktop-menu-dropdown {
  background: rgba(28, 28, 27, 0.96);
  border-color: rgba(255, 255, 255, 0.11);
  box-shadow: 0 16px 36px -6px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.34);
}

:global(html.dark) .desktop-menu-item,
:global(html[data-color-mode="dark"]) .desktop-menu-item {
  color: #e4e4e7;
}

:global(html.dark) .desktop-menu-item:hover,
:global(html[data-color-mode="dark"]) .desktop-menu-item:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #ffffff;
}

:global(html.dark) .desktop-menu-item-shortcut,
:global(html[data-color-mode="dark"]) .desktop-menu-item-shortcut {
  color: #71717a;
}

:global(html.dark) .desktop-menu-sep,
:global(html[data-color-mode="dark"]) .desktop-menu-sep {
  background: rgba(255, 255, 255, 0.09);
}
</style>

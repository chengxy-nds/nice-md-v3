<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { X, Check, Search, ChevronDown } from '@lucide/vue';
import { getMaterialTemplatesForKey, normalizeBackgroundTemplateId, styleCategories, styleCategoryMap } from '../utils/materialTemplates';
import { sanitizeWeChatHtml } from '../utils/sanitizeHtml';
import { adaptInlineHtmlStylesForDarkPreview } from '../utils/darkPreviewContrast';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  elementKey: {
    type: String,
    default: 'h1'
  },
  currentMaterialId: {
    type: String,
    default: 'none'
  },
  currentPrefix: {
    type: String,
    default: ''
  },
  position: {
    type: Object,
    default: () => ({ x: 0, y: 0 })
  }
});

const emit = defineEmits(['select', 'close', 'open-customizer', 'update-prefix']);

const streamContainerRef = ref(null);

const typeLabels = {
  body: '整体背景底纹',
  background: '整体背景底纹',
  h1: 'H1 一级标题',
  h2: 'H2 二级标题',
  h3: 'H3 三级标题',
  h4: 'H4 四级标题',
  h5: 'H5 五级标题',
  h6: 'H6 六级标题',
  blockquote: '引用 / 金句卡片',
  callouts: '提示 / 重点卡片',
  callout: '提示 / 重点卡片',
  p: '正文排版',
  u: '下划线文本修饰 ( <u>...</u> )',
  hr: '分割线',
  ul: '无序列表',
  ol: '有序列表',
  li: '列表项',
  table: '表格 / 数据对照',
  tables: '表格 / 数据对照',
  header_widget: '文章导读头卡',
  footer_widget: '文末三连/作者名片'
};

const titleText = computed(() => {
  return typeLabels[props.elementKey] || '素材模版';
});

const normalizedCurrentMaterialId = computed(() => {
  if (['body', 'background'].includes(props.elementKey)) {
    return normalizeBackgroundTemplateId(props.currentMaterialId);
  }
  return props.currentMaterialId || 'none';
});

// 1. Template list for the current element key
const rawList = computed(() => {
  return getMaterialTemplatesForKey(props.elementKey);
});

// 2. Search & Style Filter
const searchQuery = ref('');
const activeStyleFilter = ref('all');
const showColorFilterMenu = ref(false);

const displayedList = computed(() => {
  let list = rawList.value || [];
  if (activeStyleFilter.value !== 'all') {
    list = list.filter(t => t.id === 'none' || t.styleCategory === activeStyleFilter.value);
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim();
    list = list.filter(t =>
      (t.name || '').toLowerCase().includes(q)
      || (t.tag || '').toLowerCase().includes(q)
      || (Array.isArray(t.tags) && t.tags.some(tag => String(tag).toLowerCase().includes(q)))
      || (t.description || '').toLowerCase().includes(q)
    );
  }
  return list;
});

function scrollToSelected(behavior = 'instant') {
  nextTick(() => {
    if (!streamContainerRef.value) return;
    const targetId = normalizedCurrentMaterialId.value || 'none';
    const targetEl = streamContainerRef.value.querySelector(`[data-item-id="${targetId}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
    }
  });
}

watch(
  () => [props.visible, props.elementKey, props.currentMaterialId],
  ([newVisible]) => {
    if (newVisible) {
      scrollToSelected('instant');
      setTimeout(() => {
        scrollToSelected('instant');
      }, 60);
    }
  },
  { immediate: true }
);

function detectDarkColorMode() {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  return (
    document.documentElement.classList.contains('dark') ||
    document.documentElement.getAttribute('data-color-mode') === 'dark'
  );
}

const isDarkMode = ref(detectDarkColorMode());
let darkModeObserver = null;
function syncDarkModeState() {
  isDarkMode.value = detectDarkColorMode();
}

function handleWindowKeydown(e) {
  if (e.key === 'Escape' && props.visible) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleWindowKeydown);
  syncDarkModeState();
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    darkModeObserver = new MutationObserver(syncDarkModeState);
    darkModeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode', 'data-dark-style'],
    });
  }
  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
});
onUnmounted(() => {
  window.removeEventListener('keydown', handleWindowKeydown);
  if (darkModeObserver) darkModeObserver.disconnect();
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
});

function getRenderHtml(item) {
  if (item.id === 'none') {
    const label = typeLabels[props.elementKey] || '样式';
    if (['body', 'background'].includes(props.elementKey)) {
      return `<div style="min-height: 120px; padding: 20px; background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 10px; display: flex; flex-direction: column; justify-content: center; text-align: center; box-sizing: border-box;">
        <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-bottom: 5px;">极简纯色（默认无底纹）</div>
        <div style="font-size: 12.5px; color: #64748b;">纯白纸面质感，适合极简长文阅读</div>
      </div>`;
    }
    return `<div style="text-align: center; color: #64748b; font-size: 14px; font-weight: 700; border-bottom: 2px solid var(--brand-primary, #00C8D7); padding-bottom: 4px; display: inline-block;">默认主题${label}</div>`;
  }

  // Dedicated Rich Immersive Canvas for Background Textures
  if (props.elementKey === 'body' || props.elementKey === 'background') {
    const bgImg = item.bgImage || 'none';
    const bgSize = item.bgSize || 'auto';
    const bgPos = item.bgPosition || '0 0';
    const bgColor = item.bgColor || (item.id === 'paper-lines' ? '#fcfbf8' : item.id === 'blueprint' ? '#f8fafc' : '#ffffff');
    return `<div style="min-height: 132px; padding: 20px; background-color: ${bgColor}; background-image: ${bgImg}; background-size: ${bgSize}; background-position: ${bgPos}; background-repeat: repeat; border: 1px solid #e2e8f0; border-radius: 10px; display: flex; flex-direction: column; justify-content: center; box-sizing: border-box;">
      <div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 7px;">
        <div style="font-size: 14px; font-weight: 600; color: #0f172a;">${item.name}</div>
        <span style="font-size: 11px; font-weight: 500; color: #64748b;">${item.tag || '底纹'}</span>
      </div>
      <p style="margin: 0; font-size: 12.5px; color: #475569; line-height: 1.75; font-weight: 400;">
        ${item.description || '细腻排版背景肌理，为长文营造舒适纸面呼吸感。'}
      </p>
    </div>`;
  }

  if (props.elementKey === 'u' || props.elementKey === 'underlines') {
    if (typeof item.render === 'function') {
      const underlined = item.render('划重点核心语句');
      return `<div style="padding: 13px 16px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #1e293b; line-height: 1.85;">
        <div style="font-size: 11.5px; font-weight: 600; color: #64748b; margin-bottom: 5px;">${item.name}</div>
        <span>示例文本：在微信排版中对 ${underlined} 进行醒目修饰。</span>
      </div>`;
    }
  }
  if (item.html) return item.html;
  if (['header_widget', 'footer_widget'].includes(props.elementKey) && typeof item.render === 'function') {
    const rendered = item.render({});
    if (rendered) return rendered;
  }
  if (['blockquote', 'quotes', 'callout', 'callouts', 'ul', 'ol', 'li', 'table', 'tables'].includes(props.elementKey) && item.previewHtml) {
    return item.previewHtml;
  }
  if (typeof item.render === 'function') {
    const rendered = item.render(item.name || '示例标题', 1, { prefix: props.currentPrefix || undefined });
    if (rendered) return rendered;
  }
  return item.previewHtml || '';
}

function getDisplayHtml(item) {
  const safeHtml = sanitizeWeChatHtml(getRenderHtml(item));
  return isDarkMode.value ? adaptInlineHtmlStylesForDarkPreview(safeHtml) : safeHtml;
}

function handleSelect(templateId) {
  emit('select', { key: props.elementKey, templateId });
}

function handlePrefixChange(e) {
  emit('update-prefix', { key: props.elementKey, prefix: e.target.value });
}

function hasPrefixOption(id) {
  const matched = rawList.value.find(t => t.id === id);
  return Boolean(matched?.hasCustomPrefix);
}
</script>

<template>
  <Teleport to="body">
    <Transition name="material-drawer" :duration="240">
      <div v-if="visible" class="material-popup-wrapper">
        <!-- Translucent Backdrop (click to close) -->
        <div class="material-popup-backdrop" @click="emit('close')"></div>

        <!-- Right Drawer Popup Panel -->
        <aside class="material-right-drawer" @click.stop>
        <!-- 1. Header with Focused Title & Close -->
        <div class="drawer-header">
          <div class="drawer-title-group">
            <span class="drawer-active-tab-title">{{ titleText }}</span>
          </div>
          <button class="drawer-close-btn" aria-label="关闭素材选择" @click="emit('close')">
            <X size="15" />
          </button>
        </div>

        <!-- 2. Search & Color Palette Filter Bar -->
        <div class="drawer-search-bar">
          <div class="search-input-wrap">
            <Search size="14" class="search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="输入样式关键词搜索"
              class="search-input"
            />
            <button v-if="searchQuery" class="clear-search-btn" @click="searchQuery = ''">
              <X size="11" />
            </button>
          </div>

          <!-- Color Palette Dropdown Trigger -->
          <div class="color-filter-wrap">
            <button
              class="color-filter-btn"
              :class="{ 'is-active': activeStyleFilter !== 'all' }"
              @click="showColorFilterMenu = !showColorFilterMenu"
              title="按色系风格筛选"
            >
              <span class="color-wheel-icon"></span>
              <ChevronDown size="11" class="chevron-icon" />
            </button>

            <!-- Dropdown Menu -->
            <Transition name="liquid-pop-right">
              <div v-if="showColorFilterMenu" class="color-filter-dropdown" @click.stop>
              <button
                class="color-filter-opt"
                :class="{ 'is-selected': activeStyleFilter === 'all' }"
                @click="activeStyleFilter = 'all'; showColorFilterMenu = false;"
              >
                <span class="opt-color-dot all"></span>
                <span>全部风格</span>
              </button>
              <button
                v-for="st in styleCategories.filter(s => s.id !== 'all')"
                :key="st.id"
                class="color-filter-opt"
                :class="{ 'is-selected': activeStyleFilter === st.id }"
                @click="activeStyleFilter = st.id; showColorFilterMenu = false;"
              >
                <span
                  class="opt-color-dot"
                  :style="{ backgroundColor: styleCategoryMap[st.id]?.color || '#94a3b8' }"
                ></span>
                <span>{{ st.name }}</span>
              </button>
            </div>
            </Transition>
          </div>
        </div>

        <!-- 3. Inline Prefix Configuration if applicable -->
        <div v-if="hasPrefixOption(normalizedCurrentMaterialId)" class="drawer-prefix-bar">
          <span class="prefix-label">标牌前缀:</span>
          <input
            type="text"
            :value="props.currentPrefix || (props.elementKey === 'h1' ? 'PART' : 'SECTION')"
            @input="handlePrefixChange"
            placeholder="如 PART / SECTION"
            class="prefix-input"
          />
        </div>

        <!-- 4. Pure Clean Material Showcase Stream (Highlighting Material Visuals) -->
        <div
          ref="streamContainerRef"
          class="drawer-materials-stream"
          :class="{
            'is-table-stream': ['table', 'tables'].includes(props.elementKey),
            'is-bg-stream': ['body', 'background'].includes(props.elementKey)
          }"
        >
          <div
            v-for="item in displayedList"
            :key="item.id"
            class="stream-material-row"
            :class="{ 'is-selected': normalizedCurrentMaterialId === item.id }"
            :data-item-id="item.id"
            @click="handleSelect(item.id)"
          >
            <!-- Selected Badge on Top Right -->
            <span v-if="normalizedCurrentMaterialId === item.id" class="row-selected-pill">
              <Check size="10" />
              <span>已选用</span>
            </span>

            <!-- High-Fidelity Material Canvas -->
            <div class="stream-material-canvas" v-html="getDisplayHtml(item)"></div>

            <!-- Bottom-Right "应用此样式" Action Button on Hover (Only for non-selected items) -->
            <div v-if="normalizedCurrentMaterialId !== item.id" class="stream-apply-btn-wrap">
              <button class="stream-apply-btn" type="button" @click.stop="handleSelect(item.id)">
                应用此样式
              </button>
            </div>
          </div>

          <div v-if="displayedList.length === 0" class="drawer-empty-state">
            <p>未找到匹配的 {{ titleText }} 素材</p>
          </div>
        </div>
      </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.material-popup-wrapper {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  width: 100vw;
  height: calc(100vh - var(--desktop-titlebar-offset, 0px));
  height: calc(100dvh - var(--desktop-titlebar-offset, 0px));
  z-index: 999990;
  pointer-events: auto;
}

.material-popup-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.36);
}

html.dark .material-popup-backdrop,
html[data-color-mode="dark"] .material-popup-backdrop {
  background: rgba(6, 10, 18, 0.56);
}

/* ── Right Drawer Popup Panel (Clean Glide without Scale Overshoot) ── */
.material-right-drawer {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 480px;
  max-width: 95vw;
  height: 100%;
  background: var(--bg-sidebar, #F8FAFC);
  border-left: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  box-shadow: -12px 0 36px rgba(15, 23, 42, 0.10);
  display: flex;
  flex-direction: column;
  z-index: 999999;
  font-family: var(--font-sans);
  user-select: none;
}

.material-drawer-enter-active .material-popup-backdrop {
  transition: opacity 110ms cubic-bezier(0.16, 1, 0.3, 1);
}
.material-drawer-leave-active .material-popup-backdrop {
  transition: opacity 160ms ease-in;
}
.material-drawer-enter-from .material-popup-backdrop,
.material-drawer-leave-to .material-popup-backdrop {
  opacity: 0;
}

.material-drawer-enter-active .material-right-drawer {
  will-change: transform;
  transition: transform 230ms cubic-bezier(0.16, 1, 0.3, 1);
}
.material-drawer-leave-active .material-right-drawer {
  will-change: transform;
  transition: transform 180ms cubic-bezier(0.4, 0, 1, 1);
}
.material-drawer-enter-from .material-right-drawer,
.material-drawer-leave-to .material-right-drawer {
  transform: translate3d(100%, 0, 0);
}

/* 1. Drawer Header */
.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 0.875rem 0 1.25rem;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.07));
  background: transparent;
  flex-shrink: 0;
}

.drawer-title-group {
  display: flex;
  align-items: center;
  height: 100%;
}

.drawer-active-tab-title {
  position: relative;
  font-size: 0.9375rem;
  font-weight: 600;
  color: #18181B;
  height: 100%;
  display: flex;
  align-items: center;
}

.drawer-active-tab-title::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: #18181B;
  border-radius: 2px;
}

/* 关闭按钮：无背景，hover 时给浅底 */
.drawer-close-btn {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--modal-close-fg, #64748b);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  flex-shrink: 0;
}

.drawer-close-btn:hover {
  background: var(--modal-close-bg-hover, #f1f5f9);
  color: var(--modal-close-fg-hover, #0f172a);
}

/* 2. Search & Color Filter Bar */
.drawer-search-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.875rem;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  background: transparent;
  flex-shrink: 0;
}

.search-input-wrap {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 0.75rem;
  color: #A1A1AA;
  pointer-events: none;
}

.search-input {
  width: 100%;
  height: 32px;
  padding: 0 1.75rem 0 2.25rem;
  font-size: 0.78125rem;
  background: #F4F4F5;
  border: 1px solid transparent;
  border-radius: 6px;
  color: #18181B;
  outline: none;
  transition: all 0.15s ease;
  box-sizing: border-box;
}

.search-input:focus {
  background: #ffffff;
  border-color: #D4D4D8;
}

.clear-search-btn {
  position: absolute;
  right: 0.375rem;
  width: 1rem;
  height: 1rem;
  border-radius: 50%;
  background: transparent;
  border: none;
  color: #71717A;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Color Wheel Filter Button */
.color-filter-wrap {
  position: relative;
}

.color-filter-btn {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  height: 32px;
  padding: 0 0.6rem;
  background: var(--tile-bg);
  border: none;
  border-radius: 8px;
  box-shadow: var(--tile-shadow);
  cursor: pointer;
  transition: background-color 0.16s ease, box-shadow 0.16s ease, color 0.16s ease, transform 0.12s ease;
  color: var(--tile-text, var(--text-main));
}

.color-filter-btn:hover,
.color-filter-btn.is-active {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: var(--text-main);
}

.color-filter-btn:active {
  transform: scale(0.95);
}

.color-wheel-icon {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: conic-gradient(
    #ff0000 0deg,
    #ff8800 60deg,
    #ffff00 120deg,
    #00ff00 180deg,
    #00ffff 240deg,
    #0000ff 300deg,
    #ff0000 360deg
  );
  border: 1px solid rgba(0, 0, 0, 0.1);
  display: inline-block;
}

.chevron-icon {
  color: #71717A;
}

.color-filter-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 128px;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 12px;
  box-shadow: var(--glass-popover-shadow);
  padding: 0.3rem;
  z-index: 50;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.color-filter-opt {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: #3F3F46;
  background: transparent;
  border: none;
  border-radius: 7px;
  cursor: pointer;
  text-align: left;
  transition: all 0.12s ease;
}

.color-filter-opt:hover {
  background: rgba(15, 23, 42, 0.05);
  color: #18181B;
}

.color-filter-opt.is-selected {
  background: var(--bg-capsule, #F1F5F9);
  color: var(--text-main, #0F172A);
  font-weight: 500;
}

.opt-color-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.opt-color-dot.all {
  background: #71717A;
}

/* 3. Prefix Bar */
.drawer-prefix-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.875rem;
  background: #FAFAFA;
  border-bottom: 1px solid #EDEDED;
  font-size: 0.75rem;
  flex-shrink: 0;
}

.prefix-label {
  font-weight: 500;
  color: #52525B;
}

.prefix-input {
  flex: 1;
  height: 24px;
  padding: 0 0.375rem;
  font-size: 0.75rem;
  border: 1px solid #D4D4D8;
  border-radius: 4px;
  background: #ffffff;
  outline: none;
}

/* 4. Clean Material Showcase Stream */
.drawer-materials-stream {
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px 16px;
  background: transparent;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.drawer-materials-stream::-webkit-scrollbar {
  width: 0.25rem;
}

.drawer-materials-stream::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.22);
  border-radius: 0.25rem;
}

.stream-material-row {
  position: relative;
  width: 100%;
  height: auto;
  min-height: auto;
  background: #FFFFFF;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 8px;
  padding: 1.125rem 1.25rem;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
  display: block;
  box-sizing: border-box;
  overflow: visible;
}

.drawer-materials-stream.is-table-stream .stream-material-row {
  height: auto;
  min-height: auto;
  padding: 1.25rem 1.125rem;
}

.drawer-materials-stream.is-bg-stream .stream-material-row {
  height: auto;
  min-height: auto;
  padding: 1rem;
}

.stream-material-row:hover {
  background: #FFFFFF;
  border-color: var(--border-strong, rgba(15, 23, 42, 0.22));
  box-shadow: 0 6px 18px -8px rgba(15, 23, 42, 0.12);
}

.stream-material-row.is-selected {
  background: #FFFFFF;
  border-color: #0F172A;
  box-shadow: 0 0 0 1px #0F172A;
}

/* Selected Badge */
.row-selected-pill {
  position: absolute;
  top: 8px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  font-size: 0.65rem;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: #FFFFFF;
  background: #0F172A;
  padding: 0.15rem 0.45rem;
  border-radius: 4px;
  box-shadow: none;
  z-index: 5;
}

.stream-material-canvas {
  width: 100%;
  max-width: 100%;
  height: auto;
  box-sizing: border-box;
  background: transparent;
  border-radius: 0;
  padding: 4px 0;
  border: none;
  display: block;
  overflow-x: auto;
  overflow-y: visible;
}

/* Neutralize excessive outer margins in material previews so every item renders uniformly centered */
.stream-material-canvas :deep(section),
.stream-material-canvas :deep(div),
.stream-material-canvas :deep(blockquote),
.stream-material-canvas :deep(p),
.stream-material-canvas :deep(hr),
.stream-material-canvas :deep(ul),
.stream-material-canvas :deep(ol),
.stream-material-canvas :deep(table) {
  height: auto !important;
  max-height: none !important;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  box-sizing: border-box !important;
}

.stream-material-canvas :deep(table) {
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 auto !important;
  box-sizing: border-box !important;
}

/* Bottom-Right "应用此样式" Action Button on Hover */
.stream-apply-btn-wrap {
  position: absolute;
  right: 12px;
  bottom: 8px;
  opacity: 0;
  transform: translateY(3px);
  transition: opacity 0.16s ease, transform 0.16s ease;
  pointer-events: none;
  z-index: 10;
}

.stream-material-row:hover .stream-apply-btn-wrap {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.stream-apply-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 10px;
  font-size: 0.6875rem;
  font-weight: 500;
  color: var(--btn-primary-text);
  background: var(--btn-primary-bg);
  border: none;
  border-radius: 8px;
  cursor: pointer;
  box-shadow: var(--btn-primary-shadow);
  transition: background-color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease;
  white-space: nowrap;
  user-select: none;
  line-height: 1;
}

.stream-apply-btn:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.stream-apply-btn:active {
  transform: scale(0.95);
}

.stream-material-row.is-selected .stream-apply-btn {
  background: var(--btn-primary-bg);
}

@media (max-width: 640px), (hover: none) {
  .material-right-drawer {
    width: 100vw;
    max-width: 100vw;
  }

  .stream-apply-btn-wrap {
    position: static;
    opacity: 1;
    transform: none;
    pointer-events: auto;
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
  }

  .stream-apply-btn {
    height: 30px;
    padding: 0 12px;
    font-size: 0.75rem;
    border-radius: 6px;
  }
}

.drawer-empty-state {
  padding: 3rem 1rem;
  text-align: center;
  color: #A1A1AA;
  font-size: 0.8125rem;
}

/* ── Dark Mode (Warm Graphite + IDEA Dark) ── */
html.dark .material-right-drawer,
html[data-color-mode="dark"] .material-right-drawer {
  background: var(--bg-app, #20201E);
  border-left-color: var(--border-color, rgba(255, 255, 255, 0.1));
  box-shadow: -12px 0 36px rgba(0, 0, 0, 0.44);
}

html.dark .drawer-header,
html[data-color-mode="dark"] .drawer-header {
  background: transparent;
  border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .drawer-active-tab-title,
html[data-color-mode="dark"] .drawer-active-tab-title {
  color: var(--text-main, #F5F4F0);
}

html.dark .drawer-active-tab-title::after,
html[data-color-mode="dark"] .drawer-active-tab-title::after {
  background: var(--brand-primary, var(--text-main, #F5F4F0));
}

html.dark .drawer-close-btn,
html[data-color-mode="dark"] .drawer-close-btn {
  color: var(--text-muted, #A8A298);
}

html.dark .drawer-close-btn:hover,
html[data-color-mode="dark"] .drawer-close-btn:hover {
  background: var(--surface-hover, rgba(255, 255, 255, 0.08));
  color: var(--text-main, #F5F4F0);
}

html.dark .drawer-search-bar,
html[data-color-mode="dark"] .drawer-search-bar {
  background: transparent;
  border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .search-icon,
html[data-color-mode="dark"] .search-icon {
  color: var(--text-muted, #9A9892);
}

html.dark .search-input,
html[data-color-mode="dark"] .search-input {
  background: var(--surface-input, #181816);
  border-color: var(--border-color, rgba(255, 255, 255, 0.1));
  color: var(--text-main, #F5F4F0);
}

html.dark .search-input:focus,
html[data-color-mode="dark"] .search-input:focus {
  background: var(--surface-input-focus, var(--bg-card, #2A2A28));
  border-color: var(--brand-primary, rgba(244, 243, 239, 0.42));
}

html.dark .drawer-prefix-bar,
html[data-color-mode="dark"] .drawer-prefix-bar {
  background: var(--surface-base, #242422);
  border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .prefix-label,
html[data-color-mode="dark"] .prefix-label {
  color: var(--text-secondary, #B2AFA7);
}

html.dark .prefix-input,
html[data-color-mode="dark"] .prefix-input {
  background: var(--surface-input, #181816);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  color: var(--text-main, #F5F4F0);
}

html.dark .prefix-input:focus,
html[data-color-mode="dark"] .prefix-input:focus {
  background: var(--surface-input-focus, var(--bg-card, #2A2A28));
  border-color: var(--brand-primary, rgba(244, 243, 239, 0.42));
}

html.dark .color-filter-btn,
html[data-color-mode="dark"] .color-filter-btn {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
}

html.dark .color-filter-btn:hover,
html[data-color-mode="dark"] .color-filter-btn:hover,
html.dark .color-filter-btn.is-active,
html[data-color-mode="dark"] .color-filter-btn.is-active {
  background: var(--tile-hover-bg);
  color: #FFFFFF;
  box-shadow: var(--tile-hover-shadow);
}

html.dark .color-filter-dropdown,
html[data-color-mode="dark"] .color-filter-dropdown {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
}

html.dark .color-filter-opt,
html[data-color-mode="dark"] .color-filter-opt {
  color: var(--text-secondary, #D6D3CD);
}

html.dark .color-filter-opt:hover,
html[data-color-mode="dark"] .color-filter-opt:hover {
  background: var(--surface-hover, rgba(255, 255, 255, 0.08));
  color: var(--text-main, #FFFFFF);
}

html.dark .color-filter-opt.is-selected,
html[data-color-mode="dark"] .color-filter-opt.is-selected {
  background: var(--brand-primary-subtle, rgba(244, 243, 239, 0.14));
  color: var(--text-main, #F5F4F0);
}

html.dark .drawer-materials-stream,
html[data-color-mode="dark"] .drawer-materials-stream {
  background: transparent;
}

html.dark .stream-material-row,
html[data-color-mode="dark"] .stream-material-row {
  background: var(--bg-preview, #191919);
  color: var(--text-main, #E7E5E0);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.1));
}

html.dark .stream-material-row:hover,
html[data-color-mode="dark"] .stream-material-row:hover {
  background: var(--surface-base, #262624);
  border-color: var(--border-strong, rgba(255, 255, 255, 0.2));
  box-shadow: 0 6px 18px -8px rgba(0, 0, 0, 0.45);
}

html.dark .stream-material-row.is-selected,
html[data-color-mode="dark"] .stream-material-row.is-selected {
  background: var(--surface-elevated, #282826);
  border-color: var(--brand-primary, #F4F3EF);
  box-shadow: 0 0 0 1px var(--brand-primary, #F4F3EF);
}

html.dark .row-selected-pill,
html[data-color-mode="dark"] .row-selected-pill {
  background: var(--btn-primary-bg, #F4F3EF);
  color: var(--btn-primary-text, #141413);
}

html.dark .stream-material-canvas,
html[data-color-mode="dark"] .stream-material-canvas {
  background: transparent;
  border: none;
  box-shadow: none;
  color: var(--text-main, #E7E5E0);
}

html.dark .stream-apply-btn,
html[data-color-mode="dark"] .stream-apply-btn,
html.dark .stream-material-row.is-selected .stream-apply-btn,
html[data-color-mode="dark"] .stream-material-row.is-selected .stream-apply-btn {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

html.dark .stream-apply-btn:hover,
html[data-color-mode="dark"] .stream-apply-btn:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
  color: var(--btn-primary-text);
}

html.dark .drawer-empty-state,
html[data-color-mode="dark"] .drawer-empty-state {
  color: var(--text-muted, #A1A1AA);
}
</style>

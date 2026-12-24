<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import {
  Search,
  Check,
  ArrowLeft,
  X,
  Copy,
  Plus,
  Boxes,
  Palette,
  RotateCcw,
  Maximize2
} from '@lucide/vue';
import {
  materialCategories,
  styleCategories,
  styleCategoryMap,
  categoryNameMap
} from '../utils/materialTemplates';
import { materials } from '../utils/materialCatalog';
import { soundEngine } from '../utils/synthAudio';
import { fireConfetti } from '../utils/celebrate';
import { sanitizeWeChatHtml } from '../utils/sanitizeHtml';
import { adaptInlineHtmlStylesForDarkPreview } from '../utils/darkPreviewContrast';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';
import { logger } from '../utils/logger.js';

const emit = defineEmits(['back-to-editor', 'insert-material', 'apply-background']);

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

const searchQuery = ref('');
const activeCategory = ref('all');
const activeStyle = ref('all');
const copiedId = ref(null);
const selectedPreview = ref(null);

const filteredMaterials = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const matched = materials.filter(m => {
    const matchesCat = activeCategory.value === 'all' || m.category === activeCategory.value;
    const matchesStyle = activeStyle.value === 'all' || m.styleCategory === activeStyle.value;
    const matchesQuery = !q ||
      (m.title && m.title.toLowerCase().includes(q)) ||
      (m.tag && m.tag.toLowerCase().includes(q)) ||
      (m.description && m.description.toLowerCase().includes(q)) ||
      (m.tags && m.tags.some(t => t.toLowerCase().includes(q)));
    return matchesCat && matchesStyle && matchesQuery;
  });

  if (activeStyle.value !== 'all') return matched;

  // 高定大刊批次优先排前展示，其余既有素材原序完整保留
  const curated = [];
  const legacy = [];
  for (const item of matched) {
    if (item.styleCategory === 'atelier') curated.push(item);
    else legacy.push(item);
  }
  return [...curated, ...legacy];
});

const isFiltered = computed(() => {
  return activeCategory.value !== 'all' || activeStyle.value !== 'all' || !!searchQuery.value.trim();
});

// 分批渲染：首屏先画 20 张卡片，滚到底按需补齐
const PAGE_SIZE = 20;
const visibleCount = ref(PAGE_SIZE);
const visibleMaterials = computed(() => filteredMaterials.value.slice(0, visibleCount.value));

const sanitizedHtmlCache = new Map();
const darkAdaptedHtmlCache = new Map();
function getSanitizedHtml(mat) {
  let html = sanitizedHtmlCache.get(mat.id);
  if (html === undefined) {
    html = sanitizeWeChatHtml(mat.html);
    sanitizedHtmlCache.set(mat.id, html);
  }
  if (!isDarkMode.value) return html;
  let darkHtml = darkAdaptedHtmlCache.get(mat.id);
  if (darkHtml === undefined) {
    darkHtml = adaptInlineHtmlStylesForDarkPreview(html);
    darkAdaptedHtmlCache.set(mat.id, darkHtml);
  }
  return darkHtml;
}

watch(filteredMaterials, () => {
  visibleCount.value = PAGE_SIZE;
});

const loadMoreSentinel = ref(null);
let loadMoreObserver = null;
function setupLoadMoreObserver() {
  if (loadMoreObserver) {
    loadMoreObserver.disconnect();
    loadMoreObserver = null;
  }
  const el = loadMoreSentinel.value;
  if (!el) return;
  loadMoreObserver = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting) && visibleCount.value < filteredMaterials.value.length) {
      visibleCount.value = Math.min(visibleCount.value + PAGE_SIZE, filteredMaterials.value.length);
    }
  }, { rootMargin: '200px' });
  loadMoreObserver.observe(el);
}
watch(loadMoreSentinel, setupLoadMoreObserver);
onMounted(() => {
  setupLoadMoreObserver();
  syncDarkModeState();
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    darkModeObserver = new MutationObserver(syncDarkModeState);
    darkModeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode', 'data-dark-style'],
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
  }
});
onUnmounted(() => {
  if (loadMoreObserver) loadMoreObserver.disconnect();
  if (darkModeObserver) darkModeObserver.disconnect();
  if (typeof window !== 'undefined') {
    window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
  }
});

function resetFilters() {
  activeCategory.value = 'all';
  activeStyle.value = 'all';
  searchQuery.value = '';
  soundEngine.playClick();
}

function openPreview(mat) {
  selectedPreview.value = mat;
}

function closePreview() {
  selectedPreview.value = null;
}

async function handleCopy(mat) {
  try {
    await navigator.clipboard.writeText(mat.html);
    soundEngine.playChime();
    copiedId.value = mat.id;
    setTimeout(() => {
      if (copiedId.value === mat.id) copiedId.value = null;
    }, 2000);
  } catch (err) {
    logger.error('Failed to copy HTML:', err);
  }
}

function handleInsert(mat) {
  soundEngine.playChime();
  void fireConfetti({
    particleCount: 60,
    spread: 50,
    origin: { y: 0.6 }
  });
  emit('insert-material', mat.html);
}

function handleApplyBackground(mat) {
  soundEngine.playChime();
  void fireConfetti({
    particleCount: 60,
    spread: 50,
    origin: { y: 0.6 }
  });
  emit('apply-background', mat);
}
</script>

<template>
  <div class="mc-root" @keydown.esc.window="closePreview">
    <!-- 顶部编辑台顶栏：温润纸感与克制秩序 -->
    <header class="mc-header">
      <div class="mc-header-main">
        <button class="mc-back-btn" @click="emit('back-to-editor')">
          <ArrowLeft size="14" />
          <span>返回编辑器</span>
        </button>
        <div class="mc-title-group">
          <h1 class="mc-title">素材中心</h1>
          <span class="mc-count">{{ filteredMaterials.length }} 件</span>
        </div>
        <p class="mc-desc">点击卡片放大审阅，支持一键插入或复制源码。</p>
      </div>

      <div class="mc-search-box">
        <Search size="14" class="mc-search-icon" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索素材名称或风格"
        />
        <button v-if="searchQuery" class="mc-clear-btn" aria-label="清空搜索" @click="searchQuery = ''">
          <X size="12" />
        </button>
      </div>
    </header>

    <!-- 内容展陈区 -->
    <main class="mc-content">
      <!-- 建筑感双层筛选导航（无药丸堆砌） -->
      <div class="mc-filter-panel">
        <div class="mc-filter-row mc-filter-row-type">
          <span class="mc-filter-label">类型</span>
          <nav class="mc-tabs mc-type-tabs" aria-label="素材类型筛选">
            <button
              v-for="cat in materialCategories"
              :key="cat.id"
              class="mc-tab mc-type-tab"
              :class="{ 'is-active': activeCategory === cat.id }"
              @click="activeCategory = cat.id; soundEngine.playClick();"
            >
              <span>{{ cat.name }}</span>
            </button>
          </nav>
        </div>

        <div class="mc-filter-row mc-filter-row-style">
          <span class="mc-filter-label">风格</span>
          <nav class="mc-tabs mc-style-tabs" aria-label="视觉风格筛选">
            <button
              v-for="st in styleCategories"
              :key="st.id"
              class="mc-tab mc-style-tab"
              :class="{ 'is-active': activeStyle === st.id }"
              @click="activeStyle = st.id; soundEngine.playClick();"
            >
              <span>{{ st.name }}</span>
            </button>
          </nav>
        </div>

        <div v-if="isFiltered" class="mc-active-filters">
          <span class="mc-filter-summary">
            <span>已选：</span>
            <span v-if="activeCategory !== 'all'" class="mc-filter-chip">
              {{ materialCategories.find(c => c.id === activeCategory)?.name }}
              <button class="mc-chip-remove" aria-label="清除类型筛选" @click="activeCategory = 'all'">
                <X size="10" />
              </button>
            </span>
            <span v-if="activeStyle !== 'all'" class="mc-filter-chip">
              {{ styleCategories.find(s => s.id === activeStyle)?.name }}
              <button class="mc-chip-remove" aria-label="清除风格筛选" @click="activeStyle = 'all'">
                <X size="10" />
              </button>
            </span>
            <span v-if="searchQuery.trim()" class="mc-filter-chip">
              “{{ searchQuery }}”
              <button class="mc-chip-remove" aria-label="清除关键词" @click="searchQuery = ''">
                <X size="10" />
              </button>
            </span>
          </span>
          <button class="mc-reset-btn" @click="resetFilters">
            <RotateCcw size="11" />
            <span>重置</span>
          </button>
        </div>
      </div>

      <!-- 展品网格：单一无套盒纸面，悬浮不遮挡正文 -->
      <div class="mc-grid">
        <article
          v-for="(mat, matIndex) in visibleMaterials"
          :key="mat.id"
          class="mc-card nx-stagger-item"
          :style="{ '--nx-i': matIndex }"
        >
          <div
            class="mc-card-preview"
            role="button"
            tabindex="0"
            :aria-label="`预览素材：${mat.title}`"
            @click="openPreview(mat)"
            @keydown.enter.prevent="openPreview(mat)"
            @keydown.space.prevent="openPreview(mat)"
          >
            <div class="mc-render-stage">
              <div
                class="mc-render-paper"
                :class="{
                  'is-centered': ['headings', 'underlines', 'dividers'].includes(mat.category),
                  'is-inline': mat.category === 'underlines'
                }"
                v-html="getSanitizedHtml(mat)"
              ></div>
            </div>
            <span class="mc-preview-trigger" aria-hidden="true">
              <Maximize2 size="12" />
              <span>审阅</span>
            </span>
          </div>

          <div class="mc-card-footer">
            <div class="mc-card-meta">
              <h4 class="mc-card-title" :data-tooltip="mat.title" data-tooltip-truncated="true">{{ mat.title }}</h4>
              <p class="mc-card-kind">
                <span>{{ categoryNameMap[mat.category] || mat.category }}</span>
                <span v-if="styleCategoryMap[mat.styleCategory]" class="mc-card-sep">/</span>
                <span v-if="styleCategoryMap[mat.styleCategory]">{{ styleCategoryMap[mat.styleCategory].name }}</span>
              </p>
            </div>
            <div class="mc-card-actions" @click.stop>
              <button
                class="mc-card-action"
                :aria-label="mat.category === 'backgrounds' ? '应用背景素材' : '插入到编辑器'"
                :title="mat.category === 'backgrounds' ? '应用背景' : '插入'"
                @click="mat.category === 'backgrounds' ? handleApplyBackground(mat) : handleInsert(mat)"
              >
                <Palette v-if="mat.category === 'backgrounds'" size="14" />
                <Plus v-else size="15" />
              </button>
              <button
                class="mc-card-action"
                :class="{ 'is-copied': copiedId === mat.id }"
                :aria-label="copiedId === mat.id ? '已复制素材' : '复制素材 HTML'"
                :title="copiedId === mat.id ? '已复制' : '复制 HTML'"
                @click="handleCopy(mat)"
              >
                <Check v-if="copiedId === mat.id" size="14" class="nx-check-pop" />
                <Copy v-else size="14" />
              </button>
            </div>
          </div>
        </article>

        <div v-if="filteredMaterials.length === 0" class="mc-empty">
          <Boxes size="32" class="mc-empty-icon" />
          <p>暂无匹配的排版素材</p>
          <button class="mc-empty-reset-btn" @click="resetFilters">
            <RotateCcw size="12" />
            <span>清空筛选</span>
          </button>
        </div>

        <div
          v-if="visibleMaterials.length < filteredMaterials.length"
          ref="loadMoreSentinel"
          class="mc-load-more"
        >
          <span>已陈列 {{ visibleMaterials.length }} / {{ filteredMaterials.length }} 件 · 继续浏览</span>
        </div>
      </div>
    </main>

    <!-- 审阅弹窗 -->
    <Teleport to="body">
      <div
        v-if="selectedPreview"
        class="mc-preview-modal-backdrop"
        role="presentation"
        @click.self="closePreview"
      >
        <section
          class="mc-preview-modal"
          :class="{
            'is-wide': ['backgrounds', 'callouts', 'lists', 'tech_cards', 'tables'].includes(selectedPreview.category),
            'is-compact': ['headings', 'underlines', 'dividers', 'footer_widgets'].includes(selectedPreview.category)
          }"
          role="dialog"
          aria-modal="true"
          :aria-label="`素材预览：${selectedPreview.title}`"
        >
          <header class="mc-preview-modal-header">
            <div class="mc-preview-modal-heading">
              <h2>{{ selectedPreview.title }}</h2>
              <p>
                {{ categoryNameMap[selectedPreview.category] || selectedPreview.category }}
                <span v-if="styleCategoryMap[selectedPreview.styleCategory]"> / {{ styleCategoryMap[selectedPreview.styleCategory].name }}</span>
              </p>
            </div>
            <button class="mc-preview-modal-close" aria-label="关闭预览" @click="closePreview">
              <X size="16" />
            </button>
          </header>
          <div class="mc-preview-modal-content">
            <div
              class="mc-preview-modal-render"
              :class="{ 'is-inline': selectedPreview.category === 'underlines' }"
              v-html="getSanitizedHtml(selectedPreview)"
            ></div>
          </div>
          <footer class="mc-preview-modal-footer">
            <button
              class="mc-modal-secondary"
              :class="{ 'is-copied': copiedId === selectedPreview.id }"
              @click="handleCopy(selectedPreview)"
            >
              <Check v-if="copiedId === selectedPreview.id" size="14" class="nx-check-pop" />
              <Copy v-else size="14" />
              {{ copiedId === selectedPreview.id ? '已复制' : '复制 HTML' }}
            </button>
            <button
              class="mc-modal-primary"
              @click="selectedPreview.category === 'backgrounds' ? handleApplyBackground(selectedPreview) : handleInsert(selectedPreview)"
            >
              <Palette v-if="selectedPreview.category === 'backgrounds'" size="14" />
              <Plus v-else size="14" />
              {{ selectedPreview.category === 'backgrounds' ? '应用背景' : '插入编辑器' }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.mc-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background: var(--bg-app, #F8FAFC);
  color: var(--text-main, #0F172A);
  font-family: var(--font-sans);
  overflow: hidden;
}

/* ── 顶栏：与主工作区一致的冷白/石板顶栏 ── */
.mc-header {
  position: relative;
  z-index: 2;
  margin: 0;
  padding: 20px 28px 18px;
  background: var(--bg-toolbar, #FFFFFF);
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  flex-shrink: 0;
}

.mc-header-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.mc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 1.625rem;
  padding: 0 0.4rem 0 0;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.16s ease;
  user-select: none;
}

.mc-back-btn:hover {
  color: var(--text-main, #0F172A);
}

.mc-title-group {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}

.mc-title {
  font-family: var(--font-sans);
  font-size: 1.4375rem;
  font-weight: 600;
  color: var(--text-main, #0F172A);
  margin: 0;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.mc-count {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted, #64748B);
}

.mc-desc {
  margin: 0;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.45;
}

.mc-search-box {
  position: relative;
  width: clamp(14.5rem, 22vw, 19rem);
  height: 2.125rem;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.mc-search-icon {
  position: absolute;
  left: 0.75rem;
  color: var(--text-subtle, #94A3B8);
  pointer-events: none;
  transition: color 0.16s ease;
}

.mc-search-box input {
  width: 100%;
  height: 100%;
  padding: 0 1.875rem 0 2.05rem;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  background: var(--bg-app, #F8FAFC);
  color: var(--text-main, #0F172A);
  font-size: 0.8125rem;
  font-weight: 400;
  outline: none;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.mc-search-box input::placeholder {
  color: var(--text-subtle, #94A3B8);
}

.mc-search-box input:focus {
  background: var(--bg-card, #FFFFFF);
  border-color: var(--text-main, #0F172A);
  box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.06);
}

.mc-clear-btn {
  position: absolute;
  right: 0.5rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 4px;
  background: var(--bg-capsule, #F1F5F9);
  border: none;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease;
}

.mc-clear-btn:hover {
  background: var(--border-strong, rgba(15, 23, 42, 0.14));
  color: var(--text-main, #0F172A);
}

/* ── 主展陈区 ── */
.mc-content {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  padding: 1.25rem 1.75rem 3rem;
}

.mc-content::-webkit-scrollbar {
  width: 0.3rem;
}

.mc-content::-webkit-scrollbar-thumb {
  background: rgba(15, 23, 42, 0.14);
  border-radius: 999px;
}

/* ── 筛选条：克制建筑排版（零药丸气泡） ── */
.mc-filter-panel {
  display: flex;
  flex-direction: column;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  padding-bottom: 0.875rem;
}

.mc-filter-row {
  display: flex;
  align-items: center;
  gap: 1.125rem;
  min-width: 0;
}

.mc-filter-row-type {
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
}

.mc-filter-row-style {
  padding-top: 0.625rem;
}

.mc-filter-label {
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--text-subtle, #94A3B8);
  min-width: 2.25rem;
  flex-shrink: 0;
  user-select: none;
}

.mc-tabs {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.mc-tabs::-webkit-scrollbar {
  display: none;
}

/* 类型筛选：下划线导航 */
.mc-type-tabs {
  gap: 1.25rem;
}

.mc-type-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 2rem;
  padding: 0 0.125rem;
  border: none;
  border-bottom: 1.5px solid transparent;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
  font-weight: 400;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: color 0.16s ease, border-color 0.16s ease;
}

.mc-type-tab:hover {
  color: var(--text-main, #0F172A);
}

.mc-type-tab.is-active {
  color: var(--text-main, #0F172A);
  font-weight: 500;
  border-bottom-color: var(--text-main, #0F172A);
}

/* 风格筛选：克制矩形标签 */
.mc-style-tabs {
  gap: 0.375rem;
}

.mc-style-tab {
  display: inline-flex;
  align-items: center;
  height: 1.875rem;
  padding: 0 0.75rem;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.78125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}

.mc-style-tab:active {
  transform: scale(0.96);
}

.mc-style-tab:hover {
  color: var(--text-main, #0F172A);
  background: var(--sidebar-hover, rgba(24, 24, 27, 0.045));
}

.mc-style-tab.is-active {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
  font-weight: 500;
}

/* 已选筛选摘要 */
.mc-active-filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.625rem;
  padding-top: 0.5rem;
  border-top: 1px dashed var(--border-color, rgba(15, 23, 42, 0.10));
  font-size: 0.75rem;
}

.mc-filter-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.375rem;
  color: var(--text-muted, #64748B);
  font-size: 0.72rem;
}

.mc-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  background: var(--bg-card, #FFFFFF);
  color: var(--text-main, #0F172A);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  padding: 0.125rem 0.45rem;
  border-radius: 4px;
  font-weight: 500;
}

.mc-chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
}

.mc-chip-remove:hover {
  color: var(--text-main, #0F172A);
}

.mc-reset-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: var(--tile-bg);
  border: none;
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
  font-size: 0.72rem;
  font-weight: 500;
  padding: 0.25rem 0.65rem;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease;
}

.mc-reset-btn:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: var(--text-main);
}

.mc-reset-btn:active {
  transform: scale(0.95);
}

/* ── 展品网格 ── */
.mc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.375rem;
}

@media (min-width: 1520px) {
  .mc-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* 展品卡：单一通透纸面，与全局冷白卡片系统一致 */
.mc-card {
  position: relative;
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  transition: border-color 0.2s ease, transform 0.22s ease, box-shadow 0.22s ease;
}

.mc-card:hover {
  border-color: var(--border-strong, rgba(15, 23, 42, 0.20));
  transform: translateY(-2px);
  box-shadow: var(--shadow-md, 0 12px 26px -14px rgba(15, 23, 42, 0.14));
}

.mc-card:focus-within {
  border-color: var(--text-main, #0F172A);
}

/* 展陈视窗：纯粹纸面，悬浮零灰幕、零文字遮挡 */
.mc-card-preview {
  position: relative;
  flex: 0 0 12.25rem;
  width: 100%;
  height: 12.25rem;
  padding: 0;
  box-sizing: border-box;
  background: #FFFFFF;
  overflow: hidden;
  cursor: zoom-in;
  outline: none;
}

.mc-card-preview:focus-visible {
  box-shadow: inset 0 0 0 2px var(--text-main, #0F172A);
}

/* 右上角轻盈审阅角标：永不遮挡居中的素材主体 */
.mc-preview-trigger {
  position: absolute;
  top: 0.625rem;
  right: 0.625rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 1.6875rem;
  padding: 0 0.55rem;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: #0F172A;
  font-size: 0.7rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  opacity: 0;
  transform: translateY(-2px);
  transition: opacity 0.16s ease, transform 0.16s ease;
  pointer-events: none;
}

.mc-card-preview:hover .mc-preview-trigger,
.mc-card-preview:focus-visible .mc-preview-trigger {
  opacity: 1;
  transform: translateY(0);
}

.mc-render-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 1.25rem 1.375rem;
  box-sizing: border-box;
  background: #FFFFFF;
}

.mc-render-paper {
  position: relative;
  z-index: 0;
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  overflow: hidden;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  isolation: isolate;
}

.mc-render-paper.is-centered {
  justify-content: center;
}

.mc-render-paper.is-inline {
  align-items: center;
  text-align: center;
}

.mc-render-paper :deep([data-material="true"]) {
  flex: 0 0 auto;
  max-width: 100%;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  box-sizing: border-box;
  overflow: hidden !important;
}

.mc-render-paper :deep(table) {
  width: 100% !important;
  max-width: 100%;
  table-layout: fixed;
}

.mc-render-paper :deep(tbody tr:nth-child(n + 3)) {
  display: none;
}

.mc-render-paper :deep(th),
.mc-render-paper :deep(td) {
  padding: 0.375rem 0.5rem !important;
  font-size: 0.75rem !important;
  line-height: 1.35 !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.mc-render-paper :deep(img),
.mc-render-paper :deep(svg) {
  max-width: 100%;
  height: auto;
}

.mc-render-paper :deep(pre) {
  max-width: 100%;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 展签底栏：冷灰浅底托，与主画布无缝衔接 */
.mc-card-footer {
  min-height: 3.625rem;
  padding: 0.625rem 0.75rem 0.625rem 0.9375rem;
  background: var(--bg-app, #F8FAFC);
  border-top: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.mc-card-meta {
  flex: 1;
  min-width: 0;
}

.mc-card-title {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-main, #0F172A);
  letter-spacing: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-card-kind {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin: 0.2rem 0 0;
  font-size: 0.6875rem;
  color: var(--text-muted, #64748B);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-card-sep {
  opacity: 0.5;
}

.mc-card-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.25rem;
}

.mc-card-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}

.mc-card-action:active {
  transform: scale(0.92);
}

.mc-card-action:hover,
.mc-card-action:focus-visible {
  color: var(--text-main, #0F172A);
  background: var(--bg-capsule, #F1F5F9);
  border-color: var(--border-color, rgba(15, 23, 42, 0.10));
  outline: none;
}

.mc-card-action.is-copied {
  color: var(--text-main, #0F172A);
  background: var(--bg-capsule, #F1F5F9);
}

/* ── 审阅弹窗 ── */
.mc-preview-modal-backdrop {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 12000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.mc-preview-modal {
  width: min(40rem, 100%);
  max-height: min(44rem, calc(100vh - 3rem));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.12));
  border-radius: 10px;
  background: var(--bg-card, #FFFFFF);
  color: var(--text-main, #0F172A);
  box-shadow: var(--shadow-lg, 0 28px 60px -20px rgba(15, 23, 42, 0.24));
}

.mc-preview-modal.is-wide {
  width: min(56rem, 100%);
}

.mc-preview-modal.is-compact {
  width: min(35rem, 100%);
}

.mc-preview-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.125rem 1rem 1.375rem;
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  background: var(--bg-toolbar, #FFFFFF);
}

.mc-preview-modal-heading {
  min-width: 0;
}

.mc-preview-modal-heading h2 {
  margin: 0;
  overflow: hidden;
  color: var(--text-main, #0F172A);
  font-family: var(--font-sans);
  font-size: 1rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mc-preview-modal-heading p {
  margin: 0.25rem 0 0;
  color: var(--text-muted, #64748B);
  font-size: 0.75rem;
}

.mc-preview-modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  flex: 0 0 auto;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--modal-close-fg, #64748B);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.mc-preview-modal-close:hover {
  background: var(--modal-close-bg-hover, rgba(15, 23, 42, 0.06));
  color: var(--modal-close-fg-hover, #0F172A);
}

.mc-preview-modal-content {
  flex: 0 1 auto;
  min-height: 0;
  max-height: min(66vh, 36rem);
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.75rem;
  background: var(--bg-app, #F8FAFC);
}

.mc-preview-modal-render {
  width: 100%;
  min-height: 9rem;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  padding: 1.75rem;
  background: #FFFFFF;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 6px;
  box-sizing: border-box;
}

.mc-preview-modal-render.is-inline {
  align-items: center;
  text-align: center;
}

.mc-preview-modal.is-compact .mc-preview-modal-content {
  padding: 2rem 1.75rem;
  background: #FFFFFF;
}

.mc-preview-modal.is-compact .mc-preview-modal-render {
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.mc-preview-modal.is-compact .mc-preview-modal-render :deep([data-material="true"]) {
  margin-top: 0 !important;
  margin-bottom: 0 !important;
}

.mc-preview-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.875rem 1.25rem;
  border-top: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  background: var(--bg-toolbar, #FFFFFF);
}

.mc-modal-primary,
.mc-modal-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 2.25rem;
  padding: 0 1rem;
  border-radius: 10px;
  border: none;
  font-family: inherit;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}

.mc-modal-primary:active,
.mc-modal-secondary:active {
  transform: scale(0.97);
}

.mc-modal-secondary {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
}

.mc-modal-secondary:hover,
.mc-modal-secondary.is-copied {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: var(--text-main);
}

.mc-modal-primary {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

.mc-modal-primary:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.mc-empty {
  grid-column: 1 / -1;
  padding: 4.5rem 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
}

.mc-load-more {
  grid-column: 1 / -1;
  padding: 1.25rem 0 0.5rem;
  display: flex;
  justify-content: center;
  color: var(--text-subtle, #94A3B8);
  font-size: 0.75rem;
  letter-spacing: 0.02em;
}

.mc-empty-icon {
  margin-bottom: 0.75rem;
  opacity: 0.35;
}

.mc-empty-reset-btn {
  margin-top: 0.875rem;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.45rem 0.95rem;
  border-radius: 9px;
  border: none;
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease;
}

.mc-empty-reset-btn:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: var(--text-main);
}

.mc-empty-reset-btn:active {
  transform: scale(0.96);
}

@media (max-width: 1080px) {
  .mc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .mc-header {
    padding: 0.875rem 1rem;
    flex-wrap: wrap;
    gap: 0.625rem;
  }

  .mc-search-box {
    width: 100%;
    height: 2.25rem;
  }

  .mc-content {
    padding: 1rem 1rem 2.25rem;
  }

  .mc-filter-row {
    gap: 0.625rem;
  }

  .mc-type-tabs {
    gap: 0.875rem;
  }
}

@media (max-width: 520px) {
  .mc-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .mc-preview-modal-backdrop {
    padding: 0.75rem;
  }

  .mc-preview-modal {
    max-height: calc(100vh - 1.5rem);
  }

  .mc-preview-modal-content {
    padding: 1rem;
    max-height: 65vh;
  }

  .mc-preview-modal-render {
    padding: 1rem;
  }
}

@media (hover: none) {
  .mc-preview-trigger {
    opacity: 1;
    transform: none;
  }
}

/* ── Dark Mode：同步全局暖石墨 / IDEA Dark 语义令牌 ── */
html.dark .mc-root,
html[data-color-mode="dark"] .mc-root {
  background: var(--bg-app, #20201E);
  color: var(--text-main, #F5F4F0);
}

html.dark .mc-header,
html[data-color-mode="dark"] .mc-header {
  background: var(--bg-toolbar, #242422);
  border-bottom-color: var(--border-color, rgba(255, 255, 255, 0.1));
}

html.dark .mc-search-box input,
html[data-color-mode="dark"] .mc-search-box input {
  background: var(--surface-input, #181816);
  border-color: var(--border-color, rgba(255, 255, 255, 0.1));
  color: var(--text-main, #F5F4F0);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.28);
}

html.dark .mc-search-box input:focus,
html[data-color-mode="dark"] .mc-search-box input:focus {
  background: var(--surface-input-focus, #2A2A28);
  border-color: var(--brand-primary, rgba(244, 243, 239, 0.42));
  box-shadow: 0 0 0 2px var(--brand-primary-subtle, rgba(244, 243, 239, 0.10));
}

html.dark .mc-type-tab.is-active,
html[data-color-mode="dark"] .mc-type-tab.is-active {
  color: var(--text-main, #F5F4F0);
  border-bottom-color: var(--brand-primary, var(--text-main, #F5F4F0));
}

html.dark .mc-style-tab:not(.is-active):hover,
html[data-color-mode="dark"] .mc-style-tab:not(.is-active):hover {
  background: var(--surface-hover, rgba(255, 255, 255, 0.09));
  border-color: var(--border-strong, rgba(255, 255, 255, 0.18));
  color: var(--text-main, #ECEAE4);
}

html.dark .mc-style-tab.is-active,
html[data-color-mode="dark"] .mc-style-tab.is-active {
  background: var(--btn-primary-bg, #E5E3DD);
  border-color: var(--btn-primary-bg, #E5E3DD);
  color: var(--btn-primary-text, #161614);
}

html.dark .mc-reset-btn:hover,
html[data-color-mode="dark"] .mc-reset-btn:hover,
html.dark .mc-empty-reset-btn:hover,
html[data-color-mode="dark"] .mc-empty-reset-btn:hover {
  background: var(--btn-primary-bg, #F4F3EF);
  border-color: var(--btn-primary-bg, #F4F3EF);
  color: var(--btn-primary-text, #141413);
}

html.dark .mc-card,
html[data-color-mode="dark"] .mc-card {
  background: var(--bg-card, #2A2A28);
  border-color: var(--border-color, rgba(255, 255, 255, 0.1));
}

html.dark .mc-card:hover,
html[data-color-mode="dark"] .mc-card:hover {
  border-color: var(--border-strong, rgba(255, 255, 255, 0.2));
  box-shadow: 0 16px 32px -12px rgba(0, 0, 0, 0.42);
}

/* 暗色模式下使用全局深色预览画布令牌，兼顾暖石墨与 IDEA Dark 暗色阅读体验 */
html.dark .mc-card-preview,
html[data-color-mode="dark"] .mc-card-preview,
html.dark .mc-render-stage,
html[data-color-mode="dark"] .mc-render-stage {
  background: var(--bg-preview, #191919);
  color: var(--text-main, #E7E5E0);
}

html.dark .mc-preview-trigger,
html[data-color-mode="dark"] .mc-preview-trigger {
  background: var(--surface-elevated, rgba(38, 38, 36, 0.92));
  border-color: var(--border-color, rgba(255, 255, 255, 0.14));
  color: var(--text-main, #F5F4F0);
}

html.dark .mc-preview-trigger:hover,
html[data-color-mode="dark"] .mc-preview-trigger:hover {
  background: var(--surface-hover, rgba(54, 54, 51, 0.96));
  border-color: var(--border-strong, rgba(255, 255, 255, 0.24));
  color: var(--text-main, #FFFFFF);
}

html.dark .mc-card-footer,
html[data-color-mode="dark"] .mc-card-footer {
  background: var(--bg-card, #2A2A28);
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .mc-card-action:hover,
html[data-color-mode="dark"] .mc-card-action:hover,
html.dark .mc-card-action.is-copied,
html[data-color-mode="dark"] .mc-card-action.is-copied {
  background: var(--surface-hover, rgba(255, 255, 255, 0.08));
  border-color: var(--border-strong, rgba(255, 255, 255, 0.14));
  color: var(--text-main, #F5F4F0);
}

html.dark .mc-preview-modal,
html[data-color-mode="dark"] .mc-preview-modal {
  background: var(--bg-app, #20201E);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  color: var(--text-main, #F5F4F0);
}

html.dark .mc-preview-modal-header,
html[data-color-mode="dark"] .mc-preview-modal-header,
html.dark .mc-preview-modal-footer,
html[data-color-mode="dark"] .mc-preview-modal-footer {
  background: var(--bg-toolbar, #242422);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .mc-preview-modal-content,
html[data-color-mode="dark"] .mc-preview-modal-content {
  background: var(--bg-app, #20201E);
}

html.dark .mc-preview-modal-render,
html[data-color-mode="dark"] .mc-preview-modal-render {
  background: var(--bg-preview, #191919);
  color: var(--text-main, #E7E5E0);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.1));
}

html.dark .mc-modal-secondary,
html[data-color-mode="dark"] .mc-modal-secondary {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
}

html.dark .mc-modal-secondary:hover,
html[data-color-mode="dark"] .mc-modal-secondary:hover {
  background: var(--tile-hover-bg);
  box-shadow: var(--tile-hover-shadow);
  color: #FFFFFF;
}

html.dark .mc-modal-primary,
html[data-color-mode="dark"] .mc-modal-primary {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

html.dark .mc-modal-primary:hover,
html[data-color-mode="dark"] .mc-modal-primary:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
  color: var(--btn-primary-text);
}

/* ============================================================================
   Unified Ceramic Micro-Bevel & Soft Layered Elevation (Synced with Launchpad)
   ============================================================================ */
.mc-card {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.94) 0%, rgba(246, 249, 253, 0.84) 100%);
  border: 1px solid rgba(255, 255, 255, 0.95);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(15, 23, 42, 0.03),
    0 6px 18px -7px rgba(15, 23, 42, 0.09),
    0 0 0 1px rgba(15, 23, 42, 0.055);
  transition: background 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
}

.mc-card:hover {
  transform: none;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.99) 0%, rgba(244, 248, 253, 0.92) 100%);
  border-color: rgba(255, 255, 255, 1);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(15, 23, 42, 0.035),
    0 12px 26px -9px rgba(15, 23, 42, 0.135),
    0 0 0 1px rgba(15, 23, 42, 0.08);
}

.mc-card-footer {
  background: linear-gradient(180deg, rgba(252, 253, 255, 0.86) 0%, rgba(246, 249, 253, 0.92) 100%);
  border-top: 1px solid rgba(15, 23, 42, 0.055);
}

.mc-search-box input {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 250, 253, 0.90) 100%);
  border: 1px solid rgba(255, 255, 255, 0.92);
  box-shadow:
    inset 0 1px 2px rgba(15, 23, 42, 0.035),
    0 1px 3px rgba(15, 23, 42, 0.045),
    0 0 0 1px rgba(15, 23, 42, 0.07);
}

.mc-search-box input:focus {
  background: #ffffff;
  border-color: rgba(15, 23, 42, 0.28);
  box-shadow:
    0 3px 10px -3px rgba(15, 23, 42, 0.10),
    0 0 0 2px rgba(15, 23, 42, 0.065);
}

.mc-preview-trigger {
  background: var(--tile-bg);
  border: none;
  border-radius: 7px;
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
  transition: background-color 160ms ease, box-shadow 160ms ease, color 160ms ease, opacity 160ms ease;
}

.mc-preview-trigger:hover {
  background: var(--tile-hover-bg);
  color: var(--text-main);
  box-shadow: var(--tile-hover-shadow);
}

.mc-card-action:hover,
.mc-card-action.is-copied {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, rgba(243, 246, 251, 0.86) 100%);
  border-color: rgba(255, 255, 255, 0.96);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 7px -2px rgba(15, 23, 42, 0.09),
    0 0 0 1px rgba(15, 23, 42, 0.065);
}

.mc-preview-modal {
  border: 1px solid rgba(255, 255, 255, 0.94);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 24px 60px -18px rgba(15, 23, 42, 0.24),
    0 0 0 1px rgba(15, 23, 42, 0.065);
}

html.dark .mc-card,
html[data-color-mode="dark"] .mc-card {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.065) 0%, rgba(255, 255, 255, 0.03) 100%);
  border-color: var(--border-color, rgba(255, 255, 255, 0.11));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.09),
    0 10px 24px -10px rgba(0, 0, 0, 0.48),
    0 0 0 1px rgba(0, 0, 0, 0.25);
}

html.dark .mc-card:hover,
html[data-color-mode="dark"] .mc-card:hover {
  transform: none;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.095) 0%, rgba(255, 255, 255, 0.045) 100%);
  border-color: var(--border-strong, rgba(255, 255, 255, 0.18));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 14px 32px -10px rgba(0, 0, 0, 0.58),
    0 0 0 1px rgba(0, 0, 0, 0.30);
}

html.dark .mc-card-footer,
html[data-color-mode="dark"] .mc-card-footer {
  background: var(--surface-base, rgba(255, 255, 255, 0.025));
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .mc-preview-trigger,
html[data-color-mode="dark"] .mc-preview-trigger {
  background: var(--tile-bg);
  color: var(--tile-text, var(--text-main));
  box-shadow: var(--tile-shadow);
}

html.dark .mc-card-action:hover,
html[data-color-mode="dark"] .mc-card-action:hover,
html.dark .mc-card-action.is-copied,
html[data-color-mode="dark"] .mc-card-action.is-copied {
  background: var(--surface-hover, rgba(255, 255, 255, 0.11));
  border-color: var(--border-strong, rgba(255, 255, 255, 0.16));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10);
}

html.dark .mc-preview-modal,
html[data-color-mode="dark"] .mc-preview-modal {
  border-color: var(--border-color, rgba(255, 255, 255, 0.13));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.09),
    0 28px 64px -18px rgba(0, 0, 0, 0.65);
}
</style>

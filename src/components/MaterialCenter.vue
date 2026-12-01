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
  Heading,
  Quote,
  AlertCircle,
  Minus,
  ListOrdered,
  UserCheck,
  LayoutGrid,
  Palette,
  Code,
  Table,
  Underline,
  RotateCcw,
  Eye,
  Sparkles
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
import { logger } from '../utils/logger.js';

const emit = defineEmits(['back-to-editor', 'insert-material', 'apply-background']);

const searchQuery = ref('');
const activeCategory = ref('all');
const activeStyle = ref('all');
const copiedId = ref(null);
const selectedPreview = ref(null);

const categoryIcons = {
  all: Boxes,
  backgrounds: LayoutGrid,
  headings: Heading,
  quotes: Quote,
  callouts: AlertCircle,
  lists: ListOrdered,
  tech_cards: Code,
  tables: Table,
  underlines: Underline,
  dividers: Minus,
  header_widgets: Sparkles,
  footer_widgets: UserCheck
};

const filteredMaterials = computed(() => {
  return materials.filter(m => {
    const matchesCat = activeCategory.value === 'all' || m.category === activeCategory.value;
    const matchesStyle = activeStyle.value === 'all' || m.styleCategory === activeStyle.value;
    const q = searchQuery.value.trim().toLowerCase();
    const matchesQuery = !q ||
      (m.title && m.title.toLowerCase().includes(q)) ||
      (m.tag && m.tag.toLowerCase().includes(q)) ||
      (m.description && m.description.toLowerCase().includes(q)) ||
      (m.tags && m.tags.some(t => t.toLowerCase().includes(q)));
    return matchesCat && matchesStyle && matchesQuery;
  });
});

const isFiltered = computed(() => {
  return activeCategory.value !== 'all' || activeStyle.value !== 'all' || !!searchQuery.value.trim();
});

// ── 分批渲染：一次只画前 20 张卡片，滑到底再加载 20 张 ──
// 111 个素材全量渲染时，每张卡片都要过一遍 DOMPurify 消毒再排版，
// 主线程一次扛不住，手机上点进来就卡。先画 20 张，剩下的随滚动补。
const PAGE_SIZE = 20;
const visibleCount = ref(PAGE_SIZE);
const visibleMaterials = computed(() => filteredMaterials.value.slice(0, visibleCount.value));

// 预览 HTML 消毒结果缓存：素材是静态列表，消毒一次就够了，
// 之后每次渲染直接取缓存，不用重复跑 DOMPurify。
const sanitizedHtmlCache = new Map();
function getSanitizedHtml(mat) {
  let html = sanitizedHtmlCache.get(mat.id);
  if (html === undefined) {
    html = sanitizeWeChatHtml(mat.html);
    sanitizedHtmlCache.set(mat.id, html);
  }
  return html;
}

// 换分类 / 换风格 / 改搜索时回到第一批。
watch(filteredMaterials, () => {
  visibleCount.value = PAGE_SIZE;
});

// 滑到底自动加载下一批：哨兵元素进入视口（提前 200px）就补 20 张。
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
onMounted(setupLoadMoreObserver);
onUnmounted(() => {
  if (loadMoreObserver) loadMoreObserver.disconnect();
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
    <!-- Ambient subtle space light -->
    <div class="mc-glow mc-glow-a"></div>
    <div class="mc-glow mc-glow-b"></div>

    <!-- Header：克制编辑台式顶栏（与主题画廊统一） -->
    <header class="mc-header">
      <div class="mc-header-main">
        <button class="mc-back-btn" @click="emit('back-to-editor')">
          <ArrowLeft size="14" />
          <span>返回编辑器</span>
        </button>
        <div class="mc-title-group">
          <h1 class="mc-title">素材中心</h1>
          <span class="mc-count">{{ filteredMaterials.length }} 个组件</span>
        </div>
        <p class="mc-desc">精选排版组件，点击预览或直接插入到当前文章。</p>
      </div>

      <div class="mc-search-box">
        <Search size="14" class="mc-search-icon" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索素材名称或标签"
        />
        <button v-if="searchQuery" class="mc-clear-btn" @click="searchQuery = ''">
          <X size="13" />
        </button>
      </div>
    </header>

    <!-- Content Workspace -->
    <main class="mc-content">
      <!-- Filter Control Section -->
      <div class="mc-filter-panel">
        <!-- Element Type Filter Row -->
        <div class="mc-filter-row">
          <span class="mc-filter-label">素材类型</span>
          <nav class="mc-tabs">
            <button
              v-for="cat in materialCategories"
              :key="cat.id"
              class="mc-tab"
              :class="{ 'is-active': activeCategory === cat.id }"
              @click="activeCategory = cat.id; soundEngine.playClick();"
            >
              <component :is="categoryIcons[cat.id] || Boxes" size="12" />
              <span>{{ cat.name }}</span>
            </button>
          </nav>
        </div>

        <!-- Style Filter Row -->
        <div class="mc-filter-row">
          <span class="mc-filter-label">视觉风格</span>
          <nav class="mc-tabs style-tabs">
            <button
              v-for="st in styleCategories"
              :key="st.id"
              class="mc-tab style-tab"
              :class="{ 'is-active': activeStyle === st.id }"
              @click="activeStyle = st.id; soundEngine.playClick();"
            >
              <span>{{ st.name }}</span>
            </button>
          </nav>
        </div>

        <!-- Active Filter Indicator Bar -->
        <div v-if="isFiltered" class="mc-active-filters">
          <span class="mc-filter-summary">
            <span>当前筛选：</span>
            <span v-if="activeCategory !== 'all'" class="mc-filter-chip">
              类型: {{ materialCategories.find(c => c.id === activeCategory)?.name }}
              <X size="10" @click="activeCategory = 'all'" />
            </span>
            <span v-if="activeStyle !== 'all'" class="mc-filter-chip">
              风格: {{ styleCategories.find(s => s.id === activeStyle)?.name }}
              <X size="10" @click="activeStyle = 'all'" />
            </span>
            <span v-if="searchQuery.trim()" class="mc-filter-chip">
              搜索: "{{ searchQuery }}"
              <X size="10" @click="searchQuery = ''" />
            </span>
          </span>
          <button class="mc-reset-btn" @click="resetFilters">
            <RotateCcw size="11" />
            <span>重置筛选</span>
          </button>
        </div>
      </div>

      <!-- Materials Grid -->
      <div class="mc-grid">
        <div
          v-for="(mat, matIndex) in visibleMaterials"
          :key="mat.id"
          class="mc-card nx-stagger-item"
          :style="{ '--nx-i': matIndex }"
        >
          <!-- Live render is also the entry point to a larger preview. -->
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
              <Eye size="13" />
              <span>预览</span>
            </span>
          </div>

          <!-- One quiet metadata line replaces the stack of badges. -->
          <div class="mc-card-footer">
            <div class="mc-card-meta">
              <h4 class="mc-card-title" :data-tooltip="mat.title" data-tooltip-truncated="true">{{ mat.title }}</h4>
              <p class="mc-card-kind">
                <span>{{ categoryNameMap[mat.category] || mat.category }}</span>
                <span v-if="styleCategoryMap[mat.styleCategory]">· {{ styleCategoryMap[mat.styleCategory].name }}</span>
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
                :aria-label="copiedId === mat.id ? '已复制素材' : '复制素材 HTML'"
                :title="copiedId === mat.id ? '已复制' : '复制 HTML'"
                @click="handleCopy(mat)"
              >
                <Check v-if="copiedId === mat.id" size="14" class="nx-check-pop" />
                <Copy v-else size="14" />
              </button>
            </div>
          </div>
        </div>

        <div v-if="filteredMaterials.length === 0" class="mc-empty">
          <Boxes size="36" class="mc-empty-icon" />
          <p>暂无找到匹配的排版素材</p>
          <button class="mc-empty-reset-btn" @click="resetFilters">
            <RotateCcw size="13" />
            <span>清空筛选条件</span>
          </button>
        </div>

        <!-- 分批加载哨兵：滑到底自动补 20 张，并显示已加载进度 -->
        <div
          v-if="visibleMaterials.length < filteredMaterials.length"
          ref="loadMoreSentinel"
          class="mc-load-more"
        >
          <span>已显示 {{ visibleMaterials.length }} / {{ filteredMaterials.length }} 个素材，继续下滑加载更多</span>
        </div>
      </div>
    </main>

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
                <span v-if="styleCategoryMap[selectedPreview.styleCategory]">· {{ styleCategoryMap[selectedPreview.styleCategory].name }}</span>
              </p>
            </div>
            <button class="mc-preview-modal-close" aria-label="关闭预览" @click="closePreview">
              <X size="17" />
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
  background: var(--bg-app, #f8fafc);
  color: var(--text-main, #222222);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif);
  overflow: hidden;
}

/* Ambient subtle space light */
.mc-glow {
  display: none;
}

/* Header */
.mc-header {
  position: relative;
  z-index: 2;
  margin: 0;
  padding: 18px 24px 16px;
  background: linear-gradient(180deg, rgba(0, 200, 215, 0.055) 0%, rgba(255, 255, 255, 0.96) 100%);
  border-bottom: 1px solid var(--border-color, #E2E8F0);
  border-radius: 0;
  box-shadow: none;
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
  gap: 5px;
  min-width: 0;
}

.mc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 1.75rem;
  padding: 0 0.5rem 0 0;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: color var(--motion-fast) var(--ease-out);
  user-select: none;
}

.mc-back-btn:hover {
  background: transparent;
  color: var(--text-main, #0F172A);
}

.mc-title-group {
  display: flex;
  align-items: baseline;
  gap: 0.625rem;
}

.mc-title {
  font-family: var(--font-heading, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif);
  font-size: 1.45rem;
  font-weight: 700;
  color: var(--text-main, #0F172A);
  margin: 0;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.mc-desc {
  margin: 0;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.45;
}

.mc-count {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted, #64748B);
  background: transparent;
  padding: 0;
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
  color: #94A3B8;
  pointer-events: none;
  transition: color 0.2s ease;
}

.mc-search-box input {
  width: 100%;
  height: 100%;
  padding: 0 1.875rem 0 2rem;
  border-radius: 9px;
  border: 1px solid #E2E8F0;
  background: #FFFFFF;
  color: var(--text-main, #0F172A);
  font-size: 0.78125rem;
  font-weight: 500;
  outline: none;
  transition: background var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), box-shadow var(--motion-base) var(--ease-out);
}

.mc-search-box input::placeholder {
  color: #94A3B8;
}

.mc-search-box input:focus {
  border-color: rgba(0, 184, 201, 0.55);
  background: #ffffff;
  box-shadow: 0 0 0 3px rgba(0, 184, 201, 0.12);
}

.mc-clear-btn {
  position: absolute;
  right: 0.5rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 50%;
  background: #E2E8F0;
  border: none;
  color: #64748B;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
}

.mc-clear-btn:hover {
  background: #CBD5E1;
  color: #0F172A;
}

/* Content Area */
.mc-content {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  padding: 1.125rem 1.5rem 2.5rem;
}

.mc-content::-webkit-scrollbar {
  width: 0.25rem;
}

.mc-content::-webkit-scrollbar-thumb {
  background: rgba(15, 23, 42, 0.14);
  border-radius: 0.25rem;
}

/* Filter Control Panel */
.mc-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin-bottom: 1.25rem;
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: 0;
}

.mc-filter-row {
  display: flex;
  align-items: center;
  gap: 1rem;
  overflow-x: auto;
  min-width: 0;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.mc-filter-row + .mc-filter-row {
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid #E2E8F0;
}

.mc-filter-row::-webkit-scrollbar {
  display: none;
}

.mc-filter-label {
  display: inline-flex;
  align-items: center;
  gap: 0;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted, #64748B);
  min-width: 4rem;
  flex-shrink: 0;
  user-select: none;
}

/* Category Tabs */
.mc-tabs {
  display: flex;
  align-items: center;
  gap: 0.4375rem;
  padding: 0;
  background: transparent;
  border-radius: 0;
  width: auto;
  max-width: calc(100% - 5rem);
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.mc-tabs::-webkit-scrollbar {
  display: none;
}

.mc-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 1.9375rem;
  padding: 0 0.875rem;
  border-radius: 9999px;
  border: 1px solid transparent;
  background: #F1F5F9;
  color: #475569;
  font-size: 0.78125rem;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out);
  white-space: nowrap;
  user-select: none;
}

.mc-tab:hover {
  color: #0F172A;
  background: #E2E8F0;
}

.mc-tab.is-active {
  background: var(--brand-primary, #00B8C9);
  color: #FFFFFF;
  box-shadow: 0 1px 3px rgba(0, 184, 201, 0.25);
  font-weight: 600;
}

.mc-tab-emoji {
  font-size: 0.8125rem;
  line-height: 1;
}

/* Active Filter Summary Bar */
.mc-active-filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 0.5rem;
  border-top: 1px dashed #EDEDED;
  font-size: 0.75rem;
}

.mc-filter-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.375rem;
  color: #71717A;
  font-size: 0.6875rem;
}

.mc-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: #F4F4F5;
  color: #18181B;
  border: 1px solid #E4E4E7;
  padding: 0.125rem 0.4375rem;
  border-radius: 4px;
  font-weight: 500;
}

.mc-filter-chip svg {
  cursor: pointer;
  opacity: 0.6;
  transition: opacity 0.15s;
}

.mc-filter-chip svg:hover {
  opacity: 1;
  color: #ef4444;
}

.mc-reset-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: transparent;
  border: 1px solid #E4E4E7;
  color: #71717A;
  font-size: 0.6875rem;
  font-weight: 600;
  padding: 0.1875rem 0.5rem;
  border-radius: 4px;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
}

.mc-reset-btn:hover {
  background: #FEE2E2;
  color: #B91C1C;
  border-color: #FCA5A5;
}

/* Grid */
.mc-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.375rem;
}

/* Compact cards：圆角按 CapCut 模板卡实测约 10–12px，边框放淡。 */
.mc-card {
  position: relative;
  background: #ffffff;
  border: 1px solid #E2E8F0;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  cursor: default;
  transition: border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out);
}

.mc-card:hover {
  border-color: rgba(0, 184, 201, 0.38);
  transform: translateY(-2px);
  box-shadow: 0 10px 24px -8px rgba(15, 23, 42, 0.1);
}

.mc-card:focus-within {
  border-color: var(--brand-primary);
  outline: 2px solid var(--brand-primary-subtle);
  outline-offset: 1px;
}

/* Live preview */
.mc-card-preview {
  position: relative;
  flex: 0 0 11rem;
  width: 100%;
  height: 11rem;
  padding: 0;
  box-sizing: border-box;
  background: #ffffff;
  overflow: hidden;
  cursor: zoom-in;
  outline: none;
}

.mc-card-preview::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  background: rgba(15, 23, 42, 0.5);
  opacity: 0;
  transition: opacity 0.16s ease;
  pointer-events: none;
}

.mc-card-preview:focus-visible {
  box-shadow: inset 0 0 0 2px #75a7dc;
}

.mc-preview-trigger {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 2.25rem;
  padding: 0 0.875rem;
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 5px;
  background: #ffffff;
  color: #1e293b;
  font-size: 0.75rem;
  font-weight: 600;
  opacity: 0;
  transform: translate(-50%, calc(-50% + 4px));
  transition: opacity 0.16s ease, transform 0.16s ease, background 0.15s ease;
  pointer-events: none;
}

.mc-card-preview:hover::before,
.mc-card-preview:focus-visible::before {
  opacity: 1;
}

.mc-card-preview:hover .mc-preview-trigger,
.mc-card-preview:focus-visible .mc-preview-trigger {
  opacity: 1;
  transform: translate(-50%, -50%);
}

.mc-preview-trigger:hover {
  background: #f1f6fc;
}

.mc-render-paper {
  position: relative;
  z-index: 0;
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0.75rem 0.875rem;
  border: 1px solid #E2E8F0;
  border-radius: 6px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  overflow: hidden;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  isolation: isolate;
}

.mc-render-paper.is-centered {
  justify-content: center;
}

.mc-render-paper.is-inline {
  align-items: center;
  text-align: center;
}

.mc-render-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 0.75rem 0.875rem;
  box-sizing: border-box;
  background: var(--bg-app, #F8FAFC);
}

.mc-render-paper :deep([data-material="true"]) {
  flex: 0 0 auto;
  max-width: 100%;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  box-sizing: border-box;
  overflow: hidden !important;
}

.mc-render-paper::after {
  content: '';
  position: absolute;
  z-index: 1;
  inset: auto 0 0;
  height: 1rem;
  pointer-events: none;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0), #ffffff 85%);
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

/* Title and actions share one footer row. */
.mc-card-footer {
  min-height: 3.75rem;
  padding: 0.5625rem 0.625rem 0.5625rem 0.75rem;
  background: #ffffff;
  border-top: 1px solid #EEF2F6;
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
  font-weight: 600;
  color: var(--text-main, #0F172A);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-card-kind {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin: 0.1875rem 0 0;
  font-size: 0.6875rem;
  color: var(--text-muted, #64748B);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-card-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.1875rem;
}

.mc-card-action:active {
  transform: scale(.9);
}

.mc-card-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}

.mc-card-action:hover,
.mc-card-action:focus-visible {
  color: var(--text-main, #0F172A);
  background: #F1F5F9;
  border-color: #E2E8F0;
  outline: none;
}

.mc-preview-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(15, 23, 42, 0.44);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.mc-preview-modal {
  width: min(40rem, 100%);
  max-height: min(44rem, calc(100vh - 3rem));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--glass-modal-border);
  border-radius: 16px;
  background: var(--glass-modal-bg);
  backdrop-filter: var(--glass-modal-blur);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  color: var(--text-main, #1e293b);
  box-shadow: var(--glass-modal-shadow);
}

.mc-preview-modal.is-wide {
  width: min(58rem, 100%);
}

.mc-preview-modal.is-compact {
  width: min(34rem, 100%);
}

.mc-preview-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1rem 0.875rem 1.25rem;
  border-bottom: 1px solid #e8edf3;
}

.mc-preview-modal-heading {
  min-width: 0;
}

.mc-preview-modal-heading h2 {
  margin: 0;
  overflow: hidden;
  color: #1e293b;
  font-size: 0.9375rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mc-preview-modal-heading p {
  margin: 0.25rem 0 0;
  color: #718096;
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
  border-radius: 4px;
  background: transparent;
  color: #718096;
  cursor: pointer;
}

.mc-preview-modal-close:hover {
  background: #f3f6f9;
  color: #334155;
}

.mc-preview-modal-content {
  flex: 0 1 auto;
  min-height: 0;
  max-height: min(66vh, 36rem);
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
  background: #f5f7fa;
}

.mc-preview-modal-render {
  width: 100%;
  min-height: 9rem;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  padding: 1.25rem;
  background: #ffffff;
  border: 1px solid #e4e9ef;
  border-radius: 4px;
  box-sizing: border-box;
}

.mc-preview-modal-render.is-inline {
  align-items: center;
  text-align: center;
}

.mc-preview-modal.is-compact .mc-preview-modal-content {
  padding: 1.25rem 1.5rem;
  background: #ffffff;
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
  padding: 0.75rem 1rem;
  border-top: 1px solid #e8edf3;
  background: #ffffff;
}

.mc-modal-primary,
.mc-modal-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-height: 2.125rem;
  padding: 0 0.75rem;
  border: 1px solid #dce3ec;
  border-radius: 4px;
  font-family: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.mc-modal-secondary {
  background: rgba(255, 255, 255, 0.78);
  color: #475569;
  border-radius: 8px;
}

.mc-modal-secondary:hover,
.mc-modal-secondary.is-copied {
  background: var(--brand-primary-subtle);
  border-color: var(--brand-primary-border);
  color: var(--brand-primary-hover);
}

.mc-modal-primary {
  border-color: var(--btn-primary-border);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
  border-radius: 8px;
}

.mc-modal-primary:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.mc-empty {
  grid-column: 1 / -1;
  padding: 3.75rem 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted, #71717A);
  font-size: 0.8125rem;
}

/* 分批加载哨兵：占满网格一行，显示已加载进度 */
.mc-load-more {
  grid-column: 1 / -1;
  padding: 1rem 0 0.5rem;
  display: flex;
  justify-content: center;
  color: var(--text-muted, #71717A);
  font-size: 0.75rem;
}

.mc-empty-icon {
  margin-bottom: 0.625rem;
  opacity: 0.4;
}

.mc-empty-reset-btn {
  margin-top: 0.75rem;
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.875rem;
  border-radius: 6px;
  border: 1px solid #EDEDED;
  background: #ffffff;
  color: #18181B;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out), transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
}

.mc-empty-reset-btn:hover {
  background: #F4F4F5;
}

@media (max-width: 760px) {
  .mc-header {
    height: auto;
    min-height: 3.5rem;
    padding: 0.625rem 0.875rem;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .mc-search-box {
    width: 100%;
    height: 2.25rem;
  }

  .mc-content {
    padding: 0.875rem 0.875rem 2rem;
  }

  .mc-filter-row {
    gap: 0.5rem;
  }

  .mc-filter-label {
    min-width: 3.5rem;
  }

  .mc-tabs {
    max-width: calc(100% - 4rem);
  }
}

@media (max-width: 1440px) {
  .mc-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1080px) {
  .mc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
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

  .mc-preview-modal.is-compact .mc-preview-modal-content {
    padding: 1rem;
  }

  .mc-preview-modal-render {
    padding: 1rem;
  }
}

@media (hover: none) {
  .mc-card-preview::before {
    display: none;
  }

  .mc-preview-trigger {
    top: 0.625rem;
    left: auto;
    right: 0.625rem;
    min-height: 1.75rem;
    padding: 0 0.5625rem;
    opacity: 1;
    transform: none;
  }
}

/* ── Dark Mode ── */
html.dark .mc-root,
html[data-color-mode="dark"] .mc-root {
  background: var(--bg-app, #0F1117);
  color: var(--text-main, #F1F5F9);
}

html.dark .mc-header,
html[data-color-mode="dark"] .mc-header {
  background: linear-gradient(180deg, rgba(31, 209, 224, 0.06) 0%, rgba(20, 23, 31, 0.96) 100%);
  border-bottom-color: rgba(255, 255, 255, 0.08);
  box-shadow: none;
}

html.dark .mc-filter-panel,
html[data-color-mode="dark"] .mc-filter-panel {
  background: transparent;
  border-color: transparent;
}

html.dark .mc-filter-label,
html[data-color-mode="dark"] .mc-filter-label {
  color: #94A3B8;
}

html.dark .mc-title,
html[data-color-mode="dark"] .mc-title {
  color: #F1F5F9;
}

html.dark .mc-back-btn,
html[data-color-mode="dark"] .mc-back-btn {
  background: transparent;
  border-color: transparent;
  color: #94A3B8;
}

html.dark .mc-back-btn:hover,
html[data-color-mode="dark"] .mc-back-btn:hover {
  background: transparent;
  color: #F1F5F9;
}

html.dark .mc-search-box input,
html[data-color-mode="dark"] .mc-search-box input {
  background: #1B202B;
  border-color: rgba(255, 255, 255, 0.1);
  color: #F1F5F9;
}

html.dark .mc-search-box input:focus,
html[data-color-mode="dark"] .mc-search-box input:focus {
  background: #222736;
  border-color: rgba(31, 209, 224, 0.5);
  box-shadow: 0 0 0 3px rgba(31, 209, 224, 0.14);
}

html.dark .mc-count,
html[data-color-mode="dark"] .mc-count {
  color: #94A3B8;
}

html.dark .mc-filter-row + .mc-filter-row,
html[data-color-mode="dark"] .mc-filter-row + .mc-filter-row {
  border-top-color: rgba(255, 255, 255, 0.07);
}

html.dark .mc-tabs,
html[data-color-mode="dark"] .mc-tabs {
  background: transparent;
  border-color: transparent;
}

html.dark .mc-desc,
html[data-color-mode="dark"] .mc-desc {
  color: #94A3B8;
}

html.dark .mc-tab,
html[data-color-mode="dark"] .mc-tab {
  background: rgba(255, 255, 255, 0.06);
  color: #94A3B8;
}

html.dark .mc-tab:hover,
html[data-color-mode="dark"] .mc-tab:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #F1F5F9;
}

html.dark .mc-tab.is-active,
html[data-color-mode="dark"] .mc-tab.is-active {
  background: var(--brand-primary, #1FD1E0);
  color: #062228;
  box-shadow: none;
}

html.dark .mc-card,
html[data-color-mode="dark"] .mc-card {
  background: #161A23;
  border-color: rgba(255, 255, 255, 0.08);
}

html.dark .mc-card:hover,
html[data-color-mode="dark"] .mc-card:hover {
  border-color: rgba(31, 209, 224, 0.35);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.42);
}

html.dark .mc-card-footer,
html[data-color-mode="dark"] .mc-card-footer {
  background: #161A23;
  border-top-color: rgba(255, 255, 255, 0.07);
}

html.dark .mc-card-title,
html[data-color-mode="dark"] .mc-card-title {
  color: #F1F5F9;
}

html.dark .mc-card-kind,
html[data-color-mode="dark"] .mc-card-kind {
  color: #94A3B8;
}

html.dark .mc-card-preview,
html[data-color-mode="dark"] .mc-card-preview {
  background: #12151C;
}

html.dark .mc-render-stage,
html[data-color-mode="dark"] .mc-render-stage {
  background: #12151C;
  padding: 0.75rem;
}

html.dark .mc-render-paper,
html[data-color-mode="dark"] .mc-render-paper {
  background: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
}

html.dark .mc-preview-trigger,
html[data-color-mode="dark"] .mc-preview-trigger {
  background: rgba(20, 23, 31, 0.94);
  border-color: rgba(255, 255, 255, 0.2);
  color: #F1F5F9;
  backdrop-filter: blur(10px);
}

html.dark .mc-card-action,
html[data-color-mode="dark"] .mc-card-action {
  color: #94A3B8;
}

html.dark .mc-card-action:hover,
html[data-color-mode="dark"] .mc-card-action:hover {
  background: rgba(255, 255, 255, 0.09);
  border-color: rgba(255, 255, 255, 0.14);
  color: #F1F5F9;
}

html.dark .mc-preview-modal,
html[data-color-mode="dark"] .mc-preview-modal {
  background: var(--glass-modal-bg);
  border-color: var(--glass-modal-border);
  box-shadow: var(--glass-modal-shadow);
  color: #F1F5F9;
}

html.dark .mc-preview-modal-header,
html[data-color-mode="dark"] .mc-preview-modal-header,
html.dark .mc-preview-modal-footer,
html[data-color-mode="dark"] .mc-preview-modal-footer {
  border-color: rgba(255, 255, 255, 0.08);
  background: transparent;
}

html.dark .mc-preview-modal-heading h2,
html[data-color-mode="dark"] .mc-preview-modal-heading h2 {
  color: #F1F5F9;
}

html.dark .mc-preview-modal-heading p,
html[data-color-mode="dark"] .mc-preview-modal-heading p {
  color: #94A3B8;
}

html.dark .mc-preview-modal-content,
html[data-color-mode="dark"] .mc-preview-modal-content {
  background: rgba(15, 17, 23, 0.78);
}

html.dark .mc-preview-modal-render,
html[data-color-mode="dark"] .mc-preview-modal-render {
  background: #ffffff;
  border-color: rgba(255, 255, 255, 0.12);
  border-radius: 10px;
}

html.dark .mc-modal-secondary,
html[data-color-mode="dark"] .mc-modal-secondary {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.12);
  color: #CBD5E1;
}

html.dark .mc-modal-secondary:hover,
html[data-color-mode="dark"] .mc-modal-secondary:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.2);
  color: #F1F5F9;
}
</style>

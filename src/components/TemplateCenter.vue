<script setup>
import { ref, computed, watch } from 'vue';
import {
  Search,
  Check,
  X,
  ArrowLeft,
  Smartphone,
  Monitor,
  FilePlus2,
  FileInput,
  Copy
} from '@lucide/vue';
import {
  ARTICLE_TEMPLATE_CATEGORIES,
  articleTemplates,
  filterArticleTemplates,
  getArticleTemplateCategoryCounts
} from '../utils/articleTemplates';
import { themes, getThemeSavedStyles } from '../utils/themePresets';
import { writeTextToClipboard } from '../utils/clipboard';
import { soundEngine } from '../utils/synthAudio';
import ArticlePreview from './ArticlePreview.vue';

const props = defineProps({
  currentTheme: {
    type: String,
    default: 'raw-markdown'
  },
  currentCustomStyles: {
    type: Object,
    default: () => ({})
  }
});

const emit = defineEmits(['create-from-template', 'fill-from-template', 'back-to-editor']);

const activeCategory = ref('all');
const searchQuery = ref('');
const selectedTemplate = ref(articleTemplates[0] || null);
const isWeChatMode = ref(false);
const copiedId = ref('');
let copyTimer = null;

// Preview theme mode: 'current' (follows editor), 'recommended' (template suggestion), or explicit themeId
const previewThemeMode = ref('current');

const categoryCounts = computed(() => getArticleTemplateCategoryCounts(articleTemplates));

const filteredTemplates = computed(() =>
  filterArticleTemplates(articleTemplates, {
    category: activeCategory.value,
    query: searchQuery.value
  })
);

watch(
  filteredTemplates,
  (list) => {
    if (!list.length) {
      selectedTemplate.value = null;
      return;
    }
    const stillVisible = list.some((t) => selectedTemplate.value && t.id === selectedTemplate.value.id);
    if (!selectedTemplate.value || !stillVisible) {
      selectedTemplate.value = list[0];
    }
  },
  { immediate: true }
);

const themeNameMap = computed(() => {
  const map = {};
  for (const t of themes) {
    if (t && t.id) map[t.id] = t.name;
  }
  return map;
});

const previewThemeId = computed(() => {
  if (previewThemeMode.value === 'current') {
    return props.currentTheme || 'raw-markdown';
  }
  if (previewThemeMode.value === 'recommended') {
    return selectedTemplate.value?.recommendedThemeId || props.currentTheme || 'raw-markdown';
  }
  return previewThemeMode.value || props.currentTheme || 'raw-markdown';
});

const previewCustomStyles = computed(() => {
  const themeId = previewThemeId.value;
  if (
    themeId === props.currentTheme &&
    props.currentCustomStyles &&
    Object.keys(props.currentCustomStyles).length > 0
  ) {
    return props.currentCustomStyles;
  }
  return getThemeSavedStyles(themeId);
});

const recommendedThemeName = computed(() => {
  const recId = selectedTemplate.value?.recommendedThemeId;
  return (recId && themeNameMap.value[recId]) || '默认主题';
});

const currentThemeName = computed(() => {
  return themeNameMap.value[props.currentTheme] || '当前主题';
});

function handleSelectTemplate(tpl) {
  soundEngine.playClick();
  selectedTemplate.value = tpl;
}

function handleCreateNew() {
  if (!selectedTemplate.value) return;
  soundEngine.playChime();
  emit('create-from-template', {
    id: selectedTemplate.value.id,
    title: selectedTemplate.value.title,
    content: selectedTemplate.value.content,
    themeId: previewThemeId.value
  });
}

function handleFillCurrent() {
  if (!selectedTemplate.value) return;
  soundEngine.playClick();
  emit('fill-from-template', {
    id: selectedTemplate.value.id,
    title: selectedTemplate.value.title,
    content: selectedTemplate.value.content
  });
}

async function handleCopyMarkdown() {
  if (!selectedTemplate.value) return;
  try {
    await writeTextToClipboard(selectedTemplate.value.content);
    soundEngine.playChime();
    copiedId.value = selectedTemplate.value.id;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedId.value = '';
    }, 1600);
  } catch {
    // Clipboard errors are silent here; user still has direct create/fill actions
  }
}
</script>

<template>
  <div class="tc-root">
    <!-- Top Header: Archival Editorial Desk -->
    <header class="tc-header">
      <div class="tc-header-main">
        <button type="button" class="tc-back-btn" @click="emit('back-to-editor')">
          <ArrowLeft size="14" />
          <span>返回编辑器</span>
        </button>
        <div class="tc-title-group">
          <h1 class="tc-title">模板中心</h1>
          <span class="tc-count">{{ filteredTemplates.length }} 套文章骨架</span>
        </div>
        <p class="tc-desc">按写作场景选用成熟文章结构骨架，一键新建文档或填入当前草稿，与排版主题自由搭配。</p>
      </div>

      <div class="tc-search-box">
        <Search size="14" class="tc-search-icon" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="搜索模板、场景或章节..."
        />
        <button v-if="searchQuery" type="button" class="tc-clear-btn" aria-label="清空搜索" @click="searchQuery = ''">
          <X size="13" />
        </button>
      </div>
    </header>

    <!-- Category Underline Filter Strip (Zero Pills) -->
    <nav class="tc-filter-bar" aria-label="文章模板分类">
      <span class="tc-filter-label">场景</span>
      <div class="tc-filter-tabs" role="tablist">
        <button
          v-for="cat in ARTICLE_TEMPLATE_CATEGORIES"
          :key="cat.id"
          type="button"
          role="tab"
          :aria-selected="activeCategory === cat.id"
          class="tc-filter-tab"
          :class="{ 'is-active': activeCategory === cat.id }"
          @click="activeCategory = cat.id; soundEngine.playClick()"
        >
          <span>{{ cat.name }}</span>
          <span class="tc-filter-count">{{ categoryCounts[cat.id] || 0 }}</span>
        </button>
      </div>
    </nav>

    <!-- Two-Pane Editorial Workspace -->
    <main class="tc-content">
      <!-- Left: Article Skeleton Index -->
      <aside class="tc-sidebar" aria-label="文章模板列表">
        <button
          v-for="tpl in filteredTemplates"
          :key="tpl.id"
          type="button"
          class="tc-tpl-item"
          :class="{ 'is-active': selectedTemplate && selectedTemplate.id === tpl.id }"
          @click="handleSelectTemplate(tpl)"
        >
          <div class="tc-tpl-meta">
            <span>{{ tpl.categoryLabel }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ tpl.wordHint }}</span>
          </div>
          <div class="tc-tpl-title">{{ tpl.title }}</div>
          <p class="tc-tpl-summary">{{ tpl.summary }}</p>
        </button>

        <div v-if="filteredTemplates.length === 0" class="tc-empty">
          <Search size="26" class="tc-empty-icon" />
          <p>暂无匹配的文章模板</p>
        </div>
      </aside>

      <!-- Right: Live Structural Document Preview -->
      <section class="tc-preview-pane">
        <template v-if="selectedTemplate">
          <div class="tc-preview-header">
            <div class="tc-preview-title-wrap">
              <span class="tc-preview-name">{{ selectedTemplate.title }}</span>
              <span class="tc-preview-sep" aria-hidden="true">/</span>
              <span class="tc-preview-meta">{{ selectedTemplate.categoryLabel }} · {{ selectedTemplate.wordHint }}</span>
            </div>

            <div class="tc-header-actions">
              <!-- Decoupled Preview Theme Selector -->
              <label class="tc-theme-select-wrap" title="切换预览使用的排版主题（与模板骨架自由组合）">
                <span class="tc-theme-select-label">预览主题</span>
                <select v-model="previewThemeMode" class="tc-theme-select" aria-label="切换预览主题">
                  <option value="current">跟随当前（{{ currentThemeName }}）</option>
                  <option value="recommended">推荐搭配（{{ recommendedThemeName }}）</option>
                  <optgroup label="切换其他内置主题试看">
                    <option v-for="t in themes" :key="t.id" :value="t.id">{{ t.name }}</option>
                  </optgroup>
                </select>
              </label>

              <!-- Desktop / Mobile Width Toggle -->
              <button
                type="button"
                class="tc-btn-icon"
                :class="{ 'is-active': isWeChatMode }"
                @click="isWeChatMode = !isWeChatMode"
                :title="isWeChatMode ? '切换到桌面预览' : '切换到手机预览'"
                :aria-label="isWeChatMode ? '切换到桌面预览' : '切换到手机预览'"
              >
                <Smartphone v-if="!isWeChatMode" size="15" />
                <Monitor v-else size="15" />
              </button>

              <!-- Copy Raw Markdown -->
              <button type="button" class="tc-btn-secondary" @click="handleCopyMarkdown">
                <Check v-if="copiedId === selectedTemplate.id" size="13" />
                <Copy v-else size="13" />
                <span>{{ copiedId === selectedTemplate.id ? '已复制' : '复制源码' }}</span>
              </button>

              <!-- Fill Active Draft -->
              <button type="button" class="tc-btn-secondary" @click="handleFillCurrent">
                <FileInput size="13" />
                <span>填入当前文档</span>
              </button>

              <!-- Primary CTA: Create New Document from Skeleton -->
              <button type="button" class="tc-btn-primary" @click="handleCreateNew">
                <FilePlus2 size="14" />
                <span>使用模板新建</span>
              </button>
            </div>
          </div>

          <!-- Editorial Skeleton Outline Strip -->
          <div class="tc-outline-strip">
            <span class="tc-outline-label">结构大纲</span>
            <div class="tc-outline-items">
              <template v-for="(sec, idx) in selectedTemplate.sections" :key="sec">
                <span class="tc-outline-item">
                  <span class="tc-outline-num">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <span>{{ sec }}</span>
                </span>
                <span v-if="idx < selectedTemplate.sections.length - 1" class="tc-outline-dot" aria-hidden="true">·</span>
              </template>
            </div>
          </div>

          <!-- Live Rendered Document Preview -->
          <div class="tc-preview-body-container">
            <div class="tc-preview-wrap">
              <ArticlePreview
                :markdown="selectedTemplate.content"
                :docTitle="selectedTemplate.title"
                :themeId="previewThemeId"
                codeThemeId="atom-one-dark"
                :customStyles="previewCustomStyles"
                :isWeChatMode="isWeChatMode"
                :interactive="false"
              />
            </div>
          </div>
        </template>

        <div v-else class="tc-empty">
          <FilePlus2 size="32" class="tc-empty-icon" />
          <p>请从左侧选择一套文章模板</p>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.tc-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: var(--bg-app, #F8FAFC);
  color: var(--text-main, #0F172A);
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif);
}

/* ── Top Header ── */
.tc-header {
  padding: 20px 28px 16px;
  background: var(--bg-toolbar, #FFFFFF);
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  flex-shrink: 0;
}

.tc-header-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  min-width: 0;
}

.tc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 1.75rem;
  padding: 0 0.5rem 0 0;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.16s ease;
}

.tc-back-btn:hover {
  color: var(--text-main, #0F172A);
}

.tc-title-group {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}

.tc-title {
  font-family: "Songti SC", "Noto Serif SC", "STSong", Georgia, serif;
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0;
  color: var(--text-main, #0F172A);
  letter-spacing: 0.02em;
  line-height: 1.25;
}

.tc-count {
  font-size: 0.75rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted, #64748B);
}

.tc-desc {
  margin: 0;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
  line-height: 1.45;
}

.tc-search-box {
  position: relative;
  width: clamp(14.5rem, 22vw, 19rem);
  height: 2.125rem;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.tc-search-icon {
  position: absolute;
  left: 0.75rem;
  color: var(--text-subtle, #94A3B8);
  pointer-events: none;
}

.tc-search-box input {
  width: 100%;
  height: 100%;
  padding: 0 1.875rem 0 2rem;
  border-radius: 7px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  background: var(--bg-app, #F8FAFC);
  color: var(--text-main, #0F172A);
  font-size: 0.78125rem;
  font-weight: 500;
  outline: none;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
}

.tc-search-box input::placeholder {
  color: var(--text-subtle, #94A3B8);
}

.tc-search-box input:focus {
  background: var(--bg-card, #FFFFFF);
  border-color: var(--text-main, #0F172A);
  box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.06);
}

.tc-clear-btn {
  position: absolute;
  right: 0.5rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 50%;
  background: var(--bg-capsule, #F1F5F9);
  border: none;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tc-clear-btn:hover {
  background: var(--border-strong, rgba(15, 23, 42, 0.14));
  color: var(--text-main, #0F172A);
}

/* ── Category Underline Filter Bar ── */
.tc-filter-bar {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 0 28px;
  height: 44px;
  background: var(--bg-toolbar, #FFFFFF);
  border-bottom: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  flex-shrink: 0;
  overflow-x: auto;
}

.tc-filter-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-subtle, #94A3B8);
  flex-shrink: 0;
}

.tc-filter-tabs {
  display: flex;
  align-items: center;
  gap: 22px;
  height: 100%;
}

.tc-filter-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 100%;
  padding: 0 2px;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 0.16s ease;
}

.tc-filter-tab:hover {
  color: var(--text-main, #0F172A);
}

.tc-filter-tab.is-active {
  color: var(--text-main, #0F172A);
  font-weight: 600;
}

.tc-filter-tab.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--text-main, #0F172A);
}

.tc-filter-count {
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  color: var(--text-subtle, #94A3B8);
  font-weight: 400;
}

.tc-filter-tab.is-active .tc-filter-count {
  color: var(--text-muted, #64748B);
}

/* ── Two-Pane Workspace ── */
.tc-content {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 16px 24px 20px;
  overflow: hidden;
  min-height: 0;
}

.tc-sidebar {
  width: 296px;
  flex-shrink: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 10px;
}

.tc-sidebar::-webkit-scrollbar {
  width: 4px;
}

.tc-sidebar::-webkit-scrollbar-thumb {
  background: rgba(15, 23, 42, 0.14);
  border-radius: 4px;
}

.tc-tpl-item {
  position: relative;
  width: 100%;
  text-align: left;
  padding: 12px 13px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.tc-tpl-item:hover {
  background: var(--sidebar-hover, rgba(15, 23, 42, 0.04));
}

.tc-tpl-item.is-active {
  background: var(--bg-capsule, #F1F5F9);
  border-color: var(--border-color, rgba(15, 23, 42, 0.10));
}

.tc-tpl-item.is-active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 14px;
  bottom: 14px;
  width: 2px;
  border-radius: 0 2px 2px 0;
  background: var(--text-main, #0F172A);
}

.tc-tpl-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.7rem;
  color: var(--text-subtle, #94A3B8);
  font-variant-numeric: tabular-nums;
}

.tc-tpl-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-main, #0F172A);
  line-height: 1.35;
}

.tc-tpl-summary {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-muted, #64748B);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ── Right Preview Pane ── */
.tc-preview-pane {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  overflow: hidden;
}

.tc-preview-header {
  min-height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  background: var(--bg-toolbar, #FFFFFF);
  flex-shrink: 0;
}

.tc-preview-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.tc-preview-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-main, #0F172A);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tc-preview-sep {
  color: var(--text-subtle, #CBD5E1);
  font-size: 0.75rem;
}

.tc-preview-meta {
  font-size: 0.75rem;
  color: var(--text-muted, #64748B);
  white-space: nowrap;
}

.tc-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.tc-theme-select-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 8px 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  background: var(--bg-app, #F8FAFC);
  font-size: 0.75rem;
  color: var(--text-muted, #64748B);
}

.tc-theme-select-label {
  white-space: nowrap;
}

.tc-theme-select {
  border: none;
  background: transparent;
  color: var(--text-main, #0F172A);
  font-size: 0.75rem;
  font-weight: 500;
  outline: none;
  cursor: pointer;
  max-width: 188px;
}

.tc-btn-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  background: var(--bg-card, #FFFFFF);
  color: var(--text-muted, #64748B);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.tc-btn-icon:hover {
  background: var(--bg-capsule, #F1F5F9);
  color: var(--text-main, #0F172A);
}

.tc-btn-icon.is-active {
  background: var(--text-main, #0F172A);
  border-color: var(--text-main, #0F172A);
  color: #FFFFFF;
}

.tc-btn-secondary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.10));
  background: var(--bg-card, #FFFFFF);
  color: var(--text-secondary, #334155);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.tc-btn-secondary:hover {
  background: var(--bg-capsule, #F1F5F9);
  border-color: var(--border-strong, rgba(15, 23, 42, 0.16));
  color: var(--text-main, #0F172A);
}

.tc-btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 14px;
  border-radius: 6px;
  border: 1px solid var(--text-main, #0F172A);
  background: var(--text-main, #0F172A);
  color: #FFFFFF;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.tc-btn-primary:hover {
  background: #1E293B;
  border-color: #1E293B;
}

/* ── Outline Strip ── */
.tc-outline-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 16px;
  background: var(--bg-app, #F8FAFC);
  border-bottom: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  flex-shrink: 0;
  overflow-x: auto;
}

.tc-outline-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-subtle, #94A3B8);
  white-space: nowrap;
  flex-shrink: 0;
}

.tc-outline-items {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
  font-size: 0.75rem;
  color: var(--text-secondary, #334155);
}

.tc-outline-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.tc-outline-num {
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
  color: var(--text-subtle, #94A3B8);
  font-weight: 600;
}

.tc-outline-dot {
  color: var(--border-strong, #CBD5E1);
}

/* ── Preview Canvas ── */
.tc-preview-body-container {
  flex: 1;
  display: flex;
  overflow: hidden;
  min-height: 0;
}

.tc-preview-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  background: var(--bg-preview-canvas, #F8FAFC);
}

.tc-preview-wrap :deep(.preview-body:not(.is-wechat-wrapper)) {
  background: var(--bg-preview-canvas, #F8FAFC) !important;
}

.tc-preview-wrap :deep(.standard-screen-scroll) {
  width: min(calc(100% - 3rem), 840px);
  margin: 1.5rem auto;
  background: var(--bg-preview, #FFFFFF);
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 8px;
  box-shadow: var(--shadow-sm, 0 1px 3px rgba(15, 23, 42, 0.04));
  box-sizing: border-box;
}

.tc-empty {
  padding: 3.5rem 1rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted, #64748B);
  font-size: 0.8125rem;
}

.tc-empty-icon {
  margin-bottom: 0.625rem;
  opacity: 0.45;
}

/* ── Responsive ── */
@media (max-width: 1120px) {
  .tc-sidebar {
    width: 248px;
  }
  .tc-preview-meta,
  .tc-preview-sep,
  .tc-theme-select-label {
    display: none;
  }
}

@media (max-width: 820px) {
  .tc-header {
    padding: 14px 16px;
    flex-wrap: wrap;
  }
  .tc-search-box {
    width: 100%;
  }
  .tc-filter-bar {
    padding: 0 16px;
  }
  .tc-content {
    flex-direction: column;
    padding: 12px 16px 16px;
    overflow-y: auto;
  }
  .tc-sidebar {
    width: 100%;
    max-height: 220px;
    flex: 0 0 auto;
  }
  .tc-preview-pane {
    min-height: 60vh;
    flex: 1 0 60vh;
  }
  .tc-preview-header {
    flex-wrap: wrap;
  }
  .tc-header-actions {
    width: 100%;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .tc-preview-wrap :deep(.standard-screen-scroll) {
    width: calc(100% - 1.25rem);
    margin: 0.75rem auto;
  }
}

/* ── Dark Mode：同步全局石墨板岩主题令牌 ── */
html.dark .tc-root,
html[data-color-mode="dark"] .tc-root {
  background: var(--bg-app, #262C37);
  color: var(--text-main, #F1F5F9);
}

html.dark .tc-header,
html[data-color-mode="dark"] .tc-header,
html.dark .tc-filter-bar,
html[data-color-mode="dark"] .tc-filter-bar {
  background: var(--bg-toolbar, #2C3341);
  border-bottom-color: var(--border-color, rgba(255, 255, 255, 0.115));
}

html.dark .tc-search-box input,
html[data-color-mode="dark"] .tc-search-box input {
  background: var(--bg-app, #262C37);
  border-color: var(--border-color, rgba(255, 255, 255, 0.115));
  color: var(--text-main, #F1F5F9);
}

html.dark .tc-search-box input:focus,
html[data-color-mode="dark"] .tc-search-box input:focus {
  background: var(--bg-card, #363F50);
  border-color: rgba(241, 245, 249, 0.42);
  box-shadow: 0 0 0 2px rgba(241, 245, 249, 0.08);
}

html.dark .tc-sidebar,
html[data-color-mode="dark"] .tc-sidebar {
  background: var(--bg-sidebar, #2A313E);
  border-color: var(--border-color, rgba(255, 255, 255, 0.115));
}

html.dark .tc-preview-pane,
html[data-color-mode="dark"] .tc-preview-pane,
html.dark .tc-preview-header,
html[data-color-mode="dark"] .tc-preview-header {
  background: var(--bg-toolbar, #2C3341);
  border-color: var(--border-color, rgba(255, 255, 255, 0.115));
}

html.dark .tc-tpl-item:hover,
html[data-color-mode="dark"] .tc-tpl-item:hover {
  background: var(--sidebar-hover, rgba(255, 255, 255, 0.06));
}

html.dark .tc-tpl-item.is-active,
html[data-color-mode="dark"] .tc-tpl-item.is-active {
  background: var(--bg-card, #363F50);
  border-color: var(--border-color, rgba(255, 255, 255, 0.14));
}

html.dark .tc-outline-strip,
html[data-color-mode="dark"] .tc-outline-strip {
  background: var(--bg-sidebar, #2A313E);
  border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

html.dark .tc-theme-select-wrap,
html[data-color-mode="dark"] .tc-theme-select-wrap,
html.dark .tc-btn-icon,
html[data-color-mode="dark"] .tc-btn-icon,
html.dark .tc-btn-secondary,
html[data-color-mode="dark"] .tc-btn-secondary {
  background: var(--bg-card, #363F50);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  color: var(--text-secondary, #D8E0EC);
}

html.dark .tc-theme-select,
html[data-color-mode="dark"] .tc-theme-select {
  color: var(--text-main, #F1F5F9);
}

html.dark .tc-theme-select option,
html[data-color-mode="dark"] .tc-theme-select option,
html.dark .tc-theme-select optgroup,
html[data-color-mode="dark"] .tc-theme-select optgroup {
  background: var(--bg-toolbar, #2C3341);
  color: var(--text-main, #F1F5F9);
}

html.dark .tc-btn-secondary:hover,
html[data-color-mode="dark"] .tc-btn-secondary:hover,
html.dark .tc-btn-icon:hover,
html[data-color-mode="dark"] .tc-btn-icon:hover {
  background: var(--bg-capsule-btn-hover, #455066);
  color: #FFFFFF;
}

html.dark .tc-btn-icon.is-active,
html[data-color-mode="dark"] .tc-btn-icon.is-active,
html.dark .tc-btn-primary,
html[data-color-mode="dark"] .tc-btn-primary {
  background: #F1F5F9;
  border-color: #F1F5F9;
  color: #0F172A;
}

html.dark .tc-btn-primary:hover,
html[data-color-mode="dark"] .tc-btn-primary:hover {
  background: #FFFFFF;
  border-color: #FFFFFF;
}

html.dark .tc-preview-wrap,
html[data-color-mode="dark"] .tc-preview-wrap,
html.dark .tc-preview-wrap :deep(.preview-body:not(.is-wechat-wrapper)),
html[data-color-mode="dark"] .tc-preview-wrap :deep(.preview-body:not(.is-wechat-wrapper)) {
  background: var(--bg-preview-canvas, #272D38) !important;
}

html.dark .tc-preview-wrap :deep(.standard-screen-scroll),
html[data-color-mode="dark"] .tc-preview-wrap :deep(.standard-screen-scroll) {
  border-color: var(--border-color, rgba(255, 255, 255, 0.115));
}
</style>

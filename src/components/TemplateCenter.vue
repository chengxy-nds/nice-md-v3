<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import {
  ArrowLeft,
  Search,
  Plus,
  Check,
  Copy,
  Pencil,
  Trash2,
  Monitor,
  Smartphone,
  SlidersHorizontal,
  X
} from '@lucide/vue';
import { themes as themePresets, getThemeSavedStyles, isBuiltInTheme } from '../utils/themePresets';
import { defaultMarkdown } from '../utils/defaultMarkdown';
import {
  isCustomThemePreset,
  filterThemeCatalog,
  buildCopiedThemeName,
  validateThemeName,
  resolveFallbackThemeAfterDelete,
  extractThemeSwatches
} from '../utils/themeCatalogManager';
import { showConfirm } from '../utils/confirmDialog';
import ArticlePreview from './ArticlePreview.vue';
import ThemeCustomizer from './ThemeCustomizer.vue';

const props = defineProps({
  activeMarkdown: {
    type: String,
    default: ''
  },
  activeDocTitle: {
    type: String,
    default: '未命名文档'
  },
  activeDocId: {
    type: String,
    default: ''
  },
  currentTheme: {
    type: String,
    default: 'raw-markdown'
  },
  currentCodeTheme: {
    type: String,
    default: 'mdnice-classic'
  },
  currentCustomStyles: {
    type: Object,
    default: () => ({})
  },
  themeCatalogVersion: {
    type: Number,
    default: 0
  }
});

const emit = defineEmits([
  'back-to-editor',
  'apply-theme',
  'create-custom-theme',
  'save-custom-theme',
  'rename-custom-theme',
  'delete-custom-theme'
]);

// Filter & search state
const activeTab = ref('all'); // 'all' | 'builtin' | 'custom'
const activeTabIndex = computed(() => {
  if (activeTab.value === 'builtin') return 1;
  if (activeTab.value === 'custom') return 2;
  return 0;
});
const searchQuery = ref('');

// Preview & Inspector layout state
const previewMode = ref('desktop'); // 'desktop' | 'mobile'
const editorOpen = ref(true);
const customizerRef = ref(null);
const activeInspectKey = ref('');

watch(editorOpen, (open) => {
  if (!open) activeInspectKey.value = '';
});

// Currently selected theme & live draft styles for the active article
const selectedThemeId = ref(props.currentTheme || 'raw-markdown');
const draftStyles = ref({});
const draftCodeThemeId = ref(props.currentCodeTheme || 'mdnice-classic');

// Inline rename state inside left rail
const renamingThemeId = ref('');
const renameDraft = ref('');
const renameError = ref('');
const renameInputRef = ref(null);

// Clean inline modal for "新建主题 / 另存为主题" (replaces window.prompt)
const createModalOpen = ref(false);
const createModalTitle = ref('新建自定义主题');
const createNameDraft = ref('');
const createNameError = ref('');
const createPendingStyles = ref(null);
const createBaseThemeId = ref('');
const createNameInputRef = ref(null);

// Reactive snapshot of all themes (re-evaluated whenever themeCatalogVersion ticks)
const catalogThemes = computed(() => {
  void props.themeCatalogVersion;
  return [...themePresets];
});

const catalogView = computed(() =>
  filterThemeCatalog(catalogThemes.value, {
    tab: activeTab.value,
    query: searchQuery.value
  })
);

const selectedTheme = computed(() => {
  return catalogThemes.value.find((t) => t.id === selectedThemeId.value) || catalogThemes.value[0] || null;
});

const selectedIsCustom = computed(() => isCustomThemePreset(selectedTheme.value));

const previewMarkdown = computed(() => {
  const raw = String(props.activeMarkdown || '').trim();
  return raw.length > 0 ? props.activeMarkdown : defaultMarkdown;
});

const isUsingFallbackContent = computed(() => String(props.activeMarkdown || '').trim().length === 0);

function clonePlain(obj) {
  try {
    return JSON.parse(JSON.stringify(obj || {}));
  } catch {
    return {};
  }
}

function loadThemeIntoDraft(themeId) {
  const targetId = themeId || 'raw-markdown';
  selectedThemeId.value = targetId;

  if (targetId === props.currentTheme && props.currentCustomStyles && Object.keys(props.currentCustomStyles).length > 0) {
    draftStyles.value = clonePlain(props.currentCustomStyles);
  } else {
    draftStyles.value = clonePlain(getThemeSavedStyles(targetId));
  }

  draftCodeThemeId.value =
    draftStyles.value?.code?.codeThemeId || props.currentCodeTheme || 'mdnice-classic';
}

// Initialize draft with current active article theme + styles
loadThemeIntoDraft(props.currentTheme);

// If active document theme changes externally while Studio is open, keep selection valid
watch(
  () => props.themeCatalogVersion,
  () => {
    if (!catalogThemes.value.some((t) => t.id === selectedThemeId.value)) {
      const fallbackId = resolveFallbackThemeAfterDelete(catalogThemes.value, selectedThemeId.value, '');
      loadThemeIntoDraft(fallbackId);
    }
  }
);

function selectTheme(theme) {
  if (!theme || !theme.id) return;
  if (renamingThemeId.value && renamingThemeId.value !== theme.id) {
    cancelInlineRename();
  }
  loadThemeIntoDraft(theme.id);
}

function handleDraftCodeThemeChange(nextCodeThemeId) {
  draftCodeThemeId.value = nextCodeThemeId;
  const next = clonePlain(draftStyles.value);
  if (!next.code) next.code = {};
  next.code.codeThemeId = nextCodeThemeId;
  draftStyles.value = next;
}

function handlePreviewElementClick(elementKey) {
  activeInspectKey.value = elementKey || '';
  if (!editorOpen.value) {
    editorOpen.value = true;
  }
  nextTick(() => {
    customizerRef.value?.scrollToSection?.(elementKey);
  });
}

function handleApplyToActiveArticle() {
  if (!selectedThemeId.value) return;
  const stylesPayload = clonePlain(draftStyles.value);
  if (!stylesPayload.code) stylesPayload.code = {};
  stylesPayload.code.codeThemeId = draftCodeThemeId.value;
  emit('apply-theme', {
    themeId: selectedThemeId.value,
    customStyles: stylesPayload,
    codeThemeId: draftCodeThemeId.value
  });
}

// Create / Save-as custom theme modal
function openCreateThemeModal({ title, baseTheme, stylesOverride = null }) {
  const sourceTheme = baseTheme || selectedTheme.value || catalogThemes.value[0];
  createModalTitle.value = title || '新建自定义主题';
  createBaseThemeId.value = sourceTheme?.id || 'raw-markdown';
  createPendingStyles.value = stylesOverride
    ? clonePlain(stylesOverride)
    : clonePlain(
        sourceTheme?.id === selectedThemeId.value
          ? draftStyles.value
          : getThemeSavedStyles(sourceTheme?.id || 'raw-markdown')
      );
  createNameDraft.value = buildCopiedThemeName(sourceTheme?.name || '自定义主题', catalogThemes.value);
  createNameError.value = '';
  createModalOpen.value = true;
  nextTick(() => {
    const input = createNameInputRef.value;
    if (input) {
      input.focus();
      input.select();
    }
  });
}

function closeCreateModal() {
  createModalOpen.value = false;
  createNameError.value = '';
  createPendingStyles.value = null;
}

function submitCreateTheme() {
  const check = validateThemeName(createNameDraft.value, catalogThemes.value);
  if (!check.valid) {
    createNameError.value = check.reason;
    return;
  }

  const stylesPayload = clonePlain(createPendingStyles.value || draftStyles.value);
  if (!stylesPayload.code) stylesPayload.code = {};
  stylesPayload.code.codeThemeId = draftCodeThemeId.value;

  emit('create-custom-theme', {
    name: check.name,
    styles: stylesPayload,
    baseThemeId: createBaseThemeId.value,
    onCreated: (createdTheme) => {
      if (createdTheme?.id) {
        selectedThemeId.value = createdTheme.id;
        draftStyles.value = clonePlain(createdTheme.customStyles || stylesPayload);
        if (activeTab.value === 'builtin') {
          activeTab.value = 'all';
        }
      }
    }
  });
  closeCreateModal();
}

function handleSaveBuiltInAsCustom(mergedStyles) {
  openCreateThemeModal({
    title: '另存为自定义主题',
    baseTheme: selectedTheme.value,
    stylesOverride: mergedStyles
  });
}

function handleDuplicateTheme(theme) {
  if (!theme) return;
  openCreateThemeModal({
    title: '复制为自定义主题',
    baseTheme: theme
  });
}

// Inline Rename in Theme Rail
function startInlineRename(theme) {
  if (!theme || !isCustomThemePreset(theme)) return;
  renamingThemeId.value = theme.id;
  renameDraft.value = theme.name || '';
  renameError.value = '';
  nextTick(() => {
    const el = Array.isArray(renameInputRef.value) ? renameInputRef.value[0] : renameInputRef.value;
    if (el) {
      el.focus();
      el.select();
    }
  });
}

function cancelInlineRename() {
  renamingThemeId.value = '';
  renameDraft.value = '';
  renameError.value = '';
}

function commitInlineRename(theme) {
  if (!theme || renamingThemeId.value !== theme.id) return;
  const check = validateThemeName(renameDraft.value, catalogThemes.value, theme.id);
  if (!check.valid) {
    renameError.value = check.reason;
    return;
  }
  if (check.name !== theme.name) {
    emit('rename-custom-theme', {
      themeId: theme.id,
      name: check.name
    });
  }
  cancelInlineRename();
}

// Save custom theme edits from right ThemeCustomizer
function handleCustomizerSaveCustomTheme(payload) {
  emit('save-custom-theme', payload);
}

function handleCustomizerRenameCustomTheme(payload) {
  const check = validateThemeName(payload?.name, catalogThemes.value, payload?.themeId);
  if (!check.valid) return;
  emit('rename-custom-theme', {
    themeId: payload.themeId,
    name: check.name
  });
}

// Delete custom theme with confirmation
async function handleDeleteTheme(theme) {
  if (!theme || !isCustomThemePreset(theme)) return;
  const confirmed = await showConfirm({
    title: '删除自定义主题',
    message: `确定要删除「${theme.name}」吗？删除后无法恢复，正在使用该主题的文档将自动切换为极简原稿。`,
    confirmText: '删除',
    cancelText: '取消',
    danger: true
  });
  if (!confirmed) return;

  const nextId = resolveFallbackThemeAfterDelete(catalogThemes.value, theme.id, selectedThemeId.value);
  emit('delete-custom-theme', { themeId: theme.id });

  if (selectedThemeId.value === theme.id) {
    loadThemeIntoDraft(nextId);
  }
}

function getSwatches(theme) {
  return extractThemeSwatches(theme);
}

function isBuiltIn(theme) {
  return isBuiltInTheme(theme?.id);
}
</script>

<template>
  <section class="tc-studio" aria-label="主题与模板中心">
    <!-- Top Studio Header -->
    <header class="tc-topbar">
      <div class="tc-topbar-left">
        <button
          type="button"
          class="tc-back-btn"
          aria-label="返回编辑器"
          @click="emit('back-to-editor')"
        >
          <ArrowLeft :size="15" :stroke-width="1.8" />
          <span>返回</span>
        </button>

        <span class="tc-topbar-divider" aria-hidden="true"></span>

        <h1 class="tc-title">主题中心</h1>
        <span class="tc-doc-context" :title="activeDocTitle">
          当前文章 · {{ activeDocTitle || '未命名文档' }}
        </span>
      </div>

      <div class="tc-topbar-right">
        <!-- Viewport toggle -->
        <div class="tc-viewport-switch" role="group" aria-label="预览视口">
          <span
            class="tc-viewport-glider"
            :class="{ 'is-mobile': previewMode === 'mobile' }"
            aria-hidden="true"
          ></span>
          <button
            type="button"
            class="tc-seg-btn"
            :class="{ 'is-active': previewMode === 'desktop' }"
            :aria-pressed="previewMode === 'desktop'"
            aria-label="桌面宽幅预览"
            title="桌面预览"
            @click="previewMode = 'desktop'"
          >
            <Monitor :size="14" :stroke-width="1.8" />
          </button>
          <button
            type="button"
            class="tc-seg-btn"
            :class="{ 'is-active': previewMode === 'mobile' }"
            :aria-pressed="previewMode === 'mobile'"
            aria-label="手机阅读预览"
            title="手机预览"
            @click="previewMode = 'mobile'"
          >
            <Smartphone :size="14" :stroke-width="1.8" />
          </button>
        </div>

        <!-- Toggle right style editor -->
        <button
          type="button"
          class="tc-ghost-btn"
          :class="{ 'is-active': editorOpen }"
          :aria-pressed="editorOpen"
          aria-label="切换样式编辑面板"
          @click="editorOpen = !editorOpen"
        >
          <SlidersHorizontal :size="14" :stroke-width="1.8" />
          <span>样式编辑</span>
        </button>

        <!-- Primary Action -->
        <button
          type="button"
          class="tc-primary-btn"
          @click="handleApplyToActiveArticle"
        >
          <Check :size="14" :stroke-width="2.1" />
          <span>应用到当前文章</span>
        </button>
      </div>
    </header>

    <!-- 3-Pane Studio Workspace -->
    <div class="tc-workspace">
      <!-- Pane 1: Theme Catalog Rail -->
      <aside class="tc-rail" aria-label="主题列表">
        <div class="tc-rail-controls">
          <div class="tc-search-row">
            <label class="tc-search-box">
              <Search :size="13.5" class="tc-search-icon" aria-hidden="true" />
              <input
                v-model="searchQuery"
                type="text"
                class="tc-search-input"
                placeholder="搜索主题..."
                aria-label="搜索主题"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="tc-search-clear"
                aria-label="清空搜索"
                @click="searchQuery = ''"
              >
                <X :size="12" />
              </button>
            </label>
            <button
              type="button"
              class="tc-new-theme-btn"
              title="基于当前主题新建自定义主题"
              aria-label="新建自定义主题"
              @click="openCreateThemeModal({ title: '新建自定义主题', baseTheme: selectedTheme })"
            >
              <Plus :size="14" :stroke-width="2" />
              <span>新建</span>
            </button>
          </div>

          <!-- Filter Tabs -->
          <div class="tc-tabs" role="tablist" aria-label="主题分类筛选">
            <span
              class="tc-tabs-glider"
              :style="{ transform: `translate3d(${activeTabIndex * 100}%, 0, 0)` }"
              aria-hidden="true"
            ></span>
            <button
              type="button"
              role="tab"
              class="tc-tab"
              :class="{ 'is-active': activeTab === 'all' }"
              :aria-selected="activeTab === 'all'"
              @click="activeTab = 'all'"
            >
              <span>全部</span>
              <span class="tc-tab-count">{{ catalogView.counts.all }}</span>
            </button>
            <button
              type="button"
              role="tab"
              class="tc-tab"
              :class="{ 'is-active': activeTab === 'builtin' }"
              :aria-selected="activeTab === 'builtin'"
              @click="activeTab = 'builtin'"
            >
              <span>内置</span>
              <span class="tc-tab-count">{{ catalogView.counts.builtin }}</span>
            </button>
            <button
              type="button"
              role="tab"
              class="tc-tab"
              :class="{ 'is-active': activeTab === 'custom' }"
              :aria-selected="activeTab === 'custom'"
              @click="activeTab = 'custom'"
            >
              <span>自定义</span>
              <span class="tc-tab-count">{{ catalogView.counts.custom }}</span>
            </button>
          </div>
        </div>

        <!-- Theme List -->
        <div class="tc-list" role="listbox" aria-label="主题目录">
          <!-- Custom Section (when tab is all or custom) -->
          <template v-if="activeTab !== 'builtin'">
            <div v-if="activeTab === 'all' && catalogView.custom.length > 0" class="tc-section-heading">
              <span>自定义主题</span>
              <span class="tc-section-num">{{ catalogView.custom.length }}</span>
            </div>

            <div
              v-for="theme in catalogView.custom"
              :key="theme.id"
              class="tc-theme-row"
              :class="{
                'is-selected': selectedThemeId === theme.id,
                'is-renaming': renamingThemeId === theme.id
              }"
            >
              <template v-if="renamingThemeId === theme.id">
                <div class="tc-rename-box">
                  <input
                    ref="renameInputRef"
                    v-model="renameDraft"
                    type="text"
                    class="tc-rename-input"
                    maxlength="40"
                    :aria-label="`重命名主题 ${theme.name}`"
                    @keydown.enter.prevent="commitInlineRename(theme)"
                    @keydown.esc.prevent="cancelInlineRename"
                  />
                  <div class="tc-rename-actions">
                    <button
                      type="button"
                      class="tc-row-icon-btn is-confirm"
                      :aria-label="`确认重命名 ${theme.name}`"
                      @click="commitInlineRename(theme)"
                    >
                      <Check :size="13" />
                    </button>
                    <button
                      type="button"
                      class="tc-row-icon-btn"
                      aria-label="取消重命名"
                      @click="cancelInlineRename"
                    >
                      <X :size="13" />
                    </button>
                  </div>
                  <p v-if="renameError" class="tc-inline-error">{{ renameError }}</p>
                </div>
              </template>

              <template v-else>
                <button
                  type="button"
                  role="option"
                  :aria-selected="selectedThemeId === theme.id"
                  class="tc-theme-select-btn"
                  @click="selectTheme(theme)"
                >
                  <span
                    class="tc-swatch"
                    :class="{ 'is-dark': getSwatches(theme).dark }"
                    :style="{ backgroundColor: getSwatches(theme).bg }"
                    aria-hidden="true"
                  >
                    <span class="tc-swatch-bar" :style="{ backgroundColor: getSwatches(theme).accent }"></span>
                    <span class="tc-swatch-line" :style="{ backgroundColor: getSwatches(theme).text }"></span>
                  </span>
                  <span class="tc-theme-meta">
                    <span class="tc-theme-name">{{ theme.name }}</span>
                    <span v-if="theme.id === currentTheme" class="tc-active-label">当前</span>
                  </span>
                </button>

                <div class="tc-row-actions">
                  <button
                    type="button"
                    class="tc-row-icon-btn"
                    :aria-label="`重命名主题「${theme.name}」`"
                    title="重命名"
                    @click.stop="startInlineRename(theme)"
                  >
                    <Pencil :size="13" />
                  </button>
                  <button
                    type="button"
                    class="tc-row-icon-btn"
                    :aria-label="`复制主题「${theme.name}」`"
                    title="复制"
                    @click.stop="handleDuplicateTheme(theme)"
                  >
                    <Copy :size="13" />
                  </button>
                  <button
                    type="button"
                    class="tc-row-icon-btn is-danger"
                    :aria-label="`删除主题「${theme.name}」`"
                    title="删除"
                    @click.stop="handleDeleteTheme(theme)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </div>
              </template>
            </div>

            <!-- Empty state when specifically on Custom tab -->
            <div v-if="activeTab === 'custom' && catalogView.custom.length === 0" class="tc-empty-list">
              <p class="tc-empty-title">{{ searchQuery ? '未找到匹配的自定义主题' : '暂无自定义主题' }}</p>
              <button
                v-if="!searchQuery"
                type="button"
                class="tc-empty-cta"
                @click="openCreateThemeModal({ title: '新建自定义主题', baseTheme: selectedTheme })"
              >
                <Plus :size="13" />
                <span>基于当前主题新建</span>
              </button>
            </div>
          </template>

          <!-- Built-in Section (when tab is all or builtin) -->
          <template v-if="activeTab !== 'custom'">
            <div v-if="activeTab === 'all' && catalogView.builtIn.length > 0" class="tc-section-heading">
              <span>内置主题</span>
              <span class="tc-section-num">{{ catalogView.builtIn.length }}</span>
            </div>

            <div
              v-for="theme in catalogView.builtIn"
              :key="theme.id"
              class="tc-theme-row"
              :class="{ 'is-selected': selectedThemeId === theme.id }"
            >
              <button
                type="button"
                role="option"
                :aria-selected="selectedThemeId === theme.id"
                class="tc-theme-select-btn"
                @click="selectTheme(theme)"
              >
                <span
                  class="tc-swatch"
                  :class="{ 'is-dark': getSwatches(theme).dark }"
                  :style="{ backgroundColor: getSwatches(theme).bg }"
                  aria-hidden="true"
                >
                  <span class="tc-swatch-bar" :style="{ backgroundColor: getSwatches(theme).accent }"></span>
                  <span class="tc-swatch-line" :style="{ backgroundColor: getSwatches(theme).text }"></span>
                </span>
                <span class="tc-theme-meta">
                  <span class="tc-theme-name">{{ theme.name }}</span>
                  <span v-if="theme.id === currentTheme" class="tc-active-label">当前</span>
                </span>
              </button>

              <div class="tc-row-actions">
                <button
                  type="button"
                  class="tc-row-icon-btn"
                  :aria-label="`复制「${theme.name}」为自定义主题`"
                  title="复制为自定义主题"
                  @click.stop="handleDuplicateTheme(theme)"
                >
                  <Copy :size="13" />
                </button>
              </div>
            </div>
          </template>

          <!-- Overall Search Empty -->
          <div
            v-if="activeTab !== 'custom' && catalogView.items.length === 0"
            class="tc-empty-list"
          >
            <p class="tc-empty-title">未找到匹配主题</p>
          </div>
        </div>
      </aside>

      <!-- Pane 2: Live Active-Article Preview Canvas -->
      <main class="tc-canvas" aria-label="当前文章实时主题预览">
        <div class="tc-canvas-bar">
          <div class="tc-canvas-info">
            <span class="tc-canvas-theme-name">{{ selectedTheme?.name || '极简原稿' }}</span>
            <span class="tc-canvas-sep" aria-hidden="true">·</span>
            <span class="tc-canvas-meta">
              {{ selectedIsCustom ? '自定义主题' : '内置主题' }}
            </span>
            <template v-if="isUsingFallbackContent">
              <span class="tc-canvas-sep" aria-hidden="true">·</span>
              <span class="tc-canvas-meta">当前文章为空，显示示例排版</span>
            </template>
          </div>
          <div class="tc-canvas-hint">点击正文元素可直达对应样式</div>
        </div>

        <div class="tc-preview-stage" :class="{ 'is-mobile': previewMode === 'mobile' }">
          <div class="tc-preview-frame" :class="{ 'is-mobile': previewMode === 'mobile' }">
            <ArticlePreview
              :doc-id="activeDocId"
              :markdown="previewMarkdown"
              :doc-title="activeDocTitle"
              :theme-id="selectedThemeId"
              :code-theme-id="draftCodeThemeId"
              :custom-styles="draftStyles"
              :is-we-chat-mode="previewMode === 'mobile'"
              :editor-visible="true"
              :interactive="true"
              :inspector-active="editorOpen"
              :active-inspect-key="activeInspectKey"
              @element-click="handlePreviewElementClick"
              @update:custom-styles="(val) => (draftStyles = val)"
              @open-customizer="editorOpen = true"
            />
          </div>
        </div>
      </main>

      <!-- Pane 3: Docked Theme Style Editor -->
      <div v-if="editorOpen" class="tc-inspector" aria-label="主题样式编辑器">
        <ThemeCustomizer
          ref="customizerRef"
          v-model="draftStyles"
          :theme-id="selectedThemeId"
          :theme-name="selectedTheme?.name || ''"
          :code-theme-id="draftCodeThemeId"
          :open="true"
          :embedded="true"
          @update:code-theme-id="handleDraftCodeThemeChange"
          @section-focus="(key) => { activeInspectKey = key || ''; }"
          @save-theme="handleSaveBuiltInAsCustom"
          @save-custom-theme="handleCustomizerSaveCustomTheme"
          @rename-custom-theme="handleCustomizerRenameCustomTheme"
          @close="editorOpen = false"
        />
      </div>
    </div>

    <!-- Inline Modal: Create / Save-as Custom Theme -->
    <Transition name="nx-modal-sm">
      <div
        v-if="createModalOpen"
        class="tc-modal-overlay"
        @click.self="closeCreateModal"
      >
        <div
          class="tc-modal-card"
          role="dialog"
          aria-modal="true"
          :aria-label="createModalTitle"
        >
          <div class="tc-modal-header">
            <h2 class="tc-modal-title">{{ createModalTitle }}</h2>
            <button
              type="button"
              class="tc-modal-close"
              aria-label="关闭弹窗"
              @click="closeCreateModal"
            >
              <X :size="15" />
            </button>
          </div>

          <div class="tc-modal-body">
            <label class="tc-field-label" for="tc-create-theme-name">主题名称</label>
            <input
              id="tc-create-theme-name"
              ref="createNameInputRef"
              v-model="createNameDraft"
              type="text"
              class="tc-text-input"
              maxlength="40"
              placeholder="输入自定义主题名称"
              @input="createNameError = ''"
              @keydown.enter.prevent="submitCreateTheme"
              @keydown.esc.prevent="closeCreateModal"
            />
            <p v-if="createNameError" class="tc-field-error">{{ createNameError }}</p>
          </div>

          <div class="tc-modal-footer">
            <button type="button" class="tc-btn-cancel" @click="closeCreateModal">取消</button>
            <button type="button" class="tc-btn-submit" @click="submitCreateTheme">保存主题</button>
          </div>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.tc-studio {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  background: var(--bg-app, #faf9f6);
  color: var(--text-main, #18181b);
  overflow: hidden;
}

html.dark .tc-studio,
html[data-color-mode="dark"] .tc-studio {
  background: var(--bg-app, #141413);
  color: #f4f4f5;
}

/* Top Bar — System Frosted Chrome */
.tc-topbar {
  height: 52px;
  flex-shrink: 0;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--glass-chrome-border, rgba(24, 24, 27, 0.08));
  background: var(--glass-chrome-bg, rgba(255, 255, 255, 0.84));
  backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  -webkit-backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  box-shadow: var(--glass-chrome-shadow);
  z-index: 5;
}

html.dark .tc-topbar,
html[data-color-mode="dark"] .tc-topbar {
  background: var(--glass-chrome-bg, rgba(24, 24, 23, 0.86));
  border-bottom-color: var(--glass-chrome-border, rgba(255, 255, 255, 0.09));
}

.tc-topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.tc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: #52525b;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.tc-back-btn:hover {
  background: rgba(24, 24, 27, 0.05);
  color: #18181b;
}

html.dark .tc-back-btn,
html[data-color-mode="dark"] .tc-back-btn {
  color: #a1a1aa;
}

html.dark .tc-back-btn:hover,
html[data-color-mode="dark"] .tc-back-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}

.tc-topbar-divider {
  width: 1px;
  height: 14px;
  background: rgba(24, 24, 27, 0.12);
  flex-shrink: 0;
}

html.dark .tc-topbar-divider,
html[data-color-mode="dark"] .tc-topbar-divider {
  background: rgba(255, 255, 255, 0.12);
}

.tc-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.tc-doc-context {
  font-size: 12.5px;
  color: #71717a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 340px;
}

html.dark .tc-doc-context,
html[data-color-mode="dark"] .tc-doc-context {
  color: #a1a1aa;
}

.tc-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.tc-viewport-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: rgba(24, 24, 27, 0.055);
  border: 1px solid rgba(24, 24, 27, 0.07);
  box-shadow: inset 0 1px 2px rgba(24, 24, 27, 0.05);
}

html.dark .tc-viewport-switch,
html[data-color-mode="dark"] .tc-viewport-switch {
  background: rgba(255, 255, 255, 0.065);
  border-color: rgba(255, 255, 255, 0.09);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.25);
}

.tc-viewport-glider {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 6.5px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 247, 243, 0.88) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 6px -1px rgba(24, 24, 27, 0.12),
    0 0 0 0.5px rgba(24, 24, 27, 0.06);
  pointer-events: none;
  z-index: 0;
  will-change: transform;
  transition: transform 360ms cubic-bezier(0.32, 1.38, 0.48, 1);
}

.tc-viewport-glider.is-mobile {
  transform: translate3d(100%, 0, 0);
}

html.dark .tc-viewport-glider,
html[data-color-mode="dark"] .tc-viewport-glider {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.08) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.20),
    0 2px 8px rgba(0, 0, 0, 0.34);
}

.tc-seg-btn {
  position: relative;
  z-index: 1;
  width: 30px;
  height: 24px;
  border: none;
  border-radius: 6.5px;
  background: transparent;
  color: #71717a;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color 180ms ease, transform 140ms var(--ease-spring, cubic-bezier(0.34, 1.45, 0.5, 1));
}

.tc-seg-btn:active {
  transform: scale(0.9);
}

.tc-seg-btn:hover {
  color: #18181b;
}

.tc-seg-btn.is-active {
  color: #18181b;
}

html.dark .tc-seg-btn,
html[data-color-mode="dark"] .tc-seg-btn {
  color: #a1a1aa;
}

html.dark .tc-seg-btn:hover,
html.dark .tc-seg-btn.is-active,
html[data-color-mode="dark"] .tc-seg-btn:hover,
html[data-color-mode="dark"] .tc-seg-btn.is-active {
  color: #f4f4f5;
}

.tc-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid rgba(24, 24, 27, 0.1);
  background: rgba(255, 255, 255, 0.74);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 2px rgba(24, 24, 27, 0.04);
  color: #3f3f46;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.tc-ghost-btn:hover {
  background: rgba(255, 255, 255, 0.94);
  color: #18181b;
}

.tc-ghost-btn.is-active {
  background: rgba(24, 24, 27, 0.065);
  border-color: rgba(24, 24, 27, 0.16);
  color: #18181b;
}

html.dark .tc-ghost-btn,
html[data-color-mode="dark"] .tc-ghost-btn {
  background: rgba(255, 255, 255, 0.065);
  border-color: rgba(255, 255, 255, 0.11);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  color: #d4d4d8;
}

html.dark .tc-ghost-btn:hover,
html.dark .tc-ghost-btn.is-active,
html[data-color-mode="dark"] .tc-ghost-btn:hover,
html[data-color-mode="dark"] .tc-ghost-btn.is-active {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.tc-primary-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.14s ease, transform 0.12s ease;
}

.tc-primary-btn:hover {
  opacity: 0.9;
}

.tc-primary-btn:active {
  transform: scale(0.985);
}

html.dark .tc-primary-btn,
html[data-color-mode="dark"] .tc-primary-btn {
  background: #f4f4f5;
  border-color: #f4f4f5;
  color: #18181b;
}

/* 3-Pane Workspace */
.tc-workspace {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

/* Pane 1: Theme Catalog Rail — Warm Alabaster Frosted Glass */
.tc-rail {
  width: 272px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--glass-chrome-bg, rgba(250, 249, 246, 0.84));
  backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  -webkit-backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  border-right: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.72);
  min-height: 0;
}

html.dark .tc-rail,
html[data-color-mode="dark"] .tc-rail {
  background: var(--glass-chrome-bg, rgba(24, 24, 23, 0.86));
  border-right-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.05);
}

.tc-rail-controls {
  padding: 12px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-bottom: 1px solid rgba(24, 24, 27, 0.075);
  flex-shrink: 0;
}

html.dark .tc-rail-controls,
html[data-color-mode="dark"] .tc-rail-controls {
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.tc-search-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tc-search-box {
  flex: 1;
  min-width: 0;
  height: 32px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(24, 24, 27, 0.09);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 2px rgba(24, 24, 27, 0.03);
  transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
}

.tc-search-box:focus-within {
  border-color: rgba(24, 24, 27, 0.32);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 0 0 2.5px rgba(24, 24, 27, 0.08);
}

html.dark .tc-search-box,
html[data-color-mode="dark"] .tc-search-box {
  background: rgba(255, 255, 255, 0.065);
  border-color: rgba(255, 255, 255, 0.10);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

html.dark .tc-search-box:focus-within,
html[data-color-mode="dark"] .tc-search-box:focus-within {
  border-color: rgba(255, 255, 255, 0.30);
  background: rgba(255, 255, 255, 0.10);
  box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.08);
}

.tc-search-icon {
  color: #a1a1aa;
  flex-shrink: 0;
}

.tc-search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font-size: 12.5px;
}

.tc-search-input::placeholder {
  color: #a1a1aa;
}

.tc-search-clear {
  border: none;
  background: transparent;
  color: #a1a1aa;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tc-search-clear:hover {
  color: #52525b;
}

.tc-new-theme-btn {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(24, 24, 27, 0.10);
  background: rgba(255, 255, 255, 0.76);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.94), 0 1px 2px rgba(24, 24, 27, 0.04);
  color: #18181b;
  font-size: 12.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.tc-new-theme-btn:hover {
  background: rgba(255, 255, 255, 0.96);
  border-color: rgba(24, 24, 27, 0.22);
}

html.dark .tc-new-theme-btn,
html[data-color-mode="dark"] .tc-new-theme-btn {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.11);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  color: #f4f4f5;
}

html.dark .tc-new-theme-btn:hover,
html[data-color-mode="dark"] .tc-new-theme-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.22);
}

/* Filter Tabs with Spring Glass Pill Glider */
.tc-tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 3px;
  gap: 0;
  border-radius: 9px;
  background: rgba(24, 24, 27, 0.055);
  border: 1px solid rgba(24, 24, 27, 0.06);
  box-shadow: inset 0 1px 2px rgba(24, 24, 27, 0.05);
}

html.dark .tc-tabs,
html[data-color-mode="dark"] .tc-tabs {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.25);
}

.tc-tabs-glider {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 6.5px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 247, 243, 0.88) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 6px -1px rgba(24, 24, 27, 0.11),
    0 0 0 0.5px rgba(24, 24, 27, 0.06);
  pointer-events: none;
  z-index: 0;
  will-change: transform;
  transition: transform 360ms cubic-bezier(0.32, 1.38, 0.48, 1);
}

html.dark .tc-tabs-glider,
html[data-color-mode="dark"] .tc-tabs-glider {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.08) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.20),
    0 2px 8px rgba(0, 0, 0, 0.34);
}

.tc-tab {
  position: relative;
  z-index: 1;
  height: 26px;
  border: none;
  border-radius: 6.5px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  transition: color 180ms ease, transform 140ms var(--ease-spring, cubic-bezier(0.34, 1.45, 0.5, 1));
}

.tc-tab:active {
  transform: scale(0.95);
}

.tc-tab:hover {
  color: #18181b;
}

.tc-tab.is-active {
  color: #18181b;
  font-weight: 600;
}

html.dark .tc-tab,
html[data-color-mode="dark"] .tc-tab {
  color: #a1a1aa;
}

html.dark .tc-tab:hover,
html.dark .tc-tab.is-active,
html[data-color-mode="dark"] .tc-tab:hover,
html[data-color-mode="dark"] .tc-tab.is-active {
  color: #f4f4f5;
}

.tc-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.72;
}

/* Theme List */
.tc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 8px 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tc-section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #71717a;
}

.tc-section-heading:first-child {
  padding-top: 4px;
}

.tc-section-num {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.tc-theme-row {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: 8px;
  transition: background-color 0.14s ease, box-shadow 0.14s ease;
}

.tc-theme-row:hover {
  background: rgba(24, 24, 27, 0.045);
}

.tc-theme-row.is-selected {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.94) 0%, rgba(250, 249, 246, 0.84) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 8px -2px rgba(24, 24, 27, 0.08),
    0 0 0 1px rgba(24, 24, 27, 0.08);
}

html.dark .tc-theme-row:hover,
html[data-color-mode="dark"] .tc-theme-row:hover {
  background: rgba(255, 255, 255, 0.05);
}

html.dark .tc-theme-row.is-selected,
html[data-color-mode="dark"] .tc-theme-row.is-selected {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.07) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 2px 8px rgba(0, 0, 0, 0.28),
    0 0 0 1px rgba(255, 255, 255, 0.12);
}

.tc-theme-select-btn {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  color: inherit;
}

.tc-swatch {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  border: 1px solid rgba(24, 24, 27, 0.12);
  padding: 4px 3px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex-shrink: 0;
  box-sizing: border-box;
}

.tc-swatch.is-dark {
  border-color: rgba(255, 255, 255, 0.2);
}

.tc-swatch-bar {
  width: 100%;
  height: 2.5px;
  border-radius: 1.5px;
}

.tc-swatch-line {
  width: 70%;
  height: 2px;
  border-radius: 1px;
  opacity: 0.65;
}

.tc-theme-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.tc-theme-name {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tc-active-label {
  font-size: 11px;
  color: #71717a;
  flex-shrink: 0;
}

html.dark .tc-active-label,
html[data-color-mode="dark"] .tc-active-label {
  color: #a1a1aa;
}

.tc-row-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  padding-right: 6px;
  opacity: 0;
  transition: opacity 0.14s ease;
}

.tc-theme-row:hover .tc-row-actions,
.tc-theme-row.is-selected .tc-row-actions,
.tc-theme-row:focus-within .tc-row-actions {
  opacity: 1;
}

.tc-row-icon-btn {
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #71717a;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.tc-row-icon-btn:hover {
  background: rgba(24, 24, 27, 0.07);
  color: #18181b;
}

.tc-row-icon-btn.is-confirm {
  color: #16a34a;
}

.tc-row-icon-btn.is-danger:hover {
  background: rgba(220, 38, 38, 0.1);
  color: #dc2626;
}

html.dark .tc-row-icon-btn,
html[data-color-mode="dark"] .tc-row-icon-btn {
  color: #a1a1aa;
}

html.dark .tc-row-icon-btn:hover,
html[data-color-mode="dark"] .tc-row-icon-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f4f4f5;
}

html.dark .tc-row-icon-btn.is-danger:hover,
html[data-color-mode="dark"] .tc-row-icon-btn.is-danger:hover {
  background: rgba(239, 68, 68, 0.16);
  color: #f87171;
}

/* Inline Rename */
.tc-rename-box {
  width: 100%;
  padding: 6px 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.tc-rename-input {
  flex: 1;
  min-width: 0;
  height: 26px;
  padding: 0 7px;
  border-radius: 5px;
  border: 1px solid rgba(24, 24, 27, 0.26);
  background: #ffffff;
  color: #18181b;
  font-size: 12.5px;
  outline: none;
}

html.dark .tc-rename-input,
html[data-color-mode="dark"] .tc-rename-input {
  background: #141413;
  border-color: rgba(255, 255, 255, 0.25);
  color: #f4f4f5;
}

.tc-rename-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.tc-inline-error {
  width: 100%;
  margin: 2px 0 0;
  font-size: 11px;
  color: #dc2626;
}

/* Empty State */
.tc-empty-list {
  padding: 28px 14px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.tc-empty-title {
  margin: 0;
  font-size: 12.5px;
  color: #71717a;
}

.tc-empty-cta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.14);
  background: #ffffff;
  color: #18181b;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.tc-empty-cta:hover {
  background: #f4f3ef;
}

html.dark .tc-empty-cta,
html[data-color-mode="dark"] .tc-empty-cta {
  background: #232321;
  border-color: rgba(255, 255, 255, 0.14);
  color: #f4f4f5;
}

/* Pane 2: Live Preview Canvas */
.tc-canvas {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #f4f3ef;
}

html.dark .tc-canvas,
html[data-color-mode="dark"] .tc-canvas {
  background: #111110;
}

.tc-canvas-bar {
  height: 38px;
  flex-shrink: 0;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid rgba(24, 24, 27, 0.06);
}

html.dark .tc-canvas-bar,
html[data-color-mode="dark"] .tc-canvas-bar {
  border-bottom-color: rgba(255, 255, 255, 0.06);
}

.tc-canvas-info {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
}

.tc-canvas-theme-name {
  font-weight: 600;
  color: #18181b;
}

html.dark .tc-canvas-theme-name,
html[data-color-mode="dark"] .tc-canvas-theme-name {
  color: #f4f4f5;
}

.tc-canvas-sep,
.tc-canvas-meta,
.tc-canvas-hint {
  color: #71717a;
  font-size: 12px;
  white-space: nowrap;
}

html.dark .tc-canvas-sep,
html.dark .tc-canvas-meta,
html.dark .tc-canvas-hint,
html[data-color-mode="dark"] .tc-canvas-sep,
html[data-color-mode="dark"] .tc-canvas-meta,
html[data-color-mode="dark"] .tc-canvas-hint {
  color: #a1a1aa;
}

.tc-preview-stage {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 16px 22px;
  display: flex;
  justify-content: center;
}

.tc-preview-stage.is-mobile {
  padding: 16px 24px;
}

.tc-preview-frame {
  width: 100%;
  max-width: 780px;
  height: 100%;
  min-height: 0;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.08);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: max-width 0.2s ease;
}

.tc-preview-frame.is-mobile {
  max-width: none;
  width: 100%;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}

.tc-preview-frame :deep(.article-preview-wrapper),
.tc-preview-frame.is-mobile :deep(.preview-body.is-wechat-wrapper) {
  background: transparent !important;
}

.tc-preview-frame.is-mobile :deep(.preview-body.is-wechat-wrapper) {
  padding: 6px 16px 14px;
  align-items: center;
}

.tc-preview-frame.is-mobile :deep(.preview-content-frame.wechat-phone-frame) {
  height: min(740px, calc(100vh - 178px));
  min-height: 480px;
  margin: 0 auto;
}

html.dark .tc-preview-frame,
html[data-color-mode="dark"] .tc-preview-frame {
  background: #1c1c1a;
  border-color: rgba(255, 255, 255, 0.08);
}

html.dark .tc-preview-frame.is-mobile,
html[data-color-mode="dark"] .tc-preview-frame.is-mobile {
  background: transparent;
  border-color: transparent;
}

/* Pane 3: Docked Theme Inspector */
.tc-inspector {
  width: 368px;
  flex-shrink: 0;
  min-height: 0;
  height: 100%;
  background: var(--glass-chrome-bg, rgba(255, 255, 255, 0.84));
  backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  -webkit-backdrop-filter: var(--glass-chrome-blur, blur(22px) saturate(140%));
  border-left: 1px solid var(--border-color, rgba(24, 24, 27, 0.08));
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.78);
  overflow: hidden;
}

html.dark .tc-inspector,
html[data-color-mode="dark"] .tc-inspector {
  background: var(--glass-chrome-bg, rgba(24, 24, 23, 0.86));
  border-left-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.06);
}

/* Inline Create/Save-As Modal */
.tc-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(15, 23, 42, 0.34);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.tc-modal-card {
  width: 100%;
  max-width: 380px;
  border-radius: 14px;
  background: var(--glass-modal-bg, #ffffff);
  backdrop-filter: var(--glass-modal-blur, blur(28px));
  -webkit-backdrop-filter: var(--glass-modal-blur, blur(28px));
  border: 1px solid var(--glass-modal-border, rgba(255, 255, 255, 0.94));
  box-shadow: var(--glass-modal-shadow, 0 20px 50px rgba(0, 0, 0, 0.16));
  overflow: hidden;
}

html.dark .tc-modal-card,
html[data-color-mode="dark"] .tc-modal-card {
  background: var(--glass-modal-bg, #1e1e1c);
  border-color: var(--glass-modal-border, rgba(255, 255, 255, 0.13));
  box-shadow: var(--glass-modal-shadow);
}

.tc-modal-header {
  padding: 14px 16px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tc-modal-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.tc-modal-close {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #71717a;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.tc-modal-close:hover {
  background: rgba(24, 24, 27, 0.06);
  color: #18181b;
}

html.dark .tc-modal-close:hover,
html[data-color-mode="dark"] .tc-modal-close:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f4f4f5;
}

.tc-modal-body {
  padding: 4px 16px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tc-field-label {
  font-size: 12px;
  font-weight: 500;
  color: #52525b;
}

html.dark .tc-field-label,
html[data-color-mode="dark"] .tc-field-label {
  color: #a1a1aa;
}

.tc-text-input {
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid rgba(24, 24, 27, 0.16);
  background: #ffffff;
  color: #18181b;
  font-size: 13px;
  outline: none;
}

.tc-text-input:focus {
  border-color: #18181b;
}

html.dark .tc-text-input,
html[data-color-mode="dark"] .tc-text-input {
  background: #141413;
  border-color: rgba(255, 255, 255, 0.16);
  color: #f4f4f5;
}

html.dark .tc-text-input:focus,
html[data-color-mode="dark"] .tc-text-input:focus {
  border-color: rgba(255, 255, 255, 0.4);
}

.tc-field-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

.tc-modal-footer {
  padding: 10px 16px 14px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.tc-btn-cancel {
  height: 32px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid rgba(24, 24, 27, 0.12);
  background: transparent;
  color: #52525b;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.tc-btn-cancel:hover {
  background: rgba(24, 24, 27, 0.05);
}

html.dark .tc-btn-cancel,
html[data-color-mode="dark"] .tc-btn-cancel {
  border-color: rgba(255, 255, 255, 0.14);
  color: #d4d4d8;
}

.tc-btn-submit {
  height: 32px;
  padding: 0 14px;
  border-radius: 7px;
  border: none;
  background: #18181b;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.tc-btn-submit:hover {
  opacity: 0.9;
}

html.dark .tc-btn-submit,
html[data-color-mode="dark"] .tc-btn-submit {
  background: #f4f4f5;
  color: #18181b;
}

/* Responsive collapse */
@media (max-width: 1120px) {
  .tc-rail {
    width: 236px;
  }
  .tc-inspector {
    width: 324px;
  }
  .tc-canvas-hint {
    display: none;
  }
}

@media (max-width: 860px) {
  .tc-doc-context {
    display: none;
  }
  .tc-workspace {
    flex-direction: column;
    overflow-y: auto;
  }
  .tc-rail {
    width: 100%;
    max-height: 240px;
    border-right: none;
    border-bottom: 1px solid rgba(24, 24, 27, 0.08);
  }
  .tc-canvas {
    min-height: 460px;
  }
  .tc-inspector {
    width: 100%;
    height: 480px;
    border-left: none;
    border-top: 1px solid rgba(24, 24, 27, 0.08);
  }
}

@media (max-width: 640px) {
  .tc-topbar {
    height: auto;
    min-height: 48px;
    padding: 8px 12px;
    flex-wrap: wrap;
    row-gap: 8px;
  }
  .tc-topbar-left {
    width: 100%;
  }
  .tc-topbar-right {
    width: 100%;
    justify-content: space-between;
    gap: 6px;
  }
  .tc-primary-btn {
    flex: 1;
    justify-content: center;
  }
}

/* ============================================================================
   Unified Ceramic Micro-Bevel & Soft Layered Elevation (Synced with Launchpad)
   ============================================================================ */
.tc-preview-frame {
  border: 1px solid rgba(255, 255, 255, 0.94);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 18px 42px -18px rgba(15, 23, 42, 0.14),
    0 4px 14px -4px rgba(15, 23, 42, 0.06),
    0 0 0 1px rgba(15, 23, 42, 0.055);
}

.tc-theme-row {
  border: 1px solid transparent;
  transition: background 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
}

.tc-theme-row:hover {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.72) 0%, rgba(246, 249, 253, 0.56) 100%);
  border-color: rgba(255, 255, 255, 0.84);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    0 2px 8px -3px rgba(15, 23, 42, 0.06),
    0 0 0 1px rgba(15, 23, 42, 0.04);
}

.tc-theme-row.is-selected {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.96) 0%, rgba(246, 249, 253, 0.86) 100%);
  border-color: rgba(255, 255, 255, 0.96);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(15, 23, 42, 0.03),
    0 5px 14px -5px rgba(15, 23, 42, 0.10),
    0 0 0 1px rgba(15, 23, 42, 0.06);
}

.tc-viewport-switch,
.tc-tabs {
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.055) 0%, rgba(15, 23, 42, 0.035) 100%);
  border: 1px solid rgba(255, 255, 255, 0.74);
  box-shadow:
    inset 0 1px 3px rgba(15, 23, 42, 0.06),
    0 1px 0 rgba(255, 255, 255, 0.82);
}

.tc-viewport-glider,
.tc-tabs-glider {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(244, 249, 254, 0.90) 100%);
  border: 1px solid rgba(255, 255, 255, 0.98);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 3px 9px -2px rgba(15, 23, 42, 0.11),
    0 0 0 0.5px rgba(15, 23, 42, 0.055);
}

.tc-ghost-btn,
.tc-new-theme-btn,
.tc-btn-cancel {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.90) 0%, rgba(243, 246, 251, 0.78) 100%);
  border: 1px solid rgba(255, 255, 255, 0.94);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 7px -2px rgba(15, 23, 42, 0.08),
    0 0 0 1px rgba(15, 23, 42, 0.06);
  transition: background 160ms ease, border-color 160ms ease, box-shadow 160ms ease, color 160ms ease;
}

.tc-ghost-btn:hover,
.tc-new-theme-btn:hover,
.tc-btn-cancel:hover {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(244, 247, 251, 0.92) 100%);
  border-color: rgba(255, 255, 255, 1);
  color: #0f172a;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 4px 12px -4px rgba(15, 23, 42, 0.11),
    0 0 0 1px rgba(15, 23, 42, 0.085);
}

.tc-search-box {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 250, 253, 0.90) 100%);
  border: 1px solid rgba(255, 255, 255, 0.92);
  box-shadow:
    inset 0 1px 2px rgba(15, 23, 42, 0.035),
    0 1px 3px rgba(15, 23, 42, 0.04),
    0 0 0 1px rgba(15, 23, 42, 0.065);
}

.tc-search-box:focus-within {
  background: #ffffff;
  border-color: rgba(15, 23, 42, 0.28);
  box-shadow:
    0 3px 10px -3px rgba(15, 23, 42, 0.10),
    0 0 0 2px rgba(15, 23, 42, 0.065);
}

.tc-modal-card {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(247, 249, 253, 0.94) 100%);
  border: 1px solid rgba(255, 255, 255, 0.96);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 24px 56px -16px rgba(15, 23, 42, 0.24),
    0 0 0 1px rgba(15, 23, 42, 0.065);
}

html.dark .tc-preview-frame,
html[data-color-mode="dark"] .tc-preview-frame {
  border-color: rgba(255, 255, 255, 0.11);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.09),
    0 22px 48px -18px rgba(0, 0, 0, 0.56),
    0 0 0 1px rgba(0, 0, 0, 0.28);
}

html.dark .tc-theme-row:hover,
html[data-color-mode="dark"] .tc-theme-row:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

html.dark .tc-theme-row.is-selected,
html[data-color-mode="dark"] .tc-theme-row.is-selected {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0.05) 100%);
  border-color: rgba(255, 255, 255, 0.14);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 8px 20px -8px rgba(0, 0, 0, 0.48),
    0 0 0 1px rgba(0, 0, 0, 0.25);
}

html.dark .tc-viewport-switch,
html[data-color-mode="dark"] .tc-viewport-switch,
html.dark .tc-tabs,
html[data-color-mode="dark"] .tc-tabs {
  background: rgba(0, 0, 0, 0.32);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.40);
}

html.dark .tc-viewport-glider,
html[data-color-mode="dark"] .tc-viewport-glider,
html.dark .tc-tabs-glider,
html[data-color-mode="dark"] .tc-tabs-glider {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.09) 100%);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.20),
    0 3px 10px -2px rgba(0, 0, 0, 0.46);
}

html.dark .tc-ghost-btn,
html[data-color-mode="dark"] .tc-ghost-btn,
html.dark .tc-new-theme-btn,
html[data-color-mode="dark"] .tc-new-theme-btn,
html.dark .tc-btn-cancel,
html[data-color-mode="dark"] .tc-btn-cancel {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.04) 100%);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.10),
    0 4px 12px -6px rgba(0, 0, 0, 0.42),
    0 0 0 1px rgba(0, 0, 0, 0.22);
}

html.dark .tc-ghost-btn:hover,
html[data-color-mode="dark"] .tc-ghost-btn:hover,
html.dark .tc-new-theme-btn:hover,
html[data-color-mode="dark"] .tc-new-theme-btn:hover,
html.dark .tc-btn-cancel:hover,
html[data-color-mode="dark"] .tc-btn-cancel:hover {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.13) 0%, rgba(255, 255, 255, 0.07) 100%);
  border-color: rgba(255, 255, 255, 0.18);
  color: #f8fafc;
}

html.dark .tc-search-box,
html[data-color-mode="dark"] .tc-search-box {
  background: rgba(16, 17, 20, 0.72);
  border-color: rgba(255, 255, 255, 0.11);
  box-shadow:
    inset 0 1px 2px rgba(0, 0, 0, 0.34),
    0 0 0 1px rgba(0, 0, 0, 0.22);
}

html.dark .tc-modal-card,
html[data-color-mode="dark"] .tc-modal-card {
  background: linear-gradient(160deg, rgba(32, 33, 36, 0.98) 0%, rgba(24, 25, 28, 0.98) 100%);
  border-color: rgba(255, 255, 255, 0.13);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.10),
    0 28px 60px -16px rgba(0, 0, 0, 0.65);
}
</style>

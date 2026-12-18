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
  PanelRightOpen,
  X
} from '@lucide/vue';
import { themes as themePresets, getThemeSavedStyles } from '../utils/themePresets';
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
const searchQuery = ref('');

// Preview & Inspector layout state
const previewMode = ref('desktop'); // 'desktop' | 'mobile'
const editorOpen = ref(true);
const customizerRef = ref(null);
const activeInspectKey = ref('body');

watch(editorOpen, (open) => {
  activeInspectKey.value = open ? (activeInspectKey.value || 'body') : '';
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

function applySelectedThemeToArticle({ silent = true } = {}) {
  if (!selectedThemeId.value) return;
  const stylesPayload = clonePlain(draftStyles.value);
  if (!stylesPayload.code) stylesPayload.code = {};
  stylesPayload.code.codeThemeId = draftCodeThemeId.value;
  emit('apply-theme', {
    themeId: selectedThemeId.value,
    customStyles: stylesPayload,
    codeThemeId: draftCodeThemeId.value,
    silent
  });
}

function selectTheme(theme) {
  if (!theme || !theme.id) return;
  if (renamingThemeId.value && renamingThemeId.value !== theme.id) {
    cancelInlineRename();
  }
  loadThemeIntoDraft(theme.id);
  applySelectedThemeToArticle({ silent: true });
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
        applySelectedThemeToArticle({ silent: true });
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

function getSwatch(theme) {
  if (theme && theme.id === selectedThemeId.value && draftStyles.value && Object.keys(draftStyles.value).length > 0) {
    return extractThemeSwatches({
      ...theme,
      customStyles: {
        ...(theme.customStyles || {}),
        ...draftStyles.value
      }
    });
  }
  return extractThemeSwatches(theme);
}
</script>

<template>
  <section class="tc-studio" aria-label="主题与模板中心">
    <!-- Unified Slim Top Studio Bar -->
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
          {{ activeDocTitle || '未命名文档' }}
        </span>
      </div>

      <!-- Center: Stage Viewport Switch (aligned directly above the preview canvas) -->
      <div class="tc-topbar-center">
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
            <Monitor :size="13.5" :stroke-width="1.85" />
            <span class="tc-seg-label">桌面</span>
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
            <Smartphone :size="13.5" :stroke-width="1.85" />
            <span class="tc-seg-label">手机</span>
          </button>
        </div>
      </div>

      <!-- Right: Monochrome Ceramic Trigger Shown Only When Inspector Is Collapsed -->
      <div class="tc-topbar-right">
        <button
          v-if="!editorOpen"
          type="button"
          class="tc-inspector-toggle"
          aria-label="打开样式编辑面板"
          title="打开样式编辑面板"
          @click="editorOpen = true"
        >
          <PanelRightOpen :size="15" :stroke-width="1.8" />
          <span>样式编辑</span>
        </button>
      </div>
    </header>

    <!-- 3-Pane Editorial Studio Workspace -->
    <div class="tc-workspace">
      <!-- Pane 1: Visual Theme Specimen Gallery Rail -->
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
              title="新建自定义主题"
              aria-label="新建自定义主题"
              @click="openCreateThemeModal({ title: '新建自定义主题', baseTheme: selectedTheme })"
            >
              <Plus :size="15" :stroke-width="2.2" class="tc-new-theme-icon" />
            </button>
          </div>

          <!-- Minimalist Underline Filter Tabs -->
          <div class="tc-tabs" role="tablist" aria-label="主题分类筛选">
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

        <!-- Minimalist Single-Column Theme List -->
        <div class="tc-list" role="listbox" aria-label="主题目录">
          <!-- Custom Themes Section -->
          <template v-if="activeTab !== 'builtin'">
            <div v-if="activeTab === 'all' && catalogView.custom.length > 0" class="tc-section-heading">
              <span>自定义</span>
              <span class="tc-section-num">{{ catalogView.custom.length }}</span>
            </div>

            <div
              v-for="theme in catalogView.custom"
              :key="theme.id"
              class="tc-item"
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
                      class="tc-icon-btn is-confirm"
                      :aria-label="`确认重命名 ${theme.name}`"
                      @click="commitInlineRename(theme)"
                    >
                      <Check :size="13" />
                    </button>
                    <button
                      type="button"
                      class="tc-icon-btn"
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
                  class="tc-item-trigger"
                  @click="selectTheme(theme)"
                >
                  <span
                    class="tc-swatch"
                    :class="{ 'is-dark': getSwatch(theme).dark }"
                    :style="{ backgroundColor: getSwatch(theme).bg }"
                    aria-hidden="true"
                  >
                    <span class="tc-swatch-accent" :style="{ backgroundColor: getSwatch(theme).accent }"></span>
                  </span>
                  <span class="tc-theme-name" :title="theme.name">{{ theme.name }}</span>
                  <span v-if="theme.id === currentTheme" class="tc-current-tag">当前</span>
                </button>

                <div class="tc-item-actions">
                  <button
                    type="button"
                    class="tc-icon-btn"
                    :aria-label="`重命名主题「${theme.name}」`"
                    title="重命名"
                    @click.stop="startInlineRename(theme)"
                  >
                    <Pencil :size="12.5" />
                  </button>
                  <button
                    type="button"
                    class="tc-icon-btn"
                    :aria-label="`复制主题「${theme.name}」`"
                    title="复制"
                    @click.stop="handleDuplicateTheme(theme)"
                  >
                    <Copy :size="12.5" />
                  </button>
                  <button
                    type="button"
                    class="tc-icon-btn is-danger"
                    :aria-label="`删除主题「${theme.name}」`"
                    title="删除"
                    @click.stop="handleDeleteTheme(theme)"
                  >
                    <Trash2 :size="12.5" />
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

          <!-- Built-in Themes Section -->
          <template v-if="activeTab !== 'custom'">
            <div v-if="activeTab === 'all' && catalogView.builtIn.length > 0" class="tc-section-heading">
              <span>内置</span>
              <span class="tc-section-num">{{ catalogView.builtIn.length }}</span>
            </div>

            <div
              v-for="theme in catalogView.builtIn"
              :key="theme.id"
              class="tc-item"
              :class="{ 'is-selected': selectedThemeId === theme.id }"
            >
              <button
                type="button"
                role="option"
                :aria-selected="selectedThemeId === theme.id"
                class="tc-item-trigger"
                @click="selectTheme(theme)"
              >
                <span
                  class="tc-swatch"
                  :class="{ 'is-dark': getSwatch(theme).dark }"
                  :style="{ backgroundColor: getSwatch(theme).bg }"
                  aria-hidden="true"
                >
                  <span class="tc-swatch-accent" :style="{ backgroundColor: getSwatch(theme).accent }"></span>
                </span>
                <span class="tc-theme-name" :title="theme.name">{{ theme.name }}</span>
                <span v-if="theme.id === currentTheme" class="tc-current-tag">当前</span>
              </button>

              <div class="tc-item-actions">
                <button
                  type="button"
                  class="tc-icon-btn"
                  :aria-label="`复制「${theme.name}」为自定义主题`"
                  title="复制为自定义主题"
                  @click.stop="handleDuplicateTheme(theme)"
                >
                  <Copy :size="12.5" />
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

      <!-- Pane 2: Calm Recessed Editorial Preview Stage -->
      <main class="tc-canvas" aria-label="当前文章实时主题预览">
        <div v-if="isUsingFallbackContent" class="tc-fallback-note">
          当前文章为空，正在展示示例排版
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
              :show-quick-scroll="true"
              @element-click="handlePreviewElementClick"
              @update:custom-styles="(val) => (draftStyles = val)"
              @open-customizer="editorOpen = true"
            />
          </div>
        </div>
      </main>

      <!-- Pane 3: Docked Theme Style Inspector -->
      <div v-if="editorOpen" class="tc-inspector" aria-label="主题样式编辑器">
        <ThemeCustomizer
          ref="customizerRef"
          v-model="draftStyles"
          :theme-id="selectedThemeId"
          :theme-name="selectedTheme?.name || ''"
          :code-theme-id="draftCodeThemeId"
          :open="true"
          :embedded="true"
          :active-inspect-key="activeInspectKey"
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
/* ============================================================================
   Theme Center — Editorial Studio Shell
   ============================================================================ */
.tc-studio {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #faf9f6;
  color: #18181b;
  overflow: hidden;
}

html.dark .tc-studio,
html[data-color-mode="dark"] .tc-studio {
  background: var(--surface-canvas, #1c1c1a);
  color: var(--text-main, #eae8e2);
}

/* ============================================================================
   Unified Slim Topbar (48px, 3-column grid so viewport switcher sits over stage)
   ============================================================================ */
.tc-topbar {
  height: 48px;
  flex-shrink: 0;
  padding: 0 14px 0 12px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  background: #faf9f6;
  border-bottom: 1px solid rgba(24, 24, 27, 0.075);
  z-index: 6;
}

html.dark .tc-topbar,
html[data-color-mode="dark"] .tc-topbar {
  background: var(--surface-base, #1c1c1a);
  border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.075));
}

.tc-topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: #52525b;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.tc-back-btn:hover {
  background: rgba(24, 24, 27, 0.055);
  color: #18181b;
}

html.dark .tc-back-btn,
html[data-color-mode="dark"] .tc-back-btn {
  color: #a1a09a;
}

html.dark .tc-back-btn:hover,
html[data-color-mode="dark"] .tc-back-btn:hover {
  background: rgba(255, 255, 255, 0.07);
  color: #f4f3ef;
}

.tc-topbar-divider {
  width: 1px;
  height: 13px;
  background: rgba(24, 24, 27, 0.12);
  flex-shrink: 0;
}

html.dark .tc-topbar-divider,
html[data-color-mode="dark"] .tc-topbar-divider {
  background: rgba(255, 255, 255, 0.12);
}

.tc-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #18181b;
  white-space: nowrap;
  flex-shrink: 0;
}

html.dark .tc-title,
html[data-color-mode="dark"] .tc-title {
  color: #f2f0ea;
}

.tc-doc-context {
  font-size: 12px;
  color: #8a877f;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  padding-left: 2px;
}

.tc-doc-context::before {
  content: '·';
  margin-right: 6px;
  opacity: 0.65;
}

html.dark .tc-doc-context,
html[data-color-mode="dark"] .tc-doc-context {
  color: #8b8880;
}

/* Center Viewport Switch */
.tc-topbar-center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.tc-viewport-switch {
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(2, 1fr);
  padding: 2px;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.055) 0%, rgba(15, 23, 42, 0.035) 100%);
  border: 1px solid rgba(255, 255, 255, 0.74);
  box-shadow:
    inset 0 1px 3px rgba(15, 23, 42, 0.06),
    0 1px 0 rgba(255, 255, 255, 0.82);
}

html.dark .tc-viewport-switch,
html[data-color-mode="dark"] .tc-viewport-switch {
  background: rgba(0, 0, 0, 0.32);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.40);
}

.tc-viewport-glider {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: calc(50% - 2px);
  border-radius: 6px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(244, 249, 254, 0.90) 100%);
  border: 1px solid rgba(255, 255, 255, 0.98);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 3px 9px -2px rgba(15, 23, 42, 0.11),
    0 0 0 0.5px rgba(15, 23, 42, 0.055);
  pointer-events: none;
  z-index: 0;
  transform: translate3d(0, 0, 0);
  transition: transform 300ms cubic-bezier(0.32, 1.32, 0.48, 1);
}

.tc-viewport-glider.is-mobile {
  transform: translate3d(100%, 0, 0);
}

html.dark .tc-viewport-glider,
html[data-color-mode="dark"] .tc-viewport-glider {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.09) 100%);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.20),
    0 3px 10px -2px rgba(0, 0, 0, 0.46);
}

.tc-seg-btn {
  position: relative;
  z-index: 1;
  height: 24px;
  padding: 0 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #71717a;
  font-size: 12px;
  font-weight: 400;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.14s ease;
}

.tc-seg-btn:hover {
  color: #18181b;
}

.tc-seg-btn.is-active {
  color: #18181b;
  font-weight: 500;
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

/* Topbar Right: Monochrome Ceramic Inspector Open Trigger (when collapsed) */
.tc-topbar-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
}

.tc-inspector-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px 0 9px;
  border-radius: 8px;
  border: 1px solid rgba(24, 24, 27, 0.13);
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.99) 0%, rgba(246, 245, 241, 0.95) 100%);
  color: #18181b;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 6px -2px rgba(15, 23, 42, 0.10),
    0 0 0 0.5px rgba(15, 23, 42, 0.04);
  transition:
    background 200ms ease,
    border-color 200ms ease,
    color 180ms ease,
    box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1.35, 0.36, 1);
}

.tc-inspector-toggle:hover {
  background: #ffffff;
  border-color: rgba(24, 24, 27, 0.24);
  color: #09090b;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 4px 10px -2px rgba(24, 24, 27, 0.13);
}

.tc-inspector-toggle:active {
  transform: scale(0.96);
}

.tc-inspector-toggle:focus-visible {
  outline: 2px solid rgba(24, 24, 27, 0.45);
  outline-offset: 2px;
}

html.dark .tc-inspector-toggle,
html[data-color-mode="dark"] .tc-inspector-toggle {
  background: var(--surface-elevated, #2e2e2b);
  border-color: var(--border-color, rgba(255, 255, 255, 0.18));
  color: var(--text-main, #f2f0ea);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    inset 0 -1px 0 rgba(0, 0, 0, 0.28),
    0 2px 8px -2px rgba(0, 0, 0, 0.40);
}

html.dark .tc-inspector-toggle:hover,
html[data-color-mode="dark"] .tc-inspector-toggle:hover {
  background: var(--surface-hover, #383834);
  border-color: rgba(255, 255, 255, 0.30);
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    inset 0 -1px 0 rgba(0, 0, 0, 0.28),
    0 6px 16px -4px rgba(0, 0, 0, 0.44);
}

html.dark .tc-inspector-toggle:focus-visible,
html[data-color-mode="dark"] .tc-inspector-toggle:focus-visible {
  outline-color: rgba(255, 255, 255, 0.45);
}

/* ============================================================================
   3-Pane Workspace
   ============================================================================ */
.tc-workspace {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

/* ============================================================================
   Pane 1: Minimalist Theme List Rail
   ============================================================================ */
.tc-rail {
  width: 248px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #faf9f6;
  border-right: 1px solid rgba(24, 24, 27, 0.075);
  min-height: 0;
}

html.dark .tc-rail,
html[data-color-mode="dark"] .tc-rail {
  background: var(--surface-base, #1c1c1a);
  border-right-color: var(--border-subtle, rgba(255, 255, 255, 0.075));
}

.tc-rail-controls {
  padding: 10px 10px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-bottom: 1px solid rgba(24, 24, 27, 0.075);
  flex-shrink: 0;
}

html.dark .tc-rail-controls,
html[data-color-mode="dark"] .tc-rail-controls {
  border-bottom-color: rgba(255, 255, 255, 0.075);
}

.tc-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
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
  background: rgba(24, 24, 27, 0.045);
  border: 1px solid transparent;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.tc-search-box:focus-within {
  background: #ffffff;
  border-color: rgba(24, 24, 27, 0.22);
}

html.dark .tc-search-box,
html[data-color-mode="dark"] .tc-search-box {
  background: var(--surface-input, #252522);
  border-color: transparent;
}

html.dark .tc-search-box:focus-within,
html[data-color-mode="dark"] .tc-search-box:focus-within {
  background: var(--surface-input-focus, #2b2b27);
  border-color: var(--brand-primary-border, rgba(255, 255, 255, 0.22));
}

.tc-search-icon {
  color: #9e9b93;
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
  color: #9e9b93;
}

.tc-search-clear {
  border: none;
  background: transparent;
  color: #9e9b93;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tc-search-clear:hover {
  color: #18181b;
}

html.dark .tc-search-clear:hover,
html[data-color-mode="dark"] .tc-search-clear:hover {
  color: #f4f3ef;
}

.tc-new-theme-btn {
  position: relative;
  overflow: hidden;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.09);
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.98) 0%, rgba(248, 247, 243, 0.94) 100%);
  color: #334155;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    0 2px 6px -2px rgba(15, 23, 42, 0.09);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 200ms ease,
    box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 200ms ease,
    color 180ms ease,
    transform 260ms cubic-bezier(0.22, 1.35, 0.36, 1);
}

.tc-new-theme-btn::after {
  content: '';
  position: absolute;
  inset: -20%;
  background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.65) 50%, transparent 70%);
  transform: translate3d(-120%, 0, 0) rotate(12deg);
  transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.tc-new-theme-icon {
  position: relative;
  z-index: 1;
  transition: transform 300ms cubic-bezier(0.22, 1.38, 0.36, 1);
}

.tc-new-theme-btn:hover {
  border-color: rgba(24, 24, 27, 0.22);
  background: #ffffff;
  color: #18181b;
  transform: translateY(-1px) scale(1.05);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 4px 10px -2px rgba(24, 24, 27, 0.12);
}

.tc-new-theme-btn:hover::after {
  transform: translate3d(120%, 0, 0) rotate(12deg);
}

.tc-new-theme-btn:hover .tc-new-theme-icon {
  transform: rotate(90deg);
}

.tc-new-theme-btn:active {
  transform: scale(0.92);
}

.tc-new-theme-btn:active .tc-new-theme-icon {
  transform: rotate(180deg) scale(0.92);
}

.tc-new-theme-btn:focus-visible {
  outline: 2px solid #0f766e;
  outline-offset: 2px;
}

html.dark .tc-new-theme-btn,
html[data-color-mode="dark"] .tc-new-theme-btn {
  border-color: var(--border-color, rgba(255, 255, 255, 0.20));
  background: var(--surface-elevated, #32322f);
  color: var(--text-main, #e6e4de);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    inset 0 -1px 0 rgba(0, 0, 0, 0.28),
    0 2px 8px -2px rgba(0, 0, 0, 0.40);
}

html.dark .tc-new-theme-btn::after,
html[data-color-mode="dark"] .tc-new-theme-btn::after {
  background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.22) 50%, transparent 70%);
}

html.dark .tc-new-theme-btn:hover,
html[data-color-mode="dark"] .tc-new-theme-btn:hover {
  border-color: rgba(255, 255, 255, 0.32);
  background: var(--surface-hover, #3e3e3a);
  color: var(--text-main, #f4f2ec);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    inset 0 -1px 0 rgba(0, 0, 0, 0.28),
    0 6px 16px -4px rgba(0, 0, 0, 0.42);
}

/* Minimalist Hairline Underline Tabs */
.tc-tabs {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 2px;
}

.tc-tab {
  position: relative;
  height: 30px;
  padding: 0 2px;
  border: none;
  background: transparent;
  color: #8a877f;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition: color 0.14s ease;
}

.tc-tab:hover {
  color: #18181b;
}

.tc-tab.is-active {
  color: #18181b;
  font-weight: 600;
}

.tc-tab.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1.5px;
  border-radius: 1px;
  background: #18181b;
}

html.dark .tc-tab,
html[data-color-mode="dark"] .tc-tab {
  color: #8d8a82;
}

html.dark .tc-tab:hover,
html.dark .tc-tab.is-active,
html[data-color-mode="dark"] .tc-tab:hover,
html[data-color-mode="dark"] .tc-tab.is-active {
  color: #f4f3ef;
}

html.dark .tc-tab.is-active::after,
html[data-color-mode="dark"] .tc-tab.is-active::after {
  background: #eae8e2;
}

.tc-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.65;
}

/* Scrollable Single-Column List with Ultra-Thin Quiet Scrollbar */
.tc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 8px 18px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}

.tc-list:hover {
  scrollbar-color: rgba(24, 24, 27, 0.16) transparent;
}

.tc-list::-webkit-scrollbar {
  width: 5px;
}

.tc-list::-webkit-scrollbar-track {
  background: transparent;
}

.tc-list::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 999px;
}

.tc-list:hover::-webkit-scrollbar-thumb {
  background: rgba(24, 24, 27, 0.16);
}

html.dark .tc-list:hover,
html[data-color-mode="dark"] .tc-list:hover {
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
}

html.dark .tc-list:hover::-webkit-scrollbar-thumb,
html[data-color-mode="dark"] .tc-list:hover::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.16);
}

.tc-section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #8a877f;
}

.tc-section-heading:first-child {
  padding-top: 2px;
}

.tc-section-num {
  font-variant-numeric: tabular-nums;
  opacity: 0.68;
}

/* Minimalist Theme Row */
.tc-item {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: 7px;
  border: 1px solid transparent;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.tc-item:hover {
  background: rgba(24, 24, 27, 0.045);
}

.tc-item.is-selected {
  background: rgba(15, 118, 110, 0.08);
  border-color: rgba(15, 118, 110, 0.22);
}

html.dark .tc-item:hover,
html[data-color-mode="dark"] .tc-item:hover {
  background: rgba(255, 255, 255, 0.05);
}

html.dark .tc-item.is-selected,
html[data-color-mode="dark"] .tc-item.is-selected {
  background: var(--brand-primary-subtle, rgba(45, 212, 191, 0.11));
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.26));
}

.tc-item-trigger {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 8px;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  cursor: pointer;
  color: inherit;
}

/* Clean Minimal Paper + Accent Bar Swatch */
.tc-swatch {
  width: 15px;
  height: 15px;
  border-radius: 4px;
  border: 1px solid rgba(24, 24, 27, 0.14);
  overflow: hidden;
  display: flex;
  align-items: stretch;
  flex-shrink: 0;
  box-sizing: border-box;
}

.tc-swatch.is-dark {
  border-color: rgba(255, 255, 255, 0.22);
}

.tc-swatch-accent {
  width: 4px;
  height: 100%;
  flex-shrink: 0;
}

.tc-theme-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 450;
  line-height: 1.3;
  color: #27272a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tc-item.is-selected .tc-theme-name {
  color: #0f766e;
  font-weight: 600;
}

html.dark .tc-theme-name,
html[data-color-mode="dark"] .tc-theme-name {
  color: #dedbd2;
}

html.dark .tc-item.is-selected .tc-theme-name,
html[data-color-mode="dark"] .tc-item.is-selected .tc-theme-name {
  color: var(--brand-primary, #2dd4bf);
}

.tc-current-tag {
  font-size: 11px;
  font-weight: 500;
  color: #8a877f;
  flex-shrink: 0;
}

.tc-item.is-selected .tc-current-tag {
  color: #0f766e;
}

html.dark .tc-item.is-selected .tc-current-tag,
html[data-color-mode="dark"] .tc-item.is-selected .tc-current-tag {
  color: var(--brand-primary, #2dd4bf);
}

.tc-item:hover .tc-current-tag,
.tc-item:focus-within .tc-current-tag {
  display: none;
}

/* Quiet Hover Actions */
.tc-item-actions {
  display: none;
  align-items: center;
  gap: 1px;
  padding-right: 4px;
  flex-shrink: 0;
}

.tc-item:hover .tc-item-actions,
.tc-item:focus-within .tc-item-actions {
  display: inline-flex;
}

.tc-icon-btn {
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

.tc-icon-btn:hover {
  background: rgba(24, 24, 27, 0.08);
  color: #18181b;
}

.tc-icon-btn.is-confirm {
  color: #0f766e;
}

.tc-icon-btn.is-danger:hover {
  background: rgba(220, 38, 38, 0.1);
  color: #dc2626;
}

html.dark .tc-icon-btn,
html[data-color-mode="dark"] .tc-icon-btn {
  color: #a1a09a;
}

html.dark .tc-icon-btn:hover,
html[data-color-mode="dark"] .tc-icon-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f4f3ef;
}

html.dark .tc-icon-btn.is-confirm,
html[data-color-mode="dark"] .tc-icon-btn.is-confirm {
  color: var(--brand-primary, #2dd4bf);
}

html.dark .tc-icon-btn.is-danger:hover,
html[data-color-mode="dark"] .tc-icon-btn.is-danger:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #f87171;
}

/* Inline Rename */
.tc-rename-box {
  width: 100%;
  padding: 5px 6px;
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
  border: 1px solid rgba(15, 118, 110, 0.45);
  background: #ffffff;
  color: #18181b;
  font-size: 12.5px;
  outline: none;
}

html.dark .tc-rename-input,
html[data-color-mode="dark"] .tc-rename-input {
  background: var(--surface-input, #181816);
  border-color: var(--brand-primary-border, rgba(45, 212, 191, 0.45));
  color: var(--text-main, #f5f4f0);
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
  padding: 32px 14px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.tc-empty-title {
  margin: 0;
  font-size: 12.5px;
  color: #8a877f;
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
  background: var(--surface-elevated, #252522);
  border-color: var(--border-color, rgba(255, 255, 255, 0.14));
  color: var(--text-main, #eae8e2);
}

/* ============================================================================
   Pane 2: Calm Recessed Editorial Preview Stage
   ============================================================================ */
.tc-canvas {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #eeede8;
  position: relative;
}

html.dark .tc-canvas,
html[data-color-mode="dark"] .tc-canvas {
  background: var(--surface-canvas, #141413);
}

.tc-fallback-note {
  flex-shrink: 0;
  text-align: center;
  padding: 8px 16px 0;
  font-size: 11.5px;
  color: #8a877f;
}

.tc-preview-stage {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 10px 14px;
  display: flex;
  justify-content: center;
}

.tc-preview-stage.is-mobile {
  padding: 10px 16px;
}

.tc-preview-frame {
  width: 100%;
  max-width: 860px;
  height: 100%;
  min-height: 0;
  border-radius: 6px;
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.075);
  box-shadow:
    0 10px 26px -14px rgba(24, 24, 27, 0.10),
    0 1px 4px -1px rgba(24, 24, 27, 0.04);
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

.tc-preview-frame :deep(.preview-scroll-quick-btn) {
  opacity: 0.88;
  border-color: rgba(24, 24, 27, 0.13);
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(246, 245, 241, 0.94) 100%);
  color: #52525b;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 2px 8px -2px rgba(15, 23, 42, 0.12);
}

.tc-preview-frame :deep(.preview-scroll-quick-btn:hover) {
  opacity: 1;
  background: #ffffff;
  color: #18181b;
  border-color: rgba(24, 24, 27, 0.24);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    0 4px 12px -2px rgba(24, 24, 27, 0.15);
}

html.dark .tc-preview-frame :deep(.preview-scroll-quick-btn),
html[data-color-mode="dark"] .tc-preview-frame :deep(.preview-scroll-quick-btn) {
  background: var(--surface-elevated, #2e2e2b);
  border-color: var(--border-color, rgba(255, 255, 255, 0.18));
  color: var(--text-secondary, #d6d3cb);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 3px 10px -2px rgba(0, 0, 0, 0.44);
}

html.dark .tc-preview-frame :deep(.preview-scroll-quick-btn:hover),
html[data-color-mode="dark"] .tc-preview-frame :deep(.preview-scroll-quick-btn:hover) {
  background: var(--surface-hover, #383834);
  border-color: rgba(255, 255, 255, 0.30);
  color: #ffffff;
}

.tc-preview-frame.is-mobile :deep(.preview-body.is-wechat-wrapper) {
  padding: 8px 16px 16px;
  align-items: flex-start;
}

.tc-preview-frame.is-mobile :deep(.preview-content-frame.wechat-phone-frame) {
  height: clamp(744px, calc(100vh - 96px), 840px);
  min-height: 744px;
  margin: auto;
}

html.dark .tc-preview-frame,
html[data-color-mode="dark"] .tc-preview-frame {
  background: var(--surface-subtle, #1f1f1d);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.09));
  box-shadow:
    0 18px 42px -16px rgba(0, 0, 0, 0.55),
    0 0 0 1px rgba(0, 0, 0, 0.25);
}

html.dark .tc-preview-frame.is-mobile,
html[data-color-mode="dark"] .tc-preview-frame.is-mobile {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}

/* ============================================================================
   Pane 3: Docked Theme Inspector — Harmonized Action Hierarchy
   ============================================================================ */
.tc-inspector {
  width: 356px;
  flex-shrink: 0;
  min-height: 0;
  height: 100%;
  background: #faf9f6;
  border-left: 1px solid rgba(24, 24, 27, 0.075);
  overflow: hidden;
}

html.dark .tc-inspector,
html[data-color-mode="dark"] .tc-inspector {
  background: var(--surface-base, #1c1c1a);
  border-left-color: var(--border-subtle, rgba(255, 255, 255, 0.075));
}

/* Seamlessly align embedded customizer surfaces */
.tc-inspector :deep(.theme-customizer-panel.is-embedded) {
  background: #faf9f6;
}

.tc-inspector :deep(.customizer-footer) {
  background: #faf9f6;
  border-top-color: rgba(24, 24, 27, 0.075);
}

html.dark .tc-inspector :deep(.theme-customizer-panel.is-embedded),
html[data-color-mode="dark"] .tc-inspector :deep(.theme-customizer-panel.is-embedded) {
  background: var(--surface-base, #1c1c1a);
}

html.dark .tc-inspector :deep(.customizer-footer),
html[data-color-mode="dark"] .tc-inspector :deep(.customizer-footer) {
  background: var(--surface-base, #1c1c1a);
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.075));
}

/* ============================================================================
   Inline Create / Save-As Modal
   ============================================================================ */
.tc-modal-overlay {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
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
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.08);
  box-shadow: 0 24px 56px -16px rgba(15, 23, 42, 0.24);
  overflow: hidden;
}

html.dark .tc-modal-card,
html[data-color-mode="dark"] .tc-modal-card {
  background: var(--surface-modal-solid, #222220);
  border-color: var(--border-color, rgba(255, 255, 255, 0.11));
  box-shadow: 0 28px 60px -16px rgba(0, 0, 0, 0.65);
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
  color: #f4f3ef;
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
  color: #a1a09a;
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
  border-color: #0f766e;
}

html.dark .tc-text-input,
html[data-color-mode="dark"] .tc-text-input {
  background: var(--surface-input, #181816);
  border-color: var(--border-color, rgba(255, 255, 255, 0.16));
  color: var(--text-main, #f5f4f0);
}

html.dark .tc-text-input:focus,
html[data-color-mode="dark"] .tc-text-input:focus {
  border-color: var(--brand-primary, #2dd4bf);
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

html.dark .tc-btn-cancel:hover,
html[data-color-mode="dark"] .tc-btn-cancel:hover {
  background: rgba(255, 255, 255, 0.07);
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
  background: #27272a;
}

html.dark .tc-btn-submit,
html[data-color-mode="dark"] .tc-btn-submit {
  background: var(--btn-primary-bg, #eae8e2);
  color: var(--btn-primary-text, #141413);
}

html.dark .tc-btn-submit:hover,
html[data-color-mode="dark"] .tc-btn-submit:hover {
  background: var(--btn-primary-hover, #f5f4f0);
}

/* ============================================================================
   Responsive Collapse
   ============================================================================ */
@media (max-width: 1180px) {
  .tc-rail {
    width: 228px;
  }
  .tc-inspector {
    width: 328px;
  }
  .tc-seg-label {
    display: none;
  }
  .tc-seg-btn {
    padding: 0 9px;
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
    max-height: 260px;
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
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    row-gap: 8px;
  }
  .tc-topbar-left {
    flex: 1;
  }
  .tc-topbar-right {
    width: auto;
    justify-content: flex-end;
    gap: 6px;
  }
}
</style>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { X, ChevronLeft, ChevronRight, Copy, Check, CornerDownLeft } from '@lucide/vue';
import 'katex/dist/katex.min.css';
import {
  MARKDOWN_SYNTAX_CATALOG,
  getMarkdownSyntaxById,
  getAdjacentSyntaxId
} from '../utils/markdownSyntaxCatalog';
import { getCompiledWeChatPreviewHtml } from '../utils/previewCompiler';
import { sanitizeWeChatHtml } from '../utils/sanitizeHtml';
import { getCodeThemeStyles } from '../utils/codeThemes';
import { themes } from '../utils/themePresets';
import { writeTextToClipboard } from '../utils/clipboard';
import { hasLikelyLatexMath } from '../utils/previewCache';
import {
  MERMAID_INIT_CONFIG,
  decodeMermaidCode,
  renderMathElementsWithKatex,
  renderMermaidNodeList
} from '../utils/mathAndMermaid';

const props = defineProps({
  visible: { type: Boolean, default: false },
  syntaxId: { type: String, default: 'headings' },
  themeId: { type: String, default: 'raw-markdown' },
  codeThemeId: { type: String, default: 'mdnice-classic' },
  customStyles: { type: Object, default: null }
});

const emit = defineEmits(['update:syntaxId', 'close', 'copy', 'insert']);

const activeVariantId = ref('');
const copiedState = ref(false);
const insertedState = ref(false);
const previewRef = ref(null);

let copiedTimer = null;
let insertedTimer = null;
let katexLib = null;
let katexAutoRender = null;
let mermaidLib = null;
let enhanceSeq = 0;

const currentItem = computed(() => getMarkdownSyntaxById(props.syntaxId));

const currentIndex = computed(() => {
  const idx = MARKDOWN_SYNTAX_CATALOG.findIndex((i) => i.id === currentItem.value.id);
  return idx === -1 ? 0 : idx;
});

watch(
  () => currentItem.value.id,
  () => {
    activeVariantId.value = currentItem.value.variants[0]?.id || '';
    copiedState.value = false;
    insertedState.value = false;
  },
  { immediate: true }
);

const currentVariant = computed(() => {
  const variants = currentItem.value.variants || [];
  return variants.find((v) => v.id === activeVariantId.value) || variants[0];
});

const activeThemeName = computed(() => {
  const found = themes.find((t) => t.id === props.themeId);
  return found?.name || '默认排版';
});

const effectiveCodeThemeId = computed(
  () => props.customStyles?.code?.codeThemeId || props.codeThemeId || 'mdnice-classic'
);

const codeThemeVars = computed(() => getCodeThemeStyles(effectiveCodeThemeId.value));

const compiledPreviewHtml = computed(() => {
  if (!props.visible || !currentVariant.value?.markdown) return '';
  const compiled = getCompiledWeChatPreviewHtml({
    markdown: currentVariant.value.markdown,
    themeId: props.themeId || 'raw-markdown',
    codeThemeId: effectiveCodeThemeId.value,
    customStyles: props.customStyles || null
  });
  return sanitizeWeChatHtml(compiled);
});

async function enhancePreviewDom() {
  const seq = ++enhanceSeq;
  await nextTick();
  if (seq !== enhanceSeq || !props.visible || !previewRef.value) return;

  const container = previewRef.value;
  const hasMathWrapper = Boolean(container.querySelector('.math-inline, .math-block'));
  const text = container.textContent || '';
  if (hasMathWrapper || hasLikelyLatexMath(text)) {
    try {
      if (!katexLib) {
        katexLib = (await import('katex')).default;
      }
      if (!katexAutoRender) {
        katexAutoRender = (await import('katex/dist/contrib/auto-render.js')).default;
      }
      if (seq !== enhanceSeq || !props.visible || !previewRef.value) return;
      renderMathElementsWithKatex(container, katexLib, katexAutoRender);
    } catch {
      // ignore katex fallback error
    }
  }

  const mermaidNodes = Array.from(container.querySelectorAll('.mermaid'));
  if (mermaidNodes.length > 0) {
    try {
      if (!mermaidLib) {
        mermaidLib = (await import('mermaid')).default;
        mermaidLib.initialize(MERMAID_INIT_CONFIG);
      }
      if (seq !== enhanceSeq || !props.visible || !previewRef.value) return;
      const items = mermaidNodes
        .map((node) => {
          const encoded = node.getAttribute('data-original-code');
          const code = decodeMermaidCode(encoded, node.textContent || '').trim();
          node.textContent = code;
          node.removeAttribute('data-processed');
          node.removeAttribute('data-mermaid-error');
          return { node, code };
        })
        .filter((item) => item.code);

      await renderMermaidNodeList(mermaidLib, items, {
        shouldAbort: () => seq !== enhanceSeq || !props.visible || !previewRef.value
      });
    } catch {
      // ignore mermaid render fallback
    }
  }
}

watch(
  [() => props.visible, compiledPreviewHtml],
  ([vis]) => {
    if (vis) {
      void enhancePreviewDom();
    }
  },
  { immediate: true }
);

function goRelative(delta) {
  const nextId = getAdjacentSyntaxId(currentItem.value.id, delta);
  emit('update:syntaxId', nextId);
}

async function handleCopy() {
  const snippet = currentVariant.value?.markdown || '';
  if (!snippet) return;
  try {
    await writeTextToClipboard(snippet);
    copiedState.value = true;
    if (copiedTimer) clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copiedState.value = false;
    }, 1600);
    emit('copy', { syntaxId: currentItem.value.id, markdown: snippet });
  } catch {
    // clipboard error ignored silently
  }
}

function handleInsert() {
  const snippet = currentVariant.value?.markdown || '';
  if (!snippet) return;
  insertedState.value = true;
  if (insertedTimer) clearTimeout(insertedTimer);
  insertedTimer = setTimeout(() => {
    insertedState.value = false;
  }, 1200);
  emit('insert', { syntaxId: currentItem.value.id, markdown: snippet });
}

function handleKeydown(e) {
  if (!props.visible) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (copiedTimer) clearTimeout(copiedTimer);
  if (insertedTimer) clearTimeout(insertedTimer);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="syntax-drawer">
      <div
        v-if="visible"
        class="syntax-drawer-backdrop"
        @click.self="emit('close')"
        role="presentation"
      >
        <aside
          class="syntax-drawer-panel"
          role="dialog"
          aria-modal="true"
          :aria-label="`语法预览：${currentItem.title}`"
        >
          <!-- Header -->
          <header class="syntax-drawer-header">
            <div class="syntax-drawer-nav">
              <button
                type="button"
                class="syntax-nav-btn"
                @click="goRelative(-1)"
                title="上一条语法"
                aria-label="上一条语法"
              >
                <ChevronLeft :size="15" />
              </button>
              <span class="syntax-nav-counter">
                {{ currentIndex + 1 }} / {{ MARKDOWN_SYNTAX_CATALOG.length }}
              </span>
              <button
                type="button"
                class="syntax-nav-btn"
                @click="goRelative(1)"
                title="下一条语法"
                aria-label="下一条语法"
              >
                <ChevronRight :size="15" />
              </button>
            </div>
            <button
              type="button"
              class="syntax-close-btn"
              @click="emit('close')"
              aria-label="关闭语法预览"
            >
              <X :size="16" />
            </button>
          </header>

          <!-- Scrollable Content -->
          <div class="syntax-drawer-body">
            <div class="syntax-intro-block">
              <div class="syntax-title-row">
                <h2 class="syntax-title">{{ currentItem.title }}</h2>
                <code class="syntax-hint-inline">{{ currentItem.syntaxHint }}</code>
              </div>
              <p class="syntax-desc">{{ currentItem.description }}</p>
            </div>

            <!-- Variant Tabs (only when multiple variants) -->
            <div
              v-if="currentItem.variants.length > 1"
              class="syntax-variant-tabs"
              :class="{ 'is-multi-wrap': currentItem.variants.length > 4 }"
              role="tablist"
              aria-label="语法变体切换"
            >
              <button
                v-for="v in currentItem.variants"
                :key="v.id"
                type="button"
                role="tab"
                class="syntax-variant-tab"
                :class="{ 'is-active': currentVariant?.id === v.id }"
                :aria-selected="currentVariant?.id === v.id"
                @click="activeVariantId = v.id"
              >
                {{ v.label }}
              </button>
            </div>

            <!-- Markdown Source Card -->
            <section class="syntax-section-block">
              <div class="syntax-section-head">
                <span class="syntax-section-title">Markdown 写法</span>
                <button
                  type="button"
                  class="syntax-inline-copy-btn"
                  @click="handleCopy"
                >
                  <Check v-if="copiedState" :size="12" />
                  <Copy v-else :size="12" />
                  <span>{{ copiedState ? '已复制' : '复制' }}</span>
                </button>
              </div>
              <pre class="syntax-source-pre"><code>{{ currentVariant?.markdown || '' }}</code></pre>
            </section>

            <!-- Live Render Preview Card -->
            <section class="syntax-section-block">
              <div class="syntax-section-head">
                <span class="syntax-section-title">排版效果预览</span>
                <span class="syntax-theme-note">当前主题 · {{ activeThemeName }}</span>
              </div>
              <div class="syntax-preview-stage">
                <div
                  ref="previewRef"
                  class="syntax-preview-paper preview-body wechat-body"
                  :style="codeThemeVars"
                  v-html="compiledPreviewHtml"
                ></div>
              </div>
            </section>
          </div>

          <!-- Sticky Action Footer -->
          <footer class="syntax-drawer-footer">
            <button
              type="button"
              class="syntax-btn-secondary"
              @click="handleCopy"
            >
              <Check v-if="copiedState" :size="14" />
              <Copy v-else :size="14" />
              <span>{{ copiedState ? '已复制语法' : '复制语法' }}</span>
            </button>
            <button
              type="button"
              class="syntax-btn-primary"
              @click="handleInsert"
            >
              <Check v-if="insertedState" :size="14" />
              <CornerDownLeft v-else :size="14" />
              <span>{{ insertedState ? '已插入编辑器' : '插入到编辑器' }}</span>
            </button>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.syntax-drawer-backdrop {
  position: fixed;
  top: var(--desktop-titlebar-offset, 0px);
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2600;
  background: rgba(15, 23, 42, 0.24);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  display: flex;
  justify-content: flex-end;
}

.syntax-drawer-panel {
  width: min(500px, 100vw);
  height: 100%;
  background: var(--glass-modal-bg);
  -webkit-backdrop-filter: var(--glass-modal-blur);
  backdrop-filter: var(--glass-modal-blur);
  border-left: 1px solid var(--glass-modal-border);
  box-shadow: var(--glass-modal-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif);
}

html.has-desktop-titlebar .syntax-drawer-panel {
  border-top-left-radius: 12px;
  border-top: 1px solid var(--glass-modal-border);
}

html.dark .syntax-drawer-panel,
html[data-color-mode="dark"] .syntax-drawer-panel {
  background: var(--glass-modal-bg);
  border-left-color: var(--glass-modal-border);
  box-shadow: var(--glass-modal-shadow);
}

.syntax-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle, #edf1f7);
  background: rgba(255, 255, 255, 0.5);
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

html.dark .syntax-drawer-header,
html[data-color-mode="dark"] .syntax-drawer-header {
  background: rgba(255, 255, 255, 0.025);
  border-bottom-color: rgba(255, 255, 255, 0.08);
}

.syntax-drawer-nav {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.syntax-nav-btn {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid var(--border-color, #e2e8f0);
  background: transparent;
  color: var(--text-muted, #64748b);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.syntax-nav-btn:hover {
  background: var(--bg-capsule, #f1f5f9);
  color: var(--text-main, #0f172a);
}

html.dark .syntax-nav-btn {
  border-color: rgba(255, 255, 255, 0.12);
  color: #94a3b8;
}

html.dark .syntax-nav-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
}

.syntax-nav-counter {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted, #64748b);
  min-width: 44px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.syntax-close-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748b);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.syntax-close-btn:hover {
  background: #f1f5f9;
  color: #0f172a;
}

html.dark .syntax-close-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
}

.syntax-drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 18px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.syntax-intro-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.syntax-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.syntax-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--text-main, #0f172a);
  letter-spacing: -0.01em;
}

html.dark .syntax-title {
  color: #f8fafc;
}

.syntax-hint-inline {
  font-family: 'SF Mono', 'JetBrains Mono', Consolas, monospace;
  font-size: 11.5px;
  color: var(--text-muted, #64748b);
  background: transparent;
  padding: 0;
}

.syntax-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-muted, #64748b);
}

html.dark .syntax-desc {
  color: #94a3b8;
}

.syntax-variant-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: var(--bg-capsule, #f1f5f9);
  border: 1px solid var(--border-subtle, #e2e8f0);
}

.syntax-variant-tabs.is-multi-wrap {
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px;
}

html.dark .syntax-variant-tabs {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.08);
}

.syntax-variant-tab {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748b);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  white-space: nowrap;
}

.syntax-variant-tabs.is-multi-wrap .syntax-variant-tab {
  flex: 0 0 auto;
  padding: 4px 9px;
  font-size: 11.5px;
}

.syntax-variant-tab:hover:not(.is-active) {
  color: var(--text-main, #0f172a);
}

.syntax-variant-tab.is-active {
  background: #ffffff;
  color: var(--text-main, #0f172a);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

html.dark .syntax-variant-tab.is-active {
  background: var(--surface-elevated, #2c2c2a);
  color: var(--text-main, #f5f4f0);
}

.syntax-section-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.syntax-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.syntax-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main, #334155);
}

html.dark .syntax-section-title {
  color: #e2e8f0;
}

.syntax-theme-note {
  font-size: 11.5px;
  color: var(--text-muted, #64748b);
}

.syntax-inline-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-color, #e2e8f0);
  background: transparent;
  color: var(--text-muted, #64748b);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.syntax-inline-copy-btn:hover {
  background: var(--bg-capsule, #f1f5f9);
  color: var(--text-main, #0f172a);
}

html.dark .syntax-inline-copy-btn {
  border-color: rgba(255, 255, 255, 0.12);
  color: #94a3b8;
}

html.dark .syntax-inline-copy-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
}

.syntax-source-pre {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  color: #1e293b;
  font-family: 'SF Mono', 'JetBrains Mono', Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

html.dark .syntax-source-pre {
  background: var(--surface-input, #181816);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  color: var(--text-main, #e7e5e0);
}

.syntax-preview-stage {
  border-radius: 12px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  padding: 14px 16px;
  overflow-x: auto;
}

html.dark .syntax-preview-stage {
  border-color: rgba(255, 255, 255, 0.1);
  background: #ffffff;
}

.syntax-preview-paper {
  color: #2b2b2b;
  font-size: 14.5px;
  line-height: 1.75;
}

.syntax-preview-paper :deep(img:not(.math-inline-img):not(.math-block-img):not([data-katex])) {
  max-width: 100%;
  height: auto;
}

.syntax-preview-paper :deep(.math-inline) {
  display: inline-block !important;
  vertical-align: baseline !important;
  margin: 0 3px !important;
  white-space: nowrap;
  letter-spacing: normal !important;
  text-indent: 0 !important;
  line-height: 1.2 !important;
}

.syntax-preview-paper :deep(.math-block) {
  display: block !important;
  margin: 1.2em 0 !important;
  text-align: center !important;
  overflow-x: auto;
  letter-spacing: normal !important;
  text-indent: 0 !important;
}

.syntax-preview-paper :deep(.katex) {
  display: inline-block;
  vertical-align: baseline;
  color: inherit;
  letter-spacing: normal;
  text-indent: 0;
}

.syntax-preview-paper :deep(.katex-display) {
  display: block;
  margin: 0.4em 0;
  text-align: center;
}

.syntax-preview-paper :deep(.math-inline-img) {
  display: inline-block !important;
  vertical-align: middle !important;
  margin: 0 4px !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}

.syntax-preview-paper :deep(.math-block-img) {
  display: block !important;
  margin: 16px auto !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}

.syntax-preview-paper :deep(.mermaid) {
  display: flex;
  justify-content: center;
  margin: 0.8em 0;
  width: 100%;
  overflow-x: auto;
}

.syntax-preview-paper :deep(.mermaid svg) {
  max-width: 100%;
  height: auto;
}

.syntax-preview-paper :deep(.mermaid foreignObject p),
.syntax-preview-paper :deep(.mermaid foreignObject div) {
  margin: 0 !important;
  padding: 0 !important;
  letter-spacing: normal !important;
  line-height: 1.35 !important;
  text-align: center !important;
}

.syntax-preview-paper :deep(.mermaid-render-error) {
  width: 100%;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  font-size: 12px;
  line-height: 1.5;
  text-align: left;
}

.syntax-preview-paper :deep(.mermaid-render-error-title) {
  font-weight: 700;
  margin-bottom: 3px;
}

.syntax-drawer-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--border-subtle, #edf1f7);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  flex-shrink: 0;
}

html.dark .syntax-drawer-footer {
  background: var(--surface-base, #242422);
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
}

.syntax-btn-secondary,
.syntax-btn-primary {
  position: relative;
  flex: 1;
  height: 36px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease, transform 0.14s var(--ease-spring);
}

.syntax-btn-secondary:active,
.syntax-btn-primary:active {
  transform: scale(0.95, 0.97);
}

.syntax-btn-secondary {
  border: 1px solid var(--border-color, #d8dee6);
  background: #ffffff;
  color: var(--text-main, #0f172a);
}

.syntax-btn-secondary:hover {
  background: #f8fafc;
}

html.dark .syntax-btn-secondary {
  background: var(--tile-bg);
  border: none;
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
}

html.dark .syntax-btn-secondary:hover {
  background: var(--tile-hover-bg);
}

.syntax-btn-primary {
  border: none;
  border-radius: var(--btn-primary-radius, 10px);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: var(--btn-primary-shadow);
}

.syntax-btn-primary:hover {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

/* Drawer Transition (Liquid Droplet Elastic Glide) */
.syntax-drawer-enter-active {
  transition: opacity 260ms var(--ease-out);
}

.syntax-drawer-leave-active {
  transition: opacity 190ms var(--ease-exit);
}

.syntax-drawer-enter-active .syntax-drawer-panel {
  transform-origin: right center;
  transition: transform 420ms cubic-bezier(0.20, 1.16, 0.30, 1), opacity 220ms var(--ease-out);
}

.syntax-drawer-leave-active .syntax-drawer-panel {
  transform-origin: right center;
  transition: transform 200ms var(--ease-exit), opacity 180ms var(--ease-exit);
}

.syntax-drawer-enter-from,
.syntax-drawer-leave-to {
  opacity: 0;
}

.syntax-drawer-enter-from .syntax-drawer-panel {
  transform: translate3d(100%, 0, 0) scaleX(0.95);
  opacity: 0.72;
}

.syntax-drawer-leave-to .syntax-drawer-panel {
  transform: translate3d(100%, 0, 0) scaleX(0.98);
  opacity: 0.6;
}

@media (max-width: 640px) {
  .syntax-drawer-panel {
    width: 100vw !important;
    max-width: 100vw !important;
    background: #F2F5F8;
    border-left: none;
  }

  html.dark .syntax-drawer-panel,
  html[data-color-mode="dark"] .syntax-drawer-panel {
    background: var(--surface-canvas, #20201e);
  }

  .syntax-drawer-header {
    padding: calc(12px + env(safe-area-inset-top, 0px)) 14px 10px;
    background: rgba(255, 255, 255, 0.92);
    border-bottom-color: rgba(15, 23, 42, 0.075);
  }

  html.dark .syntax-drawer-header,
  html[data-color-mode="dark"] .syntax-drawer-header {
    background: var(--surface-base, #242422);
    border-bottom-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  }

  .syntax-drawer-body {
    padding: 14px;
  }

  .syntax-source-pre {
    background: #ffffff;
    border-color: rgba(15, 23, 42, 0.08);
    border-radius: 14px;
  }

  html.dark .syntax-source-pre,
  html[data-color-mode="dark"] .syntax-source-pre {
    background: var(--surface-input, #181816);
    border-color: var(--border-subtle, rgba(255, 255, 255, 0.1));
    color: var(--text-main, #e7e5e0);
  }

  .syntax-preview-stage {
    border-radius: 16px;
    border-color: rgba(15, 23, 42, 0.08);
  }

  html.dark .syntax-preview-stage,
  html[data-color-mode="dark"] .syntax-preview-stage {
    background: var(--surface-subtle, #1c1c1a);
    border-color: var(--border-subtle, rgba(255, 255, 255, 0.1));
  }

  html.dark .syntax-preview-paper,
  html[data-color-mode="dark"] .syntax-preview-paper {
    color: var(--text-main, #e7e5e0);
  }

  .syntax-drawer-footer {
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom, 0px));
    background: rgba(255, 255, 255, 0.94);
    border-top-color: rgba(15, 23, 42, 0.075);
  }

  html.dark .syntax-drawer-footer,
  html[data-color-mode="dark"] .syntax-drawer-footer {
    background: var(--surface-base, #242422);
    border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  }

  .syntax-btn-secondary,
  .syntax-btn-primary {
    height: 40px;
    border-radius: 999px;
    transition: transform 240ms cubic-bezier(0.22, 1.15, 0.36, 1), opacity 160ms ease;
  }

  .syntax-btn-secondary:active,
  .syntax-btn-primary:active {
    transform: scale(0.95);
  }

  .syntax-btn-secondary {
    background: rgba(15, 23, 42, 0.055);
    border-color: rgba(15, 23, 42, 0.08);
    color: #0F172A;
  }

  html.dark .syntax-btn-secondary,
  html[data-color-mode="dark"] .syntax-btn-secondary {
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(255, 255, 255, 0.12);
    color: #F4F6F9;
  }

  .syntax-btn-primary {
    background: var(--btn-primary-bg);
    border-color: transparent;
    color: #ffffff;
    box-shadow: var(--btn-primary-shadow);
  }

  html.dark .syntax-btn-primary,
  html[data-color-mode="dark"] .syntax-btn-primary {
    background: var(--btn-primary-bg);
    color: #ffffff;
    box-shadow: var(--btn-primary-shadow);
  }
}
</style>

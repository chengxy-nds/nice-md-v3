<script setup>
import { ref, reactive, computed, defineAsyncComponent, onMounted, onUnmounted, watch, nextTick } from 'vue';
import {
  Menu, Search, Image, ImagePlus, BookOpen, Link, Upload, Trash2,
  Eye, EyeOff, Download, Undo2, Redo2, Code2, MoreHorizontal,
  ChevronDown, ChevronRight, FileCode, FileText, Globe, Settings, Check, X,
  History, Copy, Plus, Pencil, PenLine, ArrowLeftToLine, ArrowRightToLine, CircleX, ListX, Send, Palette,
  LayoutGrid, Maximize, Minimize, ScanSearch, Loader2
} from '@lucide/vue';
import { applyTheme, getThemeDefaultStyles, getThemeSavedStyles, groupThemesByCategory, themes as themePresets } from './utils/themePresets';
import { codeThemes } from './utils/codeThemes';
import { htmlToMarkdown } from './utils/htmlToMarkdown';
import { soundEngine } from './utils/synthAudio';
import { showConfirm } from './utils/confirmDialog';
import { applyGroupDeletion } from './utils/folderDelete';
import {
  normalizePaneVisibility,
  computeNextPaneVisibility,
  isMarkdownContentEmpty,
  resolvePaneVisibilityForDocument,
  resolvePaneVisibilityOnContentChange,
  resolvePaneVisibilityForThemePanel
} from './utils/paneLayout';
import { getDesktopTitleBarConfig, resolveDesktopPlatform } from './utils/desktopTitlebar';
import EditorPanel from './components/EditorPanel.vue';
import PreviewPanel from './components/PreviewPanel.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
import Sidebar from './components/Sidebar.vue';
import NavSidebar from './components/NavSidebar.vue';
import DocSaveStatus from './components/DocSaveStatus.vue';
import DesktopTitleBar from './components/DesktopTitleBar.vue';
import ZhuqueDetectCard from './components/ZhuqueDetectCard.vue';
import {
  ZHUQUE_CONFIG_UPDATED_EVENT,
  loadZhuqueConfig,
  isZhuqueReady,
  checkZhuqueProxyStatus,
  requestZhuqueDetect,
  filterZhuqueSegments,
  loadZhuqueHistory,
  appendZhuqueHistory,
  clearZhuqueHistory
} from './utils/zhuqueDetect';
import { compileToWeChatHtml, cleanEmptyListItems, stripOssProcessFromMarkdown } from './utils/wechatStyles';
import { loadDocImageOverrides, saveDocImageOverrides, normalizeDocImageOverrides } from './utils/imageOverrides';
import { getCompiledMarkdownHtml, getCompiledWeChatPreviewHtml, hasCompiledWeChatPreviewHtml } from './utils/previewCompiler';
import { writeTextToClipboard } from './utils/clipboard';
import { EDITOR_SETTINGS_UPDATED_EVENT, loadSyncScrollPreference } from './utils/editorPreferences';
import { ensureMarkdownExtensions, stripYamlFrontMatter } from './utils/markdownExtensions';
import { parseMarkdownWithDocToc, isDocTocToken, extractHeadingsFromTokens } from './utils/markdownToc';
import { marked } from 'marked';
import { fireConfetti } from './utils/celebrate';
import { defaultMarkdown } from './utils/defaultMarkdown';
import { normalizeBackgroundTemplateId } from './utils/materialTemplates';
import {
  MARKDOWN_SYNTAX_GROUPS,
  filterMarkdownSyntaxCatalog,
  getMarkdownSyntaxById
} from './utils/markdownSyntaxCatalog';
import SyntaxPreviewDrawer from './components/SyntaxPreviewDrawer.vue';
import HomeLandingView from './components/HomeLandingView.vue';
import BrandLogo from './components/BrandLogo.vue';
import EmptyWorkspaceIllustration from './components/EmptyWorkspaceIllustration.vue';
import WorkspaceBootLoader from './components/WorkspaceBootLoader.vue';
import { createSnapshot, getAllDocSnapshots, saveAllDocSnapshots, hydrateDocHistories } from './utils/docHistory';
import { loadCustomThemes, saveCustomThemes, mergeCustomThemes } from './utils/themePresets';
import { loadCustomPlatforms, mergeCustomPlatforms } from './utils/customPlatforms';
import { attachMobileLiquidRipples, getDropletGlideDirection } from './utils/liquidDroplet';
import { installLiquidGlassInteractions } from './utils/liquidGlassMotion';
import {
  computeHorizontalGliderMotion,
  resolveToolbarGliderTarget,
  getToolbarGliderTone,
} from './utils/toolbarHoverGlider';
import {
  measureToolbarBorderBoxWidth,
  resolveToolbarWidthTier,
} from './utils/toolbarLayout';
import { attachMobileViewportLock } from './utils/mobileViewportLock';
import {
  saveDocuments, normalizeDoc,
  saveGroups,
  hydrateWorkspaceDocumentsAndGroups,
  loadActiveDocId, saveActiveDocId,
  loadOpenTabs, hasPersistedOpenTabs, saveOpenTabs,
  loadSidebarVisible, saveSidebarVisible,
  generateId
} from './utils/docStorage';
import { prependImportedRootDocument } from './utils/importedArticleDoc';
import {
  getLocalFolderConfig,
  hasActiveLocalFolderSession,
  syncWorkspaceToLocalFolder,
  pickLocalStorageFolder,
  loadWorkspaceFromLocalFolder,
  restorePersistedLocalFolderHandle,
  sanitizeFolderSegment
} from './utils/localFolderStorage';
import { applyFolderDrop, moveDocToGroup, reorderDocRelativeToTarget } from './utils/groupTreeOrder';
import {
  shouldDeferDefaultSeed,
  shouldTriggerVisibilitySync
} from './utils/workspaceSyncState';
import {
  resolveBootLoadingState,
  computeBootRevealDelayMs
} from './utils/bootHydrationState';
import {
  triggerAutoSyncDebounced,
  triggerAutoSyncImmediate,
  isCloudSyncEnabled,
  isNeonSyncEnabled,
  isTidbSyncEnabled,
  getConfiguredCloudSyncInfo,
  pushAllToCloud,
  pullFromCloud,
  syncCloudBidirectional,
  realtimeSyncDoc,
  realtimeSyncGroup,
  flushPendingRealtimeSync,
  flushPendingAutoSync,
  realtimeDeleteDoc,
  realtimePermanentDeleteDoc,
  realtimePermanentDeleteDocsBatch,
  realtimeDeleteGroup,
  realtimeSyncHistory,
  realtimeDeleteHistory,
  realtimeSyncCustomTheme,
  realtimeDeleteCustomTheme
} from './utils/cloudSync';
import { filterOutTombstonedEntities } from './utils/syncTombstones';
import { getActiveStorageSummary, initStorageDefaultIfAvailable } from './utils/fileStorage';
import { unlockSecureCredentials } from './utils/secureCredentials';
import {
  getDesktopAppInfo,
  getSavedUpdateRepoOverride,
  getBuildTimeAppVersion,
  getBuildTimeRepoSlug,
  checkGithubReleaseUpdate,
  openExternalUrl
} from './utils/appUpdater';
import { logger } from './utils/logger.js';

function defineResilientAsyncComponent(loader, maxRetries = 4) {
  const loadWithRetry = async () => {
    let lastErr;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await loader();
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || err || '');
        const isTransient = /fetch|import|chunk|network|loading|504/i.test(msg);
        if (!isTransient || attempt >= maxRetries) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    throw lastErr;
  };

  return defineAsyncComponent({
    loader: loadWithRetry,
    onError(error, retry, fail, attempts) {
      const msg = String(error?.message || error || '');
      if (attempts <= maxRetries && /fetch|import|chunk|network|loading|504/i.test(msg)) {
        setTimeout(retry, 350 * attempts);
      } else {
        fail();
      }
    }
  });
}

const LaunchpadModal = defineResilientAsyncComponent(() => import('./components/LaunchpadModal.vue'));
const SettingsModal = defineResilientAsyncComponent(() => import('./components/SettingsModal.vue'));
const UpdateModal = defineResilientAsyncComponent(() => import('./components/UpdateModal.vue'));
const CoverCollageModal = defineResilientAsyncComponent(() => import('./components/CoverCollageModal.vue'));
const DocHistoryModal = defineResilientAsyncComponent(() => import('./components/DocHistoryModal.vue'));
const TemplateCenter = defineResilientAsyncComponent(() => import('./components/TemplateCenter.vue'));
const MaterialCenter = defineResilientAsyncComponent(() => import('./components/MaterialCenter.vue'));

// ── view & document state ──
const currentView = ref('editor'); // 'home' | 'editor' | 'templates' | 'materials'

function ensureActiveDoc() {
  if (!activeDocument.value) {
    handleCreateDoc(null);
  }
}

function handleInsertMaterial(htmlSnippet) {
  ensureActiveDoc();
  let snippet = htmlSnippet ? htmlSnippet.trim() : '';
  if (snippet && !snippet.includes('data-material="true"')) {
    snippet = snippet.replace(/^<([a-zA-Z0-9]+)/, '<$1 data-material="true"');
  }
  if (!markdownContent.value) {
    markdownContent.value = snippet;
  } else {
    markdownContent.value = markdownContent.value.trim() + '\n\n' + snippet;
  }
  currentView.value = 'editor';
  soundEngine.playChime();
}

function handleApplyBackground(mat) {
  ensureActiveDoc();
  const normId = normalizeBackgroundTemplateId(mat.id);
  const updatedStyles = JSON.parse(JSON.stringify(customStyles.value || {}));
  if (!updatedStyles.body) updatedStyles.body = {};
  updatedStyles.body.backgroundTexture = normId;
  updatedStyles.body.materialTemplateId = normId;
  customStyles.value = updatedStyles;
  currentView.value = 'editor';
  soundEngine.playChime();
}
const documents = ref([]);
const groups = ref([]);
const activeDocId = ref(null);
const activeDocImageOverrides = ref({});
const openTabIds = ref([]);
const tabsScrollRef = ref(null);
const sidebarVisible = ref(true);
const sidebarSlotRef = ref(null);
const workspaceGridRef = ref(null);
const sidebarMotion = ref('idle'); // 'idle' | 'opening' | 'closing'
const sidebarMotionActive = ref(false);
const sidebarAnimatingWidth = ref(260);
let sidebarMotionRaf = 0;
let sidebarMotionTimer = 0;

const activeDocument = computed(() =>
  documents.value.find(d => d.id === activeDocId.value)
);

const activeDocMap = computed(() => {
  const map = new Map();
  for (const doc of documents.value) {
    if (!doc.isDeleted && !doc.is_deleted) {
      map.set(doc.id, doc);
    }
  }
  return map;
});

const openTabs = computed(() =>
  openTabIds.value
    .map(id => activeDocMap.value.get(id))
    .filter(Boolean)
    .map(doc => ({ id: doc.id, title: doc.title || '未命名文档' }))
);

function syncActiveTabPosition({ instant = false, ensureVisibleTabId = null } = {}) {
  cancelAnimationFrame(tabGliderRaf);
  tabGliderRaf = requestAnimationFrame(() => {
    const glider = tabGliderRef.value;
    const container = tabsScrollRef.value;
    if (!container) return;

    const activeTab = container.querySelector('.workspace-tab-item.is-active');
    const targetTab = ensureVisibleTabId
      ? (activeTab?.getAttribute('data-tab-id') === ensureVisibleTabId
          ? activeTab
          : container.querySelector(`[data-tab-id="${ensureVisibleTabId}"]`))
      : activeTab;

    const barRect = container.getBoundingClientRect();

    if (ensureVisibleTabId && targetTab) {
      const targetRect = targetTab.getBoundingClientRect();
      if (targetRect.left < barRect.left) {
        container.scrollLeft -= (barRect.left - targetRect.left + 8);
      } else if (targetRect.right > barRect.right) {
        container.scrollLeft += (targetRect.right - barRect.right + 8);
      }
    }

    if (!glider) return;
    if (!activeTab) {
      glider.classList.remove('is-visible');
      return;
    }

    const tabRect = activeTab === targetTab && ensureVisibleTabId
      ? activeTab.getBoundingClientRect()
      : activeTab.getBoundingClientRect();
    const left = tabRect.left - barRect.left + container.scrollLeft;
    if (instant) glider.classList.add('is-instant');
    glider.style.width = `${Math.round(tabRect.width)}px`;
    glider.style.transform = `translateX(${Math.round(left)}px)`;
    glider.classList.add('is-visible');
    if (instant) {
      requestAnimationFrame(() => glider.classList.remove('is-instant'));
    }
  });
}

// ── 标签激活指示滑块 ──
const tabGliderRef = ref(null);
let tabGliderRaf = 0;
let tabGliderSettleTimer = null;
let tabGliderObserver = null;

function moveTabGlider({ instant = false } = {}) {
  syncActiveTabPosition({ instant });
}

function repositionTabGlider() {
  if (sidebarMotion.value !== 'idle') return;
  moveTabGlider();
}

// 离开动画前把标签宽高写死：.nx-tab-leave-active 是 position: absolute，
// 脱离 flex 流后宽高会按内容收缩，先定住再淡出才不会闪一下。
function fixTabLeaveSize(el) {
  el.style.width = `${el.offsetWidth}px`;
  el.style.height = `${el.offsetHeight}px`;
}

let mobileViewportLock = null;
let detachDesktopLiquidGlass = null;

onMounted(() => {
  nextTick(() => moveTabGlider({ instant: true }));
  if (typeof ResizeObserver !== 'undefined' && tabsScrollRef.value) {
    tabGliderObserver = new ResizeObserver(() => repositionTabGlider());
    tabGliderObserver.observe(tabsScrollRef.value);
  }
  window.addEventListener('resize', repositionTabGlider);
  window.addEventListener('dragover', preventWindowFileNavigation);
  window.addEventListener('drop', preventWindowFileNavigation);
  detachLiquidRipples = attachMobileLiquidRipples(document);
  detachDesktopLiquidGlass = installLiquidGlassInteractions({
    isDesktopClient: isDesktopClient.value,
  });
  mobileViewportLock = attachMobileViewportLock({
    isEnabled: () => currentView.value !== 'home',
  });

  // 预加载素材中心 / 模版中心的分包：等主线程空闲时在后台下载，
  // 第一次点进来不用等下载。Vite 会对同一个模块去重，不会重复加载。
  const preloadCenters = () => {
    import('./components/MaterialCenter.vue').catch(() => {});
    import('./components/TemplateCenter.vue').catch(() => {});
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(preloadCenters, { timeout: 3000 });
  } else {
    setTimeout(preloadCenters, 1500);
  }
});

watch(currentView, () => {
  mobileViewportLock?.sync();
});

const workspaceToolbarRef = ref(null);
const toolbarGliderRef = ref(null);
let toolbarGliderStretchTimer = null;
let toolbarGliderLastTarget = null;

function moveToolbarGliderToEl(target) {
  const bar = workspaceToolbarRef.value;
  const glider = toolbarGliderRef.value;
  if (!bar || !glider || !target) return;
  const barRect = bar.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  if (targetRect.width <= 0 || targetRect.height <= 0) return;

  const wasVisible = glider.classList.contains('is-visible');
  const prevX = glider.dataset.x ? parseFloat(glider.dataset.x) : null;
  const reducedMotion = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  const motion = computeHorizontalGliderMotion({
    barRect,
    targetRect,
    prevX,
    wasVisible,
    stretch: !reducedMotion,
    borderRadius: '9px',
    tone: getToolbarGliderTone(target),
  });

  glider.dataset.x = String(motion.left);
  glider.style.width = `${motion.width}px`;
  glider.style.height = `${motion.height}px`;
  glider.style.borderRadius = motion.borderRadius;
  glider.style.transform = `translate3d(${motion.left}px, ${motion.top}px, 0) scale(${motion.stretchX}, ${motion.stretchY})`;
  glider.classList.toggle('is-danger', motion.tone === 'danger');
  glider.classList.toggle('is-active-tone', motion.tone === 'active');
  glider.classList.add('is-visible');

  clearTimeout(toolbarGliderStretchTimer);
  if (motion.shouldSnapBack) {
    toolbarGliderStretchTimer = setTimeout(() => {
      if (toolbarGliderRef.value) {
        toolbarGliderRef.value.style.transform = `translate3d(${motion.left}px, ${motion.top}px, 0) scale(1, 1)`;
      }
    }, 195);
  }
}

function hideToolbarGlider() {
  clearTimeout(toolbarGliderStretchTimer);
  toolbarGliderLastTarget = null;
  if (toolbarGliderRef.value) {
    toolbarGliderRef.value.classList.remove('is-visible', 'is-danger', 'is-active-tone');
  }
}

function handleWorkspaceToolbarHover(e) {
  if (e.target instanceof Element && e.target.closest('.header-popout-panel, .doc-save-popover')) {
    hideToolbarGlider();
    return;
  }
  const target = resolveToolbarGliderTarget(e.target);
  if (!target) {
    if (e.target instanceof Element && e.target.closest('.btn-toolbar-dropdown')) {
      hideToolbarGlider();
    }
    return;
  }
  if (target === toolbarGliderLastTarget && toolbarGliderRef.value?.classList.contains('is-visible')) {
    return;
  }
  toolbarGliderLastTarget = target;
  moveToolbarGliderToEl(target);
}

onUnmounted(() => {
  cancelAnimationFrame(tabGliderRaf);
  clearTimeout(tabGliderSettleTimer);
  cancelAnimationFrame(sidebarMotionRaf);
  clearTimeout(sidebarMotionTimer);
  clearTimeout(mobileGliderTimer);
  clearTimeout(toolbarGliderStretchTimer);
  detachLiquidRipples?.();
  detachLiquidRipples = null;
  detachDesktopLiquidGlass?.();
  detachDesktopLiquidGlass = null;
  mobileViewportLock?.destroy();
  mobileViewportLock = null;
  tabGliderObserver?.disconnect();
  tabGliderObserver = null;
  window.removeEventListener('resize', repositionTabGlider);
  window.removeEventListener('dragover', preventWindowFileNavigation);
  window.removeEventListener('drop', preventWindowFileNavigation);
});

function preventWindowFileNavigation(e) {
  const types = Array.from(e?.dataTransfer?.types || []);
  if (types.includes('Files')) {
    e.preventDefault();
  }
}

function handleTabsWheel(e) {
  const container = tabsScrollRef.value;
  if (!container) return;
  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  container.scrollLeft += delta;
}

const TAB_DRAG_THRESHOLD = 4;
const isDraggingTabs = ref(false);
let tabDragStartX = 0;
let tabDragStartScrollLeft = 0;
let hasMovedDuringTabDrag = false;
let suppressNextTabClick = false;
let suppressClickTimer = null;

function handleTabsMouseDown(e) {
  if (e.button !== 0) return;
  if (e.target.closest('.workspace-tab-close, .workspace-tab-input')) return;
  const container = tabsScrollRef.value;
  if (!container || container.scrollWidth <= container.clientWidth) return;

  tabDragStartX = e.clientX;
  tabDragStartScrollLeft = container.scrollLeft;
  hasMovedDuringTabDrag = false;
  window.addEventListener('mousemove', handleTabsMouseMove);
  window.addEventListener('mouseup', stopTabDrag);
  window.addEventListener('blur', stopTabDrag);
}

function handleTabsMouseMove(e) {
  const container = tabsScrollRef.value;
  if (!container) return;
  const dx = e.clientX - tabDragStartX;
  if (!hasMovedDuringTabDrag && Math.abs(dx) < TAB_DRAG_THRESHOLD) return;
  if (!hasMovedDuringTabDrag) {
    hasMovedDuringTabDrag = true;
    isDraggingTabs.value = true;
  }
  container.scrollLeft = tabDragStartScrollLeft - dx;
}

function stopTabDrag() {
  window.removeEventListener('mousemove', handleTabsMouseMove);
  window.removeEventListener('mouseup', stopTabDrag);
  window.removeEventListener('blur', stopTabDrag);
  if (hasMovedDuringTabDrag) {
    suppressNextTabClick = true;
    clearTimeout(suppressClickTimer);
    suppressClickTimer = setTimeout(() => {
      suppressNextTabClick = false;
    }, 0);
  }
  hasMovedDuringTabDrag = false;
  isDraggingTabs.value = false;
}

function handleTabClick(tabId) {
  if (suppressNextTabClick) {
    suppressNextTabClick = false;
    return;
  }
  handleSelectDoc(tabId);
}

// ── Document auto-save & cloud backup status tracking ──
const docLocalSaveState = ref('saved');
const docLocalSavedAt = ref(null);
const docCloudSyncState = ref('idle');
const docCloudSyncError = ref('');
const cloudSyncMeta = ref(getConfiguredCloudSyncInfo());
let docSaveTimer = null;

const markdownContent = computed({
  get: () => activeDocument.value?.content ?? '',
  set: (val) => {
    const doc = documents.value.find(d => d.id === activeDocId.value);
    if (doc) {
      const contentChanged = doc.content !== val;
      doc.content = val;
      if ((!doc.title || doc.title === '未命名文档') && val) {
        const h1Match = val.match(/^#\s+(.+)$/m);
        if (h1Match && h1Match[1]) {
          const cleanTitle = h1Match[1]
            .replace(/<[^>]+>/g, '')
            .replace(/[*`~_#>]/g, '')
            .trim()
            .slice(0, 40);
          if (cleanTitle) {
            doc.title = cleanTitle;
          }
        }
      }
      // NOTE (item 1): no synchronous save / cloud write here. Every
      // keystroke used to JSON.stringify ALL documents into localStorage
      // and fire an immediate cloud write. Persistence is now the 800ms
      // debounced watcher on markdownContent below; cloud sync goes
      // through dispatchRealtime's own debounce plus the 2s full auto-sync.
      if (contentChanged) {
        doc.updatedAt = Date.now();
        markActiveDocDirty();
        realtimeSyncDoc(doc);
      }
    }
  }
});

const customStyles = computed({
  get: () => activeDocument.value?.customStyles ?? {},
  set: (val) => {
    const doc = documents.value.find(d => d.id === activeDocId.value);
    if (doc) {
      const stylesChanged = JSON.stringify(doc.customStyles ?? {}) !== JSON.stringify(val ?? {});
      doc.customStyles = val;
      // NOTE (item 1): see markdownContent setter — persistence is the
      // debounced watcher below, not a synchronous write per change.
      if (stylesChanged) {
        doc.updatedAt = Date.now();
        markActiveDocDirty();
        realtimeSyncDoc(doc);
      }
    }
  }
});

// ── Document History State & Handlers ──
const historyModalVisible = ref(false);
const historyTargetDoc = ref(null);

const historyCurrentContent = computed(() => {
  if (historyTargetDoc.value?.id === activeDocument.value?.id) {
    return markdownContent.value;
  }
  return historyTargetDoc.value?.content || '';
});

const historyCurrentCustomStyles = computed(() => {
  if (historyTargetDoc.value?.id === activeDocument.value?.id) {
    return customStyles.value;
  }
  return historyTargetDoc.value?.customStyles || {};
});

function openDocHistory(doc = null) {
  const target = doc || activeDocument.value;
  if (!target) return;
  // If target is currently active document, save current state to snapshot first
  if (target.id === activeDocument.value?.id && markdownContent.value) {
    target.content = markdownContent.value;
    createSnapshot(target.id, target.title, markdownContent.value, customStyles.value, 'auto');
  }
  historyTargetDoc.value = target;
  historyModalVisible.value = true;
  soundEngine.playClick();
}

function handleRestoreVersion({ docId, content, customStyles: restoredStyles }) {
  soundEngine.playChime();
  const doc = documents.value.find(d => d.id === docId);
  if (doc) {
    doc.content = content;
    if (restoredStyles) {
      doc.customStyles = JSON.parse(JSON.stringify(restoredStyles));
    }
    doc.updatedAt = Date.now();
  }
  if (activeDocument.value?.id === docId) {
    markdownContent.value = content;
    if (restoredStyles) {
      customStyles.value = JSON.parse(JSON.stringify(restoredStyles));
    }
  }
  saveDocuments(documents.value);
}

// Auto-snapshot on typing pause (10s debounce) & reveal auto-hidden preview once content is entered
let autoSnapshotTimer = null;
watch(markdownContent, (newContent) => {
  const reveal = resolvePaneVisibilityOnContentChange({
    content: newContent || '',
    editorVisible: editorVisible.value,
    previewVisible: previewVisible.value,
    autoHiddenForEmpty: previewAutoHiddenForEmpty.value,
    userPreviewPreference: userPreviewPreference.value,
    themePanelVisible: showThemePanel.value
  });
  if (reveal.closeThemePanel && showThemePanel.value) {
    preThemePanelPaneState.value = null;
    showThemePanel.value = false;
  }
  if (reveal.changed) {
    applyPaneVisibility(
      { editorVisible: reveal.editorVisible, previewVisible: reveal.previewVisible },
      { persistPreviewPreference: false, persistEditorPreference: false, autoHiddenForEmpty: reveal.autoHiddenForEmpty }
    );
  }
  if (!activeDocument.value || !newContent) return;
  clearTimeout(autoSnapshotTimer);
  autoSnapshotTimer = setTimeout(() => {
    if (activeDocument.value && newContent) {
      createSnapshot(
        activeDocument.value.id,
        activeDocument.value.title,
        newContent,
        customStyles.value,
        'auto'
      );
    }
  }, 10000);
});

// Keep open tabs synced with active document & prune deleted/removed docs
watch([activeDocId, activeDocMap], ([newId, docMap]) => {
  const pruned = openTabIds.value.filter(id => docMap.has(id));
  if (newId && docMap.has(newId) && !pruned.includes(newId)) {
    pruned.push(newId);
  }
  const changed = pruned.length !== openTabIds.value.length || pruned.some((id, idx) => id !== openTabIds.value[idx]);
  if (changed) {
    openTabIds.value = pruned;
    saveOpenTabs(pruned);
  }
}, { immediate: false });

let saveActiveDocTimer = null;
watch(activeDocId, (newId) => {
  activeDocImageOverrides.value = newId ? loadDocImageOverrides(newId) : {};
  if (saveActiveDocTimer) clearTimeout(saveActiveDocTimer);
  saveActiveDocTimer = setTimeout(() => {
    saveActiveDocTimer = null;
    saveActiveDocId(newId || '');
  }, 60);
}, { immediate: true });

function handleUpdateDocImageOverrides(nextOverrides) {
  const normalized = normalizeDocImageOverrides(nextOverrides);
  activeDocImageOverrides.value = normalized;
  if (activeDocId.value) {
    saveDocImageOverrides(activeDocId.value, normalized);
  }
}

// Take snapshot before switching doc & clear transient inline rename
let deferredSnapshotHandle = null;
function cancelDeferredSnapshot() {
  if (!deferredSnapshotHandle) return;
  if (deferredSnapshotHandle.type === 'idle' && typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(deferredSnapshotHandle.id);
  } else {
    clearTimeout(deferredSnapshotHandle.id);
  }
  deferredSnapshotHandle = null;
}

function scheduleBackgroundSnapshot(docSnapshotTarget) {
  if (!docSnapshotTarget || !docSnapshotTarget.content) return;
  const { id, title, content, customStyles: docStyles } = docSnapshotTarget;
  const run = () => {
    deferredSnapshotHandle = null;
    createSnapshot(id, title, content, docStyles, 'auto');
  };
  if (typeof window.requestIdleCallback === 'function') {
    deferredSnapshotHandle = { type: 'idle', id: window.requestIdleCallback(run, { timeout: 1000 }) };
  } else {
    deferredSnapshotHandle = { type: 'timeout', id: setTimeout(run, 150) };
  }
}

let idlePrewarmHandle = null;
function cancelIdlePrewarm() {
  if (!idlePrewarmHandle) return;
  if (idlePrewarmHandle.type === 'idle' && typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(idlePrewarmHandle.id);
  } else {
    clearTimeout(idlePrewarmHandle.id);
  }
  idlePrewarmHandle = null;
}

function scheduleNeighborTabPrewarm() {
  cancelIdlePrewarm();
  const activeId = activeDocId.value;
  const candidateTabIds = openTabIds.value.filter(id => id !== activeId).slice(0, 4);
  if (candidateTabIds.length === 0) return;
  let cursor = 0;

  const scheduleNext = () => {
    if (cursor >= candidateTabIds.length) return;
    if (typeof window.requestIdleCallback === 'function') {
      idlePrewarmHandle = { type: 'idle', id: window.requestIdleCallback(runOne, { timeout: 1200 }) };
    } else {
      idlePrewarmHandle = { type: 'timeout', id: setTimeout(runOne, 180) };
    }
  };

  const runOne = () => {
    idlePrewarmHandle = null;
    if (activeDocId.value !== activeId) return;
    const docMap = activeDocMap.value;
    const fallbackCodeThemeId = currentCodeTheme.value || 'mdnice-classic';
    while (cursor < candidateTabIds.length) {
      const tabId = candidateTabIds[cursor++];
      const doc = docMap.get(tabId);
      if (!doc || !doc.content) continue;
      const docThemeId = (doc.themeId && doc.themeId !== 'default') ? doc.themeId : 'raw-markdown';
      const docCustomStyles = (docThemeId !== 'raw-markdown' && !hasMeaningfulCustomStyles(doc.customStyles))
        ? (getThemeSavedStyles(docThemeId) || null)
        : (doc.customStyles || null);
      const docCodeThemeId = docCustomStyles?.code?.codeThemeId || doc.codeThemeId || fallbackCodeThemeId;
      const compileInput = {
        markdown: doc.content,
        themeId: docThemeId,
        codeThemeId: docCodeThemeId,
        customStyles: docCustomStyles
      };
      if (hasCompiledWeChatPreviewHtml(compileInput)) continue;
      getCompiledWeChatPreviewHtml(compileInput);
      // Warm at most one uncached neighbor tab per idle slice to keep switching responsive.
      scheduleNext();
      return;
    }
  };

  scheduleNext();
}

watch(activeDocId, (newId, oldId) => {
  if (renamingTabId.value && renamingTabId.value !== newId) {
    renamingTabId.value = null;
  }
  if (newId !== oldId) {
    scrollPercentage.value = 0;
    scheduleDeferredLocalSaveFlush();
    const nextDoc = activeDocMap.value.get(newId) || documents.value.find(d => d.id === newId);
    docLocalSavedAt.value = nextDoc?.updatedAt || nextDoc?.createdAt || null;
    if (docCloudSyncState.value !== 'syncing') {
      docCloudSyncState.value = 'idle';
      docCloudSyncError.value = '';
    }
    if (nextDoc) {
      const resolvedPane = resolvePaneVisibilityForDocument({
        content: nextDoc.content || '',
        currentEditorVisible: showThemePanel.value ? false : editorVisible.value,
        userPreviewPreference: showThemePanel.value ? true : userPreviewPreference.value
      });
      const willChangePaneLayout =
        (resolvedPane.closeThemePanel && showThemePanel.value) ||
        editorVisible.value !== resolvedPane.editorVisible ||
        previewVisible.value !== resolvedPane.previewVisible;
      if (willChangePaneLayout) {
        triggerLayoutSnap();
      }
      if (resolvedPane.closeThemePanel && showThemePanel.value) {
        preThemePanelPaneState.value = null;
        showThemePanel.value = false;
      }
      applyPaneVisibility(
        { editorVisible: resolvedPane.editorVisible, previewVisible: resolvedPane.previewVisible },
        { persistPreviewPreference: false, persistEditorPreference: false, autoHiddenForEmpty: resolvedPane.autoHiddenForEmpty }
      );
      if (resolvedPane.autoHiddenForEmpty && mobileActiveView.value === 'preview') {
        mobileActiveView.value = 'editor';
      }
    }
  }
  if (oldId) {
    const prevDoc = activeDocMap.value.get(oldId) || documents.value.find(d => d.id === oldId);
    if (prevDoc && prevDoc.content) {
      cancelDeferredSnapshot();
      scheduleBackgroundSnapshot(prevDoc);
    }
  }
  if (newId) {
    nextTick(() => {
      syncActiveTabPosition({ ensureVisibleTabId: newId });
    });
  }
});

// 关掉非激活标签时激活标签本身没变，但它在条里的位置会左移（FLIP 平移
// 约 250ms），滑块要跟过去；等 FLIP 落稳后再量一次，避免量到半路位置。
watch(() => openTabs.value.length, () => {
  nextTick(() => moveTabGlider());
  clearTimeout(tabGliderSettleTimer);
  tabGliderSettleTimer = setTimeout(() => moveTabGlider(), 340);
});

// ── CRUD handlers ──
function handleSelectDoc(id, { silent = false } = {}) {
  if (!silent) soundEngine.playClick();
  if (!id || id === activeDocId.value) return;
  activeDocId.value = id;
}

function closeTabList(nextIds, fallbackFocusId = null) {
  renamingTabId.value = null;
  closeTabMenu();
  soundEngine.playClick('backspace');
  const oldActive = activeDocId.value;
  openTabIds.value = nextIds;
  saveOpenTabs(nextIds);
  if (nextIds.length === 0) {
    activeDocId.value = null;
    saveActiveDocId('');
    return;
  }
  if (!activeDocId.value || !nextIds.includes(activeDocId.value)) {
    const nextActive = (fallbackFocusId && nextIds.includes(fallbackFocusId)) ? fallbackFocusId : nextIds[0];
    if (oldActive && nextActive !== oldActive) {
      // 关掉的是当前激活标签：走 handleSelectDoc，让编辑区 / 预览播放与点标签
      // 相同的 120ms 快退 + .5s 弹簧切入。只改动画路径，不改落到哪个标签；
      // silent 是因为上面已经播过 backspace 音，不重复播点击音。
      handleSelectDoc(nextActive, { silent: true });
    } else {
      activeDocId.value = nextActive;
      saveActiveDocId(nextActive);
    }
  }
}

function handleCloseTab(tabId) {
  const idx = openTabIds.value.indexOf(tabId);
  if (idx === -1) return;
  const nextIds = openTabIds.value.filter(id => id !== tabId);
  const fallbackId = nextIds[Math.min(idx, nextIds.length - 1)] || null;
  closeTabList(nextIds, fallbackId);
}

function handleCloseLeftTabs(tabId) {
  const idx = openTabIds.value.indexOf(tabId);
  if (idx <= 0) return;
  closeTabList(openTabIds.value.slice(idx), tabId);
}

function handleCloseRightTabs(tabId) {
  const idx = openTabIds.value.indexOf(tabId);
  if (idx === -1 || idx >= openTabIds.value.length - 1) return;
  closeTabList(openTabIds.value.slice(0, idx + 1), tabId);
}

function handleCloseOtherTabs(tabId) {
  const idx = openTabIds.value.indexOf(tabId);
  if (idx === -1) return;
  closeTabList([tabId], tabId);
}

function handleCloseAllTabs() {
  if (openTabIds.value.length === 0) return;
  closeTabList([]);
}

const TAB_MENU_VIEWPORT_PADDING = 8;
const TAB_MENU_OFFSET_Y = 6;
const tabMenuRef = ref(null);
const tabMenuVisible = ref(false);
const tabMenuTargetId = ref(null);
const tabMenuStyle = ref({});
let tabMenuHoverOpenTimer = null;
let tabMenuHoverCloseTimer = null;

const tabMenuTargetIndex = computed(() =>
  tabMenuTargetId.value ? openTabs.value.findIndex(t => t.id === tabMenuTargetId.value) : -1
);

const tabMenuItems = computed(() => {
  const targetId = tabMenuTargetId.value;
  const idx = tabMenuTargetIndex.value;
  const total = openTabs.value.length;
  const targetTab = openTabs.value.find(t => t.id === targetId);
  return [
    { key: 'rename', label: '重命名', icon: Pencil, disabled: !targetTab, action: () => targetTab && startRenameTab(targetTab) },
    { key: 'close', label: '关闭', icon: X, dividerBefore: true, disabled: idx === -1, action: () => handleCloseTab(targetId) },
    { key: 'close-left', label: '关闭左侧', icon: ArrowLeftToLine, disabled: idx <= 0, action: () => handleCloseLeftTabs(targetId) },
    { key: 'close-right', label: '关闭右侧', icon: ArrowRightToLine, disabled: idx === -1 || idx >= total - 1, action: () => handleCloseRightTabs(targetId) },
    { key: 'close-others', label: '关闭其他', icon: ListX, disabled: idx === -1 || total <= 1, action: () => handleCloseOtherTabs(targetId) },
    { key: 'close-all', label: '关闭全部', icon: CircleX, danger: true, dividerBefore: true, disabled: total === 0, action: () => handleCloseAllTabs() }
  ];
});

function clearTabMenuTimers() {
  if (tabMenuHoverOpenTimer) {
    clearTimeout(tabMenuHoverOpenTimer);
    tabMenuHoverOpenTimer = null;
  }
  if (tabMenuHoverCloseTimer) {
    clearTimeout(tabMenuHoverCloseTimer);
    tabMenuHoverCloseTimer = null;
  }
}

function handleTabMenuOutsidePointerDown(e) {
  if (!tabMenuVisible.value) return;
  if (tabMenuRef.value?.contains(e.target)) return;
  closeTabMenu();
}

function handleTabMenuKeyDown(e) {
  if (e.key === 'Escape' && tabMenuVisible.value) {
    closeTabMenu();
  }
}

function attachTabMenuListeners() {
  window.addEventListener('mousedown', handleTabMenuOutsidePointerDown, true);
  window.addEventListener('keydown', handleTabMenuKeyDown);
  window.addEventListener('resize', closeTabMenu);
}

function detachTabMenuListeners() {
  window.removeEventListener('mousedown', handleTabMenuOutsidePointerDown, true);
  window.removeEventListener('keydown', handleTabMenuKeyDown);
  window.removeEventListener('resize', closeTabMenu);
}

async function positionTabMenu(anchorX, anchorY) {
  tabMenuStyle.value = { top: '-9999px', left: '-9999px', visibility: 'hidden' };
  await nextTick();
  if (!tabMenuVisible.value || !tabMenuRef.value) return;

  const rect = tabMenuRef.value.getBoundingClientRect();
  const maxLeft = Math.max(TAB_MENU_VIEWPORT_PADDING, window.innerWidth - rect.width - TAB_MENU_VIEWPORT_PADDING);
  const maxTop = Math.max(TAB_MENU_VIEWPORT_PADDING, window.innerHeight - rect.height - TAB_MENU_VIEWPORT_PADDING);
  const left = Math.min(Math.max(anchorX, TAB_MENU_VIEWPORT_PADDING), maxLeft);
  const top = Math.min(Math.max(anchorY, TAB_MENU_VIEWPORT_PADDING), maxTop);

  tabMenuStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    visibility: 'visible'
  };
}

function openTabMenu(tabId, anchorX, anchorY) {
  clearTabMenuTimers();
  tabMenuTargetId.value = tabId;
  if (!tabMenuVisible.value) {
    tabMenuVisible.value = true;
    attachTabMenuListeners();
  }
  positionTabMenu(anchorX, anchorY);
}

function closeTabMenu() {
  clearTabMenuTimers();
  if (tabMenuVisible.value) {
    tabMenuVisible.value = false;
    tabMenuTargetId.value = null;
    detachTabMenuListeners();
  }
}

function scheduleTabMenuHoverOpen(anchorEl, tabId) {
  clearTabMenuTimers();
  if (!anchorEl || isDraggingTabs.value) return;
  const delayMs = tabMenuVisible.value ? 0 : 280;
  tabMenuHoverOpenTimer = setTimeout(() => {
    const rect = anchorEl.getBoundingClientRect();
    openTabMenu(tabId, rect.left - 8, rect.bottom + TAB_MENU_OFFSET_Y);
  }, delayMs);
}

function scheduleTabMenuClose() {
  clearTabMenuTimers();
  tabMenuHoverCloseTimer = setTimeout(() => {
    closeTabMenu();
  }, 160);
}

function openTabMenuFromContext(e, tabId) {
  openTabMenu(tabId, e.clientX, e.clientY);
}

function handleSelectTabMenuItem(item) {
  if (item.disabled) return;
  item.action();
}

function handleCreateDoc(groupId = null) {
  soundEngine.playClick();
  const normalizedGroupId = groupId || null;
  const id = generateId();
  const now = Date.now();
  const newDoc = {
    id,
    title: '未命名文档',
    content: '',
    groupId: normalizedGroupId,
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    createdAt: now,
    updatedAt: now,
    customStyles: {}
  };
  documents.value.unshift(newDoc);
  currentTheme.value = 'raw-markdown';
  currentCodeTheme.value = 'mdnice-classic';
  applyTheme('raw-markdown');
  activeDocId.value = id;
  saveDocuments(documents.value);
  saveActiveDocId(id);
  realtimeSyncDoc(newDoc);
  nextTick(() => {
    sidebarRef.value?.expandActiveGroup?.();
  });
}

function handleImportDroppedFiles({ groupId = null, imported = [], rejectedNames = [], oversizedNames = [], failedNames = [] } = {}) {
  const normalizedGroupId = groupId || null;
  if (!imported.length) {
    if (oversizedNames.length > 0) {
      triggerAppToast('拖入文件超过 10MB 限制，无法导入', 'error');
    } else if (failedNames.length > 0) {
      triggerAppToast('读取 Markdown 文件失败，请重试', 'error');
    } else {
      triggerAppToast('仅支持拖入 .md / .markdown / .txt 文件', 'error');
    }
    return;
  }

  soundEngine.playChime();
  const baseNow = Date.now();
  let firstCreated = null;

  for (let i = imported.length - 1; i >= 0; i--) {
    const item = imported[i];
    const id = generateId();
    const ts = baseNow + (imported.length - i);
    const newDoc = {
      id,
      title: item.title || '导入文档',
      content: item.content || '',
      groupId: normalizedGroupId,
      themeId: 'raw-markdown',
      codeThemeId: 'mdnice-classic',
      createdAt: ts,
      updatedAt: ts,
      customStyles: {}
    };
    documents.value.unshift(newDoc);
    realtimeSyncDoc(newDoc);
    if (i === 0) firstCreated = newDoc;
  }

  if (firstCreated) {
    currentTheme.value = firstCreated.themeId;
    currentCodeTheme.value = firstCreated.codeThemeId;
    applyTheme(firstCreated.themeId);
    activeDocId.value = firstCreated.id;
    currentView.value = 'editor';
    mobileSidebarOpen.value = false;
    saveDocuments(documents.value);
    saveActiveDocId(firstCreated.id);
    nextTick(() => {
      sidebarRef.value?.expandActiveGroup?.();
    });
  }

  const targetGroup = normalizedGroupId ? groups.value.find((g) => g.id === normalizedGroupId) : null;
  const skippedTotal = rejectedNames.length + oversizedNames.length + failedNames.length;
  const skipSuffix = skippedTotal > 0 ? `（已跳过 ${skippedTotal} 个不支持的文件）` : '';

  if (imported.length === 1) {
    const folderSuffix = targetGroup?.name ? `到「${targetGroup.name}」` : '';
    triggerAppToast(`已导入「${imported[0].title}」${folderSuffix}${skipSuffix}`, 'success');
  } else {
    const folderSuffix = targetGroup?.name ? `到「${targetGroup.name}」` : '';
    triggerAppToast(`已导入 ${imported.length} 篇文档${folderSuffix}${skipSuffix}`, 'success');
  }
}

async function handleFillSample() {
  if (!activeDocument.value) {
    handleCreateDoc(null);
  }
  const hasContent = Boolean((markdownContent.value || '').trim());
  if (hasContent) {
    const ok = await showConfirm({
      title: '填充示例内容',
      message: '当前文档已有内容，填充示例将覆盖当前文档的全部内容，确定继续吗？',
      confirmText: '确认覆盖',
      danger: true
    });
    if (!ok) return;
  }
  markdownContent.value = defaultMarkdown;
  soundEngine.playChime();
}

function handleHomeOpenCustomizer() {
  currentView.value = 'editor';
  nextTick(() => {
    setThemePanelVisible(true);
  });
}

function handleHomeExtractUrl(payload) {
  ensureActiveDoc();
  currentView.value = 'editor';
  mobileActiveView.value = 'editor';
  nextTick(() => {
    window.setTimeout(() => {
      editorPanelRef.value?.openUrlImportWith?.(payload || {});
    }, 80);
  });
}

function handleCreateFromTemplate({ title, content, themeId } = {}) {
  if (!content) return;
  soundEngine.playChime();
  const id = generateId();
  const now = Date.now();
  const targetThemeId = themeId || currentTheme.value || 'raw-markdown';
  const targetCustomStyles =
    targetThemeId === currentTheme.value && customStyles.value && Object.keys(customStyles.value).length > 0
      ? JSON.parse(JSON.stringify(customStyles.value))
      : {};
  const newDoc = {
    id,
    title: title || '未命名文档',
    content,
    groupId: null,
    themeId: targetThemeId,
    codeThemeId: currentCodeTheme.value || 'mdnice-classic',
    createdAt: now,
    updatedAt: now,
    customStyles: targetCustomStyles
  };
  documents.value.unshift(newDoc);
  currentTheme.value = targetThemeId;
  applyTheme(targetThemeId);
  activeDocId.value = id;
  saveDocuments(documents.value);
  saveActiveDocId(id);
  realtimeSyncDoc(newDoc);
  currentView.value = 'editor';
  triggerAppToast(`已基于「${newDoc.title}」新建文档`, 'success');
  nextTick(() => {
    sidebarRef.value?.expandActiveGroup?.();
  });
}

async function handleFillFromTemplate({ title, content } = {}) {
  if (!content) return;
  if (!activeDocument.value) {
    handleCreateFromTemplate({ title, content, themeId: currentTheme.value });
    return;
  }
  const hasContent = Boolean((markdownContent.value || '').trim());
  if (hasContent) {
    const ok = await showConfirm({
      title: '填入文章模板',
      message: `当前文档已有内容，填入「${title || '所选模板'}」将覆盖当前内容，确定继续吗？`,
      confirmText: '确认覆盖',
      danger: true
    });
    if (!ok) return;
  }
  markdownContent.value = content;
  if (activeDocument.value && (!activeDocument.value.title || activeDocument.value.title === '未命名文档')) {
    activeDocument.value.title = title || activeDocument.value.title;
  }
  currentView.value = 'editor';
  soundEngine.playChime();
  triggerAppToast(`已填入「${title || '所选模板'}」骨架`, 'success');
}

const toolbarDocCopied = ref(false);
let toolbarCopyTimer = null;

async function handleCopyDocContent() {
  const rawContent = markdownContent.value || '';
  if (!rawContent.trim()) {
    triggerAppToast('当前文档内容为空');
    return;
  }
  try {
    await writeTextToClipboard(stripOssProcessFromMarkdown(rawContent));
    soundEngine.playChime();
    toolbarDocCopied.value = true;
    clearTimeout(toolbarCopyTimer);
    toolbarCopyTimer = setTimeout(() => {
      toolbarDocCopied.value = false;
    }, 1600);
    triggerAppToast('已复制当前文档内容');
  } catch (err) {
    logger.error('[NiceMD] Copy doc content failed:', err);
    triggerAppToast('复制失败，请检查剪贴板权限');
  }
}

function handleDuplicateDoc(doc) {
  if (!doc) return;
  soundEngine.playChime();
  const id = generateId();
  const now = Date.now();
  const newDoc = {
    id,
    title: `${doc.title || '未命名文档'} (副本)`,
    content: doc.content || '',
    groupId: doc.groupId || null,
    themeId: (doc.themeId && doc.themeId !== 'default') ? doc.themeId : 'raw-markdown',
    codeThemeId: doc.codeThemeId || doc.customStyles?.code?.codeThemeId || 'mdnice-classic',
    isPinned: false,
    createdAt: now,
    updatedAt: now,
    customStyles: doc.customStyles ? JSON.parse(JSON.stringify(doc.customStyles)) : {}
  };
  const idx = documents.value.findIndex(d => d.id === doc.id);
  if (idx !== -1) {
    documents.value.splice(idx + 1, 0, newDoc);
  } else {
    documents.value.unshift(newDoc);
  }
  activeDocId.value = id;
  saveDocuments(documents.value);
  saveActiveDocId(id);
  realtimeSyncDoc(newDoc);
  triggerAppToast('已创建文档副本');
}

function handleTogglePinDoc(doc) {
  if (!doc) return;
  soundEngine.playClick();
  const target = documents.value.find(d => d.id === doc.id);
  if (target) {
    target.isPinned = !target.isPinned;
    target.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(target);
  }
}

function handleCopyDocTitle(payload) {
  soundEngine.playClick();
  if (payload?.ok) {
    triggerAppToast('已复制文档名称', 'success');
  } else {
    triggerAppToast('复制名称失败', 'error');
  }
}

function handleApplyTemplate(template) {
  const content = typeof template === 'string' ? template : template.content;
  const title = (typeof template === 'object' && template.title) ? template.title : '已套用模板';
  const tmplCustomStyles = (typeof template === 'object' && template.customStyles) ? template.customStyles : {};

  if (activeDocument.value && (!markdownContent.value || markdownContent.value.trim() === defaultMarkdown.trim())) {
    markdownContent.value = content;
    if (activeDocument.value) {
      activeDocument.value.title = title;
      activeDocument.value.customStyles = JSON.parse(JSON.stringify(tmplCustomStyles));
      activeDocument.value.updatedAt = Date.now();
      saveDocuments(documents.value);
      realtimeSyncDoc(activeDocument.value);
    }
  } else {
    const id = generateId();
    const now = Date.now();
    const newDoc = {
      id,
      title,
      content,
      groupId: null,
      themeId: 'raw-markdown',
      codeThemeId: 'mdnice-classic',
      createdAt: now,
      updatedAt: now,
      customStyles: JSON.parse(JSON.stringify(tmplCustomStyles))
    };
    documents.value.unshift(newDoc);
    activeDocId.value = id;
    saveDocuments(documents.value);
    saveActiveDocId(id);
    realtimeSyncDoc(newDoc);
  }

  currentView.value = 'editor';
}

function handleApplyTheme(theme) {
  soundEngine.playChime();
  const themeId = typeof theme === 'string' ? theme : theme.id;
  const savedThemeStyles = getThemeSavedStyles(themeId) || {};
  const customStylesObj = (typeof theme === 'object' && theme.customStyles && Object.keys(theme.customStyles).length > 0)
    ? JSON.parse(JSON.stringify(theme.customStyles))
    : ((typeof theme === 'object' && theme.customCss)
        ? { ...savedThemeStyles, customCss: theme.customCss }
        : savedThemeStyles);

  // 1) Switch active theme for current document
  currentTheme.value = themeId;
  applyTheme(themeId);

  // 2) Apply theme & customStyles onto current active document
  if (!activeDocument.value) {
    handleCreateDoc();
  }
  if (activeDocument.value) {
    activeDocument.value.themeId = themeId;
    activeDocument.value.codeThemeId = customStylesObj?.code?.codeThemeId || activeDocument.value.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
    activeDocument.value.customStyles = customStylesObj;
    activeDocument.value.updatedAt = Date.now();
    realtimeSyncDoc(activeDocument.value);
  }
  customStyles.value = customStylesObj;

  saveDocuments(documents.value);

  // 3) Switch back to editor
  currentView.value = 'editor';
}

function handleRenameDoc({ id, title }) {
  soundEngine.playClick();
  const doc = documents.value.find(d => d.id === id);
  if (doc) {
    doc.title = title;
    doc.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(doc);
  }
}

// ── Tab document title inline rename ──
const renamingTabId = ref(null);
const tabRenameValue = ref('');
const tabRenameInputRef = ref(null);

function startRenameTab(tab) {
  if (!tab?.id) return;
  closeTabMenu();
  tabRenameValue.value = tab.title || '未命名文档';
  renamingTabId.value = tab.id;
  nextTick(() => {
    const inputEl = Array.isArray(tabRenameInputRef.value) ? tabRenameInputRef.value[0] : tabRenameInputRef.value;
    inputEl?.focus();
    inputEl?.select();
  });
}

function confirmRenameTab() {
  if (!renamingTabId.value) return;
  const targetId = renamingTabId.value;
  const trimmed = tabRenameValue.value.trim();
  renamingTabId.value = null;
  if (trimmed) {
    handleRenameDoc({ id: targetId, title: trimmed });
  }
}

function cancelRenameTab() {
  renamingTabId.value = null;
}

function handleDeleteDoc(id) {
  soundEngine.playClick('backspace');
  const doc = documents.value.find(d => d.id === id);
  if (!doc) return;

  // 逻辑软删除
  doc.isDeleted = true;
  doc.updatedAt = Date.now();

  // 若当前正在查看被删除文档，自动切换到未删除文档
  if (activeDocId.value === id) {
    const activeDocs = documents.value.filter(d => !d.isDeleted);
    if (activeDocs.length === 0) {
      handleCreateDoc(null);
    } else {
      activeDocId.value = activeDocs[0].id;
      saveActiveDocId(activeDocId.value);
    }
  }

  saveDocuments(documents.value);
  realtimeDeleteDoc(id);
}

function handleRestoreDoc(id) {
  soundEngine.playChime();
  const doc = documents.value.find(d => d.id === id);
  if (!doc) return;

  // 恢复文档
  doc.isDeleted = false;
  doc.updatedAt = Date.now();
  activeDocId.value = id;
  saveActiveDocId(id);

  saveDocuments(documents.value);
  realtimeSyncDoc(doc);
}

function handlePermanentDeleteDoc(id) {
  soundEngine.playClick('backspace');
  const idx = documents.value.findIndex(d => d.id === id);
  if (idx !== -1) {
    documents.value.splice(idx, 1);
  }

  if (activeDocId.value === id) {
    const activeDocs = documents.value.filter(d => !d.isDeleted);
    if (activeDocs.length === 0) {
      handleCreateDoc(null);
    } else {
      activeDocId.value = activeDocs[0].id;
      saveActiveDocId(activeDocId.value);
    }
  }

  saveDocuments(documents.value);
  realtimePermanentDeleteDoc(id);
}

function handleEmptyRecycleBin() {
  soundEngine.playClick('backspace');
  const deletedIds = documents.value.filter(d => d.isDeleted || d.is_deleted).map(d => d.id);
  documents.value = documents.value.filter(d => !d.isDeleted && !d.is_deleted);

  if (activeDocId.value && deletedIds.includes(activeDocId.value)) {
    if (documents.value.length === 0) {
      handleCreateDoc(null);
    } else {
      activeDocId.value = documents.value[0].id;
      saveActiveDocId(activeDocId.value);
    }
  }

  saveDocuments(documents.value);
  if (deletedIds.length > 0) {
    realtimePermanentDeleteDocsBatch(deletedIds);
  }
}

function handleCreateGroup(payload) {
  soundEngine.playClick();
  const isObj = payload && typeof payload === 'object';
  const rawName = isObj ? payload.name : payload;
  const name = String(rawName || '').trim();
  if (!name) return;
  const parentId = isObj && payload.parentId ? String(payload.parentId) : null;
  const now = Date.now();
  const group = { id: generateId(), name, parentId, createdAt: now, updatedAt: now };
  groups.value.push(group);
  saveGroups(groups.value);
  realtimeSyncGroup(group);
}

function handleRenameGroup({ id, name }) {
  soundEngine.playClick();
  const group = groups.value.find(g => g.id === id);
  if (group) {
    group.name = name;
    group.updatedAt = Date.now();
    saveGroups(groups.value);
    realtimeSyncGroup(group);
  }
}

function handleDeleteGroup(payload) {
  soundEngine.playClick('backspace');
  const isObj = payload && typeof payload === 'object';
  const id = isObj ? payload.id : payload;
  const deleteDocs = isObj ? Boolean(payload.deleteDocs) : false;
  if (!id) return;

  const {
    nextGroups,
    nextDocuments,
    removedGroupIds,
    movedDocs,
    deletedDocs,
    deletedDocIds
  } = applyGroupDeletion({
    groups: groups.value,
    documents: documents.value,
    groupId: id,
    deleteDocs,
    now: Date.now()
  });

  groups.value = nextGroups;
  documents.value = nextDocuments;

  if (deleteDocs && deletedDocIds.length > 0 && deletedDocIds.includes(activeDocId.value)) {
    const activeDocs = documents.value.filter(d => !d.isDeleted);
    if (activeDocs.length === 0) {
      handleCreateDoc(null);
    } else {
      activeDocId.value = activeDocs[0].id;
      saveActiveDocId(activeDocId.value);
    }
  }

  saveDocuments(documents.value);
  saveGroups(groups.value);

  for (const doc of movedDocs) {
    realtimeSyncDoc(doc);
  }
  for (const doc of deletedDocs) {
    realtimeDeleteDoc(doc.id);
  }
  for (const gid of removedGroupIds) {
    realtimeDeleteGroup(gid);
  }

  if (deleteDocs && deletedDocs.length > 0) {
    triggerAppToast(`已删除文件夹及 ${deletedDocs.length} 篇文档（可在回收站恢复）`);
  } else if (movedDocs.length > 0) {
    triggerAppToast(`已删除文件夹，${movedDocs.length} 篇文档已移至根目录`);
  }
}

function handleMoveDoc({ docId, groupId }) {
  const result = moveDocToGroup(documents.value, docId, groupId);
  if (!result) return;
  documents.value = result.docs;
  saveDocuments(documents.value);
  realtimeSyncDoc(result.movedDoc);
}

function handleReorderDocs({ docId, targetDocId, position }) {
  const result = reorderDocRelativeToTarget(documents.value, docId, targetDocId, position);
  if (!result) return;
  documents.value = result.docs;
  saveDocuments(documents.value);
  if (result.groupChanged) {
    realtimeSyncDoc(result.movedDoc);
  }
}

function handleReorderGroups({ groupId, targetGroupId, position = 'before' }) {
  const result = applyFolderDrop(groups.value, groupId, targetGroupId, position);
  if (!result) return;
  groups.value = result.groups;
  saveGroups(groups.value);
  realtimeSyncGroup(result.movedGroup);
}

let isApplyingSync = false;

function handleSyncComplete(payload) {
  if (!payload) return;
  isApplyingSync = true;
  if (payload.docs && Array.isArray(payload.docs)) {
    const localActive = documents.value.find(d => d.id === activeDocId.value);
    const localActiveTs = Number(localActive?.updatedAt || localActive?.createdAt || 0);
    const safeDocs = filterOutTombstonedEntities('docs', payload.docs.map(normalizeDoc)).map(doc => {
      if (localActive && doc.id === localActive.id) {
        const incomingTs = Number(doc.updatedAt || doc.createdAt || 0);
        if (localActiveTs > incomingTs) {
          return normalizeDoc({ ...localActive });
        }
      }
      return doc;
    });
    documents.value = [...safeDocs];
    saveDocuments(documents.value);
  }
  if (payload.groups && Array.isArray(payload.groups)) {
    const safeGroups = filterOutTombstonedEntities('groups', payload.groups);
    groups.value = [...safeGroups];
    saveGroups(groups.value);
  }
  if (payload.histories && Array.isArray(payload.histories)) {
    saveAllDocSnapshots(payload.histories);
  }
  if (payload.customThemes && Array.isArray(payload.customThemes)) {
    mergeCustomThemes(payload.customThemes);
    themeCatalogVersion.value++;
  }
  if (payload.customPlatforms && Array.isArray(payload.customPlatforms)) {
    mergeCustomPlatforms(payload.customPlatforms);
  }
  const activeDocs = documents.value.filter(d => !d.isDeleted && !d.is_deleted);
  const activeDocIdSet = new Set(activeDocs.map(d => d.id));
  if (activeDocs.length > 0) {
    if (!activeDocIdSet.has(activeDocId.value)) {
      activeDocId.value = activeDocs[0].id;
      saveActiveDocId(activeDocId.value);
    }
    const nextTabs = openTabIds.value.filter(id => activeDocIdSet.has(id));
    if (activeDocId.value && !nextTabs.includes(activeDocId.value)) {
      nextTabs.push(activeDocId.value);
    }
    openTabIds.value = nextTabs;
    saveOpenTabs(nextTabs);
  }
  setTimeout(() => {
    isApplyingSync = false;
  }, 1000);
}

// Watch documents and groups changes for background debounced auto-sync to Cloud
function triggerFullAutoSync() {
  if (isApplyingSync) return;
  refreshCloudSyncMeta();
  if (isCloudSyncEnabled()) {
    if (cloudSyncMeta.value?.config?.autoSync && docCloudSyncState.value !== 'syncing') {
      docCloudSyncState.value = 'pending';
      docCloudSyncError.value = '';
    }
    triggerAutoSyncDebounced(
      documents.value,
      groups.value,
      getAllDocSnapshots(),
      loadCustomThemes(),
      () => {
        isSidebarSyncing.value = true;
        docCloudSyncState.value = 'syncing';
        docCloudSyncError.value = '';
      },
      (err, res) => {
        isSidebarSyncing.value = false;
        refreshCloudSyncMeta();
        if (err) {
          docCloudSyncState.value = 'error';
          docCloudSyncError.value = err?.message || '备份失败';
        } else {
          docCloudSyncState.value = 'synced';
          docCloudSyncError.value = '';
          if (res) {
            handleSyncComplete(res);
          }
        }
      }
    );
  }
}

let localFolderSyncTimer = null;

function flushLocalFolderAutoSyncNow() {
  if (localFolderSyncTimer) {
    clearTimeout(localFolderSyncTimer);
    localFolderSyncTimer = null;
  }
  const cfg = getLocalFolderConfig();
  if (!cfg.enabled || !cfg.autoSave || !hasActiveLocalFolderSession()) return;
  void syncWorkspaceToLocalFolder({
    docs: documents.value,
    groups: groups.value,
    customThemes: loadCustomThemes()
  });
}

function scheduleLocalFolderAutoSync() {
  if (isApplyingSync) return;
  const cfg = getLocalFolderConfig();
  if (!cfg.enabled || !cfg.autoSave || !hasActiveLocalFolderSession()) return;
  if (localFolderSyncTimer) clearTimeout(localFolderSyncTimer);
  localFolderSyncTimer = setTimeout(() => {
    localFolderSyncTimer = null;
    void syncWorkspaceToLocalFolder({
      docs: documents.value,
      groups: groups.value,
      customThemes: loadCustomThemes()
    });
  }, 1500);
}

const localFolderConfigState = ref(getLocalFolderConfig());
const localFolderActive = ref(hasActiveLocalFolderSession());
const localFolderName = computed(() => localFolderConfigState.value?.folderName || '');

const activeDocLocalDir = computed(() => {
  const doc = activeDocument.value;
  if (!doc || !doc.groupId) return '';
  const groupMap = new Map(groups.value.map((g) => [g.id, g]));
  const chain = [];
  const visited = new Set();
  let currId = doc.groupId;
  while (currId && !visited.has(currId) && chain.length < 4) {
    visited.add(currId);
    const grp = groupMap.get(currId);
    if (!grp) break;
    chain.unshift(sanitizeFolderSegment(grp.name || '分组', '分组'));
    currId = grp.parentId;
  }
  return chain.join('/');
});

async function handleOpenLocalFolder() {
  soundEngine.playClick();
  const picked = await pickLocalStorageFolder();
  localFolderConfigState.value = picked.config;
  if (picked.canceled) {
    if (picked.error) triggerAppToast(picked.error);
    return;
  }
  localFolderActive.value = hasActiveLocalFolderSession();
  const loaded = await loadWorkspaceFromLocalFolder();
  if (loaded.success) {
    const incomingDocs = Array.isArray(loaded.docs) ? loaded.docs : [];
    const incomingGroups = Array.isArray(loaded.groups) ? loaded.groups : [];
    if (incomingDocs.length > 0 || incomingGroups.length > 0) {
      isApplyingSync = true;
      groups.value = incomingGroups;
      documents.value = incomingDocs.map(normalizeDoc);
      saveGroups(groups.value);
      saveDocuments(documents.value);
      if (documents.value.length > 0) {
        const firstActive = documents.value.find((d) => !d.isDeleted) || documents.value[0];
        handleSelectDoc(firstActive.id);
      }
      await nextTick();
      isApplyingSync = false;
      triggerAppToast(`已打开「${picked.config.folderName}」，共 ${incomingDocs.length} 篇文档`);
    } else {
      flushLocalFolderAutoSyncNow();
      triggerAppToast(`已关联本地文件夹「${picked.config.folderName}」`);
    }
  } else {
    triggerAppToast(loaded.error || '读取本地文件夹失败');
  }
}

watch([documents, groups], () => {
  triggerFullAutoSync();
  scheduleLocalFolderAutoSync();
}, { deep: true });

// Listen for cloud config updates from Settings Modal
window.addEventListener('nicemd-neon-config-updated', () => {
  triggerFullAutoSync();
});
window.addEventListener('nicemd-tidb-config-updated', () => {
  triggerFullAutoSync();
});
window.addEventListener('nicemd-github-config-updated', () => {
  triggerFullAutoSync();
});
window.addEventListener('nicemd-oss-sync-config-updated', () => {
  triggerFullAutoSync();
});
window.addEventListener('nicemd-cloud-provider-changed', () => {
  triggerFullAutoSync();
});
window.addEventListener('nicemd-request-auto-sync', () => {
  triggerFullAutoSync();
});

// Document-level theme & codeTheme state (no global default override; new docs always default to raw-markdown)
const currentTheme = ref('raw-markdown');
const currentCodeTheme = ref('mdnice-classic');

const themeCatalogVersion = ref(0);
const allThemes = computed(() => {
  void themeCatalogVersion.value;
  return [...themePresets];
});

const activeThemeName = computed(() =>
  allThemes.value.find(t => t.id === currentTheme.value)?.name || '原始 · 无风格'
);
const editorPanelRef = ref(null);
const previewPanelRef = ref(null);
/* 手机预览模式顶部“复制”按钮的锚点：复制菜单的状态和弹出层都在 PreviewPanel 里，
   顶部按钮通过 previewPanelRef 调 toggleCopyMenuFrom，把自己作为锚点传过去。 */
const mobileCopyBtnRef = ref(null);
const togglePreviewCopyMenu = () => {
  previewPanelRef.value?.toggleCopyMenuFrom?.(mobileCopyBtnRef.value);
};
const showSampleMenu = ref(false);
const sampleMenuRef = ref(null);
const syntaxFilterQuery = ref('');
const syntaxPreviewOpen = ref(false);
const activeSyntaxId = ref('headings');
const showImageMenu = ref(false);
const imageMenuRef = ref(null);
const imageMenuPanelRef = ref(null);
const imageStorageSummary = ref(getActiveStorageSummary());
const showImportMenu = ref(false);
const showExportMenu = ref(false);
const showDocThemeMenu = ref(false);
const showCodeThemeMenu = ref(false);
const showMermaidMenu = ref(false);
const showMoreMenu = ref(false);
const moreMenuRef = ref(null);
const moreMenuPanelRef = ref(null);
/* 窄屏两层选择器： “···”菜单里每类只留一行，点一行打开对应的底部选择
   面板。排版主题复用已有的 showDocThemeMenu（窄屏下它本来就是 sheet）；
   导入 / 导出 / 代码主题各用一个新 ref——不能复用 showImportMenu /
   showExportMenu / showCodeThemeMenu，那三个面板在桌面端触发器容器
   （hide-on-narrow）里，窄屏下整个容器 display:none，面板永远出不来。 */
const showImportSheet = ref(false);
const showExportSheet = ref(false);
const showCodeThemeSheet = ref(false);
const importMenuRef = ref(null);
const exportMenuRef = ref(null);
const docThemeMenuRef = ref(null);
const codeThemeMenuRef = ref(null);
const mermaidMenuRef = ref(null);
const mermaidDiagramVariants = getMarkdownSyntaxById('mermaid').variants;

const filteredSyntaxGroups = computed(() => {
  const matched = filterMarkdownSyntaxCatalog(syntaxFilterQuery.value);
  return MARKDOWN_SYNTAX_GROUPS
    .map((group) => ({
      ...group,
      items: matched.filter((item) => item.group === group.id)
    }))
    .filter((group) => group.items.length > 0);
});

function toggleSampleMenu() {
  const next = !showSampleMenu.value;
  closeAllToolbarMenus();
  showSampleMenu.value = next;
  if (next) {
    syntaxFilterQuery.value = '';
    nextTick(() => anchorToolbarPopout(sampleMenuRef.value?.querySelector('[aria-label="Markdown 语法示例"]')));
  }
}

function openSyntaxPreview(syntaxId) {
  showSampleMenu.value = false;
  activeSyntaxId.value = syntaxId || 'headings';
  syntaxPreviewOpen.value = true;
  soundEngine.playClick();
}

function handleCopySyntaxSnippet() {
  soundEngine.playClick();
  triggerAppToast('已复制语法示例', 'success');
}

function handleInsertSyntaxSnippet({ markdown }) {
  if (!markdown) return;
  ensureActiveDoc();
  currentView.value = 'editor';
  if (window.innerWidth <= 960) {
    mobileActiveView.value = 'editor';
  }
  nextTick(() => {
    editorPanelRef.value?.insertTextAtCursor?.(markdown);
  });
  soundEngine.playChime();
  triggerAppToast('已插入语法到编辑器', 'success');
}

/* ── 窄屏工具栏下拉菜单浮动锚定 ──
   ≤640px 时工具栏横向滚动（overflow-x:auto），滚动容器会裁掉里面
   position:absolute 的下拉菜单，手机上点图片按钮后菜单打开了也看不见。
   窄屏下菜单改成 position:fixed（.is-floating），按触发按钮的视口位置
   锚定：左右钳制在视口内，纵向留足空间，超高时菜单内部滚动。桌面端
   不用这套，仍走原来的绝对定位。 */
const isNarrowToolbar = ref(false);
const toolbarWidthTier = ref('full');
const toolbarPopoutStyle = ref({});
let narrowToolbarQuery = null;
function updateNarrowToolbar() {
  isNarrowToolbar.value = narrowToolbarQuery ? narrowToolbarQuery.matches : window.innerWidth <= 640;
}
function syncWorkspaceToolbarTier(el = workspaceToolbarRef.value, entry = null, useHysteresis = true) {
  if (!el) return;
  const width = measureToolbarBorderBoxWidth(el, entry);
  if (width <= 0) return;
  const nextTier = resolveToolbarWidthTier(width, useHysteresis ? toolbarWidthTier.value : undefined);
  if (toolbarWidthTier.value !== nextTier) {
    toolbarWidthTier.value = nextTier;
    hideToolbarGlider();
  }
}
watch(workspaceToolbarRef, (el, _prev, onCleanup) => {
  if (!el || typeof window === 'undefined') return;
  let rafId = 0;
  let pendingEntry = null;
  const scheduleSync = (entry = null) => {
    pendingEntry = entry;
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      const latestEntry = pendingEntry;
      pendingEntry = null;
      syncWorkspaceToolbarTier(el, latestEntry, true);
    });
  };
  syncWorkspaceToolbarTier(el, null, false);
  const onResize = () => scheduleSync(null);
  window.addEventListener('resize', onResize, { passive: true });
  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver((entries) => {
      scheduleSync(entries[0] ?? null);
    });
    observer.observe(el, { box: 'border-box' });
  }
  onCleanup(() => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    observer?.disconnect();
  });
}, { immediate: true });

/* 窄屏（≤960px）抽屉断点：抽屉收起时 Sidebar 只是被 transform 移出屏外，
   仍在 DOM 里，里面的搜索框仍可聚焦；iOS Safari 因此在键盘上方显示
   “上一个 / 下一个输入框”切换按钮（^ v），点它只会把焦点移到屏外的搜索框，
   屏幕上看起来毫无反应。抽屉收起时给 Sidebar 加 inert，让它整个脱离焦点
   顺序，Safari 就只剩编辑器一个输入框，不再显示那组切换按钮。 */
const isNarrowDrawer = ref(false);
let narrowDrawerQuery = null;
function updateNarrowDrawer() {
  isNarrowDrawer.value = narrowDrawerQuery ? narrowDrawerQuery.matches : window.innerWidth <= 960;
}
function anchorToolbarPopout(triggerEl, asSheet = false) {
  if (!triggerEl || !isNarrowToolbar.value) {
    toolbarPopoutStyle.value = {};
    return;
  }
  /* 底部弹出层（选择主题 / 导入 / 导出 / 代码主题）不走锚定：位置由 CSS 固定在屏幕底部，
     内联 top/left/maxHeight 会和它打架，这里直接清空，样式全交给
     .is-bottom-sheet（见 App.css ≤640px 块）。 */
  if (asSheet) {
    toolbarPopoutStyle.value = {};
    return;
  }
  const r = triggerEl.getBoundingClientRect();
  const panelW = 200;
  const left = Math.max(10, Math.min(r.left, window.innerWidth - Math.min(panelW, window.innerWidth - 20) - 10));
  const top = Math.min(r.bottom + 12, Math.max(10, window.innerHeight - 140));
  toolbarPopoutStyle.value = {
    left: left + 'px',
    top: top + 'px',
    maxHeight: Math.max(140, window.innerHeight - top - 12) + 'px',
  };
}
function closeAllToolbarMenus(options = {}) {
  /* 滚轮预览中途关掉（Esc / 下滑 / 点其它触发器）要把主题还原，见 revertWheelPreview。 */
  revertWheelPreview();
  showSampleMenu.value = false;
  showImageMenu.value = false;
  showImportMenu.value = false;
  showExportMenu.value = false;
  showDocThemeMenu.value = false;
  showCodeThemeMenu.value = false;
  showMermaidMenu.value = false;
  showMoreMenu.value = false;
  showImportSheet.value = false;
  showExportSheet.value = false;
  showCodeThemeSheet.value = false;
  if (!options?.keepEditorOverlays) {
    editorPanelRef.value?.closeFloatingOverlays?.();
  }
  desktopTitleBarRef.value?.closeMenus?.();
}
function toggleUrlImportMenu(triggerEl) {
  closeAllToolbarMenus({ keepEditorOverlays: true });
  editorPanelRef.value?.toggleUrlImport?.(triggerEl);
}
/* 工具栏横向滚动时，fixed 菜单会和触发按钮脱节：滚动即关菜单。
   但面板自己的内部滚动不要关：浮动面板虽然是 position:fixed，DOM 上
   仍是 .workspace-toolbar 的子孙（.export-trigger-container 里面），
   面板里一滑就会触发这条监听 —— 之前 6 个下拉菜单在手机上都是一滑
   就收，就是这个原因。面板外的工具栏滚动才关。 */
function closeToolbarPopoutsOnScroll(e) {
  if (e.target?.closest?.('.header-popout-panel')) return;
  if (e.target?.closest?.('.workspace-toolbar')) closeAllToolbarMenus();
}
function toggleImportMenu() {
  const next = !showImportMenu.value;
  closeAllToolbarMenus();
  showImportMenu.value = next;
  if (showImportMenu.value) nextTick(() => anchorToolbarPopout(importMenuRef.value?.querySelector('.btn-icon')));
}
function toggleDocThemeMenu() {
  /* 窄屏下排版主题走滚轮面板（openPickerSheet('theme')），桌面端仍是原来的浮动下拉。 */
  if (isNarrowToolbar.value) {
    if (showDocThemeMenu.value) closeWheelSheet();
    else openPickerSheet('theme');
    return;
  }
  const next = !showDocThemeMenu.value;
  closeAllToolbarMenus();
  showDocThemeMenu.value = next;
  if (showDocThemeMenu.value) nextTick(() => anchorToolbarPopout(docThemeMenuRef.value?.querySelector('.btn-toolbar-dropdown'), true));
}
function toggleCodeThemeMenu() {
  const next = !showCodeThemeMenu.value;
  closeAllToolbarMenus();
  showCodeThemeMenu.value = next;
  if (showCodeThemeMenu.value) nextTick(() => anchorToolbarPopout(codeThemeMenuRef.value?.querySelector('.code-theme-icon-btn')));
}
function toggleMermaidMenu() {
  const next = !showMermaidMenu.value;
  closeAllToolbarMenus();
  showMermaidMenu.value = next;
  if (showMermaidMenu.value) nextTick(() => anchorToolbarPopout(mermaidMenuRef.value?.querySelector('.mermaid-icon-btn')));
}
function handleInsertMermaidDiagram(variant) {
  if (!variant?.markdown) return;
  showMermaidMenu.value = false;
  handleInsertSyntaxSnippet({ markdown: variant.markdown });
}

function refreshImageStorageSummary() {
  imageStorageSummary.value = getActiveStorageSummary();
}

function toggleImageMenu() {
  refreshImageStorageSummary();
  const next = !showImageMenu.value;
  showSampleMenu.value = false;
  showImportMenu.value = false;
  showExportMenu.value = false;
  showDocThemeMenu.value = false;
  showCodeThemeMenu.value = false;
  showMermaidMenu.value = false;
  showMoreMenu.value = false;
  showImportSheet.value = false;
  showExportSheet.value = false;
  showCodeThemeSheet.value = false;
  showImageMenu.value = next;
  if (next) nextTick(() => anchorToolbarPopout(imageMenuRef.value?.querySelector('.btn-icon')));
}

/* ── 窄屏“···”更多工具菜单 ──
   ≤640px 下工具栏不再横向滚动，溢出工具收进这个菜单；复用已有的浮动锚定
   （anchorToolbarPopout，fixed 定位 + 视口钳制，永远不会被裁）。
   菜单项不另起逻辑：每项调完就关菜单，再调和原按钮一样的 handler。 */
function toggleMoreMenu() {
  const next = !showMoreMenu.value;
  closeAllToolbarMenus();
  showMoreMenu.value = next;
  if (next) nextTick(() => anchorToolbarPopout(moreMenuRef.value?.querySelector('.btn-icon')));
}
function closeMoreMenuAnd(fn) {
  showMoreMenu.value = false;
  if (typeof fn === 'function') fn();
}
/* 打开底部选择面板：“···”菜单里每类只留一行，点一行开对应的面板
   （导入 / 导出 / 排版主题 / 代码主题）。先把“···”菜单和其它面板全
   关掉再开指定的那一个，同一时间最多一个面板开着。排版主题复用
   showDocThemeMenu（行内色点触发器也调同一个）。位置由 CSS 固定在
   屏幕底部，内联 top/left/maxHeight 必须清空，否则和 .is-bottom-sheet
   的 fixed 定位打架。 */
function openPickerSheet(kind) {
  openWheelSheet(kind);
}

/* ── 窄屏滚轮选择器（iOS UIPickerView 风格）──
   四个底部面板（导入 / 导出 / 排版主题 / 代码主题）在 ≤640px 下不再是
   高列表，改成矮滚轮：面板总高约 300px，上面的文章预览 / 编辑区还露着；
   一次显示 5 行，中间行落在高亮带里，越往两边越淡；拖动带惯性，松手吸
   附到最近一行；点中间行确认，点其它行先滚到中间。主题类滚到哪行就即
   时预览（只改内存里的 currentTheme / currentCodeTheme / customStyles，
   不写 localStorage、不调 saveDocuments），关掉时没确认就还原；导入 /
   导出没有预览可看，滚动只移动高亮。 */
const WHEEL_ROW_H = 44;
// 滚轮一次显示几行：跟 CSS 里 .wheel-picker 的实际高度走（竖屏 220px → 5 行，
// 横屏短视口 132px → 3 行），居中 / 淡出 / 点行计算都用这个值，
// CSS 改高度时 JS 不用再改。
function wheelVisibleRows() {
  if (!wheelViewportEl) return 5;
  return Math.max(3, Math.round(wheelViewportEl.clientHeight / WHEEL_ROW_H));
}
function wheelPad() {
  return ((wheelVisibleRows() - 1) / 2) * WHEEL_ROW_H;
}
const wheelState = reactive({
  kind: null, // 'import' | 'export' | 'theme' | 'code-theme'
  items: [], // { id, label, icon?, dot?, run }
  index: 0, // 当前居中项
});
let wheelOffset = 0; // 列表 translateY（px），-index * ROW_H 时第 index 项居中；rAF 里直接写 DOM，不走响应式
let wheelViewportEl = null;
let wheelListEl = null;
let wheelRaf = 0;
let wheelPointer = null; // { id, startY, startOffset, samples, downT, moved }
let wheelPreview = null; // { kind, origTheme, origCodeTheme, origStyles }
const wheelReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function buildWheelItems(kind) {
  if (kind === 'import') return [
    { id: 'syntax-guide', label: 'Markdown 语法速查', icon: BookOpen, run: () => openSyntaxPreview('headings') },
    { id: 'url', label: 'URL 文章导入', icon: Link, run: () => editorPanelRef.value?.toggleUrlImport() },
    { id: 'md', label: '导入 Markdown (.md)', icon: FileCode, run: () => editorPanelRef.value?.triggerFileInput('.md,.markdown') },
    { id: 'docx', label: '导入 Word (.docx)', icon: FileText, run: () => editorPanelRef.value?.triggerFileInput('.docx,.doc') },
    { id: 'html', label: '导入 HTML (.html)', icon: Globe, run: () => editorPanelRef.value?.triggerFileInput('.html,.htm') },
    { id: 'txt', label: '导入纯文本 (.txt)', icon: FileCode, run: () => editorPanelRef.value?.triggerFileInput('.txt') },
    { id: 'sample', label: '填充示例', icon: BookOpen, run: () => handleFillSample() },
  ];
  if (kind === 'export') return [
    { id: 'md', label: '导出 Markdown', icon: FileCode, run: () => exportMD() },
    { id: 'html', label: '导出 HTML', icon: Globe, run: () => exportHTML() },
    { id: 'word', label: '导出 Word (.docx)', icon: FileText, run: () => exportWord() },
    { id: 'pdf', label: '导出 PDF', icon: Download, run: () => exportPDF() },
    { id: 'pdf-raw', label: '导出 PDF (无主题)', icon: Download, run: () => exportPDF({ raw: true }) },
    { id: 'png', label: '导出 PNG 长图', icon: Image, run: () => exportPNG() },
  ];
  if (kind === 'theme') return allThemes.value.map(t => ({ id: t.id, label: t.name, dot: t.styles?.['--accent-color'] || '#116ACC', run: () => changeTheme(t.id) }));
  if (kind === 'code-theme') return codeThemes.map(ct => ({ id: ct.id, label: ct.name, run: () => handleCodeThemeSelect(ct.id) }));
  return [];
}
function wheelMinOffset() {
  return -(Math.max(0, wheelState.items.length - 1) * WHEEL_ROW_H);
}
function wheelCentreIndex(offset = wheelOffset) {
  return Math.max(0, Math.min(wheelState.items.length - 1, Math.round(-offset / WHEEL_ROW_H)));
}
/* 按当前 offset 直接写 DOM：列表位移 + 每一行的淡入淡出（只动 transform /
   opacity）。不走响应式，避免惯性滚动时每帧都触发 Vue 重渲染。 */
function renderWheel() {
  if (!wheelListEl) return;
  wheelListEl.style.transform = `translate3d(0, ${wheelOffset}px, 0)`;
  const centreY = (wheelVisibleRows() / 2) * WHEEL_ROW_H;
  const rows = wheelListEl.children;
  for (let i = 0; i < rows.length; i++) {
    const rowCentre = wheelPad() + i * WHEEL_ROW_H + WHEEL_ROW_H / 2 + wheelOffset;
    const dist = Math.abs(rowCentre - centreY) / WHEEL_ROW_H;
    const el = rows[i];
    el.style.opacity = Math.max(0.2, Math.min(1, 1.08 - dist * 0.36)).toFixed(3);
    el.style.transform = `scale(${Math.max(0.92, Math.min(1, 1 - Math.max(0, dist - 0.5) * 0.035)).toFixed(3)})`;
  }
}
function updateWheelCentre() {
  const c = wheelCentreIndex();
  if (c === wheelState.index) return;
  wheelState.index = c;
  previewWheelCentre();
}
/* 主题类即时预览：只改内存（currentTheme / currentCodeTheme /
   customStyles + applyTheme），不写 localStorage、不调 saveDocuments；
   关掉没确认就由 revertWheelPreview 还原。导入 / 导出没有预览可看。 */
function previewWheelCentre() {
  if (!wheelPreview) return;
  const item = wheelState.items[wheelState.index];
  if (!item) return;
  if (wheelPreview.kind === 'theme' && item.id !== currentTheme.value) {
    currentTheme.value = item.id;
    applyTheme(item.id);
    customStyles.value = getThemeSavedStyles(item.id) || {};
  } else if (wheelPreview.kind === 'code-theme' && item.id !== currentCodeTheme.value) {
    currentCodeTheme.value = item.id;
    const s = JSON.parse(JSON.stringify(customStyles.value || {}));
    if (!s.code) s.code = {};
    s.code.codeThemeId = item.id;
    customStyles.value = s;
  }
}
function revertWheelPreview() {
  if (!wheelPreview) return;
  const snap = wheelPreview;
  wheelPreview = null;
  if (snap.kind === 'theme') {
    if (currentTheme.value !== snap.origTheme) {
      currentTheme.value = snap.origTheme;
      applyTheme(snap.origTheme);
    }
    customStyles.value = JSON.parse(JSON.stringify(snap.origStyles || {}));
  } else if (snap.kind === 'code-theme') {
    if (currentCodeTheme.value !== snap.origCodeTheme) currentCodeTheme.value = snap.origCodeTheme;
    customStyles.value = JSON.parse(JSON.stringify(snap.origStyles || {}));
  }
}
function setWheelViewportRef(el) {
  if (el) {
    wheelViewportEl = el;
    wheelListEl = el.querySelector('.wheel-list');
    renderWheel();
  } else if (wheelViewportEl && !document.contains(wheelViewportEl)) {
    /* 旧面板离场动画结束才卸载：如果这时新面板已经挂上，wheelViewportEl
       指向新元素，不要清掉。 */
    wheelViewportEl = null;
    wheelListEl = null;
  }
}
function openWheelSheet(kind) {
  closeAllToolbarMenus();
  toolbarPopoutStyle.value = {};
  wheelState.kind = kind;
  wheelState.items = buildWheelItems(kind);
  const startIndex = kind === 'theme'
    ? Math.max(0, wheelState.items.findIndex(it => it.id === currentTheme.value))
    : kind === 'code-theme'
      ? Math.max(0, wheelState.items.findIndex(it => it.id === currentCodeTheme.value))
      : 0;
  wheelState.index = startIndex;
  wheelOffset = -startIndex * WHEEL_ROW_H;
  wheelPreview = (kind === 'theme' || kind === 'code-theme') ? {
    kind,
    origTheme: currentTheme.value,
    origCodeTheme: currentCodeTheme.value,
    origStyles: JSON.parse(JSON.stringify(customStyles.value || {})),
  } : null;
  if (kind === 'import') showImportSheet.value = true;
  else if (kind === 'export') showExportSheet.value = true;
  else if (kind === 'theme') showDocThemeMenu.value = true;
  else if (kind === 'code-theme') showCodeThemeSheet.value = true;
  nextTick(() => renderWheel());
}
/* 关滚轮面板：revert=true（× / 遮罩 / 下滑 / Esc）先把预览的主题还原；
   确认走 revert=false（已经由 changeTheme / handleCodeThemeSelect 落盘，
   或导入 / 导出本来就没东西可还原）。 */
function closeWheelSheet(revert = true) {
  if (revert) revertWheelPreview();
  wheelPreview = null;
  cancelWheelAnim();
  wheelPointer = null;
  wheelListEl = null;
  showImportSheet.value = false;
  showExportSheet.value = false;
  showCodeThemeSheet.value = false;
  showDocThemeMenu.value = false;
}
function cancelWheelAnim() {
  if (wheelRaf) { cancelAnimationFrame(wheelRaf); wheelRaf = 0; }
}
function onWheelPointerDown(e) {
  if (!isNarrowToolbar.value) return;
  cancelWheelAnim();
  const vp = e.currentTarget;
  wheelViewportEl = vp;
  wheelListEl = vp.querySelector('.wheel-list');
  const now = performance.now();
  wheelPointer = {
    id: e.pointerId, startY: e.clientY, startOffset: wheelOffset,
    samples: [{ y: e.clientY, t: now }], downT: now, moved: 0,
  };
  try { vp.setPointerCapture(e.pointerId); } catch { /* 旧浏览器没有 setPointerCapture */ }
}
function onWheelPointerMove(e) {
  if (!wheelPointer || e.pointerId !== wheelPointer.id) return;
  const now = performance.now();
  const dy = e.clientY - wheelPointer.startY;
  wheelPointer.moved = Math.max(wheelPointer.moved, Math.abs(dy));
  wheelPointer.samples.push({ y: e.clientY, t: now });
  while (wheelPointer.samples.length > 2 && now - wheelPointer.samples[0].t > 100) wheelPointer.samples.shift();
  let next = wheelPointer.startOffset + dy;
  const min = wheelMinOffset();
  if (next > 0) next *= 0.35; // 顶到底了再拉：阻尼回弹
  else if (next < min) next = min + (next - min) * 0.35;
  wheelOffset = next;
  renderWheel();
  updateWheelCentre();
}
function onWheelPointerUp(e) {
  if (!wheelPointer || e.pointerId !== wheelPointer.id) return;
  const p = wheelPointer;
  wheelPointer = null;
  if (e.type === 'pointercancel') { snapWheelToNearest(); return; }
  if (p.moved < 10 && performance.now() - p.downT < 400) {
    handleWheelTap(e);
    return;
  }
  const s = p.samples;
  let v = 0;
  if (s.length >= 2) {
    const a = s[0], b = s[s.length - 1];
    v = (b.y - a.y) / Math.max(1, b.t - a.t); // px/ms
  }
  if (Math.abs(v) > 0.25) startWheelInertia(v);
  else snapWheelToNearest();
}
function handleWheelTap(e) {
  const vp = e.currentTarget;
  const rect = vp.getBoundingClientRect();
  const y = e.clientY - rect.top;
  const idx = Math.max(0, Math.min(wheelState.items.length - 1, Math.floor((y - wheelPad() - wheelOffset) / WHEEL_ROW_H)));
  if (idx === wheelState.index) confirmWheelSelection();
  else animateWheelTo(-idx * WHEEL_ROW_H);
}
function confirmWheelSelection() {
  const item = wheelState.items[wheelState.index];
  if (!item) return;
  const kind = wheelState.kind;
  if (kind === 'import' || kind === 'export') {
    closeWheelSheet(false);
    item.run();
  } else {
    item.run();
    closeWheelSheet(false);
  }
}
function startWheelInertia(v0) {
  cancelWheelAnim();
  if (wheelReducedMotion()) { snapWheelToNearest(); return; }
  let v = v0;
  let last = performance.now();
  const min = wheelMinOffset();
  const step = (now) => {
    const dt = Math.min(40, now - last);
    last = now;
    wheelOffset += v * dt;
    v *= Math.pow(0.88, dt / 16.7);
    if (wheelOffset > 0) { wheelOffset = 0; v = 0; }
    if (wheelOffset < min) { wheelOffset = min; v = 0; }
    renderWheel();
    updateWheelCentre();
    if (Math.abs(v) < 0.03) { snapWheelToNearest(); return; }
    wheelRaf = requestAnimationFrame(step);
  };
  wheelRaf = requestAnimationFrame(step);
}
function snapWheelToNearest() {
  animateWheelTo(-wheelState.index * WHEEL_ROW_H);
}
function animateWheelTo(target) {
  cancelWheelAnim();
  const from = wheelOffset;
  if (Math.abs(target - from) < 0.5 || wheelReducedMotion()) {
    wheelOffset = target;
    renderWheel();
    updateWheelCentre();
    return;
  }
  const start = performance.now();
  const dur = 200;
  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const ease = 1 - Math.pow(1 - t, 3);
    wheelOffset = from + (target - from) * ease;
    renderWheel();
    updateWheelCentre();
    if (t < 1) wheelRaf = requestAnimationFrame(step);
    else { wheelOffset = target; renderWheel(); updateWheelCentre(); }
  };
  wheelRaf = requestAnimationFrame(step);
}
function handleMoreMenuPointerDown(e) {
  if (
    showMoreMenu.value &&
    moreMenuRef.value &&
    !moreMenuRef.value.contains(e.target) &&
    !(moreMenuPanelRef.value && moreMenuPanelRef.value.contains(e.target))
  ) {
    showMoreMenu.value = false;
  }
}

function handleToolbarImageUpload() {
  showImageMenu.value = false;
  editorPanelRef.value?.handleImageUpload();
}

function handleOpenImageStorageSettings() {
  showImageMenu.value = false;
  openSettings('storage');
}

function handleImageMenuPointerDown(e) {
  if (
    showImageMenu.value &&
    imageMenuRef.value &&
    !imageMenuRef.value.contains(e.target) &&
    !(imageMenuPanelRef.value && imageMenuPanelRef.value.contains(e.target))
  ) {
    showImageMenu.value = false;
  }
}

function handleToolbarDropdownPointerDown(e) {
  if (showSampleMenu.value && sampleMenuRef.value && !sampleMenuRef.value.contains(e.target)) {
    showSampleMenu.value = false;
  }
  if (showImportMenu.value && importMenuRef.value && !importMenuRef.value.contains(e.target)) {
    showImportMenu.value = false;
  }
  if (showExportMenu.value && exportMenuRef.value && !exportMenuRef.value.contains(e.target)) {
    showExportMenu.value = false;
  }
  if (!isNarrowToolbar.value && showDocThemeMenu.value && docThemeMenuRef.value && !docThemeMenuRef.value.contains(e.target)) {
    showDocThemeMenu.value = false;
  }
  if (showCodeThemeMenu.value && codeThemeMenuRef.value && !codeThemeMenuRef.value.contains(e.target)) {
    showCodeThemeMenu.value = false;
  }
  if (showMermaidMenu.value && mermaidMenuRef.value && !mermaidMenuRef.value.contains(e.target)) {
    showMermaidMenu.value = false;
  }
}

/* 排版主题面板的 mouseleave 本来是桌面端“鼠标移出就关”；窄屏下它是底部
   弹出层，关闭走遮罩 / × / 下滑 / Esc，mouseleave 在 iOS 触摸滚动时
   可能误触发，所以窄屏下直接放过。 */
function handleDocThemeMouseLeave() {
  if (!isNarrowToolbar.value) showDocThemeMenu.value = false;
}

/* ── 底部弹出层下滑关闭 ──
   只在窄屏生效。手指在面板顶部（内容已滚到顶，scrollTop 为 0）往下滑时
   拖动面板，松手时下滑超过 90px 就关闭，否则弹回；列表中间下滑仍是
   正常滚动，不会误关。拖动时 transition:none，避免面板滞后于手指；
   手指折返向上则放开拖动，让列表恢复原生滚动。 */
let sheetDrag = null;
function onSheetTouchStart(e) {
  if (!isNarrowToolbar.value) return;
  /* 滚轮区域的手势归滚轮自己管：面板的下滑关闭只从标题区触发，手指在滚轮
     上下拖动是滚轮滚动，绝不能把面板拖走。 */
  if (e.target?.closest?.('.wheel-picker')) return;
  const t = e.touches[0];
  sheetDrag = { startY: t.clientY, deltaY: 0, el: e.currentTarget, dragging: false };
}
function onSheetTouchMove(e) {
  if (!sheetDrag || !isNarrowToolbar.value) return;
  const dy = e.touches[0].clientY - sheetDrag.startY;
  sheetDrag.deltaY = dy;
  if (sheetDrag.dragging) {
    if (dy <= 0) {
      sheetDrag.dragging = false;
      sheetDrag.el.classList.remove('is-dragging');
      sheetDrag.el.style.transform = '';
      return;
    }
    e.preventDefault();
    sheetDrag.el.style.transform = `translateY(${dy}px)`;
    return;
  }
  if (dy > 0 && sheetDrag.el.scrollTop <= 0) {
    sheetDrag.dragging = true;
    sheetDrag.el.classList.add('is-dragging');
    e.preventDefault();
    sheetDrag.el.style.transform = `translateY(${dy}px)`;
  }
}
function onSheetTouchEnd() {
  if (!sheetDrag) return;
  const { el, deltaY, dragging } = sheetDrag;
  sheetDrag = null;
  if (!dragging) return;
  el.classList.remove('is-dragging');
  el.style.transform = '';
  if (deltaY > 90) closeAllToolbarMenus();
}

function handleToolbarMenuKeyDown(e) {
  if (e.key === 'Escape') {
    closeAllToolbarMenus();
  }
}

const activeThemeObj = computed(() =>
  allThemes.value.find(t => t.id === currentTheme.value) || allThemes.value[0]
);
const groupedDocThemes = computed(() => groupThemesByCategory(allThemes.value));

function openCustomizerFromDocTheme() {
  showDocThemeMenu.value = false;
  setThemePanelVisible(true);
}

const activeCodeThemeObj = computed(() =>
  codeThemes.find(ct => ct.id === currentCodeTheme.value) || codeThemes[0]
);

function toggleExportMenu() {
  const next = !showExportMenu.value;
  closeAllToolbarMenus();
  showExportMenu.value = next;
  if (showExportMenu.value) nextTick(() => anchorToolbarPopout(exportMenuRef.value?.querySelector('.btn-icon')));
}
function closeExportMenu() {
  showExportMenu.value = false;
}
function handleSaveTheme(styles) {
  const name = prompt('请输入新主题名称：');
  if (!name || !name.trim()) return;
  const id = 'custom-' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
  const cleanStyles = JSON.parse(JSON.stringify(styles || {}));

  const newTheme = {
    id,
    name: name.trim(),
    icon: 'Palette',
    dark: false,
    builtIn: false,
    isCustom: true,
    description: '用户自定义主题',
    tag: '我的主题',
    customStyles: cleanStyles,
    styles: {
      '--bg-app': cleanStyles.body?.backgroundColor || '#fcfcfc',
      '--bg-editor': cleanStyles.body?.backgroundColor || '#ffffff',
      '--bg-preview': cleanStyles.body?.backgroundColor || '#fdfdfd',
      '--text-main': cleanStyles.body?.color || '#2b2b2b',
      '--text-muted': '#595959',
      '--border-color': '#e1e4e8',
      '--accent-color': cleanStyles.h1?.color || '#2775b6',
      '--accent-hover': '#1e5d93',
      '--accent-bg': cleanStyles.blockquote?.backgroundColor || 'rgba(39, 117, 182, 0.05)',
      '--code-bg': cleanStyles.code?.backgroundColor || 'rgba(27,31,35,0.05)',
      '--code-text': cleanStyles.code?.color || '#bb2243',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    customCss: cleanStyles.customCss || '',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  themePresets.push(newTheme);
  themeCatalogVersion.value++;
  const customOnly = themePresets.filter(t => t.isCustom || !t.builtIn || t.id.startsWith('custom-'));
  saveCustomThemes(customOnly);
  realtimeSyncCustomTheme(newTheme);
  currentTheme.value = id;
  applyTheme(id);
  customStyles.value = cleanStyles;
  if (activeDocument.value) {
    activeDocument.value.themeId = id;
    activeDocument.value.codeThemeId = cleanStyles?.code?.codeThemeId || activeDocument.value.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
    activeDocument.value.customStyles = cleanStyles;
    activeDocument.value.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(activeDocument.value);
  }
  soundEngine.playChime();
  triggerAppToast(`新主题「${name.trim()}」已保存`);
}

function handleRenameCustomTheme({ themeId, name }) {
  const theme = themePresets.find(t => t.id === themeId);
  if (!theme || theme.builtIn) return;
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed === theme.name) return;
  theme.name = trimmed;
  theme.updatedAt = Date.now();
  const customOnly = themePresets.filter(t => t.isCustom || !t.builtIn || t.id.startsWith('custom-'));
  saveCustomThemes(customOnly);
  themeCatalogVersion.value++;
  realtimeSyncCustomTheme(theme);
  soundEngine.playClick();
  triggerAppToast(`主题已重命名为「${trimmed}」`);
}

function handleSaveCustomTheme({ themeId, name, styles, css }) {
  const theme = themePresets.find(t => t.id === themeId);
  if (!theme) return;
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (trimmedName) {
    theme.name = trimmedName;
  }
  const cleanStyles = JSON.parse(JSON.stringify(styles || {}));
  cleanStyles.customCss = css;
  theme.customStyles = cleanStyles;
  theme.customCss = css || '';
  theme.updatedAt = Date.now();
  if (!theme.styles) theme.styles = {};
  if (cleanStyles.body?.backgroundColor) {
    theme.styles['--bg-preview'] = cleanStyles.body.backgroundColor;
    theme.styles['--bg-editor'] = cleanStyles.body.backgroundColor;
  }
  if (cleanStyles.body?.color) {
    theme.styles['--text-main'] = cleanStyles.body.color;
  }
  if (cleanStyles.h1?.color) {
    theme.styles['--accent-color'] = cleanStyles.h1.color;
  }
  const customOnly = themePresets.filter(t => t.isCustom || !t.builtIn || t.id.startsWith('custom-'));
  saveCustomThemes(customOnly);
  themeCatalogVersion.value++;
  realtimeSyncCustomTheme(theme);
  currentTheme.value = themeId;
  applyTheme(themeId);
  customStyles.value = cleanStyles;
  if (activeDocument.value) {
    activeDocument.value.themeId = themeId;
    activeDocument.value.codeThemeId = cleanStyles?.code?.codeThemeId || activeDocument.value.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
    activeDocument.value.customStyles = cleanStyles;
    activeDocument.value.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(activeDocument.value);
  }
  soundEngine.playChime();
  triggerAppToast(`主题「${theme.name}」已更新`);
}

function handleCreateCustomThemeFromStudio({ name, styles, onCreated } = {}) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) return;
  const id = 'custom-' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
  const cleanStyles = JSON.parse(JSON.stringify(styles || {}));

  const newTheme = {
    id,
    name: trimmed,
    icon: 'Palette',
    dark: false,
    builtIn: false,
    isCustom: true,
    description: '用户自定义主题',
    tag: '我的主题',
    customStyles: cleanStyles,
    styles: {
      '--bg-app': cleanStyles.body?.backgroundColor || '#fcfcfc',
      '--bg-editor': cleanStyles.body?.backgroundColor || '#ffffff',
      '--bg-preview': cleanStyles.body?.backgroundColor || '#fdfdfd',
      '--text-main': cleanStyles.body?.color || '#2b2b2b',
      '--text-muted': '#595959',
      '--border-color': '#e1e4e8',
      '--accent-color': cleanStyles.h1?.color || '#2775b6',
      '--accent-hover': '#1e5d93',
      '--accent-bg': cleanStyles.blockquote?.backgroundColor || 'rgba(39, 117, 182, 0.05)',
      '--code-bg': cleanStyles.code?.backgroundColor || 'rgba(27,31,35,0.05)',
      '--code-text': cleanStyles.code?.color || '#bb2243',
      '--shadow-sm': '0 2px 8px rgba(0,0,0,0.02)',
      '--shadow-md': '0 8px 24px rgba(0,0,0,0.04)'
    },
    customCss: cleanStyles.customCss || '',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  themePresets.push(newTheme);
  themeCatalogVersion.value++;
  const customOnly = themePresets.filter(t => t.isCustom || !t.builtIn || t.id.startsWith('custom-'));
  saveCustomThemes(customOnly);
  realtimeSyncCustomTheme(newTheme);
  if (typeof onCreated === 'function') {
    onCreated(newTheme);
  }
  soundEngine.playChime();
  triggerAppToast(`新主题「${trimmed}」已创建`);
}

function handleDeleteCustomTheme({ themeId } = {}) {
  const index = themePresets.findIndex(t => t.id === themeId);
  if (index === -1) return;
  const target = themePresets[index];
  if (target.builtIn && !target.isCustom && !target.id.startsWith('custom-')) return;

  const removedName = target.name || '自定义主题';
  themePresets.splice(index, 1);
  const customOnly = themePresets.filter(t => t.isCustom || !t.builtIn || t.id.startsWith('custom-'));
  saveCustomThemes(customOnly);
  realtimeDeleteCustomTheme(themeId);
  themeCatalogVersion.value++;

  let docsChanged = false;
  for (const doc of documents.value) {
    if (doc && doc.themeId === themeId) {
      doc.themeId = 'raw-markdown';
      doc.customStyles = {};
      doc.updatedAt = Date.now();
      docsChanged = true;
    }
  }
  if (currentTheme.value === themeId) {
    currentTheme.value = 'raw-markdown';
    applyTheme('raw-markdown');
    customStyles.value = {};
  }
  if (docsChanged) {
    saveDocuments(documents.value);
    if (activeDocument.value) {
      realtimeSyncDoc(activeDocument.value);
    }
  }
  soundEngine.playClick();
  triggerAppToast(`主题「${removedName}」已删除`);
}

function handleApplyThemeFromStudio({ themeId, customStyles: nextStyles, codeThemeId, silent = false } = {}) {
  if (!themeId) return;
  const cleanStyles = JSON.parse(JSON.stringify(nextStyles || {}));
  const resolvedCodeTheme = codeThemeId || cleanStyles?.code?.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
  if (!cleanStyles.code) cleanStyles.code = {};
  cleanStyles.code.codeThemeId = resolvedCodeTheme;

  currentTheme.value = themeId;
  applyTheme(themeId);
  currentCodeTheme.value = resolvedCodeTheme;
  customStyles.value = cleanStyles;

  if (activeDocument.value) {
    activeDocument.value.themeId = themeId;
    activeDocument.value.codeThemeId = resolvedCodeTheme;
    activeDocument.value.customStyles = cleanStyles;
    activeDocument.value.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(activeDocument.value);
  }
  if (silent) {
    soundEngine.playClick();
  } else {
    const matched = themePresets.find(t => t.id === themeId);
    soundEngine.playChime();
    triggerAppToast(`已将「${matched?.name || '当前主题'}」应用到当前文章`);
  }
}

const isExtensionConnected = ref(false);

function handleCodeThemeSelect(id) {
  soundEngine.playClick();
  currentCodeTheme.value = id;
  showCodeThemeMenu.value = false;
  const newStyles = JSON.parse(JSON.stringify(customStyles.value || {}));
  if (!newStyles.code) newStyles.code = {};
  newStyles.code.codeThemeId = id;
  if (activeDocument.value) {
    activeDocument.value.codeThemeId = id;
    activeDocument.value.customStyles = newStyles;
    activeDocument.value.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(activeDocument.value);
  }
  customStyles.value = newStyles;
}

function handleCodeThemeChangeFromPreview(id) {
  currentCodeTheme.value = id;
  const newStyles = JSON.parse(JSON.stringify(customStyles.value || {}));
  if (!newStyles.code) newStyles.code = {};
  newStyles.code.codeThemeId = id;
  if (activeDocument.value) {
    activeDocument.value.codeThemeId = id;
    activeDocument.value.customStyles = newStyles;
    activeDocument.value.updatedAt = Date.now();
    saveDocuments(documents.value);
    realtimeSyncDoc(activeDocument.value);
  }
  customStyles.value = newStyles;
}

function hasMeaningfulCustomStyles(styles) {
  if (!styles || typeof styles !== 'object') return false;
  const keys = Object.keys(styles);
  if (keys.length === 0) return false;
  if (keys.length === 1 && keys[0] === 'body') {
    const b = styles.body || {};
    const bKeys = Object.keys(b);
    if (bKeys.every(k => (k === 'backgroundTexture' && b[k] === 'clean') || (k === 'materialTemplateId' && b[k] === 'none'))) {
      return false;
    }
  }
  return true;
}

// Watch activeDocument & themeCatalogVersion to sync document-level themeId, codeThemeId, and hydrated customStyles
watch([activeDocument, themeCatalogVersion], ([doc]) => {
  if (!doc) {
    currentTheme.value = 'raw-markdown';
    currentCodeTheme.value = 'mdnice-classic';
    applyTheme('raw-markdown');
    return;
  }
  const docThemeId = (doc.themeId && doc.themeId !== 'default') ? doc.themeId : 'raw-markdown';
  if (doc.themeId !== docThemeId) {
    doc.themeId = docThemeId;
  }
  if (currentTheme.value !== docThemeId) {
    currentTheme.value = docThemeId;
  }
  applyTheme(docThemeId);

  const docCodeThemeId = doc.customStyles?.code?.codeThemeId || doc.codeThemeId || 'mdnice-classic';
  if (doc.codeThemeId !== docCodeThemeId) {
    doc.codeThemeId = docCodeThemeId;
  }
  if (currentCodeTheme.value !== docCodeThemeId) {
    currentCodeTheme.value = docCodeThemeId;
  }

  // Hydrate theme styles if the document uses a non-raw theme and its customStyles has not been populated yet
  if (docThemeId !== 'raw-markdown' && !hasMeaningfulCustomStyles(doc.customStyles)) {
    const themeObj = themePresets.find(t => t.id === docThemeId);
    if (themeObj) {
      const hydrated = getThemeSavedStyles(docThemeId) || {};
      if (Object.keys(hydrated).length > 0) {
        doc.customStyles = hydrated;
      }
    }
  }
}, { immediate: true });

watch(
  [() => openTabIds.value.join(','), activeDocId, currentTheme, currentCodeTheme],
  () => {
    scheduleNeighborTabPrewarm();
  }
);

const changeTheme = (themeId) => {
  soundEngine.playClick();
  const normalizedThemeId = (themeId && themeId !== 'default') ? themeId : 'raw-markdown';
  currentTheme.value = normalizedThemeId;
  applyTheme(normalizedThemeId);

  // Update active document's themeId & customStyles to match the selected theme
  const newStyles = normalizedThemeId === 'raw-markdown' ? {} : (getThemeSavedStyles(normalizedThemeId) || {});
  if (activeDocument.value) {
    activeDocument.value.themeId = normalizedThemeId;
    activeDocument.value.codeThemeId = newStyles?.code?.codeThemeId || activeDocument.value.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
    activeDocument.value.customStyles = newStyles;
    activeDocument.value.updatedAt = Date.now();
    realtimeSyncDoc(activeDocument.value);
  }
  customStyles.value = newStyles;
  saveDocuments(documents.value);
};

const handleImport = ({ content, type, filename }) => {
  if (type === 'html') {
    markdownContent.value = htmlToMarkdown(content);
  } else {
    markdownContent.value = content;
  }
};

// ── export ──
function getExportTitle() {
  const m = markdownContent.value.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : '未命名文档';
}

function downloadBlob(content, filename, mime) {
  let blob;
  if (content instanceof Blob) {
    blob = content;
  } else {
    // Prepend UTF-8 BOM (\uFEFF) for text files so Word, Excel, and text editors recognize UTF-8 encoding
    const needBOM = mime.includes('text') || mime.includes('msword') || mime.includes('markdown') || mime.includes('html');
    const textContent = needBOM ? '\uFEFF' + content : content;
    blob = new Blob([textContent], { type: mime });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Reuse compileToWeChatHtml for export — it produces inline-styled HTML with
// Mac-dot SVG headers, syntax highlighting, code shadows, and all theme styles.
function getStyledHtml() {
  if (!markdownContent.value) return '';
  const rawHtml = parseMarkdownWithDocToc(markdownContent.value);
  const cleaned = cleanEmptyListItems(rawHtml);
  const effectiveCodeTheme = customStyles.value?.code?.codeThemeId || currentCodeTheme.value || 'mdnice-classic';
  return compileToWeChatHtml(
    cleaned,
    currentTheme.value,
    effectiveCodeTheme,
    customStyles.value?.customCss || '',
    customStyles.value,
    null,
    { isExport: true, imageOverrides: activeDocImageOverrides.value }
  );
}

function exportMD() {
  soundEngine.playClick();
  downloadBlob(markdownContent.value, getExportTitle() + '.md', 'text/markdown;charset=utf-8');
}

function exportHTML() {
  soundEngine.playClick();
  const title = getExportTitle();
  const body = getStyledHtml();
  const full = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><title>${title}</title></head>
<body style="max-width:700px;margin:40px auto;padding:20px;">
${body}
</body></html>`;
  downloadBlob(full, title + '.html', 'text/html;charset=utf-8');
}

// Pre-process images for Canvas / PDF export: convert to Base64 to bypass CORS & ensure auto-adapting width
async function prepareContainerImages(container) {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(imgs.map(async (img) => {
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';

    const src = img.getAttribute('src') || '';
    if (!src || src.startsWith('data:')) return;

    // Determine if the image is same-origin. Cross-origin images (e.g. OSS
    // buckets without CORS headers) can't be fetched directly — the browser
    // logs an uncatchable CORS error for the direct fetch, so we must skip it
    // and go straight to a CORS proxy.
    let isSameOrigin = false;
    try {
      isSameOrigin = !src.startsWith('http') ||
        new URL(src).origin === window.location.origin;
    } catch { isSameOrigin = false; }

    const attempts = isSameOrigin
      ? [src]
      : [
          `https://proxy.cors.sh/${src}`,
          `https://api.allorigins.win/raw?url=${encodeURIComponent(src)}`,
          `https://corsproxy.io/?url=${encodeURIComponent(src)}`
        ];

    for (const url of attempts) {
      try {
        const response = await fetch(url, { mode: 'cors' });
        if (!response.ok) continue;
        const blob = await response.blob();
        await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            if (reader.result) {
              img.setAttribute('src', reader.result);
            }
            resolve();
          };
          reader.onerror = resolve;
          reader.readAsDataURL(blob);
        });
        break; // converted successfully, stop trying
      } catch (e) {
        logger.warn('[NiceMD] Image Base64 conversion attempt failed for:', url, e);
      }
    }
  }));

  await new Promise(r => setTimeout(r, 150));
}

// ── real .docx (native OOXML, fully editable) export using the `docx` library ──
// html-docx-js-typescript embeds HTML as an altChunk blob, which Word treats as
// non-editable embedded content. Here we parse the markdown into native Word
// paragraphs / tables / runs so every line is real, editable text.

// Lazily loaded docx namespace (item 3) — filled by exportWord() just
// before the helpers below run. docx is only downloaded when the user
// exports Word, and exportWord() is the only caller of these helpers.
let docxNs = null;

function mdTextToRuns(text) {
  const runs = [];
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|~~[^~]+~~)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**')) {
      runs.push(new docxNs.TextRun({ text: part.slice(2, -2), bold: true }));
    } else if (part.startsWith('~~') && part.endsWith('~~')) {
      runs.push(new docxNs.TextRun({ text: part.slice(2, -2), strike: true }));
    } else if (part.startsWith('`') && part.endsWith('`')) {
      runs.push(new docxNs.TextRun({ text: part.slice(1, -1), font: 'Consolas' }));
    } else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      runs.push(new docxNs.TextRun({ text: part.slice(1, -1), italics: true }));
    } else {
      runs.push(new docxNs.TextRun({ text: part }));
    }
  }
  if (!runs.length) runs.push(new docxNs.TextRun({ text }));
  return runs;
}

async function fetchImageBytes(src) {
  const urls = [
    src,
    `https://proxy.cors.sh/${src}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(src)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(src)}`
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength) return buf;
    } catch { /* try next */ }
  }
  return null;
}

async function mdToDocxWithImages(tokens) {
  // Collect images in order of appearance, then fetch each and build ImageRuns.
  const imgList = [];
  (function collect(items) {
    for (const t of items) {
      if (t.type === 'image' && t.href) {
        imgList.push({ href: t.href, alt: t.text || '' });
      } else if (t.type === 'paragraph' && t.tokens && Array.isArray(t.tokens)) {
        collect(t.tokens);
      }
    }
  })(tokens);

  const MAX_W = 520;
  const prepared = await Promise.all(imgList.map(async (img) => {
    const bytes = await fetchImageBytes(img.href);
    if (!bytes) return null;
    const blob = new Blob([bytes]);
    const bitmap = await createImageBitmap(blob);
    const naturalW = bitmap.width;
    const naturalH = bitmap.height;
    const w = Math.min(naturalW, MAX_W);
    const h = naturalH ? Math.round((w / naturalW) * naturalH) : w;
    return { bytes, w, h, type: blob.type || 'image/png' };
  }));

  let imgIdx = 0;
  const getImg = () => prepared[imgIdx++];

  // Build an ImageRun (or fallback text) for an image token.
  const imgParagraph = (tk) => {
    const p = getImg();
    if (p) {
      return new docxNs.Paragraph({
        children: [new docxNs.ImageRun({
          data: p.bytes,
          transformation: { width: p.w, height: p.h },
          type: p.type
        })],
        alignment: docxNs.AlignmentType.CENTER,
        spacing: { before: 120, after: 120 }
      });
    }
    return new docxNs.Paragraph({
      children: [new docxNs.TextRun({ text: `[图片: ${tk.text || tk.href || ''}]`, color: '888888' })],
      alignment: docxNs.AlignmentType.CENTER,
      spacing: { before: 120, after: 120 }
    });
  };

  // Split a paragraph token into runs, inlining images in place.
  const paragraphWithImages = (t) => {
    const hasImg = t.tokens && t.tokens.some(tk => tk.type === 'image');
    if (!hasImg) {
      return [new docxNs.Paragraph({
        children: mdTextToRuns(t.text),
        spacing: { after: 120, line: 360 }
      })];
    }
    const runs = [];
    for (const tk of t.tokens) {
      if (tk.type === 'image') {
        const p = getImg();
        if (p) {
          runs.push(new docxNs.ImageRun({
            data: p.bytes,
            transformation: { width: p.w, height: p.h },
            type: p.type
          }));
        } else {
          runs.push(new docxNs.TextRun({ text: `[图片]`, color: '888888' }));
        }
      } else {
        runs.push(...mdTextToRuns(tk.raw || tk.text || ''));
      }
    }
    return [new docxNs.Paragraph({
      children: runs,
      alignment: docxNs.AlignmentType.CENTER,
      spacing: { before: 120, after: 120 }
    })];
  };

  const out = [];
  (function walk(items) {
    for (const t of items) {
      switch (t.type) {
        case 'image':
          out.push(imgParagraph(t));
          break;
        case 'paragraph':
          if (isDocTocToken(t)) {
            extractHeadingsFromTokens(tokens).forEach((item) => {
              out.push(new docxNs.Paragraph({
                children: [new docxNs.TextRun({ text: item.text })],
                bullet: { level: Math.min(item.level, 4) },
                spacing: { after: 60 }
              }));
            });
            break;
          }
          out.push(...paragraphWithImages(t));
          break;
        case 'heading': {
          const depth = Math.min(t.depth || 1, 6);
          const headingMap = {
            1: docxNs.HeadingLevel.HEADING_1, 2: docxNs.HeadingLevel.HEADING_2, 3: docxNs.HeadingLevel.HEADING_3,
            4: docxNs.HeadingLevel.HEADING_4, 5: docxNs.HeadingLevel.HEADING_5, 6: docxNs.HeadingLevel.HEADING_6
          };
          out.push(new docxNs.Paragraph({
            children: mdTextToRuns(t.text),
            heading: headingMap[depth],
            spacing: { before: 240, after: 120 }
          }));
          break;
        }
        case 'blockquote':
          out.push(new docxNs.Paragraph({
            children: mdTextToRuns(t.text),
            indent: { left: 400 },
            border: { left: { style: 'single', size: 12, color: '999999' } },
            spacing: { after: 120 }
          }));
          break;
        case 'list': {
          (t.items || []).forEach((item, i) => {
            const itemText = item.text || '';
            out.push(new docxNs.Paragraph({
              children: mdTextToRuns(itemText),
              numbering: t.ordered ? { reference: 'ordered-list', level: 0 } : undefined,
              bullet: t.ordered ? undefined : { level: 0 },
              spacing: { after: 60 }
            }));
          });
          break;
        }
        case 'code': {
          const lines = (t.text || '').split('\n');
          out.push(new docxNs.Paragraph({
            children: lines.map((l, i) => new docxNs.TextRun({
              text: l + (i < lines.length - 1 ? '\n' : ''),
              font: 'Consolas',
              size: 18,
              shading: { type: 'clear', color: 'auto', fill: 'F5F5F5' }
            })),
            indent: { left: 300 },
            spacing: { after: 120 }
          }));
          break;
        }
        case 'table': {
          const headerRow = t.header || [];
          const rows = t.rows || [];
          const makeRow = (cells, isHeader) => new docxNs.TableRow({
            children: cells.map((cell) => new docxNs.TableCell({
              children: [new docxNs.Paragraph({
                children: mdTextToRuns(cell.text || ''),
                spacing: { after: 0 }
              })],
              shading: isHeader ? { type: 'clear', fill: 'EDEDED' } : undefined
            }))
          });
          const tableRows = [];
          if (headerRow.length) tableRows.push(makeRow(headerRow, true));
          rows.forEach(r => tableRows.push(makeRow(r, false)));
          if (tableRows.length) {
            out.push(new docxNs.Table({
              width: { size: 100, type: docxNs.WidthType.PERCENTAGE },
              rows: tableRows
            }));
          }
          break;
        }
        case 'space':
          out.push(new docxNs.Paragraph({ children: [] }));
          break;
        default:
          break;
      }
    }
  })(tokens);

  return out;
}

async function exportWord() {
  soundEngine.playClick();
  const title = getExportTitle();
  try {
    ensureMarkdownExtensions();
    docxNs = await import('docx');
    const { Document, Packer } = docxNs;
    const tokens = marked.lexer(stripYamlFrontMatter(markdownContent.value || ''));
    const children = await mdToDocxWithImages(tokens);

    const doc = new Document({
      creator: 'NiceMD',
      title,
      styles: {
        default: {
          document: {
            run: { font: 'PingFang SC', size: 24, color: '333333' }
          }
        }
      },
      numbering: {
        config: [{
          reference: 'ordered-list',
          levels: [{ level: 0, format: 'decimal', text: '%1.', alignment: 'left' }]
        }]
      },
      sections: [{ properties: {}, children }]
    });

    const blob = await Packer.toBlob(doc);
    downloadBlob(blob, title + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  } catch (err) {
    logger.error('[NiceMD] docx export failed:', err);
    alert('导出 Word 失败：' + (err.message || '未知错误'));
  }
}

// ── PNG long-image export (Web desktop width 750px) ──
async function exportPNG() {
  soundEngine.playClick();
  if (!markdownContent.value) return;
  const title = getExportTitle();

  let host = null;
  try {
    const styledHtml = getStyledHtml();
    host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;width:750px;z-index:-9999;opacity:0.01;pointer-events:none;background:#ffffff;';
    const inner = document.createElement('div');
    inner.style.cssText = 'width:750px;padding:32px 40px;box-sizing:border-box;background:#ffffff;color:#2e3440;font-size:15px;line-height:1.8;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;';
    inner.innerHTML = styledHtml;
    host.appendChild(inner);
    document.body.appendChild(host);

    await prepareContainerImages(inner);

    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(inner, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 750
    });

    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, title + '.png', 'image/png');
    }, 'image/png');
  } catch (err) {
    logger.error('[NiceMD] html2canvas Web PNG export failed:', err);
  } finally {
    if (host && host.parentNode) {
      document.body.removeChild(host);
    }
  }
}

// ── PDF export via browser print (iframe) ──
// (The html2pdf.js branch was dead code — the library was never imported,
// so export always fell through to here. The dependency is removed.)
function printViaIframe(bodyHtml, title) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:none;visibility:hidden;';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @page { margin: 15mm; }
    }
    body {
      max-width: 750px;
      margin: 20px auto;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      font-size: 15px;
      line-height: 1.75;
      color: #2e3440;
      background: #fff;
    }
    img { max-width: 100%; height: auto; }
    pre, code { font-family: "Fira Code", Consolas, Monaco, monospace; }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`);
  doc.close();

  iframe.contentWindow.focus();
  setTimeout(() => {
    iframe.contentWindow.print();
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1000);
  }, 300);
}

async function exportPDF(options = {}) {
  const { raw = false } = options;
  soundEngine.playClick();
  if (!markdownContent.value) return;
  const title = getExportTitle();

  let styledHtml = '';
  if (raw) {
    // Pure raw markdown HTML without WeChat preset theme styles or colors
    const rawHtml = parseMarkdownWithDocToc(markdownContent.value);
    styledHtml = cleanEmptyListItems(rawHtml);
  } else {
    styledHtml = getStyledHtml();
  }

  // Force Web mode container (750px desktop web width)
  let host = null;
  try {
    host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;width:750px;z-index:-9999;opacity:0.01;pointer-events:none;background:#ffffff;';
    const inner = document.createElement('div');
    
    if (raw) {
      inner.style.cssText = 'width:750px;padding:36px 48px;box-sizing:border-box;background:#ffffff;color:#24292f;font-size:15px;line-height:1.7;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;';
    } else {
      inner.style.cssText = 'width:750px;padding:32px 40px;box-sizing:border-box;background:#ffffff;color:#2e3440;font-size:15px;line-height:1.8;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;';
    }
    inner.innerHTML = styledHtml;

    // Prepend plain GitHub-like unstyled document CSS if raw mode
    if (raw) {
      const styleTag = document.createElement('style');
      styleTag.textContent = `
        h1, h2, h3, h4, h5, h6 { font-family: inherit; font-weight: 600; color: #1f2328; margin-top: 1.5em; margin-bottom: 0.6em; line-height: 1.25; }
        h1 { font-size: 2em; border-bottom: 1px solid #d8dee4; padding-bottom: 0.3em; }
        h2 { font-size: 1.5em; border-bottom: 1px solid #d8dee4; padding-bottom: 0.3em; }
        h3 { font-size: 1.25em; }
        p { margin-top: 0; margin-bottom: 1em; }
        blockquote { padding: 0.5em 1em; color: #656d76; border-left: 0.25em solid #d0d7de; margin: 0 0 1em 0; background: #f6f8fa; border-radius: 0 4px 4px 0; }
        pre { background: #f6f8fa; padding: 16px; border-radius: 6px; overflow: auto; font-family: Consolas, "Liberation Mono", Menlo, monospace; font-size: 13px; line-height: 1.45; }
        code { font-family: Consolas, "Liberation Mono", Menlo, monospace; font-size: 85%; background: rgba(175,184,193,0.2); padding: 0.2em 0.4em; border-radius: 6px; }
        pre code { background: transparent; padding: 0; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 1em; }
        th, td { border: 1px solid #d0d7de; padding: 8px 12px; }
        th { background: #f6f8fa; font-weight: 600; }
        ul, ol { padding-left: 2em; margin-top: 0; margin-bottom: 1em; }
        img { max-width: 100%; height: auto; }
      `;
      inner.insertBefore(styleTag, inner.firstChild);
    }

    host.appendChild(inner);
    document.body.appendChild(host);

    await prepareContainerImages(inner);

  } catch (err) {
    logger.warn('[NiceMD] PDF prepare failed, falling back to iframe print:', err);
  } finally {
    if (host && host.parentNode) {
      document.body.removeChild(host);
    }
  }

  printViaIframe(styledHtml, title);
}

const openLaunchpad = () => {
  soundEngine.playChime();
  isLaunchpadOpen.value = true;
};

const closeLaunchpad = () => {
  soundEngine.playClick('backspace');
  isLaunchpadOpen.value = false;
};

const isCollageModalOpen = ref(false);

const openCollageModal = () => {
  soundEngine.playClick();
  isCollageModalOpen.value = true;
};

const closeCollageModal = () => {
  soundEngine.playClick('backspace');
  isCollageModalOpen.value = false;
};

const handleInsertCollageImage = ({ markdown, url }) => {
  if (editorPanelRef.value?.insertTextAtCursor) {
    editorPanelRef.value.insertTextAtCursor(markdown);
  } else {
    markdownContent.value += '\n' + markdown + '\n';
  }
};

const settingsInitialTab = ref('');
const isSidebarSyncing = ref(false);

const CLOUD_SYNC_PROVIDER_NAMES = {
  tidb: 'TiDB Cloud',
  neon: 'Neon Postgres',
  github: 'GitHub 仓库',
  oss: '阿里云 OSS',
  cos: '腾讯云 COS',
  qiniu: '七牛云 Kodo',
  upyun: '又拍云 USS',
  obs: '华为云 OBS',
  s3: '兼容 S3 存储',
};

const openSettings = (tab = '') => {
  closeAllToolbarMenus();
  soundEngine.playChime();
  settingsInitialTab.value = typeof tab === 'string' ? tab : '';
  isSettingsOpen.value = true;
};

// ── Tencent Zhuque AI Text Detection ──
const zhuqueConfig = ref(loadZhuqueConfig());
const zhuqueServerHasDefaultKey = ref(false);
const zhuqueDetecting = ref(false);
const zhuqueResultsByDoc = reactive({});
const zhuqueHistoryByDoc = reactive({});

const activeZhuqueState = computed(() => {
  const id = activeDocId.value;
  return id ? zhuqueResultsByDoc[id] || null : null;
});

const activeZhuqueHistory = computed(() => {
  const id = activeDocId.value;
  if (!id) return [];
  if (!Array.isArray(zhuqueHistoryByDoc[id])) {
    zhuqueHistoryByDoc[id] = loadZhuqueHistory(id);
  }
  return zhuqueHistoryByDoc[id];
});

const activeZhuqueBadgeText = computed(() => {
  const ratio = activeZhuqueState.value?.result?.ratios?.ai;
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '';
  return `${Math.round(ratio)}%`;
});

function refreshZhuqueConfigFromStorage() {
  zhuqueConfig.value = loadZhuqueConfig();
}

function applyActiveZhuqueHighlights() {
  const panel = editorPanelRef.value;
  if (!panel || typeof panel.setZhuqueHighlights !== 'function') return;
  const state = activeZhuqueState.value;
  if (!state || !state.result) {
    panel.clearZhuqueHighlights?.();
    return;
  }
  const filtered = filterZhuqueSegments(state.result.segments || [], state.filter || 'all');
  panel.setZhuqueHighlights(filtered, state.activeSegmentId || '');
}

watch(activeDocId, () => {
  nextTick(() => {
    applyActiveZhuqueHighlights();
  });
});

function collapsePreviewForZhuqueDetect() {
  if (!editorVisible.value || previewVisible.value) {
    applyPaneVisibility(
      { editorVisible: true, previewVisible: false },
      { persistPreviewPreference: false, autoHiddenForEmpty: false }
    );
  }
  if (isNarrowToolbar.value) {
    mobileActiveView.value = 'editor';
  }
}

async function runZhuqueDetection() {
  if (zhuqueDetecting.value) return;
  const docId = activeDocId.value;
  if (!docId) return;

  refreshZhuqueConfigFromStorage();
  if (!isZhuqueReady(zhuqueConfig.value, zhuqueServerHasDefaultKey.value)) {
    triggerAppToast('请先在「配置中心 → AI 检测」启用并填写朱雀 API Key', 'warning');
    openSettings('ai-detect');
    return;
  }

  const content = String(markdownContent.value || '');
  if (!content.trim()) {
    triggerAppToast('当前文档暂无可检测内容', 'warning');
    return;
  }

  collapsePreviewForZhuqueDetect();
  zhuqueDetecting.value = true;
  soundEngine.playClick();
  try {
    const result = await requestZhuqueDetect({
      markdown: content,
      config: zhuqueConfig.value
    });
    const existingFilter = zhuqueResultsByDoc[docId]?.filter || 'all';
    zhuqueResultsByDoc[docId] = {
      result,
      filter: existingFilter,
      activeSegmentId: '',
      cardOpen: true
    };
    zhuqueHistoryByDoc[docId] = appendZhuqueHistory(docId, result);
    collapsePreviewForZhuqueDetect();
    await nextTick();
    applyActiveZhuqueHighlights();
    soundEngine.playChime();
    triggerAppToast(`检测完成 · AI特征 ${result.ratios.ai.toFixed(1)}%`, 'success');
  } catch (err) {
    triggerAppToast(err?.message || '朱雀 AI 检测失败，请稍后重试', 'error');
  } finally {
    zhuqueDetecting.value = false;
  }
}

function handleToolbarZhuqueClick() {
  if (zhuqueDetecting.value) return;
  const state = activeZhuqueState.value;
  if (state && !state.cardOpen) {
    soundEngine.playClick();
    collapsePreviewForZhuqueDetect();
    state.cardOpen = true;
    nextTick(() => {
      applyActiveZhuqueHighlights();
    });
    return;
  }
  void runZhuqueDetection();
}

function handleZhuqueFilterChange(nextFilter) {
  const state = activeZhuqueState.value;
  if (!state) return;
  state.filter = nextFilter || 'all';
  state.activeSegmentId = '';
  applyActiveZhuqueHighlights();
}

function handleZhuqueSelectSegment(seg) {
  const state = activeZhuqueState.value;
  if (!state || !seg) return;
  state.activeSegmentId = seg.id;
  applyActiveZhuqueHighlights();
  editorPanelRef.value?.focusZhuqueSegment?.(seg.from, seg.to);
}

function handleMinimapZhuqueSegmentSelect(payload) {
  if (!payload) return;
  const state = activeZhuqueState.value;
  const seg = state?.result?.segments?.find((item) => item.id === payload.id);
  if (seg) {
    handleZhuqueSelectSegment(seg);
    return;
  }
  editorPanelRef.value?.focusZhuqueSegment?.(payload.from, payload.to);
}

function handleZhuqueStepSegment(delta) {
  const state = activeZhuqueState.value;
  if (!state || !state.result) return;
  const visible = filterZhuqueSegments(state.result.segments || [], state.filter || 'all');
  const pool =
    state.filter === 'all'
      ? (() => {
          const risk = visible.filter((s) => s.category === 'ai' || s.category === 'suspected');
          return risk.length > 0 ? risk : visible;
        })()
      : visible;
  if (pool.length === 0) return;

  const curIdx = pool.findIndex((s) => s.id === state.activeSegmentId);
  const nextIdx =
    curIdx < 0
      ? delta >= 0
        ? 0
        : pool.length - 1
      : (curIdx + delta + pool.length) % pool.length;
  handleZhuqueSelectSegment(pool[nextIdx]);
}

function handleZhuqueCollapseCard() {
  const state = activeZhuqueState.value;
  if (!state) return;
  state.cardOpen = false;
}

function handleZhuqueClearResult() {
  const docId = activeDocId.value;
  if (docId && zhuqueResultsByDoc[docId]) {
    delete zhuqueResultsByDoc[docId];
  }
  editorPanelRef.value?.clearZhuqueHighlights?.();
}

function handleZhuqueClearHistory() {
  const docId = activeDocId.value;
  if (!docId) return;
  clearZhuqueHistory(docId);
  zhuqueHistoryByDoc[docId] = [];
  triggerAppToast('已清空本文档检测历史', 'info');
}

async function handleSidebarCloudSync(action) {
  if (isSidebarSyncing.value) return;

  const info = getConfiguredCloudSyncInfo();
  if (!info.configured || !info.syncArg) {
    openSettings('cloud');
    return;
  }

  const provider = info.provider;
  const providerLabel = CLOUD_SYNC_PROVIDER_NAMES[provider] || '云端存储';
  const targetLabel = (provider === 'tidb' || provider === 'neon') ? '云端数据库' : providerLabel;

  if (action === 'push') {
    const ok = await showConfirm({
      title: `全量备份到 ${targetLabel}`,
      message: `确认将本地全部文档、分组、历史版本和自定义主题完整备份至 ${providerLabel} 吗？云端已有记录将被更新。`,
      confirmText: '开始备份',
    });
    if (!ok) return;
  } else if (action === 'pull') {
    const ok = await showConfirm({
      title: `从 ${targetLabel} 还原数据`,
      message: `⚠️ 此操作将从 ${providerLabel} 拉取所有云端文档、分组、历史版本及自定义主题并更新本地，确定继续吗？`,
      confirmText: '立即拉取',
      danger: true,
    });
    if (!ok) return;
  } else if (action !== 'bidirectional') {
    return;
  }

  isSidebarSyncing.value = true;
  docCloudSyncState.value = 'syncing';
  docCloudSyncError.value = '';
  try {
    const localDocs = documents.value;
    const localGroups = groups.value;
    const localHistories = getAllDocSnapshots();
    const localThemes = loadCustomThemes();
    const localPlatforms = loadCustomPlatforms();

    if (action === 'push') {
      const res = await pushAllToCloud(
        info.syncArg,
        localDocs,
        localGroups,
        localHistories,
        localThemes,
        provider,
        localPlatforms
      );
      docCloudSyncState.value = 'synced';
      refreshCloudSyncMeta();
      soundEngine.playChime();
      triggerAppToast(`已推送 ${res.pushedDocs} 篇文档、${res.pushedGroups} 个分组到 ${providerLabel}`);
      return;
    }

    if (action === 'pull') {
      const res = await pullFromCloud(info.syncArg, provider);
      handleSyncComplete(res);
      docCloudSyncState.value = 'synced';
      refreshCloudSyncMeta();
      soundEngine.playChime();
      triggerAppToast(`已从 ${providerLabel} 拉取 ${(res.docs || []).length} 篇文档、${(res.groups || []).length} 个分组`);
      return;
    }

    const res = await syncCloudBidirectional(
      info.syncArg,
      localDocs,
      localGroups,
      localHistories,
      localThemes,
      provider,
      localPlatforms
    );
    handleSyncComplete(res);
    docCloudSyncState.value = 'synced';
    refreshCloudSyncMeta();
    soundEngine.playChime();
    triggerAppToast(`双向同步完成：共 ${(res.docs || []).length} 篇文档、${(res.groups || []).length} 个分组`);
  } catch (err) {
    docCloudSyncState.value = 'error';
    docCloudSyncError.value = err?.message || '同步失败';
    triggerAppToast('同步失败：' + (err?.message || '请检查网络与云端配置'));
  } finally {
    isSidebarSyncing.value = false;
  }
}

// ── Global App Toast (Dynamic Glass HUD) ──
const appToastText = ref('');
const appToastType = ref('success');
const appToastKey = ref(0);
let appToastTimer = null;

function inferToastType(text = '') {
  const s = String(text);
  if (/失败|错误|无效|异常|拒绝|无法|超时/.test(s)) return 'error';
  if (/为空|请先|未配置|注意|警告|清理|删除|断开|关闭|已禁用/.test(s)) return 'warning';
  if (/推送|拉取|同步|云端|备份|恢复|OSS|GitHub|TiDB|Neon/.test(s)) return 'sync';
  return 'success';
}

const triggerAppToast = (msg, explicitType = '') => {
  const cleanMsg = String(msg || '').replace(/^(?:✨|🎉|⚠️|❌|✅|💡|🔔)+\s*/u, '').trim();
  if (!cleanMsg) return;
  appToastText.value = cleanMsg;
  appToastType.value = explicitType || inferToastType(cleanMsg);
  appToastKey.value++;
  clearTimeout(appToastTimer);
  appToastTimer = setTimeout(() => {
    appToastText.value = '';
  }, 1300);
};

// Renders html content helper for Launchpad (LRU-cached to avoid synchronous full-doc re-parse on open)
const getCompiledHtml = () => {
  if (!markdownContent.value) return '';
  return getCompiledMarkdownHtml(markdownContent.value);
};

const activeScrollPane = ref('editor');
const scrollPercentage = ref(0);
const syncScrollEnabled = ref(loadSyncScrollPreference());

function refreshGeneralSettings() {
  syncScrollEnabled.value = loadSyncScrollPreference();
}

// Modal & panel state
const isSettingsOpen = ref(false);
const isUpdateModalOpen = ref(false);
const isLaunchpadOpen = ref(false);
const showThemePanel = ref(false);
const isThemePanelSnapping = ref(false);
let themePanelSnapRaf1 = 0;
let themePanelSnapRaf2 = 0;

function triggerLayoutSnap() {
  if (typeof window === 'undefined') return;
  cancelAnimationFrame(themePanelSnapRaf1);
  cancelAnimationFrame(themePanelSnapRaf2);
  isThemePanelSnapping.value = true;
  themePanelSnapRaf1 = requestAnimationFrame(() => {
    themePanelSnapRaf2 = requestAnimationFrame(() => {
      isThemePanelSnapping.value = false;
      themePanelSnapRaf1 = 0;
      themePanelSnapRaf2 = 0;
    });
  });
}

watch(showThemePanel, () => {
  triggerLayoutSnap();
}, { flush: 'sync' });

watch([isSettingsOpen, isUpdateModalOpen, isLaunchpadOpen], (states) => {
  if (states.some(Boolean)) {
    closeAllToolbarMenus();
  }
});

const desktopTitleBarRef = ref(null);

const isElectronClient = computed(() => {
  if (typeof window === 'undefined') return false;
  return Boolean(window.electronAPI?.isElectron);
});

const isDesktopClient = computed(() => {
  if (typeof window === 'undefined') return false;
  if (isElectronClient.value) return true;
  try {
    return new URLSearchParams(window.location.search).get('desktop') === '1';
  } catch {
    return false;
  }
});

const desktopTitleBarConfig = computed(() => {
  if (typeof window === 'undefined') {
    return getDesktopTitleBarConfig({ isDesktopClient: false });
  }
  const platform = resolveDesktopPlatform({
    electronPlatform: window.electronAPI?.platform || '',
    search: window.location.search || '',
  });
  return getDesktopTitleBarConfig({
    isDesktopClient: isDesktopClient.value,
    isElectron: isElectronClient.value,
    platform,
  });
});

watch(
  () => desktopTitleBarConfig.value.visible,
  (visible) => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('has-desktop-titlebar', Boolean(visible));
    document.documentElement.style.setProperty('--desktop-titlebar-offset', visible ? '36px' : '0px');
  },
  { immediate: true }
);

function handleDesktopMenuCommand(item) {
  if (!item || !item.id) return;
  closeAllToolbarMenus();
  switch (item.id) {
    case 'new-doc':
      currentView.value = 'editor';
      handleCreateDoc();
      return;
    case 'import-doc':
      currentView.value = 'editor';
      nextTick(() => editorPanelRef.value?.triggerFileInput?.('.md,.markdown,.docx,.doc,.html,.htm,.txt'));
      return;
    case 'export-md':
      exportMD();
      return;
    case 'export-pdf':
      exportPDF();
      return;
    case 'open-settings':
      openSettings();
      return;
    case 'undo':
      if (isElectronClient.value) {
        window.electronAPI?.runMenuAction?.('undo');
      } else {
        editorPanelRef.value?.handleUndo?.();
      }
      return;
    case 'redo':
      if (isElectronClient.value) {
        window.electronAPI?.runMenuAction?.('redo');
      } else {
        editorPanelRef.value?.handleRedo?.();
      }
      return;
    case 'find-replace':
      currentView.value = 'editor';
      nextTick(() => editorPanelRef.value?.openFindReplace?.());
      return;
    case 'toggle-sidebar':
      handleToggleDocs();
      return;
    case 'toggle-preview':
      togglePreview();
      return;
    case 'syntax-sample':
      currentView.value = 'editor';
      handleFillSample();
      return;
    case 'check-update':
      openUpdateModal();
      return;
    default:
      if (item.nativeAction && isElectronClient.value) {
        window.electronAPI?.runMenuAction?.(item.nativeAction);
        return;
      }
      if (item.id === 'toggle-fullscreen' && typeof document !== 'undefined') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        } else {
          document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } else if (item.id === 'reload' && typeof window !== 'undefined') {
        window.location.reload();
      }
  }
}

const appUpdateState = reactive({
  status: 'idle',
  hasUpdate: false,
  checking: false,
  currentVersion: getBuildTimeAppVersion(),
  latestVersion: '',
  repoSlug: getBuildTimeRepoSlug(),
  platform: '',
  arch: '',
  result: null,
  download: {
    state: 'idle',
    percent: 0,
    receivedBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    fileName: '',
    filePath: '',
    version: '',
    error: ''
  }
});

let startupUpdateTimer = 0;
let detachUpdateDownloadProgress = null;

function applyUpdateDownloadProgress(payload) {
  if (!payload || typeof payload !== 'object') return;
  appUpdateState.download.state = payload.state || 'idle';
  appUpdateState.download.percent = Number(payload.percent) || 0;
  appUpdateState.download.receivedBytes = Number(payload.receivedBytes) || 0;
  appUpdateState.download.totalBytes = Number(payload.totalBytes) || 0;
  appUpdateState.download.bytesPerSecond = Number(payload.bytesPerSecond) || 0;
  appUpdateState.download.fileName = payload.fileName || appUpdateState.download.fileName || '';
  appUpdateState.download.filePath = payload.filePath || appUpdateState.download.filePath || '';
  appUpdateState.download.version = payload.version || appUpdateState.latestVersion || '';
  appUpdateState.download.error = payload.error || '';
}

async function runAppUpdateCheck({ silent = true } = {}) {
  if (appUpdateState.checking) return;
  appUpdateState.checking = true;
  try {
    const info = await getDesktopAppInfo();
    const overrideRepo = getSavedUpdateRepoOverride();
    const effectiveRepo = overrideRepo || info.repository || getBuildTimeRepoSlug();
    appUpdateState.currentVersion = info.version || appUpdateState.currentVersion;
    appUpdateState.platform = info.platform || '';
    appUpdateState.arch = info.arch || '';
    appUpdateState.repoSlug = effectiveRepo;

    const checkResult = await checkGithubReleaseUpdate({
      currentVersion: appUpdateState.currentVersion,
      repoSlug: effectiveRepo,
      platform: appUpdateState.platform,
      arch: appUpdateState.arch
    });

    appUpdateState.result = checkResult;
    appUpdateState.status = checkResult.status;
    appUpdateState.latestVersion = checkResult.latestVersion || '';
    appUpdateState.hasUpdate = checkResult.status === 'update-available';

    if (!silent) {
      if (checkResult.status === 'update-available') {
        triggerAppToast(`发现新版本 v${checkResult.latestVersion}`, 'sync');
      } else if (checkResult.status === 'up-to-date') {
        triggerAppToast('当前已是最新版本');
      } else if (checkResult.status === 'error' && checkResult.error) {
        triggerAppToast(checkResult.error, 'warning');
      }
    }
  } finally {
    appUpdateState.checking = false;
  }
}

async function runDownloadedUpdateInstall(filePath, version = '') {
  if (!filePath || typeof window === 'undefined') {
    openUpdateModal();
    return;
  }

  const targetVersion = version || appUpdateState.download.version || appUpdateState.latestVersion || '';
  if (window.electronAPI?.installDownloadedUpdate) {
    applyUpdateDownloadProgress({
      ...appUpdateState.download,
      state: 'installing',
      percent: 100,
      filePath,
      version: targetVersion,
      error: ''
    });

    const res = await window.electronAPI.installDownloadedUpdate({
      filePath,
      version: targetVersion
    });

    if (res?.success && res.mode === 'silent') {
      triggerAppToast(`正在静默安装 v${targetVersion}，完成后将自动重启`, 'sync');
      return;
    }

    // Manual fallback (e.g. portable build, dev mode, or non-writable macOS /Applications)
    applyUpdateDownloadProgress({
      ...appUpdateState.download,
      state: 'completed',
      percent: 100,
      filePath,
      version: targetVersion,
      error: res?.success ? '' : (res?.error || '')
    });

    if (res?.success) {
      triggerAppToast(`v${targetVersion} 安装包已打开`, 'sync');
    } else if (res?.error) {
      triggerAppToast(res.error, 'warning');
    }
    return;
  }

  if (window.electronAPI?.openDownloadedInstaller) {
    const res = await window.electronAPI.openDownloadedInstaller(filePath);
    if (!res?.success && res?.error) {
      triggerAppToast(res.error, 'warning');
    }
    return;
  }

  openUpdateModal();
}

async function startDirectUpdateDownload(assetOverride = null) {
  if (appUpdateState.download.state === 'downloading' || appUpdateState.download.state === 'installing') {
    return;
  }
  const asset = assetOverride || appUpdateState.result?.primaryAsset || null;
  const targetUrl = asset?.browser_download_url || appUpdateState.result?.releaseUrl || '';
  if (!targetUrl) {
    openUpdateModal();
    return;
  }

  soundEngine.playClick();
  const targetVersion = appUpdateState.latestVersion || '';
  const fileName = asset?.name || `EasyMD-${targetVersion || 'latest'}`;

  if (typeof window !== 'undefined' && window.electronAPI?.downloadUpdate && asset?.browser_download_url) {
    applyUpdateDownloadProgress({
      state: 'downloading',
      percent: 0,
      receivedBytes: 0,
      totalBytes: asset.size || 0,
      bytesPerSecond: 0,
      fileName,
      filePath: '',
      version: targetVersion,
      error: ''
    });

    const res = await window.electronAPI.downloadUpdate({
      url: asset.browser_download_url,
      fileName,
      version: targetVersion,
      sha256: asset.sha256 || ''
    });

    if (res?.success && res.filePath) {
      // Brief pause so 100% progress registers smoothly before silent install & auto-relaunch
      await new Promise((resolve) => setTimeout(resolve, 350));
      await runDownloadedUpdateInstall(res.filePath, targetVersion);
    } else if (res?.canceled) {
      triggerAppToast('已取消更新下载');
    } else if (res?.error) {
      triggerAppToast(res.error, 'warning');
    }
    return;
  }

  // Browser / non-native fallback
  void openExternalUrl(targetUrl);
}

async function cancelDirectUpdateDownload() {
  if (appUpdateState.download.state === 'installing') return;
  if (typeof window !== 'undefined' && window.electronAPI?.cancelUpdateDownload) {
    await window.electronAPI.cancelUpdateDownload();
  }
  applyUpdateDownloadProgress({
    state: 'idle',
    percent: 0,
    receivedBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    fileName: '',
    filePath: '',
    version: '',
    error: ''
  });
}

async function openDownloadedUpdateInstaller() {
  const filePath = appUpdateState.download.filePath;
  await runDownloadedUpdateInstall(filePath, appUpdateState.download.version || appUpdateState.latestVersion || '');
}

async function revealDownloadedUpdateInstaller() {
  const filePath = appUpdateState.download.filePath;
  if (!filePath || !window.electronAPI?.revealDownloadedInstaller) return;
  await window.electronAPI.revealDownloadedInstaller(filePath);
}

function openUpdateModal() {
  soundEngine.playClick();
  isUpdateModalOpen.value = true;
  if (appUpdateState.status === 'idle') {
    void runAppUpdateCheck({ silent: true });
  }
}

// Mobile layout views state
const mobileActiveView = ref('editor'); // 'editor' or 'preview'
const mobileGliderRef = ref(null);
let mobileGliderTimer = 0;
let detachLiquidRipples = null;
const mobileSidebarOpen = ref(false);

watch(mobileActiveView, (nextView, prevView) => {
  const dir = getDropletGlideDirection(prevView, nextView);
  if (!dir) return;
  const glider = mobileGliderRef.value;
  if (!glider) return;
  clearTimeout(mobileGliderTimer);
  glider.classList.remove('is-droplet-to-preview', 'is-droplet-to-editor');
  void glider.offsetWidth;
  glider.classList.add(dir === 'to-preview' ? 'is-droplet-to-preview' : 'is-droplet-to-editor');
  mobileGliderTimer = window.setTimeout(() => {
    glider.classList.remove('is-droplet-to-preview', 'is-droplet-to-editor');
  }, 440);
}, { flush: 'post' });

const userPreviewPreference = ref(localStorage.getItem('nicemd_preview_visible') !== 'false');
const previewAutoHiddenForEmpty = ref(false);

const initialPaneState = normalizePaneVisibility({
  editorVisible: localStorage.getItem('nicemd_editor_visible') !== 'false',
  previewVisible: userPreviewPreference.value
});
const previewVisible = ref(initialPaneState.previewVisible);
const editorVisible = ref(initialPaneState.editorVisible);
localStorage.setItem('nicemd_editor_visible', editorVisible.value.toString());
localStorage.setItem('nicemd_preview_visible', userPreviewPreference.value.toString());

const isCurrentDocEmpty = computed(() => isMarkdownContentEmpty(markdownContent.value));
const preThemePanelPaneState = ref(null);

const applyPaneVisibility = (
  next,
  { persistPreviewPreference = true, persistEditorPreference = true, autoHiddenForEmpty = false } = {}
) => {
  editorVisible.value = next.editorVisible;
  previewVisible.value = next.previewVisible;
  previewAutoHiddenForEmpty.value = autoHiddenForEmpty;
  if (persistEditorPreference) {
    localStorage.setItem('nicemd_editor_visible', next.editorVisible.toString());
  }
  if (persistPreviewPreference) {
    userPreviewPreference.value = next.previewVisible;
    localStorage.setItem('nicemd_preview_visible', next.previewVisible.toString());
  }
  if (!next.editorVisible && focusMode.value) {
    focusMode.value = false;
  }
  if (!next.previewVisible && showThemePanel.value) {
    preThemePanelPaneState.value = null;
    showThemePanel.value = false;
  }
};

const setThemePanelVisible = (nextVisible) => {
  const opening = Boolean(nextVisible);
  const resolved = resolvePaneVisibilityForThemePanel({
    opening,
    currentEditorVisible: editorVisible.value,
    currentPreviewVisible: previewVisible.value,
    savedPaneState: preThemePanelPaneState.value,
    isEmpty: isCurrentDocEmpty.value
  });

  if (opening && !resolved.allowOpen) {
    showThemePanel.value = false;
    preThemePanelPaneState.value = null;
    applyPaneVisibility(
      { editorVisible: true, previewVisible: false },
      { persistPreviewPreference: false, persistEditorPreference: false, autoHiddenForEmpty: true }
    );
    triggerAppToast('请先输入内容后再自定义主题');
    return;
  }

  preThemePanelPaneState.value = resolved.savedPaneState;
  showThemePanel.value = resolved.allowOpen;
  applyPaneVisibility(
    { editorVisible: resolved.editorVisible, previewVisible: resolved.previewVisible },
    { persistPreviewPreference: false, persistEditorPreference: false, autoHiddenForEmpty: false }
  );
};

const LIVE_WYSIWYG_STORAGE_KEY = 'easymd_live_wysiwyg_mode';
const liveWysiwygMode = ref(localStorage.getItem(LIVE_WYSIWYG_STORAGE_KEY) === 'true');

const toggleLiveWysiwyg = () => {
  soundEngine.playClick();
  const next = !liveWysiwygMode.value;
  liveWysiwygMode.value = next;
  try {
    localStorage.setItem(LIVE_WYSIWYG_STORAGE_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  if (showThemePanel.value) {
    preThemePanelPaneState.value = null;
  }
  if (next) {
    applyPaneVisibility(
      { editorVisible: true, previewVisible: false },
      { persistPreviewPreference: true, persistEditorPreference: true, autoHiddenForEmpty: false }
    );
    triggerAppToast('已进入单栏所见即所得');
  } else if (!isCurrentDocEmpty.value) {
    applyPaneVisibility(
      { editorVisible: true, previewVisible: true },
      { persistPreviewPreference: true, persistEditorPreference: true, autoHiddenForEmpty: false }
    );
  }
};

const togglePreview = () => {
  if (isCurrentDocEmpty.value) return;
  soundEngine.playClick();
  if (showThemePanel.value) {
    preThemePanelPaneState.value = null;
  }
  const next = computeNextPaneVisibility(
    { editorVisible: editorVisible.value, previewVisible: previewVisible.value },
    'preview',
    { isEmpty: isCurrentDocEmpty.value }
  );
  if (next.previewVisible && liveWysiwygMode.value) {
    liveWysiwygMode.value = false;
    try {
      localStorage.setItem(LIVE_WYSIWYG_STORAGE_KEY, 'false');
    } catch {}
  }
  applyPaneVisibility(next, { persistPreviewPreference: true, autoHiddenForEmpty: false });
};

const toggleEditor = () => {
  if (isCurrentDocEmpty.value) return;
  soundEngine.playClick();
  if (showThemePanel.value) {
    preThemePanelPaneState.value = null;
  }
  const next = computeNextPaneVisibility(
    { editorVisible: editorVisible.value, previewVisible: previewVisible.value },
    'editor',
    { isEmpty: isCurrentDocEmpty.value }
  );
  applyPaneVisibility(next, {
    persistPreviewPreference: next.previewVisible !== previewVisible.value,
    autoHiddenForEmpty: false
  });
};

// ── 专注模式（笔记页 artifact 的做法）──
// 进入：记下侧边栏原来的开/关，收起侧边栏（走已有的 sidebar-slide 抽屉
// 过渡），预览栏用 grid-template-columns .55s 弹簧收到 0 并淡出
// （opacity 0 + translateY(8px) scale(.985)，见 App.css 的 .is-focus）；
// 退出：恢复侧边栏。移动端（≤960px）进入时强制切到编辑视图，避免
// 预览视图下编辑栏与预览栏同时被藏掉而出现空白。
const focusMode = ref(false);
let focusPrevSidebarVisible = true;
function cancelSidebarMotion() {
  cancelAnimationFrame(sidebarMotionRaf);
  clearTimeout(sidebarMotionTimer);
  sidebarMotionRaf = 0;
  sidebarMotionTimer = 0;
}

function measureSidebarWidthPx() {
  const aside = sidebarSlotRef.value?.querySelector('.sidebar-container');
  const measured = aside ? aside.offsetWidth : 0;
  if (measured > 0) return measured;
  if (customSidebarSlotWidth.value) return customSidebarSlotWidth.value;
  const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return Math.min(18.5 * rootFont, Math.max(14.25 * rootFont, Math.round(window.innerWidth * 0.165)));
}

function setSidebarVisibleWithMotion(nextVisible) {
  const prefersReduced = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (
    isNarrowDrawer.value
    || currentView.value !== 'editor'
    || prefersReduced
  ) {
    cancelSidebarMotion();
    sidebarMotion.value = 'idle';
    sidebarMotionActive.value = false;
    sidebarVisible.value = nextVisible;
    return;
  }

  if (sidebarMotion.value === 'idle' && sidebarVisible.value === nextVisible) {
    return;
  }

  cancelSidebarMotion();
  sidebarAnimatingWidth.value = measureSidebarWidthPx();
  sidebarMotion.value = nextVisible ? 'opening' : 'closing';
  sidebarMotionActive.value = false;
  sidebarVisible.value = nextVisible;

  nextTick(() => {
    void workspaceGridRef.value?.offsetWidth;
    sidebarMotionRaf = requestAnimationFrame(() => {
      sidebarMotionActive.value = true;
    });
    const durationMs = nextVisible ? 520 : 240;
    sidebarMotionTimer = setTimeout(() => {
      sidebarMotion.value = 'idle';
      sidebarMotionActive.value = false;
      sidebarMotionTimer = 0;
      nextTick(() => moveTabGlider({ instant: true }));
    }, durationMs);
  });
}

function toggleFocusMode() {
  soundEngine.playClick();
  focusMode.value = !focusMode.value;
  if (focusMode.value) {
    if (!editorVisible.value) {
      editorVisible.value = true;
      localStorage.setItem('nicemd_editor_visible', 'true');
    }
    focusPrevSidebarVisible = sidebarVisible.value;
    setSidebarVisibleWithMotion(false);
    if (window.innerWidth <= 960) mobileActiveView.value = 'editor';
  } else {
    setSidebarVisibleWithMotion(focusPrevSidebarVisible);
  }
}

// ── 文档切换：点击即刻切换并触发 160ms 轻量微入场（.nx-doc-swap-in）──
const docSwapEnter = ref(false);
let docSwapEnterTimer = 0;

const toggleMobileSidebar = () => {
  soundEngine.playClick();
  mobileSidebarOpen.value = !mobileSidebarOpen.value;
};

// 关闭文档列表（侧边栏顶上的 ×，close-drawer）：窄屏（≤960px）关的是抽屉，
// 宽屏关的是常驻侧边栏。之前这里只关了 mobileSidebarOpen，宽屏上它本来
// 就是 false，点 × 等于没点；偏偏 .sidebar-toolbar-btn 的 display:flex
// 还盖掉了 .drawer-close-btn 的 display:none，让 × 在宽屏上也露出来——
// 露出来又关不掉。宽屏收起后从左侧图标栏的“文档”再点开（sidebarVisible
// 的开关一直都在那儿，也会持久化）。
const closeSidebarList = () => {
  mobileSidebarOpen.value = false;
  if (!isNarrowDrawer.value) setSidebarVisibleWithMotion(false);
};

const handleToggleDocs = () => {
  if (currentView.value !== 'editor') {
    currentView.value = 'editor';
    setSidebarVisibleWithMotion(true);
    return;
  }
  setSidebarVisibleWithMotion(!sidebarVisible.value);
};

const sidebarRef = ref(null);
const customSidebarSlotWidth = ref(null);
const isSidebarResizing = ref(false);
const sidebarSlotStyle = computed(() =>
  customSidebarSlotWidth.value ? { '--sidebar-width': `${customSidebarSlotWidth.value}px` } : undefined
);

const handleScroll = (percentage) => {
  if (!syncScrollEnabled.value) return;
  scrollPercentage.value = percentage;
};

const handleFocusActive = (pane) => {
  activeScrollPane.value = pane;
};

const handleEditorClick = () => {
  sidebarRef.value?.expandActiveGroup();
};

const isBootInitialHydrating = ref(true);
const isBootCloudHydrating = ref(false);
const isBootMinHoldActive = ref(true);
const bootCloudEnabledState = ref(false);
const bootStartedAt = Date.now();
let bootMinHoldTimer = 0;

const bootLoadingState = computed(() =>
  resolveBootLoadingState({
    isInitialHydrating: isBootInitialHydrating.value,
    isBootCloudHydrating: isBootCloudHydrating.value,
    isMinHoldActive: isBootMinHoldActive.value,
    docCount: documents.value.length,
    cloudSyncEnabled: bootCloudEnabledState.value
  })
);

let lastForegroundCloudSyncAt = 0;

function seedDefaultWelcomeDocument() {
  const id = generateId();
  const now = Date.now();
  documents.value = [{
    id,
    title: '欢迎文档',
    content: defaultMarkdown,
    groupId: null,
    themeId: 'raw-markdown',
    codeThemeId: 'mdnice-classic',
    createdAt: now,
    updatedAt: now,
    customStyles: {}
  }];
  saveDocuments(documents.value);
}

function restoreInitialTabsAndActiveDoc() {
  const persistedTabsExist = hasPersistedOpenTabs();
  const savedTabs = loadOpenTabs().filter(id => activeDocMap.value.has(id));
  const savedActiveId = loadActiveDocId();
  const explicitClosedAll = persistedTabsExist && savedTabs.length === 0 && !savedActiveId;
  const initialActiveId = explicitClosedAll
    ? null
    : (activeDocMap.value.has(savedActiveId)
        ? savedActiveId
        : (documents.value.find(d => !d.isDeleted && !d.is_deleted)?.id || documents.value[0]?.id || null));
  if (initialActiveId && !savedTabs.includes(initialActiveId)) {
    savedTabs.push(initialActiveId);
  }
  openTabIds.value = savedTabs;
  saveOpenTabs(savedTabs);
  activeDocId.value = initialActiveId;
}

function runImmediateCloudSync({ isBoot = false } = {}) {
  let bootFinalized = false;
  const finalizeBootHydration = () => {
    if (!isBoot || bootFinalized) return;
    bootFinalized = true;
    const wasHydrating = isBootCloudHydrating.value;
    isBootCloudHydrating.value = false;
    if (documents.value.length === 0) {
      seedDefaultWelcomeDocument();
      restoreInitialTabsAndActiveDoc();
    } else if (wasHydrating && !activeDocId.value) {
      restoreInitialTabsAndActiveDoc();
    }
  };

  if (!isCloudSyncEnabled()) {
    finalizeBootHydration();
    return;
  }
  lastForegroundCloudSyncAt = Date.now();
  Promise.resolve(
    triggerAutoSyncImmediate(
      documents.value,
      groups.value,
      getAllDocSnapshots(),
      loadCustomThemes(),
      () => {
        isSidebarSyncing.value = true;
        docCloudSyncState.value = 'syncing';
        docCloudSyncError.value = '';
      },
      (err, res) => {
        isSidebarSyncing.value = false;
        lastForegroundCloudSyncAt = Date.now();
        refreshCloudSyncMeta();
        if (err) {
          docCloudSyncState.value = 'error';
          docCloudSyncError.value = err?.message || '同步失败';
        } else {
          docCloudSyncState.value = 'synced';
          docCloudSyncError.value = '';
          if (res) {
            handleSyncComplete(res);
          }
        }
        finalizeBootHydration();
      }
    )
  ).finally(() => {
    finalizeBootHydration();
  });
}

function maybeSyncOnForegroundReturn() {
  if (document.visibilityState === 'hidden') {
    if (docSaveTimer) {
      clearTimeout(docSaveTimer);
      docSaveTimer = null;
      saveDocuments(documents.value);
      docLocalSaveState.value = 'saved';
      docLocalSavedAt.value = Date.now();
    }
    if (localFolderSyncTimer) {
      flushLocalFolderAutoSyncNow();
    }
    void flushPendingRealtimeSync();
    void flushPendingAutoSync();
    return;
  }
  if (!shouldTriggerVisibilitySync({
    hidden: document.visibilityState !== 'visible',
    cloudSyncEnabled: isCloudSyncEnabled(),
    isSyncing: isSidebarSyncing.value,
    isLocalSaving: docLocalSaveState.value === 'saving',
    lastSyncAt: lastForegroundCloudSyncAt,
    now: Date.now()
  })) {
    return;
  }
  runImmediateCloudSync({ isBoot: false });
}

function handlePageShowResume(event) {
  if (event?.persisted) {
    maybeSyncOnForegroundReturn();
  }
}

onMounted(async () => {
  try {
    // Item 4: decrypt stored credential envelopes into the session cache
    // BEFORE any cloud-sync init reads the configs (step 5 below). Legacy
    // plaintext configs are unaffected if unlock finds nothing to decrypt.
    try { await unlockSecureCredentials(); } catch { /* legacy path still works */ }
    void restorePersistedLocalFolderHandle().then((restored) => {
      if (restored) {
        localFolderConfigState.value = getLocalFolderConfig();
        localFolderActive.value = hasActiveLocalFolderSession();
      }
    });

    // 0. Load custom themes from localStorage BEFORE restoring active document
    try {
      const saved = JSON.parse(localStorage.getItem('nicemd_custom_themes'));
      if (saved && Array.isArray(saved)) {
        const knownIds = new Set(themePresets.map(t => t.id));
        saved.forEach(t => {
          if (t && t.id && !knownIds.has(t.id)) {
            themePresets.push(t);
            knownIds.add(t.id);
          }
        });
        themeCatalogVersion.value++;
      }
    } catch {}

    // 1. Hydrate persisted state from IndexedDB + localStorage (preferring the fresher snapshot)
    const [hydratedWorkspace] = await Promise.all([
      hydrateWorkspaceDocumentsAndGroups(),
      hydrateDocHistories()
    ]);
    documents.value = hydratedWorkspace.documents;
    groups.value = hydratedWorkspace.groups;
    sidebarVisible.value = loadSidebarVisible();

    // 1.5 Sanitize legacy auto-generated h1 background from document customStyles
    let docModified = false;
    documents.value.forEach(doc => {
      if (doc.customStyles?.h1) {
        if (doc.customStyles.h1.display === 'block' || doc.customStyles.h1.padding === '10px 24px' || (doc.customStyles.h1.backgroundColor && doc.customStyles.h1.color === '#ffffff')) {
          delete doc.customStyles.h1.backgroundColor;
          delete doc.customStyles.h1.display;
          delete doc.customStyles.h1.padding;
          delete doc.customStyles.h1.borderRadius;
          delete doc.customStyles.h1.textAlign;
          if (doc.customStyles.h1.color === '#ffffff') {
            doc.customStyles.h1.color = '#2775b6';
          }
          docModified = true;
        }
      }
      if (doc.customStyles?.customCss && /#nice h1[^{]*\{[^}]*background-color:[^}]*\}/i.test(doc.customStyles.customCss)) {
        doc.customStyles.customCss = doc.customStyles.customCss.replace(/#nice h1[^{]*\{[^}]*background-color:[^}]*\}/gi, '');
        docModified = true;
      }
    });
    if (docModified) {
      saveDocuments(documents.value);
    }

    // 2. First-time migration: defer seeding default document if cloud sync is active and local cache is empty
    const cloudBootEnabled = isCloudSyncEnabled();
    bootCloudEnabledState.value = cloudBootEnabled;
    const deferDefaultSeed = shouldDeferDefaultSeed({
      localDocCount: documents.value.length,
      cloudSyncEnabled: cloudBootEnabled
    });
    if (deferDefaultSeed) {
      isBootCloudHydrating.value = true;
    } else {
      if (documents.value.length === 0) {
        seedDefaultWelcomeDocument();
      }
      // 3. Restore open tabs & active document
      restoreInitialTabsAndActiveDoc();
    }

    // 4. Apply theme
    applyTheme(currentTheme.value);
    try { localStorage.removeItem('nicemd_color_mode'); } catch (e) {}

    // Probe server default OSS image storage if available
    initStorageDefaultIfAvailable().then(() => refreshImageStorageSummary()).catch(() => {});
  } finally {
    isBootInitialHydrating.value = false;
    const revealDelay = computeBootRevealDelayMs(Date.now() - bootStartedAt);
    clearTimeout(bootMinHoldTimer);
    if (revealDelay <= 0) {
      isBootMinHoldActive.value = false;
    } else {
      bootMinHoldTimer = setTimeout(() => {
        isBootMinHoldActive.value = false;
      }, revealDelay);
    }
  }

  document.addEventListener('mousedown', handleImageMenuPointerDown);
  document.addEventListener('mousedown', handleMoreMenuPointerDown);
  document.addEventListener('mousedown', handleToolbarDropdownPointerDown);
  document.addEventListener('keydown', handleToolbarMenuKeyDown);
  document.addEventListener('scroll', closeToolbarPopoutsOnScroll, { capture: true, passive: true });
  document.addEventListener('visibilitychange', maybeSyncOnForegroundReturn);
  window.addEventListener('pageshow', handlePageShowResume);
  narrowToolbarQuery = window.matchMedia('(max-width: 640px)');
  updateNarrowToolbar();
  narrowToolbarQuery.addEventListener('change', updateNarrowToolbar);
  narrowDrawerQuery = window.matchMedia('(max-width: 960px)');
  updateNarrowDrawer();
  narrowDrawerQuery.addEventListener('change', updateNarrowDrawer);
  window.addEventListener(EDITOR_SETTINGS_UPDATED_EVENT, refreshGeneralSettings);
  window.addEventListener('nicemd-cloud-provider-changed', handleCloudMetaRefreshEvent);
  window.addEventListener('nicemd-cloud-sync-completed', handleCloudSyncCompletedEvent);
  window.addEventListener('nicemd-tidb-config-updated', handleCloudMetaRefreshEvent);
  window.addEventListener('nicemd-neon-config-updated', handleCloudMetaRefreshEvent);
  window.addEventListener('nicemd-github-config-updated', handleCloudMetaRefreshEvent);
  window.addEventListener('nicemd-oss-sync-config-updated', handleCloudMetaRefreshEvent);
  window.addEventListener('nicemd-cloud-sync-config-updated', handleCloudMetaRefreshEvent);
  window.addEventListener('storage', handleCloudMetaRefreshEvent);
  refreshCloudSyncMeta();
  docLocalSavedAt.value = activeDocument.value?.updatedAt || activeDocument.value?.createdAt || Date.now();

  // 5. Immediate Cloud Sync on boot if enabled (refresh NavSidebar after credential unlock)
  window.dispatchEvent(new CustomEvent('nicemd-cloud-sync-completed'));
  if (bootCloudEnabledState.value) {
    runImmediateCloudSync({ isBoot: true });
  }

  // 5.5 Quiet desktop update check & native download progress listener
  if (isDesktopClient.value) {
    if (typeof window !== 'undefined' && window.electronAPI?.onUpdateDownloadProgress) {
      detachUpdateDownloadProgress = window.electronAPI.onUpdateDownloadProgress((payload) => {
        applyUpdateDownloadProgress(payload);
      });
    }
    startupUpdateTimer = window.setTimeout(() => {
      void runAppUpdateCheck({ silent: true });
    }, 2200);
  }

  // 6. Listen to messages from Chrome Assistant Extension
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (!event.data || typeof event.data !== 'object') return;

    // Connection established (PONG)
    if (event.data && event.data.type === 'NICEMD_PONG') {
      if (!isExtensionConnected.value) {
        logger.info('[NiceMD App] Assistant Extension connection active.');
        isExtensionConnected.value = true;
        window.postMessage({ type: 'NICEMD_GET_PENDING_IMPORT' }, '*');
      }
    }

    // Pending import article retrieved -> always create a brand new root-level document (never overwrite active doc)
    if (event.data && event.data.type === 'NICEMD_GET_PENDING_IMPORT_RESPONSE') {
      if (event.data.success && event.data.article) {
        const article = event.data.article;
        logger.info('[NiceMD App] Loaded pending import article:', article.title);

        const newId = generateId();
        const { nextDocs, newDoc } = prependImportedRootDocument(documents.value, article, {
          id: newId,
          now: Date.now()
        });
        documents.value = nextDocs;
        currentTheme.value = newDoc.themeId;
        currentCodeTheme.value = newDoc.codeThemeId;
        applyTheme(newDoc.themeId);
        activeDocId.value = newDoc.id;
        saveDocuments(documents.value);
        saveActiveDocId(newDoc.id);
        realtimeSyncDoc(newDoc);
        currentView.value = 'editor';
        nextTick(() => {
          sidebarRef.value?.expandActiveGroup?.();
        });
        triggerAppToast(`已导入新文档「${newDoc.title}」`);

        soundEngine.playChime();
        void fireConfetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
    }

    // Background notification that a new article has been imported
    if (event.data && event.data.type === 'NICEMD_IMPORT_NOTIFICATION') {
      logger.info('[NiceMD App] Received background import trigger.');
      window.postMessage({ type: 'NICEMD_GET_PENDING_IMPORT' }, '*');
    }
  });

  // 6. Ping helper extension to check if it's loaded
  setTimeout(() => {
    window.postMessage({ type: 'NICEMD_PING' }, '*');
  }, 1000);

  window.addEventListener(ZHUQUE_CONFIG_UPDATED_EVENT, refreshZhuqueConfigFromStorage);
  void checkZhuqueProxyStatus().then((status) => {
    zhuqueServerHasDefaultKey.value = Boolean(status?.hasDefaultKey);
  });
});

onUnmounted(() => {
  window.removeEventListener(ZHUQUE_CONFIG_UPDATED_EVENT, refreshZhuqueConfigFromStorage);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('has-desktop-titlebar');
    document.documentElement.style.removeProperty('--desktop-titlebar-offset');
  }
  stopTabDrag();
  closeTabMenu();
  clearTimeout(suppressClickTimer);
  clearTimeout(toolbarCopyTimer);
  clearTimeout(docSwapEnterTimer);
  if (saveActiveDocTimer) clearTimeout(saveActiveDocTimer);
  clearTimeout(bootMinHoldTimer);
  clearTimeout(startupUpdateTimer);
  if (typeof detachUpdateDownloadProgress === 'function') {
    detachUpdateDownloadProgress();
    detachUpdateDownloadProgress = null;
  }
  cancelDeferredSnapshot();
  cancelIdlePrewarm();
  document.removeEventListener('mousedown', handleImageMenuPointerDown);
  document.removeEventListener('mousedown', handleMoreMenuPointerDown);
  document.removeEventListener('mousedown', handleToolbarDropdownPointerDown);
  document.removeEventListener('keydown', handleToolbarMenuKeyDown);
  document.removeEventListener('scroll', closeToolbarPopoutsOnScroll, { capture: true });
  document.removeEventListener('visibilitychange', maybeSyncOnForegroundReturn);
  window.removeEventListener('pageshow', handlePageShowResume);
  narrowToolbarQuery?.removeEventListener('change', updateNarrowToolbar);
  narrowDrawerQuery?.removeEventListener('change', updateNarrowDrawer);
  window.removeEventListener(EDITOR_SETTINGS_UPDATED_EVENT, refreshGeneralSettings);
  window.removeEventListener('nicemd-cloud-provider-changed', handleCloudMetaRefreshEvent);
  window.removeEventListener('nicemd-cloud-sync-completed', handleCloudSyncCompletedEvent);
  window.removeEventListener('nicemd-tidb-config-updated', handleCloudMetaRefreshEvent);
  window.removeEventListener('nicemd-neon-config-updated', handleCloudMetaRefreshEvent);
  window.removeEventListener('nicemd-github-config-updated', handleCloudMetaRefreshEvent);
  window.removeEventListener('nicemd-oss-sync-config-updated', handleCloudMetaRefreshEvent);
  window.removeEventListener('nicemd-cloud-sync-config-updated', handleCloudMetaRefreshEvent);
  window.removeEventListener('storage', handleCloudMetaRefreshEvent);
});

function refreshCloudSyncMeta() {
  cloudSyncMeta.value = getConfiguredCloudSyncInfo();
}

function handleCloudMetaRefreshEvent() {
  refreshCloudSyncMeta();
}

function handleCloudSyncCompletedEvent() {
  refreshCloudSyncMeta();
  if (docCloudSyncState.value !== 'syncing') {
    docCloudSyncState.value = 'synced';
    docCloudSyncError.value = '';
  }
}

function markActiveDocDirty() {
  docLocalSaveState.value = 'saving';
  if (cloudSyncMeta.value?.configured && cloudSyncMeta.value?.enabled && cloudSyncMeta.value?.config?.autoSync) {
    if (docCloudSyncState.value !== 'syncing') {
      docCloudSyncState.value = 'pending';
      docCloudSyncError.value = '';
    }
  }
}

function flushLocalSaveNow(force = false) {
  const hasPending = Boolean(docSaveTimer) || docLocalSaveState.value === 'saving';
  if (docSaveTimer) {
    clearTimeout(docSaveTimer);
    docSaveTimer = null;
  }
  if (!force && !hasPending) return;
  saveDocuments(documents.value);
  docLocalSaveState.value = 'saved';
  docLocalSavedAt.value = Date.now();
}

function scheduleDeferredLocalSaveFlush() {
  const hasPending = Boolean(docSaveTimer) || docLocalSaveState.value === 'saving';
  if (!hasPending) return;
  if (docSaveTimer) {
    clearTimeout(docSaveTimer);
  }
  docSaveTimer = setTimeout(() => {
    docSaveTimer = null;
    saveDocuments(documents.value);
    docLocalSaveState.value = 'saved';
    docLocalSavedAt.value = Date.now();
  }, 0);
}

async function handleManualSaveAndBackup() {
  flushLocalSaveNow(true);
  if (activeDocument.value && markdownContent.value) {
    createSnapshot(
      activeDocument.value.id,
      activeDocument.value.title,
      markdownContent.value,
      customStyles.value,
      'manual'
    );
  }
  refreshCloudSyncMeta();
  if (cloudSyncMeta.value?.configured && cloudSyncMeta.value?.enabled) {
    await handleSidebarCloudSync('bidirectional');
    return;
  }
  soundEngine.playChime();
  triggerAppToast('已保存至本地', 'success');
}

// ── auto-save watchers ──
// Single debounced persistence path (item 1): the markdownContent /
// customStyles computed setters only mutate memory now. This 800ms
// debounce is the only local save for typing; beforeunload below is
// the crash/close safety net that flushes it synchronously.
watch(markdownContent, () => {
  if (docLocalSaveState.value !== 'saving') return;
  clearTimeout(docSaveTimer);
  docSaveTimer = setTimeout(() => {
    docSaveTimer = null;
    saveDocuments(documents.value);
    docLocalSaveState.value = 'saved';
    docLocalSavedAt.value = Date.now();
  }, 800);
});

// Flush any pending debounced save + realtime cloud writes before the
// tab closes, so the 800ms/1200ms debounce can never lose the last edit.
window.addEventListener('beforeunload', () => {
  clearTimeout(docSaveTimer);
  saveDocuments(documents.value);
  void flushPendingRealtimeSync();
  void flushPendingAutoSync();
});

watch(sidebarVisible, (val) => {
  saveSidebarVisible(val);
});

watch(customStyles, () => {
  if (docLocalSaveState.value !== 'saving') return;
  clearTimeout(docSaveTimer);
  docSaveTimer = setTimeout(() => {
    docSaveTimer = null;
    saveDocuments(documents.value);
    docLocalSaveState.value = 'saved';
    docLocalSavedAt.value = Date.now();
  }, 800);
}, { deep: true });
</script>

<template>
  <div
    class="app-container"
    :class="{
      'is-standalone-home': currentView === 'home',
      'is-focus': focusMode,
      'has-desktop-titlebar': desktopTitleBarConfig.visible
    }"
  >
    <DesktopTitleBar
      v-if="desktopTitleBarConfig.visible"
      ref="desktopTitleBarRef"
      :config="desktopTitleBarConfig"
      :isElectron="isElectronClient"
      @menu-command="handleDesktopMenuCommand"
    />
    <WorkspaceBootLoader
      :visible="bootLoadingState.visible"
      :phase="bootLoadingState.phase"
      :statusText="bootLoadingState.statusText"
    />
    <!-- 0. 官方独立全屏首页 (Wandor Liquid Glass Full Viewport Landing Page) -->
    <HomeLandingView
      v-if="currentView === 'home'"
      class="app-home-slot"
      @enter-editor="(prompt) => {
        if (prompt && typeof prompt === 'string') {
          ensureActiveDoc();
          markdownContent = '# 创作草稿\n\n' + prompt;
        }
        currentView = 'editor';
      }"
      @open-customizer="handleHomeOpenCustomizer"
      @extract-url="handleHomeExtractUrl"
      @open-templates="currentView = 'templates'"
      @open-materials="currentView = 'materials'"
      @open-launchpad="isLaunchpadOpen = true"
      @insert-sample="handleFillSample(); currentView = 'editor';"
      @import-file="(file) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          ensureActiveDoc();
          markdownContent = e.target.result || '';
          currentView = 'editor';
        };
        reader.readAsText(file);
      }"
    />

    <!-- 工作台模式（含顶部 Header + 左侧 IconBar + 编辑排版双栏） -->
    <template v-else>
      <!-- Header spanning top full width -->
      <header class="app-header">
        <div class="header-left">
          <div class="wandor-brand-box" @click="currentView = 'home'">
            <BrandLogo :size="28" />
            <span class="wandor-wordmark">EASY MD</span>
            <span class="brand-studio-badge">STUDIO</span>
          </div>
          <button type="button" class="btn-menu-toggle" @click="toggleMobileSidebar" title="文档列表" aria-label="文档列表">
            <Menu :size="18" />
          </button>
        </div>

        <!-- Mobile / Tablet View Switcher -->
        <div class="header-center" :class="{ 'is-workspace-centered': sidebarVisible && currentView === 'editor' }">
          <!-- Segmented View Switcher on Mobile/Tablet -->
          <div class="mobile-view-tabs" role="tablist" aria-label="视图切换">
            <span
              ref="mobileGliderRef"
              class="mobile-view-glider"
              :class="{
                'is-preview': mobileActiveView === 'preview',
              }"
              aria-hidden="true"
            ></span>
            <button
              type="button"
              role="tab"
              :aria-selected="currentView === 'editor' && mobileActiveView === 'editor'"
              class="tab-view-btn"
              :class="{ 'is-active': currentView === 'editor' && mobileActiveView === 'editor' }"
              @click="currentView = 'editor'; mobileActiveView = 'editor'"
            >
              <PenLine :size="13" :stroke-width="2" class="tab-view-icon" aria-hidden="true" />
              <span>编辑</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="currentView === 'editor' && mobileActiveView === 'preview'"
              class="tab-view-btn"
              :class="{ 'is-active': currentView === 'editor' && mobileActiveView === 'preview' }"
              @click="currentView = 'editor'; mobileActiveView = 'preview'"
            >
              <Eye :size="13.5" :stroke-width="2" class="tab-view-icon" aria-hidden="true" />
              <span>预览</span>
            </button>
          </div>
        </div>

        <!-- 手机端右侧操作区：仅保留设置按钮（同步状态移至底部统计栏左侧） -->
        <div class="header-right-mobile">
          <button
            class="btn-header-settings"
            :class="{ 'is-active': isSettingsOpen }"
            @click="openSettings()"
            title="偏好设置"
            aria-label="偏好设置"
          >
            <Settings size="18" />
          </button>
        </div>
      </header>

      <!-- App Body: Left NavSidebar + Doc Panel + Main Content -->
      <div class="app-body">
        <!-- 左侧导航栏：只放导航（logo / 首页 / 文档 / 模板 / 素材 / 设置），不放文档和文件夹 -->
        <div class="app-left">
          <NavSidebar
            :currentView="currentView"
            :docsOpen="sidebarVisible"
            :isCloudSyncing="isSidebarSyncing"
            :showUpdateButton="isDesktopClient"
            :isUpdateOpen="isUpdateModalOpen"
            :updateInfo="appUpdateState"
            @go-home="currentView = 'home'"
            @open-templates="currentView = 'templates'"
            @open-materials="currentView = 'materials'"
            @open-settings="openSettings()"
            @open-update="openUpdateModal"
            @start-update-download="startDirectUpdateDownload()"
            @cancel-update-download="cancelDirectUpdateDownload"
            @install-downloaded-update="openDownloadedUpdateInstaller"
            @reveal-downloaded-update="revealDownloadedUpdateInstaller"
            @toggle-docs="handleToggleDocs"
            @cloud-sync-action="handleSidebarCloudSync"
            @open-cloud-settings="openSettings('cloud')"
          />
        </div>

        <main class="app-main">
          <!-- Sidebar Backdrop on Mobile -->
          <Transition name="liquid-backdrop">
            <div v-if="mobileSidebarOpen" class="sidebar-backdrop" @click="mobileSidebarOpen = false"></div>
          </Transition>

          <!-- Mobile Focus Mode Floating Exit Pill -->
          <Transition name="liquid-pill">
            <button
              v-if="focusMode"
              type="button"
              class="mobile-focus-exit-pill"
              @click="toggleFocusMode"
              aria-label="退出专注模式"
            >
              <Minimize :size="14" />
              <span>退出专注</span>
            </button>
          </Transition>

          <!-- 左侧文档栏：桌面端用 GPU 零重排推拉 + 错峰滑入，动画落地后仅做一次收尾布局 -->
          <div
            ref="sidebarSlotRef"
            v-show="currentView === 'editor' || (isNarrowDrawer && mobileSidebarOpen)"
            class="sidebar-slot"
            :class="{
              'is-collapsed': !sidebarVisible && sidebarMotion === 'idle',
              'is-motion-opening': sidebarMotion === 'opening',
              'is-motion-closing': sidebarMotion === 'closing',
              'is-motion-active': sidebarMotionActive,
              'is-resizing': isSidebarResizing
            }"
            :style="sidebarMotion !== 'idle' ? { '--sidebar-anim-w': `${sidebarAnimatingWidth}px` } : sidebarSlotStyle"
          >
            <div class="sidebar-slot-inner">
              <Sidebar
                ref="sidebarRef"
                :class="{ 'mobile-drawer-open': mobileSidebarOpen }"
                :inert="(isNarrowDrawer && !mobileSidebarOpen) || (!isNarrowDrawer && !sidebarVisible && sidebarMotion !== 'opening')"
                :documents="documents"
                :groups="groups"
                :activeDocId="activeDocId"
                :currentView="currentView"
                :isBootSyncing="isBootCloudHydrating"
                :localFolderActive="localFolderActive"
                :localFolderName="localFolderName"
                @width-change="(w) => { customSidebarSlotWidth = w; }"
                @resize-state="(val) => { isSidebarResizing = val; }"
                @select-doc="(id) => { handleSelectDoc(id); currentView = 'editor'; mobileSidebarOpen = false; }"
                @swipe-close="mobileSidebarOpen = false"
                @close-drawer="closeSidebarList"
                @create-doc="(groupId) => { handleCreateDoc(groupId); currentView = 'editor'; mobileSidebarOpen = false; }"
                @open-doc-history="openDocHistory"
                @rename-doc="handleRenameDoc"
                @delete-doc="handleDeleteDoc"
                @restore-doc="handleRestoreDoc"
                @permanent-delete-doc="handlePermanentDeleteDoc"
                @empty-recycle-bin="handleEmptyRecycleBin"
                @create-group="handleCreateGroup"
                @rename-group="handleRenameGroup"
                @delete-group="handleDeleteGroup"
                @move-doc="handleMoveDoc"
                @reorder-docs="handleReorderDocs"
                @reorder-groups="handleReorderGroups"
                @duplicate-doc="handleDuplicateDoc"
                @toggle-pin="handleTogglePinDoc"
                @copy-doc-title="handleCopyDocTitle"
                @go-home="currentView = 'home'; mobileSidebarOpen = false"
                @open-templates="currentView = 'templates'; mobileSidebarOpen = false"
                @open-materials="currentView = 'materials'; mobileSidebarOpen = false"
                @cloud-sync-action="handleSidebarCloudSync"
                @open-cloud-settings="openSettings('cloud')"
                @import-dropped-files="handleImportDroppedFiles"
                @open-local-folder="handleOpenLocalFolder"
              />
            </div>
          </div>

          <!-- 1. 模板中心 -->
          <Transition name="nx-view" mode="out-in">
          <TemplateCenter
            v-if="currentView === 'templates'"
            :active-markdown="markdownContent"
            :active-doc-title="activeDocument?.title || '未命名文档'"
            :active-doc-id="activeDocument?.id || ''"
            :current-theme="currentTheme"
            :current-code-theme="currentCodeTheme"
            :current-custom-styles="customStyles"
            :theme-catalog-version="themeCatalogVersion"
            @apply-theme="handleApplyThemeFromStudio"
            @create-custom-theme="handleCreateCustomThemeFromStudio"
            @save-custom-theme="handleSaveCustomTheme"
            @rename-custom-theme="handleRenameCustomTheme"
            @delete-custom-theme="handleDeleteCustomTheme"
            @back-to-editor="currentView = 'editor'"
          />

          <!-- 2. 素材中心 -->
          <MaterialCenter
            v-else-if="currentView === 'materials'"
            @insert-material="handleInsertMaterial"
            @apply-background="handleApplyBackground"
            @back-to-editor="currentView = 'editor'"
          />

          <!-- 3. 编辑与排版双栏工作台 -->
          <div
            v-else
            ref="workspaceGridRef"
            class="workspace-grid"
            :class="[
              `active-view-${mobileActiveView}`,
              {
                'preview-hidden': !previewVisible,
                'editor-hidden': !editorVisible,
                'theme-panel-open': showThemePanel,
                'is-theme-panel-snapping': isThemePanelSnapping,
                'is-focus': focusMode,
                'is-sidebar-opening': sidebarMotion === 'opening',
                'is-sidebar-closing': sidebarMotion === 'closing',
                'is-sidebar-motion-active': sidebarMotionActive
              }
            ]"
            :style="sidebarMotion !== 'idle' ? { '--sidebar-anim-w': `${sidebarAnimatingWidth}px` } : undefined"
          >
          <!-- Document Tabs Bar -->
          <div class="workspace-tabs" role="tablist" aria-label="已打开文档标签">
            <div
              ref="tabsScrollRef"
              class="workspace-tabs-scroll"
              :class="{ 'is-dragging': isDraggingTabs }"
              @wheel.prevent="handleTabsWheel"
              @mousedown="handleTabsMouseDown"
              @dragstart.prevent
            >
              <!-- 浏览器标签激活滑块：顶部圆角 + 底部外撇反弧，用 transform 在激活标签之间滑动
                   （量测 + rAF 合并读写 + ResizeObserver，见 moveTabGlider；它是滚动内容的一部分，随标签一起滚动）。 -->
              <span class="workspace-tab-glider" ref="tabGliderRef" aria-hidden="true" />
              <!-- nx-tab：新增标签弹簧入场、关闭淡出、剩余标签 FLIP 平移。
                   TransitionGroup 只包标签本身（.workspace-tabs-group），滚动容器仍是外层
                   .workspace-tabs-scroll，所以拖拽滚动 / wheel / scrollIntoView 不受影响。 -->
              <TransitionGroup name="nx-tab" tag="div" class="workspace-tabs-group" @before-leave="fixTabLeaveSize">
              <div
                v-for="tab in openTabs"
                :key="tab.id"
                :data-tab-id="tab.id"
                class="workspace-tab-item"
                :class="{ 'is-active': tab.id === activeDocId, 'is-renaming': renamingTabId === tab.id }"
                role="tab"
                :aria-selected="tab.id === activeDocId"
                @click="handleTabClick(tab.id)"
                @dblclick.stop="startRenameTab(tab)"
                @contextmenu.prevent.stop="openTabMenuFromContext($event, tab.id)"
                @mousedown.middle.prevent
                @auxclick.middle.stop="handleCloseTab(tab.id)"
              >
                <FileText size="12.5" class="workspace-tab-icon" />
                <span
                  v-if="renamingTabId !== tab.id"
                  class="workspace-tab-title"
                  :data-tooltip="tab.title"
                  data-tooltip-truncated="true"
                >{{ tab.title }}</span>
                <input
                  v-else
                  ref="tabRenameInputRef"
                  v-model="tabRenameValue"
                  class="workspace-tab-input"
                  placeholder="输入文档名称"
                  @blur="confirmRenameTab"
                  @keyup.enter="confirmRenameTab"
                  @keyup.escape="cancelRenameTab"
                  @mousedown.stop
                  @click.stop
                  @dblclick.stop
                />
                <button
                  v-show="renamingTabId !== tab.id"
                  type="button"
                  class="workspace-tab-close"
                  data-no-tooltip="true"
                  aria-label="关闭标签页"
                  @click.stop="handleCloseTab(tab.id)"
                  @mouseenter="scheduleTabMenuHoverOpen($event.currentTarget, tab.id)"
                  @mouseleave="scheduleTabMenuClose"
                >
                  <X size="11.5" />
                </button>
              </div>
              </TransitionGroup>
            </div>
            <button
              type="button"
              class="workspace-tab-add"
              aria-label="新建文档"
              @click="handleCreateDoc(null)"
            >
              <Plus size="14" />
            </button>
          </div>

          <template v-if="openTabs.length > 0">
          <!-- Top Toolbar: editor-header spanning 100% width across the top of both columns -->
          <div
            class="editor-header workspace-toolbar"
            :class="{
              'is-toolbar-compact': !isNarrowToolbar && toolbarWidthTier !== 'full',
              'is-toolbar-tight': !isNarrowToolbar && (toolbarWidthTier === 'tight' || toolbarWidthTier === 'xtight'),
              'is-toolbar-xtight': !isNarrowToolbar && toolbarWidthTier === 'xtight'
            }"
            :data-toolbar-tier="isNarrowToolbar ? 'mobile' : toolbarWidthTier"
            ref="workspaceToolbarRef"
            @mouseover="handleWorkspaceToolbarHover"
            @focusin="handleWorkspaceToolbarHover"
            @mouseleave="hideToolbarGlider"
          >
            <span class="toolbar-glider" ref="toolbarGliderRef" aria-hidden="true"></span>
            <div class="header-actions">
              <!-- Document Starter & File I/O Group -->
              <div class="toolbar-btn-group toolbar-group-io">
                <div class="export-trigger-container hide-on-narrow toolbar-fold-tier1" ref="sampleMenuRef">
                  <button
                    type="button"
                    @click="toggleSampleMenu"
                    class="btn-icon tb-ic-book"
                    :class="{ 'is-active': showSampleMenu || syntaxPreviewOpen }"
                    aria-label="Markdown 语法示例"
                    title="示例"
                    aria-haspopup="menu"
                    :aria-expanded="showSampleMenu"
                  >
                    <BookOpen size="14.5" />
                  </button>
                  <Transition name="liquid-pop-left">
                    <div
                      class="header-popout-panel align-left syntax-sample-popout"
                      v-if="showSampleMenu"
                      role="menu"
                      aria-label="支持的 Markdown 语法"
                      :class="{ 'is-floating': isNarrowToolbar }"
                      :style="isNarrowToolbar ? toolbarPopoutStyle : null"
                    >
                      <div class="syntax-popout-search">
                        <Search size="13" class="syntax-search-icon" />
                        <input
                          v-model="syntaxFilterQuery"
                          type="text"
                          class="syntax-search-input"
                          placeholder="搜索语法或关键词…"
                          aria-label="搜索 Markdown 语法"
                          @keydown.stop
                        />
                        <button
                          v-if="syntaxFilterQuery"
                          type="button"
                          class="syntax-search-clear"
                          @click="syntaxFilterQuery = ''"
                          aria-label="清空搜索"
                        >
                          <X size="12" />
                        </button>
                      </div>
                      <div class="syntax-popout-list">
                        <template v-for="(group, gIdx) in filteredSyntaxGroups" :key="group.id">
                          <div v-if="gIdx > 0" class="popout-divider"></div>
                          <div class="popout-section-label">{{ group.label }}</div>
                          <button
                            v-for="item in group.items"
                            :key="item.id"
                            type="button"
                            role="menuitem"
                            class="popout-item syntax-popout-item"
                            :class="{ 'is-active': syntaxPreviewOpen && activeSyntaxId === item.id }"
                            @click="openSyntaxPreview(item.id)"
                          >
                            <span class="syntax-item-title">{{ item.title }}</span>
                            <code class="syntax-item-hint">{{ item.syntaxHint }}</code>
                          </button>
                        </template>
                        <div v-if="filteredSyntaxGroups.length === 0" class="syntax-popout-empty">
                          没有匹配的 Markdown 语法
                        </div>
                      </div>
                      <div class="popout-divider"></div>
                      <button
                        type="button"
                        class="popout-item syntax-fill-full-btn"
                        @click="showSampleMenu = false; handleFillSample()"
                      >
                        <BookOpen size="13.5" />
                        <span>填充完整示例文档</span>
                      </button>
                    </div>
                  </Transition>
                </div>
                <div class="export-trigger-container hide-on-narrow toolbar-fold-tier2" ref="importMenuRef">
                  <button @click="toggleImportMenu" class="btn-icon tb-ic-upload" :class="{ 'is-active': showImportMenu }" title="导入"><Upload size="14.5" /></button>
                  <Transition name="liquid-pop-left">
                    <div class="header-popout-panel align-left" v-if="showImportMenu" @mouseleave="showImportMenu = false" :class="{ 'is-floating': isNarrowToolbar }" :style="isNarrowToolbar ? toolbarPopoutStyle : null">
                      <button class="popout-item" @click="editorPanelRef?.triggerFileInput('.md,.markdown'); showImportMenu = false"><FileCode size="14" /><span>Markdown (.md)</span></button>
                      <button class="popout-item" @click="editorPanelRef?.triggerFileInput('.docx,.doc'); showImportMenu = false"><FileText size="14" /><span>Word (.docx)</span></button>
                      <button class="popout-item" @click="editorPanelRef?.triggerFileInput('.html,.htm'); showImportMenu = false"><Globe size="14" /><span>HTML (.html)</span></button>
                      <button class="popout-item" @click="editorPanelRef?.triggerFileInput('.txt'); showImportMenu = false"><FileCode size="14" /><span>纯文本 (.txt)</span></button>
                    </div>
                  </Transition>
                </div>
                <div class="export-trigger-container hide-on-narrow toolbar-fold-tier2" ref="exportMenuRef">
                  <button class="btn-icon tb-ic-download" @click="toggleExportMenu" :class="{ 'is-active': showExportMenu }" title="导出"><Download size="14.5" /></button>
                  <Transition name="liquid-pop-left">
                    <div class="header-popout-panel align-left" v-if="showExportMenu" @mouseleave="showExportMenu = false" :class="{ 'is-floating': isNarrowToolbar }" :style="isNarrowToolbar ? toolbarPopoutStyle : null">
                      <button class="popout-item" @click="exportMD(); showExportMenu = false"><FileCode size="14" /><span>Markdown</span></button>
                      <button class="popout-item" @click="exportHTML(); showExportMenu = false"><Globe size="14" /><span>HTML</span></button>
                      <button class="popout-item" @click="exportWord(); showExportMenu = false"><FileText size="14" /><span>Word (.docx)</span></button>
                      <button class="popout-item" @click="exportPDF(); showExportMenu = false"><Download size="14" /><span>PDF</span></button>
                      <button class="popout-item" @click="exportPDF({ raw: true }); showExportMenu = false"><Download size="14" /><span>PDF (无主题)</span></button>
                      <button class="popout-item" @click="exportPNG(); showExportMenu = false"><Image size="14" /><span>PNG 长图</span></button>
                    </div>
                  </Transition>
                </div>
              </div>

              <span class="toolbar-sep hide-on-narrow toolbar-fold-tier2"></span>

              <!-- Content & Media Insertion Group -->
              <div class="toolbar-btn-group">
                <button
                  @click="toggleUrlImportMenu($event.currentTarget)"
                  class="btn-icon tb-ic-link hide-on-narrow toolbar-fold-tier1"
                  :class="{ 'is-active': Boolean(editorPanelRef?.isUrlImportOpen) }"
                  title="链接导入"
                >
                  <Link size="14.5" />
                </button>
                <div class="export-trigger-container" ref="imageMenuRef">
                  <button
                    @click="toggleImageMenu"
                    class="btn-icon tb-ic-image"
                    :class="{ 'is-active': showImageMenu }"
                    title="图片与图床"
                  >
                    <ImagePlus size="14.5" />
                  </button>
                  <Teleport to="body" :disabled="!isNarrowToolbar">
                    <Transition name="liquid-pop-left">
                      <div ref="imageMenuPanelRef" class="header-popout-panel align-left image-popout-panel" v-if="showImageMenu" :class="{ 'is-floating': isNarrowToolbar }" :style="isNarrowToolbar ? toolbarPopoutStyle : null">
                        <div class="popout-status">
                          <span class="popout-status-dot" :class="{ 'is-enabled': imageStorageSummary.enabled }"></span>
                          <span class="popout-status-text">
                            {{ imageStorageSummary.enabled ? `图床：${imageStorageSummary.label}` : '未启用图床（本地插入）' }}
                          </span>
                        </div>
                        <button class="popout-item" @click="handleToolbarImageUpload">
                          <ImagePlus size="14" />
                          <span>上传图片</span>
                        </button>
                        <div class="popout-divider"></div>
                        <button class="popout-item" @click="handleOpenImageStorageSettings">
                          <Settings size="14" />
                          <span>配置图床</span>
                        </button>
                      </div>
                    </Transition>
                  </Teleport>
                </div>
                <button
                  @click="openCollageModal"
                  class="btn-icon tb-ic-grid hide-on-narrow show-on-mobile toolbar-fold-tier2"
                  title="封面拼图"
                  aria-label="封面拼图制作"
                >
                  <LayoutGrid size="14.5" />
                </button>
                <div class="export-trigger-container hide-on-narrow toolbar-fold-tier1" ref="mermaidMenuRef">
                  <button
                    type="button"
                    @click="toggleMermaidMenu"
                    class="btn-icon mermaid-icon-btn"
                    :class="{ 'is-active': showMermaidMenu }"
                    title="Mermaid 图表"
                    aria-label="Mermaid 图表"
                    :aria-expanded="showMermaidMenu"
                    aria-haspopup="menu"
                  >
                    <svg
                      width="14.5"
                      height="14.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="9" y="3" width="6" height="5" rx="1" />
                      <rect x="3" y="16" width="6" height="5" rx="1" />
                      <rect x="15" y="16" width="6" height="5" rx="1" />
                      <path d="M12 8v4" />
                      <path d="M6 16v-2.5a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5V16" />
                    </svg>
                  </button>
                  <Transition name="liquid-pop-left">
                    <div
                      class="header-popout-panel align-left code-theme-popout mermaid-popout"
                      v-if="showMermaidMenu"
                      role="menu"
                      aria-label="Mermaid 图表"
                      :class="{ 'is-floating': isNarrowToolbar }"
                      :style="isNarrowToolbar ? toolbarPopoutStyle : null"
                    >
                      <div class="code-theme-popout-header">Mermaid图表</div>
                      <div class="code-theme-popout-list">
                        <button
                          v-for="item in mermaidDiagramVariants"
                          :key="item.id"
                          type="button"
                          role="menuitem"
                          class="popout-item code-theme-option"
                          @click="handleInsertMermaidDiagram(item)"
                        >
                          <span class="code-theme-option-name">{{ item.label }}</span>
                        </button>
                      </div>
                    </div>
                  </Transition>
                </div>
                <!-- Code Theme Icon Dropdown (placed right next to Mermaid icon) -->
                <div class="export-trigger-container hide-on-narrow toolbar-code-theme-container toolbar-fold-tier2" ref="codeThemeMenuRef">
                  <button
                    type="button"
                    class="btn-icon code-theme-icon-btn"
                    :class="{ 'is-active': showCodeThemeMenu }"
                    @click="toggleCodeThemeMenu"
                    :title="'代码高亮样式：' + (activeCodeThemeObj?.name || 'MDNice 经典')"
                    aria-label="代码高亮样式"
                    :aria-expanded="showCodeThemeMenu"
                    aria-haspopup="listbox"
                  >
                    <svg
                      width="14.5"
                      height="14.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.85"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 8V4.8L15 3V8" />
                      <path d="M7 12V8.6C7 8.27 7.27 8 7.6 8H16.4C16.73 8 17 8.27 17 8.6V12" />
                      <rect x="4" y="12" width="16" height="8" rx="1.6" />
                    </svg>
                  </button>
                  <Transition name="liquid-pop-left">
                    <div
                      class="header-popout-panel align-left code-theme-popout"
                      v-if="showCodeThemeMenu"
                      role="listbox"
                      aria-label="代码高亮样式"
                      :class="{ 'is-floating': isNarrowToolbar }"
                      :style="isNarrowToolbar ? toolbarPopoutStyle : null"
                    >
                      <div class="code-theme-popout-header">代码高亮样式</div>
                      <div class="code-theme-popout-list">
                        <button
                          v-for="ct in codeThemes"
                          :key="ct.id"
                          type="button"
                          role="option"
                          :aria-selected="ct.id === currentCodeTheme"
                          class="popout-item code-theme-option"
                          :class="{ 'is-active': ct.id === currentCodeTheme }"
                          @click="handleCodeThemeSelect(ct.id)"
                        >
                          <span class="code-theme-option-name">{{ ct.name }}</span>
                          <Check v-if="ct.id === currentCodeTheme" size="13.5" class="code-theme-check" />
                        </button>
                      </div>
                    </div>
                  </Transition>
                </div>
              </div>

              <span class="toolbar-sep hide-on-narrow toolbar-fold-tier2"></span>

              <!-- History & Undo/Redo Group -->
              <div class="toolbar-btn-group">
                <button @click="editorPanelRef?.handleUndo()" class="btn-icon tb-ic-undo" title="撤销"><Undo2 size="14.5" /></button>
                <button @click="editorPanelRef?.handleRedo()" class="btn-icon tb-ic-redo" title="重做"><Redo2 size="14.5" /></button>
                <button @click="openDocHistory(activeDocument)" class="btn-icon tb-ic-history hide-on-narrow toolbar-fold-tier1" title="历史版本"><History size="14.5" /></button>
              </div>

              <span class="toolbar-sep hide-on-narrow toolbar-fold-tier1"></span>

              <!-- Copy, Clean & Search Group：复制和清空在窄屏下放回行内（见 .toolbar-clear-btn 的 order）。 -->
              <div class="toolbar-btn-group">
                <button
                  @click="handleCopyDocContent()"
                  class="btn-icon tb-ic-copy"
                  :class="{ 'is-copied': toolbarDocCopied }"
                  title="复制全文"
                >
                  <Check v-if="toolbarDocCopied" size="14.5" />
                  <Copy v-else size="14.5" />
                </button>
                <button @click="editorPanelRef?.clearContent()" class="btn-icon btn-danger tb-ic-trash toolbar-clear-btn" title="清空"><Trash2 size="14.5" /></button>
                <button @click="editorPanelRef?.openFindReplace()" class="btn-icon tb-ic-search hide-on-narrow toolbar-fold-tier1" title="查找替换"><Search size="14.5" /></button>
              </div>

              <span class="toolbar-sep hide-on-narrow toolbar-fold-tier1"></span>

              <!-- Tencent Zhuque AI Detection One-Click Trigger -->
              <div class="toolbar-btn-group">
                <button
                  type="button"
                  class="btn-toolbar-ai-detect hide-on-narrow"
                  :class="{
                    'is-active': Boolean(activeZhuqueState),
                    'is-loading': zhuqueDetecting
                  }"
                  :disabled="zhuqueDetecting"
                  :title="activeZhuqueState ? '查看或重新运行朱雀 AI 味检测' : '朱雀 AI 味检测'"
                  aria-label="朱雀 AI 味检测"
                  @click="handleToolbarZhuqueClick"
                >
                  <Loader2 v-if="zhuqueDetecting" :size="13.5" class="spin-icon" />
                  <ScanSearch v-else :size="14" />
                  <span class="ai-detect-btn-label">{{ zhuqueDetecting ? '检测中' : 'AI检测' }}</span>
                  <span v-if="!zhuqueDetecting && activeZhuqueBadgeText" class="ai-detect-btn-pct">{{ activeZhuqueBadgeText }}</span>
                </button>
              </div>

              <!-- 溢出“···”更多工具：桌面端紧贴左侧工具末尾（spacer 之前），避免和工具间出现大片空隙；
                   ≤640px 手机端仍通过 CSS order: 30 固定在最右端。 -->
              <div class="export-trigger-container toolbar-more-container" ref="moreMenuRef">
                <button
                  @click="toggleMoreMenu"
                  class="btn-icon toolbar-more-btn"
                  :class="{ 'is-active': showMoreMenu }"
                  title="更多工具"
                  aria-label="更多工具"
                  aria-haspopup="true"
                  :aria-expanded="showMoreMenu"
                >
                  <MoreHorizontal size="14.5" />
                </button>
                <!-- 窄屏“···”菜单：Teleport 到 body，避免被工具栏 backdrop-filter 形成 fixed 包含块导致错位 -->
                <Teleport to="body" :disabled="!isNarrowToolbar">
                  <Transition :name="isNarrowToolbar ? 'liquid-pop-right' : 'liquid-pop-left'">
                    <div ref="moreMenuPanelRef" class="header-popout-panel more-menu-panel" v-if="showMoreMenu" :class="{ 'is-floating': isNarrowToolbar }" :style="isNarrowToolbar ? toolbarPopoutStyle : null">
                      <template v-if="isNarrowToolbar">
                        <div class="popout-menu-header" aria-hidden="true">更多工具</div>
                        <button class="popout-item" @click="openPickerSheet('import')"><Upload size="14" /><span>导入</span><ChevronRight size="14" class="popout-item-chevron" /></button>
                        <button class="popout-item" @click="openPickerSheet('export')"><Download size="14" /><span>导出</span><ChevronRight size="14" class="popout-item-chevron" /></button>
                        <button class="popout-item" @click="openPickerSheet('theme')"><span class="theme-swatch-dot" :style="{ backgroundColor: activeThemeObj?.styles?.['--accent-color'] || '#116ACC' }"></span><span>排版主题</span><ChevronRight size="14" class="popout-item-chevron" /></button>
                        <button class="popout-item" @click="openPickerSheet('code-theme')"><FileCode size="14" /><span>代码主题</span><ChevronRight size="14" class="popout-item-chevron" /></button>
                        <div class="popout-divider"></div>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => openSyntaxPreview('headings'))"><BookOpen size="14" /><span>Markdown 语法速查</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => { mobileActiveView = 'editor'; nextTick(() => editorPanelRef?.openFindReplace()); })"><Search size="14" /><span>查找与替换</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(handleToolbarZhuqueClick)"><ScanSearch size="14" /><span>朱雀 AI 检测</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => openDocHistory(activeDocument))"><History size="14" /><span>历史版本</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(toggleFocusMode)">
                          <Minimize v-if="focusMode" size="14" />
                          <Maximize v-else size="14" />
                          <span>{{ focusMode ? '退出专注模式' : '专注模式' }}</span>
                        </button>
                      </template>
                      <template v-else>
                        <div class="popout-section-label">更多工具</div>
                        <template v-if="toolbarWidthTier === 'xtight'">
                          <button class="popout-item" @click="closeMoreMenuAnd(() => editorPanelRef?.triggerFileInput('.md,.markdown,.docx,.doc,.html,.htm,.txt'))"><Upload size="14" /><span>导入文档</span></button>
                          <button class="popout-item" @click="closeMoreMenuAnd(() => exportMD())"><Download size="14" /><span>导出 Markdown</span></button>
                          <button class="popout-item" @click="closeMoreMenuAnd(() => exportWord())"><FileText size="14" /><span>导出 Word (.docx)</span></button>
                          <button class="popout-item" @click="closeMoreMenuAnd(() => exportPDF())"><Download size="14" /><span>导出 PDF</span></button>
                          <button class="popout-item" @click="closeMoreMenuAnd(() => exportPNG())"><Image size="14" /><span>导出 PNG 长图</span></button>
                          <button class="popout-item" @click="closeMoreMenuAnd(openCollageModal)"><LayoutGrid size="14" /><span>封面拼图</span></button>
                          <div class="popout-divider"></div>
                        </template>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => openSyntaxPreview('headings'))"><BookOpen size="14" /><span>Markdown 语法速查</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => toggleUrlImportMenu(moreMenuRef?.querySelector('.toolbar-more-btn')))"><Link size="14" /><span>链接导入</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => handleInsertMermaidDiagram(mermaidDiagramVariants[0]))"><Code2 size="14" /><span>插入 Mermaid 图表</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => openDocHistory(activeDocument))"><History size="14" /><span>历史版本</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(() => editorPanelRef?.openFindReplace())"><Search size="14" /><span>查找与替换</span></button>
                        <div class="popout-divider"></div>
                        <button class="popout-item" @click="closeMoreMenuAnd(handleToolbarZhuqueClick)"><ScanSearch size="14" /><span>朱雀 AI 检测</span></button>
                        <button class="popout-item" @click="closeMoreMenuAnd(toggleFocusMode)">
                          <Minimize v-if="focusMode" size="14" />
                          <Maximize v-else size="14" />
                          <span>{{ focusMode ? '退出专注模式' : '专注模式' }}</span>
                        </button>
                      </template>
                    </div>
                  </Transition>
                </Teleport>

                <!-- 窄屏底部选择面板（全部 Teleport 到 body，彻底摆脱工具栏 backdrop-filter 与隐藏父容器影响） -->
                <Teleport to="body">
                  <!-- 导入 -->
                  <Transition name="sheet-backdrop">
                    <div v-if="showImportSheet && isNarrowToolbar" class="bottom-sheet-backdrop" @click="closeWheelSheet()" aria-hidden="true"></div>
                  </Transition>
                  <Transition name="sheet-panel">
                  <div class="header-popout-panel is-floating is-bottom-sheet is-wheel-sheet" v-if="showImportSheet && isNarrowToolbar" role="dialog" aria-label="导入" @touchstart="onSheetTouchStart" @touchmove="onSheetTouchMove" @touchend="onSheetTouchEnd" @touchcancel="onSheetTouchEnd">
                    <div class="bottom-sheet-head">
                      <div class="bottom-sheet-handle" aria-hidden="true"></div>
                      <div class="bottom-sheet-title-row">
                        <span class="bottom-sheet-title">导入</span>
                        <button type="button" class="bottom-sheet-close" @click="closeWheelSheet()" aria-label="关闭"><X size="16" /></button>
                      </div>
                    </div>
                    <div class="wheel-picker" :ref="setWheelViewportRef" role="listbox" aria-label="导入方式" @pointerdown="onWheelPointerDown" @pointermove="onWheelPointerMove" @pointerup="onWheelPointerUp" @pointercancel="onWheelPointerUp" @contextmenu.prevent>
                      <div class="wheel-highlight" aria-hidden="true"></div>
                      <div class="wheel-list">
                        <div
                          v-for="(item, i) in wheelState.items"
                          :key="item.id"
                          class="wheel-item"
                          :class="{ 'is-centre': i === wheelState.index }"
                          role="option"
                          :aria-selected="i === wheelState.index"
                        >
                          <span v-if="item.dot" class="theme-swatch-dot" :style="{ backgroundColor: item.dot }"></span>
                          <component v-else-if="item.icon" :is="item.icon" size="15" />
                          <span class="wheel-item-label">{{ item.label }}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  </Transition>

                  <!-- 导出 -->
                  <Transition name="sheet-backdrop">
                    <div v-if="showExportSheet && isNarrowToolbar" class="bottom-sheet-backdrop" @click="closeWheelSheet()" aria-hidden="true"></div>
                  </Transition>
                  <Transition name="sheet-panel">
                  <div class="header-popout-panel is-floating is-bottom-sheet is-wheel-sheet" v-if="showExportSheet && isNarrowToolbar" role="dialog" aria-label="导出" @touchstart="onSheetTouchStart" @touchmove="onSheetTouchMove" @touchend="onSheetTouchEnd" @touchcancel="onSheetTouchEnd">
                    <div class="bottom-sheet-head">
                      <div class="bottom-sheet-handle" aria-hidden="true"></div>
                      <div class="bottom-sheet-title-row">
                        <span class="bottom-sheet-title">导出</span>
                        <button type="button" class="bottom-sheet-close" @click="closeWheelSheet()" aria-label="关闭"><X size="16" /></button>
                      </div>
                    </div>
                    <div class="wheel-picker" :ref="setWheelViewportRef" role="listbox" aria-label="导出格式" @pointerdown="onWheelPointerDown" @pointermove="onWheelPointerMove" @pointerup="onWheelPointerUp" @pointercancel="onWheelPointerUp" @contextmenu.prevent>
                      <div class="wheel-highlight" aria-hidden="true"></div>
                      <div class="wheel-list">
                        <div
                          v-for="(item, i) in wheelState.items"
                          :key="item.id"
                          class="wheel-item"
                          :class="{ 'is-centre': i === wheelState.index }"
                          role="option"
                          :aria-selected="i === wheelState.index"
                        >
                          <span v-if="item.dot" class="theme-swatch-dot" :style="{ backgroundColor: item.dot }"></span>
                          <component v-else-if="item.icon" :is="item.icon" size="15" />
                          <span class="wheel-item-label">{{ item.label }}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  </Transition>

                  <!-- 代码主题 -->
                  <Transition name="sheet-backdrop">
                    <div v-if="showCodeThemeSheet && isNarrowToolbar" class="bottom-sheet-backdrop" @click="closeWheelSheet()" aria-hidden="true"></div>
                  </Transition>
                  <Transition name="sheet-panel">
                  <div class="header-popout-panel is-floating is-bottom-sheet is-wheel-sheet" v-if="showCodeThemeSheet && isNarrowToolbar" role="dialog" aria-label="代码主题" @touchstart="onSheetTouchStart" @touchmove="onSheetTouchMove" @touchend="onSheetTouchEnd" @touchcancel="onSheetTouchEnd">
                    <div class="bottom-sheet-head">
                      <div class="bottom-sheet-handle" aria-hidden="true"></div>
                      <div class="bottom-sheet-title-row">
                        <span class="bottom-sheet-title">代码主题</span>
                        <button type="button" class="bottom-sheet-close" @click="closeWheelSheet()" aria-label="关闭"><X size="16" /></button>
                      </div>
                    </div>
                    <div class="wheel-picker" :ref="setWheelViewportRef" role="listbox" aria-label="代码主题" @pointerdown="onWheelPointerDown" @pointermove="onWheelPointerMove" @pointerup="onWheelPointerUp" @pointercancel="onWheelPointerUp" @contextmenu.prevent>
                      <div class="wheel-highlight" aria-hidden="true"></div>
                      <div class="wheel-list">
                        <div
                          v-for="(item, i) in wheelState.items"
                          :key="item.id"
                          class="wheel-item"
                          :class="{ 'is-centre': i === wheelState.index }"
                          role="option"
                          :aria-selected="i === wheelState.index"
                        >
                          <span v-if="item.dot" class="theme-swatch-dot" :style="{ backgroundColor: item.dot }"></span>
                          <component v-else-if="item.icon" :is="item.icon" size="15" />
                          <span class="wheel-item-label">{{ item.label }}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  </Transition>

                  <!-- 排版主题（独立挂载，手机编辑态下即使主题触发按钮隐藏也能从“···”正常弹出） -->
                  <Transition name="sheet-backdrop">
                    <div v-if="showDocThemeMenu && isNarrowToolbar" class="bottom-sheet-backdrop" @click="closeWheelSheet()" aria-hidden="true"></div>
                  </Transition>
                  <Transition name="sheet-panel">
                  <div
                    class="header-popout-panel is-floating is-bottom-sheet is-wheel-sheet"
                    v-if="showDocThemeMenu && isNarrowToolbar"
                    role="dialog"
                    aria-label="选择排版主题"
                    @touchstart="onSheetTouchStart"
                    @touchmove="onSheetTouchMove"
                    @touchend="onSheetTouchEnd"
                    @touchcancel="onSheetTouchEnd"
                  >
                    <div class="bottom-sheet-head">
                      <div class="bottom-sheet-handle" aria-hidden="true"></div>
                      <div class="bottom-sheet-title-row">
                        <span class="bottom-sheet-title">选择主题</span>
                        <button type="button" class="bottom-sheet-close" @click="closeWheelSheet()" aria-label="关闭"><X size="16" /></button>
                      </div>
                    </div>
                    <div class="wheel-picker" :ref="setWheelViewportRef" role="listbox" aria-label="选择主题" @pointerdown="onWheelPointerDown" @pointermove="onWheelPointerMove" @pointerup="onWheelPointerUp" @pointercancel="onWheelPointerUp" @contextmenu.prevent>
                      <div class="wheel-highlight" aria-hidden="true"></div>
                      <div class="wheel-list">
                        <div
                          v-for="(item, i) in wheelState.items"
                          :key="item.id"
                          class="wheel-item"
                          :class="{ 'is-centre': i === wheelState.index }"
                          role="option"
                          :aria-selected="i === wheelState.index"
                        >
                          <span v-if="item.dot" class="theme-swatch-dot" :style="{ backgroundColor: item.dot }"></span>
                          <component v-else-if="item.icon" :is="item.icon" size="15" />
                          <span class="wheel-item-label">{{ item.label }}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  </Transition>
                </Teleport>
              </div>

              <!-- Spacer pushing Theme & Split Pane toggles to the far right -->
              <span class="toolbar-spacer"></span>

              <!-- Document Theme Dropdown：与右侧代码主题并列，窄屏下压成 36px 色块 + 箭头 -->
              <div class="export-trigger-container hide-on-narrow show-on-mobile toolbar-doc-theme-container" ref="docThemeMenuRef">
                <button
                  type="button"
                  class="btn-toolbar-dropdown doc-theme-dropdown-btn"
                  :class="{ 'is-active': showDocThemeMenu }"
                  @click="toggleDocThemeMenu"
                  aria-label="切换文章排版主题"
                  :aria-expanded="showDocThemeMenu"
                  aria-haspopup="listbox"
                >
                  <span
                    class="doc-theme-mini-swatch"
                    :class="{ 'is-dark-swatch': activeThemeObj?.dark }"
                    :style="{ backgroundColor: activeThemeObj?.styles?.['--bg-preview'] || activeThemeObj?.styles?.['--bg-editor'] || '#FFFFFF' }"
                    aria-hidden="true"
                  >
                    <span
                      class="doc-swatch-accent"
                      :style="{ backgroundColor: activeThemeObj?.styles?.['--accent-color'] || '#64748B' }"
                    ></span>
                    <span
                      class="doc-swatch-line"
                      :style="{ backgroundColor: activeThemeObj?.styles?.['--text-main'] || '#1F2328' }"
                    ></span>
                  </span>
                  <span class="dropdown-label-prefix">主题</span>
                  <span class="dropdown-label-sep" aria-hidden="true"></span>
                  <span class="dropdown-label-val">{{ activeThemeObj?.name || '原始 · 无风格' }}</span>
                  <ChevronDown size="12" class="dropdown-chevron" :class="{ 'is-open': showDocThemeMenu }" />
                </button>
                <Transition name="code-popout">
                <div
                  class="header-popout-panel doc-theme-popout"
                  v-if="showDocThemeMenu && !isNarrowToolbar"
                  role="listbox"
                  aria-label="选择排版主题"
                  @mouseleave="handleDocThemeMouseLeave"
                >
                  <template v-if="true">
                    <div class="popout-section-row">
                      <span class="popout-section-label">内置主题</span>
                      <span class="popout-section-count">{{ groupedDocThemes.builtIn.length }}</span>
                    </div>
                    <button
                      v-for="t in groupedDocThemes.builtIn"
                      :key="t.id"
                      type="button"
                      role="option"
                      :aria-selected="t.id === currentTheme"
                      class="popout-item doc-theme-option"
                      :class="{ 'is-active': t.id === currentTheme }"
                      @click="changeTheme(t.id); showDocThemeMenu = false"
                    >
                      <span
                        class="doc-theme-mini-swatch"
                        :class="{ 'is-dark-swatch': t.dark }"
                        :style="{ backgroundColor: t.styles?.['--bg-preview'] || t.styles?.['--bg-editor'] || '#FFFFFF' }"
                        aria-hidden="true"
                      >
                        <span class="doc-swatch-accent" :style="{ backgroundColor: t.styles?.['--accent-color'] || '#64748B' }"></span>
                        <span class="doc-swatch-line" :style="{ backgroundColor: t.styles?.['--text-main'] || '#1F2328' }"></span>
                      </span>
                      <span class="doc-theme-option-name">{{ t.name }}</span>
                      <Check v-if="t.id === currentTheme" size="13.5" class="code-theme-check" />
                    </button>

                    <div class="popout-divider"></div>

                    <div class="popout-section-row">
                      <span class="popout-section-label">我的主题</span>
                      <span class="popout-section-count">{{ groupedDocThemes.custom.length }}</span>
                    </div>
                    <template v-if="groupedDocThemes.custom.length > 0">
                      <button
                        v-for="t in groupedDocThemes.custom"
                        :key="t.id"
                        type="button"
                        role="option"
                        :aria-selected="t.id === currentTheme"
                        class="popout-item doc-theme-option"
                        :class="{ 'is-active': t.id === currentTheme }"
                        @click="changeTheme(t.id); showDocThemeMenu = false"
                      >
                        <span
                          class="doc-theme-mini-swatch"
                          :class="{ 'is-dark-swatch': t.dark }"
                          :style="{ backgroundColor: t.styles?.['--bg-preview'] || t.styles?.['--bg-editor'] || '#FFFFFF' }"
                          aria-hidden="true"
                        >
                          <span class="doc-swatch-accent" :style="{ backgroundColor: t.styles?.['--accent-color'] || '#64748B' }"></span>
                          <span class="doc-swatch-line" :style="{ backgroundColor: t.styles?.['--text-main'] || '#1F2328' }"></span>
                        </span>
                        <span class="doc-theme-option-name">{{ t.name }}</span>
                        <Check v-if="t.id === currentTheme" size="13.5" class="code-theme-check" />
                      </button>
                    </template>
                    <div v-else class="doc-theme-empty">
                      <span class="doc-theme-empty-text">暂无自定义主题</span>
                      <button type="button" class="doc-theme-create-btn" @click="openCustomizerFromDocTheme">
                        去创建
                      </button>
                    </div>
                  </template>
                </div>
                </Transition>
              </div>

              <!-- Split Pane Toggles: Left (Editor) & Right (Preview) -->
              <div class="pane-toggle-group hide-on-narrow" role="group" aria-label="编辑与预览布局">
                <button
                  type="button"
                  class="btn-icon pane-toggle-btn pane-toggle-editor"
                  :class="{ 'is-active': editorVisible, 'is-disabled': isCurrentDocEmpty }"
                  :disabled="isCurrentDocEmpty"
                  :aria-pressed="editorVisible"
                  :title="isCurrentDocEmpty ? '输入内容后可切换布局' : (editorVisible ? '隐藏编辑区' : '显示编辑区')"
                  :aria-label="editorVisible ? '隐藏编辑区' : '显示编辑区'"
                  @click="toggleEditor"
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path
                      d="M4.2 3.4H10V16.6H4.2C3.15 16.6 2.3 15.75 2.3 14.7V5.3C2.3 4.25 3.15 3.4 4.2 3.4Z"
                      fill="currentColor"
                      :fill-opacity="editorVisible ? 0.88 : 0.24"
                    />
                    <rect x="2.3" y="3.4" width="15.4" height="13.2" rx="2.4" stroke="currentColor" stroke-width="1.5" />
                    <line x1="10" y1="3.4" x2="10" y2="16.6" stroke="currentColor" stroke-width="1.4" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="btn-icon pane-toggle-btn pane-toggle-preview"
                  :class="{ 'is-active': previewVisible, 'is-disabled': isCurrentDocEmpty }"
                  :disabled="isCurrentDocEmpty"
                  :aria-pressed="previewVisible"
                  :title="isCurrentDocEmpty ? '空文档暂不可预览' : (previewVisible ? '隐藏预览区' : '显示预览区')"
                  :aria-label="previewVisible ? '隐藏预览区' : '显示预览区'"
                  @click="togglePreview"
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path
                      d="M10 3.4H15.8C16.85 3.4 17.7 4.25 17.7 5.3V14.7C17.7 15.75 16.85 16.6 15.8 16.6H10V3.4Z"
                      fill="currentColor"
                      :fill-opacity="previewVisible ? 0.88 : 0.24"
                    />
                    <rect x="2.3" y="3.4" width="15.4" height="13.2" rx="2.4" stroke="currentColor" stroke-width="1.5" />
                    <line x1="10" y1="3.4" x2="10" y2="16.6" stroke="currentColor" stroke-width="1.4" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="btn-icon pane-toggle-btn pane-toggle-live"
                  :class="{ 'is-active': liveWysiwygMode }"
                  :aria-pressed="liveWysiwygMode"
                  :title="liveWysiwygMode ? '退出单栏所见即所得' : '单栏所见即所得（Typora 模式）'"
                  :aria-label="liveWysiwygMode ? '退出单栏所见即所得' : '单栏所见即所得'"
                  @click="toggleLiveWysiwyg"
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <rect x="2.3" y="3.4" width="15.4" height="13.2" rx="2.4" stroke="currentColor" stroke-width="1.5" />
                    <rect
                      x="5.6"
                      y="6.4"
                      width="8.8"
                      height="7.2"
                      rx="1.2"
                      fill="currentColor"
                      :fill-opacity="liveWysiwygMode ? 0.86 : 0.24"
                    />
                  </svg>
                </button>
              </div>

              <!-- 手机预览模式顶部操作：发布 / 复制 / 自定义主题。只在 ≤960px 预览模式出现 -->
              <button type="button" class="btn-icon preview-top-action preview-publish" @click="openLaunchpad" title="发布" aria-label="发布文章">
                <Send size="18" stroke-width="1.8" />
              </button>
              <button type="button" class="btn-icon preview-top-action preview-copy" ref="mobileCopyBtnRef" @click.stop="togglePreviewCopyMenu" title="复制" aria-label="复制排版内容" aria-haspopup="menu">
                <Copy size="18" stroke-width="1.7" />
              </button>
              <button type="button" class="btn-icon preview-top-action preview-theme" :class="{ 'is-active': showThemePanel }" :disabled="isCurrentDocEmpty" @click="setThemePanelVisible(!showThemePanel)" :title="isCurrentDocEmpty ? '输入内容后可自定义主题' : '自定义主题'" aria-label="自定义主题" :aria-pressed="showThemePanel">
                <Palette size="18" stroke-width="1.7" />
              </button>
            </div>
          </div>

          <!-- Split Workspace Columns below Toolbar -->
          <div class="workspace-columns" :class="{ 'nx-doc-swap-in': docSwapEnter }">
            <div class="workspace-column editor-column" @click="handleEditorClick">
              <EditorPanel
                ref="editorPanelRef"
                v-model="markdownContent"
                :docId="activeDocId || ''"
                :docTitle="activeDocument?.title ?? '未命名文档'"
                :scrollPercentage="scrollPercentage"
                :activePane="activeScrollPane"
                :syncScrollEnabled="syncScrollEnabled"
                :previewVisible="previewVisible"
                :isCloudSyncing="isSidebarSyncing"
                :liveWysiwyg="liveWysiwygMode"
                :localDocDir="activeDocLocalDir"
                @import="handleImport"
                @scroll="handleScroll"
                @focusActive="handleFocusActive"
                @editor-click="handleEditorClick"
                @togglePreview="togglePreview"
                @cloud-sync-action="handleSidebarCloudSync"
                @open-cloud-settings="openSettings('cloud')"
                @toast="triggerAppToast"
                @select-zhuque-segment="handleMinimapZhuqueSegmentSelect"
              >
                <template #footer-left>
                  <DocSaveStatus
                    placement="footer"
                    :localState="docLocalSaveState"
                    :localSavedAt="docLocalSavedAt"
                    :cloudConfigured="Boolean(cloudSyncMeta?.configured)"
                    :cloudEnabled="Boolean(cloudSyncMeta?.enabled)"
                    :cloudAutoSync="Boolean(cloudSyncMeta?.config?.autoSync)"
                    :cloudProvider="cloudSyncMeta?.provider || ''"
                    :cloudState="docCloudSyncState"
                    :cloudSyncedAt="cloudSyncMeta?.lastSyncTime || null"
                    :docUpdatedAt="activeDocument?.updatedAt || null"
                    :cloudError="docCloudSyncError"
                    @save-now="handleManualSaveAndBackup"
                  />
                </template>
              </EditorPanel>
              <Transition name="liquid-pop-right">
                <ZhuqueDetectCard
                  v-if="activeZhuqueState && activeZhuqueState.cardOpen"
                  :result="activeZhuqueState.result"
                  :filter="activeZhuqueState.filter"
                  :activeSegmentId="activeZhuqueState.activeSegmentId"
                  :loading="zhuqueDetecting"
                  :history="activeZhuqueHistory"
                  :minimapVisible="!previewVisible && Boolean(markdownContent && markdownContent.trim().length > 0)"
                  @update:filter="handleZhuqueFilterChange"
                  @select-segment="handleZhuqueSelectSegment"
                  @prev-segment="handleZhuqueStepSegment(-1)"
                  @next-segment="handleZhuqueStepSegment(1)"
                  @redetect="runZhuqueDetection"
                  @collapse="handleZhuqueCollapseCard"
                  @clear="handleZhuqueClearResult"
                  @clear-history="handleZhuqueClearHistory"
                />
              </Transition>
            </div>
            <div class="workspace-column preview-column">
              <PreviewPanel
                ref="previewPanelRef"
                :docId="activeDocId || ''"
                :markdown="markdownContent"
                :docTitle="activeDocument?.title ?? '未命名文档'"
                :themeId="currentTheme"
                :themes="allThemes"
                :scrollPercentage="scrollPercentage"
                :activePane="activeScrollPane"
                :previewVisible="previewVisible"
                :editorVisible="editorVisible"
                :customStyles="customStyles"
                :imageOverrides="activeDocImageOverrides"
                :themePanelVisible="showThemePanel"
                :localDocDir="activeDocLocalDir"
                @update:customStyles="customStyles = $event"
                @update:imageOverrides="handleUpdateDocImageOverrides"
                @save-theme="handleSaveTheme"
                @save-custom-theme="handleSaveCustomTheme"
                @rename-custom-theme="handleRenameCustomTheme"
                @update:themePanelVisible="setThemePanelVisible($event)"
                @change-theme="changeTheme"
                @open-customizer="openCustomizerFromDocTheme"
                :codeThemeId="currentCodeTheme"
                @update:codeThemeId="handleCodeThemeChangeFromPreview"
                @scroll="handleScroll"
                @focusActive="handleFocusActive"
                @togglePreview="togglePreview"
                @toggleEditor="toggleEditor"
                @open-launchpad="openLaunchpad"
              />
            </div>
          </div>
          </template>
          <div v-else-if="!bootLoadingState.visible" class="workspace-empty-tabs-state">
            <div class="empty-tabs-card">
              <EmptyWorkspaceIllustration />
              <div class="empty-tabs-title">暂无打开的文档标签</div>
              <div class="empty-tabs-desc">从左侧文档列表打开已有内容，或新建空白文档开始写作。</div>
              <button type="button" class="btn-empty-new-tab" @click="handleCreateDoc(null)">
                <Plus size="14" />
                <span>新建空白文档</span>
              </button>
            </div>
          </div>
        </div>
          </Transition>
      </main>
    </div>
  </template>

    <!-- Launchpad Modal -->
    <LaunchpadModal
      :isOpen="isLaunchpadOpen"
      :articleTitle="activeDocument?.title || ''"
      :markdown="markdownContent"
      :html="isLaunchpadOpen ? getCompiledHtml() : ''"
      :themeId="currentTheme"
      :codeThemeId="currentCodeTheme"
      :customStyles="customStyles"
      :imageOverrides="activeDocImageOverrides"
      @close="closeLaunchpad"
    />

    <!-- Settings Modal -->
    <SettingsModal
      :isOpen="isSettingsOpen"
      :initialTab="settingsInitialTab"
      @close="isSettingsOpen = false; settingsInitialTab = ''; refreshImageStorageSummary()"
      @sync-complete="handleSyncComplete"
      @toast="triggerAppToast"
    />

    <!-- Desktop Client Update Modal -->
    <UpdateModal
      :isOpen="isUpdateModalOpen"
      :updateState="appUpdateState"
      @close="isUpdateModalOpen = false"
      @check-now="runAppUpdateCheck({ silent: false })"
      @start-download="startDirectUpdateDownload"
      @cancel-download="cancelDirectUpdateDownload"
      @install-downloaded="openDownloadedUpdateInstaller"
      @reveal-downloaded="revealDownloadedUpdateInstaller"
    />

    <!-- Document Version History & Diff Modal -->
    <DocHistoryModal
      :visible="historyModalVisible"
      :doc="historyTargetDoc"
      :currentContent="historyCurrentContent"
      :currentCustomStyles="historyCurrentCustomStyles"
      @close="historyModalVisible = false"
      @restore-version="handleRestoreVersion"
    />

    <!-- Cover Collage Modal -->
    <CoverCollageModal
      :isOpen="isCollageModalOpen"
      :markdown="markdownContent"
      @close="closeCollageModal"
      @insert-image="handleInsertCollageImage"
      @toast="triggerAppToast"
    />

    <!-- Markdown Syntax Live Preview Drawer -->
    <SyntaxPreviewDrawer
      :visible="syntaxPreviewOpen"
      :syntaxId="activeSyntaxId"
      :themeId="currentTheme"
      :codeThemeId="currentCodeTheme"
      :customStyles="customStyles"
      @update:syntaxId="activeSyntaxId = $event"
      @close="syntaxPreviewOpen = false"
      @copy="handleCopySyntaxSnippet"
      @insert="handleInsertSyntaxSnippet"
    />

    <!-- Tab Close Context / Hover Menu -->
    <Teleport to="body">
      <Transition name="liquid-pop-left">
        <div
          v-if="tabMenuVisible"
          ref="tabMenuRef"
          class="tab-context-menu"
          :style="tabMenuStyle"
          role="menu"
          @mouseenter="clearTabMenuTimers"
          @mouseleave="scheduleTabMenuClose"
        >
          <template v-for="item in tabMenuItems" :key="item.key">
            <div v-if="item.dividerBefore" class="tab-menu-divider"></div>
            <button
              type="button"
              class="tab-menu-item"
              :class="{ 'is-disabled': item.disabled, 'is-danger': item.danger }"
              :disabled="item.disabled"
              role="menuitem"
              @click="handleSelectTabMenuItem(item)"
            >
              <component :is="item.icon" size="13.5" class="tab-menu-icon" />
              <span>{{ item.label }}</span>
            </button>
          </template>
        </div>
      </Transition>
    </Teleport>

    <!-- Global Confirm Dialog -->
    <ConfirmDialog />

    <!-- Global App Floating Toast (Dynamic Glass HUD) -->
    <Teleport to="body">
      <Transition name="toast-hud">
        <div
          v-if="appToastText"
          :key="appToastKey"
          class="app-floating-toast"
          :class="`is-${appToastType}`"
          role="status"
          aria-live="polite"
        >
          <span class="toast-hud-sheen" aria-hidden="true"></span>
          <span class="toast-hud-badge" aria-hidden="true">
            <span class="toast-hud-pulse"></span>
            <!-- Success Checkmark -->
            <svg v-if="appToastType === 'success'" class="toast-hud-svg" viewBox="0 0 20 20" fill="none">
              <path class="toast-svg-path" d="M5 10.5L8.5 14L15.2 6.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <!-- Cloud / Sync Orbit -->
            <svg v-else-if="appToastType === 'sync'" class="toast-hud-svg" viewBox="0 0 20 20" fill="none">
              <path class="toast-svg-path" d="M4.5 12.8A4.2 4.2 0 0 1 8.5 5.5a4.8 4.8 0 0 1 9 2.2 3.3 3.3 0 0 1-.8 6.5H6a3.2 3.2 0 0 1-1.5-1.4Z" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" />
              <path class="toast-svg-path-sub" d="M10 9v4.5M8.2 10.8L10 9l1.8 1.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <!-- Warning -->
            <svg v-else-if="appToastType === 'warning'" class="toast-hud-svg" viewBox="0 0 20 20" fill="none">
              <path class="toast-svg-path" d="M10 6.2v4.6M10 13.8h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
            </svg>
            <!-- Error -->
            <svg v-else class="toast-hud-svg" viewBox="0 0 20 20" fill="none">
              <path class="toast-svg-path" d="M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
            </svg>
          </span>
          <span class="toast-hud-text">{{ appToastText }}</span>
          <span class="toast-hud-progress" aria-hidden="true"></span>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style src="./App.css"></style>

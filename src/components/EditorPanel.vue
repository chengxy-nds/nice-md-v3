<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import {
  Upload,
  Download,
  X,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Code,
  Link,
  Quote,
  List,
  ListOrdered,
  ListTodo,
  Table2,
  Plus,
  RemoveFormatting,
  AlignCenter,
  AlignRight,
  Superscript,
  Subscript,
  Keyboard,
  Languages,
  Bookmark,
  Sigma,
  SquareChevronDown,
  ListTree,
  GitBranch,
  Workflow,
  Minus,
  BookOpen,
  Undo2,
  Redo2,
  Search,
  Image,
  Trash2,
  Eye,
  EyeOff,
  FileCode,
  FileText,
  Globe,
  Palette,
  Code2,
  Copy,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Crop,
  Check,
  AlertCircle
} from '@lucide/vue';
import { computeFormatEdit, FLOAT_BAR_TEXT_COLORS } from '../utils/editorFormatting';
import { resolveClipboardPastePayload } from '../utils/editorPaste';
import ImageCropperModal from './ImageCropperModal.vue';
import MobileHeaderSync from './MobileHeaderSync.vue';
import EditorMinimap from './EditorMinimap.vue';
import { soundEngine } from '../utils/synthAudio';
import {
  EDITOR_SETTINGS_UPDATED_EVENT,
  loadEditorPreferences,
  parseEditorFontSizeNumber
} from '../utils/editorPreferences';
import { showConfirm } from '../utils/confirmDialog';
import {
  computeDocStats,
  extractDocImages
} from '../utils/docStats';
import {
  computeAdaptiveModelSyncMs,
  computeAdaptiveStatsDelayMs,
  shouldEnableSelectionMatchHighlight
} from '../utils/editorPerformance';
import { writeTextToClipboard } from '../utils/clipboard';
import {
  detectUrlAtOffset,
  downloadUrlResource,
  getFastPreviewImageUrl,
  computeUrlImportPopoverLayout
} from '../utils/editorUrlHelper';
import { fireConfetti } from '../utils/celebrate';
import { htmlToMarkdown } from '../utils/htmlToMarkdown';
import {
  getActiveStorageSummary,
  initStorageDefaultIfAvailable,
  isStorageEnabled,
  uploadToOSS
} from '../utils/fileStorage';
import {
  buildProxiedImageUrl,
  fetchArticleHtmlMultiChannel,
  migrateArticleImages
} from '../utils/articleImageMigrator';
import {
  getLocalFolderConfig,
  hasActiveLocalFolderSession,
  buildLocalImageAssetPath,
  writeLocalAssetFile
} from '../utils/localFolderStorage';
import {
  EditorView,
  lineNumbers as cmLineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  placeholder as cmPlaceholder,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightActiveLine,
  keymap,
  Decoration
} from '@codemirror/view';
import { Compartment, EditorSelection, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  indentOnInput,
  syntaxHighlighting,
  defaultHighlightStyle,
  HighlightStyle,
  bracketMatching
} from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { history, undo, redo, defaultKeymap, historyKeymap, indentWithTab } from '@codemirror/commands';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { closeBrackets, autocompletion, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { markdown } from '@codemirror/lang-markdown';
import { logger } from '../utils/logger.js';
import { createLruCache } from '../utils/previewCache';
import { createLightboxTouchController } from '../utils/lightboxPinchZoom';

const props = defineProps({
  modelValue: {
    type: String,
    default: ''
  },
  docId: {
    type: String,
    default: ''
  },
  docTitle: {
    type: String,
    default: '未命名文档'
  },
  scrollPercentage: {
    type: Number,
    default: 0
  },
  activePane: {
    type: String,
    default: ''
  },
  syncScrollEnabled: {
    type: Boolean,
    default: true
  },
  previewVisible: {
    type: Boolean,
    default: true
  },
  currentTheme: {
    type: String,
    default: 'raw-markdown'
  },
  themePresets: {
    type: Array,
    default: () => []
  },
  currentCodeTheme: {
    type: String,
    default: 'atom-one-dark'
  },
  codeThemes: {
    type: Array,
    default: () => []
  },
  isCloudSyncing: {
    type: Boolean,
    default: false
  },
  localDocDir: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue', 'update:currentTheme', 'update:currentCodeTheme', 'import', 'scroll', 'focusActive', 'editor-click', 'togglePreview', 'cloud-sync-action', 'open-cloud-settings', 'toast', 'export-md', 'export-html', 'export-word', 'export-pdf', 'export-pdf-raw', 'export-png', 'select-zhuque-segment']);

const showDocThemeMenu = ref(false);
const showCodeThemeMenu = ref(false);

const activeThemeObj = computed(() =>
  (props.themePresets || []).find(t => t.id === props.currentTheme) || (props.themePresets || [])[0]
);

const activeCodeThemeObj = computed(() =>
  (props.codeThemes || []).find(ct => ct.id === props.currentCodeTheme) || (props.codeThemes || [])[0]
);

const editorText = ref(props.modelValue);
const isDragOver = ref(false);
const jiggleActive = ref(false);
const initialEditorPrefs = loadEditorPreferences();
const isMuted = ref(soundEngine.getMuteState());
const editorFontSize = ref(initialEditorPrefs.fontSize);
const editorFontFamily = ref(initialEditorPrefs.fontFamily);
const editorLineHeightRatio = ref(initialEditorPrefs.lineHeight);
const editorLetterSpacing = ref(initialEditorPrefs.letterSpacing);
const editorFontFeatureSettings = ref(initialEditorPrefs.fontFeatureSettings);
// 字体大小直接用用户在设置里选的值，不再钳到 ≥16px：
// 之前触屏上把字号钳到 ≥16px 是为了防 iOS 聚焦时自动放大页面，
// 但代价是设置里的 10–16px 在手机上全都不生效（默认 14px 改成
// 15px、12px 都看不出变化），设置看起来像坏了。iOS 在 <16px
// 时点进编辑器仍可能自动放大一次，真觉得碍事就把字号设到 16px+。
const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const effectiveEditorFontSize = computed(() => editorFontSize.value);
// 手机窄屏默认不显示行号（42px 占 375px 屏的 11%）；设置里的行号开关
// 仍可重新打开（loadPreferences 按存的值来，不再二次拦截）。
const showLineNumbers = ref(localStorage.getItem('nicemd_line_numbers') !== 'false' && !(isCoarsePointer && window.innerWidth <= 480));

const loadPreferences = () => {
  const prefs = loadEditorPreferences();
  const nextShowLineNumbers = localStorage.getItem('nicemd_line_numbers') !== 'false';
  const needsRebuild = (
    prefs.fontSize !== editorFontSize.value ||
    prefs.fontFamily !== editorFontFamily.value ||
    prefs.lineHeight !== editorLineHeightRatio.value ||
    prefs.letterSpacing !== editorLetterSpacing.value ||
    prefs.fontFeatureSettings !== editorFontFeatureSettings.value ||
    nextShowLineNumbers !== showLineNumbers.value
  );

  isMuted.value = soundEngine.getMuteState();
  editorFontSize.value = prefs.fontSize;
  editorFontFamily.value = prefs.fontFamily;
  editorLineHeightRatio.value = prefs.lineHeight;
  editorLetterSpacing.value = prefs.letterSpacing;
  editorFontFeatureSettings.value = prefs.fontFeatureSettings;
  showLineNumbers.value = nextShowLineNumbers;

  if (cmView && needsRebuild) {
    const currentSelection = cmView.state.selection;
    const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
    let anchorPos = 0;
    if (prevScrollTop > 0) {
      try {
        anchorPos = cmView.lineBlockAtHeight(prevScrollTop).from;
      } catch {
        anchorPos = 0;
      }
    }
    editorStateCache.clear();
    cmView.destroy();
    cmView = null;
    nextTick(() => {
      initCodeMirror();
      if (!cmView) return;
      const docLen = cmView.state.doc.length;
      if (currentSelection) {
        try {
          cmView.dispatch({
            selection: {
              anchor: Math.min(currentSelection.main.anchor, docLen),
              head: Math.min(currentSelection.main.head, docLen)
            }
          });
        } catch {}
      }
      if (prevScrollTop > 0) {
        requestAnimationFrame(() => {
          if (!cmView) return;
          isProgrammaticEditorScroll = true;
          try {
            const safeAnchor = Math.min(anchorPos, cmView.state.doc.length);
            cmView.dispatch({
              effects: EditorView.scrollIntoView(safeAnchor, { y: 'start', yMargin: 0 })
            });
          } finally {
            requestAnimationFrame(() => {
              isProgrammaticEditorScroll = false;
            });
          }
        });
      }
    });
  }
};



const isUrlImportOpen = ref(false);
const urlImportPopoverRef = ref(null);
const urlImportLayout = ref({
  isNarrow: false,
  top: 56,
  left: 16,
  width: 392,
  maxHeight: 600
});
let urlImportAnchorEl = null;

const urlImportPopoverStyle = computed(() => ({
  top: `${urlImportLayout.value.top}px`,
  left: `${urlImportLayout.value.left}px`,
  width: `${urlImportLayout.value.width}px`,
  maxHeight: `${urlImportLayout.value.maxHeight}px`
}));

function updateUrlImportPosition() {
  if (typeof window === 'undefined') return;
  const anchorEl =
    urlImportAnchorEl && document.contains(urlImportAnchorEl)
      ? urlImportAnchorEl
      : document.querySelector('.tb-ic-link');
  const toolbarCandidates = [
    document.querySelector('.workspace-toolbar'),
    document.querySelector('.mobile-header')
  ];
  let toolbarRect = null;
  for (const el of toolbarCandidates) {
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      toolbarRect = rect;
      break;
    }
  }

  urlImportLayout.value = computeUrlImportPopoverLayout({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    anchorRect: anchorEl ? anchorEl.getBoundingClientRect() : null,
    toolbarRect
  });
}

const importUrl = ref('');
const urlImportMode = ref('article'); // 'article' | 'cover'
const autoMigrateImages = ref(true);
const preserveOriginalLayout = ref(false);
const insertCoverIntoDoc = ref(false);
const isExtracting = ref(false);
const extractStageText = ref('');
const extractProgressPercent = ref(0);
const extractError = ref('');
const extractNeedsVerification = ref(false);
const storageSummary = ref(getActiveStorageSummary());
const extractedArticleResult = ref(null);
const showImportMenu = ref(false);

const refreshStorageSummary = async () => {
  await initStorageDefaultIfAvailable();
  storageSummary.value = getActiveStorageSummary();
};

const resetUrlExtractFeedback = () => {
  extractError.value = '';
  extractNeedsVerification.value = false;
  extractStageText.value = '';
  extractProgressPercent.value = 0;
};

const toggleUrlImport = (triggerEl = null) => {
  soundEngine.playClick();
  if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
    urlImportAnchorEl = triggerEl;
  }
  isUrlImportOpen.value = !isUrlImportOpen.value;
  if (isUrlImportOpen.value) {
    resetUrlExtractFeedback();
    void refreshStorageSummary();
    updateUrlImportPosition();
    nextTick(updateUrlImportPosition);
  }
};

const openUrlImportWith = (options = {}) => {
  if (options?.anchorEl && typeof options.anchorEl.getBoundingClientRect === 'function') {
    urlImportAnchorEl = options.anchorEl;
  }
  isUrlImportOpen.value = true;
  urlImportMode.value = options?.mode === 'cover' ? 'cover' : 'article';
  resetUrlExtractFeedback();
  void refreshStorageSummary();
  updateUrlImportPosition();
  nextTick(updateUrlImportPosition);
  if (typeof options.preserveLayout === 'boolean') {
    preserveOriginalLayout.value = options.preserveLayout;
  }
  if (typeof options.autoMigrate === 'boolean') {
    autoMigrateImages.value = options.autoMigrate;
  }
  const targetUrl = typeof options.url === 'string' ? options.url.trim() : '';
  if (targetUrl) {
    importUrl.value = targetUrl;
    if (options.autoStart !== false) {
      void startUrlExtraction();
    }
  }
};

watch(isUrlImportOpen, (open) => {
  if (typeof window === 'undefined') return;
  if (open) {
    window.addEventListener('resize', updateUrlImportPosition);
    window.addEventListener('orientationchange', updateUrlImportPosition);
  } else {
    window.removeEventListener('resize', updateUrlImportPosition);
    window.removeEventListener('orientationchange', updateUrlImportPosition);
  }
});

const switchUrlImportMode = (mode) => {
  urlImportMode.value = mode;
  resetUrlExtractFeedback();
};

const buildMarkdownWithCoverAtTop = (markdown, coverUrl) => {
  if (!coverUrl) return markdown;
  const coverSnippet = `![文章封面](${coverUrl})`;
  if (markdown.includes(coverUrl)) return markdown;
  const lines = markdown.split('\n');
  if (lines[0] && /^#\s+/.test(lines[0])) {
    const rest = lines.slice(1).join('\n').replace(/^\n+/, '');
    return `${lines[0]}\n\n${coverSnippet}\n\n${rest}`.trim();
  }
  return `${coverSnippet}\n\n${markdown}`.trim();
};

const processExtractedArticleHtml = async (rawHtml, sourceUrl) => {
  extractStageText.value = '正在解析文章正文与封面...';
  extractProgressPercent.value = 25;

  const { extractArticleFromHtml } = await import('../utils/articleExtractor');
  const extracted = extractArticleFromHtml(rawHtml, sourceUrl, {
    preserveLayout: preserveOriginalLayout.value,
  });

  let finalMarkdown = extracted.markdown;
  let finalCoverUrl = extracted.cover || '';
  let coverMigrated = false;
  let migratedCount = 0;
  let totalImages = (extracted.images?.length || 0) + (extracted.cover && !extracted.images?.includes(extracted.cover) ? 1 : 0);
  let failedCount = 0;
  let skippedReason = null;

  if (autoMigrateImages.value && totalImages > 0) {
    extractStageText.value = `正在转存图片到图床 (0/${totalImages})...`;
    extractProgressPercent.value = 35;

    const mig = await migrateArticleImages({
      markdown: extracted.markdown,
      cover: extracted.cover,
      images: extracted.images,
      migrateToOss: true,
      onProgress: (p) => {
        extractStageText.value = `正在转存${p.currentRole === 'cover' ? '封面与' : ''}图片 (${p.completed}/${p.total})...`;
        extractProgressPercent.value = 35 + Math.round((p.completed / Math.max(1, p.total)) * 60);
      },
    });

    finalMarkdown = mig.markdown;
    finalCoverUrl = mig.coverUrl;
    coverMigrated = mig.coverMigrated;
    migratedCount = mig.migrated;
    totalImages = mig.total;
    failedCount = mig.failed;
    skippedReason = mig.skippedReason;
    storageSummary.value = getActiveStorageSummary();
  }

  if (insertCoverIntoDoc.value && finalCoverUrl) {
    finalMarkdown = buildMarkdownWithCoverAtTop(finalMarkdown, finalCoverUrl);
  }

  extractProgressPercent.value = 100;
  editorText.value = finalMarkdown;
  emit('update:modelValue', finalMarkdown);

  const previewCoverUrl = finalCoverUrl
    ? (coverMigrated ? finalCoverUrl : buildProxiedImageUrl(finalCoverUrl))
    : '';

  extractedArticleResult.value = {
    mode: 'article',
    title: extracted.title,
    author: extracted.author,
    platform: extracted.platform,
    preserveLayout: Boolean(extracted.preserveLayout),
    coverUrl: finalCoverUrl,
    originalCoverUrl: extracted.cover || '',
    coverMigrated,
    previewCoverUrl,
    migratedCount,
    totalImages,
    failedCount,
    skippedReason,
  };

  if (skippedReason === 'storage-not-configured') {
    emit('toast', '文章已提取（未配置图床，保留原图链接）');
  } else if (migratedCount > 0) {
    const failSuffix = failedCount > 0 ? `，${failedCount} 张保留原链` : '';
    emit('toast', `文章提取完成：已转存 ${migratedCount}/${totalImages} 张图片至图床${failSuffix}`);
  } else {
    emit('toast', '文章提取完成');
  }

  soundEngine.playChime();
  void fireConfetti({
    particleCount: 70,
    spread: 60,
    origin: { y: 0.6 }
  });
};

const processExtractedCoverOnly = async (rawHtml, sourceUrl) => {
  extractStageText.value = '正在解析文章封面...';
  extractProgressPercent.value = 35;

  const { extractArticleFromHtml } = await import('../utils/articleExtractor');
  const extracted = extractArticleFromHtml(rawHtml, sourceUrl, {
    preserveLayout: false,
  });

  if (!extracted.cover) {
    extractedArticleResult.value = null;
    extractError.value = '该文章未提供封面图链接';
    return;
  }

  let finalCoverUrl = extracted.cover;
  let coverMigrated = false;
  let skippedReason = null;

  if (autoMigrateImages.value) {
    extractStageText.value = '正在转存封面到图床...';
    extractProgressPercent.value = 60;

    const mig = await migrateArticleImages({
      markdown: '',
      cover: extracted.cover,
      images: [],
      migrateToOss: true,
      onProgress: (p) => {
        extractStageText.value = `正在转存封面 (${p.completed}/${p.total})...`;
        extractProgressPercent.value = 60 + Math.round((p.completed / Math.max(1, p.total)) * 35);
      },
    });

    finalCoverUrl = mig.coverUrl || extracted.cover;
    coverMigrated = mig.coverMigrated;
    skippedReason = mig.skippedReason;
    storageSummary.value = getActiveStorageSummary();
  }

  extractProgressPercent.value = 100;

  const previewCoverUrl = finalCoverUrl
    ? (coverMigrated ? finalCoverUrl : buildProxiedImageUrl(finalCoverUrl))
    : '';

  extractedArticleResult.value = {
    mode: 'cover',
    title: extracted.title,
    author: extracted.author,
    platform: extracted.platform,
    preserveLayout: false,
    coverUrl: finalCoverUrl,
    originalCoverUrl: extracted.cover,
    coverMigrated,
    previewCoverUrl,
    migratedCount: coverMigrated ? 1 : 0,
    totalImages: 0,
    failedCount: 0,
    skippedReason,
  };

  if (skippedReason === 'storage-not-configured') {
    emit('toast', '封面已提取（未配置图床，保留原图链接）');
  } else if (coverMigrated) {
    emit('toast', '封面提取完成并已转存至图床');
  } else {
    emit('toast', '封面提取完成');
  }

  soundEngine.playChime();
};

const startUrlExtraction = async () => {
  resetUrlExtractFeedback();

  const url = importUrl.value.trim();
  if (!url) return;

  const isCoverOnly = urlImportMode.value === 'cover';
  isExtracting.value = true;
  extractStageText.value = isCoverOnly ? '正在获取文章封面...' : '正在抓取文章页面...';
  extractProgressPercent.value = 12;
  soundEngine.playClick();

  try {
    const res = await fetchArticleHtmlMultiChannel(url);
    if (res.success && res.html) {
      if (isCoverOnly) {
        await processExtractedCoverOnly(res.html, res.finalUrl || url);
      } else {
        await processExtractedArticleHtml(res.html, res.finalUrl || url);
      }
    } else if (res.needsVerification) {
      extractNeedsVerification.value = true;
      extractError.value = res.error || '微信触发了环境验证，无法直接通过云端抓取。';
    } else {
      extractError.value = res.error || '提取失败，无法获取网页内容';
    }
  } catch (err) {
    if (err?.code === 'WECHAT_CAPTCHA') {
      extractNeedsVerification.value = true;
    }
    extractError.value = err?.message || (isCoverOnly ? '提取封面时发生异常' : '提取文章时发生异常');
  } finally {
    isExtracting.value = false;
  }
};

const insertExtractedCoverToTop = () => {
  const coverUrl = extractedArticleResult.value?.coverUrl;
  if (!coverUrl) return;
  const updated = buildMarkdownWithCoverAtTop(editorText.value, coverUrl);
  if (updated === editorText.value) {
    emit('toast', '正文已包含该封面图');
    return;
  }
  editorText.value = updated;
  emit('update:modelValue', updated);
  emit('toast', '已将封面图插入文档顶部');
};

const copyExtractedCoverUrl = async () => {
  const coverUrl = extractedArticleResult.value?.coverUrl;
  if (!coverUrl) return;
  const ok = await writeTextToClipboard(coverUrl);
  emit('toast', ok ? '已复制封面图链接' : '复制失败，请检查剪贴板权限');
};

const downloadExtractedCover = async () => {
  const res = extractedArticleResult.value;
  if (!res?.coverUrl) return;
  const target = res.coverMigrated ? res.coverUrl : res.previewCoverUrl;
  try {
    const dl = await downloadUrlResource(target, `${res.title || 'wechat-cover'}.jpg`);
    emit('toast', dl.method === 'anchor' ? '已开始下载封面图' : `已下载封面 ${dl.filename}`);
  } catch {
    emit('toast', '封面下载失败，可先复制链接后保存');
  }
};

const resetForNextExtraction = () => {
  extractedArticleResult.value = null;
  importUrl.value = '';
  resetUrlExtractFeedback();
};

// Update value and emit event
const handleInput = (e) => {
  emit('update:modelValue', editorText.value);
};

// Play audio based on key pressed
const handleKeyDown = (e) => {
  if (e.key === ' ') {
    soundEngine.playClick('space');
  } else if (e.key === 'Backspace') {
    soundEngine.playClick('backspace');
  } else if (e.key === 'Enter') {
    soundEngine.playClick('space'); // Enter is solid
  } else if (e.key.length === 1) {
    soundEngine.playClick('default');
  }
};

const toggleMute = () => {
  isMuted.value = soundEngine.toggleMute();
};

// ── format insertion & floating toolbar popovers ──
const showFloatBar = ref(false);
const hasFloatSelection = ref(false);
const floatBarPos = ref({ top: 0, left: 0 });
const floatBarAbove = ref(true);
const floatBarRef = ref(null);
const activeFloatPopover = ref(null); // null | 'heading' | 'color' | 'list' | 'table' | 'more'
const floatPopoverPos = ref({ top: 0, left: 0, placeAbove: false });
const floatPopoverRef = ref(null);
const tableRows = ref(3);
const tableCols = ref(3);

const hoveredUrlInfo = ref(null);
const urlImgStatus = ref('loading');
const urlImgNaturalSize = ref({ width: 0, height: 0 });
const lightboxImageUrl = ref('');
const lightboxRawUrl = ref('');
const lightboxImageName = ref('');
const lightboxActiveIndex = ref(-1);
const lightboxImgRef = ref(null);
const lightboxThumbsRef = ref(null);
const lightboxZoom = ref(1);
const lightboxPan = ref({ x: 0, y: 0 });
const lightboxImgLoading = ref(false);
const lightboxImgError = ref(false);
const lightboxUseRaw = ref(false);
const isLightboxPanning = ref(false);
const lightboxHasTransform = computed(() =>
  Boolean(lightboxRawUrl.value && getFastPreviewImageUrl(lightboxRawUrl.value, 1200) !== lightboxRawUrl.value)
);
let urlHoverHideTimer = null;
let isHoveringUrlCard = false;
let lightboxPanStart = { x: 0, y: 0 };
let lightboxPanOrigin = { x: 0, y: 0 };
let lightboxDidDrag = false;

// Close any open popover whenever the float bar hides (deselect, click away, etc.)
watch(showFloatBar, (v) => {
  if (!v) activeFloatPopover.value = null;
  if (v) {
    // 浮动条显示出来后用真实宽度再钳制一次 left，优先贴合编辑区，防止被右边界裁剪。
    nextTick(() => {
      const el = floatBarRef.value;
      if (!el) return;
      const w = el.getBoundingClientRect().width;
      floatBarPos.value = { ...floatBarPos.value, left: clampFloatBarLeft(floatBarPos.value.left, w) };
    });
  }
});

function closeFloatBarAll() {
  activeFloatPopover.value = null;
  showFloatBar.value = false;
}

function toggleFloatPopover(name, event) {
  if (activeFloatPopover.value === name) {
    activeFloatPopover.value = null;
    return;
  }
  const triggerEl = event?.currentTarget;
  activeFloatPopover.value = name;
  if (name === 'table') {
    tableRows.value = 3;
    tableCols.value = 3;
  }
  if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
    const r = triggerEl.getBoundingClientRect();
    const estHeight = name === 'more' ? 350 : name === 'table' ? 195 : 220;
    const spaceBelow = window.innerHeight - r.bottom - 12;
    const placeAbove = spaceBelow < estHeight && r.top > estHeight;
    floatPopoverPos.value = {
      top: placeAbove ? r.top - 8 : r.bottom + 8,
      left: r.left + r.width / 2,
      placeAbove
    };
    nextTick(() => {
      const popEl = floatPopoverRef.value;
      if (!popEl) return;
      const popRect = popEl.getBoundingClientRect();
      const halfW = popRect.width / 2;
      const clampedCenter = Math.max(halfW + 10, Math.min(window.innerWidth - halfW - 10, floatPopoverPos.value.left));
      let nextTop = floatPopoverPos.value.top;
      let nextPlaceAbove = floatPopoverPos.value.placeAbove;
      if (!nextPlaceAbove && r.bottom + 8 + popRect.height > window.innerHeight - 10 && r.top - 8 - popRect.height >= 10) {
        nextPlaceAbove = true;
        nextTop = r.top - 8;
      } else if (nextPlaceAbove && r.top - 8 - popRect.height < 10) {
        nextPlaceAbove = false;
        nextTop = Math.min(r.bottom + 8, Math.max(10, window.innerHeight - popRect.height - 10));
      }
      floatPopoverPos.value = { top: nextTop, left: clampedCenter, placeAbove: nextPlaceAbove };
    });
  }
}

function preserveEditorScroll(prevScrollTop) {
  if (typeof prevScrollTop !== 'number') return;
  if (cmView && cmView.scrollDOM) {
    isProgrammaticEditorScroll = true;
    cmView.scrollDOM.scrollTop = prevScrollTop;
    requestAnimationFrame(() => {
      if (cmView?.scrollDOM) {
        cmView.scrollDOM.scrollTop = prevScrollTop;
      }
      requestAnimationFrame(() => {
        isProgrammaticEditorScroll = false;
      });
    });
    return;
  }
  if (textareaRef.value) {
    textareaRef.value.scrollTop = prevScrollTop;
    requestAnimationFrame(() => {
      if (textareaRef.value) {
        textareaRef.value.scrollTop = prevScrollTop;
      }
    });
  }
}

function insertFormat(type, option) {
  soundEngine.playClick();
  if (cmView) {
    const doc = cmView.state.doc.toString();
    const range = cmView.state.selection.main;
    const edit = computeFormatEdit(doc, range.from, range.to, type, option);
    if (!edit) {
      closeFloatBarAll();
      return;
    }
    const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
    cmView.dispatch({
      changes: { from: edit.from, to: edit.to, insert: edit.insert },
      selection: { anchor: edit.selectionStart, head: edit.selectionEnd }
    });
    cmView.focus();
    preserveEditorScroll(prevScrollTop);
    closeFloatBarAll();
    return;
  }

  const ta = textareaRef.value;
  if (!ta) return;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const edit = computeFormatEdit(ta.value, start, end, type, option);
  if (!edit) {
    closeFloatBarAll();
    return;
  }
  const prevScrollTop = ta.scrollTop;
  ta.setRangeText(edit.insert, edit.from, edit.to, 'end');
  editorText.value = ta.value;
  emit('update:modelValue', ta.value);
  ta.focus();
  ta.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  preserveEditorScroll(prevScrollTop);
  closeFloatBarAll();
}

function insertBlock(ta, start, end, text) {
  if (cmView) {
    const range = cmView.state.selection.main;
    const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
    cmView.dispatch({
      changes: { from: range.from, to: range.to, insert: text },
      selection: { anchor: range.from + text.length }
    });
    cmView.focus();
    preserveEditorScroll(prevScrollTop);
    return;
  }
  if (!ta) ta = textareaRef.value;
  if (!ta) return;
  const prevScrollTop = ta.scrollTop;
  if (start === undefined) start = ta.selectionStart;
  if (end === undefined) end = ta.selectionEnd;
  ta.setRangeText(text, start, end, 'end');
  editorText.value = ta.value;
  emit('update:modelValue', ta.value);
  ta.focus();
  preserveEditorScroll(prevScrollTop);
}

function insertTableAt(rows, cols) {
  soundEngine.playClick();
  const safeRows = Math.max(2, rows);
  const safeCols = Math.max(1, cols);
  const header = '| ' + Array.from({ length: safeCols }, (_, i) => `列${i + 1}`).join(' | ') + ' |';
  const sep = '| ' + Array.from({ length: safeCols }, () => '---').join(' | ') + ' |';
  const body = Array.from({ length: safeRows - 1 }, () =>
    '| ' + Array.from({ length: safeCols }, () => '内容').join(' | ') + ' |'
  );
  const table = ['', header, sep, ...body, ''].join('\n');
  insertBlock(textareaRef.value, undefined, undefined, table);
  closeFloatBarAll();
}

// 浮动条宽约 470px（渲染后以真实宽度为准，见 showFloatBar 的 watcher）：
function clampFloatBarLeft(x, measuredWidth = 0) {
  const barW = measuredWidth > 0 ? measuredWidth : Math.min(476, window.innerWidth - 16);
  const editorHost = cmContainerRef.value || textareaRef.value;
  if (editorHost && typeof editorHost.getBoundingClientRect === 'function') {
    const r = editorHost.getBoundingClientRect();
    if (r.width >= barW + 16) {
      const minLeft = Math.max(8, r.left + 8);
      const maxLeft = Math.min(window.innerWidth - barW - 8, r.right - barW - 8);
      if (maxLeft >= minLeft) {
        return Math.max(minLeft, Math.min(maxLeft, x));
      }
    }
  }
  const maxLeft = Math.max(8, window.innerWidth - barW - 8);
  return Math.max(8, Math.min(maxLeft, x));
}

// Position the floating bar above (or below) the line containing `pos`.
function positionFloatBar(pos, clientEvent = null) {
  // 浮动条在 ≤480px 会换成两到三行（约 130px 高），选区离顶不够时改放下方。
  const aboveThreshold = window.innerWidth <= 480 ? 140 : 120;
  if (cmView) {
    const coords = cmView.coordsAtPos(pos);
    if (coords) {
      floatBarAbove.value = coords.top > aboveThreshold;
      floatBarPos.value = {
        top: floatBarAbove.value ? coords.top : coords.bottom,
        left: clampFloatBarLeft(coords.left)
      };
      return;
    }
    if (clientEvent && clientEvent.clientY !== undefined) {
      floatBarAbove.value = clientEvent.clientY > aboveThreshold;
      floatBarPos.value = {
        top: floatBarAbove.value ? clientEvent.clientY : clientEvent.clientY,
        left: clampFloatBarLeft(clientEvent.clientX)
      };
      return;
    }
  }

  const ta = textareaRef.value;
  if (!ta) {
    if (clientEvent && clientEvent.clientY !== undefined) {
      floatBarAbove.value = clientEvent.clientY > aboveThreshold;
      floatBarPos.value = {
        top: floatBarAbove.value ? clientEvent.clientY : clientEvent.clientY,
        left: clampFloatBarLeft(clientEvent.clientX)
      };
    }
    return;
  }
  const rect = ta.getBoundingClientRect();
  const taStyle = getComputedStyle(ta);
  const lineH = parseFloat(taStyle.lineHeight) || 24;
  const padTop = parseFloat(taStyle.paddingTop) || 16;
  const textBefore = ta.value.substring(0, pos);
  const lineIdx = textBefore.split('\n').length - 1;
  const lineTop = rect.top + padTop + lineIdx * lineH - ta.scrollTop;
  const lineBottom = lineTop + lineH;
  // If not enough room above, flip the bar below the selection instead.
  floatBarAbove.value = lineTop > aboveThreshold;
  floatBarPos.value = {
    top: floatBarAbove.value ? lineTop : lineBottom,
    left: clampFloatBarLeft(rect.left + 20)
  };
}

function getSelectedText() {
  if (cmView) {
    const sel = cmView.state.selection.main;
    return sel.empty ? '' : cmView.state.sliceDoc(sel.from, sel.to);
  }
  const ta = textareaRef.value;
  if (!ta) return '';
  return ta.value.slice(ta.selectionStart, ta.selectionEnd);
}

async function handleCopySelection() {
  const selected = getSelectedText();
  if (!selected) return;
  try {
    await writeTextToClipboard(selected);
    soundEngine.playClick();
    showFloatBar.value = false;
    emit('toast', '已复制选中文本');
  } catch (err) {
    logger.error('[NiceMD] Copy selection failed:', err);
    emit('toast', '复制失败，请检查剪贴板权限');
  }
}

// Show floating bar on text selection
function onTextSelect(e = null) {
  if (cmView) {
    const sel = cmView.state.selection.main;
    if (sel.empty) {
      if (hasFloatSelection.value) hasFloatSelection.value = false;
      if (showFloatBar.value) showFloatBar.value = false;
      return;
    }
    hasFloatSelection.value = true;
    hideUrlPreviewImmediately();
    positionFloatBar(sel.from, e);
    showFloatBar.value = true;
    return;
  }

  const ta = textareaRef.value;
  if (!ta) return;
  const s = ta.selectionStart, endIdx = ta.selectionEnd;
  if (s === endIdx) {
    hasFloatSelection.value = false;
    showFloatBar.value = false;
    return;
  }
  hasFloatSelection.value = true;
  hideUrlPreviewImmediately();
  positionFloatBar(s, e);
  showFloatBar.value = true;
}

// Right-click: suppress the browser context menu and show our toolbar.
function onContextMenu(e = null) {
  if (e && e.preventDefault) {
    e.preventDefault();
  }
  if (cmView) {
    const sel = cmView.state.selection.main;
    hasFloatSelection.value = !sel.empty;
    hideUrlPreviewImmediately();
    positionFloatBar(sel.from, e);
    showFloatBar.value = true;
    return;
  }

  const ta = textareaRef.value;
  if (!ta) {
    if (e && e.clientY !== undefined) {
      hasFloatSelection.value = false;
      positionFloatBar(0, e);
      showFloatBar.value = true;
    }
    return;
  }
  const s = ta.selectionStart;
  hasFloatSelection.value = s !== ta.selectionEnd;
  hideUrlPreviewImmediately();
  positionFloatBar(s, e);
  showFloatBar.value = true;
}

// ── editor URL hover preview & download ──
function clearUrlHoverTimer() {
  if (urlHoverHideTimer) {
    clearTimeout(urlHoverHideTimer);
    urlHoverHideTimer = null;
  }
}

function hideUrlPreviewImmediately() {
  clearUrlHoverTimer();
  hoveredUrlInfo.value = null;
  if (cmView?.contentDOM && cmView.contentDOM.style.cursor) {
    cmView.contentDOM.style.cursor = '';
  }
}

function scheduleHideUrlPreview() {
  clearUrlHoverTimer();
  urlHoverHideTimer = setTimeout(() => {
    if (!isHoveringUrlCard) {
      hoveredUrlInfo.value = null;
      if (cmView?.contentDOM) {
        cmView.contentDOM.style.cursor = '';
      }
    }
  }, 260);
}

function handleEditorMouseMove(e) {
  if (!cmView || e.buttons !== 0 || showFloatBar.value) {
    return;
  }
  const pos = cmView.posAtCoords({ x: e.clientX, y: e.clientY });
  if (pos === null) {
    if (cmView.contentDOM) cmView.contentDOM.style.cursor = '';
    if (hoveredUrlInfo.value && !isHoveringUrlCard) scheduleHideUrlPreview();
    return;
  }

  const line = cmView.state.doc.lineAt(pos);
  const hit = detectUrlAtOffset(line.text, pos - line.from);
  if (!hit) {
    if (cmView.contentDOM) cmView.contentDOM.style.cursor = '';
    if (hoveredUrlInfo.value && !isHoveringUrlCard) scheduleHideUrlPreview();
    return;
  }

  const docFrom = line.from + hit.fromOffset;
  const docTo = line.from + hit.toOffset;
  const startCoords = cmView.coordsAtPos(docFrom);
  const endCoords = cmView.coordsAtPos(docTo);
  if (!startCoords || !endCoords) {
    if (cmView.contentDOM) cmView.contentDOM.style.cursor = '';
    return;
  }

  const singleLine = Math.abs(startCoords.top - endCoords.top) < 8;
  const withinVertical = e.clientY >= startCoords.top - 4 && e.clientY <= endCoords.bottom + 4;
  const withinHorizontal = singleLine
    ? (e.clientX >= startCoords.left - 4 && e.clientX <= endCoords.right + 4)
    : (
        (e.clientY > startCoords.bottom + 2 || e.clientX >= startCoords.left - 4) &&
        (e.clientY < endCoords.top - 2 || e.clientX <= endCoords.right + 4)
      );
  if (!withinVertical || !withinHorizontal) {
    if (cmView.contentDOM) cmView.contentDOM.style.cursor = '';
    if (hoveredUrlInfo.value && !isHoveringUrlCard) scheduleHideUrlPreview();
    return;
  }

  cmView.contentDOM.style.cursor = 'pointer';
  clearUrlHoverTimer();

  if (
    hoveredUrlInfo.value &&
    hoveredUrlInfo.value.from === docFrom &&
    hoveredUrlInfo.value.to === docTo &&
    hoveredUrlInfo.value.url === hit.url
  ) {
    return;
  }

  if (hit.type === 'image') {
    urlImgStatus.value = 'loading';
    urlImgNaturalSize.value = { width: 0, height: 0 };
  }

  const cardWidth = hit.type === 'image' ? 284 : 300;
  const estimatedHeight = hit.type === 'image' ? 245 : 132;
  const placeBelow = startCoords.top < estimatedHeight + 24;
  const left = Math.max(12, Math.min(window.innerWidth - cardWidth - 16, startCoords.left));
  const top = placeBelow ? endCoords.bottom + 4 : startCoords.top - 4;

  hoveredUrlInfo.value = {
    url: hit.url,
    previewSrc: hit.type === 'image' ? getFastPreviewImageUrl(hit.url, 560) : hit.url,
    from: docFrom,
    to: docTo,
    type: hit.type,
    isDownloadableFile: hit.isDownloadableFile,
    filename: hit.filename,
    host: hit.host,
    top,
    left,
    placeBelow
  };
}

function onUrlImgLoad(e) {
  const img = e.target;
  urlImgStatus.value = 'loaded';
  urlImgNaturalSize.value = {
    width: img?.naturalWidth || 0,
    height: img?.naturalHeight || 0
  };
}

function onUrlImgError() {
  if (hoveredUrlInfo.value && hoveredUrlInfo.value.previewSrc !== hoveredUrlInfo.value.url) {
    hoveredUrlInfo.value = {
      ...hoveredUrlInfo.value,
      previewSrc: hoveredUrlInfo.value.url
    };
    return;
  }
  urlImgStatus.value = 'error';
}

function openHoveredUrl(url) {
  if (!url) return;
  soundEngine.playClick();
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function handleDownloadHoveredUrl(url, filename) {
  if (!url) return;
  soundEngine.playClick();
  try {
    const res = await downloadUrlResource(url, filename);
    emit('toast', res.method === 'anchor' ? '已在新标签页打开下载链接' : `已触发下载 ${res.filename}`);
  } catch (err) {
    logger.error('[NiceMD] Download URL failed:', err);
    emit('toast', '下载失败，可尝试新窗口打开');
  }
}

async function handleCopyHoveredUrl(url) {
  if (!url) return;
  try {
    await writeTextToClipboard(url);
    soundEngine.playClick();
    emit('toast', '已复制 URL 链接');
  } catch (err) {
    logger.error('[NiceMD] Copy URL failed:', err);
    emit('toast', '复制链接失败');
  }
}

function openUrlLightbox(url, name = '', explicitIndex = -1) {
  if (!url) return;
  soundEngine.playClick();
  const fastUrl = getFastPreviewImageUrl(url, 1200);
  const sameDisplayUrl = lightboxImageUrl.value === fastUrl;
  lightboxRawUrl.value = url;
  lightboxUseRaw.value = fastUrl === url;
  lightboxImageUrl.value = fastUrl;
  lightboxImageName.value = name || '图片预览';
  if (explicitIndex >= 0 && explicitIndex < editorImages.value.length) {
    lightboxActiveIndex.value = explicitIndex;
  } else {
    lightboxActiveIndex.value = editorImages.value.findIndex((it) => it.url === url);
  }
  lightboxTouchCtrl.reset();
  lightboxZoom.value = 1;
  lightboxPan.value = { x: 0, y: 0 };
  lightboxImgError.value = false;
  if (!sameDisplayUrl) {
    lightboxImgLoading.value = true;
  }
  hideUrlPreviewImmediately();
  nextTick(() => {
    if (lightboxImgRef.value?.complete && lightboxImgRef.value.naturalWidth > 0) {
      lightboxImgLoading.value = false;
      lightboxImgError.value = false;
    }
  });
}

function openFirstDocImageLightbox() {
  flushPendingCodeMirrorSync();
  const first = extractDocImages(editorText.value)[0];
  if (!first) return;
  openUrlLightbox(first.url, first.alt || '图片 1', 0);
}

function closeUrlLightbox() {
  cleanupLightboxPanListeners();
  lightboxTouchCtrl.reset();
  lightboxImageUrl.value = '';
  lightboxRawUrl.value = '';
  lightboxImageName.value = '';
  lightboxActiveIndex.value = -1;
  lightboxZoom.value = 1;
  lightboxPan.value = { x: 0, y: 0 };
  lightboxImgLoading.value = false;
  lightboxImgError.value = false;
  isLightboxPanning.value = false;
}

// 编辑区灯箱里左右切换文中的图：按正文出现顺序提取全部图片（含 =WxH 尺寸图片与 <img>），
// 仅在灯箱打开时惰性提取，避免编辑大文档时每次输入都全量正则扫描。
const editorImages = computed(() => {
  if (!lightboxImageUrl.value && !lightboxRawUrl.value) return [];
  return extractDocImages(editorText.value);
});

const lightboxImageIndex = computed(() => {
  if (!lightboxRawUrl.value) return -1;
  const idx = lightboxActiveIndex.value;
  if (idx >= 0 && idx < editorImages.value.length && editorImages.value[idx]?.url === lightboxRawUrl.value) {
    return idx;
  }
  return editorImages.value.findIndex((it) => it.url === lightboxRawUrl.value);
});
const canSwitchLightboxImage = computed(
  () => lightboxImageIndex.value >= 0 && editorImages.value.length > 1,
);

function scrollActiveLightboxThumbIntoView() {
  nextTick(() => {
    const container = lightboxThumbsRef.value;
    if (!container) return;
    const activeEl = container.querySelector('.editor-lightbox-thumb-btn.is-active');
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  });
}

function selectLightboxImageAt(idx) {
  const target = editorImages.value[idx];
  if (!target) return;
  openUrlLightbox(target.url, target.alt || `图片 ${idx + 1}`, idx);
  scrollActiveLightboxThumbIntoView();
}

function showPrevLightboxImage() {
  if (!canSwitchLightboxImage.value) return;
  const len = editorImages.value.length;
  const nextIdx = (lightboxImageIndex.value - 1 + len) % len;
  selectLightboxImageAt(nextIdx);
}

function showNextLightboxImage() {
  if (!canSwitchLightboxImage.value) return;
  const len = editorImages.value.length;
  const nextIdx = (lightboxImageIndex.value + 1) % len;
  selectLightboxImageAt(nextIdx);
}

// 手机双指捏合缩放 + 放大后单指拖移 + 未放大时左右滑动切图
const lightboxTouchCtrl = createLightboxTouchController({
  getZoom: () => lightboxZoom.value,
  getPan: () => lightboxPan.value,
  setZoom: (z) => { lightboxZoom.value = z; },
  setPan: (p) => { lightboxPan.value = p; },
  setInteracting: (active) => { isLightboxPanning.value = active; },
  onSwipePrev: showPrevLightboxImage,
  onSwipeNext: showNextLightboxImage,
  minZoom: 0.75,
  maxZoom: 5
});

function stepLightboxZoom(delta) {
  const next = Math.max(0.25, Math.min(5, Math.round((lightboxZoom.value + delta) * 100) / 100));
  lightboxZoom.value = next;
  if (next <= 1) {
    lightboxPan.value = { x: 0, y: 0 };
  }
}

function resetLightboxView() {
  lightboxZoom.value = 1;
  lightboxPan.value = { x: 0, y: 0 };
}

function toggleLightboxOriginal() {
  if (!lightboxRawUrl.value || !lightboxHasTransform.value) return;
  soundEngine.playClick();
  lightboxUseRaw.value = !lightboxUseRaw.value;
  lightboxImgLoading.value = true;
  lightboxImageUrl.value = lightboxUseRaw.value
    ? lightboxRawUrl.value
    : getFastPreviewImageUrl(lightboxRawUrl.value, 1200);
}

function handleLightboxWheel(e) {
  const step = e.deltaY < 0 ? 0.2 : -0.2;
  stepLightboxZoom(step);
}

function onLightboxImgLoad() {
  lightboxImgLoading.value = false;
  lightboxImgError.value = false;
}

function onLightboxImgError() {
  if (!lightboxUseRaw.value && lightboxRawUrl.value && lightboxImageUrl.value !== lightboxRawUrl.value) {
    lightboxUseRaw.value = true;
    lightboxImageUrl.value = lightboxRawUrl.value;
    return;
  }
  lightboxImgLoading.value = false;
  lightboxImgError.value = true;
  emit('toast', '大图加载失败，可点击新窗口打开');
}

function handleLightboxPanMove(e) {
  if (!isLightboxPanning.value) return;
  const dx = e.clientX - lightboxPanStart.x;
  const dy = e.clientY - lightboxPanStart.y;
  if (Math.hypot(dx, dy) > 4) {
    lightboxDidDrag = true;
  }
  lightboxPan.value = {
    x: lightboxPanOrigin.x + dx,
    y: lightboxPanOrigin.y + dy
  };
}

function cleanupLightboxPanListeners() {
  window.removeEventListener('pointermove', handleLightboxPanMove);
  window.removeEventListener('pointerup', handleLightboxPanEnd);
}

function handleLightboxPanEnd() {
  isLightboxPanning.value = false;
  cleanupLightboxPanListeners();
}

function startLightboxPan(e) {
  if (e.pointerType === 'touch') return;
  lightboxDidDrag = false;
  if (lightboxZoom.value <= 1) return;
  e.preventDefault();
  isLightboxPanning.value = true;
  lightboxPanStart = { x: e.clientX, y: e.clientY };
  lightboxPanOrigin = { ...lightboxPan.value };
  window.addEventListener('pointermove', handleLightboxPanMove);
  window.addEventListener('pointerup', handleLightboxPanEnd);
}

function handleLightboxImgClick() {
  if (lightboxTouchCtrl.shouldSuppressClick()) return;
  if (lightboxDidDrag) {
    lightboxDidDrag = false;
    return;
  }
  if (lightboxZoom.value < 1.75) {
    lightboxZoom.value = 2;
  } else {
    resetLightboxView();
  }
}

// ── In-place Image Cropping Engine Integration ──
const isCropperOpen = ref(false);
const cropTargetUrl = ref('');
const cropTargetName = ref('');

function handleStartCrop(url, name = '') {
  if (!url) return;
  soundEngine.playClick();
  cropTargetUrl.value = url;
  cropTargetName.value = name || '图片';
  isCropperOpen.value = true;
  hideUrlPreviewImmediately();
}

function handleStartCropFromLightbox() {
  const url = lightboxRawUrl.value || lightboxImageUrl.value;
  const name = lightboxImageName.value;
  closeUrlLightbox();
  handleStartCrop(url, name);
}

function handleCropperReplace({ originalUrl, newUrl, alt }) {
  replaceEditorText(originalUrl, newUrl);
  soundEngine.playChime();
  emit('toast', '已成功替换正文中的原图！');
}

function handleCropperInsert({ newUrl, markdownSnippet }) {
  insertTextAtCursor(markdownSnippet);
  soundEngine.playChime();
  emit('toast', '已将裁剪图片插入文档');
}

// ── undo / redo ──
function handleUndo() {
  soundEngine.playClick();
  if (cmView) {
    undo(cmView);
    cmView.focus();
    return;
  }
  if (textareaRef.value) {
    textareaRef.value.focus();
    document.execCommand('undo');
  }
}
function handleRedo() {
  soundEngine.playClick();
  if (cmView) {
    redo(cmView);
    cmView.focus();
    return;
  }
  if (textareaRef.value) {
    textareaRef.value.focus();
    document.execCommand('redo');
  }
}

// ── export dropdown ──
const showExportMenu = ref(false);

// ── find / replace ──
const showFindReplace = ref(false);
const findText = ref('');
const replaceText = ref('');
const showReplaceInput = ref(false);
const findCaseSensitive = ref(false);
const findMatchCount = ref(0);
const findCurrentIndex = ref(0);

const findMatches = computed(() => {
  if (!findText.value) return [];
  const text = cmView ? cmView.state.doc.toString() : (textareaRef.value?.value || editorText.value || '');
  const search = findText.value;
  if (!search) return [];
  const flags = findCaseSensitive.value ? 'g' : 'gi';
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let re;
  try {
    re = new RegExp(escaped, flags);
  } catch {
    return [];
  }
  const matches = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    matches.push({ start: m.index, end: m.index + search.length });
    if (matches.length > 999) break;
  }
  return matches;
});

function updateFindStats() {
  findMatchCount.value = findMatches.value.length;
  if (findMatchCount.value === 0) {
    findCurrentIndex.value = 0;
    return;
  }
  let pos = 0;
  if (cmView) {
    pos = cmView.state.selection.main.from;
  } else if (textareaRef.value) {
    pos = textareaRef.value.selectionStart || 0;
  }
  let idx = findMatches.value.findIndex(m => m.start >= pos);
  if (idx === -1) idx = 0;
  findCurrentIndex.value = idx + 1;
}

function openFindReplace() {
  soundEngine.playClick();
  showFindReplace.value = !showFindReplace.value;
  if (showFindReplace.value) {
    findText.value = '';
    replaceText.value = '';
    showReplaceInput.value = false;
    findCaseSensitive.value = false;
    nextTick(() => findInputRef.value?.focus());
  }
}

function doFind(forward = true) {
  if (!findText.value) return;
  const matches = findMatches.value;
  if (matches.length === 0) {
    findMatchCount.value = 0;
    findCurrentIndex.value = 0;
    return;
  }

  let currentPos = -1;
  if (cmView) {
    currentPos = cmView.state.selection.main.from;
  } else if (textareaRef.value) {
    currentPos = textareaRef.value.selectionStart || 0;
  }

  let idx;
  if (forward) {
    idx = matches.findIndex(m => m.start > currentPos);
    if (idx === -1) idx = 0; // wrap around
  } else {
    const reversed = [...matches].reverse();
    idx = reversed.findIndex(m => m.start < currentPos);
    if (idx === -1) idx = 0; // wrap around
    const target = reversed[idx];
    idx = matches.indexOf(target);
  }

  const m = matches[idx];
  findCurrentIndex.value = idx + 1;
  findMatchCount.value = matches.length;

  if (cmView) {
    cmView.dispatch({
      selection: { anchor: m.start, head: m.end },
      scrollIntoView: true
    });
    setTimeout(() => {
      if (!cmView) return;
      const coords = cmView.coordsAtPos(m.start);
      const scrollEl = cmView.scrollDOM || cmContainerRef.value?.querySelector('.cm-scroller');
      if (coords && scrollEl) {
        const scrollRect = scrollEl.getBoundingClientRect();
        if (coords.top < scrollRect.top || coords.bottom > scrollRect.bottom) {
          const delta = coords.top - scrollRect.top - (scrollRect.height / 3);
          scrollEl.scrollTop += delta;
        }
      }
    }, 20);
    cmView.focus();
  } else if (textareaRef.value) {
    const ta = textareaRef.value;
    ta.setSelectionRange(m.start, m.end);
    ta.focus();
    const lineIdx = ta.value.substring(0, m.start).split('\n').length - 1;
    const lineH = 24;
    const targetScroll = lineIdx * lineH - ta.clientHeight / 2;
    ta.scrollTop = Math.max(0, targetScroll);
  }
}

function doFindPrev() { doFind(false); }
function doFindNext() { doFind(true); }

function doReplace() {
  if (!findText.value) return;
  if (cmView) {
    const sel = cmView.state.selection.main;
    const currentSelectedText = cmView.state.doc.sliceString(sel.from, sel.to);
    const flags = findCaseSensitive.value ? '' : 'i';
    const escaped = findText.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('^' + escaped + '$', flags).test(currentSelectedText)) {
      cmView.dispatch({
        changes: { from: sel.from, to: sel.to, insert: replaceText.value },
        selection: { anchor: sel.from, head: sel.from + replaceText.value.length },
        scrollIntoView: true
      });
      editorText.value = cmView.state.doc.toString();
      emit('update:modelValue', editorText.value);
    }
  } else if (textareaRef.value) {
    const ta = textareaRef.value;
    const start = ta.selectionStart;
    const sel = ta.value.substring(start, ta.selectionEnd);
    const flags = findCaseSensitive.value ? '' : 'i';
    const escaped = findText.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('^' + escaped + '$', flags).test(sel)) {
      document.execCommand('insertText', false, replaceText.value);
      editorText.value = ta.value;
      emit('update:modelValue', ta.value);
    }
  }
  nextTick(() => {
    updateFindStats();
    doFindNext();
  });
}

function doReplaceAll() {
  if (!findText.value) return;
  const search = findText.value;
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const flags = findCaseSensitive.value ? 'g' : 'gi';

  if (cmView) {
    const docStr = cmView.state.doc.toString();
    const newDocStr = docStr.replace(new RegExp(escaped, flags), replaceText.value);
    cmView.dispatch({
      changes: { from: 0, to: docStr.length, insert: newDocStr }
    });
    editorText.value = newDocStr;
    emit('update:modelValue', newDocStr);
    updateFindStats();
  } else if (textareaRef.value) {
    const ta = textareaRef.value;
    const before = ta.value;
    ta.value = before.replace(new RegExp(escaped, flags), replaceText.value);
    editorText.value = ta.value;
    emit('update:modelValue', ta.value);
    updateFindStats();
  }
}

function closeFindReplace() {
  showFindReplace.value = false;
  findText.value = '';
  replaceText.value = '';
  showReplaceInput.value = false;
}

function onFindKeydown(e) {
  if (e.key === 'Escape') {
    closeFindReplace();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (e.shiftKey) doFindPrev();
    else doFindNext();
  }
}

function onFindInput() {
  updateFindStats();
  if (findText.value) {
    doFind(true);
  }
}

const findInputRef = ref(null);

// Watch findText changes to update stats
watch(findText, () => {
  if (showFindReplace.value) updateFindStats();
});
watch(findCaseSensitive, () => {
  if (showFindReplace.value) updateFindStats();
});

// ── Unified Image Insertion Engine (OSS auto-detection & Direct Upload) ──
function insertTextAtCursor(text) {
  const insertion = '\n' + text + '\n';
  if (cmView) {
    const range = cmView.state.selection.main;
    const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
    cmView.dispatch({
      changes: { from: range.from, to: range.to, insert: insertion },
      selection: { anchor: range.from + insertion.length }
    });
    cmView.focus();
    preserveEditorScroll(prevScrollTop);
  } else if (textareaRef.value) {
    const ta = textareaRef.value;
    const prevScrollTop = ta.scrollTop;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    ta.setRangeText(insertion, start, end, 'end');
    editorText.value = ta.value;
    emit('update:modelValue', ta.value);
    preserveEditorScroll(prevScrollTop);
  } else {
    editorText.value += insertion;
    emit('update:modelValue', editorText.value);
  }
}

function replaceEditorText(target, replacement) {
  if (cmView) {
    const docStr = cmView.state.doc.toString();
    const idx = docStr.indexOf(target);
    if (idx !== -1) {
      const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
      cmView.dispatch({
        changes: { from: idx, to: idx + target.length, insert: replacement }
      });
      preserveEditorScroll(prevScrollTop);
    }
  } else if (textareaRef.value) {
    const ta = textareaRef.value;
    const prevScrollTop = ta.scrollTop;
    ta.value = ta.value.replace(target, replacement);
    editorText.value = ta.value;
    emit('update:modelValue', ta.value);
    preserveEditorScroll(prevScrollTop);
  } else {
    editorText.value = editorText.value.replace(target, replacement);
    emit('update:modelValue', editorText.value);
  }
}

// FileReader 包一层 Promise：多图要按选中的顺序一张一张插，
// processImageInsertion 必须真正等到插入完成再返回，
// 不能只靠 reader.onload 回调（那样 await 回来时图还没插进去，
// 几张图的插入顺序就乱了）。
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(ev.target.result);
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

// 上传占位符的唯一序号：同名图片在同一毫秒上传时，
// Date.now() 会撞车，replaceEditorText 只换第一个匹配到的，
// 会换错地方。
let imageUploadSeq = 0;

async function processImageInsertion(file) {
  if (!file || !file.type?.startsWith('image/')) return;
  const alt = file.name ? file.name.replace(/\.[^.]+$/, '') : 'image';

  // 1. If a local folder session is active (and no cloud OSS is explicitly enabled),
  // archive the binary image to ./assets/<clean-name>.<ext> with a clean relative link.
  if (hasActiveLocalFolderSession() && !isStorageEnabled()) {
    const folderCfg = getLocalFolderConfig();
    const asset = buildLocalImageAssetPath(
      props.localDocDir || '',
      file.name || `${alt}.png`,
      file.type,
      new Set(),
      folderCfg.assetsDir || ''
    );
    const saved = await writeLocalAssetFile(asset.relativePath, file, asset.externalDir);
    if (saved.success) {
      insertTextAtCursor(`![${alt}](${asset.markdownPath})`);
      soundEngine.playClick();
      emit('toast', asset.externalDir ? `已保存至本地图床目录` : `已归档至 ${asset.markdownPath}`);
      return;
    }
  }

  // 2. Auto-detect if OSS cloud storage is configured
  if (isStorageEnabled()) {
    const placeholder = `![⏳ 正在上传云端图片 (${alt})...](upload-${Date.now()}-${++imageUploadSeq})`;
    insertTextAtCursor(placeholder);

    try {
      // Direct upload to OSS
      const url = await uploadToOSS(file);
      replaceEditorText(placeholder, `![${alt}](${url})`);
      soundEngine.playChime();
    } catch (err) {
      logger.error('[OSS Upload Failed]', err);
      // Fallback: convert to base64 so user's image is not lost
      const dataUrl = await readFileAsDataURL(file);
      replaceEditorText(placeholder, `![${alt}](${dataUrl})`);
      // 图床上传失败：用 toast 把原因说清楚，再自动转本地插入，不静默失败。
      emit('toast', `图床上传失败（${err.message}），已转为本地图片插入`);
    }
  } else {
    // 3. No local folder & no OSS -> Convert to base64 data URL
    const dataUrl = await readFileAsDataURL(file);
    insertTextAtCursor(`![${alt}](${dataUrl})`);
    soundEngine.playClick();
    emit('toast', '已插入本地图片');
  }
}

/* ── 隐藏 file input（iOS Safari 修复）──
   iOS Safari 会忽略未挂载到文档的 input 上的程序化 click()：点“上传图片”
   后选图框根本打不开，且没有任何报错。必须先把 input 挂到 body（视觉隐藏，
   不拦截点按），在用户手势里同步 click()，选完/取消后移除。 */
function openHiddenFileInput(accept, onPick, multiple = false) {
  document.querySelectorAll('.nx-hidden-file-input').forEach((el) => el.remove());
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = multiple;
  input.className = 'nx-hidden-file-input';
  input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  input.onchange = (e) => {
    const files = e.target.files;
    input.remove();
    onPick(files?.length ? files : null);
  };
  input.oncancel = () => input.remove();
  document.body.appendChild(input);
  input.click();
}

// ── Toolbar image upload button ──
// 多选：input 上加了 multiple（iOS 相册也支持一次选多张），
// 选中的图按顺序一张一张插；一张坏了不影响后面的。
function handleImageUpload() {
  openHiddenFileInput('image/*', async (files) => {
    if (!files?.length) return;
    soundEngine.playClick();
    for (const file of files) {
      try {
        await processImageInsertion(file);
      } catch (err) {
        logger.error('[Image Insert Failed]', err);
        emit('toast', `图片 ${file.name || ''} 插入失败`);
      }
    }
  }, true);
}

// ── Clipboard Paste Event Handler ──
function handleEditorPaste(e) {
  const clipboardData = e?.clipboardData;
  if (!clipboardData) return false;

  const payload = resolveClipboardPastePayload(clipboardData, htmlToMarkdown);
  if (payload.kind === 'image') {
    e.preventDefault();
    void processImageInsertion(payload.file).catch((err) => {
      logger.error('[NiceMD] Paste image insertion failed:', err);
      emit('toast', '图片粘贴失败，请重试');
    });
    return true;
  }

  if (payload.kind === 'text') {
    const pastedText = payload.text;
    if (cmView) {
      const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
      try {
        const changeSpec = cmView.state.changeByRange((range) => ({
          changes: { from: range.from, to: range.to, insert: pastedText },
          range: EditorSelection.cursor(range.from + pastedText.length)
        }));
        cmView.dispatch({
          ...changeSpec,
          userEvent: 'input.paste'
        });
        e.preventDefault();
        preserveEditorScroll(prevScrollTop);
        return true;
      } catch (err) {
        logger.error('[NiceMD] Custom CodeMirror paste failed, falling back to native paste:', err);
        return false;
      }
    }
    if (textareaRef.value) {
      const ta = textareaRef.value;
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? start;
      const prevScrollTop = ta.scrollTop;
      ta.setRangeText(pastedText, start, end, 'end');
      editorText.value = ta.value;
      emit('update:modelValue', ta.value);
      e.preventDefault();
      preserveEditorScroll(prevScrollTop);
      return true;
    }
  }

  return false;
}

// ── Drag & Drop Event Handler ──
async function handleEditorDrop(e) {
  const dataTransfer = e.dataTransfer;
  if (!dataTransfer) return;

  const files = dataTransfer.files;
  if (files && files.length > 0) {
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        e.preventDefault();
        await processImageInsertion(file);
        return;
      }
    }
  }
}

function scrollToTop() {
  soundEngine.playClick();
  if (cmView && cmView.scrollDOM) {
    cmView.scrollDOM.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (textareaRef.value) {
    textareaRef.value.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (lineGutterRef.value) {
    lineGutterRef.value.scrollTo({ top: 0, behavior: 'smooth' });
  }
  emit('focusActive', 'editor');
  emit('scroll', 0);
}

function scrollToBottom() {
  soundEngine.playClick();
  if (cmView && cmView.scrollDOM) {
    cmView.scrollDOM.scrollTo({ top: cmView.scrollDOM.scrollHeight, behavior: 'smooth' });
  }
  if (textareaRef.value) {
    textareaRef.value.scrollTo({ top: textareaRef.value.scrollHeight, behavior: 'smooth' });
  }
  if (lineGutterRef.value) {
    lineGutterRef.value.scrollTo({ top: lineGutterRef.value.scrollHeight, behavior: 'smooth' });
  }
  emit('focusActive', 'editor');
  emit('scroll', 1);
}

const clearContent = async () => {
  const ok = await showConfirm({
    title: '清空编辑器',
    message: '确定要清空当前文档的全部内容吗？',
    confirmText: '清空',
    danger: true
  });
  if (ok) {
    if (pendingDocSyncTimer) {
      clearTimeout(pendingDocSyncTimer);
      pendingDocSyncTimer = null;
    }
    hasPendingDocSync = false;
    editorText.value = '';
    emit('update:modelValue', '');
    soundEngine.playClick('backspace');
  }
};

// Compute line numbers (only needed in plain-textarea fallback mode)
const lineNumbers = computed(() => {
  if (isSyntaxHighlightActive.value) return [];
  const lines = editorText.value.split('\n').length;
  return Array.from({ length: Math.max(lines, 1) }, (_, i) => i + 1);
});

const displayStats = ref(computeDocStats(editorText.value));
let statsTimer = null;
let statsIdleId = null;

function cancelScheduledStatsUpdate() {
  if (statsTimer) {
    clearTimeout(statsTimer);
    statsTimer = null;
  }
  if (statsIdleId !== null && typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(statsIdleId);
    statsIdleId = null;
  }
}

function scheduleStatsUpdate(immediate = false) {
  cancelScheduledStatsUpdate();
  if (immediate) {
    displayStats.value = computeDocStats(editorText.value);
    return;
  }
  const text = editorText.value || '';
  const delay = computeAdaptiveStatsDelayMs(text.length);
  statsTimer = setTimeout(() => {
    statsTimer = null;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      statsIdleId = window.requestIdleCallback(() => {
        statsIdleId = null;
        displayStats.value = computeDocStats(editorText.value);
      }, { timeout: 1000 });
    } else {
      displayStats.value = computeDocStats(editorText.value);
    }
  }, delay);
}

watch(editorText, () => {
  scheduleStatsUpdate(false);
});
watch(() => props.docId, () => {
  scheduleStatsUpdate(true);
});

// Handle Drag & Drop
const onDragOver = (e) => {
  e.preventDefault();
  isDragOver.value = true;
};

const onDragLeave = () => {
  isDragOver.value = false;
};

const onDrop = async (e) => {
  e.preventDefault();
  isDragOver.value = false;
  
  const files = e.dataTransfer.files;
  if (files.length > 0) {
    await processFile(files[0]);
  }
};

// Handle File Input Selection
const triggerFileInput = (accept = '.md,.markdown,.txt,.docx,.doc,.html,.htm') => {
  openHiddenFileInput(accept, async (files) => {
    if (files?.length > 0) {
      await processFile(files[0]);
    }
  });
};

// Process File (Word, TXT, MD, HTML)
const processFile = async (file) => {
  const extension = file.name.split('.').pop().toLowerCase();
  
  // Satisfying drop animation & chime
  jiggleActive.value = true;
  soundEngine.playChime();
  setTimeout(() => {
    jiggleActive.value = false;
  }, 800);

  try {
    if (extension === 'docx' || extension === 'doc') {
      // Word .docx / .doc import using mammoth browser bundle + JSZip fallback
      const arrayBuffer = await file.arrayBuffer();
      const mammothMod = await import('mammoth/mammoth.browser.js');
      const m = mammothMod.default || mammothMod;

      let markdown = '';
      
      // 1. Try convertToMarkdown
      if (typeof m?.convertToMarkdown === 'function') {
        try {
          const res = await m.convertToMarkdown({ arrayBuffer });
          if (res && res.value && res.value.trim()) {
            markdown = res.value.trim();
          }
        } catch (e) {
          logger.warn('[NiceMD] mammoth convertToMarkdown error:', e);
        }
      }

      // 2. Try convertToHtml -> htmlToMarkdown
      if (!markdown && typeof m?.convertToHtml === 'function') {
        try {
          const res = await m.convertToHtml({ arrayBuffer });
          if (res && res.value && res.value.trim()) {
            markdown = htmlToMarkdown(res.value);
          }
        } catch (e) {
          logger.warn('[NiceMD] mammoth convertToHtml error:', e);
        }
      }

      // 3. Try extractRawText
      if (!markdown && typeof m?.extractRawText === 'function') {
        try {
          const res = await m.extractRawText({ arrayBuffer });
          if (res && res.value && res.value.trim()) {
            markdown = res.value.trim();
          }
        } catch (e) {
          logger.warn('[NiceMD] mammoth extractRawText error:', e);
        }
      }

      if (!markdown) {
        throw new Error('无法从 Word 文件解析文本内容。');
      }

      emit('import', { content: markdown, type: 'md', filename: file.name });
    } else if (extension === 'html' || extension === 'htm') {
      // HTML import -> convert to Markdown
      const text = await file.text();
      const markdown = htmlToMarkdown(text);
      emit('import', { content: markdown, type: 'md', filename: file.name });
    } else {
      // Markdown (.md, .markdown) or TXT (.txt) import
      const text = await file.text();
      emit('import', { content: text, type: 'md', filename: file.name });
    }
  } catch (err) {
    logger.error('[NiceMD] Process file failed:', err);
    if (extension === 'docx' || extension === 'doc') {
      alert(`导入失败: ${err.message || '格式解析异常'}`);
    } else {
      try {
        const text = await file.text();
        emit('import', { content: text, type: 'md', filename: file.name });
      } catch (fallbackErr) {
        logger.error('[NiceMD] Fallback text read failed:', fallbackErr);
      }
    }
  }
};

// Synchronized scrolling
const textareaRef = ref(null);
const lineGutterRef = ref(null);

const handleScroll = () => {
  if (textareaRef.value) {
    if (lineGutterRef.value) {
      lineGutterRef.value.scrollTop = textareaRef.value.scrollTop;
    }
    if (props.syncScrollEnabled && props.activePane === 'editor') {
      const scrollHeight = textareaRef.value.scrollHeight - textareaRef.value.clientHeight;
      if (scrollHeight > 0) {
        const percentage = textareaRef.value.scrollTop / scrollHeight;
        emit('scroll', percentage);
      }
    }
  }
};

let isProgrammaticEditorScroll = false;

watch(() => props.scrollPercentage, (percentage) => {
  if (!props.syncScrollEnabled || props.activePane === 'editor') return;
  if (cmView?.scrollDOM) {
    const maxScroll = cmView.scrollDOM.scrollHeight - cmView.scrollDOM.clientHeight;
    if (maxScroll > 0) {
      isProgrammaticEditorScroll = true;
      cmView.scrollDOM.scrollTop = percentage * maxScroll;
      requestAnimationFrame(() => {
        isProgrammaticEditorScroll = false;
      });
    }
    return;
  }
  if (textareaRef.value) {
    const maxScroll = textareaRef.value.scrollHeight - textareaRef.value.clientHeight;
    textareaRef.value.scrollTop = percentage * maxScroll;
    if (lineGutterRef.value) {
      lineGutterRef.value.scrollTop = textareaRef.value.scrollTop;
    }
  }
});

// ── CodeMirror 6 Markdown Syntax Highlighting ──
const isSyntaxHighlightActive = ref(true);
const cmContainerRef = ref(null);
let cmView = null;
let isUpdatingFromCodeMirror = false;

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--cm-md-heading, #245b9e)', fontWeight: '700' },
  { tag: [tags.heading1, tags.heading2], color: 'var(--cm-md-heading-lg, #174b83)', fontWeight: '700' },
  { tag: tags.strong, color: 'var(--cm-md-strong, #172b4d)', fontWeight: '700' },
  { tag: tags.emphasis, color: 'var(--cm-md-emphasis, #7654a6)', fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--cm-md-strike, #718096)' },
  { tag: tags.link, color: 'var(--cm-md-link, #167a72)', textDecoration: 'underline' },
  { tag: tags.url, color: 'var(--cm-md-url, #28836f)' },
  { tag: tags.quote, color: 'var(--cm-md-quote, #697b91)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--cm-md-list, #b06a28)', fontWeight: '600' },
  { tag: tags.monospace, color: 'var(--cm-md-mono, #a04424)', fontFamily: "'JetBrains Mono', Consolas, Monaco, monospace" },
  { tag: tags.processingInstruction, color: 'var(--cm-md-meta, #8a98aa)' },
  { tag: tags.meta, color: 'var(--cm-md-meta, #8a98aa)' }
]);

const editorStateCache = createLruCache(24);
let cachedCmExtensionsKey = '';
const setZhuqueDecorationsEffect = StateEffect.define();

const zhuqueDecorationsField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setZhuqueDecorationsEffect)) {
        next = effect.value;
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field)
});

function buildZhuqueDecorationSet(docLength, segments = [], activeSegmentId = '') {
  if (!Array.isArray(segments) || segments.length === 0 || docLength <= 0) {
    return Decoration.none;
  }
  const normalized = segments
    .map((seg) => {
      const from = Math.max(0, Math.min(docLength, Number(seg?.from ?? 0)));
      const to = Math.max(0, Math.min(docLength, Number(seg?.to ?? 0)));
      return {
        id: seg?.id || '',
        from,
        to,
        category: seg?.category || 'human'
      };
    })
    .filter((seg) => seg.to > seg.from)
    .sort((a, b) => (a.from !== b.from ? a.from - b.from : a.to - b.to));

  const builder = new RangeSetBuilder();
  let lastTo = 0;
  for (const seg of normalized) {
    const start = Math.max(seg.from, lastTo);
    if (seg.to <= start) continue;
    const cls =
      seg.category === 'ai'
        ? 'cm-zhuque-ai'
        : seg.category === 'suspected'
          ? 'cm-zhuque-suspected'
          : 'cm-zhuque-human';
    const activeCls = activeSegmentId && seg.id === activeSegmentId ? ' cm-zhuque-active' : '';
    builder.add(start, seg.to, Decoration.mark({ class: `${cls}${activeCls}` }));
    lastTo = seg.to;
  }
  return builder.finish();
}

const zhuqueHighlights = ref([]);
const zhuqueActiveSegmentId = ref('');
const minimapScrollTop = ref(0);
const minimapScrollHeight = ref(0);
const minimapClientHeight = ref(0);
const showEditorMinimap = computed(() => {
  if (props.previewVisible) return false;
  return Boolean(editorText.value && editorText.value.trim().length > 0);
});
let minimapScrollRaf = 0;
let minimapResizeObserver = null;

watch(showEditorMinimap, (visible) => {
  if (visible) {
    nextTick(() => {
      scheduleMinimapMetricsSync();
    });
  }
});

function getActiveScrollContainer() {
  if (isSyntaxHighlightActive.value && cmView?.scrollDOM) {
    return cmView.scrollDOM;
  }
  return textareaRef.value || null;
}

function syncMinimapScrollMetrics() {
  minimapScrollRaf = 0;
  const el = getActiveScrollContainer();
  if (!el) return;
  minimapScrollTop.value = el.scrollTop || 0;
  minimapScrollHeight.value = el.scrollHeight || 0;
  minimapClientHeight.value = el.clientHeight || 0;
}

function scheduleMinimapMetricsSync() {
  if (minimapScrollRaf) return;
  minimapScrollRaf = window.requestAnimationFrame(syncMinimapScrollMetrics);
}

function observeActiveScrollContainer() {
  minimapResizeObserver?.disconnect();
  minimapResizeObserver = null;
  if (typeof ResizeObserver === 'undefined') return;
  const el = getActiveScrollContainer();
  if (!el) return;
  minimapResizeObserver = new ResizeObserver(() => {
    scheduleMinimapMetricsSync();
  });
  minimapResizeObserver.observe(el);
  if (isSyntaxHighlightActive.value && cmView?.contentDOM) {
    minimapResizeObserver.observe(cmView.contentDOM);
  }
  scheduleMinimapMetricsSync();
}

function handleMinimapScrollTo(nextScrollTop) {
  const el = getActiveScrollContainer();
  if (!el) return;
  const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
  const clamped = Math.max(0, Math.min(maxScroll, Number(nextScrollTop || 0)));
  el.scrollTop = clamped;
  minimapScrollTop.value = clamped;
  if (!isSyntaxHighlightActive.value && lineGutterRef.value) {
    lineGutterRef.value.scrollTop = clamped;
  }
  emit('focusActive', 'editor');
}

function handleMinimapScrollDelta(deltaY) {
  const el = getActiveScrollContainer();
  if (!el) return;
  handleMinimapScrollTo((el.scrollTop || 0) + Number(deltaY || 0));
}

function handleMinimapSelectHighlight(payload) {
  if (!payload) return;
  emit('select-zhuque-segment', payload);
}

function setZhuqueHighlights(segments = [], activeSegmentId = '') {
  zhuqueHighlights.value = Array.isArray(segments) ? segments : [];
  zhuqueActiveSegmentId.value = activeSegmentId || '';
  if (!cmView) return;
  const deco = buildZhuqueDecorationSet(cmView.state.doc.length, zhuqueHighlights.value, zhuqueActiveSegmentId.value);
  cmView.dispatch({
    effects: setZhuqueDecorationsEffect.of(deco)
  });
}

function clearZhuqueHighlights() {
  zhuqueHighlights.value = [];
  zhuqueActiveSegmentId.value = '';
  if (!cmView) return;
  cmView.dispatch({
    effects: setZhuqueDecorationsEffect.of(Decoration.none)
  });
}

function focusZhuqueSegment(from, to) {
  if (!cmView) return;
  const docLen = cmView.state.doc.length;
  const safeFrom = Math.max(0, Math.min(docLen, Number(from ?? 0)));
  // Collapse caret at segment start instead of selecting the entire multi-line range
  // so CodeMirror's selection rectangle never paints over blank lines or collides with AI highlight colors.
  cmView.dispatch({
    selection: EditorSelection.cursor(safeFrom),
    effects: EditorView.scrollIntoView(safeFrom, { y: 'center' })
  });
  cmView.focus();
  scheduleMinimapMetricsSync();
}

let cachedCmExtensions = null;

function buildCmExtensions() {
  const cacheKey = [
    showLineNumbers.value ? '1' : '0',
    effectiveEditorFontSize.value,
    editorFontFamily.value,
    editorLineHeightRatio.value,
    editorLetterSpacing.value,
    editorFontFeatureSettings.value
  ].join('|');
  if (cachedCmExtensions && cachedCmExtensionsKey === cacheKey) {
    return cachedCmExtensions;
  }

  const lineHeightRatio = parseFloat(editorLineHeightRatio.value || '1.72') || 1.72;
  const editorLineHeight = Math.round(parseEditorFontSizeNumber(effectiveEditorFontSize.value) * lineHeightRatio);

  const customMarkdownTheme = EditorView.theme({
    "&": {
      height: "100%",
      fontSize: effectiveEditorFontSize.value,
      fontFamily: editorFontFamily.value,
      letterSpacing: editorLetterSpacing.value,
      fontFeatureSettings: editorFontFeatureSettings.value,
      backgroundColor: "transparent",
      color: "var(--text-main)",
      caretColor: "var(--accent-color)"
    },
    ".cm-scroller": {
      fontFamily: "inherit",
      letterSpacing: "inherit",
      fontFeatureSettings: "inherit"
    },
    ".cm-content": {
      padding: "28px 0 48px",
      lineHeight: editorLineHeightRatio.value,
      fontFamily: "inherit",
      letterSpacing: "inherit",
      fontFeatureSettings: "inherit",
      caretColor: "var(--accent-color)"
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--accent-color)"
    },
    ".cm-gutters": {
      display: showLineNumbers.value ? "flex" : "none",
      backgroundColor: "transparent",
      borderRight: "1px solid rgba(15, 23, 42, 0.065)",
      color: "var(--text-muted, #94a3b8)",
      minWidth: "48px",
      paddingLeft: "8px",
      paddingRight: "6px"
    },
    ".cm-lineNumbers": {
      minWidth: "36px"
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 4px",
      minWidth: "34px",
      textAlign: "center",
      fontSize: "11px",
      fontFamily: "'JetBrains Mono', Consolas, monospace",
      color: "#B6C0CE",
      opacity: "0.85",
      lineHeight: `${editorLineHeight}px`,
      boxSizing: "border-box"
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "#475569",
      opacity: "1 !important",
      fontWeight: "600"
    },
    ".cm-activeLine": {
      backgroundColor: "transparent"
    },
    ".cm-placeholder": {
      color: "var(--text-muted, #64748b)",
      opacity: "0.72",
      fontFamily: "inherit",
      fontStyle: "normal"
    },
    ".cm-line": {
      padding: "0 24px",
      lineHeight: editorLineHeightRatio.value
    },
    /* Warm Yellow-Orange Search & Selection Match Highlighting */
    ".cm-selectionMatch": {
      backgroundColor: "rgba(245, 158, 11, 0.35) !important",
      borderRadius: "2px",
      outline: "1px solid rgba(245, 158, 11, 0.6)"
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(251, 191, 36, 0.45) !important",
      borderRadius: "2px",
      outline: "1px solid rgba(245, 158, 11, 0.55)"
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "#f59e0b !important",
      color: "#1c1917 !important",
      fontWeight: "700",
      borderRadius: "2px",
      outline: "2px solid #d97706"
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": {
      backgroundColor: "rgba(59, 130, 246, 0.18) !important"
    }
  });

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      if (hoveredUrlInfo.value) {
        hideUrlPreviewImmediately();
      }
      const docLen = update.state.doc.length;
      syncSelectionMatchExtension(docLen);
      scheduleCodeMirrorModelSync(docLen);
    }
    if (showEditorMinimap.value && (update.docChanged || update.geometryChanged || update.viewportChanged)) {
      scheduleMinimapMetricsSync();
    }
  });

  cachedCmExtensions = [
    ...(showLineNumbers.value ? [cmLineNumbers(), highlightActiveLineGutter()] : []),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    syntaxHighlighting(markdownHighlightStyle),
    bracketMatching(),
    closeBrackets(),
    autocompletion(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    selectionMatchCompartment.of(highlightSelectionMatches()),
    cmPlaceholder("从这里开始写作… 支持 Markdown，也可以直接粘贴或拖入文件。"),
    markdown(),
    EditorView.lineWrapping,
    zhuqueDecorationsField,
    customMarkdownTheme,
    EditorView.domEventHandlers({
      focus: () => {
        emit('focusActive', 'editor');
        emit('editor-click');
      },
      blur: () => {
        flushPendingCodeMirrorSync();
      },
      mousedown: () => {
        if (hoveredUrlInfo.value) {
          hideUrlPreviewImmediately();
        }
      },
      mousemove: (e) => {
        handleEditorMouseMove(e);
      },
      mouseleave: () => {
        scheduleHideUrlPreview();
      },
      click: (e) => {
        emit('focusActive', 'editor');
        emit('editor-click');
        if (cmView && cmView.state.selection.main.empty) {
          closeFloatBarAll();
        }
      },
      mouseup: (e) => {
        setTimeout(() => {
          onTextSelect(e);
        }, 10);
      },
      keyup: (e) => {
        onTextSelect(e);
      },
      contextmenu: (e) => {
        onContextMenu(e);
        return true;
      },
      paste: (e) => {
        return handleEditorPaste(e);
      },
      drop: (e) => {
        handleEditorDrop(e);
      }
    }),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...completionKeymap,
      indentWithTab
    ]),
    updateListener
  ];
  cachedCmExtensionsKey = cacheKey;
  return cachedCmExtensions;
}

const selectionMatchCompartment = new Compartment();
let activeSelectionMatchEnabled = true;
let pendingDocSyncTimer = null;
let hasPendingDocSync = false;

function syncSelectionMatchExtension(docLength, force = false) {
  if (!cmView) return;
  const shouldEnable = shouldEnableSelectionMatchHighlight(docLength);
  if (!force && shouldEnable === activeSelectionMatchEnabled) return;
  activeSelectionMatchEnabled = shouldEnable;
  cmView.dispatch({
    effects: selectionMatchCompartment.reconfigure(shouldEnable ? highlightSelectionMatches() : [])
  });
}

function flushPendingCodeMirrorSync() {
  if (pendingDocSyncTimer) {
    clearTimeout(pendingDocSyncTimer);
    pendingDocSyncTimer = null;
  }
  if (!hasPendingDocSync || !cmView) {
    hasPendingDocSync = false;
    return;
  }
  hasPendingDocSync = false;
  const text = cmView.state.doc.toString();
  isUpdatingFromCodeMirror = true;
  editorText.value = text;
  emit('update:modelValue', text);
  isUpdatingFromCodeMirror = false;
}

function scheduleCodeMirrorModelSync(docLength) {
  const delay = computeAdaptiveModelSyncMs(docLength);
  if (delay <= 0) {
    if (pendingDocSyncTimer) {
      clearTimeout(pendingDocSyncTimer);
      pendingDocSyncTimer = null;
    }
    hasPendingDocSync = true;
    flushPendingCodeMirrorSync();
    return;
  }
  hasPendingDocSync = true;
  if (pendingDocSyncTimer) {
    clearTimeout(pendingDocSyncTimer);
  }
  pendingDocSyncTimer = setTimeout(() => {
    pendingDocSyncTimer = null;
    flushPendingCodeMirrorSync();
  }, delay);
}

function initCodeMirror() {
  if (!cmContainerRef.value || cmView) return;

  const initialDoc = editorText.value || '';
  const cached = props.docId ? editorStateCache.get(props.docId) : null;
  const cacheHit = Boolean(cached && (cached.rawText !== undefined ? cached.rawText === initialDoc : cached.state.doc.toString() === initialDoc));
  const initialState = cacheHit
    ? cached.state
    : EditorState.create({ doc: initialDoc, extensions: buildCmExtensions() });

  cmView = new EditorView({
    state: initialState,
    parent: cmContainerRef.value
  });
  syncSelectionMatchExtension(cmView.state.doc.length, true);

  if (cacheHit && cached.scrollTop > 0 && cmView.scrollDOM) {
    requestAnimationFrame(() => {
      if (!cmView?.scrollDOM) return;
      isProgrammaticEditorScroll = true;
      cmView.scrollDOM.scrollTop = cached.scrollTop;
      requestAnimationFrame(() => {
        isProgrammaticEditorScroll = false;
      });
    });
  }

  // Handle CodeMirror scroll for sync preview & minimap
  if (cmView && cmView.scrollDOM) {
    cmView.scrollDOM.addEventListener('scroll', () => {
      if (hoveredUrlInfo.value) {
        hideUrlPreviewImmediately();
      }
      if (showEditorMinimap.value) {
        scheduleMinimapMetricsSync();
      }
      if (isProgrammaticEditorScroll) return;
      if (props.syncScrollEnabled && props.activePane === 'editor' && cmView.scrollDOM) {
        const scrollHeight = cmView.scrollDOM.scrollHeight - cmView.scrollDOM.clientHeight;
        if (scrollHeight > 0) {
          const percentage = cmView.scrollDOM.scrollTop / scrollHeight;
          emit('scroll', percentage);
        }
      }
    });
    observeActiveScrollContainer();
  }
  if (zhuqueHighlights.value.length > 0) {
    const deco = buildZhuqueDecorationSet(
      cmView.state.doc.length,
      zhuqueHighlights.value,
      zhuqueActiveSegmentId.value
    );
    cmView.dispatch({ effects: setZhuqueDecorationsEffect.of(deco) });
  }
}

watch(isSyntaxHighlightActive, (active) => {
  if (active) {
    nextTick(() => {
      initCodeMirror();
    });
  } else if (cmView) {
    flushPendingCodeMirrorSync();
    if (props.docId) {
      editorStateCache.set(props.docId, {
        state: cmView.state,
        scrollTop: cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0,
        rawText: editorText.value ?? ''
      });
    }
    cmView.destroy();
    cmView = null;
  }
});

let lastSyncedDocId = props.docId;

watch([() => props.docId, () => props.modelValue], ([newDocId, newVal]) => {
  const prevDocId = lastSyncedDocId;
  const docSwitched = newDocId !== prevDocId;
  if (docSwitched) {
    if (pendingDocSyncTimer) {
      clearTimeout(pendingDocSyncTimer);
      pendingDocSyncTimer = null;
    }
    const pendingRawText = hasPendingDocSync && cmView ? cmView.state.doc.toString() : (editorText.value ?? '');
    hasPendingDocSync = false;
    if (cmView && prevDocId) {
      editorStateCache.set(prevDocId, {
        state: cmView.state,
        scrollTop: cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0,
        rawText: pendingRawText
      });
    }
  }
  lastSyncedDocId = newDocId;

  if (!docSwitched && (isUpdatingFromCodeMirror || hasPendingDocSync)) return;
  const val = newVal ?? '';
  if (editorText.value !== val) {
    editorText.value = val;
  }
  if (cmView) {
    if (docSwitched) {
      const cached = newDocId ? editorStateCache.get(newDocId) : null;
      const cacheHit = Boolean(cached && (cached.rawText !== undefined ? cached.rawText === val : cached.state.doc.toString() === val));
      if (cacheHit) {
        cmView.setState(cached.state);
        syncSelectionMatchExtension(cmView.state.doc.length, true);
        const targetScroll = cached.scrollTop || 0;
        requestAnimationFrame(() => {
          if (!cmView?.scrollDOM) return;
          isProgrammaticEditorScroll = true;
          cmView.scrollDOM.scrollTop = targetScroll;
          requestAnimationFrame(() => {
            isProgrammaticEditorScroll = false;
          });
        });
      } else {
        const nextState = EditorState.create({
          doc: val,
          extensions: buildCmExtensions()
        });
        cmView.setState(nextState);
        syncSelectionMatchExtension(cmView.state.doc.length, true);
        if (cmView.scrollDOM) {
          isProgrammaticEditorScroll = true;
          cmView.scrollDOM.scrollTop = 0;
          requestAnimationFrame(() => {
            isProgrammaticEditorScroll = false;
          });
        }
      }
    } else {
      const currentDoc = cmView.state.doc.toString();
      if (currentDoc !== val) {
        const prevScrollTop = cmView.scrollDOM ? cmView.scrollDOM.scrollTop : 0;
        const prevSel = cmView.state.selection.main;
        const nextAnchor = Math.min(prevSel.anchor, val.length);
        const nextHead = Math.min(prevSel.head, val.length);
        cmView.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: val },
          selection: { anchor: nextAnchor, head: nextHead }
        });
        requestAnimationFrame(() => {
          if (cmView?.scrollDOM) {
            cmView.scrollDOM.scrollTop = prevScrollTop;
          }
        });
      }
    }
  } else if (textareaRef.value && textareaRef.value.value !== val) {
    textareaRef.value.value = val;
  }
  if (showEditorMinimap.value) {
    scheduleMinimapMetricsSync();
  }
});

watch(
  () => props.previewVisible,
  (visible) => {
    if (!visible) {
      nextTick(() => {
        observeActiveScrollContainer();
        scheduleMinimapMetricsSync();
        window.setTimeout(scheduleMinimapMetricsSync, 240);
      });
    }
  }
);



function closeFloatingOverlays() {
  isUrlImportOpen.value = false;
  closeFloatBarAll();
  hideUrlPreviewImmediately();
}

function handleGlobalPointerDown(e) {
  const target = e.target;
  if (isUrlImportOpen.value) {
    const insidePopover = target && typeof target.closest === 'function' && target.closest('.url-import-popover');
    const insideTrigger =
      (urlImportAnchorEl && target instanceof Node && urlImportAnchorEl.contains(target)) ||
      (target && typeof target.closest === 'function' && target.closest('.tb-ic-link'));
    if (!insidePopover && !insideTrigger) {
      isUrlImportOpen.value = false;
    }
  }
  if (hoveredUrlInfo.value && (!target || !target.closest('.editor-url-hover-card'))) {
    hideUrlPreviewImmediately();
  }
  if (!showFloatBar.value) return;
  if (target && (target.closest('.float-format-bar') || target.closest('.float-popover-panel'))) {
    return;
  }
  closeFloatBarAll();
}

function handleGlobalKeydown(e) {
  if (lightboxImageUrl.value) {
    if (e.key === 'Escape') {
      closeUrlLightbox();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      showPrevLightboxImage();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      showNextLightboxImage();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      stepLightboxZoom(0.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      stepLightboxZoom(-0.25);
    } else if (e.key === '0') {
      e.preventDefault();
      resetLightboxView();
    }
    return;
  }
  if (e.key === 'Escape') {
    if (isUrlImportOpen.value) {
      isUrlImportOpen.value = false;
      return;
    }
    if (activeFloatPopover.value) {
      activeFloatPopover.value = null;
      return;
    }
    if (showFloatBar.value) {
      showFloatBar.value = false;
      return;
    }
    if (hoveredUrlInfo.value) {
      hideUrlPreviewImmediately();
    }
  }
}

onMounted(() => {
  window.addEventListener(EDITOR_SETTINGS_UPDATED_EVENT, loadPreferences);
  document.addEventListener('pointerdown', handleGlobalPointerDown);
  document.addEventListener('keydown', handleGlobalKeydown);
  if (isSyntaxHighlightActive.value) {
    nextTick(() => {
      initCodeMirror();
    });
  }
});

onUnmounted(() => {
  flushPendingCodeMirrorSync();
  cancelScheduledStatsUpdate();
  window.removeEventListener(EDITOR_SETTINGS_UPDATED_EVENT, loadPreferences);
  window.removeEventListener('resize', updateUrlImportPosition);
  window.removeEventListener('orientationchange', updateUrlImportPosition);
  document.removeEventListener('pointerdown', handleGlobalPointerDown);
  document.removeEventListener('keydown', handleGlobalKeydown);
  cleanupLightboxPanListeners();
  clearUrlHoverTimer();
  if (minimapScrollRaf) {
    window.cancelAnimationFrame(minimapScrollRaf);
    minimapScrollRaf = 0;
  }
  minimapResizeObserver?.disconnect();
  minimapResizeObserver = null;
  if (cmView) {
    cmView.destroy();
    cmView = null;
  }
  editorStateCache.clear();
});

defineExpose({
  handleUndo,
  handleRedo,
  openFindReplace,
  closeFindReplace,
  handleImageUpload,
  toggleUrlImport,
  openUrlImportWith,
  closeFloatingOverlays,
  isUrlImportOpen,
  triggerFileInput,
  clearContent,
  insertTextAtCursor,
  flushPendingSync: flushPendingCodeMirrorSync,
  openCropper: handleStartCrop,
  setZhuqueHighlights,
  clearZhuqueHighlights,
  focusZhuqueSegment
})
</script>

<template>
  <div 
    class="editor-panel" 
    :class="{ 'is-jiggle': jiggleActive }"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
    @click="emit('editor-click'); emit('focusActive', 'editor')"
    @mouseenter="emit('focusActive', 'editor')"
  >
    <div class="editor-body" :class="{ 'has-minimap': showEditorMinimap }">
      <!-- Fallback Line number gutter for standard textarea mode -->
      <div class="line-gutter" ref="lineGutterRef" v-if="!isSyntaxHighlightActive && showLineNumbers">
        <div
          v-for="num in lineNumbers"
          :key="num"
          class="line-number"
        >
          {{ num }}
        </div>
      </div>

      <div class="editor-input-area" :style="{ fontSize: effectiveEditorFontSize, fontFamily: editorFontFamily, lineHeight: editorLineHeightRatio, letterSpacing: editorLetterSpacing, fontFeatureSettings: editorFontFeatureSettings }" @drop="handleEditorDrop" @dragover.prevent>
        <div v-show="isSyntaxHighlightActive" ref="cmContainerRef" class="codemirror-markdown-editor"></div>
        <textarea
          v-show="!isSyntaxHighlightActive"
          ref="textareaRef"
          v-model="editorText"
          @input="handleInput"
          @keydown="handleKeyDown"
          @scroll="handleScroll(); scheduleMinimapMetricsSync()"
          @mouseup="onTextSelect"
          @keyup="onTextSelect"
          @contextmenu.prevent="onContextMenu"
          @paste="handleEditorPaste"
          @drop="handleEditorDrop"
          @focus="emit('editor-click'); emit('focusActive', 'editor')"
          @click="emit('editor-click'); emit('focusActive', 'editor')"
          placeholder="在这里输入 Markdown 内容，或者直接将 .md / .html 文件拖拽进这里..."
          spellcheck="false"
        ></textarea>
      </div>

      <EditorMinimap
        v-if="showEditorMinimap"
        :content="editorText"
        :highlights="zhuqueHighlights"
        :activeSegmentId="zhuqueActiveSegmentId"
        :scrollTop="minimapScrollTop"
        :scrollHeight="minimapScrollHeight"
        :clientHeight="minimapClientHeight"
        @scroll-to="handleMinimapScrollTo"
        @scroll-delta="handleMinimapScrollDelta"
        @select-highlight="handleMinimapSelectHighlight"
      />

      <!-- Floating format bar on text selection (Teleported to body so never clipped by split-pane edges) -->
      <Teleport to="body">
        <div
          v-if="showFloatBar"
          ref="floatBarRef"
          class="float-format-bar"
          :class="{ 'is-below': !floatBarAbove }"
          :style="{ top: floatBarPos.top + 'px', left: floatBarPos.left + 'px' }"
          role="toolbar"
          aria-label="编辑语法工具条"
          @mousedown.prevent
        >
          <!-- Zone 1: 标题与对齐 -->
          <button
            type="button"
            class="float-btn float-btn-dropdown"
            :class="{ 'is-open': activeFloatPopover === 'heading' }"
            @click="toggleFloatPopover('heading', $event)"
            title="标题与对齐 (H1–H6 / 居中 / 右对齐)"
            aria-label="标题与对齐"
            :aria-expanded="activeFloatPopover === 'heading'"
          >
            <span class="float-btn-glyph">H</span>
            <ChevronDown size="11" class="float-btn-caret" />
          </button>

          <span class="float-sep" aria-hidden="true"></span>

          <!-- Zone 2: 高频行内样式 -->
          <button type="button" class="float-btn" @click="insertFormat('bold')" title="粗体 (**文字**)" aria-label="粗体"><Bold size="14" /></button>
          <button type="button" class="float-btn" @click="insertFormat('italic')" title="斜体 (*文字*)" aria-label="斜体"><Italic size="14" /></button>
          <button type="button" class="float-btn" @click="insertFormat('underline')" title="下划线 (++文字++)" aria-label="下划线"><Underline size="14" /></button>
          <button type="button" class="float-btn" @click="insertFormat('strike')" title="删除线 (~~文字~~)" aria-label="删除线"><Strikethrough size="14" /></button>
          <button type="button" class="float-btn" @click="insertFormat('highlight')" title="高亮标记 (==文字==)" aria-label="高亮"><Highlighter size="14" /></button>
          <button type="button" class="float-btn" @click="insertFormat('code')" title="行内代码 (`code`)" aria-label="行内代码"><Code size="14" /></button>
          <button
            type="button"
            class="float-btn float-btn-dropdown float-btn-color"
            :class="{ 'is-open': activeFloatPopover === 'color' }"
            @click="toggleFloatPopover('color', $event)"
            title="文字颜色"
            aria-label="文字颜色"
            :aria-expanded="activeFloatPopover === 'color'"
          >
            <span class="float-color-glyph">A</span>
            <ChevronDown size="11" class="float-btn-caret" />
          </button>
          <button type="button" class="float-btn" @click="insertFormat('link')" title="超链接 ([文字](url))" aria-label="超链接"><Link size="14" /></button>

          <span class="float-sep float-sep-mid" aria-hidden="true"></span>
          <span class="float-row-break" aria-hidden="true"></span>

          <!-- Zone 3: 结构、列表与表格 -->
          <button type="button" class="float-btn" @click="insertFormat('quote')" title="引用块 (> )" aria-label="引用"><Quote size="14" /></button>
          <button
            type="button"
            class="float-btn float-btn-dropdown"
            :class="{ 'is-open': activeFloatPopover === 'list' }"
            @click="toggleFloatPopover('list', $event)"
            title="列表与清单"
            aria-label="列表与清单"
            :aria-expanded="activeFloatPopover === 'list'"
          >
            <List size="14" />
            <ChevronDown size="11" class="float-btn-caret" />
          </button>
          <button
            type="button"
            class="float-btn"
            :class="{ 'is-open': activeFloatPopover === 'table' }"
            @click="toggleFloatPopover('table', $event)"
            title="插入表格"
            aria-label="插入表格"
            :aria-expanded="activeFloatPopover === 'table'"
          >
            <Table2 size="14" />
          </button>
          <button
            type="button"
            class="float-btn float-btn-more"
            :class="{ 'is-open': activeFloatPopover === 'more' }"
            @click="toggleFloatPopover('more', $event)"
            title="更多 Markdown 语法"
            aria-label="更多语法"
            :aria-expanded="activeFloatPopover === 'more'"
          >
            <Plus size="13" />
            <span>更多</span>
          </button>

          <!-- Zone 4: 选区快捷操作 -->
          <template v-if="hasFloatSelection">
            <span class="float-sep" aria-hidden="true"></span>
            <button type="button" class="float-btn" @click="insertFormat('clearFormat')" title="清除格式" aria-label="清除格式"><RemoveFormatting size="14" /></button>
            <button type="button" class="float-btn" @click="handleCopySelection" title="复制选中文本" aria-label="复制选中文本"><Copy size="14" /></button>
          </template>
        </div>
      </Teleport>

      <!-- Editor URL Hover Preview / Action Card -->
      <div
        v-if="hoveredUrlInfo"
        class="editor-url-hover-card"
        :class="{ 'is-below': hoveredUrlInfo.placeBelow, 'is-image-card': hoveredUrlInfo.type === 'image' }"
        :style="{ top: hoveredUrlInfo.top + 'px', left: hoveredUrlInfo.left + 'px' }"
        @mouseenter="isHoveringUrlCard = true; clearUrlHoverTimer()"
        @mouseleave="isHoveringUrlCard = false; scheduleHideUrlPreview()"
        @mousedown.stop
      >
        <template v-if="hoveredUrlInfo.type === 'image'">
          <div
            class="url-img-preview-box"
            @click="openUrlLightbox(hoveredUrlInfo.url, hoveredUrlInfo.filename)"
          >
            <img
              :src="hoveredUrlInfo.previewSrc"
              :alt="hoveredUrlInfo.filename || '图片预览'"
              class="url-img-preview-thumb"
              :class="{ 'is-hidden': urlImgStatus === 'error' }"
              decoding="async"
              fetchpriority="high"
              @load="onUrlImgLoad"
              @error="onUrlImgError"
            />
            <div v-if="urlImgStatus === 'loading'" class="url-img-status">
              <span class="url-img-spinner"></span>
              <span>加载预览中...</span>
            </div>
            <div v-else-if="urlImgStatus === 'error'" class="url-img-status is-error">
              <Image size="18" />
              <span>图片暂无法预览，可新窗口打开或下载</span>
            </div>
          </div>
          <div class="url-card-footer">
            <span class="url-meta-label">
              <template v-if="urlImgStatus === 'loaded' && urlImgNaturalSize.width">
                {{ urlImgNaturalSize.width }}×{{ urlImgNaturalSize.height }}
              </template>
              <template v-else>
                图片预览
              </template>
            </span>
            <div class="url-card-actions">
              <button
                class="url-action-btn"
                @click="openUrlLightbox(hoveredUrlInfo.url, hoveredUrlInfo.filename)"
              >
                <ZoomIn size="13" />
                <span>预览</span>
              </button>
              <button
                class="url-action-btn"
                @click="handleStartCrop(hoveredUrlInfo.url, hoveredUrlInfo.filename)"
              >
                <Crop size="13" />
                <span>裁剪</span>
              </button>
              <button
                class="url-action-btn"
                title="新窗口打开"
                @click="openHoveredUrl(hoveredUrlInfo.url)"
              >
                <ExternalLink size="13" />
              </button>
              <button
                class="url-action-btn"
                title="下载图片"
                @click="handleDownloadHoveredUrl(hoveredUrlInfo.url, hoveredUrlInfo.filename)"
              >
                <Download size="13" />
              </button>
              <button
                class="url-action-btn"
                title="复制链接"
                @click="handleCopyHoveredUrl(hoveredUrlInfo.url)"
              >
                <Copy size="13" />
              </button>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="url-link-card-head">
            <FileText v-if="hoveredUrlInfo.isDownloadableFile" size="15" class="url-type-icon" />
            <Globe v-else size="15" class="url-type-icon" />
            <span class="url-link-title">
              {{ hoveredUrlInfo.filename || hoveredUrlInfo.host || '外部链接' }}
            </span>
            <span v-if="hoveredUrlInfo.host && hoveredUrlInfo.filename" class="url-host-badge">
              {{ hoveredUrlInfo.host }}
            </span>
          </div>
          <div class="url-link-raw">{{ hoveredUrlInfo.url }}</div>
          <div class="url-card-actions is-link-actions">
            <button
              class="url-action-btn is-primary"
              @click="openHoveredUrl(hoveredUrlInfo.url)"
            >
              <ExternalLink size="13" />
              <span>跳转 URL</span>
            </button>
            <button
              class="url-action-btn"
              @click="handleDownloadHoveredUrl(hoveredUrlInfo.url, hoveredUrlInfo.filename)"
            >
              <Download size="13" />
              <span>下载</span>
            </button>
            <button
              class="url-action-btn is-icon-only"
              title="复制链接"
              @click="handleCopyHoveredUrl(hoveredUrlInfo.url)"
            >
              <Copy size="13" />
            </button>
          </div>
        </template>
      </div>

      <!-- Fullscreen Image Preview Lightbox -->
      <Teleport to="body">
        <div
          v-if="lightboxImageUrl"
          class="editor-lightbox-backdrop"
          @click="closeUrlLightbox"
        >
          <div class="editor-lightbox-topbar" @click.stop>
            <div class="editor-lightbox-btns">
              <button
                class="editor-lightbox-btn is-icon is-zoom-control"
                title="缩小"
                data-action="zoom-out"
                @click="stepLightboxZoom(-0.25)"
              >
                <ZoomOut size="15" />
              </button>
              <button
                class="editor-lightbox-zoom-badge is-zoom-control"
                title="重置缩放"
                @click="resetLightboxView"
              >
                {{ Math.round(lightboxZoom * 100) }}%
              </button>
              <button
                class="editor-lightbox-btn is-icon is-zoom-control"
                title="放大"
                data-action="zoom-in"
                @click="stepLightboxZoom(0.25)"
              >
                <ZoomIn size="15" />
              </button>
              <button
                class="editor-lightbox-btn is-icon is-reset-icon is-zoom-control"
                title="适应窗口"
                @click="resetLightboxView"
              >
                <RotateCcw size="14" />
              </button>
              <button
                v-if="lightboxHasTransform"
                class="editor-lightbox-btn is-zoom-control"
                :class="{ 'is-active': lightboxUseRaw }"
                :title="lightboxUseRaw ? '切回加速图' : '查看原图'"
                @click="toggleLightboxOriginal"
              >
                <span>原图</span>
              </button>
              <span class="editor-lightbox-sep"></span>
              <button
                class="editor-lightbox-btn is-action-icon"
                title="在新窗口打开"
                aria-label="在新窗口打开"
                @click="openHoveredUrl(lightboxRawUrl || lightboxImageUrl)"
              >
                <ExternalLink size="15" />
                <span class="editor-lightbox-btn-label">打开</span>
              </button>
              <button
                class="editor-lightbox-btn is-action-icon"
                title="裁剪图片"
                aria-label="裁剪图片"
                @click="handleStartCropFromLightbox"
              >
                <Crop size="15" />
                <span class="editor-lightbox-btn-label">裁剪</span>
              </button>
              <button
                class="editor-lightbox-btn is-action-icon"
                title="下载图片"
                aria-label="下载图片"
                @click="handleDownloadHoveredUrl(lightboxRawUrl || lightboxImageUrl, lightboxImageName)"
              >
                <Download size="15" />
                <span class="editor-lightbox-btn-label">下载</span>
              </button>
            </div>
            <button
              class="editor-lightbox-close"
              aria-label="关闭预览 (Esc)"
              @click="closeUrlLightbox"
            >
              <X size="16" />
            </button>
          </div>
          <div
            class="editor-lightbox-stage"
            @click.self="closeUrlLightbox"
            @wheel.prevent="handleLightboxWheel"
            @touchstart="lightboxTouchCtrl.onTouchStart"
            @touchmove="lightboxTouchCtrl.onTouchMove"
            @touchend="lightboxTouchCtrl.onTouchEnd"
            @touchcancel="lightboxTouchCtrl.onTouchEnd"
          >
            <img
              ref="lightboxImgRef"
              :src="lightboxImageUrl"
              :alt="lightboxImageName"
              class="editor-lightbox-img"
              :class="{ 'is-zoomed': lightboxZoom > 1, 'is-panning': isLightboxPanning }"
              :style="{
                transform: `translate(${lightboxPan.x}px, ${lightboxPan.y}px) scale(${lightboxZoom})`
              }"
              @load="onLightboxImgLoad"
              @error="onLightboxImgError"
              @pointerdown="startLightboxPan"
              @click.stop="handleLightboxImgClick"
              draggable="false"
            />
            <div v-if="lightboxImgLoading" class="editor-lightbox-loading">正在加载高清图片...</div>
            <div v-else-if="lightboxImgError" class="editor-lightbox-loading">图片暂无法加载，可点击顶部新窗口打开</div>
          </div>

          <!-- 左右切换文中的图：当前这张不在正文图片列表里时不显示 -->
          <button
            v-if="canSwitchLightboxImage"
            class="editor-lightbox-nav-btn editor-lightbox-nav-prev"
            @click.stop="showPrevLightboxImage"
            title="上一张"
            aria-label="上一张图片"
          >
            <ChevronLeft size="22" />
          </button>
          <button
            v-if="canSwitchLightboxImage"
            class="editor-lightbox-nav-btn editor-lightbox-nav-next"
            @click.stop="showNextLightboxImage"
            title="下一张"
            aria-label="下一张图片"
          >
            <ChevronRight size="22" />
          </button>

          <!-- 底部缩略图导航栏 + 计数 -->
          <div
            v-if="lightboxImageIndex >= 0 && editorImages.length > 0"
            class="editor-lightbox-bottom-dock"
            @click.stop
          >
            <div class="editor-lightbox-counter">
              {{ lightboxImageIndex + 1 }} / {{ editorImages.length }}
            </div>
            <div
              ref="lightboxThumbsRef"
              class="editor-lightbox-thumbs"
              role="listbox"
              aria-label="文中图片缩略图列表"
            >
              <button
                v-for="(imgItem, idx) in editorImages"
                :key="`${idx}-${imgItem.url}`"
                type="button"
                role="option"
                :aria-selected="idx === lightboxImageIndex"
                class="editor-lightbox-thumb-btn"
                :class="{ 'is-active': idx === lightboxImageIndex }"
                :aria-label="`切换到第 ${idx + 1} 张图片`"
                @click="selectLightboxImageAt(idx)"
              >
                <img
                  :src="getFastPreviewImageUrl(imgItem.url, 240)"
                  :alt="imgItem.alt || `图片 ${idx + 1}`"
                  class="editor-lightbox-thumb-img"
                  loading="eager"
                  draggable="false"
                  @error="(e) => { if (e.target && e.target.src !== imgItem.url) e.target.src = imgItem.url; }"
                />
              </button>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- Unified Contextual Popovers for Floating Format Bar (Teleported to body so never clipped) -->
      <Teleport to="body">
        <div
          v-if="showFloatBar && activeFloatPopover"
          ref="floatPopoverRef"
          class="float-popover-panel"
          :class="[`is-${activeFloatPopover}`, { 'is-above': floatPopoverPos.placeAbove }]"
          :style="{ top: floatPopoverPos.top + 'px', left: floatPopoverPos.left + 'px' }"
          @mousedown.prevent
        >
          <!-- 1. Headings H1–H6 + Paragraph Alignment -->
          <template v-if="activeFloatPopover === 'heading'">
            <div class="fp-section-title">标题层级</div>
            <div class="fp-menu-list">
              <button type="button" class="fp-menu-item" @click="insertFormat('h1')">
                <span class="fp-heading-tag fp-h1">H1</span>
                <span class="fp-item-label">一级标题</span>
                <span class="fp-item-hint">#</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('h2')">
                <span class="fp-heading-tag fp-h2">H2</span>
                <span class="fp-item-label">二级标题</span>
                <span class="fp-item-hint">##</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('h3')">
                <span class="fp-heading-tag fp-h3">H3</span>
                <span class="fp-item-label">三级标题</span>
                <span class="fp-item-hint">###</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('h4')">
                <span class="fp-heading-tag fp-h4">H4</span>
                <span class="fp-item-label">四级标题</span>
                <span class="fp-item-hint">####</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('h5')">
                <span class="fp-heading-tag fp-h5">H5</span>
                <span class="fp-item-label">五级标题</span>
                <span class="fp-item-hint">#####</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('h6')">
                <span class="fp-heading-tag fp-h6">H6</span>
                <span class="fp-item-label">六级标题</span>
                <span class="fp-item-hint">######</span>
              </button>
            </div>
            <div class="fp-divider"></div>
            <div class="fp-section-title">段落对齐</div>
            <div class="fp-align-row">
              <button type="button" class="fp-compact-btn" @click="insertFormat('alignCenter')">
                <AlignCenter size="13" />
                <span>居中对齐</span>
              </button>
              <button type="button" class="fp-compact-btn" @click="insertFormat('alignRight')">
                <AlignRight size="13" />
                <span>右对齐</span>
              </button>
            </div>
          </template>

          <!-- 2. Text Color Swatches -->
          <template v-else-if="activeFloatPopover === 'color'">
            <div class="fp-section-title">文字颜色</div>
            <div class="fp-color-grid">
              <button
                v-for="swatch in FLOAT_BAR_TEXT_COLORS"
                :key="swatch.id"
                type="button"
                class="fp-color-swatch"
                :title="swatch.label"
                :aria-label="swatch.label"
                @click="insertFormat('color', swatch.hex)"
              >
                <span class="fp-color-chip" :style="{ backgroundColor: swatch.hex }"></span>
              </button>
            </div>
            <button
              v-if="hasFloatSelection"
              type="button"
              class="fp-color-reset"
              @click="insertFormat('clearFormat')"
            >
              <RemoveFormatting size="12" />
              <span>恢复默认颜色</span>
            </button>
          </template>

          <!-- 3. Lists & Definition List -->
          <template v-else-if="activeFloatPopover === 'list'">
            <div class="fp-section-title">列表结构</div>
            <div class="fp-menu-list">
              <button type="button" class="fp-menu-item" @click="insertFormat('ul')">
                <List size="14" class="fp-item-icon" />
                <span class="fp-item-label">无序列表</span>
                <span class="fp-item-hint">- </span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('ol')">
                <ListOrdered size="14" class="fp-item-icon" />
                <span class="fp-item-label">有序列表</span>
                <span class="fp-item-hint">1.</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('tasklist')">
                <ListTodo size="14" class="fp-item-icon" />
                <span class="fp-item-label">任务清单</span>
                <span class="fp-item-hint">- [ ]</span>
              </button>
              <button type="button" class="fp-menu-item" @click="insertFormat('dl')">
                <BookOpen size="14" class="fp-item-icon" />
                <span class="fp-item-label">定义列表</span>
                <span class="fp-item-hint">: 释义</span>
              </button>
            </div>
          </template>

          <!-- 4. Interactive Table Size Picker -->
          <template v-else-if="activeFloatPopover === 'table'">
            <div class="fp-section-title">插入表格</div>
            <div class="table-picker-grid">
              <div
                v-for="r in 8"
                :key="'r' + r"
                class="table-picker-row"
              >
                <div
                  v-for="c in 8"
                  :key="'c' + c"
                  class="table-picker-cell"
                  :class="{ 'is-selected': r <= tableRows && c <= tableCols }"
                  @mouseenter="tableRows = r; tableCols = c"
                  @click="insertTableAt(r, c)"
                ></div>
              </div>
            </div>
            <div class="table-picker-label">{{ Math.max(2, tableRows) }} 行 × {{ tableCols }} 列</div>
          </template>

          <!-- 5. More Markdown Syntax (2-Column Categorized Menu) -->
          <template v-else-if="activeFloatPopover === 'more'">
            <div class="fp-section-title">行内扩展</div>
            <div class="fp-grid-2">
              <button type="button" class="fp-grid-item" @click="insertFormat('sup')">
                <Superscript size="14" class="fp-item-icon" />
                <span class="fp-item-label">上标</span>
                <span class="fp-item-hint">^x^</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('sub')">
                <Subscript size="14" class="fp-item-icon" />
                <span class="fp-item-label">下标</span>
                <span class="fp-item-hint">~x~</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('kbd')">
                <Keyboard size="14" class="fp-item-icon" />
                <span class="fp-item-label">按键</span>
                <span class="fp-item-hint">kbd</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('ruby')">
                <Languages size="14" class="fp-item-icon" />
                <span class="fp-item-label">注音</span>
                <span class="fp-item-hint">{字}</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('footnote')">
                <Bookmark size="14" class="fp-item-icon" />
                <span class="fp-item-label">脚注</span>
                <span class="fp-item-hint">[^1]</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('mathInline')">
                <Sigma size="14" class="fp-item-icon" />
                <span class="fp-item-label">行内公式</span>
                <span class="fp-item-hint">$x$</span>
              </button>
            </div>

            <div class="fp-divider"></div>

            <div class="fp-section-title">提示卡片</div>
            <div class="fp-callout-row">
              <button type="button" class="fp-callout-btn is-tip" @click="insertFormat('calloutTip')" title="提示卡片 (::: tip)">提示</button>
              <button type="button" class="fp-callout-btn is-note" @click="insertFormat('calloutNote')" title="信息卡片 (::: note)">信息</button>
              <button type="button" class="fp-callout-btn is-important" @click="insertFormat('calloutImportant')" title="要点卡片 (::: important)">要点</button>
              <button type="button" class="fp-callout-btn is-warning" @click="insertFormat('calloutWarning')" title="注意卡片 (::: warning)">注意</button>
              <button type="button" class="fp-callout-btn is-danger" @click="insertFormat('calloutDanger')" title="警示卡片 (::: danger)">警示</button>
            </div>

            <div class="fp-divider"></div>

            <div class="fp-section-title">块级与图表</div>
            <div class="fp-grid-2">
              <button type="button" class="fp-grid-item" @click="insertFormat('codeblock')">
                <Code2 size="14" class="fp-item-icon" />
                <span class="fp-item-label">代码块</span>
                <span class="fp-item-hint">```</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('details')">
                <SquareChevronDown size="14" class="fp-item-icon" />
                <span class="fp-item-label">折叠详情</span>
                <span class="fp-item-hint">:::</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('mathBlock')">
                <Sigma size="14" class="fp-item-icon" />
                <span class="fp-item-label">公式块</span>
                <span class="fp-item-hint">$$</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('toc')">
                <ListTree size="14" class="fp-item-icon" />
                <span class="fp-item-label">自动目录</span>
                <span class="fp-item-hint">TOC</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('mermaidFlow')">
                <Workflow size="14" class="fp-item-icon" />
                <span class="fp-item-label">流程图</span>
                <span class="fp-item-hint">flow</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('mermaidSeq')">
                <GitBranch size="14" class="fp-item-icon" />
                <span class="fp-item-label">时序图</span>
                <span class="fp-item-hint">seq</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('image')">
                <Image size="14" class="fp-item-icon" />
                <span class="fp-item-label">图片语法</span>
                <span class="fp-item-hint">![]</span>
              </button>
              <button type="button" class="fp-grid-item" @click="insertFormat('hr')">
                <Minus size="14" class="fp-item-icon" />
                <span class="fp-item-label">分隔线</span>
                <span class="fp-item-hint">---</span>
              </button>
            </div>
          </template>
        </div>
      </Teleport>

      <!-- Scroll quick-jump buttons -->
      <div class="scroll-quick-btns">
        <button @click="scrollToTop" class="scroll-quick-btn" title="回到顶部"><ChevronUp size="16" /></button>
        <button @click="scrollToBottom" class="scroll-quick-btn" title="去到底部"><ChevronDown size="16" /></button>
      </div>

      <!-- Dropzone Overlay -->
      <div 
        class="drag-overlay" 
        :class="{ 'is-active': isDragOver }"
      >
        <div class="drag-message">
          <Upload size="48" class="upload-icon" />
          <h3>把文档扔到这里！</h3>
          <p>支持拖入 .md 或 .html 文件，我们将智能解析</p>
        </div>
      </div>

      <!-- URL Import Popover (Teleported to body and anchored to toolbar) -->
      <Teleport to="body">
        <Transition name="liquid-pop-left">
          <div
            v-if="isUrlImportOpen"
            ref="urlImportPopoverRef"
            class="url-import-popover"
            :class="{ 'is-narrow': urlImportLayout.isNarrow }"
            :style="urlImportPopoverStyle"
            role="dialog"
            aria-label="从 URL 提取文章"
          >
            <div class="popover-header">
              <h4>从 URL 提取</h4>
              <button @click="isUrlImportOpen = false" class="btn-close-popover" aria-label="关闭">
                <X size="15" />
              </button>
            </div>

            <div class="url-import-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                :aria-selected="urlImportMode === 'article'"
                class="url-import-tab"
                :class="{ 'is-active': urlImportMode === 'article' }"
                :disabled="isExtracting"
                @click="switchUrlImportMode('article')"
              >
                提取文章
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="urlImportMode === 'cover'"
                class="url-import-tab"
                :class="{ 'is-active': urlImportMode === 'cover' }"
                :disabled="isExtracting"
                @click="switchUrlImportMode('cover')"
              >
                仅提取封面
              </button>
            </div>

            <div class="popover-body">
              <input
                v-model="importUrl"
                type="text"
                placeholder="粘贴公众号、掘金、CSDN、知乎文章链接..."
                @keyup.enter="startUrlExtraction"
                :disabled="isExtracting"
              />

              <div class="url-import-options">
                <label class="url-import-check">
                  <input type="checkbox" v-model="autoMigrateImages" :disabled="isExtracting" />
                  <span>{{ urlImportMode === 'cover' ? '自动转存封面到我的图床' : '自动转存正文图片与封面到我的图床' }}</span>
                  <span class="url-import-storage-hint" :class="{ 'is-ready': storageSummary.enabled }">
                    {{ storageSummary.enabled ? storageSummary.label : '未配置' }}
                  </span>
                </label>
                <template v-if="urlImportMode === 'article'">
                  <label class="url-import-check">
                    <input type="checkbox" v-model="preserveOriginalLayout" :disabled="isExtracting" />
                    <span>保留原样排版（保留公众号配色、卡片与样式）</span>
                  </label>
                  <label class="url-import-check">
                    <input type="checkbox" v-model="insertCoverIntoDoc" :disabled="isExtracting" />
                    <span>提取后自动将封面图插入文档顶部</span>
                  </label>
                </template>
                <div v-if="autoMigrateImages && !storageSummary.enabled" class="url-import-inline-tip">
                  <span>尚未启用图床，将保留原图链接。</span>
                  <button
                    type="button"
                    class="url-import-link-btn"
                    @click="isUrlImportOpen = false; emit('open-cloud-settings')"
                  >
                    去配置图床
                  </button>
                </div>
              </div>

              <div v-if="isExtracting" class="url-import-progress">
                <div class="url-import-progress-text">{{ extractStageText || (urlImportMode === 'cover' ? '正在提取封面...' : '正在提取文章...') }}</div>
                <div class="url-import-progress-track">
                  <div
                    class="url-import-progress-fill"
                    :style="{ width: `${Math.max(8, extractProgressPercent)}%` }"
                  />
                </div>
              </div>

              <div v-if="extractError" class="url-import-alert" role="alert">
                <AlertCircle size="14" class="url-import-alert-icon" />
                <div class="url-import-alert-body">
                  <p>{{ extractError }}</p>
                  <div v-if="extractNeedsVerification" class="url-import-alert-actions">
                    <span>建议安装浏览器插件直接抓取该页面。</span>
                  </div>
                </div>
              </div>

              <button
                @click="startUrlExtraction"
                class="btn-submit-url"
                :disabled="isExtracting || !importUrl.trim()"
              >
                <span v-if="isExtracting">{{ extractStageText || '正在提取...' }}</span>
                <span v-else>{{ urlImportMode === 'cover' ? '提取封面' : '立即提取' }}</span>
              </button>

              <!-- Extracted Cover & Migration Summary Card -->
              <div v-if="extractedArticleResult && !isExtracting" class="url-import-result-card">
                <div class="url-import-result-head">
                  <span class="url-import-result-badge">
                    <Check size="12" />
                    {{ extractedArticleResult.mode === 'cover' ? '封面提取成功' : '提取成功' }}
                  </span>
                  <button type="button" class="url-import-link-btn" @click="resetForNextExtraction">
                    {{ extractedArticleResult.mode === 'cover' ? '继续提取' : '提取下一篇' }}
                  </button>
                </div>

                <div class="url-import-result-title" :title="extractedArticleResult.title">
                  {{ extractedArticleResult.title }}
                </div>
                <div class="url-import-result-meta">
                  <span v-if="extractedArticleResult.preserveLayout">模式：保留原样排版</span>
                  <span v-if="extractedArticleResult.author">作者：{{ extractedArticleResult.author }}</span>
                  <span v-if="extractedArticleResult.totalImages > 0">
                    图片转存：{{ extractedArticleResult.migratedCount }}/{{ extractedArticleResult.totalImages }}
                  </span>
                </div>

                <div v-if="extractedArticleResult.coverUrl" class="url-import-cover-box">
                  <div class="url-import-cover-thumb-wrap">
                    <img
                      :src="extractedArticleResult.previewCoverUrl"
                      alt="文章封面预览"
                      class="url-import-cover-thumb"
                      referrerpolicy="no-referrer"
                    />
                    <span class="url-import-cover-tag">
                      {{ extractedArticleResult.coverMigrated ? '封面已存图床' : '原站封面' }}
                    </span>
                  </div>
                  <div class="url-import-cover-actions">
                    <button type="button" class="url-import-cover-btn" @click="insertExtractedCoverToTop">
                      <Image size="12" />
                      <span>插入文首</span>
                    </button>
                    <button type="button" class="url-import-cover-btn" @click="copyExtractedCoverUrl">
                      <Copy size="12" />
                      <span>复制链接</span>
                    </button>
                    <button type="button" class="url-import-cover-btn" @click="downloadExtractedCover">
                      <Download size="12" />
                      <span>下载封面</span>
                    </button>
                  </div>
                </div>
                <div v-else class="url-import-no-cover">
                  该文章未提供封面图链接
                </div>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
      <!-- Inline Find Bar -->
      <Transition name="liquid-pop-right">
        <div v-if="showFindReplace" class="find-bar">
        <div class="find-bar-row">
          <div class="find-input-wrap">
            <Search size="13" class="find-input-icon" />
            <input
              ref="findInputRef"
              v-model="findText"
              type="text"
              placeholder="查找..."
              class="find-input"
              @keydown="onFindKeydown"
              @input="onFindInput"
            />
            <span v-if="findText" class="find-count">{{ findCurrentIndex }}/{{ findMatchCount }}</span>
          </div>
          <button @click="doFindPrev" class="find-nav-btn" title="上一个"><ChevronUp size="13" /></button>
          <button @click="doFindNext" class="find-nav-btn" title="下一个"><ChevronDown size="13" /></button>
          <button
            @click="findCaseSensitive = !findCaseSensitive"
            class="find-opt-btn"
            :class="{ 'is-active': findCaseSensitive }"
            title="区分大小写"
          >Aa</button>
          <button
            @click="showReplaceInput = !showReplaceInput"
            class="find-opt-btn"
            :class="{ 'is-active': showReplaceInput }"
            title="替换"
          >
            <span style="font-size:11px;line-height:1;">ab→</span>
          </button>
          <button @click="closeFindReplace" class="find-close-btn"><X size="13" /></button>
        </div>
        <div v-if="showReplaceInput" class="find-bar-row">
          <div class="find-input-wrap">
            <span class="find-input-icon" style="font-size:10px;">→</span>
            <input
              v-model="replaceText"
              type="text"
              placeholder="替换为..."
              class="find-input"
              @keydown="onFindKeydown"
            />
          </div>
          <button @click="doReplace" class="find-action-btn">替换</button>
          <button @click="doReplaceAll" class="find-action-btn">全部</button>
        </div>
      </div>
      </Transition>
    </div>

        <div class="editor-footer">
          <div class="editor-footer-left">
            <div class="editor-footer-sync">
              <MobileHeaderSync
                placement="footer"
                :isCloudSyncing="isCloudSyncing"
                @cloud-sync-action="(action, provider) => emit('cloud-sync-action', action, provider)"
                @open-cloud-settings="emit('open-cloud-settings')"
              />
            </div>
            <slot name="footer-left" />
          </div>
          <div class="editor-footer-stats">
            <span>{{ displayStats.words }} 词</span>
            <span>{{ displayStats.zi }} 字</span>
            <span>{{ displayStats.lines }} 行</span>
            <button
              v-if="displayStats.images > 0"
              type="button"
              class="editor-footer-img-btn"
              title="预览文中图片"
              aria-label="预览文中图片"
              @click="openFirstDocImageLightbox"
            >
              {{ displayStats.images }}图
            </button>
          </div>
        </div>

    <!-- In-place Image Cropper Modal -->
    <ImageCropperModal
      :isOpen="isCropperOpen"
      :imageUrl="cropTargetUrl"
      :altText="cropTargetName"
      :canReplace="true"
      @close="isCropperOpen = false"
      @replace="handleCropperReplace"
      @insert="handleCropperInsert"
      @toast="emit('toast', $event)"
    />
  </div>
</template>

<style scoped>
.editor-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background: var(--bg-editor);
  position: relative;
  overflow: hidden;
}

/* Jiggle Animation on file import */
@keyframes jiggle {
  0% { transform: scale(1); }
  25% { transform: scale(0.97) rotate(-1deg); }
  50% { transform: scale(1.02) rotate(1deg); }
  75% { transform: scale(0.99) rotate(-0.5deg); }
  100% { transform: scale(1) rotate(0); }
}

.is-jiggle {
  animation: jiggle 0.6s ease;
  box-shadow: 0 12px 30px rgba(0,0,0,0.15);
}

.editor-body {
  display: flex;
  flex: 1 1 0%;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

.editor-input-area {
  flex: 1 1 0%;
  min-height: 0;
  min-width: 0;
  position: relative;
  overflow: hidden;
}



.line-gutter {
  padding: 28px 6px 48px 8px;
  width: 48px;
  background: transparent;
  border-right: 1px solid rgba(15, 23, 42, 0.065);
  text-align: center;
  user-select: none;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 11px;
  font-weight: 500;
  color: #B6C0CE;
  opacity: 0.85;
  overflow-y: hidden;
  box-sizing: border-box;
  flex-shrink: 0;
}

html.dark .line-gutter,
html[data-color-mode="dark"] .line-gutter {
  border-right-color: rgba(255, 255, 255, 0.07);
}

.line-number {
  height: 26px;
  line-height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0;
}

textarea {
  position: absolute;
  top: 0; left: 0; width: 100%; height: 100%;
  margin: 0; padding: 28px 28px 48px; box-sizing: border-box;
  font-family: inherit;
  font-size: inherit; font-weight: 400; letter-spacing: inherit;
  line-height: inherit; font-feature-settings: inherit; white-space: pre-wrap; overflow-wrap: break-word; word-break: break-word;
  tab-size: 2; -moz-tab-size: 2;
  border: none; outline: none; overflow-y: scroll;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  background: var(--bg-editor);
  color: var(--text-main);
  caret-color: var(--accent-color);
  resize: none;
}

textarea::placeholder {
  color: var(--text-muted);
  opacity: 0.6;
}

.codemirror-markdown-editor {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: var(--bg-editor);
  overflow: hidden;
}

.codemirror-markdown-editor :deep(.cm-editor) {
  height: 100%;
  max-height: 100%;
}

.codemirror-markdown-editor :deep(.cm-scroller) {
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.codemirror-markdown-editor :deep(.cm-line) {
  max-width: none;
}

html.dark .codemirror-markdown-editor,
html[data-color-mode="dark"] .codemirror-markdown-editor {
  --cm-md-heading: #E5E3DD;
  --cm-md-heading-lg: #ECEAE4;
  --cm-md-strong: #E5E3DD;
  --cm-md-emphasis: #C6C3BC;
  --cm-md-strike: #85827A;
  --cm-md-link: #5EEAD4;
  --cm-md-url: #8CE8DB;
  --cm-md-quote: #9A978F;
  --cm-md-list: #D99B52;
  --cm-md-mono: #C8C5BE;
  --cm-md-meta: #7D7A72;
}

html.dark .codemirror-markdown-editor :deep(.cm-editor),
html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-editor) {
  color: #CECCC6;
}

html.dark .codemirror-markdown-editor :deep(.cm-gutters),
html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-gutters) {
  border-right-color: rgba(255, 255, 255, 0.07);
}

html.dark[data-dark-style="idea"] .codemirror-markdown-editor :deep(.cm-gutters),
html[data-color-mode="dark"][data-dark-style="idea"] .codemirror-markdown-editor :deep(.cm-gutters) {
  border-right-color: rgba(255, 255, 255, 0.08);
}

html.dark .codemirror-markdown-editor :deep(.cm-lineNumbers .cm-gutterElement),
html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-lineNumbers .cm-gutterElement) {
  color: #706D66;
}

html.dark .codemirror-markdown-editor :deep(.cm-activeLineGutter),
html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-activeLineGutter) {
  color: #B5B2AA;
}

@media (max-width: 960px) {
  .codemirror-markdown-editor {
    background: #FFFFFF;
    --cm-md-heading: #18181B;
    --cm-md-heading-lg: #18181B;
    --cm-md-strong: #18181B;
    --cm-md-emphasis: #52525B;
    --cm-md-strike: #A1A1AA;
    --cm-md-link: #0F766E;
    --cm-md-url: #115E59;
    --cm-md-quote: #71717A;
    --cm-md-list: #B45309;
    --cm-md-mono: #3F3F46;
    --cm-md-meta: #A1A1AA;
  }

  .codemirror-markdown-editor :deep(.cm-editor) {
    color: #0F172A;
    caret-color: var(--brand-primary);
  }

  .codemirror-markdown-editor :deep(.cm-gutters) {
    background: transparent !important;
    color: #94A3B8 !important;
    border-right: 0.5px solid rgba(15, 23, 42, 0.06) !important;
    padding-left: 4px !important;
    padding-right: 4px !important;
    min-width: 40px !important;
  }

  .codemirror-markdown-editor :deep(.cm-content) {
    padding-left: 10px !important;
    padding-right: 12px !important;
  }

  html.dark .codemirror-markdown-editor,
  html[data-color-mode="dark"] .codemirror-markdown-editor {
    background: var(--bg-editor, #20201E);
    --cm-md-heading: #E5E3DD;
    --cm-md-heading-lg: #ECEAE4;
    --cm-md-strong: #E5E3DD;
    --cm-md-emphasis: #C6C3BC;
    --cm-md-strike: #85827A;
    --cm-md-link: #5EEAD4;
    --cm-md-url: #8CE8DB;
    --cm-md-quote: #9A978F;
    --cm-md-list: #D99B52;
    --cm-md-mono: #C8C5BE;
    --cm-md-meta: #7D7A72;
  }

  html.dark .codemirror-markdown-editor :deep(.cm-editor),
  html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-editor) {
    color: #CECCC6;
    caret-color: var(--brand-primary);
  }

  html.dark .codemirror-markdown-editor :deep(.cm-gutters),
  html[data-color-mode="dark"] .codemirror-markdown-editor :deep(.cm-gutters) {
    border-right-color: var(--ios-separator-dark) !important;
    color: #706D66 !important;
  }
}

/* Drag overlay styling */
.drag-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--bg-editor);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  pointer-events: none;
  transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  border: 1px dashed var(--accent-color);
  border-radius: 12px;
  transform: scale(0.95);
}

.drag-overlay.is-active {
  opacity: 0.95;
  pointer-events: auto;
  transform: scale(1);
}

.drag-message {
  text-align: center;
  color: var(--text-main);
}

.upload-icon {
  color: var(--accent-color);
  animation: bounce 1.5s infinite;
  margin-bottom: 16px;
}

@keyframes bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}

.drag-message h3 {
  font-size: 18px;
  margin-bottom: 8px;
  font-weight: 600;
}

.drag-message p {
  color: var(--text-muted);
  font-size: 14px;
}

.editor-footer {
  position: relative;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  /* 底部横条安全区：全面屏手机上字数行不被 Home Indicator 顶到；
     全局是 border-box，所以高度里把 inset 加回来，内容区仍是 28px。
     env() 在桌面端是 0，桌面端高度不变。 */
  height: calc(28px + env(safe-area-inset-bottom));
  padding: 0 20px env(safe-area-inset-bottom) 12px;
  border-top: 1px solid rgba(15, 23, 42, 0.06);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.72) 0%, rgba(244, 248, 252, 0.66) 100%);
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88);
  font-size: 11.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
  flex-shrink: 0;
}

.editor-footer-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-shrink: 0;
}

.editor-footer-sync {
  display: none;
  align-items: center;
  min-width: 0;
  flex-shrink: 0;
}

.editor-footer-stats {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  margin-left: auto;
}

@media (max-width: 960px) {
  .editor-footer {
    position: relative;
    z-index: 25;
    flex-shrink: 0;
    touch-action: none;
    justify-content: space-between;
    height: calc(38px + env(safe-area-inset-bottom));
    padding: 0 14px env(safe-area-inset-bottom);
    background: var(--ios-popover-fallback);
    background: var(--ios-popover-bg);
    -webkit-backdrop-filter: var(--ios-glass-blur);
    backdrop-filter: var(--ios-glass-blur);
    border-top: 0.5px solid var(--ios-separator);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92);
    color: #71717a;
  }

  html[data-mobile-keyboard-open="true"] .editor-footer {
    height: 38px;
    padding-bottom: 0;
  }

  html.dark .editor-footer,
  html[data-color-mode="dark"] .editor-footer {
    background: var(--ios-popover-fallback-dark);
    background: var(--ios-popover-bg-dark);
    -webkit-backdrop-filter: var(--ios-glass-blur-dark);
    backdrop-filter: var(--ios-glass-blur-dark);
    border-top-color: var(--ios-separator-dark);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    color: #a1a1aa;
  }

  .editor-footer-sync {
    display: inline-flex;
  }

  .editor-footer-stats {
    gap: 10px;
  }

  .find-bar {
    border-radius: 18px;
    background: var(--glass-popover-bg);
    -webkit-backdrop-filter: var(--glass-popover-blur);
    backdrop-filter: var(--glass-popover-blur);
    border: 1px solid var(--glass-popover-border);
    box-shadow: var(--glass-popover-shadow);
    animation: liquid-drop-in 320ms var(--ios-ease-menu) both;
  }

  html.dark .find-bar,
  html[data-color-mode="dark"] .find-bar {
    background: var(--glass-popover-bg);
    border-color: var(--glass-popover-border);
    box-shadow: var(--glass-popover-shadow);
  }

  .editor-footer-img-btn:hover {
    color: #18181b;
    background: rgba(24, 24, 27, 0.07);
  }

  html.dark .editor-footer-img-btn:hover,
  html[data-color-mode="dark"] .editor-footer-img-btn:hover {
    color: #f4f4f5;
    background: rgba(255, 255, 255, 0.1);
  }
}

html.dark .editor-footer,
html[data-color-mode="dark"] .editor-footer {
  background: var(--bg-toolbar, #2b2b28);
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  color: var(--text-muted, #96938B);
}

.editor-footer-img-btn {
  appearance: none;
  border: none;
  background: transparent;
  padding: 2px 6px;
  margin: -2px -4px;
  border-radius: 5px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: color 0.16s ease, background-color 0.16s ease, transform 0.12s ease;
}

.editor-footer-img-btn:hover {
  color: var(--brand-primary, #18181B);
  background: var(--brand-primary-soft, rgba(24, 24, 27, 0.08));
}

.editor-footer-img-btn:active {
  transform: scale(0.95);
}

/* ── Inline Find Bar (Liquid Glass Floating Capsule) ── */
.find-bar {
  position: absolute;
  top: 0.45rem;
  right: 0.65rem;
  z-index: 50;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 12px;
  box-shadow: var(--glass-popover-shadow);
  padding: 0.35rem 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: min(19rem, calc(100vw - 2.5rem));
}

.find-bar-row {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.find-input-wrap {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
}

.find-input-icon {
  position: absolute;
  left: 0.4375rem;
  color: var(--text-muted);
  pointer-events: none;
}

.find-input {
  width: 100%;
  padding: 0.125rem 3rem 0.125rem 1.625rem;
  border: 1px solid var(--border-color);
  border-radius: 7px;
  font-size: 0.75rem;
  font-family: inherit;
  background: rgba(255, 255, 255, 0.62);
  color: var(--text-main);
  outline: none;
  height: 1.7rem;
  box-sizing: border-box;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

html.dark .find-input {
  background: rgba(255, 255, 255, 0.06);
}

.find-input:focus {
  border-color: var(--accent-color);
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 0 0 2px var(--brand-primary-subtle);
}

html.dark .find-input:focus {
  background: rgba(255, 255, 255, 0.10);
}

.find-count {
  position: absolute;
  right: 0.4375rem;
  font-size: 0.65rem;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.find-nav-btn,
.find-opt-btn,
.find-close-btn,
.find-action-btn {
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  border-radius: 0.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 1.625rem;
  width: 1.625rem;
  font-size: 0.6875rem;
  font-weight: 600;
  font-family: inherit;
  transition: all 0.12s ease;
  flex-shrink: 0;
}

.find-nav-btn:hover,
.find-opt-btn:hover,
.find-close-btn:hover {
  background: var(--accent-bg);
  color: var(--text-main);
}

.find-opt-btn.is-active {
  background: var(--accent-color);
  color: #fff;
}

.find-action-btn {
  width: auto;
  padding: 0 0.5rem;
  font-size: 0.6875rem;
  border: 1px solid var(--border-color);
}

.find-action-btn:hover {
  background: var(--accent-bg);
  color: var(--accent-color);
  border-color: var(--accent-color);
}

.find-close-btn:hover {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
}

@media (max-width: 480px) {
  .find-bar {
    left: 0.375rem;
    right: 0.375rem;
    min-width: 0;
    padding: 0.375rem;
    /* iOS 26：悬浮玻璃面板，popover 圆角。 */
    background: var(--ios-glass-fallback);
    background: var(--ios-glass-bg);
    -webkit-backdrop-filter: var(--ios-glass-blur);
    backdrop-filter: var(--ios-glass-blur);
    border: 1px solid var(--ios-glass-stroke);
    border-radius: var(--ios-radius-4xl);
    box-shadow: var(--ios-glass-shadow);
  }
  .find-bar-row {
    gap: 0.25rem;
  }
  .find-input-icon {
    left: 0.625rem;
  }
  .find-input {
    padding: 0.125rem 2.75rem 0.125rem 1.875rem;
    /* iOS 独立文本框：36 高、10 圆角。16px 字号防放大在下面 pointer:coarse 里，别动。 */
    height: 36px;
    border-radius: var(--ios-radius-lg);
    font-size: 0.8125rem;
  }
  .find-input:focus {
    border-color: rgba(24, 24, 27, 0.32);
    box-shadow: 0 0 0 3px rgba(24, 24, 27, 0.1);
  }
  .find-opt-btn.is-active {
    background: #18181b;
    color: #ffffff;
  }
  .find-nav-btn,
  .find-opt-btn,
  .find-close-btn {
    width: 1.875rem;
    height: 1.875rem;
    border-radius: var(--ios-radius-lg);
  }
  .find-action-btn {
    height: 1.875rem;
    padding: 0 0.5rem;
    font-size: 0.72rem;
    border-radius: var(--ios-radius-lg);
  }
  html.dark .find-bar,
  html[data-color-mode="dark"] .find-bar {
    background: var(--surface-popover-solid, #262624);
    border-color: var(--border-color, rgba(255, 255, 255, 0.14));
    box-shadow: var(--ios-glass-shadow-dark);
  }
  html.dark .find-input:focus,
  html[data-color-mode="dark"] .find-input:focus {
    border-color: rgba(255, 255, 255, 0.34);
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.12);
  }
  html.dark .find-opt-btn.is-active,
  html[data-color-mode="dark"] .find-opt-btn.is-active {
    background: #f4f4f5;
    color: #111215;
  }
}

/* 触屏：查找输入 11px、URL 导入输入（无字号，走浏览器默认 ~13px）聚焦时
   iOS 会自动放大页面，提到 16px。 */
@media (pointer: coarse) {
  .find-input {
    font-size: 16px;
  }
}

/* 触屏：查找按钮（24px）热区扩到 36px，视觉图标不变。 */
@media (hover: none) {
  .find-nav-btn,
  .find-opt-btn,
  .find-close-btn {
    width: 36px;
    height: 36px;
  }
}

/* URL Import Popover styles moved to non-scoped <style> block for Teleport to body */
/* Floating format bar styles moved to non-scoped <style> block for Teleport to body */

/* Floating quick-scroll buttons */
.scroll-quick-btns {
  position: absolute;
  bottom: 14px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: 10;
  transition: right 0.2s ease;
}

.editor-body.has-minimap .scroll-quick-btns {
  right: 96px;
}

@media (max-width: 1023px) {
  .editor-body.has-minimap .scroll-quick-btns {
    right: 84px;
  }
}

@media (max-width: 768px) {
  .editor-body.has-minimap .scroll-quick-btns {
    right: 16px;
  }
}

.scroll-quick-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid #EAECEF;
  background: var(--bg-editor);
  color: #94A3B8;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.55;
  transition: all 0.15s ease;
}

.scroll-quick-btn:hover {
  opacity: 1;
  color: var(--accent-color);
  border-color: var(--accent-color);
}

html.dark .scroll-quick-btn,
html[data-color-mode="dark"] .scroll-quick-btn {
  background: var(--surface-elevated, #2B2B28);
  border-color: var(--border-color, rgba(255, 255, 255, 0.16));
  color: var(--text-secondary, #C5C2BA);
  opacity: 0.86;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.36);
}

html.dark .scroll-quick-btn:hover,
html[data-color-mode="dark"] .scroll-quick-btn:hover {
  opacity: 1;
  background: var(--surface-hover, #363632);
  color: var(--text-main, #F0EEE8);
  border-color: rgba(255, 255, 255, 0.28);
}

@media (max-width: 640px) {
  .editor-footer-img-btn {
    min-height: 28px;
    padding: 4px 8px;
    margin: -4px -6px;
  }
  /* 浮动回顶 / 回底水滴玻璃圆钮：38px 光学石英玻璃球 + 方向弹跳反馈 */
  .scroll-quick-btn {
    position: relative;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    opacity: 0.94;
    color: #3f3f46;
    background: var(--ios-glass-fallback);
    background: var(--ios-glass-bg);
    -webkit-backdrop-filter: var(--ios-glass-blur);
    backdrop-filter: var(--ios-glass-blur);
    border: 1px solid var(--ios-glass-stroke);
    box-shadow: var(--ios-glass-shadow);
    transition: transform 280ms var(--ios-ease-droplet), opacity 180ms ease, color 180ms ease;
  }
  .scroll-quick-btn::after {
    content: '';
    position: absolute;
    inset: -4px;
  }
  .scroll-quick-btn:first-child:active {
    opacity: 1;
    color: var(--ios-accent);
    transform: translateY(-2px) scale(0.89, 0.94);
  }
  .scroll-quick-btn:last-child:active {
    opacity: 1;
    color: var(--ios-accent);
    transform: translateY(2px) scale(0.89, 0.94);
  }
  html.dark .scroll-quick-btn,
  html[data-color-mode="dark"] .scroll-quick-btn {
    color: #d4d4d8;
    background: var(--ios-glass-fallback-dark);
    background: var(--ios-glass-bg-dark);
    -webkit-backdrop-filter: var(--ios-glass-blur-dark);
    backdrop-filter: var(--ios-glass-blur-dark);
    border-color: var(--ios-glass-stroke-dark);
    box-shadow: var(--ios-glass-shadow-dark);
  }
}

/* Export dropdown in toolbar */
.export-trigger-container {
  position: relative;
}
.header-popout-panel {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 6px;
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, #E2E8F0);
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(19, 10, 46, 0.12), 0 2px 8px rgba(19, 10, 46, 0.04);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  z-index: 200;
  min-width: 150px;
}
.btn-toolbar-dropdown {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--bg-card, #FFFFFF);
  border: 1px solid var(--border-color, #E2E8F0);
  color: var(--text-main, #374151);
  padding: 5px 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.btn-toolbar-dropdown:hover,
.btn-toolbar-dropdown.is-active {
  background: var(--brand-primary-subtle);
  border-color: var(--brand-primary-border);
  color: var(--brand-primary);
}

.popout-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border: none;
  background: transparent;
  color: var(--text-main, #0F172A);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.12s ease;
}
.popout-item:hover {
  background: var(--bg-capsule, #F1F5F9);
  color: var(--text-main, #0F172A);
}
.popout-item.is-active {
  background: var(--brand-primary-subtle);
  color: var(--brand-primary);
  font-weight: 600;
}

/* CodeMirror Search & Selection Match Warm Yellow-Orange Highlighting */
:deep(.cm-selectionMatch) {
  background-color: rgba(245, 158, 11, 0.35) !important;
  border-radius: 2px;
  outline: 1px solid rgba(245, 158, 11, 0.6) !important;
}

:deep(.cm-searchMatch) {
  background-color: rgba(251, 191, 36, 0.45) !important;
  border-radius: 2px;
  outline: 1px solid rgba(245, 158, 11, 0.55) !important;
}

:deep(.cm-searchMatch.cm-searchMatch-selected) {
  background-color: #f59e0b !important;
  color: #1c1917 !important;
  font-weight: 700 !important;
  border-radius: 2px;
  outline: 2px solid #d97706 !important;
}

:deep(.cm-selectionBackground) {
  background-color: rgba(59, 130, 246, 0.18) !important;
}

:global(html.dark) :deep(.cm-selectionBackground),
:global(html[data-color-mode="dark"]) :deep(.cm-selectionBackground) {
  background-color: rgba(96, 165, 250, 0.26) !important;
}

/* Editor URL Hover Card */
.editor-url-hover-card {
  position: fixed;
  z-index: 610;
  width: 300px;
  background: var(--bg-editor, #ffffff);
  border: 1px solid var(--border-color, #e2e8f0);
  border-radius: 10px;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.06);
  padding: 10px;
  transform: translateY(-100%);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.editor-url-hover-card.is-image-card {
  width: 284px;
}

.editor-url-hover-card.is-below {
  transform: translateY(0);
}

.url-img-preview-box {
  position: relative;
  width: 100%;
  min-height: 92px;
  max-height: 176px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid var(--border-color, #e2e8f0);
  background: repeating-conic-gradient(rgba(148, 163, 184, 0.12) 0% 25%, transparent 0% 50%) 50% / 14px 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: zoom-in;
}

.url-img-preview-thumb {
  display: block;
  max-width: 100%;
  max-height: 174px;
  object-fit: contain;
  cursor: zoom-in;
}

.url-img-preview-thumb.is-hidden {
  display: none;
}

.url-img-status {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px;
  font-size: 11.5px;
  color: var(--text-muted, #64748b);
  background: var(--bg-editor, #ffffff);
  text-align: center;
  pointer-events: none;
}

.url-img-spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(148, 163, 184, 0.35);
  border-top-color: var(--accent-color, #116acc);
  animation: url-spin 0.7s linear infinite;
}

@keyframes url-spin {
  to { transform: rotate(360deg); }
}

.url-img-status.is-error {
  color: var(--text-muted, #64748b);
}

.url-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.url-meta-label {
  font-size: 11px;
  color: var(--text-muted, #64748b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.url-link-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.url-type-icon {
  flex-shrink: 0;
  color: var(--accent-color, #116acc);
}

.url-link-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-main, #1e293b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
}

.url-host-badge {
  font-size: 10.5px;
  color: var(--text-muted, #64748b);
  background: var(--bg-capsule, #f1f5f9);
  padding: 1px 6px;
  border-radius: 4px;
  max-width: 110px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}

.url-link-raw {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-muted, #64748b);
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  background: var(--bg-toolbar, #f8fafc);
  border-radius: 6px;
  padding: 5px 7px;
}

.url-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.url-card-actions.is-link-actions {
  width: 100%;
}

.url-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--border-color, #e2e8f0);
  background: var(--bg-editor, #ffffff);
  color: var(--text-main, #334155);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.12s ease;
  white-space: nowrap;
}

.url-card-actions.is-link-actions .url-action-btn:not(.is-icon-only) {
  flex: 1;
}

.url-action-btn.is-icon-only {
  width: 26px;
  padding: 0;
  flex-shrink: 0;
}

.url-action-btn:hover {
  border-color: var(--accent-color, #116acc);
  color: var(--accent-color, #116acc);
  background: var(--accent-bg, rgba(0, 200, 215, 0.08));
}

.url-action-btn.is-primary {
  background: var(--accent-color, #116acc);
  border-color: var(--accent-color, #116acc);
  color: #ffffff;
}

.url-action-btn.is-primary:hover {
  opacity: 0.92;
  color: #ffffff;
}
</style>

<style>
.editor-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10050;
  background: radial-gradient(circle at 50% 42%, rgba(22, 30, 48, 0.68) 0%, rgba(10, 14, 24, 0.84) 100%);
  backdrop-filter: blur(28px) saturate(165%);
  -webkit-backdrop-filter: blur(28px) saturate(165%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.editor-lightbox-topbar {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  max-width: min(94vw, 880px);
  width: max-content;
  padding: 6px 8px 6px 10px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.56) 0%, rgba(18, 24, 38, 0.48) 100%);
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow:
    0 14px 36px -6px rgba(0, 0, 0, 0.42),
    0 2px 8px rgba(0, 0, 0, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.34),
    inset 0 -1px 0 rgba(255, 255, 255, 0.06);
  color: #f8fafc;
}

.editor-lightbox-btns {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.editor-lightbox-btn,
.editor-lightbox-close,
.editor-lightbox-zoom-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 29px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, rgba(255, 255, 255, 0.07) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.14s ease;
}

.editor-lightbox-btn.is-icon {
  padding: 0 8px;
}

.editor-lightbox-zoom-badge {
  min-width: 48px;
  padding: 0 9px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.editor-lightbox-btn.is-active {
  background: #F4F3EF;
  border-color: rgba(255, 255, 255, 0.55);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  color: #141413;
}

.editor-lightbox-sep {
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.2);
  margin: 0 2px;
  flex-shrink: 0;
}

.editor-lightbox-close {
  width: 29px;
  padding: 0;
}

.editor-lightbox-btn:hover,
.editor-lightbox-close:hover,
.editor-lightbox-zoom-badge:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.26) 0%, rgba(255, 255, 255, 0.14) 100%);
  border-color: rgba(255, 255, 255, 0.32);
}

.editor-lightbox-btn:active,
.editor-lightbox-close:active {
  transform: scale(0.95);
}

.editor-lightbox-btn.is-active:hover {
  background: #FFFFFF;
}

.editor-lightbox-stage {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 52px 0 96px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  user-select: none;
  touch-action: none;
}

.editor-lightbox-img {
  max-width: 86vw;
  max-height: calc(100vh - 188px);
  border-radius: 12px;
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.52),
    0 0 0 1px rgba(255, 255, 255, 0.14);
  object-fit: contain;
  cursor: zoom-in;
  transition: transform 0.16s ease;
  transform-origin: center center;
}

.editor-lightbox-img.is-zoomed {
  cursor: grab;
}

.editor-lightbox-img.is-panning {
  cursor: grabbing;
  transition: none;
}

.editor-lightbox-loading {
  position: fixed;
  bottom: 108px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.58) 0%, rgba(18, 24, 38, 0.5) 100%);
  backdrop-filter: blur(22px) saturate(185%);
  -webkit-backdrop-filter: blur(22px) saturate(185%);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  color: #f1f5f9;
  font-size: 12px;
  z-index: 4;
}

/* Lightbox 左右切换：文中的图一张一张翻，首尾循环。 */
.editor-lightbox-nav-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.56) 0%, rgba(18, 24, 38, 0.46) 100%);
  backdrop-filter: blur(24px) saturate(185%);
  -webkit-backdrop-filter: blur(24px) saturate(185%);
  border: 1px solid rgba(255, 255, 255, 0.26);
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.34);
  color: #f8fafc;
  cursor: pointer;
  z-index: 3;
  transition: background 0.18s ease, transform 0.18s ease, border-color 0.18s ease;
}

.editor-lightbox-nav-btn:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.14) 100%);
  border-color: rgba(255, 255, 255, 0.42);
}

.editor-lightbox-nav-btn:active {
  transform: translateY(-50%) scale(0.94);
}

.editor-lightbox-nav-prev {
  left: 16px;
}

.editor-lightbox-nav-next {
  right: 16px;
}

.editor-lightbox-bottom-dock {
  position: fixed;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: min(92vw, 760px);
}

.editor-lightbox-counter {
  padding: 3px 12px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.54) 0%, rgba(18, 24, 38, 0.46) 100%);
  backdrop-filter: blur(22px) saturate(185%);
  -webkit-backdrop-filter: blur(22px) saturate(185%);
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  color: #f1f5f9;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}

.editor-lightbox-thumbs {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.56) 0%, rgba(18, 24, 38, 0.48) 100%);
  border: 1px solid rgba(255, 255, 255, 0.24);
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  box-shadow:
    0 14px 36px -6px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.32);
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: thin;
}

.editor-lightbox-thumbs::-webkit-scrollbar {
  height: 4px;
}

.editor-lightbox-thumbs::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.24);
  border-radius: 999px;
}

.editor-lightbox-thumb-btn {
  position: relative;
  width: 58px;
  height: 42px;
  padding: 0;
  border-radius: 9px;
  border: 2px solid transparent;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
  opacity: 0.6;
  transition: opacity 0.18s ease, transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.editor-lightbox-thumb-btn:hover {
  opacity: 0.92;
  transform: translateY(-1px);
}

.editor-lightbox-thumb-btn.is-active {
  opacity: 1;
  border-color: #F4F3EF;
  box-shadow: 0 0 0 2px rgba(244, 243, 239, 0.30);
  transform: translateY(-1px) scale(1.04);
}

.editor-lightbox-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

@keyframes lightbox-bar-drop {
  0% {
    opacity: 0;
    transform: translate3d(-50%, -12px, 0) scale(0.95);
  }
  100% {
    opacity: 1;
    transform: translate3d(-50%, 0, 0) scale(1);
  }
}

@keyframes lightbox-dock-rise {
  0% {
    opacity: 0;
    transform: translate3d(-50%, 14px, 0) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translate3d(-50%, 0, 0) scale(1);
  }
}

@keyframes lightbox-img-pop {
  0% {
    opacity: 0;
    transform: scale(0.94);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (max-width: 768px) {
  .editor-lightbox-backdrop {
    padding: 0;
    background: radial-gradient(circle at 50% 42%, rgba(22, 22, 26, 0.9) 0%, rgba(10, 10, 13, 0.97) 100%);
    backdrop-filter: blur(30px) saturate(140%);
    -webkit-backdrop-filter: blur(30px) saturate(140%);
  }

  .editor-lightbox-topbar {
    top: calc(12px + env(safe-area-inset-top));
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    width: max-content;
    max-width: calc(100vw - 24px);
    padding: 5px 6px;
    gap: 6px;
    border-radius: 999px;
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.84) 0%, rgba(20, 20, 24, 0.78) 100%);
    -webkit-backdrop-filter: blur(28px) saturate(165%);
    backdrop-filter: blur(28px) saturate(165%);
    border: 1px solid rgba(255, 255, 255, 0.18);
    box-shadow:
      0 16px 38px -8px rgba(0, 0, 0, 0.58),
      inset 0 1px 0 rgba(255, 255, 255, 0.24),
      inset 0 -1px 0 rgba(255, 255, 255, 0.05);
    animation: lightbox-bar-drop 320ms var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)) both;
  }

  .editor-lightbox-btns {
    flex: 0 1 auto;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    gap: 6px;
    padding-right: 0;
  }

  .editor-lightbox-btns::-webkit-scrollbar {
    display: none;
  }

  .editor-lightbox-btn.is-zoom-control,
  .editor-lightbox-zoom-badge.is-zoom-control,
  .editor-lightbox-sep,
  .editor-lightbox-btn-label,
  .editor-lightbox-btn-prefix {
    display: none;
  }

  .editor-lightbox-btn {
    height: 32px;
    padding: 0 11px;
    gap: 4px;
    font-size: 11.5px;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.06) 100%);
    border-color: rgba(255, 255, 255, 0.14);
    color: #f4f4f5;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background 0.18s ease, border-color 0.18s ease;
  }

  .editor-lightbox-btn.is-active {
    background: var(--btn-primary-bg);
    border-color: rgba(255, 255, 255, 0.24);
    box-shadow: var(--btn-primary-shadow);
    color: #ffffff;
  }

  .editor-lightbox-btn.is-active:hover {
    filter: brightness(1.06);
  }

  .editor-lightbox-btn.is-action-icon {
    width: 32px;
    height: 32px;
    padding: 0;
  }

  .editor-lightbox-close {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.1) 100%);
    border-color: rgba(255, 255, 255, 0.18);
    color: #f4f4f5;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background 0.18s ease;
  }

  .editor-lightbox-btn:active,
  .editor-lightbox-close:active {
    transform: scale(0.92);
  }

  .editor-lightbox-stage {
    padding: calc(58px + env(safe-area-inset-top)) 10px calc(104px + env(safe-area-inset-bottom));
  }

  .editor-lightbox-img {
    max-width: calc(100vw - 20px);
    max-height: calc(100dvh - 172px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    border-radius: 14px;
    box-shadow:
      0 26px 64px rgba(0, 0, 0, 0.62),
      0 0 0 1px rgba(255, 255, 255, 0.12);
    animation: lightbox-img-pop 280ms var(--ios-ease-liquid-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
  }

  .editor-lightbox-loading {
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.86) 0%, rgba(20, 20, 24, 0.8) 100%);
    border-color: rgba(255, 255, 255, 0.18);
    color: #f4f4f5;
  }

  .editor-lightbox-nav-btn {
    width: 38px;
    height: 38px;
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.84) 0%, rgba(20, 20, 24, 0.78) 100%);
    -webkit-backdrop-filter: blur(24px) saturate(160%);
    backdrop-filter: blur(24px) saturate(160%);
    border: 1px solid rgba(255, 255, 255, 0.18);
    box-shadow:
      0 12px 28px rgba(0, 0, 0, 0.48),
      inset 0 1px 0 rgba(255, 255, 255, 0.24);
    color: #f4f4f5;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background 0.18s ease;
  }

  .editor-lightbox-nav-btn:active {
    transform: translateY(-50%) scale(0.91);
  }

  .editor-lightbox-nav-prev {
    left: 10px;
  }

  .editor-lightbox-nav-next {
    right: 10px;
  }

  .editor-lightbox-bottom-dock {
    bottom: calc(12px + env(safe-area-inset-bottom));
    max-width: calc(100vw - 20px);
    gap: 7px;
    animation: lightbox-dock-rise 340ms var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)) both;
  }

  .editor-lightbox-counter {
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.84) 0%, rgba(20, 20, 24, 0.78) 100%);
    border-color: rgba(255, 255, 255, 0.18);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.2);
    color: #f4f4f5;
  }

  .editor-lightbox-thumbs {
    padding: 6px 7px;
    gap: 7px;
    border-radius: 18px;
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.84) 0%, rgba(20, 20, 24, 0.78) 100%);
    border-color: rgba(255, 255, 255, 0.18);
    box-shadow:
      0 14px 36px -6px rgba(0, 0, 0, 0.56),
      inset 0 1px 0 rgba(255, 255, 255, 0.22);
    scrollbar-width: none;
  }

  .editor-lightbox-thumbs::-webkit-scrollbar {
    display: none;
  }

  .editor-lightbox-thumb-btn {
    width: 48px;
    height: 36px;
    border-radius: 10px;
    transition: opacity 0.2s ease, transform 0.24s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .editor-lightbox-thumb-btn:active {
    transform: scale(0.93);
  }

  .editor-lightbox-thumb-btn.is-active {
    opacity: 1;
    border-color: #ffffff;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.28), 0 4px 12px rgba(0, 0, 0, 0.4);
    transform: translateY(-1px) scale(1.05);
  }
}

@media (max-width: 768px) and (prefers-reduced-motion: reduce) {
  .editor-lightbox-topbar,
  .editor-lightbox-bottom-dock,
  .editor-lightbox-img {
    animation: none;
  }
  .editor-lightbox-btn,
  .editor-lightbox-close,
  .editor-lightbox-nav-btn,
  .editor-lightbox-thumb-btn {
    transition: none;
  }
}

/* ── Floating Format Bar (Teleported to body) ── */
.float-format-bar {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 1.5px;
  background: #ffffff;
  border: 1px solid rgba(24, 24, 23, 0.11);
  border-radius: 10px;
  padding: 3px 4px;
  box-shadow: 0 10px 28px -6px rgba(24, 24, 23, 0.14), 0 2px 6px rgba(24, 24, 23, 0.06);
  z-index: 610;
  transform: translateY(calc(-100% - 10px));
  max-width: calc(100vw - 16px);
  flex-wrap: nowrap;
  user-select: none;
}

.float-format-bar.is-below {
  transform: translateY(10px);
}

.float-format-bar .float-btn {
  appearance: none;
  background: transparent;
  border: none;
  color: #57534e;
  min-width: 26px;
  height: 26px;
  padding: 0 4px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 110ms ease-out, color 110ms ease-out;
}

.float-format-bar .float-btn:hover,
.float-format-bar .float-btn.is-open {
  background: rgba(24, 24, 23, 0.065);
  color: #181817;
}

.float-format-bar .float-btn-dropdown {
  padding: 0 4px 0 6px;
  gap: 1.5px;
}

.float-format-bar .float-btn-more {
  padding: 0 6px 0 5px;
  gap: 2.5px;
  font-size: 11.5px;
  font-weight: 500;
}

.float-format-bar .float-btn-glyph {
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
}

.float-format-bar .float-color-glyph {
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1;
  padding-bottom: 1px;
  border-bottom: 2px solid #dc2626;
}

.float-format-bar .float-btn-caret {
  opacity: 0.65;
}

.float-format-bar .float-sep {
  width: 1px;
  height: 14px;
  background: rgba(24, 24, 23, 0.1);
  margin: 0 2px;
  flex-shrink: 0;
}

.float-format-bar .float-row-break {
  display: none;
}

html.dark .float-format-bar,
html[data-color-mode="dark"] .float-format-bar {
  background: var(--surface-popover-solid, #262624);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  box-shadow: 0 12px 32px -4px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.32);
}

html.dark .float-format-bar .float-btn,
html[data-color-mode="dark"] .float-format-bar .float-btn {
  color: #a8a29e;
}

html.dark .float-format-bar .float-btn:hover,
html.dark .float-format-bar .float-btn.is-open,
html[data-color-mode="dark"] .float-format-bar .float-btn:hover,
html[data-color-mode="dark"] .float-format-bar .float-btn.is-open {
  background: rgba(255, 255, 255, 0.1);
  color: #f5f5f4;
}

html.dark .float-format-bar .float-sep,
html[data-color-mode="dark"] .float-format-bar .float-sep {
  background: rgba(255, 255, 255, 0.12);
}

@media (hover: none) {
  .float-format-bar .float-btn {
    min-width: 34px;
    height: 34px;
    border-radius: 8px;
  }
}

@media (max-width: 480px) {
  .float-format-bar {
    padding: 4px;
    border-radius: 12px;
    flex-wrap: wrap;
    max-width: 94vw;
  }
  .float-format-bar .float-btn {
    min-width: 34px;
    height: 34px;
    font-size: 12px;
    border-radius: 8px;
  }
  .float-format-bar .float-sep-mid {
    display: none;
  }
  .float-format-bar .float-row-break {
    display: block;
    flex-basis: 100%;
    height: 0;
  }
}

/* ── Floating Format Bar Contextual Popovers (Teleported to body) ── */
@keyframes float-popover-in {
  from {
    opacity: 0;
    transform: translate(-50%, 4px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
}

@keyframes float-popover-in-above {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-100% - 4px)) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -100%) scale(1);
  }
}

.float-popover-panel {
  position: fixed;
  transform: translateX(-50%);
  background: #ffffff;
  border: 1px solid rgba(24, 24, 23, 0.11);
  border-radius: 12px;
  box-shadow: 0 14px 36px -6px rgba(24, 24, 23, 0.16), 0 4px 10px rgba(24, 24, 23, 0.06);
  padding: 8px;
  z-index: 620;
  color: #181817;
  animation: float-popover-in 120ms cubic-bezier(0.2, 0, 0, 1) both;
  user-select: none;
}

.float-popover-panel.is-above {
  transform: translate(-50%, -100%);
  animation-name: float-popover-in-above;
}

.float-popover-panel.is-heading { width: 204px; }
.float-popover-panel.is-color { width: 176px; }
.float-popover-panel.is-list { width: 184px; }
.float-popover-panel.is-table { width: auto; padding: 10px; }
.float-popover-panel.is-more { width: 320px; max-width: calc(100vw - 20px); }

.fp-section-title {
  font-size: 11px;
  font-weight: 500;
  color: #78716c;
  padding: 2px 6px 5px;
  line-height: 1.2;
}

.fp-divider {
  height: 1px;
  background: rgba(24, 24, 23, 0.08);
  margin: 7px 2px;
}

.fp-menu-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.fp-menu-item,
.fp-grid-item {
  appearance: none;
  border: none;
  background: transparent;
  color: #292524;
  border-radius: 7px;
  height: 30px;
  padding: 0 8px;
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
  transition: background-color 100ms ease-out, color 100ms ease-out;
}

.fp-menu-item:hover,
.fp-grid-item:hover {
  background: rgba(24, 24, 23, 0.06);
  color: #181817;
}

.fp-item-icon {
  color: #78716c;
  flex-shrink: 0;
}

.fp-menu-item:hover .fp-item-icon,
.fp-grid-item:hover .fp-item-icon {
  color: #181817;
}

.fp-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fp-item-hint {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  color: #a8a29e;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.fp-heading-tag {
  width: 24px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-weight: 700;
  color: #57534e;
  flex-shrink: 0;
  line-height: 1;
}

.fp-h1 { font-size: 13px; color: #181817; }
.fp-h2 { font-size: 12.5px; }
.fp-h3 { font-size: 12px; }
.fp-h4 { font-size: 11.5px; }
.fp-h5 { font-size: 11px; }
.fp-h6 { font-size: 10.5px; }

.fp-align-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}

.fp-compact-btn {
  appearance: none;
  border: 1px solid rgba(24, 24, 23, 0.08);
  background: #fafaf9;
  color: #292524;
  border-radius: 7px;
  height: 29px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 100ms ease-out, border-color 100ms ease-out;
}

.fp-compact-btn:hover {
  background: rgba(24, 24, 23, 0.06);
  border-color: rgba(24, 24, 23, 0.14);
}

.fp-color-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  padding: 2px 4px 4px;
}

.fp-color-swatch {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  width: 34px;
  height: 30px;
  border-radius: 7px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 100ms ease-out, transform 100ms ease-out;
}

.fp-color-swatch:hover {
  background: rgba(24, 24, 23, 0.06);
  transform: scale(1.06);
}

.fp-color-chip {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14);
}

.fp-color-reset {
  margin-top: 6px;
  width: 100%;
  appearance: none;
  border: 1px solid rgba(24, 24, 23, 0.09);
  background: #fafaf9;
  color: #57534e;
  border-radius: 7px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 100ms ease-out, color 100ms ease-out;
}

.fp-color-reset:hover {
  background: rgba(24, 24, 23, 0.06);
  color: #181817;
}

.fp-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 4px;
}

.fp-callout-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 1px 2px;
}

.fp-callout-btn {
  appearance: none;
  border: 1px solid transparent;
  border-radius: 6px;
  height: 27px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 100ms ease-out, transform 100ms ease-out;
}

.fp-callout-btn:hover {
  filter: brightness(0.95);
}

.fp-callout-btn.is-tip { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
.fp-callout-btn.is-note { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
.fp-callout-btn.is-important { background: #f5f3ff; color: #6d28d9; border-color: #ddd6fe; }
.fp-callout-btn.is-warning { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
.fp-callout-btn.is-danger { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }

.table-picker-grid {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 2px;
}

.table-picker-row {
  display: flex;
  gap: 3px;
}

.table-picker-cell {
  width: 15px;
  height: 15px;
  border: 1px solid rgba(24, 24, 23, 0.14);
  border-radius: 3px;
  cursor: pointer;
  transition: background-color 80ms ease, border-color 80ms ease;
}

.table-picker-cell:hover,
.table-picker-cell.is-selected {
  background: #181817;
  border-color: #181817;
}

.table-picker-label {
  margin-top: 7px;
  text-align: center;
  font-size: 11.5px;
  font-weight: 600;
  color: #57534e;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* Dark Mode for Teleported Floating Popovers */
html.dark .float-popover-panel,
html[data-color-mode="dark"] .float-popover-panel {
  background: var(--surface-popover-solid, #262624);
  border-color: var(--border-color, rgba(255, 255, 255, 0.12));
  box-shadow: 0 18px 40px -6px rgba(0, 0, 0, 0.58), 0 4px 12px rgba(0, 0, 0, 0.32);
  color: var(--text-main, #f5f5f4);
}

html.dark .fp-section-title,
html[data-color-mode="dark"] .fp-section-title {
  color: #a8a29e;
}

html.dark .fp-divider,
html[data-color-mode="dark"] .fp-divider {
  background: rgba(255, 255, 255, 0.09);
}

html.dark .fp-menu-item,
html.dark .fp-grid-item,
html[data-color-mode="dark"] .fp-menu-item,
html[data-color-mode="dark"] .fp-grid-item {
  color: #e7e5e4;
}

html.dark .fp-menu-item:hover,
html.dark .fp-grid-item:hover,
html[data-color-mode="dark"] .fp-menu-item:hover,
html[data-color-mode="dark"] .fp-grid-item:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #ffffff;
}

html.dark .fp-item-icon,
html.dark .fp-heading-tag,
html[data-color-mode="dark"] .fp-item-icon,
html[data-color-mode="dark"] .fp-heading-tag {
  color: #a8a29e;
}

html.dark .fp-h1,
html[data-color-mode="dark"] .fp-h1 {
  color: #fafaf9;
}

html.dark .fp-menu-item:hover .fp-item-icon,
html.dark .fp-grid-item:hover .fp-item-icon,
html[data-color-mode="dark"] .fp-menu-item:hover .fp-item-icon,
html[data-color-mode="dark"] .fp-grid-item:hover .fp-item-icon {
  color: #f5f5f4;
}

html.dark .fp-item-hint,
html[data-color-mode="dark"] .fp-item-hint {
  color: #78716c;
}

html.dark .fp-compact-btn,
html.dark .fp-color-reset,
html[data-color-mode="dark"] .fp-compact-btn,
html[data-color-mode="dark"] .fp-color-reset {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.1);
  color: #d6d3d1;
}

html.dark .fp-compact-btn:hover,
html.dark .fp-color-reset:hover,
html.dark .fp-color-swatch:hover,
html[data-color-mode="dark"] .fp-compact-btn:hover,
html[data-color-mode="dark"] .fp-color-reset:hover,
html[data-color-mode="dark"] .fp-color-swatch:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

html.dark .fp-color-chip,
html[data-color-mode="dark"] .fp-color-chip {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.24);
}

html.dark .fp-callout-btn.is-tip,
html[data-color-mode="dark"] .fp-callout-btn.is-tip { background: rgba(16, 185, 129, 0.16); color: #6ee7b7; border-color: rgba(16, 185, 129, 0.3); }
html.dark .fp-callout-btn.is-note,
html[data-color-mode="dark"] .fp-callout-btn.is-note { background: rgba(59, 130, 246, 0.16); color: #93c5fd; border-color: rgba(59, 130, 246, 0.3); }
html.dark .fp-callout-btn.is-important,
html[data-color-mode="dark"] .fp-callout-btn.is-important { background: rgba(139, 92, 246, 0.16); color: #c4b5fd; border-color: rgba(139, 92, 246, 0.3); }
html.dark .fp-callout-btn.is-warning,
html[data-color-mode="dark"] .fp-callout-btn.is-warning { background: rgba(249, 115, 22, 0.16); color: #fdba74; border-color: rgba(249, 115, 22, 0.3); }
html.dark .fp-callout-btn.is-danger,
html[data-color-mode="dark"] .fp-callout-btn.is-danger { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border-color: rgba(239, 68, 68, 0.3); }

html.dark .fp-callout-btn:hover,
html[data-color-mode="dark"] .fp-callout-btn:hover {
  filter: brightness(1.15);
}

html.dark .table-picker-cell,
html[data-color-mode="dark"] .table-picker-cell {
  border-color: rgba(255, 255, 255, 0.18);
}

html.dark .table-picker-cell:hover,
html.dark .table-picker-cell.is-selected,
html[data-color-mode="dark"] .table-picker-cell:hover,
html[data-color-mode="dark"] .table-picker-cell.is-selected {
  background: #e7e5e4;
  border-color: #e7e5e4;
}

html.dark .table-picker-label,
html[data-color-mode="dark"] .table-picker-label {
  color: #a8a29e;
}

@media (prefers-reduced-motion: reduce) {
  .float-popover-panel {
    animation: none;
  }
}

/* ── URL Import Popover (Teleported to body, anchored to toolbar & viewport-clamped) ── */
.url-import-popover {
  position: fixed;
  z-index: 600;
  box-sizing: border-box;
  background: var(--glass-popover-bg);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  box-shadow: var(--glass-popover-shadow);
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
  font-family: var(--font-sans);
}

.url-import-popover .popover-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}

.url-import-popover .popover-header h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main);
  letter-spacing: -0.01em;
}

.url-import-popover .btn-close-popover {
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  transition: background 0.14s ease, color 0.14s ease;
}

.url-import-popover .btn-close-popover:hover {
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-main);
}

html.dark .url-import-popover .btn-close-popover:hover {
  background: rgba(255, 255, 255, 0.08);
}

.url-import-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-app);
  border: 1px solid var(--border-color);
  flex-shrink: 0;
}

.url-import-tab {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
  font-family: inherit;
}

.url-import-tab.is-active {
  background: var(--bg-card, #ffffff);
  color: var(--text-main);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

html.dark .url-import-tab.is-active,
html[data-color-mode="dark"] .url-import-tab.is-active {
  background: rgba(255, 255, 255, 0.1);
}

.url-import-popover .popover-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 1px;
}

.url-import-popover .popover-body > input {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 11px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 12.5px;
  background: var(--bg-app);
  color: var(--text-main);
  outline: none;
  font-family: inherit;
  flex-shrink: 0;
}

.url-import-popover .popover-body > input:focus {
  border-color: var(--brand-primary, var(--accent-color));
}

.url-import-popover .url-import-html-textarea {
  position: static;
  top: auto;
  left: auto;
  width: 100%;
  height: auto;
  box-sizing: border-box;
  padding: 9px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.5;
  background: var(--bg-app);
  color: var(--text-main);
  outline: none;
  resize: vertical;
  min-height: 84px;
  max-height: 160px;
  overflow-y: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.url-import-popover .url-import-html-textarea:focus {
  border-color: var(--brand-primary, var(--accent-color));
}

.url-import-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 9px;
  background: var(--bg-app);
  border: 1px solid var(--border-color);
  flex-shrink: 0;
}

.url-import-check {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  line-height: 1.35;
  color: var(--text-main);
  cursor: pointer;
  user-select: none;
}

.url-import-check input[type="checkbox"] {
  width: 14px;
  height: 14px;
  padding: 0;
  margin: 0;
  accent-color: var(--brand-primary, #111827);
  cursor: pointer;
  flex-shrink: 0;
}

.url-import-storage-hint {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}

.url-import-storage-hint.is-ready {
  color: #2f7d5b;
}

html.dark .url-import-storage-hint.is-ready,
html[data-color-mode="dark"] .url-import-storage-hint.is-ready {
  color: #6ee7b7;
}

.url-import-inline-tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
  padding-top: 2px;
}

.url-import-link-btn {
  border: none;
  background: transparent;
  color: var(--accent-color, #2563eb);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  font-family: inherit;
  white-space: nowrap;
}

.url-import-link-btn:hover {
  text-decoration: underline;
}

.url-import-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.url-import-progress-text {
  font-size: 11.5px;
  color: var(--text-muted);
}

.url-import-progress-track {
  height: 5px;
  border-radius: 999px;
  background: var(--border-color);
  overflow: hidden;
}

.url-import-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--brand-primary, #111827);
  transition: width 0.25s ease;
}

.url-import-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 8px;
  background: rgba(220, 38, 38, 0.08);
  border: 1px solid rgba(220, 38, 38, 0.22);
  color: #b91c1c;
  font-size: 12px;
  line-height: 1.5;
  flex-shrink: 0;
}

html.dark .url-import-alert,
html[data-color-mode="dark"] .url-import-alert {
  background: rgba(239, 68, 68, 0.14);
  border-color: rgba(248, 113, 113, 0.28);
  color: #fca5a5;
}

.url-import-alert-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.url-import-alert-body p {
  margin: 0;
}

.url-import-alert-actions {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11.5px;
  opacity: 0.92;
}

.url-import-fallback-btn {
  align-self: flex-start;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}

.url-import-fallback-btn:hover {
  background: rgba(220, 38, 38, 0.1);
}

.url-import-popover .btn-submit-url {
  flex-shrink: 0;
  width: 100%;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border: none;
  padding: 9px 14px;
  border-radius: var(--btn-primary-radius, 10px);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: var(--btn-primary-shadow);
  transition: background-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s ease;
  font-family: inherit;
}

.url-import-popover .btn-submit-url:hover:not(:disabled) {
  background: var(--btn-primary-hover);
  box-shadow: var(--btn-primary-hover-shadow);
}

.url-import-popover .btn-submit-url:active:not(:disabled) {
  background: var(--btn-primary-active);
  transform: scale(0.985);
}

.url-import-popover .btn-submit-url:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  box-shadow: none;
}

.url-import-result-card {
  margin-top: 2px;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--border-color);
  background: var(--bg-app);
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.url-import-result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.url-import-result-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: #2f7d5b;
}

html.dark .url-import-result-badge,
html[data-color-mode="dark"] .url-import-result-badge {
  color: #6ee7b7;
}

.url-import-result-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.url-import-result-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.url-import-cover-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.url-import-cover-thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 2.35 / 1;
  max-height: 142px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  background: rgba(127, 127, 127, 0.08);
}

.url-import-cover-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.url-import-cover-tag {
  position: absolute;
  right: 6px;
  bottom: 6px;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  background: rgba(17, 24, 39, 0.72);
  color: #ffffff;
  backdrop-filter: blur(4px);
}

.url-import-cover-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.url-import-cover-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 4px;
  border-radius: 7px;
  border: 1px solid var(--border-color);
  background: var(--bg-card, #ffffff);
  color: var(--text-main);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
  font-family: inherit;
}

.url-import-cover-btn:hover {
  border-color: var(--text-muted);
}

html.dark .url-import-cover-btn,
html[data-color-mode="dark"] .url-import-cover-btn {
  background: rgba(255, 255, 255, 0.06);
}

.url-import-no-cover {
  font-size: 11.5px;
  color: var(--text-muted);
}

@media (pointer: coarse) {
  .url-import-popover .popover-body > input {
    font-size: 16px;
  }
}

@media (max-width: 640px), (max-height: 760px) {
  .url-import-popover {
    padding: 12px;
    gap: 8px;
  }
  .url-import-popover .popover-body {
    gap: 8px;
  }
  .url-import-popover .popover-body > input {
    padding: 8px 10px;
  }
  .url-import-options {
    padding: 8px 9px;
    gap: 5px;
  }
  .url-import-cover-thumb-wrap {
    max-height: 112px;
  }
  .url-import-result-card {
    padding: 9px 10px;
    gap: 6px;
  }
}

/* ── Tencent Zhuque AI Detection 3-Color Segment Highlights ── */
.codemirror-markdown-editor .cm-zhuque-human {
  background-color: rgba(191, 227, 180, 0.46);
  border-radius: 3px;
  padding: 1px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}

.codemirror-markdown-editor .cm-zhuque-suspected {
  background-color: rgba(245, 216, 169, 0.56);
  border-radius: 3px;
  padding: 1px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}

.codemirror-markdown-editor .cm-zhuque-ai {
  background-color: rgba(248, 196, 196, 0.60);
  border-radius: 3px;
  padding: 1px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}

.codemirror-markdown-editor .cm-zhuque-active {
  box-shadow: 0 0 0 1.5px rgba(59, 130, 246, 0.65);
}

.codemirror-markdown-editor .cm-zhuque-human.cm-zhuque-active {
  background-color: rgba(162, 214, 148, 0.62);
  box-shadow: 0 0 0 1.5px rgba(34, 154, 72, 0.72);
}

.codemirror-markdown-editor .cm-zhuque-suspected.cm-zhuque-active {
  background-color: rgba(245, 206, 142, 0.72);
  box-shadow: 0 0 0 1.5px rgba(217, 119, 6, 0.78);
}

.codemirror-markdown-editor .cm-zhuque-ai.cm-zhuque-active {
  background-color: rgba(246, 174, 174, 0.74);
  box-shadow: 0 0 0 1.5px rgba(220, 68, 68, 0.76);
}

html.dark .codemirror-markdown-editor .cm-zhuque-human,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-human {
  background-color: rgba(134, 210, 122, 0.22);
}

html.dark .codemirror-markdown-editor .cm-zhuque-suspected,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-suspected {
  background-color: rgba(245, 192, 108, 0.26);
}

html.dark .codemirror-markdown-editor .cm-zhuque-ai,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-ai {
  background-color: rgba(248, 134, 134, 0.28);
}

html.dark .codemirror-markdown-editor .cm-zhuque-active,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-active {
  box-shadow: 0 0 0 1.5px rgba(96, 165, 250, 0.78);
}

html.dark .codemirror-markdown-editor .cm-zhuque-human.cm-zhuque-active,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-human.cm-zhuque-active {
  background-color: rgba(134, 210, 122, 0.34);
  box-shadow: 0 0 0 1.5px rgba(74, 222, 128, 0.78);
}

html.dark .codemirror-markdown-editor .cm-zhuque-suspected.cm-zhuque-active,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-suspected.cm-zhuque-active {
  background-color: rgba(245, 192, 108, 0.38);
  box-shadow: 0 0 0 1.5px rgba(251, 191, 36, 0.85);
}

html.dark .codemirror-markdown-editor .cm-zhuque-ai.cm-zhuque-active,
html[data-color-mode="dark"] .codemirror-markdown-editor .cm-zhuque-ai.cm-zhuque-active {
  background-color: rgba(248, 134, 134, 0.40);
  box-shadow: 0 0 0 1.5px rgba(248, 113, 113, 0.85);
}
</style>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import {
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  FileCode,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Maximize2,
  MoveHorizontal
} from '@lucide/vue';
import 'katex/dist/katex.min.css';
import {
  getCompiledMarkdownHtml,
  getCompiledWeChatPreviewHtml,
  hasCompiledWeChatPreviewHtml
} from '../utils/previewCompiler';
import { themes } from '../utils/themePresets';
import { resolveEffectivePreviewStyles } from '../utils/previewStyles';
import { getCodeThemeStyles } from '../utils/codeThemes';
import { soundEngine } from '../utils/synthAudio';
import MaterialPopup from './MaterialPopup.vue';
import { normalizeBackgroundTemplateId } from '../utils/materialTemplates';
import { logger } from '../utils/logger.js';
import {
  createLruCache,
  hashStringPair,
  rewriteCachedMermaidSvgIds,
  previewHtmlNeedsPostProcess,
  hasLikelyLatexMath
} from '../utils/previewCache';
import {
  MERMAID_INIT_CONFIG,
  decodeMermaidCode,
  renderMathElementsWithKatex,
  renderMermaidNodeList
} from '../utils/mathAndMermaid';
import { createLightboxTouchController } from '../utils/lightboxPinchZoom';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';
import {
  adaptTextColorForDarkPreview,
  adaptSurfaceBgForDarkPreview,
  adaptBorderColorForDarkPreview,
  adaptCssForDarkPreview,
  adaptInlineHtmlStylesForDarkPreview,
} from '../utils/darkPreviewContrast';
import {
  resolvePreviewInspectMatch,
  getPreviewInspectLabel,
  getInspectSelectorForKey,
  computeOverlayBoxRect
} from '../utils/previewInspector';
import {
  computeMobileScreenMetric,
  DEFAULT_MOBILE_VIEWPORT_HEIGHT
} from '../utils/mobileScreenMetric';
import {
  hasActiveLocalFolderSession,
  isRelativeLocalImagePath,
  resolveLocalAssetBlobUrl
} from '../utils/localFolderStorage';
import {
  computeAdaptivePreviewDebounceMs,
  LARGE_DOC_PREVIEW_CONTENT_VISIBILITY_THRESHOLD
} from '../utils/editorPerformance';

const props = defineProps({
  docId: {
    type: String,
    default: ''
  },
  markdown: {
    type: String,
    default: ''
  },
  docTitle: {
    type: String,
    default: '未命名文档'
  },
  themeId: {
    type: String,
    default: 'raw-markdown'
  },
  codeThemeId: {
    type: String,
    default: 'mdnice-classic'
  },
  customStyles: {
    type: Object,
    default: () => ({})
  },
  imageOverrides: {
    type: Object,
    default: () => ({})
  },
  isWeChatMode: {
    type: Boolean,
    default: false
  },
  editorVisible: {
    type: Boolean,
    default: true
  },
  scrollPercentage: {
    type: Number,
    default: 0
  },
  activePane: {
    type: String,
    default: ''
  },
  interactive: {
    type: Boolean,
    default: true
  },
  inspectorActive: {
    type: Boolean,
    default: false
  },
  activeInspectKey: {
    type: String,
    default: ''
  },
  showQuickScroll: {
    type: Boolean,
    default: false
  },
  previewVisible: {
    type: Boolean,
    default: true
  },
  localDocDir: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['element-click', 'scroll', 'focusActive', 'update:customStyles', 'open-customizer']);

const wrapperRef = ref(null);
const previewContainerRef = ref(null);
const contentFrameRef = ref(null);
const wechatFrameRef = ref(null);
const phoneHeaderRef = ref(null);
const markdownBodyRef = ref(null);

const mobileScreenMetric = ref(
  computeMobileScreenMetric({
    hasContent: false,
    viewportHeight: 0,
    scrollHeight: 0
  })
);
let mobileMetricRaf = 0;
let mobileBodyResizeObserver = null;

function syncMobileScreenMetric() {
  if (!props.isWeChatMode || !renderedPreviewHtml.value || !wechatFrameRef.value) {
    mobileScreenMetric.value = computeMobileScreenMetric({
      hasContent: false,
      viewportHeight: 0,
      scrollHeight: 0
    });
    return;
  }

  const scroller = wechatFrameRef.value;
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(scroller) : null;
  const isInternalScroll = cs ? (cs.overflowY === 'auto' || cs.overflowY === 'scroll') : true;
  const viewportHeight =
    isInternalScroll && scroller.clientHeight > 0
      ? scroller.clientHeight
      : (typeof window !== 'undefined' && window.innerHeight > 0
        ? Math.max(480, Math.min(window.innerHeight - 100, DEFAULT_MOBILE_VIEWPORT_HEIGHT))
        : DEFAULT_MOBILE_VIEWPORT_HEIGHT);

  const headerEl = phoneHeaderRef.value;
  const headerHeight = headerEl ? headerEl.getBoundingClientRect().height + 12 : 0;
  const bodyEl = markdownBodyRef.value;
  const innerContentEl = bodyEl?.firstElementChild || bodyEl;
  const bodyContentHeight = innerContentEl ? innerContentEl.getBoundingClientRect().height : 0;
  const padTop = cs ? (parseFloat(cs.paddingTop) || 0) : 12;
  const padBottom = cs ? (parseFloat(cs.paddingBottom) || 0) : 24;
  const measuredContentHeight = headerHeight + bodyContentHeight + padTop + padBottom;

  mobileScreenMetric.value = computeMobileScreenMetric({
    hasContent: true,
    viewportHeight,
    scrollHeight: scroller.scrollHeight,
    measuredContentHeight
  });
}

function scheduleMobileScreenMetricSync() {
  if (typeof window === 'undefined') return;
  cancelAnimationFrame(mobileMetricRaf);
  mobileMetricRaf = requestAnimationFrame(() => {
    mobileMetricRaf = 0;
    syncMobileScreenMetric();
  });
}

function detectDarkColorMode() {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  return (
    document.documentElement.classList.contains('dark') ||
    document.documentElement.getAttribute('data-color-mode') === 'dark'
  );
}

const isDarkMode = ref(detectDarkColorMode());
const shouldAdaptDarkPreview = computed(() => isDarkMode.value);
let darkModeObserver = null;
let darkModeSyncRaf = 0;
let darkModeSyncTimer = 0;
let pendingDarkModeSync = false;

function hasVisibleModalOverlay() {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('.modal-overlay:not([style*="display: none"])'));
}

function flushPendingDarkModeSync() {
  if (!pendingDarkModeSync) return;
  if (hasVisibleModalOverlay()) return;
  pendingDarkModeSync = false;
  if (darkModeSyncRaf) {
    window.cancelAnimationFrame(darkModeSyncRaf);
    darkModeSyncRaf = 0;
  }
  darkModeSyncRaf = window.requestAnimationFrame(() => {
    darkModeSyncRaf = 0;
    const latest = detectDarkColorMode();
    if (latest !== isDarkMode.value) {
      isDarkMode.value = latest;
    }
  });
}

function syncDarkModeState() {
  const next = detectDarkColorMode();
  if (next === isDarkMode.value) {
    pendingDarkModeSync = false;
    return;
  }
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    isDarkMode.value = next;
    return;
  }
  if (darkModeSyncRaf) {
    window.cancelAnimationFrame(darkModeSyncRaf);
    darkModeSyncRaf = 0;
  }
  if (darkModeSyncTimer) {
    window.clearTimeout(darkModeSyncTimer);
    darkModeSyncTimer = 0;
  }
  // When Settings/Launchpad modal overlays the preview, hold off the heavy inline-HTML
  // dark-contrast rebuild (which replaces v-html and re-runs KaTeX/Mermaid) until the
  // modal closes so rapid theme toggles inside Settings stay 60fps.
  if (hasVisibleModalOverlay()) {
    pendingDarkModeSync = true;
    darkModeSyncTimer = window.setTimeout(() => {
      darkModeSyncTimer = 0;
      flushPendingDarkModeSync();
    }, 320);
    return;
  }
  pendingDarkModeSync = false;
  darkModeSyncRaf = window.requestAnimationFrame(() => {
    darkModeSyncRaf = 0;
    const latest = detectDarkColorMode();
    if (latest !== isDarkMode.value) {
      isDarkMode.value = latest;
    }
  });
}

// ── Preview-Only Reading Width State & Persistence ──
const PREVIEW_ONLY_WIDTH_KEY = 'nicemd_preview_only_width_v1';
const DEFAULT_PREVIEW_ONLY_WIDTH = 860;
const PREVIEW_WIDTH_PRESETS = [
  { key: '760', label: '标准', value: 760 },
  { key: '860', label: '适中', value: 860 },
  { key: '1060', label: '宽屏', value: 1060 },
  { key: 'full', label: '全宽', value: 'full' }
];

function loadSavedPreviewOnlyWidth() {
  try {
    const raw = localStorage.getItem(PREVIEW_ONLY_WIDTH_KEY);
    if (raw === 'full') return 'full';
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 600 && num <= 1400) {
      return Math.round(num);
    }
  } catch {}
  return DEFAULT_PREVIEW_ONLY_WIDTH;
}

const previewOnlyWidth = ref(loadSavedPreviewOnlyWidth());
const lastNumericPreviewWidth = ref(
  typeof previewOnlyWidth.value === 'number' ? previewOnlyWidth.value : DEFAULT_PREVIEW_ONLY_WIDTH
);

function savePreviewOnlyWidth(val) {
  previewOnlyWidth.value = val;
  if (typeof val === 'number') {
    lastNumericPreviewWidth.value = val;
  }
  try {
    localStorage.setItem(PREVIEW_ONLY_WIDTH_KEY, String(val));
  } catch {}
}

function handlePreviewWidthSliderInput(e) {
  const num = Number(e?.target?.value);
  if (Number.isFinite(num) && num >= 600 && num <= 1400) {
    savePreviewOnlyWidth(Math.round(num));
  }
}

const isPreviewOnlyDesktop = computed(() => !props.editorVisible && !props.isWeChatMode);

const previewOnlyMaxWidthCss = computed(() => {
  if (!isPreviewOnlyDesktop.value) return 'none';
  if (previewOnlyWidth.value === 'full') return '100%';
  return `${previewOnlyWidth.value}px`;
});

const previewOnlyWidthLabel = computed(() =>
  previewOnlyWidth.value === 'full' ? '100%' : `${previewOnlyWidth.value}px`
);

// ── Mermaid Hover Action Bar & Fullscreen Lightbox State ──
const hoveredMermaidEl = ref(null);
const hoveredMermaidPos = ref({ top: 0, right: 0, visible: false });
const mermaidLightboxOpen = ref(false);
const mermaidItems = ref([]);
const activeMermaidIndex = ref(0);
const mermaidZoom = ref(1);
const mermaidPan = ref({ x: 0, y: 0 });
const isMermaidPanning = ref(false);
const mermaidThumbsRef = ref(null);
let mermaidPanStart = { x: 0, y: 0 };
let mermaidPanOrigin = { x: 0, y: 0 };
let mermaidDidDrag = false;

const activeMermaidItem = computed(() => mermaidItems.value[activeMermaidIndex.value] || null);
const canSwitchMermaid = computed(() => mermaidItems.value.length > 1);

function extractNormalizedMermaidSvg(mermaidNode, index = 0) {
  const svgEl = mermaidNode?.querySelector?.('svg');
  if (!svgEl) return null;

  const clone = svgEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  let width = 0;
  let height = 0;
  const vbAttr = svgEl.getAttribute('viewBox');
  if (vbAttr) {
    const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = Math.ceil(parts[2]);
      height = Math.ceil(parts[3]);
    }
  }
  const rect = svgEl.getBoundingClientRect();
  if ((!width || !height) && rect.width > 0 && rect.height > 0) {
    width = Math.ceil(rect.width);
    height = Math.ceil(rect.height);
  }
  if (!width || !height) {
    width = 800;
    height = 480;
  }

  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.style.maxWidth = 'none';
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.background = '#ffffff';

  const xml = new XMLSerializer().serializeToString(clone);
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;

  return {
    index,
    width,
    height,
    xml,
    dataUrl,
    title: `流程图 ${index + 1}`
  };
}

function collectAllRenderedMermaids(targetEl = null) {
  const root = previewContainerRef.value;
  if (!root) return { list: [], targetIdx: 0 };
  const nodes = Array.from(root.querySelectorAll('.mermaid')).filter((el) => el.querySelector('svg'));
  const list = [];
  let targetIdx = 0;
  nodes.forEach((node, idx) => {
    const info = extractNormalizedMermaidSvg(node, idx);
    if (info) {
      if (node === targetEl) targetIdx = list.length;
      list.push(info);
    }
  });
  return { list, targetIdx };
}

function updateHoveredMermaidPosition(el) {
  if (!el || !wrapperRef.value || !el.isConnected) {
    hoveredMermaidPos.value.visible = false;
    return;
  }
  const wrapRect = wrapperRef.value.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  if (elRect.bottom <= wrapRect.top + 36 || elRect.top >= wrapRect.bottom - 36) {
    hoveredMermaidPos.value.visible = false;
    return;
  }
  hoveredMermaidPos.value = {
    top: Math.max(8, elRect.top - wrapRect.top + 8),
    right: Math.max(12, wrapRect.right - elRect.right + 8),
    visible: true
  };
}

// ── Interactive Preview Element Inspector Overlay ──
const hoveredInspectEl = ref(null);
const hoveredInspectKey = ref('');
const hoveredInspectLabel = ref('');
const selectedInspectEl = ref(null);
const selectedInspectKey = ref('');
const selectedInspectLabel = ref('');
const selectedInspectMatchIndex = ref(0);
const canvasInspectBox = ref(null);
const hoverInspectBox = ref(null);
const selectedInspectBox = ref(null);
const inspectOverlayStyle = ref(null);
let inspectSyncRaf = 0;
let inspectResizeObserver = null;

function queryInspectCandidates(rawKey) {
  const root = markdownBodyRef.value;
  if (!root || !rawKey || rawKey === 'body') return [];
  if (rawKey === 'global-widgets') {
    const slotted = Array.from(root.querySelectorAll('[data-widget-slot="header"], [data-widget-slot="footer"]'));
    if (slotted.length > 0) return slotted;
    return Array.from(root.querySelectorAll('[data-material="true"]')).filter((node) => {
      if (
        node.hasAttribute('data-heading') ||
        node.hasAttribute('data-table-material') ||
        node.hasAttribute('data-container') ||
        node.hasAttribute('data-code-block') ||
        node.classList?.contains('code-snippet__fix')
      ) {
        return false;
      }
      const tag = node.tagName?.toLowerCase();
      return tag !== 'blockquote' && tag !== 'hr' && tag !== 'pre' && tag !== 'code';
    });
  }
  const sel = getInspectSelectorForKey(rawKey);
  if (!sel) return [];
  return Array.from(root.querySelectorAll(sel)).filter((node) => {
    if (rawKey === 'inline-code' && node.closest('pre, [data-code-block="true"], .code-snippet__fix, .hljs')) {
      return false;
    }
    const matHost = node.closest('[data-material="true"]');
    if (!matHost) return true;
    const match = resolvePreviewInspectMatch(node, root);
    return match?.key === rawKey;
  });
}

function getActiveInspectViewportRect(wrapRect) {
  const previewRect = previewContainerRef.value?.getBoundingClientRect();
  if (!previewRect) return wrapRect;
  if (props.isWeChatMode && wechatFrameRef.value) {
    const phoneRect = wechatFrameRef.value.getBoundingClientRect();
    const left = Math.max(previewRect.left, phoneRect.left, wrapRect.left);
    const top = Math.max(previewRect.top, phoneRect.top, wrapRect.top);
    const right = Math.min(previewRect.right, phoneRect.right, wrapRect.right);
    const bottom = Math.min(previewRect.bottom, phoneRect.bottom, wrapRect.bottom);
    return {
      left,
      top,
      right,
      bottom,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top)
    };
  }
  const left = Math.max(previewRect.left, wrapRect.left);
  const top = Math.max(previewRect.top, wrapRect.top);
  const right = Math.min(previewRect.right, wrapRect.right);
  const bottom = Math.min(previewRect.bottom, wrapRect.bottom);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function buildClampedElementBox(el, vpRect) {
  if (!el || !el.isConnected || !vpRect || vpRect.width <= 0 || vpRect.height <= 0) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  if (rect.bottom <= vpRect.top + 8 || rect.top >= vpRect.bottom - 8) return null;
  if (rect.right <= vpRect.left + 8 || rect.left >= vpRect.right - 8) return null;
  const rawBox = computeOverlayBoxRect(rect, vpRect, 3);
  const left = Math.max(2, rawBox.left);
  const right = Math.min(Math.round(vpRect.width - 2), rawBox.left + rawBox.width);
  const width = Math.max(16, right - left);
  const top = Math.max(2, rawBox.top);
  const bottom = Math.min(Math.round(vpRect.height - 2), rawBox.top + rawBox.height);
  const height = Math.max(16, bottom - top);

  let badgeInside = false;
  let badgeBelow = false;
  let badgeRight = false;
  if (rawBox.top < 24) {
    if (bottom + 24 <= vpRect.height && height <= vpRect.height * 0.65) {
      badgeBelow = true;
    } else {
      badgeInside = true;
      badgeRight = true;
    }
  }

  return {
    left,
    top,
    width,
    height,
    badgeInside,
    badgeBelow,
    badgeRight
  };
}

function getInspectBadgeTop(box) {
  if (!box) return -999;
  if (box.badgeInside) return box.top + 4;
  if (box.badgeBelow) return box.top + box.height + 3;
  return box.top - 21;
}

function syncInspectBoxes() {
  if (!props.inspectorActive || !wrapperRef.value || !renderedPreviewHtml.value || !String(props.markdown || '').trim()) {
    inspectOverlayStyle.value = null;
    canvasInspectBox.value = null;
    hoverInspectBox.value = null;
    selectedInspectBox.value = null;
    return;
  }

  const wrapRect = wrapperRef.value.getBoundingClientRect();
  if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

  const vpRect = getActiveInspectViewportRect(wrapRect);
  if (vpRect.width <= 20 || vpRect.height <= 20) {
    inspectOverlayStyle.value = null;
    canvasInspectBox.value = null;
    hoverInspectBox.value = null;
    selectedInspectBox.value = null;
    return;
  }

  inspectOverlayStyle.value = {
    left: `${Math.round(vpRect.left - wrapRect.left)}px`,
    top: `${Math.round(vpRect.top - wrapRect.top)}px`,
    width: `${Math.round(vpRect.width)}px`,
    height: `${Math.round(vpRect.height)}px`
  };

  if (selectedInspectEl.value && selectedInspectEl.value.isConnected) {
    const sBox = buildClampedElementBox(selectedInspectEl.value, vpRect);
    selectedInspectBox.value = sBox
      ? { ...sBox, label: selectedInspectLabel.value || getPreviewInspectLabel(selectedInspectKey.value) }
      : null;
  } else {
    selectedInspectBox.value = null;
  }

  if (
    hoveredInspectEl.value &&
    hoveredInspectEl.value.isConnected &&
    hoveredInspectEl.value !== selectedInspectEl.value
  ) {
    const hBox = buildClampedElementBox(hoveredInspectEl.value, vpRect);
    hoverInspectBox.value = hBox
      ? { ...hBox, label: hoveredInspectLabel.value || getPreviewInspectLabel(hoveredInspectKey.value) }
      : null;
  } else {
    hoverInspectBox.value = null;
  }

  const canvasEl = markdownBodyRef.value?.querySelector('#nice') || markdownBodyRef.value || contentFrameRef.value;
  if (canvasEl && canvasEl.isConnected) {
    const cRect = canvasEl.getBoundingClientRect();
    if (
      cRect.width > 0 &&
      cRect.height > 0 &&
      cRect.bottom > vpRect.top + 12 &&
      cRect.top < vpRect.bottom - 12
    ) {
      const rawTop = Math.round(cRect.top - vpRect.top);
      const left = Math.max(2, Math.round(cRect.left - vpRect.left));
      const top = Math.max(2, rawTop);
      const right = Math.min(Math.round(vpRect.width - 2), Math.round(cRect.right - vpRect.left));
      const bottom = Math.min(Math.round(vpRect.height - 2), Math.round(cRect.bottom - vpRect.top));
      if (right - left > 20 && bottom - top > 20) {
        const badgeInside = rawTop < 24;
        const showBadge = rawTop >= -4 || selectedInspectKey.value === 'body';
        const cBadgeTop = badgeInside ? top + 4 : top - 21;
        const activeBadges = [selectedInspectBox.value, hoverInspectBox.value].filter(Boolean);
        const collidesTopLeft = activeBadges.some((b) => {
          if (b.badgeRight) return false;
          const bTop = getInspectBadgeTop(b);
          return Math.abs(bTop - cBadgeTop) < 24 && Math.abs(b.left - left) < 110;
        });
        canvasInspectBox.value = {
          left,
          top,
          width: right - left,
          height: bottom - top,
          badgeInside,
          badgeRight: collidesTopLeft || (badgeInside && rawTop < -4),
          showBadge
        };
      } else {
        canvasInspectBox.value = null;
      }
    } else {
      canvasInspectBox.value = null;
    }
  } else {
    canvasInspectBox.value = null;
  }
}

function scheduleInspectOverlaySync() {
  if (typeof requestAnimationFrame === 'undefined') {
    syncInspectBoxes();
    return;
  }
  cancelAnimationFrame(inspectSyncRaf);
  inspectSyncRaf = requestAnimationFrame(() => {
    syncInspectBoxes();
  });
}

function clearHoverInspect() {
  hoveredInspectEl.value = null;
  hoveredInspectKey.value = '';
  hoveredInspectLabel.value = '';
  hoverInspectBox.value = null;
}

function extractContentImageInfo(imgEl) {
  if (!imgEl || !imgEl.getAttribute) return null;
  const attrIdx = imgEl.getAttribute('data-easymd-img-index');
  let index = attrIdx !== null && attrIdx !== '' ? Number.parseInt(attrIdx, 10) : NaN;
  if (!Number.isInteger(index) || index < 0) {
    const candidates = queryInspectCandidates('img');
    const found = candidates.indexOf(imgEl);
    if (found >= 0) index = found;
  }
  if (!Number.isInteger(index) || index < 0) return null;
  const label = (imgEl.getAttribute('alt') || '').trim();
  return { index, label };
}

function rebindSelectedInspectElIfNeeded() {
  if (!props.inspectorActive) return;
  const key = selectedInspectKey.value || props.activeInspectKey;
  if (!key || key === 'body') {
    selectedInspectEl.value = null;
    return;
  }
  if (selectedInspectEl.value && selectedInspectEl.value.isConnected && markdownBodyRef.value?.contains(selectedInspectEl.value)) {
    return;
  }
  if (key === 'img') {
    const stamped = markdownBodyRef.value?.querySelector(`img[data-easymd-img-index="${selectedInspectMatchIndex.value}"]`);
    if (stamped) {
      selectedInspectEl.value = stamped;
      selectedInspectLabel.value = `图片 #${selectedInspectMatchIndex.value + 1}`;
      return;
    }
  }
  const candidates = queryInspectCandidates(key);
  if (candidates.length > 0) {
    const idx = Math.min(Math.max(0, selectedInspectMatchIndex.value), candidates.length - 1);
    selectedInspectEl.value = candidates[idx];
    selectedInspectLabel.value = key === 'img' ? `图片 #${idx + 1}` : getPreviewInspectLabel(key);
  } else {
    selectedInspectEl.value = null;
  }
}

function handlePreviewMouseMove(e) {
  const target = e.target;
  if (!target || !target.closest) return;
  if (target.closest('.mermaid-hover-toolbar')) return;

  const mEl = target.closest('.mermaid');
  if (mEl && mEl.querySelector('svg')) {
    if (hoveredMermaidEl.value !== mEl || !hoveredMermaidPos.value.visible) {
      hoveredMermaidEl.value = mEl;
      updateHoveredMermaidPosition(mEl);
    }
  } else if (hoveredMermaidEl.value) {
    hoveredMermaidEl.value = null;
    hoveredMermaidPos.value.visible = false;
  }

  if (
    props.inspectorActive &&
    props.interactive &&
    renderedPreviewHtml.value &&
    String(props.markdown || '').trim() &&
    !target.closest('.preview-width-floating-bar') &&
    markdownBodyRef.value?.contains(target)
  ) {
    const match = resolvePreviewInspectMatch(target, markdownBodyRef.value);
    if (match && match.el) {
      if (hoveredInspectEl.value !== match.el) {
        hoveredInspectEl.value = match.el;
        hoveredInspectKey.value = match.key;
        const imgInfo = match.key === 'img' ? extractContentImageInfo(match.el) : null;
        hoveredInspectLabel.value = imgInfo ? `图片 #${imgInfo.index + 1}` : match.label;
        scheduleInspectOverlaySync();
      }
      return;
    }
  }

  if (hoveredInspectEl.value) {
    clearHoverInspect();
  }
}

function handlePreviewMouseLeave() {
  hoveredMermaidEl.value = null;
  hoveredMermaidPos.value.visible = false;
  clearHoverInspect();
}

const mermaidTouchCtrl = createLightboxTouchController({
  getZoom: () => mermaidZoom.value,
  getPan: () => mermaidPan.value,
  setZoom: (z) => { mermaidZoom.value = z; },
  setPan: (p) => { mermaidPan.value = p; },
  setInteracting: (active) => { isMermaidPanning.value = active; },
  onSwipePrev: showPrevMermaid,
  onSwipeNext: showNextMermaid,
  minZoom: 0.75,
  maxZoom: 6
});

function openMermaidLightboxFromEl(mermaidEl) {
  const { list, targetIdx } = collectAllRenderedMermaids(mermaidEl);
  if (!list.length) return;
  soundEngine.playClick();
  mermaidTouchCtrl.reset();
  mermaidItems.value = list;
  activeMermaidIndex.value = targetIdx;
  mermaidZoom.value = 1;
  mermaidPan.value = { x: 0, y: 0 };
  mermaidLightboxOpen.value = true;
  hoveredMermaidEl.value = null;
  hoveredMermaidPos.value.visible = false;
}

function closeMermaidLightbox() {
  cleanupMermaidPanListeners();
  mermaidTouchCtrl.reset();
  mermaidLightboxOpen.value = false;
  mermaidZoom.value = 1;
  mermaidPan.value = { x: 0, y: 0 };
}

function selectMermaidAt(idx) {
  if (idx < 0 || idx >= mermaidItems.value.length) return;
  soundEngine.playClick();
  mermaidTouchCtrl.reset();
  activeMermaidIndex.value = idx;
  mermaidZoom.value = 1;
  mermaidPan.value = { x: 0, y: 0 };
  nextTick(() => {
    const container = mermaidThumbsRef.value;
    if (!container) return;
    const activeBtn = container.querySelector('.editor-lightbox-thumb-btn.is-active');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  });
}

function showPrevMermaid() {
  if (!canSwitchMermaid.value) return;
  const len = mermaidItems.value.length;
  selectMermaidAt((activeMermaidIndex.value - 1 + len) % len);
}

function showNextMermaid() {
  if (!canSwitchMermaid.value) return;
  const len = mermaidItems.value.length;
  selectMermaidAt((activeMermaidIndex.value + 1) % len);
}

function stepMermaidZoom(delta) {
  const next = Math.max(0.25, Math.min(6, Math.round((mermaidZoom.value + delta) * 100) / 100));
  mermaidZoom.value = next;
  if (next === 1) {
    mermaidPan.value = { x: 0, y: 0 };
  }
}

function resetMermaidView() {
  mermaidZoom.value = 1;
  mermaidPan.value = { x: 0, y: 0 };
}

function handleMermaidWheel(e) {
  const delta = e.deltaY < 0 ? 0.2 : -0.2;
  stepMermaidZoom(delta);
}

function onMermaidPointerMove(e) {
  if (!isMermaidPanning.value) return;
  const dx = e.clientX - mermaidPanStart.x;
  const dy = e.clientY - mermaidPanStart.y;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
    mermaidDidDrag = true;
  }
  mermaidPan.value = {
    x: mermaidPanOrigin.x + dx,
    y: mermaidPanOrigin.y + dy
  };
}

function cleanupMermaidPanListeners() {
  isMermaidPanning.value = false;
  window.removeEventListener('pointermove', onMermaidPointerMove);
  window.removeEventListener('pointerup', cleanupMermaidPanListeners);
  window.removeEventListener('pointercancel', cleanupMermaidPanListeners);
}

function startMermaidPan(e) {
  if (e.pointerType === 'touch') return;
  if (e.button !== 0) return;
  mermaidDidDrag = false;
  isMermaidPanning.value = true;
  mermaidPanStart = { x: e.clientX, y: e.clientY };
  mermaidPanOrigin = { ...mermaidPan.value };
  window.addEventListener('pointermove', onMermaidPointerMove);
  window.addEventListener('pointerup', cleanupMermaidPanListeners);
  window.addEventListener('pointercancel', cleanupMermaidPanListeners);
}

function handleMermaidImgClick() {
  if (mermaidTouchCtrl.shouldSuppressClick()) return;
  if (mermaidDidDrag) {
    mermaidDidDrag = false;
    return;
  }
  if (mermaidZoom.value < 1.75) {
    mermaidZoom.value = 2;
  } else {
    resetMermaidView();
  }
}

function sanitizeFileBaseName(raw) {
  const cleaned = String(raw || 'mermaid')
    .replace(/[\\/:*?"<>|]/g, '-')
    .trim();
  return cleaned || 'mermaid';
}

function downloadMermaidSvg(item = activeMermaidItem.value) {
  if (!item?.xml) return;
  soundEngine.playClick();
  const baseName = sanitizeFileBaseName(props.docTitle);
  const filename = `${baseName}-流程图${(item.index ?? 0) + 1}.svg`;
  const blob = new Blob([item.xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadMermaidPng(item = activeMermaidItem.value) {
  if (!item?.dataUrl) return;
  soundEngine.playClick();
  const baseName = sanitizeFileBaseName(props.docTitle);
  const filename = `${baseName}-流程图${(item.index ?? 0) + 1}.png`;

  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = item.dataUrl;
    });

    const pad = 28;
    const rawW = (item.width || img.naturalWidth || 800) + pad * 2;
    const rawH = (item.height || img.naturalHeight || 480) + pad * 2;
    const maxDim = Math.max(rawW, rawH);
    const scale = Math.min(3, Math.max(1.5, Math.floor((4096 / maxDim) * 10) / 10));

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rawW * scale);
    canvas.height = Math.round(rawH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rawW, rawH);
    ctx.drawImage(img, pad, pad, rawW - pad * 2, rawH - pad * 2);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Canvas toBlob empty');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    logger.warn('[ArticlePreview] PNG export fallback to SVG:', err);
    downloadMermaidSvg(item);
  }
}

function handleHoverMermaidDownloadPng() {
  if (!hoveredMermaidEl.value) return;
  const { list, targetIdx } = collectAllRenderedMermaids(hoveredMermaidEl.value);
  const item = list[targetIdx] || extractNormalizedMermaidSvg(hoveredMermaidEl.value, 0);
  if (item) downloadMermaidPng(item);
}

function handleHoverMermaidDownloadSvg() {
  if (!hoveredMermaidEl.value) return;
  const { list, targetIdx } = collectAllRenderedMermaids(hoveredMermaidEl.value);
  const item = list[targetIdx] || extractNormalizedMermaidSvg(hoveredMermaidEl.value, 0);
  if (item) downloadMermaidSvg(item);
}

// Material Replacement Popup state
const materialPopupVisible = ref(false);
const currentPopupKey = ref('h1');
const currentPopupPos = ref({ x: 0, y: 0 });

const materialSupportedTags = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'callout', 'hr', 'u', 'ul', 'ol', 'li', 'table', 'tables'];

function handlePopupSelect({ key, templateId }) {
  const newStyles = JSON.parse(JSON.stringify(props.customStyles || {}));
  if (!newStyles[key]) newStyles[key] = {};
  newStyles[key].materialTemplateId = templateId;
  emit('update:customStyles', newStyles);
  materialPopupVisible.value = false;
  clearActivePreviewTarget();
}

function handlePopupPrefixUpdate({ key, prefix }) {
  const newStyles = JSON.parse(JSON.stringify(props.customStyles || {}));
  if (!newStyles[key]) newStyles[key] = {};
  newStyles[key].materialPrefix = prefix;
  emit('update:customStyles', newStyles);
}

function handlePopupOpenCustomizer(key) {
  materialPopupVisible.value = false;
  clearActivePreviewTarget();
  emit('open-customizer', key);
}

const activeCustomStyles = computed(() => {
  const themeObj = themes.find(t => t.id === props.themeId);
  return resolveEffectivePreviewStyles(props.customStyles, themeObj);
});

const customStyleVars = computed(() => {
  const s = activeCustomStyles.value || {};
  const vars = {};
  if (props.themeId === 'raw-markdown') {
    vars['--ct-body-size'] = '15px';
    vars['--ct-p-size'] = '15px';
  }
  if (s.body?.color) {
    vars['--ct-body-color'] = s.body.color;
    if (!s.p?.color) vars['--ct-p-color'] = s.body.color;
    if (!s.li?.color) vars['--ct-li-color'] = s.body.color;
  }
  if (s.body?.backgroundColor) vars['--ct-body-bg'] = s.body.backgroundColor;
  if (s.body?.padding) vars['--ct-body-padding'] = s.body.padding;
  if (s.body?.fontSize) vars['--ct-body-size'] = s.body.fontSize;
  if (s.body?.lineHeight) vars['--ct-body-lineheight'] = s.body.lineHeight;
  if (s.body?.letterSpacing) vars['--ct-body-spacing'] = s.body.letterSpacing;
  if (s.body?.fontFamily) vars['--ct-body-font'] = s.body.fontFamily;

  if (s.h1?.color) vars['--ct-h1-color'] = s.h1.color;
  if (s.h1?.fontSize) vars['--ct-h1-size'] = s.h1.fontSize;
  if (s.h1?.fontWeight) vars['--ct-h1-weight'] = s.h1.fontWeight;

  if (s.h2?.color) vars['--ct-h2-color'] = s.h2.color;
  if (s.h2?.fontSize) vars['--ct-h2-size'] = s.h2.fontSize;
  if (s.h2?.fontWeight) vars['--ct-h2-weight'] = s.h2.fontWeight;

  if (s.h3?.color) vars['--ct-h3-color'] = s.h3.color;
  if (s.h3?.fontSize) vars['--ct-h3-size'] = s.h3.fontSize;
  if (s.h3?.fontWeight) vars['--ct-h3-weight'] = s.h3.fontWeight;

  if (s.h4?.color) vars['--ct-h4-color'] = s.h4.color;
  if (s.h4?.fontSize) vars['--ct-h4-size'] = s.h4.fontSize;
  if (s.h4?.fontWeight) vars['--ct-h4-weight'] = s.h4.fontWeight;

  if (s.h5?.color) vars['--ct-h5-color'] = s.h5.color;
  if (s.h5?.fontSize) vars['--ct-h5-size'] = s.h5.fontSize;
  if (s.h5?.fontWeight) vars['--ct-h5-weight'] = s.h5.fontWeight;

  if (s.h6?.color) vars['--ct-h6-color'] = s.h6.color;
  if (s.h6?.fontSize) vars['--ct-h6-size'] = s.h6.fontSize;
  if (s.h6?.fontWeight) vars['--ct-h6-weight'] = s.h6.fontWeight;

  if (s.p?.color) vars['--ct-p-color'] = s.p.color;
  if (s.p?.fontSize) vars['--ct-p-size'] = s.p.fontSize;
  if (s.p?.lineHeight) vars['--ct-p-lineheight'] = s.p.lineHeight;
  if (s.p?.letterSpacing) vars['--ct-p-spacing'] = s.p.letterSpacing;
  if (s.p?.textIndent) vars['--ct-p-indent'] = s.p.textIndent;
  if (s.p?.textAlign) vars['--ct-p-align'] = s.p.textAlign;
  if (s.p?.marginBottom) vars['--ct-p-margin-bottom'] = s.p.marginBottom;

  if (s.li?.color) vars['--ct-li-color'] = s.li.color;

  if (s.blockquote?.borderLeftColor) vars['--ct-bq-border'] = s.blockquote.borderLeftColor;
  if (s.blockquote?.backgroundColor) vars['--ct-bq-bg'] = s.blockquote.backgroundColor;
  if (s.blockquote?.textColor) vars['--ct-bq-text'] = s.blockquote.textColor;

  if (s.code?.backgroundColor) vars['--ct-code-bg'] = s.code.backgroundColor;
  if (s.code?.color) vars['--ct-code-color'] = s.code.color;
  if (s.code?.borderRadius) vars['--ct-inline-code-radius'] = s.code.borderRadius;
  if (s.code?.fontSize) vars['--ct-code-size'] = s.code.fontSize;
  if (s.code?.lineHeight) vars['--ct-code-lineheight'] = s.code.lineHeight;
  if (s.code?.letterSpacing) vars['--ct-code-spacing'] = s.code.letterSpacing;
  if (s.code?.fontFamily) vars['--ct-code-font'] = s.code.fontFamily;

  if (s.pre?.backgroundColor) vars['--ct-pre-bg'] = s.pre.backgroundColor;

  if (s.strong?.color) vars['--ct-strong-color'] = s.strong.color;
  if (s.strong?.fontWeight) vars['--ct-strong-weight'] = s.strong.fontWeight;

  if (s.img?.borderRadius) vars['--ct-img-radius'] = s.img.borderRadius;

  if (shouldAdaptDarkPreview.value) {
    const textVarKeys = [
      '--ct-body-color',
      '--ct-p-color',
      '--ct-li-color',
      '--ct-h1-color',
      '--ct-h2-color',
      '--ct-h3-color',
      '--ct-h4-color',
      '--ct-h5-color',
      '--ct-h6-color',
      '--ct-bq-text',
      '--ct-code-color',
      '--ct-strong-color',
    ];
    for (const k of textVarKeys) {
      if (vars[k]) vars[k] = adaptTextColorForDarkPreview(vars[k]);
    }
    if (vars['--ct-bq-border']) {
      vars['--ct-bq-border'] = adaptBorderColorForDarkPreview(vars['--ct-bq-border'], true);
    }
    if (vars['--ct-bq-bg']) {
      vars['--ct-bq-bg'] = adaptSurfaceBgForDarkPreview(vars['--ct-bq-bg'], false);
    }
    if (vars['--ct-code-bg']) {
      vars['--ct-code-bg'] = adaptSurfaceBgForDarkPreview(vars['--ct-code-bg'], false);
    }
    delete vars['--ct-body-bg'];
  }

  return vars;
});

const injectedCustomCss = computed(() => {
  const css = activeCustomStyles.value?.customCss || '';
  if (!css || typeof css !== 'string') return '';

  // 1. Strip all CSS comments first so comments never pollute or corrupt selectors
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

  // 2. Strip prefix aliases (#easymd, #nice, xiaofu, .markdown-body, .wechat-body)
  const cleaned = noComments.replace(/(?:#(?:easymd|nice)|xiaofu|\.markdown-body|\.wechat-body)\s*/g, ' ').trim();
  if (!cleaned) return '';

  // Universal isolation selector: strictly exclude material blocks, math formulas, and Mermaid SVG descendants
  const NOT_MAT = ':not([data-material="true"]):not([data-material="true"] *):not([data-material]):not([data-material] *):not(.material-block):not(.material-block *):not(.mermaid):not(.mermaid *):not(.math-inline):not(.math-inline *):not(.math-block):not(.math-block *):not(.math-inline-img):not(.math-block-img):not([data-katex]):not(.katex):not(.katex *)';

  // Map selectors so they ONLY apply inside preview-body or wechat-body (never leaking to the editor)
  return cleaned.replace(/([^{}]+)\{([^}]+)\}/g, (m, selector, body) => {
    const rawSelectors = selector.split(',');
    const mapped = rawSelectors.map(s => {
      const tag = s.trim();
      if (!tag || tag === 'body' || tag === '#easymd' || tag === '#nice' || tag === '.markdown-body' || tag === ':scope') {
        return `.preview-body${NOT_MAT}, .wechat-body${NOT_MAT}, .wechat-body > section:first-child${NOT_MAT}, .tc-rendered-paper${NOT_MAT}`;
      }
      if (tag.startsWith('.')) {
        return `.preview-body ${tag}${NOT_MAT}, .wechat-body ${tag}${NOT_MAT}, .tc-rendered-paper ${tag}${NOT_MAT}`;
      }
      if (/^h[1-6]$/i.test(tag)) {
        const h = tag.toLowerCase();
        return `.preview-body ${h}${NOT_MAT}, .preview-body [data-heading="${h}"]${NOT_MAT}, .preview-body [data-heading="${h}"] > .content${NOT_MAT}, .wechat-body ${h}${NOT_MAT}, .wechat-body [data-heading="${h}"]${NOT_MAT}, .wechat-body [data-heading="${h}"] > .content${NOT_MAT}, .phone-screen-scroll ${h}${NOT_MAT}, .phone-screen-scroll [data-heading="${h}"]${NOT_MAT}, .tc-rendered-paper ${h}${NOT_MAT}, .tc-rendered-paper [data-heading="${h}"]${NOT_MAT}`;
      }
      if (tag === 'blockquote') {
        return `.preview-body blockquote${NOT_MAT}, .wechat-body blockquote${NOT_MAT}, .phone-screen-scroll blockquote${NOT_MAT}, .tc-rendered-paper blockquote${NOT_MAT}`;
      }
      if (tag === 'hr') {
        return `.preview-body hr${NOT_MAT}, .wechat-body hr${NOT_MAT}, .phone-screen-scroll hr${NOT_MAT}, .tc-rendered-paper hr${NOT_MAT}`;
      }
      if (tag === 'p') {
        return `.preview-body p${NOT_MAT}, .wechat-body p${NOT_MAT}, .phone-screen-scroll p${NOT_MAT}, .tc-rendered-paper p${NOT_MAT}`;
      }
      if (tag === 'code') {
        return `.preview-body code${NOT_MAT}:not([data-code-block="true"]):not(.code-snippet__fix), .preview-body span[data-tag="code"]${NOT_MAT}, .wechat-body code${NOT_MAT}:not([data-code-block="true"]):not(.code-snippet__fix)`;
      }
      if (tag === 'pre') {
        return `.preview-body pre${NOT_MAT}:not([data-code-block="true"]), .wechat-body pre${NOT_MAT}:not([data-code-block="true"])`;
      }
      if (tag === 'table' || tag === 'th' || tag === 'td') {
        return `.preview-body ${tag}${NOT_MAT}, .wechat-body ${tag}${NOT_MAT}, .tc-rendered-paper ${tag}${NOT_MAT}`;
      }
      if (tag === 'ul' || tag === 'ol' || tag === 'li') {
        return `.preview-body ${tag}${NOT_MAT}, .wechat-body ${tag}${NOT_MAT}, .tc-rendered-paper ${tag}${NOT_MAT}`;
      }
      if (tag === 'img') {
        return `.preview-body img${NOT_MAT}, .wechat-body img${NOT_MAT}, .tc-rendered-paper img${NOT_MAT}`;
      }
      if (tag === 'u' || tag === 'ins') {
        return `.preview-body ${tag}${NOT_MAT}, .preview-body span[data-tag="${tag}"]${NOT_MAT}, .wechat-body ${tag}${NOT_MAT}, .wechat-body span[data-tag="${tag}"]${NOT_MAT}, .phone-screen-scroll ${tag}${NOT_MAT}, .phone-screen-scroll span[data-tag="${tag}"]${NOT_MAT}, .tc-rendered-paper ${tag}${NOT_MAT}, .tc-rendered-paper span[data-tag="${tag}"]${NOT_MAT}`;
      }
      return `.preview-body ${tag}${NOT_MAT}, .wechat-body ${tag}${NOT_MAT}, .phone-screen-scroll ${tag}${NOT_MAT}, .tc-rendered-paper ${tag}${NOT_MAT}`;
    }).filter(Boolean);

    // Append !important to declarations so custom CSS overrides base inline styles while preserving materials
    const importantBody = body.split(';')
      .map(line => {
        const trimmed = line.trim();
        if (!trimmed) return '';
        if (trimmed.includes('!important')) return trimmed;
        return `${trimmed} !important`;
      })
      .filter(Boolean)
      .join('; ');

    return `${mapped.join(', ')} {\n${importantBody}\n}`;
  });
});

const effectiveInjectedCustomCss = computed(() => {
  const css = injectedCustomCss.value;
  if (!css) return '';
  return shouldAdaptDarkPreview.value ? adaptCssForDarkPreview(css) : css;
});

const activeThemeStyles = computed(() => {
  const theme = themes.find(t => t.id === props.themeId) || themes[0];
  const s = { ...(theme.styles || {}) };
  delete s['--bg-app'];
  delete s['--bg-editor'];
  delete s['--bg-preview'];
  delete s['--bg-card'];
  delete s['--bg-header'];
  delete s['--bg-sidebar'];
  delete s['--bg-toolbar'];
  delete s['--border-color'];
  delete s['--text-main'];
  delete s['--text-muted'];
  delete s['--shadow-sm'];
  delete s['--shadow-md'];
  return s;
});

const effectiveCodeThemeId = computed(() => {
  return props.customStyles?.code?.codeThemeId || props.codeThemeId || 'mdnice-classic';
});

const codeThemeStyles = computed(() => getCodeThemeStyles(effectiveCodeThemeId.value));
const markdownBodyStyles = computed(() => ({
  ...codeThemeStyles.value,
  ...(normalizeBackgroundTemplateId(activeCustomStyles.value?.body?.backgroundTexture || activeCustomStyles.value?.body?.materialTemplateId) === 'none'
    ? { backgroundImage: 'none' }
    : {})
}));

const mermaidSvgCache = createLruCache(40);
let mermaidCacheHitSeq = 0;

const debouncedMarkdown = ref(props.markdown || '');
let mdDebounceTimer = null;
let docSwitchRaf = 0;
let lastPreviewDocId = props.docId;

watch([() => props.docId, () => props.markdown, () => props.previewVisible], ([newDocId, newVal, isVisible]) => {
  const nextText = newVal || '';
  const docSwitched = newDocId !== lastPreviewDocId;
  lastPreviewDocId = newDocId;

  if (mdDebounceTimer) {
    clearTimeout(mdDebounceTimer);
    mdDebounceTimer = null;
  }
  if (docSwitchRaf) {
    cancelAnimationFrame(docSwitchRaf);
    docSwitchRaf = 0;
  }

  // In single-pane live editing mode the preview pane is hidden: skip heavy markdown/WeChat compilation.
  if (!isVisible) {
    return;
  }

  if (debouncedMarkdown.value === nextText) {
    return;
  }

  if (docSwitched) {
    const isWarm = hasCompiledWeChatPreviewHtml({
      markdown: nextText,
      themeId: props.themeId,
      codeThemeId: effectiveCodeThemeId.value,
      customStyles: activeCustomStyles.value,
      imageOverrides: props.imageOverrides
    });
    if (isWarm) {
      debouncedMarkdown.value = nextText;
      return;
    }
    // Uncached tab switch: yield one frame so the tab bar + glider paint first without click jank.
    docSwitchRaf = requestAnimationFrame(() => {
      docSwitchRaf = 0;
      debouncedMarkdown.value = nextText;
    });
    return;
  }

  // Adaptive debounce keeps typing instant on medium & large documents.
  const debounceMs = computeAdaptivePreviewDebounceMs(nextText.length);
  mdDebounceTimer = setTimeout(() => {
    debouncedMarkdown.value = nextText;
  }, debounceMs);
}, { immediate: true });

onBeforeUnmount(() => {
  if (mdDebounceTimer) clearTimeout(mdDebounceTimer);
  if (docSwitchRaf) cancelAnimationFrame(docSwitchRaf);
});

const isLargePreviewDoc = computed(
  () => !props.isWeChatMode && (debouncedMarkdown.value?.length || 0) > LARGE_DOC_PREVIEW_CONTENT_VISIBILITY_THRESHOLD
);

const compiledHtml = computed(() => getCompiledMarkdownHtml(debouncedMarkdown.value));

const wechatStyledHtml = computed(() => {
  const md = debouncedMarkdown.value;
  if (!md) return '';
  return getCompiledWeChatPreviewHtml({
    markdown: md,
    themeId: props.themeId,
    codeThemeId: effectiveCodeThemeId.value,
    customStyles: activeCustomStyles.value,
    imageOverrides: props.imageOverrides
  });
});

const darkAdaptedPreviewCache = createLruCache(40);

const renderedPreviewHtml = computed(() => {
  const html = wechatStyledHtml.value;
  if (!html) return '';
  if (!shouldAdaptDarkPreview.value) return html;
  const cacheKey = hashStringPair(html);
  const cached = darkAdaptedPreviewCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const adapted = adaptInlineHtmlStylesForDarkPreview(html);
  darkAdaptedPreviewCache.set(cacheKey, adapted);
  return adapted;
});

watch(() => props.isWeChatMode, () => {
  nextTick(() => {
    const el = getScrollableElement();
    if (el) {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 0) {
        el.scrollTop = props.scrollPercentage * maxScroll;
      }
    }
  });
});

// ── Lazy heavy renderers (item 3) ──
// KaTeX (~260kB) and Mermaid (~600kB + diagram chunks) used to load with
// the preview on every page load. They are now fetched on demand: KaTeX
// only when the rendered text contains math delimiters, Mermaid only when
// the document contains a mermaid block. The KaTeX CSS stays a static
// import so math never flashes unstyled once loaded.
let katexLib = null;
let katexAutoRender = null;
let mermaidLib = null;
async function loadKatexSuite() {
  if (!katexLib) {
    katexLib = (await import('katex')).default;
  }
  if (!katexAutoRender) {
    katexAutoRender = (await import('katex/dist/contrib/auto-render.js')).default;
  }
  return { katexLib, katexAutoRender };
}
async function loadMermaid() {
  if (!mermaidLib) {
    mermaidLib = (await import('mermaid')).default;
    mermaidLib.initialize(MERMAID_INIT_CONFIG);
  }
  return mermaidLib;
}

// Render KaTeX math formulas and Mermaid charts dynamically
let renderRunSeq = 0;

const renderMathAndCharts = async () => {
  const seq = ++renderRunSeq;
  const html = renderedPreviewHtml.value || '';
  const { mayHaveMermaid, mayHaveMath } = previewHtmlNeedsPostProcess(html);
  if (!mayHaveMermaid && !mayHaveMath) {
    if (props.isWeChatMode) {
      scheduleMobileScreenMetricSync();
    }
    return;
  }

  await nextTick();
  // Yield past the immediate paint frame so offsetWidth/KaTeX/Mermaid don't force layout thrash before tab glider paints.
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (seq !== renderRunSeq || !previewContainerRef.value) return;

  // 1. Hydrate cached Mermaid SVGs immediately in the first paint frame before any async work
  const uncachedNodes = [];
  if (mayHaveMermaid) {
    try {
      const mermaidNodes = previewContainerRef.value.querySelectorAll('.mermaid');
      if (mermaidNodes.length > 0) {
        mermaidNodes.forEach((node) => {
          if (!node || !node.isConnected) return;
          if (node.offsetWidth === 0 && node.offsetHeight === 0 && node.offsetParent === null) {
            return;
          }
          const originalCode = node.getAttribute('data-original-code');
          const decodedCode = decodeMermaidCode(originalCode, node.textContent || '');
          const trimmedCode = decodedCode.trim();
          if (!trimmedCode) return;

          const cachedSvg = mermaidSvgCache.get(trimmedCode);
          if (cachedSvg) {
            node.innerHTML = rewriteCachedMermaidSvgIds(cachedSvg, `${++mermaidCacheHitSeq}`);
            node.setAttribute('data-processed', 'true');
            node.removeAttribute('data-mermaid-error');
            return;
          }

          node.textContent = decodedCode;
          node.removeAttribute('data-processed');
          node.removeAttribute('data-mermaid-error');
          uncachedNodes.push({ node, code: trimmedCode });
        });
      }
    } catch (err) {
      logger.warn('[ArticlePreview] Mermaid cache hydration error:', err);
    }
  }

  // 2. Render KaTeX Math when [data-latex] wrappers or LaTeX delimiters are present
  if (mayHaveMath) {
    try {
      const container = previewContainerRef.value;
      const hasMathWrapper = Boolean(container.querySelector('.math-inline, .math-block'));
      const text = hasMathWrapper ? '' : (container.textContent || '');
      if (hasMathWrapper || hasLikelyLatexMath(text)) {
        const { katexLib: katexMod, katexAutoRender: autoRenderFn } = await loadKatexSuite();
        if (seq !== renderRunSeq || !previewContainerRef.value) return;
        renderMathElementsWithKatex(previewContainerRef.value, katexMod, autoRenderFn);
      }
    } catch (err) {
      logger.warn('[ArticlePreview] KaTeX render error:', err);
    }
  }

  // 3. Render remaining uncached Mermaid diagrams individually (supports all Mermaid 11 diagram types cleanly)
  try {
    if (seq !== renderRunSeq || !previewContainerRef.value || uncachedNodes.length === 0) return;
    const mermaid = await loadMermaid();
    if (seq !== renderRunSeq || !previewContainerRef.value) return;
    await renderMermaidNodeList(mermaid, uncachedNodes, {
      cache: mermaidSvgCache,
      shouldAbort: () => seq !== renderRunSeq || !previewContainerRef.value
    });
  } catch (err) {
    logger.warn('[ArticlePreview] Mermaid render error:', err);
  } finally {
    if (seq === renderRunSeq && props.isWeChatMode) {
      scheduleMobileScreenMetricSync();
    }
  }
};

function syncPreviewOverlaysAndMetrics() {
  nextTick(() => {
    if (props.inspectorActive) {
      rebindSelectedInspectElIfNeeded();
      scheduleInspectOverlaySync();
    }
    if (props.isWeChatMode) {
      scheduleMobileScreenMetricSync();
    }
  });
}

async function resolveLocalRelativeImages() {
  if (!hasActiveLocalFolderSession()) return;
  await nextTick();
  const container = previewContainerRef.value;
  if (!container) return;
  const imgs = container.querySelectorAll('img[src]');
  for (const img of imgs) {
    const rawSrc = img.getAttribute('data-local-orig-src') || img.getAttribute('src') || '';
    if (!isRelativeLocalImagePath(rawSrc)) continue;
    const blobUrl = await resolveLocalAssetBlobUrl(rawSrc, props.localDocDir || '');
    if (blobUrl && img.getAttribute('src') !== blobUrl) {
      if (!img.getAttribute('data-local-orig-src')) {
        img.setAttribute('data-local-orig-src', rawSrc);
      }
      img.setAttribute('src', blobUrl);
    }
  }
}

watch(renderedPreviewHtml, () => {
  renderMathAndCharts();
  void resolveLocalRelativeImages();
  syncPreviewOverlaysAndMetrics();
}, { immediate: true });

watch([() => props.themeId, () => props.docTitle], () => {
  syncPreviewOverlaysAndMetrics();
});

watch(() => props.localDocDir, () => {
  void resolveLocalRelativeImages();
});

watch(() => props.customStyles, () => {
  if (!props.inspectorActive && !props.isWeChatMode) return;
  syncPreviewOverlaysAndMetrics();
}, { deep: true });

watch(() => props.isWeChatMode, () => {
  nextTick(() => {
    renderMathAndCharts();
    const el = getScrollableElement();
    if (el) {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 0) {
        el.scrollTop = props.scrollPercentage * maxScroll;
      }
    }
    rebindSelectedInspectElIfNeeded();
    scheduleInspectOverlaySync();
    scheduleMobileScreenMetricSync();
  });
});

watch(markdownBodyRef, (el) => {
  if (mobileBodyResizeObserver) {
    mobileBodyResizeObserver.disconnect();
    if (el) {
      mobileBodyResizeObserver.observe(el);
    }
  }
  scheduleMobileScreenMetricSync();
});

watch(() => props.inspectorActive, (active) => {
  if (!active) {
    clearHoverInspect();
    selectedInspectEl.value = null;
    selectedInspectKey.value = '';
    selectedInspectLabel.value = '';
    selectedInspectMatchIndex.value = 0;
    canvasInspectBox.value = null;
    selectedInspectBox.value = null;
    return;
  }
  nextTick(() => {
    rebindSelectedInspectElIfNeeded();
    scheduleInspectOverlaySync();
  });
});

watch(() => props.activeInspectKey, (nextKey) => {
  if (!props.inspectorActive) return;
  if (!nextKey) {
    selectedInspectEl.value = null;
    selectedInspectKey.value = '';
    selectedInspectLabel.value = '';
    selectedInspectMatchIndex.value = 0;
    scheduleInspectOverlaySync();
    return;
  }
  if (nextKey === 'body') {
    selectedInspectEl.value = null;
    selectedInspectKey.value = 'body';
    selectedInspectLabel.value = '页面画布';
    selectedInspectMatchIndex.value = 0;
    scheduleInspectOverlaySync();
    return;
  }
  if (selectedInspectKey.value !== nextKey) {
    selectedInspectKey.value = nextKey;
    selectedInspectLabel.value = getPreviewInspectLabel(nextKey);
    const candidates = queryInspectCandidates(nextKey);
    selectedInspectMatchIndex.value = 0;
    selectedInspectEl.value = candidates[0] || null;
  } else if (!selectedInspectEl.value?.isConnected) {
    rebindSelectedInspectElIfNeeded();
  }
  scheduleInspectOverlaySync();
});

onMounted(() => {
  // Initial render is triggered by the immediate watcher above.
});

const getScrollableElement = () => {
  if (props.isWeChatMode && wechatFrameRef.value) {
    return wechatFrameRef.value;
  }
  return previewContainerRef.value;
};

function scrollToTop() {
  soundEngine.playClick();
  const el = getScrollableElement();
  if (el) {
    el.scrollTo({ top: 0, behavior: 'smooth' });
  }
  emit('focusActive', 'preview');
  emit('scroll', 0);
}

function scrollToBottom() {
  soundEngine.playClick();
  const el = getScrollableElement();
  if (el) {
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }
  emit('focusActive', 'preview');
  emit('scroll', 1);
}

const handleScroll = () => {
  if (hoveredMermaidEl.value) {
    updateHoveredMermaidPosition(hoveredMermaidEl.value);
  }
  if (props.inspectorActive) {
    cancelAnimationFrame(inspectSyncRaf);
    syncInspectBoxes();
  }
  const el = getScrollableElement();
  if (el && props.activePane === 'preview') {
    const scrollHeight = el.scrollHeight - el.clientHeight;
    if (scrollHeight > 0) {
      const percentage = el.scrollTop / scrollHeight;
      emit('scroll', percentage);
    }
  }
};

watch(() => props.scrollPercentage, (percentage) => {
  if (props.activePane !== 'preview') {
    const el = getScrollableElement();
    if (el) {
      const maxScroll = el.scrollHeight - el.clientHeight;
      el.scrollTop = percentage * maxScroll;
    }
  }
});

let activeTargetTimer = null;

function clearActivePreviewTarget() {
  if (activeTargetTimer) {
    clearTimeout(activeTargetTimer);
    activeTargetTimer = null;
  }
  const activeEls = document.querySelectorAll('.preview-active-target');
  activeEls.forEach(el => el.classList.remove('preview-active-target'));
}

function setActivePreviewTarget(el) {
  clearActivePreviewTarget();
  if (!el) return;
  el.classList.add('preview-active-target');
  // Auto clear focus outline after 2.5s so it never stays stuck
  activeTargetTimer = setTimeout(() => {
    clearActivePreviewTarget();
  }, 2500);
}

function handleGlobalKeydown(e) {
  if (mermaidLightboxOpen.value) {
    if (e.key === 'Escape') {
      closeMermaidLightbox();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      showPrevMermaid();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      showNextMermaid();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      stepMermaidZoom(0.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      stepMermaidZoom(-0.25);
    } else if (e.key === '0') {
      e.preventDefault();
      resetMermaidView();
    }
    return;
  }
  if (e.key === 'Escape') {
    materialPopupVisible.value = false;
    clearActivePreviewTarget();
  }
}

function handleGlobalClick(e) {
  if (!e.target || !e.target.closest) return;
  // If click was outside preview container, popup and theme customizer, clear target
  if (!e.target.closest('.preview-body') && !e.target.closest('.material-popup-container') && !e.target.closest('.theme-sidebar-wrapper') && !e.target.closest('.material-popup-mask')) {
    clearActivePreviewTarget();
  }
}

watch(materialPopupVisible, (val) => {
  if (!val) {
    clearActivePreviewTarget();
  }
});

onMounted(() => {
  syncDarkModeState();
  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
  window.addEventListener('nicemd-modal-closed', flushPendingDarkModeSync);
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    darkModeObserver = new MutationObserver(syncDarkModeState);
    darkModeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode']
    });
  }
  window.addEventListener('keydown', handleGlobalKeydown);
  document.addEventListener('click', handleGlobalClick);
  window.addEventListener('resize', scheduleInspectOverlaySync);
  window.addEventListener('resize', scheduleMobileScreenMetricSync);
  if (wechatFrameRef.value) {
    wechatFrameRef.value.addEventListener('load', scheduleMobileScreenMetricSync, true);
  }
  if (typeof ResizeObserver !== 'undefined') {
    inspectResizeObserver = new ResizeObserver(() => {
      if (props.inspectorActive) {
        scheduleInspectOverlaySync();
      }
      if (props.isWeChatMode) {
        scheduleMobileScreenMetricSync();
      }
    });
    if (wrapperRef.value) inspectResizeObserver.observe(wrapperRef.value);
    if (previewContainerRef.value) inspectResizeObserver.observe(previewContainerRef.value);
    if (contentFrameRef.value) inspectResizeObserver.observe(contentFrameRef.value);
    if (wechatFrameRef.value) inspectResizeObserver.observe(wechatFrameRef.value);

    mobileBodyResizeObserver = new ResizeObserver(() => {
      if (props.isWeChatMode) {
        scheduleMobileScreenMetricSync();
      }
    });
    if (markdownBodyRef.value) mobileBodyResizeObserver.observe(markdownBodyRef.value);
  }
  scheduleMobileScreenMetricSync();
});

onBeforeUnmount(() => {
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, syncDarkModeState);
  window.removeEventListener('nicemd-modal-closed', flushPendingDarkModeSync);
  if (darkModeSyncRaf && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(darkModeSyncRaf);
    darkModeSyncRaf = 0;
  }
  if (darkModeSyncTimer && typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
    window.clearTimeout(darkModeSyncTimer);
    darkModeSyncTimer = 0;
  }
  if (darkModeObserver) {
    darkModeObserver.disconnect();
    darkModeObserver = null;
  }
  if (inspectResizeObserver) {
    inspectResizeObserver.disconnect();
    inspectResizeObserver = null;
  }
  if (mobileBodyResizeObserver) {
    mobileBodyResizeObserver.disconnect();
    mobileBodyResizeObserver = null;
  }
  if (wechatFrameRef.value) {
    wechatFrameRef.value.removeEventListener('load', scheduleMobileScreenMetricSync, true);
  }
  cancelAnimationFrame(inspectSyncRaf);
  cancelAnimationFrame(mobileMetricRaf);
  cleanupMermaidPanListeners();
  window.removeEventListener('keydown', handleGlobalKeydown);
  document.removeEventListener('click', handleGlobalClick);
  window.removeEventListener('resize', scheduleInspectOverlaySync);
  window.removeEventListener('resize', scheduleMobileScreenMetricSync);
  if (activeTargetTimer) {
    clearTimeout(activeTargetTimer);
    activeTargetTimer = null;
  }
});

function scrollToPreviewHeading(targetId) {
  const scrollContainer = getScrollableElement();
  if (!scrollContainer || !targetId) return;
  const targetEl = scrollContainer.querySelector(`#${CSS.escape(targetId)}`);
  if (!targetEl) return;
  const containerRect = scrollContainer.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  const nextTop = scrollContainer.scrollTop + (targetRect.top - containerRect.top) - 16;
  scrollContainer.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
  setActivePreviewTarget(targetEl);
}

function handlePreviewElementClick(e) {
  if (!wechatStyledHtml.value || !String(props.markdown || '').trim()) return;
  const target = e.target;
  if (!target || !target.closest) return;
  if (target.closest('.desktop-empty-sheet, .desktop-empty-placeholder, .phone-empty-placeholder')) return;
  if (target.closest('.mermaid-hover-toolbar') || target.closest('.preview-width-floating-bar')) return;
  // Only trigger for clicks inside rendered content
  if (!target.closest('.preview-body') && !target.closest('.wechat-phone-frame') && !target.closest('.tc-rendered-paper')) return;

  const anchorLink = target.closest('a[href^="#"]');
  if (anchorLink) {
    e.preventDefault();
    e.stopPropagation();
    scrollToPreviewHeading(anchorLink.getAttribute('href').slice(1));
    return;
  }

  if (target.closest('details, summary')) {
    return;
  }

  // 0. Click on rendered Mermaid diagram -> Open interactive zoom & download lightbox
  const mermaidEl = target.closest('.mermaid');
  if (mermaidEl && mermaidEl.querySelector('svg')) {
    e.preventDefault();
    e.stopPropagation();
    openMermaidLightboxFromEl(mermaidEl);
    return;
  }

  if (!props.interactive) {
    return;
  }

  clearActivePreviewTarget();

  // Direct Figma-style inspect mode when ThemeCustomizer is open
  if (props.inspectorActive) {
    const match = markdownBodyRef.value?.contains(target)
      ? resolvePreviewInspectMatch(target, markdownBodyRef.value)
      : null;

    if (match && match.el) {
      const candidates = queryInspectCandidates(match.key);
      const foundIdx = candidates.indexOf(match.el);
      const imgInfo = match.key === 'img' ? extractContentImageInfo(match.el) : null;
      const resolvedIdx = imgInfo ? imgInfo.index : (foundIdx >= 0 ? foundIdx : 0);
      selectedInspectMatchIndex.value = resolvedIdx;
      selectedInspectEl.value = match.el;
      selectedInspectKey.value = match.key;
      selectedInspectLabel.value = imgInfo ? `图片 #${imgInfo.index + 1}` : match.label;
      scheduleInspectOverlaySync();
      emit('element-click', imgInfo ? { key: 'img', instanceIndex: imgInfo.index, label: imgInfo.label } : match.key);
    } else {
      selectedInspectMatchIndex.value = 0;
      selectedInspectEl.value = null;
      selectedInspectKey.value = 'body';
      selectedInspectLabel.value = '页面画布';
      scheduleInspectOverlaySync();
      emit('element-click', 'body');
    }
    return;
  }

  // 1. Check fenced pre / code block / hljs first
  if (target.closest('[data-code-block="true"], .code-snippet__fix, pre, .hljs')) {
    emit('element-click', 'code');
    return;
  }

  // 2. Check innermost inline tags FIRST
  const inlinePriorityTags = [
    ['mark', 'mark', '[data-tag="mark"]'],
    ['kbd', 'kbd', '[data-tag="kbd"]'],
    ['code', 'inline-code', '[data-tag="code"]'],
    ['del', 'del', 's, strike, [data-tag="del"], [data-tag="s"], [data-tag="strike"]'],
    ['u', 'u', 'ins, [data-tag="u"], [data-tag="ins"]'],
    ['strong', 'strong', 'b'],
    ['em', 'em', 'i'],
    ['sub', 'sub', '[data-tag="sub"]'],
    ['sup', 'sup', '[data-tag="sup"]'],
    ['a', 'a', 'a'],
    ['img', 'img', 'img']
  ];

  // Helper to determine if an element already has a custom material template applied
  const hasAppliedMaterial = (key) => {
    const normKey = (key === 'tables' || key === 'th' || key === 'td' || key === 'thead' || key === 'tbody' || key === 'tr') ? 'table' : key;
    const matId = activeCustomStyles.value?.[normKey]?.materialTemplateId
      || activeCustomStyles.value?.[key]?.materialTemplateId
      || props.customStyles?.[normKey]?.materialTemplateId
      || props.customStyles?.[key]?.materialTemplateId;
    return Boolean(matId && matId !== 'none' && matId !== 'clean');
  };

  for (const [tag, section, extraSelector] of inlinePriorityTags) {
    const sel = `${tag}, ${extraSelector}`;
    const matchedEl = target.closest(sel);
    if (matchedEl) {
      if (section === 'img') {
        const imgInfo = extractContentImageInfo(matchedEl);
        if (imgInfo) {
          selectedInspectMatchIndex.value = imgInfo.index;
          selectedInspectKey.value = 'img';
          selectedInspectEl.value = matchedEl;
          selectedInspectLabel.value = `图片 #${imgInfo.index + 1}`;
        }
        setActivePreviewTarget(matchedEl);
        emit('element-click', imgInfo ? { key: 'img', instanceIndex: imgInfo.index, label: imgInfo.label } : 'img');
        return;
      }
      setActivePreviewTarget(matchedEl);
      if (hasAppliedMaterial(section)) {
        emit('element-click', section);
        emit('open-customizer', section);
      } else if (materialSupportedTags.includes(section)) {
        currentPopupKey.value = section;
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', section);
      }
      return;
    }
  }

  // 3. Check block containers second
  const blockTags = [
    ['h1', 'h1', '[data-heading="h1"], [data-tag="h1"]'],
    ['h2', 'h2', '[data-heading="h2"], [data-tag="h2"]'],
    ['h3', 'h3', '[data-heading="h3"], [data-tag="h3"]'],
    ['h4', 'h4', '[data-heading="h4"], [data-tag="h4"]'],
    ['h5', 'h5', '[data-heading="h5"], [data-tag="h5"]'],
    ['h6', 'h6', '[data-heading="h6"], [data-tag="h6"]'],
    ['blockquote', 'blockquote', 'blockquote, [data-tag="blockquote"]'],
    ['callout', 'callout', '[data-tag="callout"], section[data-container], .md-container'],
    ['table', 'table', 'th, td, thead, tbody, tfoot, tr, [data-tag="table"], [data-table-material], .table-container'],
    ['li', 'li', 'ul, ol, li, [data-tag="li"]'],
    ['hr', 'hr', 'hr, [data-tag="hr"]'],
    ['p', 'p', 'p, [data-tag="p"]']
  ];

  for (const [tag, section, extraSelector] of blockTags) {
    const sel = `${tag}, ${extraSelector}`;
    const matchedEl = target.closest(sel);
    if (matchedEl) {
      setActivePreviewTarget(matchedEl);
      if (hasAppliedMaterial(section)) {
        // If material has already been replaced/applied, open Theme Customizer and anchor to it
        emit('element-click', section);
        emit('open-customizer', section);
      } else if (materialSupportedTags.includes(section)) {
        // If no material is applied yet, pop up the Material Selector popup
        currentPopupKey.value = section;
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', section);
        emit('open-customizer', section);
      }
      return;
    }
  }

  // 4. Fallback for font / inline text
  if (target.closest('font, [color], [data-tag="font"], span, div, section')) {
    const parentHeading = target.closest('[data-heading], [data-tag="h1"], [data-tag="h2"], [data-tag="h3"], [data-tag="h4"], [data-tag="h5"], [data-tag="h6"], h1, h2, h3, h4, h5, h6');
    if (parentHeading) {
      setActivePreviewTarget(parentHeading);
      const headingTag = parentHeading.getAttribute('data-heading') || parentHeading.getAttribute('data-tag') || parentHeading.tagName.toLowerCase();
      if (hasAppliedMaterial(headingTag)) {
        emit('element-click', headingTag);
        emit('open-customizer', headingTag);
      } else if (materialSupportedTags.includes(headingTag)) {
        currentPopupKey.value = headingTag;
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', headingTag);
        emit('open-customizer', headingTag);
      }
      return;
    }
    const parentTable = target.closest('table, th, td, thead, tbody, tfoot, tr, [data-tag="table"], [data-table-material], .table-container');
    if (parentTable) {
      setActivePreviewTarget(parentTable);
      if (hasAppliedMaterial('table')) {
        emit('element-click', 'table');
        emit('open-customizer', 'table');
      } else if (materialSupportedTags.includes('table')) {
        currentPopupKey.value = 'table';
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', 'table');
        emit('open-customizer', 'table');
      }
      return;
    }
    const parentCallout = target.closest('[data-tag="callout"], section[data-container], .md-container');
    if (parentCallout) {
      setActivePreviewTarget(parentCallout);
      if (hasAppliedMaterial('callout')) {
        emit('element-click', 'callout');
        emit('open-customizer', 'callout');
      } else if (materialSupportedTags.includes('callout')) {
        currentPopupKey.value = 'callout';
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', 'callout');
        emit('open-customizer', 'callout');
      }
      return;
    }
    const parentBlock = target.closest('li, [data-tag="li"]') ? target.closest('li, [data-tag="li"]') : (target.closest('blockquote, [data-tag="blockquote"]') ? target.closest('blockquote, [data-tag="blockquote"]') : (target.closest('p, [data-tag="p"]') ? target.closest('p, [data-tag="p"]') : null));
    if (parentBlock) {
      setActivePreviewTarget(parentBlock);
      const blockKey = parentBlock.getAttribute('data-tag') || parentBlock.tagName.toLowerCase();
      if (hasAppliedMaterial(blockKey)) {
        emit('element-click', blockKey);
        emit('open-customizer', blockKey);
      } else if (materialSupportedTags.includes(blockKey)) {
        currentPopupKey.value = blockKey;
        currentPopupPos.value = { x: e.clientX, y: e.clientY };
        materialPopupVisible.value = true;
      } else {
        emit('element-click', blockKey);
        emit('open-customizer', blockKey);
      }
      return;
    }
  }

  emit('element-click', 'body');
}

function handlePopupClose() {
  materialPopupVisible.value = false;
  clearActivePreviewTarget();
}
</script>

<template>
  <div
    ref="wrapperRef"
    class="article-preview-wrapper"
    :style="customStyleVars"
    @mouseenter="emit('focusActive', 'preview')"
    @mousemove="handlePreviewMouseMove"
    @mouseleave="handlePreviewMouseLeave"
    @click="handlePreviewElementClick"
  >
    <component is="style" v-if="effectiveInjectedCustomCss">{{ effectiveInjectedCustomCss }}</component>

    <!-- Hover Floating Action Pill for Mermaid Diagrams (outside v-html so WeChat copy stays pure) -->
    <div
      v-if="hoveredMermaidEl && hoveredMermaidPos.visible"
      class="mermaid-hover-toolbar"
      :style="{ top: `${hoveredMermaidPos.top}px`, right: `${hoveredMermaidPos.right}px` }"
      @click.stop
    >
      <button
        type="button"
        class="mermaid-hover-btn"
        aria-label="放大查看流程图"
        @click="openMermaidLightboxFromEl(hoveredMermaidEl)"
      >
        <Maximize2 size="13" />
        <span>放大</span>
      </button>
      <button
        type="button"
        class="mermaid-hover-btn"
        aria-label="下载 PNG"
        @click="handleHoverMermaidDownloadPng"
      >
        <Download size="13" />
        <span>PNG</span>
      </button>
      <button
        type="button"
        class="mermaid-hover-btn"
        aria-label="下载 SVG"
        @click="handleHoverMermaidDownloadSvg"
      >
        <FileCode size="13" />
        <span>SVG</span>
      </button>
    </div>

    <div
      ref="previewContainerRef"
      class="preview-body"
      :class="{
        'is-wechat-wrapper': props.isWeChatMode,
        'is-preview-only': isPreviewOnlyDesktop,
        'is-inspector-active': props.inspectorActive
      }"
      :style="[activeThemeStyles, isPreviewOnlyDesktop ? { '--preview-only-max-width': previewOnlyMaxWidthCss } : null]"
      :data-theme="props.themeId"
      @scroll="handleScroll"
      @transitionend="scheduleInspectOverlaySync"
    >
      <div
        ref="contentFrameRef"
        class="preview-content-frame"
        :class="{ 'wechat-phone-frame': props.isWeChatMode }"
        @transitionend="scheduleInspectOverlaySync"
      >
        <Transition name="preview-chrome">
          <div v-if="props.isWeChatMode" class="phone-dynamic-island"></div>
        </Transition>
        <Transition name="preview-chrome">
          <div v-if="props.isWeChatMode" class="phone-status-bar">
            <span class="phone-time">09:41</span>
            <div class="phone-icons">
              <span class="wifi">📶</span>
              <span class="battery">🔋</span>
            </div>
          </div>
        </Transition>
        <div
          ref="wechatFrameRef"
          :class="{ 'phone-screen-scroll': props.isWeChatMode, 'standard-screen-scroll': !props.isWeChatMode }"
          @scroll="handleScroll"
        >
          <Transition name="preview-chrome">
            <div v-if="props.isWeChatMode" ref="phoneHeaderRef" class="phone-article-header">
              <div class="phone-title">{{ docTitle }}</div>
              <div class="phone-meta">
                <span class="phone-author">EasyMD 作者</span>
                <span class="phone-date">刚刚</span>
                <span class="phone-account">EasyMD</span>
                <span
                  v-if="mobileScreenMetric.visible"
                  class="phone-screen-metric"
                  data-testid="phone-screen-metric"
                  :title="mobileScreenMetric.title"
                  aria-label="本文手机端约需滑动屏数"
                  @click.stop
                >
                  <ChevronsUpDown :size="11" :stroke-width="1.9" class="phone-screen-metric-icon" aria-hidden="true" />
                  <span>{{ mobileScreenMetric.label }}</span>
                </span>
              </div>
            </div>
          </Transition>

          <!-- Single persistent content element for v-html to prevent Vue VNode unmount errors -->
          <div
            v-if="renderedPreviewHtml"
            ref="markdownBodyRef"
            class="markdown-body wechat-body"
            :class="{ 'is-large-doc': isLargePreviewDoc }"
            :style="markdownBodyStyles"
            v-html="renderedPreviewHtml"
          ></div>
          <div
            v-else-if="props.isWeChatMode"
            class="phone-empty-placeholder"
          >
            <div class="desktop-empty-badge">
              <FileText size="20" stroke-width="1.6" />
            </div>
            <div class="phone-empty-title">暂无文章内容</div>
            <div class="phone-empty-sub">在左侧输入 Markdown 内容即可在此实时预览微信手机排版效果</div>
          </div>
          <div
            v-else
            class="markdown-body wechat-body desktop-empty-sheet"
            :style="markdownBodyStyles"
          >
            <div class="desktop-empty-placeholder">
              <div class="desktop-empty-badge">
                <FileText size="22" stroke-width="1.6" />
              </div>
              <div class="desktop-empty-title">实时排版预览</div>
              <div class="desktop-empty-sub">在左侧键入 Markdown，右侧实时呈现成稿样式</div>
            </div>
          </div>
        </div>
        <Transition name="preview-chrome">
          <div v-if="props.isWeChatMode" class="phone-article-footer">
            <span class="read-more">阅读原文</span>
            <span class="read-count">阅读 100k+</span>
          </div>
        </Transition>
        <Transition name="preview-chrome">
          <div v-if="props.isWeChatMode" class="phone-home-indicator"></div>
        </Transition>
      </div>
    </div>

    <!-- Bottom Floating Preview Width Adjuster (only in Preview-Only desktop mode) -->
    <Transition name="preview-chrome">
      <div
        v-if="isPreviewOnlyDesktop"
        class="preview-width-floating-bar"
        role="region"
        aria-label="预览宽度调节"
        @click.stop
      >
        <div class="preview-width-label-group">
          <MoveHorizontal size="13" class="preview-width-icon" />
          <span class="preview-width-title">预览宽度</span>
        </div>

        <div class="preview-width-presets" role="group" aria-label="预设宽度">
          <button
            v-for="preset in PREVIEW_WIDTH_PRESETS"
            :key="preset.key"
            type="button"
            class="preview-width-preset-btn"
            :class="{ 'is-active': previewOnlyWidth === preset.value }"
            @click="savePreviewOnlyWidth(preset.value)"
          >
            {{ preset.label }}
          </button>
        </div>

        <div class="preview-width-slider-wrap">
          <input
            type="range"
            min="600"
            max="1400"
            step="20"
            class="preview-width-slider"
            :value="previewOnlyWidth === 'full' ? 1400 : lastNumericPreviewWidth"
            aria-label="自定义预览宽度像素"
            @input="handlePreviewWidthSliderInput"
          />
          <span class="preview-width-val">{{ previewOnlyWidthLabel }}</span>
        </div>
      </div>
    </Transition>

    <!-- Scroll quick-jump buttons (in Preview-Only mode or Theme Center) -->
    <div v-if="!props.editorVisible || props.showQuickScroll" class="preview-scroll-quick-btns" @click.stop>
      <button
        type="button"
        class="preview-scroll-quick-btn"
        title="回到顶部"
        aria-label="回到顶部"
        @click="scrollToTop"
      >
        <ChevronUp size="16" />
      </button>
      <button
        type="button"
        class="preview-scroll-quick-btn"
        title="去到底部"
        aria-label="去到底部"
        @click="scrollToBottom"
      >
        <ChevronDown size="16" />
      </button>
    </div>

    <!-- Figma-style Hover & Selection Inspector Overlay (outside v-html so WeChat copy stays pure) -->
    <div
      v-if="props.inspectorActive && renderedPreviewHtml && inspectOverlayStyle"
      class="preview-inspector-overlay"
      :style="inspectOverlayStyle"
      aria-hidden="true"
    >
      <div
        v-if="canvasInspectBox"
        class="inspect-box is-canvas"
        :class="{ 'is-selected': selectedInspectKey === 'body' }"
        :style="{
          left: `${canvasInspectBox.left}px`,
          top: `${canvasInspectBox.top}px`,
          width: `${canvasInspectBox.width}px`,
          height: `${canvasInspectBox.height}px`
        }"
      >
        <span
          v-if="canvasInspectBox.showBadge !== false"
          class="inspect-badge is-canvas"
          :class="{
            'is-inside': canvasInspectBox.badgeInside,
            'is-right': canvasInspectBox.badgeRight
          }"
        >页面画布</span>
      </div>

      <div
        v-if="hoverInspectBox"
        class="inspect-box is-hover"
        :style="{
          left: `${hoverInspectBox.left}px`,
          top: `${hoverInspectBox.top}px`,
          width: `${hoverInspectBox.width}px`,
          height: `${hoverInspectBox.height}px`
        }"
      >
        <span
          class="inspect-badge is-hover"
          :class="{
            'is-inside': hoverInspectBox.badgeInside,
            'is-below': hoverInspectBox.badgeBelow,
            'is-right': hoverInspectBox.badgeRight
          }"
        >{{ hoverInspectBox.label }}</span>
      </div>

      <div
        v-if="selectedInspectBox"
        class="inspect-box is-selected"
        :style="{
          left: `${selectedInspectBox.left}px`,
          top: `${selectedInspectBox.top}px`,
          width: `${selectedInspectBox.width}px`,
          height: `${selectedInspectBox.height}px`
        }"
      >
        <span
          class="inspect-badge is-selected"
          :class="{
            'is-inside': selectedInspectBox.badgeInside,
            'is-below': selectedInspectBox.badgeBelow,
            'is-right': selectedInspectBox.badgeRight
          }"
        >{{ selectedInspectBox.label }}</span>
      </div>
    </div>

    <!-- Click-to-Replace Material Popup -->
    <MaterialPopup
      :visible="materialPopupVisible"
      :elementKey="currentPopupKey"
      :currentMaterialId="currentPopupKey === 'body' ? normalizeBackgroundTemplateId(activeCustomStyles?.body?.materialTemplateId || activeCustomStyles?.body?.backgroundTexture) : (activeCustomStyles?.[currentPopupKey]?.materialTemplateId || 'none')"
      :currentPrefix="activeCustomStyles?.[currentPopupKey]?.materialPrefix || ''"
      :position="currentPopupPos"
      @select="handlePopupSelect"
      @update-prefix="handlePopupPrefixUpdate"
      @open-customizer="handlePopupOpenCustomizer"
      @close="handlePopupClose"
    />

    <!-- Fullscreen Mermaid Interactive Preview & Download Lightbox -->
    <Teleport to="body">
      <div
        v-if="mermaidLightboxOpen && activeMermaidItem"
        class="editor-lightbox-backdrop mermaid-lightbox-backdrop"
        @click="closeMermaidLightbox"
      >
        <div class="editor-lightbox-topbar" @click.stop>
          <div class="editor-lightbox-btns">
            <button
              type="button"
              class="editor-lightbox-btn is-icon is-zoom-control"
              title="缩小"
              aria-label="缩小"
              @click="stepMermaidZoom(-0.25)"
            >
              <ZoomOut size="15" />
            </button>
            <button
              type="button"
              class="editor-lightbox-zoom-badge is-zoom-control"
              title="重置缩放"
              @click="resetMermaidView"
            >
              {{ Math.round(mermaidZoom * 100) }}%
            </button>
            <button
              type="button"
              class="editor-lightbox-btn is-icon is-zoom-control"
              title="放大"
              aria-label="放大"
              @click="stepMermaidZoom(0.25)"
            >
              <ZoomIn size="15" />
            </button>
            <button
              type="button"
              class="editor-lightbox-btn is-icon is-reset-icon is-zoom-control"
              title="适应窗口"
              aria-label="重置适应窗口"
              @click="resetMermaidView"
            >
              <RotateCcw size="14" />
            </button>
            <span class="editor-lightbox-sep"></span>
            <button
              type="button"
              class="editor-lightbox-btn"
              title="下载 PNG"
              aria-label="下载 PNG"
              @click="downloadMermaidPng()"
            >
              <Download size="15" />
              <span><span class="editor-lightbox-btn-prefix">下载 </span>PNG</span>
            </button>
            <button
              type="button"
              class="editor-lightbox-btn"
              title="下载 SVG"
              aria-label="下载 SVG"
              @click="downloadMermaidSvg()"
            >
              <FileCode size="15" />
              <span><span class="editor-lightbox-btn-prefix">下载 </span>SVG</span>
            </button>
          </div>
          <button
            type="button"
            class="editor-lightbox-close"
            aria-label="关闭预览 (Esc)"
            @click="closeMermaidLightbox"
          >
            <X size="16" />
          </button>
        </div>

        <div
          class="editor-lightbox-stage"
          @click.self="closeMermaidLightbox"
          @wheel.prevent="handleMermaidWheel"
          @touchstart="mermaidTouchCtrl.onTouchStart"
          @touchmove="mermaidTouchCtrl.onTouchMove"
          @touchend="mermaidTouchCtrl.onTouchEnd"
          @touchcancel="mermaidTouchCtrl.onTouchEnd"
        >
          <div
            class="mermaid-lightbox-card"
            :class="{ 'is-zoomed': mermaidZoom > 1, 'is-panning': isMermaidPanning }"
            :style="{
              transform: `translate(${mermaidPan.x}px, ${mermaidPan.y}px) scale(${mermaidZoom})`
            }"
            @pointerdown="startMermaidPan"
            @click.stop="handleMermaidImgClick"
          >
            <img
              :src="activeMermaidItem.dataUrl"
              :alt="activeMermaidItem.title"
              class="mermaid-lightbox-img"
              draggable="false"
            />
          </div>
        </div>

        <button
          v-if="canSwitchMermaid"
          type="button"
          class="editor-lightbox-nav-btn editor-lightbox-nav-prev"
          title="上一张"
          aria-label="上一张流程图"
          @click.stop="showPrevMermaid"
        >
          <ChevronLeft size="22" />
        </button>
        <button
          v-if="canSwitchMermaid"
          type="button"
          class="editor-lightbox-nav-btn editor-lightbox-nav-next"
          title="下一张"
          aria-label="下一张流程图"
          @click.stop="showNextMermaid"
        >
          <ChevronRight size="22" />
        </button>

        <div
          v-if="mermaidItems.length > 0"
          class="editor-lightbox-bottom-dock"
          @click.stop
        >
          <div class="editor-lightbox-counter">
            {{ activeMermaidIndex + 1 }} / {{ mermaidItems.length }}
          </div>
          <div
            ref="mermaidThumbsRef"
            class="editor-lightbox-thumbs"
            role="listbox"
            aria-label="文中流程图缩略图列表"
          >
            <button
              v-for="(item, idx) in mermaidItems"
              :key="`mermaid-thumb-${idx}`"
              type="button"
              role="option"
              :aria-selected="idx === activeMermaidIndex"
              class="editor-lightbox-thumb-btn mermaid-lightbox-thumb-btn"
              :class="{ 'is-active': idx === activeMermaidIndex }"
              :aria-label="`切换到第 ${idx + 1} 张流程图`"
              @click="selectMermaidAt(idx)"
            >
              <img
                :src="item.dataUrl"
                :alt="item.title"
                class="editor-lightbox-thumb-img mermaid-lightbox-thumb-img"
                draggable="false"
              />
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.article-preview-wrapper {
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
}

.preview-body {
  flex: 1;
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 0;
  background-color: var(--bg-preview);
  color: var(--text-main);
  transition: background-color 0.38s ease, color 0.3s ease;
}

.preview-body:not(.is-preview-only)::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

/* Standard desktop split preview: edge-to-edge flush surface */
.preview-body:not(.is-wechat-wrapper) {
  display: block;
  padding: 0;
  background-color: var(--ct-body-bg, var(--bg-preview, #ffffff));
  background-image: none;
  box-shadow: none;
  box-sizing: border-box;
}

html.dark .preview-body:not(.is-wechat-wrapper),
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) {
  background-color: var(--bg-preview, #181C26);
  box-shadow: none;
}

.preview-body:not(.is-wechat-wrapper) .preview-content-frame {
  max-width: none;
  width: 100%;
  margin: 0;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--ct-body-bg, var(--bg-preview, #ffffff));
  border-radius: 0;
  box-shadow: none;
  overflow: visible;
  transition: max-width 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease;
}

html.dark .preview-body:not(.is-wechat-wrapper) .preview-content-frame,
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) .preview-content-frame {
  background-color: var(--bg-preview, #181C26);
  box-shadow: none;
}

.preview-body.is-preview-only:not(.is-wechat-wrapper) {
  padding: 10px 14px 48px;
  background-color: var(--bg-preview-canvas, #F8FAFC);
  scrollbar-width: auto;
  scrollbar-color: auto;
}

.preview-body.is-inspector-active:not(.is-wechat-wrapper):not(.is-preview-only) {
  padding: 30px 10px 24px;
}

.preview-body.is-inspector-active.is-preview-only:not(.is-wechat-wrapper) {
  padding-top: 28px;
}

html.dark .preview-body.is-preview-only:not(.is-wechat-wrapper),
html[data-color-mode="dark"] .preview-body.is-preview-only:not(.is-wechat-wrapper) {
  background-color: var(--bg-preview-canvas, #0F1117);
}

.preview-body.is-preview-only:not(.is-wechat-wrapper) .preview-content-frame {
  max-width: var(--preview-only-max-width, 860px);
  width: 100%;
  margin: 0 auto;
  min-height: calc(100% - 12px);
  background-color: var(--ct-body-bg, var(--bg-preview, #ffffff));
  border: 1px solid var(--border-color, rgba(15, 23, 42, 0.08));
  border-radius: 6px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  overflow: hidden;
  transition: max-width 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease;
}

html.dark .preview-body.is-preview-only:not(.is-wechat-wrapper) .preview-content-frame,
html[data-color-mode="dark"] .preview-body.is-preview-only:not(.is-wechat-wrapper) .preview-content-frame {
  background-color: var(--bg-preview, #181C26);
  border-color: var(--border-color, rgba(255, 255, 255, 0.085));
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
}

.markdown-body {
  width: 100%;
  box-sizing: border-box;
  color: var(--ct-body-color, var(--text-main));
  line-height: var(--ct-body-lineheight, 1.8);
  font-size: var(--ct-body-size, 16px);
  letter-spacing: var(--ct-body-spacing, 0.05em);
  font-family: var(--ct-body-font, inherit);
  word-break: break-word;
  overflow-wrap: break-word;
}

/* Virtualize offscreen layout/paint for long documents in standard preview mode */
.markdown-body.is-large-doc :deep(> section > :is(p, pre, blockquote, ul, ol, table, section)) {
  content-visibility: auto;
  contain-intrinsic-size: auto 48px;
}

.preview-body:not(.is-wechat-wrapper) .markdown-body {
  flex: 1;
  width: 100%;
  max-width: none;
  min-height: 100%;
  margin: 0;
  padding: 0 !important;
  background: var(--ct-body-bg, var(--bg-preview, #ffffff));
  border-radius: 0;
  border: none;
  box-shadow: none;
  overflow: visible;
  transition: background-color 0.25s ease;
}

.preview-body:not(.is-wechat-wrapper) .markdown-body :deep(#nice) {
  min-height: 100%;
  padding: 20px 24px 32px !important;
  box-sizing: border-box;
  border-radius: 0;
}

.preview-body.is-preview-only:not(.is-wechat-wrapper) .markdown-body :deep(#nice) {
  padding: 28px 32px 84px !important;
}

html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body,
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) .markdown-body {
  border-color: transparent;
  box-shadow: none;
}

/* Deep dark mode support for standard preview surface */
html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body > section:first-child,
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) .markdown-body > section:first-child {
  background-color: transparent !important;
  background-image: none !important;
  color: var(--text-main) !important;
}

html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body p:not([data-material="true"]):not([data-material="true"] *):not(.material-block):not(.material-block *),
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) .markdown-body p:not([data-material="true"]):not([data-material="true"] *):not(.material-block):not(.material-block *) {
  color: var(--text-main) !important;
}

html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body li:not([data-material="true"]):not([data-material="true"] *):not(.material-block):not(.material-block *),
html[data-color-mode="dark"] .preview-body:not(.is-wechat-wrapper) .markdown-body li:not([data-material="true"]):not([data-material="true"] *):not(.material-block):not(.material-block *) {
  color: var(--text-main) !important;
}

.markdown-body :deep(> :first-child),
.markdown-body :deep(#nice > :first-child) {
  margin-top: 0 !important;
}

.markdown-body :deep(h1) {
  color: var(--ct-h1-color, var(--text-main));
  font-size: var(--ct-h1-size, 1.9em);
  font-weight: var(--ct-h1-weight, 800);
  margin-top: 0.4em;
  margin-bottom: 0.8em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--border-color);
  letter-spacing: -0.4px;
}

.markdown-body :deep(h2) {
  color: var(--ct-h2-color, var(--text-main));
  font-size: var(--ct-h2-size, 1.5em);
  font-weight: var(--ct-h2-weight, 700);
  margin-top: 1.4em;
  margin-bottom: 0.7em;
  padding-bottom: 0.2em;
  letter-spacing: -0.3px;
}

.markdown-body :deep(h3) {
  color: var(--ct-h3-color, var(--text-main));
  font-size: var(--ct-h3-size, 1.2em);
  font-weight: var(--ct-h3-weight, 700);
  margin-top: 1.2em;
  margin-bottom: 0.6em;
}

.markdown-body :deep(p) {
  color: var(--ct-p-color, var(--ct-body-color, var(--text-main)));
  font-size: var(--ct-p-size, 16px);
  line-height: var(--ct-p-lineheight, 1.75);
  letter-spacing: var(--ct-p-spacing, normal);
  text-indent: var(--ct-p-indent, 0);
  text-align: var(--ct-p-align, left);
  margin-top: 0;
  margin-bottom: var(--ct-p-margin-bottom, 12px);
}

.markdown-body :deep(blockquote:not([data-material="true"]):not(.material-block)) {
  padding: 14px 22px;
  margin: 0 0 1.3em 0;
  border-left: 4px solid var(--ct-bq-border, var(--accent-color));
  background: var(--ct-bq-bg, var(--accent-bg));
  border-radius: 0 8px 8px 0;
}

.markdown-body :deep(blockquote:not([data-material="true"]):not(.material-block) p) {
  color: var(--ct-bq-text, var(--text-muted));
  margin-bottom: 0;
}

.markdown-body :deep(ul), .markdown-body :deep(ol) {
  padding-left: 24px;
  margin-bottom: 1.2em;
}

.markdown-body :deep(li) {
  color: var(--ct-li-color, var(--ct-body-color, var(--text-main)));
  margin-bottom: 0.5em;
}

.markdown-body :deep([data-doc-toc="true"] a) {
  cursor: pointer;
  text-decoration: none;
  transition: opacity 0.15s ease;
}

.markdown-body :deep([data-doc-toc="true"] a:hover),
.markdown-body :deep(.footnote-ref a:hover),
.markdown-body :deep(.footnote-backref:hover) {
  text-decoration: underline !important;
  opacity: 0.85;
}

.markdown-body :deep(details.md-container-details),
.markdown-body :deep(details) {
  margin: 16px 0;
  padding: 12px 16px;
  border: 1px solid var(--border-color, #e2e8f0);
  border-radius: 10px;
  background: rgba(248, 250, 252, 0.72);
}

.markdown-body :deep(details > summary) {
  cursor: pointer;
  font-weight: 600;
  color: var(--text-main);
  user-select: none;
}

.markdown-body :deep(details[open] > summary) {
  margin-bottom: 10px;
}

.markdown-body :deep(ruby) {
  ruby-align: center;
  margin: 0 1px;
}

.markdown-body :deep(ruby rp) {
  display: none;
}

.markdown-body :deep(ruby rt) {
  font-size: 0.68em;
  color: var(--text-muted);
}

.markdown-body :deep(abbr) {
  border-bottom: 1px dotted var(--text-muted);
  text-decoration: none;
  cursor: help;
}

html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body :deep(details.md-container-details),
html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body :deep(details) {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.12);
}

html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body :deep([data-doc-toc="true"] a),
html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body :deep(.footnote-ref a),
html.dark .preview-body:not(.is-wechat-wrapper) .markdown-body :deep(.footnote-backref) {
  color: #d4b996 !important;
}

.markdown-body :deep(:not(pre) > code) {
  font-family: "SF Mono", Consolas, Monaco, monospace;
  font-size: var(--ct-code-size, 0.88em);
  background: var(--ct-code-bg, var(--code-bg));
  color: var(--ct-code-color, var(--code-text));
  padding: 2px 7px;
  border-radius: var(--ct-inline-code-radius, 5px);
}

.markdown-body :deep(pre.custom),
.markdown-body :deep(pre) {
  margin: 0;
  padding: 0;
  text-align: left;
}

.markdown-body :deep(.code-snippet__fix) {
  margin-top: 16px !important;
  margin-bottom: 16px !important;
  border-radius: 8px !important;
  overflow: hidden !important;
}

.markdown-body :deep(.code-snippet__fix pre) {
  margin: 0 !important;
  overflow-x: auto !important;
  scrollbar-width: thin;
}

/* Syntax Highlighting Tokens in Preview */
.markdown-body :deep(.hljs-keyword),
.markdown-body :deep(.hljs-selector-tag) {
  color: var(--hljs-keyword, #c678dd);
  font-weight: 600;
}

.markdown-body :deep(.hljs-string),
.markdown-body :deep(.hljs-regexp),
.markdown-body :deep(.hljs-addition),
.markdown-body :deep(.hljs-attribute),
.markdown-body :deep(.hljs-template-variable) {
  color: var(--hljs-string, #98c379);
}

.markdown-body :deep(.hljs-number),
.markdown-body :deep(.hljs-literal) {
  color: var(--hljs-number, #d19a66);
}

.markdown-body :deep(.hljs-type),
.markdown-body :deep(.hljs-built_in),
.markdown-body :deep(.hljs-class) {
  color: var(--hljs-type, #e5c07b);
}

.markdown-body :deep(.hljs-title),
.markdown-body :deep(.hljs-function),
.markdown-body :deep(.hljs-section) {
  color: var(--hljs-title, #61afef);
  font-weight: 500;
}

.markdown-body :deep(.hljs-attr),
.markdown-body :deep(.hljs-variable),
.markdown-body :deep(.hljs-property) {
  color: var(--hljs-attr, #d19a66);
}

.markdown-body :deep(.hljs-comment),
.markdown-body :deep(.hljs-quote) {
  color: var(--hljs-comment, #7f848e);
  font-style: italic;
}

.markdown-body :deep(.hljs-meta),
.markdown-body :deep(.hljs-operator),
.markdown-body :deep(.hljs-symbol) {
  color: var(--hljs-meta, #56b6c2);
}

.markdown-body :deep(.hljs-params),
.markdown-body :deep(.hljs-subst),
.markdown-body :deep(.hljs-tag) {
  color: var(--hljs-text, #abb2bf);
}

.markdown-body :deep(table:not([data-material="true"]):not([data-material="true"] *)) {
  border-collapse: collapse;
  width: 100%;
  margin-bottom: 1.2em;
}

.markdown-body :deep(th:not([data-material="true"]):not([data-material="true"] *)),
.markdown-body :deep(td:not([data-material="true"]):not([data-material="true"] *)) {
  border: 1px solid var(--border-color);
  padding: 8px 12px;
}

.markdown-body :deep(th:not([data-material="true"]):not([data-material="true"] *)) {
  background: var(--accent-bg);
}

@media (max-width: 640px) {
  .markdown-body :deep(table:not([data-material="true"]):not([data-material="true"] *)) {
    display: block !important;
    width: 100% !important;
    max-width: 100% !important;
    overflow-x: auto !important;
    -webkit-overflow-scrolling: touch;
  }

  .markdown-body :deep(th:not([data-material="true"]):not([data-material="true"] *)),
  .markdown-body :deep(td:not([data-material="true"]):not([data-material="true"] *)) {
    padding: 7px 10px;
    min-width: 76px;
    word-break: normal !important;
    overflow-wrap: break-word;
    white-space: normal;
  }

  .markdown-body :deep(td:not([data-material="true"] *) code),
  .markdown-body :deep(th:not([data-material="true"] *) code) {
    word-break: normal !important;
    white-space: nowrap;
  }
}

.markdown-body :deep(strong:not([data-material="true"]):not([data-material="true"] *)),
.markdown-body :deep(b:not([data-material="true"]):not([data-material="true"] *)) {
  color: var(--ct-strong-color, var(--accent-color));
  font-weight: var(--ct-strong-weight, 700);
  background: transparent;
  border: none;
}

.markdown-body :deep(img:not(.math-inline-img):not(.math-block-img):not([data-katex]):not([data-material="true"]):not([data-material="true"] *)),
.wechat-body :deep(img:not(.math-inline-img):not(.math-block-img):not([data-katex]):not([data-material="true"]):not([data-material="true"] *)) {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 16px auto;
  border-radius: var(--ct-img-radius, 8px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.06);
}

[data-theme="raw-markdown"] .markdown-body :deep(img:not(.math-inline-img):not(.math-block-img):not([data-katex]):not([data-material="true"]):not([data-material="true"] *)),
[data-theme="raw-markdown"] .wechat-body :deep(img:not(.math-inline-img):not(.math-block-img):not([data-katex]):not([data-material="true"]):not([data-material="true"] *)) {
  border-radius: var(--ct-img-radius, 0px);
  box-shadow: none;
}

.markdown-body :deep(section[data-role="image-container"]),
.wechat-body :deep(section[data-role="image-container"]) {
  margin: 20px 0;
  text-align: center;
}

/* Preview Content Frame */
.preview-content-frame {
  width: 100%;
  interpolate-size: allow-keywords;
  transition:
    width 0.46s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.46s cubic-bezier(0.22, 1, 0.36, 1),
    min-height 0.46s cubic-bezier(0.22, 1, 0.36, 1),
    margin 0.42s cubic-bezier(0.22, 1, 0.36, 1),
    border-radius 0.4s ease,
    border-color 0.3s ease,
    background 0.3s ease,
    box-shadow 0.4s ease;
}

.preview-chrome-enter-active,
.preview-chrome-leave-active {
  transition: opacity 0.2s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.preview-chrome-enter-from,
.preview-chrome-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

@media (prefers-reduced-motion: reduce) {
  .preview-body,
  .preview-content-frame,
  .preview-chrome-enter-active,
  .preview-chrome-leave-active {
    transition-duration: 0.01ms !important;
  }
}

/* WeChat Simulated Phone Frame */
.preview-body.is-wechat-wrapper {
  background: rgba(0, 0, 0, 0.04);
  padding: 24px 16px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  overflow-y: auto;
  min-height: 100%;
}

html.dark .preview-body.is-wechat-wrapper,
html[data-color-mode="dark"] .preview-body.is-wechat-wrapper {
  background: var(--bg-preview-canvas, #21211F);
}

.preview-content-frame.wechat-phone-frame {
  display: flex;
  flex-direction: column;
  /* 375px 定宽在 375px 真机上加左右 padding 和右侧栏必溢出：封顶 100%。 */
  width: min(375px, 100%);
  max-width: 100%;
  height: 780px;
  min-height: 780px;
  background: #ffffff;
  border-radius: 2.75rem;
  box-shadow: 0 0 60px rgba(0, 0, 0, 0.1);
  border: 4px solid #1e293b;
  overflow: hidden;
  position: relative;
  flex-shrink: 0;
  margin: 12px auto 24px;
  box-sizing: border-box;
}

html.dark .preview-content-frame.wechat-phone-frame,
html[data-color-mode="dark"] .preview-content-frame.wechat-phone-frame {
  background: var(--bg-preview, #2B2B28);
  border-color: var(--surface-hover, #3C3E44);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.36);
}

.standard-screen-scroll {
  width: 100%;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.phone-dynamic-island {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  width: 88px;
  height: 20px;
  background: #000000;
  border-radius: 10px;
  z-index: 20;
}

html.dark .phone-dynamic-island,
html[data-color-mode="dark"] .phone-dynamic-island {
  background: var(--surface-input, #141518);
  box-shadow: inset 0 0 0 1px var(--border-subtle, rgba(255, 255, 255, 0.08));
}

.phone-status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 20px 4px;
  font-size: 12px;
  font-weight: 600;
  color: #000000;
  background: #ffffff;
  flex-shrink: 0;
  user-select: none;
}

html.dark .phone-status-bar,
html[data-color-mode="dark"] .phone-status-bar {
  color: var(--text-main, #DFE1E5);
  background: var(--bg-preview, #2B2B28);
}

.phone-screen-scroll {
  flex: 1;
  min-height: 0;
  padding: 0.75rem 1rem 1.5rem;
  overflow-y: auto;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
}

html.dark .phone-screen-scroll,
html[data-color-mode="dark"] .phone-screen-scroll {
  background: var(--bg-preview, #2B2B28);
  color: var(--text-main, #DFE1E5);
}

.phone-article-header {
  margin-bottom: 0.75rem !important;
  border-bottom: 1px solid #f1f5f9 !important;
  padding-bottom: 0.5rem !important;
  background: transparent !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  flex-shrink: 0;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}

html.dark .phone-article-header,
html[data-color-mode="dark"] .phone-article-header {
  border-bottom-color: rgba(255, 255, 255, 0.08) !important;
}

.wechat-body {
  width: 100%;
  flex: 1 0 auto;
}

.phone-empty-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-height: 240px;
  padding: 32px 16px;
  text-align: center;
  color: #94a3b8;
  gap: 10px;
  user-select: none;
}

.desktop-empty-sheet {
  display: flex;
  flex-direction: column;
}

.desktop-empty-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-height: 360px;
  padding: 48px 24px;
  text-align: center;
  gap: 10px;
  user-select: none;
}

.desktop-empty-badge {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: #F4F6FA;
  border: 1px solid #EAECEF;
  color: #71839D;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

html.dark .desktop-empty-badge {
  background: rgba(255, 255, 255, 0.05);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  color: var(--text-muted, #94a3b8);
}

.desktop-empty-title,
.phone-empty-title {
  font-size: 14px;
  font-weight: 600;
  color: #475569;
  letter-spacing: -0.01em;
}

html.dark .desktop-empty-title,
html.dark .phone-empty-title {
  color: var(--text-main, #cbd5e1);
}

.desktop-empty-sub,
.phone-empty-sub {
  font-size: 12.5px;
  line-height: 1.6;
  max-width: 310px;
  color: #94a3b8;
}

.wechat-phone-frame .markdown-body {
  max-width: 100% !important;
  min-height: 0 !important;
  padding: 0 !important;
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
}

.wechat-body :deep(#nice) {
  padding: 10px 12px !important;
  border-radius: 8px;
  box-sizing: border-box;
}

.wechat-body :deep(#nice > :first-child),
.wechat-body :deep(#nice > section:first-child) {
  margin-top: 0 !important;
}

.phone-title {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif !important;
  font-size: 1.25rem !important;
  font-weight: 700 !important;
  color: #1e293b !important;
  line-height: 1.35 !important;
  margin: 0 0 0.5rem 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  text-align: left !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  word-break: break-all !important;
  overflow-wrap: anywhere !important;
  word-wrap: break-word !important;
  white-space: normal !important;
}

html.dark .phone-title,
html[data-color-mode="dark"] .phone-title {
  color: var(--preview-ink-strong, var(--text-main, #f1f5f9)) !important;
}

.phone-meta {
  display: flex !important;
  align-items: center !important;
  gap: 0.5rem !important;
  font-size: 0.75rem !important;
  color: #64748b !important;
  background: transparent !important;
  min-width: 0 !important;
}

html.dark .phone-meta,
html[data-color-mode="dark"] .phone-meta {
  color: var(--text-muted, #8b95a5) !important;
}

.phone-author {
  color: #576b95 !important;
  font-weight: 600 !important;
}

html.dark .phone-author,
html[data-color-mode="dark"] .phone-author {
  color: #7d96c8 !important;
}

.phone-screen-metric {
  margin-left: auto !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 3px !important;
  padding: 1px 6px !important;
  border-radius: 4px !important;
  background: #f8fafc !important;
  border: 1px solid #e2e8f0 !important;
  color: #475569 !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 16px !important;
  font-variant-numeric: tabular-nums !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  user-select: none !important;
  letter-spacing: 0.01em !important;
}

.phone-screen-metric-icon {
  color: #94a3b8 !important;
  flex-shrink: 0 !important;
}

html.dark .phone-screen-metric,
html[data-color-mode="dark"] .phone-screen-metric {
  background: rgba(255, 255, 255, 0.06) !important;
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.1)) !important;
  color: var(--text-secondary, #cbd5e1) !important;
}

html.dark .phone-screen-metric-icon,
html[data-color-mode="dark"] .phone-screen-metric-icon {
  color: var(--text-muted, #94a3b8) !important;
}

.phone-article-footer {
  margin-top: 0;
  padding: 10px 20px 6px;
  border-top: 1px solid #f1f5f9;
  background: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.75rem;
  color: #94a3b8;
  flex-shrink: 0;
  user-select: none;
}

html.dark .phone-article-footer,
html[data-color-mode="dark"] .phone-article-footer {
  background: var(--bg-preview, #2B2B28);
  border-top-color: var(--border-subtle, rgba(255, 255, 255, 0.08));
  color: var(--text-muted, #8C909A);
}

.phone-home-indicator {
  height: 1.25rem;
  background: #ffffff;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-shrink: 0;
}

html.dark .phone-home-indicator,
html[data-color-mode="dark"] .phone-home-indicator {
  background: var(--bg-preview, #2B2B28);
}

.phone-home-indicator::after {
  content: '';
  width: 7.5rem;
  height: 0.25rem;
  background: #cbd5e1;
  border-radius: 0.125rem;
}

html.dark .phone-home-indicator::after,
html[data-color-mode="dark"] .phone-home-indicator::after {
  background: rgba(255, 255, 255, 0.22);
}

/* 真机上去框：手机（或粗指针设备）上看微信预览，屏幕里再套一部假手机
   （灵动岛、假 09:41 状态栏、假 Home 条、4px 深色边框）既占地方又别扭。
   去掉全部框体装饰，文章按真实宽度通栏显示，只留文章标题头；外层本来
   的滚动区接管滚动，不再内外两层套着滚。桌面端不受影响。 */
@media (max-width: 960px), (pointer: coarse) {
  .preview-body:not(.is-wechat-wrapper) {
    padding: 0;
  }
  .preview-body:not(.is-wechat-wrapper) .markdown-body {
    border-radius: 0;
  }
  .preview-body:not(.is-wechat-wrapper) .markdown-body :deep(#nice) {
    padding: 18px 16px 28px !important;
  }
  .preview-body.is-wechat-wrapper {
    padding: 0;
    background: transparent;
  }
  html.dark .preview-body.is-wechat-wrapper,
  html[data-color-mode="dark"] .preview-body.is-wechat-wrapper {
    background: transparent;
  }
  .preview-content-frame.wechat-phone-frame {
    width: 100%;
    height: auto;
    min-height: 0;
    border: none;
    border-radius: 0;
    box-shadow: none;
    margin: 0;
  }
  html.dark .preview-content-frame.wechat-phone-frame,
  html[data-color-mode="dark"] .preview-content-frame.wechat-phone-frame {
    box-shadow: none;
  }
  .phone-dynamic-island,
  .phone-status-bar,
  .phone-article-footer,
  .phone-home-indicator {
    display: none;
  }
  .phone-screen-scroll {
    overflow-y: visible;
  }
}

/* Math & Mermaid styling */
.markdown-body :deep(.math-block),
.wechat-body :deep(.math-block),
.math-block {
  display: block !important;
  margin: 1.2em 0 !important;
  text-align: center !important;
  overflow-x: auto;
  letter-spacing: normal !important;
  text-indent: 0 !important;
}
.markdown-body :deep(.math-inline),
.wechat-body :deep(.math-inline),
.math-inline {
  display: inline-block !important;
  vertical-align: baseline !important;
  margin: 0 3px !important;
  white-space: nowrap;
  letter-spacing: normal !important;
  text-indent: 0 !important;
  line-height: 1.2 !important;
}
.markdown-body :deep(.katex),
.wechat-body :deep(.katex) {
  display: inline-block;
  vertical-align: baseline;
  color: inherit;
  letter-spacing: normal;
  text-indent: 0;
}
.markdown-body :deep(.katex-display),
.wechat-body :deep(.katex-display) {
  display: block;
  margin: 0.4em 0;
  text-align: center;
}
.markdown-body :deep(.math-inline-img),
.wechat-body :deep(.math-inline-img) {
  display: inline-block !important;
  vertical-align: middle !important;
  margin: 0 4px !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}
.markdown-body :deep(.math-block-img),
.wechat-body :deep(.math-block-img) {
  display: block !important;
  margin: 16px auto !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}
.markdown-body :deep(.mermaid),
.wechat-body :deep(.mermaid),
.mermaid {
  position: relative;
  display: flex;
  justify-content: center;
  margin: 1.5em 0;
  padding: 12px 8px;
  width: 100%;
  box-sizing: border-box;
  border-radius: 10px;
  overflow-x: auto;
  cursor: zoom-in;
  transition: background-color 0.18s ease, box-shadow 0.18s ease;
}

.markdown-body :deep(.mermaid svg),
.wechat-body :deep(.mermaid svg) {
  max-width: 100%;
  height: auto;
}

.markdown-body :deep(.mermaid foreignObject p),
.wechat-body :deep(.mermaid foreignObject p),
.markdown-body :deep(.mermaid foreignObject div),
.wechat-body :deep(.mermaid foreignObject div) {
  margin: 0 !important;
  padding: 0 !important;
  letter-spacing: normal !important;
  line-height: 1.35 !important;
  text-align: center !important;
}

[data-theme="typora-dark"] .markdown-body :deep(.mermaid),
[data-theme="typora-dark"] .wechat-body :deep(.mermaid) {
  background-color: #f3f6fb;
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 12px 28px -12px rgba(0, 0, 0, 0.36);
  color: #1f2328 !important;
}

[data-theme="typora-dark"] .markdown-body :deep(.mermaid) :is(p, div, span, strong),
[data-theme="typora-dark"] .wechat-body :deep(.mermaid) :is(p, div, span, strong) {
  color: #1f2328 !important;
}

.markdown-body :deep(.mermaid-render-error),
.wechat-body :deep(.mermaid-render-error) {
  width: 100%;
  padding: 12px 14px;
  border-radius: 8px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  font-size: 12.5px;
  line-height: 1.5;
  text-align: left;
  cursor: default;
}

.markdown-body :deep(.mermaid-render-error-title),
.wechat-body :deep(.mermaid-render-error-title) {
  font-weight: 700;
  margin-bottom: 4px;
}

.markdown-body :deep(.mermaid:hover),
.wechat-body :deep(.mermaid:hover) {
  background-color: rgba(0, 180, 197, 0.04);
  box-shadow: inset 0 0 0 1px rgba(0, 180, 197, 0.24);
}

.mermaid-hover-toolbar {
  position: absolute;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 5px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(8px);
}

.mermaid-hover-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: none;
  background: transparent;
  color: #f8fafc;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.mermaid-hover-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
}

:global(.mermaid-lightbox-card) {
  background: #ffffff;
  padding: 24px 32px;
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  max-width: 88vw;
  max-height: calc(100vh - 196px);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  transition: transform 0.16s ease;
  transform-origin: center center;
}

:global(.mermaid-lightbox-card.is-panning) {
  cursor: grabbing;
  transition: none;
}

:global(.mermaid-lightbox-img) {
  max-width: calc(88vw - 64px);
  max-height: calc(100vh - 244px);
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
  user-select: none;
}

:global(.mermaid-lightbox-thumb-btn) {
  background: #ffffff !important;
}

:global(.mermaid-lightbox-thumb-img) {
  object-fit: contain !important;
  padding: 3px;
  box-sizing: border-box;
  background: #ffffff;
}

.offscreen-pane {
  position: absolute !important;
  left: -9999px !important;
  top: -9999px !important;
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
  height: 0 !important;
  overflow: hidden !important;
}

/* ultra-thin code-block scrollbar */
.markdown-body :deep(pre)::-webkit-scrollbar,
.wechat-body :deep(pre)::-webkit-scrollbar {
  height: 4px;
}
.markdown-body :deep(pre)::-webkit-scrollbar-track,
.wechat-body :deep(pre)::-webkit-scrollbar-track {
  background: transparent;
}
.markdown-body :deep(pre)::-webkit-scrollbar-thumb,
.wechat-body :deep(pre)::-webkit-scrollbar-thumb {
  background: rgba(255,255,255,0.06);
  border-radius: 2px;
}
.markdown-body :deep(pre):hover::-webkit-scrollbar-thumb,
.wechat-body :deep(pre):hover::-webkit-scrollbar-thumb {
  background: rgba(255,255,255,0.15);
}

/* ── Bottom Floating Preview Width Bar (Preview-Only Mode) ── */
.preview-width-floating-bar {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 45;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 12px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.86);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.22), 0 2px 8px rgba(15, 23, 42, 0.12);
  font-family: var(--font-sans);
  user-select: none;
  opacity: 0.96;
  transition: opacity 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.preview-width-floating-bar:hover,
.preview-width-floating-bar:focus-within {
  opacity: 1;
  background: rgba(15, 23, 42, 0.92);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.28), 0 2px 8px rgba(15, 23, 42, 0.14);
}

html.dark .preview-width-floating-bar {
  background: rgba(15, 23, 42, 0.9);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
}

.preview-width-label-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

html.dark .preview-width-label-group {
  color: #cbd5e1;
}

.preview-width-icon {
  color: #94a3b8;
  flex-shrink: 0;
}

.preview-width-presets {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.08);
}

html.dark .preview-width-presets {
  background: rgba(255, 255, 255, 0.08);
}

.preview-width-preset-btn {
  border: none;
  background: transparent;
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
  padding: 5px 8px;
  border-radius: 5px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}

.preview-width-preset-btn:hover:not(.is-active) {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.14);
}

.preview-width-preset-btn.is-active {
  background: var(--brand-primary, #18181B);
  color: var(--brand-on-primary, #FAFAF9);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}

html.dark .preview-width-preset-btn {
  color: #cbd5e1;
}

html.dark .preview-width-preset-btn.is-active {
  background: var(--brand-primary, #F4F3EF);
  color: var(--brand-on-primary, #141413);
}

.preview-width-slider-wrap {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding-left: 6px;
  border-left: 1px solid rgba(255, 255, 255, 0.18);
}

html.dark .preview-width-slider-wrap {
  border-left-color: rgba(255, 255, 255, 0.18);
}

.preview-width-slider {
  width: 88px;
  height: 4px;
  accent-color: #F4F3EF;
  cursor: pointer;
}

.preview-width-val {
  min-width: 42px;
  text-align: right;
  font-size: 11.5px;
  font-weight: 600;
  color: #f8fafc;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

html.dark .preview-width-val {
  color: #f8fafc;
}

/* Floating quick-scroll buttons in Preview-Only mode (matching EditorPanel) */
.preview-scroll-quick-btns {
  position: absolute;
  bottom: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: 46;
}

.preview-scroll-quick-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid #EAECEF;
  background: var(--bg-preview, #ffffff);
  color: #94A3B8;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.55;
  transition: all 0.15s ease;
}

.preview-scroll-quick-btn:hover {
  opacity: 1;
  color: var(--accent-color);
  border-color: var(--accent-color);
}

html.dark .preview-scroll-quick-btn {
  background: var(--surface-panel, #2B2B28);
  border-color: var(--border-color, rgba(255, 255, 255, 0.16));
  color: var(--text-secondary, #C5C2BA);
  opacity: 0.88;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.36);
}

html.dark .preview-scroll-quick-btn:hover {
  opacity: 1;
  background: var(--surface-hover, #363632);
  color: var(--text-main, #F0EEE8);
  border-color: var(--border-strong, rgba(255, 255, 255, 0.28));
}

@media (max-width: 640px) {
  .preview-scroll-quick-btn {
    position: relative;
  }
  .preview-scroll-quick-btn::after {
    content: '';
    position: absolute;
    inset: -6px;
  }
  .preview-scroll-quick-btn:active {
    opacity: 1;
  }
}

/* ── Figma-Style Preview Inspector Overlay ── */
.preview-inspector-overlay {
  position: absolute;
  pointer-events: none;
  z-index: 38;
  overflow: hidden;
}

.inspect-box {
  position: absolute;
  pointer-events: none;
  border-radius: 6px;
  box-sizing: border-box;
  transition: border-color 120ms ease;
}

.inspect-box.is-canvas {
  border: 1px dashed rgba(15, 118, 110, 0.30);
  border-radius: 10px;
}

.inspect-box.is-canvas.is-selected {
  border-style: solid;
  border-color: rgba(15, 118, 110, 0.72);
}

.inspect-box.is-hover {
  border: 1px dashed rgba(15, 118, 110, 0.50);
  background: rgba(15, 118, 110, 0.03);
}

.inspect-box.is-selected {
  border: 1.5px solid #0f766e;
  background: rgba(15, 118, 110, 0.035);
}

.inspect-badge {
  position: absolute;
  left: -1px;
  top: -21px;
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 7px;
  border-radius: 4px;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  letter-spacing: 0.01em;
  box-shadow: 0 2px 6px rgba(15, 118, 110, 0.18);
}

.inspect-badge.is-right {
  left: auto;
  right: -1px;
}

.inspect-badge.is-below {
  top: calc(100% + 3px);
  bottom: auto;
}

.inspect-badge.is-inside {
  top: 4px;
  left: 4px;
  right: auto;
}

.inspect-badge.is-inside.is-right {
  left: auto;
  right: 4px;
}

.inspect-badge.is-canvas {
  background: rgba(15, 118, 110, 0.76);
  color: #f0fdfa;
  backdrop-filter: blur(8px);
}

.inspect-badge.is-hover {
  background: rgba(15, 118, 110, 0.88);
  color: #ffffff;
}

.inspect-badge.is-selected {
  background: #0f766e;
  color: #ffffff;
}

html.dark .inspect-box.is-canvas,
html[data-color-mode="dark"] .inspect-box.is-canvas {
  border-color: rgba(45, 212, 191, 0.28);
}

html.dark .inspect-box.is-canvas.is-selected,
html[data-color-mode="dark"] .inspect-box.is-canvas.is-selected {
  border-color: rgba(45, 212, 191, 0.70);
}

html.dark .inspect-box.is-hover,
html[data-color-mode="dark"] .inspect-box.is-hover {
  border-color: rgba(45, 212, 191, 0.52);
  background: rgba(45, 212, 191, 0.045);
}

html.dark .inspect-box.is-selected,
html[data-color-mode="dark"] .inspect-box.is-selected {
  border-color: #2dd4bf;
  background: rgba(45, 212, 191, 0.05);
}

html.dark .inspect-badge.is-canvas,
html[data-color-mode="dark"] .inspect-badge.is-canvas {
  background: rgba(15, 118, 110, 0.88);
  color: #f0fdfa;
}

html.dark .inspect-badge.is-hover,
html[data-color-mode="dark"] .inspect-badge.is-hover {
  background: rgba(20, 184, 166, 0.92);
  color: #042f2e;
}

html.dark .inspect-badge.is-selected,
html[data-color-mode="dark"] .inspect-badge.is-selected {
  background: #2dd4bf;
  color: #042f2e;
}
</style>

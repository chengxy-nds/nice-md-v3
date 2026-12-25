<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  Monitor,
  Smartphone,
  Copy,
  Check,
  CircleCheck,
  Sparkles,
  Palette,
  SwatchBook,
  Pencil,
  Send
} from '@lucide/vue';
import {
  copyToWeChat,
  compileToWeChatHtml,
  stripOssProcessFromHtml,
  stripOssProcessFromMarkdown
} from '../utils/wechatStyles';
import { parseMarkdownWithDocToc } from '../utils/markdownToc';
import { soundEngine } from '../utils/synthAudio';
import ThemeCustomizer from './ThemeCustomizer.vue';
import ArticlePreview from './ArticlePreview.vue';
import { fireConfetti } from '../utils/celebrate';
import { themes, groupThemesByCategory } from '../utils/themePresets';
import { resolveEffectivePreviewStyles, resolveEffectiveCustomCss } from '../utils/previewStyles';
import { logger } from '../utils/logger.js';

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
    default: 'atom-one-dark'
  },
  scrollPercentage: {
    type: Number,
    default: 0
  },
  activePane: {
    type: String,
    default: ''
  },
  previewVisible: {
    type: Boolean,
    default: true
  },
  editorVisible: {
    type: Boolean,
    default: true
  },
  customStyles: {
    type: Object,
    default: () => ({})
  },
  imageOverrides: {
    type: Object,
    default: () => ({})
  },
  themePanelVisible: {
    type: Boolean,
    default: false
  },
  themes: {
    type: Array,
    default: () => themes
  },
  localDocDir: {
    type: String,
    default: ''
  }
});

const emit = defineEmits([
  'update:codeThemeId',
  'scroll',
  'focusActive',
  'togglePreview',
  'toggleEditor',
  'open-launchpad',
  'update:customStyles',
  'update:imageOverrides',
  'save-theme',
  'save-custom-theme',
  'rename-custom-theme',
  'update:themePanelVisible',
  'change-theme',
  'open-customizer'
]);

const isMarkdownEmpty = computed(() => !String(props.markdown || '').trim());
const availableThemes = computed(() => (Array.isArray(props.themes) && props.themes.length ? props.themes : themes));
const groupedRightThemes = computed(() => groupThemesByCategory(availableThemes.value));
const activeThemeObj = computed(() =>
  availableThemes.value.find(t => t.id === props.themeId) || availableThemes.value[0]
);
const activeThemeDotColor = computed(() =>
  activeThemeObj.value?.styles?.['--accent-color'] || '#64748B'
);

let lastCustomStylesJson = '';
const activeCustomStyles = ref({});

watch(() => props.customStyles, (newVal) => {
  const obj = newVal || {};
  const isEmpty = typeof obj === 'object' && Object.keys(obj).length === 0;
  if (isEmpty && lastCustomStylesJson === '{}') return;
  const serialized = isEmpty ? '{}' : JSON.stringify(obj);
  if (serialized === lastCustomStylesJson) return;
  lastCustomStylesJson = serialized;
  activeCustomStyles.value = isEmpty ? {} : JSON.parse(serialized);
}, { deep: true, immediate: true });

function handleLiveStyleUpdate(val) {
  activeCustomStyles.value = val;
  if (val?.code?.codeThemeId && val.code.codeThemeId !== props.codeThemeId) {
    emit('update:codeThemeId', val.code.codeThemeId);
  }
  emit('update:customStyles', val);
}

function handleSaveCustomStyles(val) {
  activeCustomStyles.value = val;
  if (val?.code?.codeThemeId && val.code.codeThemeId !== props.codeThemeId) {
    emit('update:codeThemeId', val.code.codeThemeId);
  }
  emit('update:customStyles', val);
}

const themeCustomizerRef = ref(null);
const activeInspectKey = ref('');
const selectedImageTarget = ref(null);
const hasOpenedThemePanel = ref(Boolean(props.themePanelVisible && props.previewVisible));
let themePanelWarmTimer = 0;

watch(() => props.themePanelVisible && props.previewVisible, (shouldShow) => {
  if (shouldShow && !hasOpenedThemePanel.value) {
    hasOpenedThemePanel.value = true;
  }
}, { immediate: true });

onMounted(() => {
  if (hasOpenedThemePanel.value || typeof window === 'undefined') return;
  const warm = () => {
    hasOpenedThemePanel.value = true;
  };
  if (typeof window.requestIdleCallback === 'function') {
    themePanelWarmTimer = window.requestIdleCallback(warm, { timeout: 1400 });
  } else {
    themePanelWarmTimer = window.setTimeout(warm, 900);
  }
});

async function handleElementClick(payload) {
  if (!String(props.markdown || '').trim()) return;
  const isObj = payload && typeof payload === 'object';
  const sectionName = isObj ? payload.key : payload;
  if (!sectionName) return;
  const targetKey = (sectionName === 'pre' || sectionName === 'code')
    ? 'code'
    : ((sectionName === 'th' || sectionName === 'td' || sectionName === 'thead' || sectionName === 'tbody' || sectionName === 'tr' || sectionName === 'tables') ? 'table' : sectionName);

  if (targetKey === 'img' && isObj && Number.isInteger(payload.instanceIndex) && payload.instanceIndex >= 0) {
    selectedImageTarget.value = {
      index: payload.instanceIndex,
      label: payload.label || ''
    };
  } else if (targetKey !== 'img') {
    selectedImageTarget.value = null;
  }

  activeInspectKey.value = targetKey;
  if (!props.themePanelVisible) {
    emit('update:themePanelVisible', true);
  }
  await nextTick();
  setTimeout(() => {
    themeCustomizerRef.value?.scrollToSection(sectionName);
  }, 60);
}

const isWeChatMode = ref(localStorage.getItem('nicemd_wechat_mode') === 'true');
const copySuccess = ref(false);

watch(isWeChatMode, (newVal) => {
  localStorage.setItem('nicemd_wechat_mode', newVal.toString());
});

// ── Right Bar Liquid Glider (Muse Motion) ──
const rightBarRef = ref(null);
const rightGliderRef = ref(null);
const rightPaletteBtnRef = ref(null);
let rightStretchTimer = null;

// 预览显隐切换时冻结液体滑块：网格收起/展开的 .36s 里按钮的
// getBoundingClientRect 每帧都在变，滑块按旧位置追会抖；切换完 420ms 再解冻。
let rightGliderSuppressed = false;
let rightGliderSuppressTimer = 0;

function moveRightGliderToEl(btn, stretch = true) {
  if (rightGliderSuppressed) return;
  if (!btn || !rightGliderRef.value || !rightBarRef.value) return;
  const barRect = rightBarRef.value.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();

  const top = btnRect.top - barRect.top;
  const left = btnRect.left - barRect.left;

  const prevY = parseFloat(rightGliderRef.value.dataset.y || top);
  const dist = Math.abs(top - prevY);
  rightGliderRef.value.dataset.y = top;

  const stretchY = stretch ? 1 + Math.min(dist / 500, 0.16) : 1;

  rightGliderRef.value.style.width = `${btnRect.width}px`;
  rightGliderRef.value.style.height = `${btnRect.height}px`;
  rightGliderRef.value.style.transform = `translate(${left}px, ${top}px) scaleY(${stretchY})`;
  rightGliderRef.value.classList.add('is-visible');

  clearTimeout(rightStretchTimer);
  if (stretchY > 1.01) {
    rightStretchTimer = setTimeout(() => {
      if (rightGliderRef.value) {
        rightGliderRef.value.style.transform = `translate(${left}px, ${top}px) scaleY(1)`;
      }
    }, 380 * 0.55);
  }
}

function handleRightBarHover(e) {
  const target = e.currentTarget;
  if (target) {
    moveRightGliderToEl(target, true);
  }
}

function syncRightBarActiveGlider() {
  if (props.themePanelVisible && rightPaletteBtnRef.value) {
    moveRightGliderToEl(rightPaletteBtnRef.value, true);
  } else if (rightGliderRef.value) {
    rightGliderRef.value.classList.remove('is-visible');
  }
}

function handleRightBarMouseLeave() {
  syncRightBarActiveGlider();
}

watch(() => props.themePanelVisible, async (visible) => {
  if (!visible) {
    activeInspectKey.value = '';
    selectedImageTarget.value = null;
    document.querySelectorAll('.preview-active-target').forEach(el => el.classList.remove('preview-active-target'));
    syncRightBarActiveGlider();
  } else {
    await nextTick();
    if (rightPaletteBtnRef.value) {
      moveRightGliderToEl(rightPaletteBtnRef.value, true);
    }
  }
});

// 预览显隐切换时冻结液体滑块与预览内部宽度：网格收起/展开的 420ms 里，
// 1) 冻结滑块防止按钮移动时滑块来回追；
// 2) 锁定预览文章宽度并走纯 GPU opacity + transform 滑入滑出，彻底避免文字在过渡中逐帧重排折行。
const previewPanelRef = ref(null);
const mainContentRef = ref(null);
const previewMotion = ref('idle'); // 'idle' | 'collapsing' | 'expanding-from' | 'expanding'
const previewFreezeWidth = ref(0);
let previewMotionRaf = 0;
let previewMotionTimer = 0;

function cancelPreviewMotion() {
  cancelAnimationFrame(previewMotionRaf);
  clearTimeout(previewMotionTimer);
  previewMotionRaf = 0;
  previewMotionTimer = 0;
}

function estimateExpandedMainWidth() {
  const colsEl = previewPanelRef.value?.closest('.workspace-columns');
  const colsW = colsEl ? colsEl.clientWidth : 0;
  if (!colsW) return 0;
  const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const targetColW = !props.editorVisible
    ? colsW
    : (props.themePanelVisible ? (colsW * 0.5 + 12 * rootFont) : (colsW * 0.5));
  const themeW = props.themePanelVisible
    ? Math.min(Math.max(16.5 * rootFont, window.innerWidth * 0.2), 26 * rootFont)
    : 0;
  return Math.max(280, Math.round(targetColW - 52 - themeW));
}

watch([() => props.docId, () => props.previewVisible], ([docId, visible], [prevDocId, prevVisible]) => {
  if (visible === prevVisible) return;

  if (rightGliderRef.value) rightGliderRef.value.classList.remove('is-visible');
  clearTimeout(rightStretchTimer);
  rightGliderSuppressed = true;
  clearTimeout(rightGliderSuppressTimer);
  rightGliderSuppressTimer = setTimeout(() => { rightGliderSuppressed = false; }, 460);

  const isDocSwitch = docId !== prevDocId;
  const isDesktop = typeof window !== 'undefined' && window.innerWidth > 960;
  const prefersReduced = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (isDocSwitch || !isDesktop || prefersReduced) {
    cancelPreviewMotion();
    previewMotion.value = 'idle';
    previewFreezeWidth.value = 0;
    return;
  }

  cancelPreviewMotion();
  if (!visible) {
    const currentW = mainContentRef.value?.offsetWidth || previewFreezeWidth.value || estimateExpandedMainWidth();
    if (currentW > 0) previewFreezeWidth.value = currentW;
    previewMotion.value = 'collapsing';
    previewMotionTimer = setTimeout(() => {
      previewMotion.value = 'idle';
      previewMotionTimer = 0;
    }, 430);
  } else {
    const targetW = estimateExpandedMainWidth();
    if (targetW > 0) previewFreezeWidth.value = targetW;
    previewMotion.value = 'expanding-from';
    previewMotionRaf = requestAnimationFrame(() => {
      previewMotionRaf = requestAnimationFrame(() => {
        previewMotion.value = 'expanding';
        previewMotionTimer = setTimeout(() => {
          previewMotion.value = 'idle';
          previewFreezeWidth.value = 0;
          previewMotionTimer = 0;
        }, 440);
      });
    });
  }
}, { flush: 'pre' });

const toastList = ref([]);
let toastCounter = 0;

const getToastStyle = (index) => {
  const offset = toastList.value.length - 1 - index;
  if (offset === 0) {
    return {
      transform: 'translateY(0) scale(1)',
      zIndex: 100,
      opacity: 1,
    };
  } else if (offset === 1) {
    return {
      transform: 'translateY(-10px) scale(0.95)',
      zIndex: 90,
      opacity: 0.88,
    };
  } else if (offset === 2) {
    return {
      transform: 'translateY(-19px) scale(0.90)',
      zIndex: 80,
      opacity: 0.65,
    };
  } else {
    return {
      transform: 'translateY(-27px) scale(0.85)',
      zIndex: 70,
      opacity: 0,
    };
  }
};

const showToast = (msg) => {
  const id = ++toastCounter;
  toastList.value.push({ id, msg });
  if (toastList.value.length > 4) {
    toastList.value.shift();
  }
  
  // Confetti effect for premium feel!
  void fireConfetti({
    particleCount: 45,
    spread: 35,
    origin: { y: 0.85 },
    colors: ['#5f6caf', '#88c0d0', '#ffde47', '#7fa87f']
  });

  setTimeout(() => {
    toastList.value = toastList.value.filter(t => t.id !== id);
  }, 2600);
};

// Copy WeChat styled HTML — 100% clean WeChat MP Editor generator
const handleCopyWeChat = async () => {
  soundEngine.playChime();
  const rawHtml = parseMarkdownWithDocToc(props.markdown || '');
  const previewDom = document.querySelector('.article-preview-container') || document.querySelector('.markdown-body') || document.querySelector('#preview-content');
  const activeThemeObj = themes.find(t => t.id === props.themeId) || themes[0];
  const effectiveStyles = resolveEffectivePreviewStyles(activeCustomStyles.value, activeThemeObj);
  const effectiveCustomCss = resolveEffectiveCustomCss(effectiveStyles, activeThemeObj);
  const targetCodeTheme = effectiveStyles?.code?.codeThemeId || props.codeThemeId || 'mdnice-classic';
  const success = await copyToWeChat(
    rawHtml,
    props.markdown,
    props.themeId,
    targetCodeTheme,
    effectiveCustomCss,
    effectiveStyles,
    previewDom,
    { imageOverrides: props.imageOverrides }
  );
  if (success) {
    showToast('已复制微信公众号排版');
  }
};

// Copy Zhihu styled HTML
const handleCopyZhihu = async () => {
  soundEngine.playChime();
  const rawHtml = parseMarkdownWithDocToc(props.markdown || '');
  const preBlocks = [];
  let cleanHtml = stripOssProcessFromHtml(rawHtml).replace(/<pre\b[\s\S]*?<\/pre>/gi, (m) => {
    const idx = preBlocks.push(m) - 1;
    return `__ZHIHU_COPY_PRE_${idx}__`;
  });
  cleanHtml = cleanHtml
    .replace(/<li\b[^>]*>\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*(?=<\/li>|<ul\b|<ol\b)/gi, '<li>$1')
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner) => {
      const flat = inner
        .replace(/<\/p>\s*<p\b[^>]*>/gi, '<br/>')
        .replace(/<\/?p\b[^>]*>/gi, '')
        .trim();
      return flat ? `<blockquote>${flat}</blockquote>` : '';
    })
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;|&#8203;|\u200B|<br\s*\/?>)*<\/p>/gi, '')
    .replace(/(<\/(?:p|h[1-6]|ul|ol|li|blockquote|figure|table|thead|tbody|tr|th|td|hr|pre)>)\s+(<)/gi, '$1$2')
    .replace(/(>)\s+(<(?:p|h[1-6]|ul|ol|li|blockquote|figure|table|thead|tbody|tr|th|td|hr|pre)\b|__ZHIHU_COPY_PRE_\d+__)/gi, '$1$2')
    .replace(/__ZHIHU_COPY_PRE_(\d+)__/g, (_m, idx) => preBlocks[Number(idx)] || '');
  const cleanMarkdown = stripOssProcessFromMarkdown(props.markdown || '');
  const htmlBlob = new Blob([cleanHtml], { type: 'text/html' });
  const textBlob = new Blob([cleanMarkdown], { type: 'text/plain' });
  try {
    const item = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob
    });
    await navigator.clipboard.write([item]);
    showToast('已复制知乎专栏排版');
  } catch (err) {
    logger.error('[NiceMD] Zhihu copy failed, falling back to text copy:', err);
    await navigator.clipboard.writeText(cleanMarkdown);
    showToast('已复制 Markdown 源码 (备用)');
  }
};

// Copy Toutiao styled HTML
const handleCopyToutiao = async () => {
  soundEngine.playChime();
  const rawHtml = parseMarkdownWithDocToc(props.markdown || '');
  const cleanHtml = stripOssProcessFromHtml(rawHtml);
  const cleanMarkdown = stripOssProcessFromMarkdown(props.markdown || '');
  const htmlBlob = new Blob([cleanHtml], { type: 'text/html' });
  const textBlob = new Blob([cleanMarkdown], { type: 'text/plain' });
  try {
    const item = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob
    });
    await navigator.clipboard.write([item]);
    showToast('已复制今日头条排版');
  } catch (err) {
    logger.error('[NiceMD] Toutiao copy failed, falling back to text copy:', err);
    await navigator.clipboard.writeText(cleanMarkdown);
    showToast('已复制 Markdown 源码 (备用)');
  }
};

// Copy raw Markdown source
const handleCopyMarkdownText = async () => {
  soundEngine.playChime();
  try {
    const cleanMarkdown = stripOssProcessFromMarkdown(props.markdown || '');
    await navigator.clipboard.writeText(cleanMarkdown);
    showToast('已复制 Markdown 源码');
  } catch (err) {
    logger.error('[NiceMD] Markdown text copy failed:', err);
    showToast('复制失败');
  }
};

const POPOUT_VIEWPORT_PADDING = 8;
const POPOUT_TRIGGER_GAP = 8;

const copyTriggerRef = ref(null);
const copyPopoutRef = ref(null);
/* 复制菜单的当前锚点：平时是底栏的复制按钮；手机预览模式下底栏藏掉，
   顶部工具栏的“复制”按钮通过 toggleCopyMenuFrom 把自己设为锚点，
   弹出层位置和“点外面关闭”的判断都按它来。 */
const activeCopyAnchorRef = ref(null);
const showCopyMenu = ref(false);
const isCopyMenuPinned = ref(false);
const copyPopoutStyle = ref({});
let copyHoverCloseTimer = null;

const copyPlatformItems = [
  { key: 'wechat', label: '微信公众号', icon: '/svg/微信.svg', boxClass: 'wechat-bg', action: handleCopyWeChat },
  { key: 'zhihu', label: '知乎专栏', icon: '/svg/知乎.svg', boxClass: 'zhihu-bg', action: handleCopyZhihu },
  { key: 'toutiao', label: '今日头条', icon: '/svg/今日头条.svg', boxClass: 'toutiao-bg', action: handleCopyToutiao }
];

const clearCopyHoverTimer = () => {
  if (copyHoverCloseTimer) {
    clearTimeout(copyHoverCloseTimer);
    copyHoverCloseTimer = null;
  }
};

const handleCopyOutsidePointerDown = (e) => {
  if (!showCopyMenu.value) return;
  const target = e.target;
  const anchorEl = activeCopyAnchorRef.value || copyTriggerRef.value;
  if (anchorEl?.contains(target) || copyPopoutRef.value?.contains(target)) {
    return;
  }
  closeCopyMenu();
};

const handleCopyKeyDown = (e) => {
  if (e.key === 'Escape' && showCopyMenu.value) {
    closeCopyMenu();
  }
};

const attachCopyMenuListeners = () => {
  window.addEventListener('mousedown', handleCopyOutsidePointerDown, true);
  window.addEventListener('keydown', handleCopyKeyDown);
  window.addEventListener('resize', closeCopyMenu);
};

const detachCopyMenuListeners = () => {
  window.removeEventListener('mousedown', handleCopyOutsidePointerDown, true);
  window.removeEventListener('keydown', handleCopyKeyDown);
  window.removeEventListener('resize', closeCopyMenu);
};

const updateCopyPopoutPosition = async () => {
  copyPopoutStyle.value = { top: '-9999px', left: '-9999px', visibility: 'hidden' };
  await nextTick();
  const isCustomAnchor = Boolean(activeCopyAnchorRef.value);
  const anchorEl = activeCopyAnchorRef.value || copyTriggerRef.value;
  if (!showCopyMenu.value || !anchorEl || !copyPopoutRef.value) return;

  const anchorRect = anchorEl.getBoundingClientRect();
  const panelHeight = copyPopoutRef.value.offsetHeight || copyPopoutRef.value.getBoundingClientRect().height || 180;
  const panelWidth = copyPopoutRef.value.offsetWidth || 156;
  const maxTop = Math.max(POPOUT_VIEWPORT_PADDING, window.innerHeight - panelHeight - POPOUT_VIEWPORT_PADDING);

  if (isCustomAnchor) {
    const top = Math.min(Math.max(anchorRect.bottom + POPOUT_TRIGGER_GAP, POPOUT_VIEWPORT_PADDING), maxTop);
    const maxLeft = Math.max(POPOUT_VIEWPORT_PADDING, window.innerWidth - panelWidth - POPOUT_VIEWPORT_PADDING);
    const left = Math.min(Math.max(anchorRect.right - panelWidth, POPOUT_VIEWPORT_PADDING), maxLeft);
    copyPopoutStyle.value = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      visibility: 'visible'
    };
    return;
  }

  // Right sidebar button: anchor via `right` against the left edge of the entire right rail
  // so transition scaling can never make the panel overlap the Copy button.
  const railRect = rightBarRef.value?.getBoundingClientRect();
  const railLeft = railRect ? railRect.left : anchorRect.left;
  const top = Math.min(Math.max(anchorRect.top - 4, POPOUT_VIEWPORT_PADDING), maxTop);
  const rightPx = Math.max(POPOUT_VIEWPORT_PADDING, Math.round(window.innerWidth - railLeft + 10));

  copyPopoutStyle.value = {
    top: `${Math.round(top)}px`,
    right: `${rightPx}px`,
    visibility: 'visible'
  };
};

const openCopyMenu = ({ pinned = true } = {}) => {
  clearCopyHoverTimer();
  isCopyMenuPinned.value = Boolean(pinned);
  if (!showCopyMenu.value) {
    showCopyMenu.value = true;
    attachCopyMenuListeners();
    updateCopyPopoutPosition();
  }
};

const closeCopyMenu = () => {
  clearCopyHoverTimer();
  isCopyMenuPinned.value = false;
  activeCopyAnchorRef.value = null;
  if (showCopyMenu.value) {
    showCopyMenu.value = false;
    detachCopyMenuListeners();
  }
};

const toggleCopyMenu = () => {
  if (showCopyMenu.value) {
    closeCopyMenu();
    return;
  }
  closeThemeMenu();
  activeCopyAnchorRef.value = null;
  openCopyMenu({ pinned: true });
};

/* ── Right Sidebar Theme Switcher Popout ── */
const showThemeMenu = ref(false);
const themeTriggerRef = ref(null);
const themePopoutRef = ref(null);
const themePopoutStyle = ref({
  top: '-9999px',
  right: '62px',
  visibility: 'hidden'
});

function handleThemeOutsideMouseDown(e) {
  if (!showThemeMenu.value) return;
  if (themePopoutRef.value?.contains(e.target) || themeTriggerRef.value?.contains(e.target)) return;
  closeThemeMenu();
}

function handleThemeKeyDown(e) {
  if (e.key === 'Escape' && showThemeMenu.value) {
    if (editingThemeId.value) {
      e.preventDefault();
      e.stopPropagation();
      cancelThemeRename();
      return;
    }
    closeThemeMenu();
  }
}

function handleThemeViewportScroll(e) {
  if (!showThemeMenu.value) return;
  if (themePopoutRef.value?.contains(e.target)) return;
  closeThemeMenu();
}

function attachThemeMenuListeners() {
  window.addEventListener('mousedown', handleThemeOutsideMouseDown, true);
  window.addEventListener('keydown', handleThemeKeyDown);
  window.addEventListener('scroll', handleThemeViewportScroll, true);
  window.addEventListener('resize', closeThemeMenu);
}

function detachThemeMenuListeners() {
  window.removeEventListener('mousedown', handleThemeOutsideMouseDown, true);
  window.removeEventListener('keydown', handleThemeKeyDown);
  window.removeEventListener('scroll', handleThemeViewportScroll, true);
  window.removeEventListener('resize', closeThemeMenu);
}

async function updateThemePopoutPosition() {
  await nextTick();
  const anchorEl = themeTriggerRef.value;
  if (!showThemeMenu.value || !anchorEl || !themePopoutRef.value) return;

  const anchorRect = anchorEl.getBoundingClientRect();
  const panelHeight = themePopoutRef.value.offsetHeight || themePopoutRef.value.getBoundingClientRect().height || 320;
  const maxTop = Math.max(POPOUT_VIEWPORT_PADDING, window.innerHeight - panelHeight - POPOUT_VIEWPORT_PADDING);
  const preferredBottomAlignedTop = anchorRect.bottom - panelHeight;
  const top = Math.min(Math.max(preferredBottomAlignedTop, POPOUT_VIEWPORT_PADDING), maxTop);

  const railRect = rightBarRef.value?.getBoundingClientRect();
  const railLeft = railRect ? railRect.left : anchorRect.left;
  const rightPx = Math.max(POPOUT_VIEWPORT_PADDING, Math.round(window.innerWidth - railLeft + 10));

  themePopoutStyle.value = {
    top: `${Math.round(top)}px`,
    right: `${rightPx}px`,
    visibility: 'visible'
  };
}

function openThemeMenu() {
  closeCopyMenu();
  if (!showThemeMenu.value) {
    showThemeMenu.value = true;
    themePopoutStyle.value = { top: '-9999px', right: '62px', visibility: 'hidden' };
    attachThemeMenuListeners();
    updateThemePopoutPosition();
  }
}

const editingThemeId = ref(null);
const editingThemeNameDraft = ref('');
const themeRenameInputRef = ref(null);

function setThemeRenameInputRef(el) {
  if (el) themeRenameInputRef.value = el;
}

function startThemeRename(theme) {
  if (!theme || theme.builtIn) return;
  editingThemeId.value = theme.id;
  editingThemeNameDraft.value = theme.name || '';
  nextTick(() => {
    const input = themeRenameInputRef.value;
    if (input && typeof input.focus === 'function') {
      input.focus();
      input.select();
    }
  });
}

function cancelThemeRename() {
  editingThemeId.value = null;
  editingThemeNameDraft.value = '';
  themeRenameInputRef.value = null;
}

function commitThemeRename(theme) {
  if (!theme || editingThemeId.value !== theme.id) return;
  const trimmed = editingThemeNameDraft.value.trim();
  cancelThemeRename();
  if (!trimmed || trimmed === theme.name) return;
  emit('rename-custom-theme', { themeId: theme.id, name: trimmed });
}

function closeThemeMenu() {
  cancelThemeRename();
  if (showThemeMenu.value) {
    showThemeMenu.value = false;
    detachThemeMenuListeners();
  }
}

function toggleThemeMenu() {
  if (showThemeMenu.value) {
    closeThemeMenu();
  } else {
    openThemeMenu();
  }
}

function handleSelectTheme(themeId) {
  if (editingThemeId.value) return;
  emit('change-theme', themeId);
  closeThemeMenu();
}

function handleCreateThemeFromPopout() {
  closeThemeMenu();
  emit('open-customizer');
}

/* 顶部工具栏的“复制”按钮（手机预览模式）在 App.vue 里，菜单状态仍归这里管：
   把顶部按钮作为锚点打开 / 关闭菜单，弹出层位置按它来算。 */
const toggleCopyMenuFrom = (anchorEl) => {
  if (showCopyMenu.value) {
    closeCopyMenu();
    return;
  }
  closeThemeMenu();
  activeCopyAnchorRef.value = anchorEl || null;
  openCopyMenu({ pinned: true });
};

defineExpose({ toggleCopyMenuFrom });

const handleSelectCopyAction = (actionFn) => {
  closeCopyMenu();
  actionFn();
};

const handlePaletteButtonClick = () => {
  if (isMarkdownEmpty.value) return;
  closeThemeMenu();
  closeCopyMenu();
  emit('update:themePanelVisible', !props.themePanelVisible);
};

onUnmounted(() => {
  if (themePanelWarmTimer) {
    if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(themePanelWarmTimer); } catch {}
    }
    clearTimeout(themePanelWarmTimer);
    themePanelWarmTimer = 0;
  }
  clearCopyHoverTimer();
  clearTimeout(rightStretchTimer);
  clearTimeout(rightGliderSuppressTimer);
  cancelPreviewMotion();
  detachCopyMenuListeners();
  detachThemeMenuListeners();
});
</script>

<template>
  <div 
    ref="previewPanelRef"
    class="preview-panel" 
    :class="{ 'is-standalone-rail': !previewVisible }"
    @mouseenter="emit('focusActive', 'preview')"
  >
    <!-- Left Area: Main Preview header and body (clipped inside slot so frozen width never bleeds into editor) -->
    <div class="preview-clip-slot" :class="{ 'is-collapsed': !previewVisible }">
      <div
        ref="mainContentRef"
        class="preview-main-content"
        :class="{
          'is-collapsed': !previewVisible,
          'is-motion-collapsing': previewMotion === 'collapsing',
          'is-motion-expanding-from': previewMotion === 'expanding-from',
          'is-motion-expanding': previewMotion === 'expanding'
        }"
        :style="previewMotion !== 'idle' && previewFreezeWidth > 0 ? { '--preview-freeze-w': `${previewFreezeWidth}px` } : undefined"
      >
        <ArticlePreview
          :docId="props.docId"
          :markdown="props.markdown"
          :docTitle="props.docTitle"
          :themeId="props.themeId"
          :codeThemeId="props.codeThemeId"
          :customStyles="activeCustomStyles"
          :imageOverrides="props.imageOverrides"
          :isWeChatMode="isWeChatMode"
          :editorVisible="props.editorVisible"
          :previewVisible="props.previewVisible"
          :localDocDir="props.localDocDir"
          :scrollPercentage="props.scrollPercentage"
          :activePane="props.activePane"
          :inspectorActive="themePanelVisible && previewVisible"
          :activeInspectKey="activeInspectKey"
          @element-click="handleElementClick"
          @update:customStyles="handleLiveStyleUpdate"
          @open-customizer="handleElementClick"
          @scroll="p => emit('scroll', p)"
          @focusActive="p => emit('focusActive', p)"
        />
      </div>
    </div>

    <!-- Theme Customizer Panel (mounted once on first open, toggled via v-show to prevent open stutter) -->
    <template v-if="hasOpenedThemePanel">
      <Transition name="theme-slide" appear>
        <div v-show="themePanelVisible && previewVisible" class="theme-sidebar-wrapper">
          <ThemeCustomizer
            ref="themeCustomizerRef"
            :modelValue="activeCustomStyles"
            :imageOverrides="props.imageOverrides"
            :selectedImageTarget="selectedImageTarget"
            :themeId="props.themeId"
            :codeThemeId="props.codeThemeId"
            :activeInspectKey="activeInspectKey"
            :open="themePanelVisible && previewVisible"
            @update:modelValue="handleLiveStyleUpdate"
            @update:imageOverrides="val => emit('update:imageOverrides', val)"
            @update:codeThemeId="val => emit('update:codeThemeId', val)"
            @section-focus="key => { activeInspectKey = key || ''; if (key && key !== 'img') selectedImageTarget = null; }"
            @save-custom-styles="handleSaveCustomStyles"
            @save-theme="v => emit('save-theme', v)"
            @save-custom-theme="v => emit('save-custom-theme', v)"
            @rename-custom-theme="v => emit('rename-custom-theme', v)"
            @close="$emit('update:themePanelVisible', false)"
          />
        </div>
      </Transition>
    </template>

    <!-- Preview tools (Right Sidebar with Muse Glider & Micro-interactions) -->
    <aside
      class="preview-right-bar"
      ref="rightBarRef"
      :class="{ 'is-standalone': !previewVisible }"
      data-no-tooltip="true"
      @mouseleave="handleRightBarMouseLeave"
    >
      <!-- ★ 右侧栏液体滑块 ★ -->
      <span class="right-glider" ref="rightGliderRef" aria-hidden="true"></span>

      <div class="bar-top">
        <button
          class="bar-publish-btn right-nav-target"
          @click="$emit('open-launchpad')"
          @mouseenter="handleRightBarHover"
          @focus="handleRightBarHover"
          data-no-tooltip="true"
          aria-label="发布文章"
        >
          <span class="right-btn-icon ic-plane">
            <Send size="21" stroke-width="1.85" class="bar-publish-icon" />
          </span>
          <span class="bar-btn-label">发布</span>
          <div class="right-tooltip" role="tooltip">
            <span class="right-tooltip-label">多渠道发布</span>
          </div>
        </button>

        <div
          ref="copyTriggerRef"
          class="slider-trigger-container"
          data-no-tooltip="true"
        >
          <button
            class="bar-action-btn copy-main-btn right-nav-target"
            :class="{ 'is-active': showCopyMenu }"
            data-no-tooltip="true"
            aria-label="复制排版内容"
            aria-haspopup="menu"
            :aria-expanded="showCopyMenu"
            @mouseenter="handleRightBarHover"
            @focus="handleRightBarHover"
            @click.stop="toggleCopyMenu"
          >
            <span class="right-btn-icon ic-copy">
              <Copy size="18" stroke-width="1.85" />
            </span>
            <span class="bar-btn-label">复制</span>
            <div v-show="!showCopyMenu" class="right-tooltip" role="tooltip">
              <span class="right-tooltip-label">复制排版</span>
            </div>
          </button>
        </div>

        <span class="bar-divider"></span>

        <button
          type="button"
          class="bar-action-btn preview-mode-toggle-btn right-nav-target"
          :class="{ 'is-active': isWeChatMode, 'is-current-mode': !isWeChatMode }"
          :aria-pressed="isWeChatMode"
          :aria-label="isWeChatMode ? '电脑预览' : '手机预览'"
          data-no-tooltip="true"
          @mouseenter="handleRightBarHover"
          @focus="handleRightBarHover"
          @click="isWeChatMode = !isWeChatMode"
        >
          <span class="right-btn-icon ic-device">
            <Transition name="mode-icon-swap" mode="out-in">
              <Smartphone v-if="isWeChatMode" key="mobile" size="18" stroke-width="1.7" />
              <Monitor v-else key="desktop" size="18" stroke-width="1.7" />
            </Transition>
          </span>
          <span class="bar-btn-label">{{ isWeChatMode ? '电脑预览' : '手机预览' }}</span>
          <div class="right-tooltip" role="tooltip">
            <span class="right-tooltip-label">{{ isWeChatMode ? '电脑预览' : '手机预览' }}</span>
          </div>
        </button>
      </div>

      <div class="bar-bottom">
        <div
          ref="themeTriggerRef"
          class="slider-trigger-container"
          data-no-tooltip="true"
        >
          <button
            type="button"
            class="bar-action-btn right-theme-switcher-btn right-nav-target"
            :class="{ 'is-active': showThemeMenu }"
            :aria-expanded="showThemeMenu"
            aria-haspopup="listbox"
            aria-label="切换排版主题"
            data-no-tooltip="true"
            @mouseenter="handleRightBarHover"
            @focus="handleRightBarHover"
            @click.stop="toggleThemeMenu"
          >
            <span class="right-btn-icon ic-swatch">
              <SwatchBook size="18" stroke-width="1.7" />
              <span
                class="right-theme-accent-dot"
                :style="{ backgroundColor: activeThemeDotColor }"
                aria-hidden="true"
              ></span>
            </span>
            <span class="bar-btn-label">主题</span>
            <div v-show="!showThemeMenu" class="right-tooltip" role="tooltip">
              <span class="right-tooltip-label">主题</span>
              <span class="right-tooltip-shortcut">{{ activeThemeObj?.name || '原始 · 无风格' }}</span>
            </div>
          </button>
        </div>

        <button
          ref="rightPaletteBtnRef"
          type="button"
          class="bar-action-btn right-nav-target"
          :class="{
            'is-active': themePanelVisible && previewVisible && !isMarkdownEmpty,
            'is-disabled': isMarkdownEmpty
          }"
          :disabled="isMarkdownEmpty"
          :aria-pressed="themePanelVisible && previewVisible && !isMarkdownEmpty"
          :aria-disabled="isMarkdownEmpty"
          data-no-tooltip="true"
          @mouseenter="!isMarkdownEmpty && handleRightBarHover($event)"
          @focus="!isMarkdownEmpty && handleRightBarHover($event)"
          @click="handlePaletteButtonClick"
          aria-label="自定义主题"
        >
          <span class="right-btn-icon ic-theme">
            <Palette size="18" stroke-width="1.7" />
          </span>
          <span class="bar-btn-label">自定义</span>
          <div class="right-tooltip" role="tooltip">
            <span class="right-tooltip-label">{{ isMarkdownEmpty ? '输入内容后可自定义主题' : '自定义主题' }}</span>
          </div>
        </button>
      </div>
    </aside>

    <Teleport to="body">
      <Transition name="liquid-pop-right">
        <div
          v-if="showThemeMenu"
          ref="themePopoutRef"
          class="theme-popout-panel"
          :style="themePopoutStyle"
          role="listbox"
          aria-label="选择排版主题"
        >
          <div class="theme-popout-section-row">
            <span class="theme-popout-section-label">内置主题</span>
            <span class="theme-popout-section-count">{{ groupedRightThemes.builtIn.length }}</span>
          </div>
          <div class="theme-popout-list">
            <button
              v-for="t in groupedRightThemes.builtIn"
              :key="t.id"
              type="button"
              role="option"
              :aria-selected="t.id === themeId"
              class="popout-item theme-popout-option"
              :class="{ 'is-active': t.id === themeId }"
              @click="handleSelectTheme(t.id)"
            >
              <span
                class="right-theme-mini-swatch"
                :class="{ 'is-dark-swatch': t.dark }"
                :style="{ backgroundColor: t.styles?.['--bg-preview'] || t.styles?.['--bg-editor'] || '#FFFFFF' }"
                aria-hidden="true"
              >
                <span class="right-swatch-accent" :style="{ backgroundColor: t.styles?.['--accent-color'] || '#64748B' }"></span>
                <span class="right-swatch-line" :style="{ backgroundColor: t.styles?.['--text-main'] || '#1F2328' }"></span>
              </span>
              <span class="theme-popout-option-name">{{ t.name }}</span>
              <Check v-if="t.id === themeId" size="13.5" class="theme-popout-check" />
            </button>

            <div class="popout-divider"></div>

            <div class="theme-popout-section-row">
              <span class="theme-popout-section-label">我的主题</span>
              <span class="theme-popout-section-count">{{ groupedRightThemes.custom.length }}</span>
            </div>
            <template v-if="groupedRightThemes.custom.length > 0">
              <div
                v-for="t in groupedRightThemes.custom"
                :key="t.id"
                class="theme-popout-custom-row"
                :class="{ 'is-active': t.id === themeId, 'is-editing': editingThemeId === t.id }"
              >
                <div v-if="editingThemeId === t.id" class="theme-popout-rename-wrap">
                  <span
                    class="right-theme-mini-swatch"
                    :class="{ 'is-dark-swatch': t.dark }"
                    :style="{ backgroundColor: t.styles?.['--bg-preview'] || t.styles?.['--bg-editor'] || '#FFFFFF' }"
                    aria-hidden="true"
                  >
                    <span class="right-swatch-accent" :style="{ backgroundColor: t.styles?.['--accent-color'] || '#64748B' }"></span>
                    <span class="right-swatch-line" :style="{ backgroundColor: t.styles?.['--text-main'] || '#1F2328' }"></span>
                  </span>
                  <input
                    :ref="setThemeRenameInputRef"
                    v-model="editingThemeNameDraft"
                    type="text"
                    class="theme-popout-rename-input"
                    maxlength="40"
                    placeholder="主题名称"
                    aria-label="自定义主题名称"
                    @click.stop
                    @keydown.enter.prevent="commitThemeRename(t)"
                    @keydown.esc.stop.prevent="cancelThemeRename"
                    @blur="commitThemeRename(t)"
                  />
                </div>
                <template v-else>
                  <button
                    type="button"
                    role="option"
                    :aria-selected="t.id === themeId"
                    class="popout-item theme-popout-option theme-popout-custom-btn"
                    :class="{ 'is-active': t.id === themeId }"
                    @click="handleSelectTheme(t.id)"
                  >
                    <span
                      class="right-theme-mini-swatch"
                      :class="{ 'is-dark-swatch': t.dark }"
                      :style="{ backgroundColor: t.styles?.['--bg-preview'] || t.styles?.['--bg-editor'] || '#FFFFFF' }"
                      aria-hidden="true"
                    >
                      <span class="right-swatch-accent" :style="{ backgroundColor: t.styles?.['--accent-color'] || '#64748B' }"></span>
                      <span class="right-swatch-line" :style="{ backgroundColor: t.styles?.['--text-main'] || '#1F2328' }"></span>
                    </span>
                    <span class="theme-popout-option-name">{{ t.name }}</span>
                  </button>
                  <span class="theme-popout-custom-tail">
                    <Check v-if="t.id === themeId" size="13.5" class="theme-popout-check" />
                    <button
                      type="button"
                      class="theme-popout-rename-btn"
                      aria-label="重命名主题"
                      title="重命名"
                      @click.stop="startThemeRename(t)"
                    >
                      <Pencil size="12" :stroke-width="1.85" />
                    </button>
                  </span>
                </template>
              </div>
            </template>
            <div v-else class="theme-popout-empty">
              <span class="theme-popout-empty-text">暂无自定义主题</span>
              <button
                type="button"
                class="theme-popout-create-btn"
                :disabled="isMarkdownEmpty"
                @click="handleCreateThemeFromPopout"
              >去创建</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="liquid-pop-right">
        <div
          v-if="showCopyMenu"
          ref="copyPopoutRef"
          class="copy-popout-panel"
          :style="copyPopoutStyle"
          role="menu"
        >
          <div class="popout-header">
            <span class="popout-title">一键复制排版</span>
          </div>
          <div class="popout-items">
            <button
              v-for="item in copyPlatformItems"
              :key="item.key"
              class="popout-item"
              role="menuitem"
              @click="handleSelectCopyAction(item.action)"
            >
              <div class="popout-icon-box" :class="item.boxClass">
                <img :src="item.icon" class="popout-brand-icon" :alt="item.label" />
              </div>
              <span class="popout-item-name">{{ item.label }}</span>
            </button>

            <div class="popout-divider"></div>

            <button class="popout-item" role="menuitem" @click="handleSelectCopyAction(handleCopyMarkdownText)">
              <div class="popout-icon-box md-bg">
                <img src="/svg/md.svg" class="popout-brand-icon" alt="Markdown" />
              </div>
              <span class="popout-item-name">Markdown 源码</span>
            </button>
          </div>
        </div>
      </Transition>

      <div class="toast-deck-container">
        <TransitionGroup name="toast-deck">
          <div 
            v-for="(toast, index) in toastList" 
            :key="toast.id" 
            class="toast-deck-card"
            :style="getToastStyle(index)"
          >
            <CircleCheck size="16" :stroke-width="2" class="toast-check-icon" />
            <span class="toast-text">{{ toast.msg }}</span>
          </div>
        </TransitionGroup>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.preview-panel {
  display: flex;
  flex-direction: row;
  height: 100%;
  max-height: 100%;
  min-height: 0;
  background: transparent;
  overflow: hidden;
}

.preview-panel.is-standalone-rail {
  overflow: visible;
}

.preview-clip-slot {
  flex: 1;
  min-width: 0;
  min-height: 0;
  max-height: 100%;
  height: 100%;
  display: flex;
  overflow: hidden;
  position: relative;
}

.preview-clip-slot.is-collapsed {
  pointer-events: none;
}

.preview-main-content {
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  max-height: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-preview);
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transform-origin: right center;
  will-change: transform, opacity;
  transition: background 0.3s ease,
              opacity 220ms cubic-bezier(0.32, 0, 0.24, 1),
              transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.preview-main-content.is-motion-collapsing {
  flex: 0 0 var(--preview-freeze-w, 100%);
  width: var(--preview-freeze-w, 100%);
}

.preview-main-content.is-collapsed {
  opacity: 0;
  transform: translate3d(24px, 0, 0) scale(0.985);
  pointer-events: none;
}

.preview-main-content.is-motion-expanding-from {
  flex: 0 0 var(--preview-freeze-w, 100%);
  width: var(--preview-freeze-w, 100%);
  opacity: 0;
  transform: translate3d(24px, 0, 0) scale(0.985);
  transition: none;
}

.preview-main-content.is-motion-expanding {
  flex: 0 0 var(--preview-freeze-w, 100%);
  width: var(--preview-freeze-w, 100%);
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
  transition: background 0.3s ease,
              opacity 280ms cubic-bezier(0.22, 1, 0.36, 1) 70ms,
              transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.theme-sidebar-wrapper {
  width: clamp(16.5rem, 20vw, 26rem);
  max-width: 46%;
  min-width: 0;
  flex: 0 1 auto;
  height: 100%;
  max-height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--glass-chrome-bg);
  backdrop-filter: var(--glass-chrome-blur);
  -webkit-backdrop-filter: var(--glass-chrome-blur);
  border-left: 1px solid var(--border-color);
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.78), var(--shadow-sidebar-right);
  box-sizing: border-box;
  z-index: 6;
  contain: layout style paint;
  will-change: transform, opacity;
  transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
}

html.dark .theme-sidebar-wrapper {
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.08), var(--shadow-sidebar-right);
}

/* 抽屉轻量滑入滑出（纯 GPU transform + opacity，避免逐帧 width 重排整篇预览文章） */
.theme-slide-enter-active {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease-out;
}

.theme-slide-leave-active {
  transition: transform 150ms cubic-bezier(0.4, 0, 1, 1), opacity 120ms ease-in;
  pointer-events: none;
}

.theme-slide-enter-from,
.theme-slide-leave-to {
  transform: translate3d(24px, 0, 0);
  opacity: 0;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 16px;
  height: 48px;
  border-bottom: 1px solid var(--border-color);
  box-sizing: border-box;
}

.preview-header-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
  font-family: var(--font-heading);
}

.preview-header-subtitle {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
  font-family: var(--font-sans);
}

/* ── 右侧侧边栏 (Right Navigation Bar with Muse Glider) ── */
.preview-right-bar {
  width: 52px;
  flex-shrink: 0;
  background: transparent;
  border-left: 1px solid var(--border-subtle, #EDEDF0);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0 14px;
  box-sizing: border-box;
  z-index: 70;
  position: relative;
  transition: border-color 0.25s ease;
}

.preview-right-bar::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--glass-chrome-bg);
  backdrop-filter: var(--glass-chrome-blur);
  -webkit-backdrop-filter: var(--glass-chrome-blur);
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.86);
  pointer-events: none;
  z-index: -1;
  transition: background 0.25s ease, box-shadow 0.25s ease;
}

html.dark .preview-right-bar {
  border-left-color: var(--border-color, rgba(255, 255, 255, 0.08));
}

html.dark .preview-right-bar::before {
  background: var(--glass-chrome-bg, var(--surface-base));
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.05);
}

.bar-top,
.bar-bottom {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 100%;
  position: relative;
  z-index: 2;
}

/* ── 移动端：右侧栏改成底部操作行（P1-4）──
   50px 竖栏在手机预览里白占宽度，文章只剩约 325px；改成横排贴底，
   文章拿满宽。发布/复制/模式/眼睛/主题五个按钮一个不少，
   复制菜单是 fixed 定位且左右都钳制在视口内，换行后仍能正常弹出。 */
@media (max-width: 960px) {
  .preview-panel {
    flex-direction: column;
  }
  .preview-clip-slot,
  .preview-main-content {
    order: 1;
    flex: 1 1 auto;
    min-height: 0;
    width: 100%;
  }
  /* 主题侧栏若开着：移动端改为底部抽屉风格，给足操作高度并改用垂直滑入避免横滑灰框闪烁。 */
  .theme-sidebar-wrapper {
    order: 1;
    width: 100%;
    max-width: 100%;
    height: 58vh;
    height: 58dvh;
    max-height: 64dvh;
    flex: 0 0 auto;
    border-left: none;
    border-top: 1px solid rgba(15, 23, 42, 0.08);
    border-radius: 26px 26px 0 0;
    background: #F2F5F8;
    padding-bottom: env(safe-area-inset-bottom, 0px);
    box-shadow: 0 -14px 36px -8px rgba(15, 23, 42, 0.14);
    overflow: hidden;
  }
  html.dark .theme-sidebar-wrapper,
  html[data-color-mode="dark"] .theme-sidebar-wrapper {
    background: var(--surface-base, #242422);
    border-top-color: var(--border-color, rgba(255, 255, 255, 0.14));
    box-shadow: 0 -16px 40px rgba(0, 0, 0, 0.50);
  }
  .theme-slide-enter-active,
  .theme-slide-leave-active {
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
  }
  .theme-slide-enter-from,
  .theme-slide-leave-to {
    width: 100%;
    transform: translateY(100%);
    opacity: 0;
  }
  .preview-right-bar {
    order: 2;
    width: 100%;
    height: auto;
    flex: 0 0 auto;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 6px 10px calc(6px + env(safe-area-inset-bottom));
    border-left: none;
    border-top: 1px solid var(--border-subtle, #EDEDF0);
  }
  .bar-top,
  .bar-bottom {
    flex-direction: row;
    width: auto;
    gap: 8px;
  }
  .bar-divider {
    width: 1px;
    height: 24px;
  }
  /* 横排后提示条还按“按钮左侧”定位会乱飞，触屏上本来也不靠它：直接藏掉。 */
  .right-tooltip {
    display: none;
  }
  /* 横排底栏：图标下面加一行小字（发布 / 复制 / 手机预览 / 隐藏预览 / 主题），
     触屏上没有 hover 提示，纯图标只能靠猜；底栏高度随之长一点。 */
  .preview-right-bar .bar-publish-btn,
  .preview-right-bar .bar-action-btn {
    flex-direction: column;
    width: 52px;
    height: 52px;
    border-radius: 12px;
    gap: 2px;
  }
  .preview-right-bar .right-btn-icon {
    width: auto;
    height: auto;
  }
  .preview-right-bar .bar-btn-label {
    display: block;
    font-size: 10px;
    line-height: 1;
    font-weight: 500;
    color: var(--text-muted, #64748B);
    white-space: nowrap;
  }

  /* 手机预览：发布 / 复制 / 主题已移到顶部工具栏，手机预览 / 隐藏预览直接去掉，
     底栏不再留任何按钮，整条藏掉，文章拿满高。 */
  .preview-right-bar {
    display: none;
  }
}

/* ── 触屏：液体滑块是 hover/focus 驱动，触屏上点之前不会动，只会
   停在上一个位置上误导人，直接藏掉；按钮热区扩到 44px，视觉图标不变。 */
@media (hover: none) {
  .right-glider {
    display: none;
  }
  .bar-publish-btn,
  .bar-action-btn {
    width: 44px;
    height: 44px;
  }
}

/* ★ 右侧栏液态玻璃水滴滑块 (Right Liquid Glider) ★ */
.right-glider {
  position: absolute;
  top: 0;
  left: 0;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(245, 243, 238, 0.92) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 1),
    inset 0 -1px 0 rgba(24, 24, 27, 0.045),
    0 3px 10px -2px rgba(24, 24, 27, 0.10),
    0 0 0 1px rgba(24, 24, 27, 0.06);
  opacity: 0;
  pointer-events: none;
  z-index: 1;
  transition: transform 380ms cubic-bezier(0.22, 1.24, 0.34, 1),
              width 300ms var(--ease-glide),
              height 300ms var(--ease-glide),
              border-radius 300ms var(--ease-glide),
              opacity 200ms ease;
  will-change: transform;
}

.right-glider.is-visible {
  opacity: 1;
}

html.dark .right-glider {
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.08) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    inset 0 -1px 0 rgba(0, 0, 0, 0.38),
    0 4px 12px rgba(0, 0, 0, 0.36);
}

.mode-icon-swap-enter-active,
.mode-icon-swap-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.mode-icon-swap-enter-from,
.mode-icon-swap-leave-to {
  opacity: 0;
  transform: scale(0.86);
}

.bar-divider {
  width: 22px;
  height: 1px;
  flex: none;
  background: var(--border-color, #E2E8F0);
  margin: 2px 0;
  opacity: 0.8;
  border-radius: 1px;
}

html.dark .bar-divider {
  background: rgba(255, 255, 255, 0.12);
}

/* 按钮通用原型（与左侧栏 NavSidebar 完全同款：无框透明常态 + 悬停液态滑块 + 激活立体胶囊） */
.bar-publish-btn,
.bar-action-btn {
  position: relative;
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: transparent;
  border: none;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  padding: 0;
  z-index: 2;
  outline: none;
  transition: color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, transform 0.12s;
  -webkit-tap-highlight-color: transparent;
}

.bar-publish-btn,
.bar-action-btn.copy-main-btn {
  color: var(--text-main, #18181B);
}

.bar-publish-btn:hover,
.bar-action-btn.copy-main-btn:hover,
.bar-action-btn:hover {
  color: var(--text-main, #09090B);
}

html.dark .bar-publish-btn,
html.dark .bar-action-btn {
  color: var(--text-secondary, #B2AFA7);
  background: transparent;
}

html.dark .bar-publish-btn,
html.dark .bar-action-btn.copy-main-btn {
  color: var(--text-main, #D1CFC9);
}

html.dark .bar-publish-btn:hover,
html.dark .bar-action-btn.copy-main-btn:hover,
html.dark .bar-action-btn:hover {
  color: #F4F5F7;
}

/* 水滴按压微形变回弹 */
.bar-publish-btn:active,
.bar-action-btn:active {
  transform: scale(0.91, 0.96);
}

.bar-action-btn.is-active {
  color: var(--brand-primary, #18181B);
  background: rgba(24, 24, 27, 0.075);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    0 1px 3px rgba(24, 24, 27, 0.06);
}

html.dark .bar-action-btn.is-active {
  color: var(--text-main, #ECEAE4);
  background: var(--surface-active, #31312E);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 0 0 1px var(--border-strong, rgba(255, 255, 255, 0.14)),
    0 2px 8px -1px rgba(0, 0, 0, 0.36);
}

.bar-action-btn.is-disabled,
.bar-action-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}

.bar-action-btn.is-disabled:active,
.bar-action-btn:disabled:active {
  transform: none;
}

.right-theme-switcher-btn .ic-swatch {
  position: relative;
}

.right-theme-accent-dot {
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  box-shadow: 0 0 0 1.5px var(--bg-app, #F8F7F4);
  pointer-events: none;
}

html.dark .right-theme-accent-dot {
  box-shadow: 0 0 0 1.5px var(--surface-base, #20201E);
}

/* ── 右侧图标微动效 (Icon Micro-motions) ── */
/* 底栏图标下的小字标签：只在 ≤960px 的横排底栏里显示（见上方媒体块）。 */
.bar-btn-label {
  display: none;
}

.right-btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  will-change: transform;
}

/* 发布图标：纸飞机航行起飞 */
@keyframes planeFly {
  0%, 100% { transform: translate(0, 0) rotate(0deg); }
  35% { transform: translate(3px, -3px) rotate(-14deg); }
  70% { transform: translate(-1px, 1px) rotate(4deg); }
}

.bar-publish-btn:hover .ic-plane {
  animation: planeFly 0.65s var(--ease-out);
}

/* 复制图标：副本轻弹 */
@keyframes copyBounce {
  0%, 100% { transform: scale(1, 1); }
  35% { transform: scale(1.18, 0.88); }
  65% { transform: scale(0.95, 1.06); }
  85% { transform: scale(1.04, 0.98); }
}

.bar-action-btn:hover .ic-copy {
  animation: copyBounce 0.55s var(--ease-out);
}

/* 手机/电脑图标：3D 微侧向翻动 */
@keyframes deviceWiggle {
  0%, 100% { transform: rotate(0deg) scale(1, 1); }
  30% { transform: rotate(-12deg) scale(1.12); }
  60% { transform: rotate(10deg) scale(1.04); }
}

.bar-action-btn:hover .ic-device {
  animation: deviceWiggle 0.6s var(--ease-out);
}

/* 预览显隐图标：即刻眨眼微弹动效 */
@keyframes eyeWink {
  0%, 100% { transform: scaleY(1) scaleX(1); }
  40% { transform: scaleY(0.14) scaleX(1.08); }
  75% { transform: scaleY(1.06) scaleX(0.98); }
}

.bar-action-btn:hover .ic-eye {
  animation: eyeWink 0.55s var(--ease-out);
}

/* 编辑区显隐图标：侧栏轻推回弹 */
@keyframes panelSlide {
  0%, 100% { transform: translateX(0) scale(1); }
  35% { transform: translateX(-2.5px) scale(1.06); }
  70% { transform: translateX(1.5px) scale(0.98); }
}

.bar-action-btn:hover .ic-panel {
  animation: panelSlide 0.55s var(--ease-out);
}

/* 排版主题色卡：以左下角装订轴心轻展摇摆 */
@keyframes swatchFan {
  0%, 100% { transform: rotate(0deg) scale(1); }
  30% { transform: rotate(-14deg) scale(1.08); }
  65% { transform: rotate(8deg) scale(1.04); }
}

.bar-action-btn:hover .ic-swatch {
  animation: swatchFan 0.6s var(--ease-out);
  transform-origin: 32% 72%;
}

/* 主题调色板：画板轻微摇摆 */
@keyframes paletteWiggle {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-14deg); }
  50% { transform: rotate(10deg); }
  75% { transform: rotate(-5deg); }
}

.bar-action-btn:hover .ic-theme {
  animation: paletteWiggle 0.75s ease-in-out;
  transform-origin: 50% 15%;
}

/* ── ★ 右侧 Tooltip 弹簧弹出 (Spring Tooltip pointing Left) ── */
.right-tooltip {
  position: absolute;
  right: calc(100% + 14px);
  top: 50%;
  transform: translateY(-50%) translateX(8px) scale(0.92);
  background: var(--bg-card, #FFFFFF);
  color: var(--text-main, #1F2937);
  font-family: var(--font-sans);
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.35;
  padding: 8px 13px;
  border-radius: 9px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.06);
  border: 1px solid var(--border-subtle, #EDEDF0);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease 60ms, transform 0.3s var(--ease-spring) 60ms;
  z-index: 200;
  display: flex;
  align-items: center;
  gap: 8px;
}

.right-nav-target:hover .right-tooltip,
.right-nav-target:focus-visible .right-tooltip {
  opacity: 1;
  transform: translateY(-50%) translateX(0) scale(1);
}

html.dark .right-tooltip {
  background: var(--surface-popover-solid, #262624);
  border-color: rgba(255, 255, 255, 0.12);
  color: var(--text-main, #F5F4F0);
  box-shadow: 0 8px 24px -2px rgba(0, 0, 0, 0.5), 0 2px 6px -1px rgba(0, 0, 0, 0.3);
}

.right-tooltip-label {
  font-weight: 500;
}

.right-tooltip-shortcut {
  font-family: var(--font-mono, monospace);
  font-size: 11.5px;
  font-weight: 400;
  color: #6B7280;
  letter-spacing: -0.2px;
}

html.dark .right-tooltip-shortcut {
  color: #9CA3AF;
}

.slider-trigger-container {
  position: relative;
}

.copy-popout-panel {
  position: fixed;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 14px;
  box-shadow: var(--glass-popover-shadow);
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 156px;
  z-index: 600;
  font-family: var(--font-sans);
}

/* Invisible bridge so moving cursor between button and panel doesn't flicker/close */
.copy-popout-panel::after {
  content: '';
  position: absolute;
  right: -12px;
  top: 0;
  width: 12px;
  height: 100%;
}

.popout-header {
  padding: 5px 6px 5px;
  border-bottom: 1px solid var(--border-color, rgba(0, 0, 0, 0.06));
  margin-bottom: 2px;
}

.popout-title {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-muted, #71717a);
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.popout-items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.popout-item {
  display: flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: none;
  color: var(--text-main, #18181b);
  padding: 6px 7px;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out), transform var(--motion-fast) var(--ease-out);
  width: 100%;
  box-sizing: border-box;
}

.popout-item:hover {
  background: var(--bg-capsule, #f4f4f5);
}

html.dark .popout-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

.popout-icon-box {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--bg-app, #fafafa);
  transition: transform 0.14s ease;
}

.popout-item:hover .popout-icon-box {
  transform: scale(1.08);
}

.popout-brand-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  object-fit: contain;
  display: block;
}

.popout-item-name {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-main, #18181b);
  line-height: 1;
  white-space: nowrap;
}

.popout-divider {
  height: 1px;
  background: var(--border-color, rgba(0, 0, 0, 0.06));
  margin: 4px;
}

.theme-popout-panel {
  position: fixed;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  border: 1px solid var(--glass-popover-border);
  border-radius: 14px;
  box-shadow: var(--glass-popover-shadow);
  padding: 6px;
  display: flex;
  flex-direction: column;
  width: 212px;
  max-height: min(440px, calc(100vh - 24px));
  z-index: 620;
  font-family: var(--font-sans);
  box-sizing: border-box;
}

.theme-popout-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 1px;
}

.theme-popout-section-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 7px 3px;
}

.theme-popout-section-label {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-muted, #71717a);
  letter-spacing: 0.3px;
}

.theme-popout-section-count {
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: var(--text-subtle, #a1a1aa);
}

.theme-popout-option {
  padding: 6px 8px;
  border-radius: 8px;
  gap: 8px;
}

.theme-popout-option.is-active {
  background: rgba(24, 24, 27, 0.075);
  color: var(--text-main, #18181b);
  font-weight: 500;
}

html.dark .theme-popout-option.is-active {
  background: rgba(255, 255, 255, 0.11);
  color: #f4f4f5;
}

.right-theme-mini-swatch {
  width: 17px;
  height: 17px;
  border-radius: 4.5px;
  display: inline-flex;
  flex-direction: column;
  justify-content: center;
  gap: 2.5px;
  padding: 0 3.5px;
  box-sizing: border-box;
  border: 1px solid rgba(15, 23, 42, 0.14);
  flex-shrink: 0;
}

.right-theme-mini-swatch.is-dark-swatch {
  border-color: rgba(255, 255, 255, 0.22);
}

.right-swatch-accent {
  width: 7px;
  height: 2px;
  border-radius: 999px;
}

.right-swatch-line {
  width: 9px;
  height: 1.5px;
  border-radius: 999px;
  opacity: 0.65;
}

.theme-popout-option-name {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.theme-popout-check {
  flex-shrink: 0;
  color: var(--text-main, #18181b);
  opacity: 0.85;
}

html.dark .theme-popout-check {
  color: #f4f4f5;
}

.theme-popout-custom-row {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: 8px;
}

.theme-popout-custom-btn {
  width: 100%;
  padding-right: 28px;
}

.theme-popout-custom-row:hover .theme-popout-custom-btn:not(.is-active) {
  background: var(--bg-hover, rgba(24, 24, 27, 0.05));
}

.theme-popout-custom-tail {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.theme-popout-rename-btn {
  position: absolute;
  inset: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted, #71717a);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  padding: 0;
  transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease;
}

.theme-popout-custom-row:hover .theme-popout-rename-btn,
.theme-popout-custom-row:focus-within .theme-popout-rename-btn {
  opacity: 1;
  pointer-events: auto;
}

.theme-popout-custom-row:hover .theme-popout-check,
.theme-popout-custom-row:focus-within .theme-popout-check {
  opacity: 0;
}

.theme-popout-rename-btn:hover {
  background: rgba(24, 24, 27, 0.08);
  color: var(--text-main, #18181b);
}

html.dark .theme-popout-rename-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #f4f4f5;
}

.theme-popout-rename-wrap {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: 8px;
  background: rgba(24, 24, 27, 0.055);
  box-shadow: inset 0 0 0 1px rgba(24, 24, 27, 0.18);
  box-sizing: border-box;
}

html.dark .theme-popout-rename-wrap {
  background: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.24);
}

.theme-popout-rename-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-main, #18181b);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.4;
  padding: 1px 0;
  outline: none;
}

html.dark .theme-popout-rename-input {
  color: #f4f4f5;
}

.theme-popout-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
}

.theme-popout-empty-text {
  font-size: 11.5px;
  color: var(--text-subtle, #94a3b8);
}

.theme-popout-create-btn {
  border: none;
  border-radius: 7px;
  padding: 3px 9px;
  font-size: 11.5px;
  font-weight: 500;
  background: var(--tile-bg);
  color: var(--tile-text);
  box-shadow: var(--tile-shadow);
  cursor: pointer;
  transition: background 0.14s ease, opacity 0.14s ease;
}

.theme-popout-create-btn:hover:not(:disabled) {
  background: var(--tile-hover-bg);
}

.theme-popout-create-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

/* Card Deck 3D Layered Notifications matching Screenshot */
.toast-deck-container {
  position: fixed;
  right: 28px;
  bottom: 28px;
  width: auto;
  min-width: 220px;
  height: 42px;
  z-index: 999999;
  pointer-events: none;
}

.toast-deck-card {
  position: absolute;
  right: 0;
  bottom: 0;
  background: var(--glass-popover-bg);
  backdrop-filter: var(--glass-popover-blur);
  -webkit-backdrop-filter: var(--glass-popover-blur);
  color: var(--text-main, #18181b);
  border: 1px solid var(--glass-popover-border);
  border-radius: 12px;
  box-shadow: var(--glass-popover-shadow);
  padding: 9px 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-sans);
  user-select: none;
  transform-origin: center bottom;
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1),
              opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1),
              box-shadow 0.35s ease;
  white-space: nowrap;
}

html.dark .toast-deck-card {
  background: var(--glass-popover-bg);
  border-color: var(--glass-popover-border);
  color: #f3f4f6;
  box-shadow: var(--glass-popover-shadow);
}

.toast-check-icon {
  color: #10b981;
  flex-shrink: 0;
  /* E. 复制/导出成功：对勾弹出 + 现有 toast-deck 堆叠 */
  animation: nx-check-pop 320ms var(--ease-out) both;
}

.toast-text {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
}

/* Toast Deck Vue Transitions */
.toast-deck-enter-active,
.toast-deck-leave-active {
  transition: transform 0.35s var(--ease-standard), opacity 0.35s var(--ease-standard), box-shadow 0.35s var(--ease-standard);
}

.toast-deck-enter-from {
  opacity: 0 !important;
  transform: translateY(24px) scale(0.9) !important;
}

.toast-deck-leave-to {
  opacity: 0 !important;
  transform: translateY(12px) scale(0.92) !important;
}
</style>

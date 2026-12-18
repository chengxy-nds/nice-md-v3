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
import { themes } from '../utils/themePresets';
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
  themePanelVisible: {
    type: Boolean,
    default: false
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
  'save-theme',
  'save-custom-theme',
  'rename-custom-theme',
  'update:themePanelVisible'
]);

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

async function handleElementClick(sectionName) {
  if (!String(props.markdown || '').trim()) return;
  const targetKey = (sectionName === 'pre' || sectionName === 'code') ? 'code' : ((sectionName === 'th' || sectionName === 'td' || sectionName === 'thead' || sectionName === 'tbody' || sectionName === 'tr' || sectionName === 'tables') ? 'table' : sectionName);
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

watch(() => props.previewVisible, (visible) => {
  if (rightGliderRef.value) rightGliderRef.value.classList.remove('is-visible');
  clearTimeout(rightStretchTimer);
  rightGliderSuppressed = true;
  clearTimeout(rightGliderSuppressTimer);
  rightGliderSuppressTimer = setTimeout(() => { rightGliderSuppressed = false; }, 460);

  const isDesktop = typeof window !== 'undefined' && window.innerWidth > 960;
  const prefersReduced = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!isDesktop || prefersReduced) {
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
    previewDom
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
  activeCopyAnchorRef.value = null;
  openCopyMenu({ pinned: true });
};

/* 顶部工具栏的“复制”按钮（手机预览模式）在 App.vue 里，菜单状态仍归这里管：
   把顶部按钮作为锚点打开 / 关闭菜单，弹出层位置按它来算。 */
const toggleCopyMenuFrom = (anchorEl) => {
  if (showCopyMenu.value) {
    closeCopyMenu();
    return;
  }
  activeCopyAnchorRef.value = anchorEl || null;
  openCopyMenu({ pinned: true });
};

defineExpose({ toggleCopyMenuFrom });

const handleSelectCopyAction = (actionFn) => {
  closeCopyMenu();
  actionFn();
};

const handlePaletteButtonClick = () => {
  if (!props.previewVisible) {
    emit('togglePreview');
    emit('update:themePanelVisible', true);
    return;
  }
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
          :isWeChatMode="isWeChatMode"
          :editorVisible="props.editorVisible"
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
            :themeId="props.themeId"
            :codeThemeId="props.codeThemeId"
            :activeInspectKey="activeInspectKey"
            :open="themePanelVisible && previewVisible"
            @update:modelValue="handleLiveStyleUpdate"
            @update:codeThemeId="val => emit('update:codeThemeId', val)"
            @section-focus="key => { activeInspectKey = key || ''; }"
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
        <button
          ref="rightPaletteBtnRef"
          type="button"
          class="bar-action-btn right-nav-target"
          :class="{ 'is-active': themePanelVisible && previewVisible }"
          :aria-pressed="themePanelVisible && previewVisible"
          data-no-tooltip="true"
          @mouseenter="handleRightBarHover"
          @focus="handleRightBarHover"
          @click="handlePaletteButtonClick"
          aria-label="自定义主题"
        >
          <span class="right-btn-icon ic-theme">
            <Palette size="18" stroke-width="1.7" />
          </span>
          <span class="bar-btn-label">自定义</span>
          <div class="right-tooltip" role="tooltip">
            <span class="right-tooltip-label">自定义主题</span>
          </div>
        </button>
      </div>
    </aside>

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

  /* iOS：手机阅读边距 16px（桌面保持 24px）。只改面板留白，不动文章排版。 */
  .markdown-body {
    padding: 0 16px;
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
.preview-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 0;
  background-color: var(--bg-editor);
  color: var(--text-main);
  transition: background-color 0.3s ease, color 0.3s ease;
}

.preview-body::-webkit-scrollbar {
  display: none;
}
/* Standard Markdown Styles */
.preview-body:not(.is-wechat-wrapper) {
  display: block;
  padding: 0;
  background-color: var(--bg-editor);
  background-image: none;
}

.markdown-body {
  width: 100%;
  max-width: 100%;
  color: var(--ct-body-color, var(--text-main));
  background: transparent;
  line-height: 1.8;
  font-size: var(--ct-body-size, 16px);
  padding: 0px 24px;
  border-radius: 0;
  border: none;
  box-shadow: none;
  word-break: break-word;
  overflow-wrap: break-word;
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
  color: var(--ct-p-color, var(--text-main));
  font-size: var(--ct-p-size, 16px);
  line-height: var(--ct-p-lineheight, 1.9);
  margin-top: 0;
  margin-bottom: var(--ct-p-margin-bottom, 16px);
  padding-top: 8px;
  padding-bottom: 8px;
}

.markdown-body :deep(blockquote) {
  padding: 14px 22px;
  margin: 0 0 1.3em 0;
  border-left: 4px solid var(--ct-bq-border, var(--accent-color));
  background: var(--ct-bq-bg, var(--accent-bg));
  border-radius: 0 8px 8px 0;
}

.markdown-body :deep(blockquote p) {
  color: var(--ct-bq-text, var(--text-muted));
  margin-bottom: 0;
}

.markdown-body :deep(ul), .markdown-body :deep(ol) {
  padding-left: 24px;
  margin-bottom: 1.2em;
}

.markdown-body :deep(li) {
  margin-bottom: 0.5em;
}

.markdown-body :deep(:not(pre) > code) {
  font-family: "SF Mono", Consolas, Monaco, monospace;
  font-size: var(--ct-code-size, 0.88em);
  background: var(--ct-code-bg, var(--code-bg));
  color: var(--ct-code-color, var(--code-text));
  padding: 2px 7px;
  border-radius: 5px;
}

.markdown-body :deep(pre) {
  position: relative;
  background-color: var(--ct-pre-bg, var(--hljs-bg, #282c34));
  color: var(--hljs-text, #abb2bf);
  padding: 16px 16px 16px 16px;
  border-radius: 8px;
  box-shadow: rgba(0, 0, 0, 0.2) 0px 6px 18px;
  text-align: left;
  overflow-x: auto !important;
  -ms-overflow-style: none !important;
  scrollbar-width: none !important;
  margin-bottom: 1.2em;
}

.markdown-body :deep(pre::-webkit-scrollbar) {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}

.markdown-body :deep(pre)::after {
  content: attr(data-lang);
  position: absolute;
  top: 7px;
  right: 16px;
  color: var(--hljs-mac-text, #5c6370);
  font-family: var(--font-heading), sans-serif;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.markdown-body :deep(pre code) {
  font-family: Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace !important;
  background: transparent;
  color: inherit;
  padding: 0;
  border-radius: 0;
  font-size: 13px !important;
  display: -webkit-box !important;
  min-width: 100%;
  white-space: pre;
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

.markdown-body :deep(strong:not([data-material="true"]):not([data-material="true"] *)),
.markdown-body :deep(b:not([data-material="true"]):not([data-material="true"] *)) {
  color: var(--ct-strong-color, var(--accent-color));
  font-weight: var(--ct-strong-weight, 700);
  background: transparent;
  border: none;
}

.markdown-body :deep(img:not([data-material="true"]):not([data-material="true"] *)) {
  max-width: 100%;
  border-radius: var(--ct-img-radius, 8px);
  margin: 16px 0;
}

/* WeChat Simulated Phone Frame */
.preview-body.is-wechat-wrapper {
  background: rgba(0, 0, 0, 0.04);
  padding: 1.875rem 1.25rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  overflow-y: auto;
  min-height: 100%;
}

/* 窄屏：wrapper 左右各 20px padding + 50px 右侧栏，375px 框必溢出；padding 缩到 8px。 */
@media (max-width: 480px) {
  .preview-body.is-wechat-wrapper {
    padding: 12px 8px;
  }
}

.wechat-phone-frame {
  display: flex;
  flex-direction: column;
  width: 23.5rem;
  max-width: 100%;
  height: 46.5rem;
  min-height: 44rem;
  flex-shrink: 0;
  background: #ffffff;
  border-radius: 2.5rem;
  border: 0.625rem solid #1c1c1e;
  box-shadow: 0 1.25rem 2.5rem rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.08);
  font-family: -apple-system-font, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", sans-serif;
  color: #3f3f3f;
  position: relative;
  box-sizing: border-box;
  overflow: hidden;
  margin: auto 0;
}

.phone-screen-scroll {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
  display: flex;
  flex-direction: column;
}

.phone-screen-scroll::-webkit-scrollbar {
  display: none;
}

.phone-dynamic-island {
  width: 5rem;
  height: 1.125rem;
  background: #000000;
  border-radius: 0.75rem;
  position: absolute;
  top: 0.375rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  pointer-events: none;
}

.phone-status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.625rem 1.5rem 0.25rem 1.5rem;
  background: #ffffff;
  font-size: 0.75rem;
  font-weight: 600;
  border-bottom: 1px solid #f2f2f2;
}

.phone-home-indicator {
  width: 7.5rem;
  height: 0.25rem;
  background: #000000;
  border-radius: 0.125rem;
  margin: 0.625rem auto 0.375rem auto;
  flex-shrink: 0;
  opacity: 0.25;
}

.phone-article-header {
  padding: 20px 20px 10px 20px;
  background: #ffffff;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

.phone-title {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.4;
  margin-bottom: 10px;
  color: #000;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  word-break: break-all;
  overflow-wrap: anywhere;
  word-wrap: break-word;
  white-space: normal;
}

.phone-meta {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #8c8c8c;
}

.phone-author {
  color: #576b95;
  font-weight: 600;
}

.phone-account {
  color: #576b95;
}

.wechat-body {
  padding: 10px 20px 20px 20px;
  color: var(--ct-body-color, #3f3f3f);
  font-size: 15px;
  line-height: 1.75;
  letter-spacing: 0.05em;
  background: var(--ct-body-bg, #ffffff);
  text-align: justify;
}

.wechat-body :deep(h1) {
  color: var(--ct-h1-color, #000);
  font-size: var(--ct-h1-size, 22px);
  font-weight: var(--ct-h1-weight, bold);
  margin-top: 30px;
  margin-bottom: 20px;
  text-align: center;
  padding-bottom: 8px;
}

.wechat-body :deep(h2) {
  color: var(--ct-h2-color, #000);
  font-size: var(--ct-h2-size, 18px);
  font-weight: var(--ct-h2-weight, bold);
  margin-top: 26px;
  margin-bottom: 16px;
  padding-left: 10px;
}

.wechat-body :deep(h3) {
  color: var(--ct-h3-color, #000);
  font-size: var(--ct-h3-size, 16px);
  font-weight: var(--ct-h3-weight, bold);
  margin-top: 22px;
  margin-bottom: 12px;
}

.wechat-body :deep(h4:not([data-material="true"])), .wechat-body :deep([data-heading="h4"]:not([data-material="true"])) {
  color: var(--ct-h4-color, inherit);
  font-size: var(--ct-h4-size, 15px);
  font-weight: var(--ct-h4-weight, bold);
  margin-top: 18px;
  margin-bottom: 8px;
}

.wechat-body :deep(h5:not([data-material="true"])), .wechat-body :deep([data-heading="h5"]:not([data-material="true"])) {
  color: var(--ct-h5-color, inherit);
  font-size: var(--ct-h5-size, 14px);
  font-weight: var(--ct-h5-weight, bold);
  margin-top: 14px;
  margin-bottom: 6px;
}

.wechat-body :deep(h6:not([data-material="true"])), .wechat-body :deep([data-heading="h6"]:not([data-material="true"])) {
  color: var(--ct-h6-color, inherit);
  font-size: var(--ct-h6-size, 13px);
  font-weight: var(--ct-h6-weight, bold);
  margin-top: 14px;
  margin-bottom: 6px;
}

.wechat-body :deep(p) {
  color: var(--ct-p-color, #3f3f3f);
  font-size: var(--ct-p-size, 15px);
  line-height: var(--ct-p-lineheight, 1.75);
  margin-bottom: 1.5em;
}

.wechat-body :deep(blockquote) {
  padding: 12px 18px;
  margin: 0 0 1.5em 0;
  border-left: 4px solid var(--ct-bq-border, #576b95);
  background: var(--ct-bq-bg, transparent);
  border-radius: 4px;
  font-size: 14px;
}

.wechat-body :deep(blockquote p) {
  margin-bottom: 0;
  color: var(--ct-bq-text, #7f7f7f);
}

.wechat-body :deep(strong),
.wechat-body :deep(b) {
  color: var(--ct-strong-color, inherit);
  font-weight: var(--ct-strong-weight, 700);
}

.wechat-body :deep(img) {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 16px auto;
  border-radius: var(--ct-img-radius, 8px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.06);
}

.wechat-body :deep(section[data-role="image-container"]) {
  margin: 20px 0;
  text-align: center;
}

.wechat-body :deep(ul), .wechat-body :deep(ol) {
  padding-left: 20px;
  margin-bottom: 1.5em;
}

.wechat-body :deep(li) {
  margin-bottom: 0.5em;
}

/* Preserve original WeChat layout containers extracted with "保留原样排版" */
.wechat-body :deep([data-wechat-preserved="true"]) {
  box-sizing: border-box;
  max-width: 100%;
  overflow-wrap: break-word;
}

.wechat-body :deep([data-wechat-preserved="true"] p) {
  margin: 0;
  color: inherit;
  font-size: inherit;
  line-height: inherit;
}

.wechat-body :deep([data-wechat-preserved="true"] h1),
.wechat-body :deep([data-wechat-preserved="true"] h2),
.wechat-body :deep([data-wechat-preserved="true"] h3),
.wechat-body :deep([data-wechat-preserved="true"] h4) {
  margin: 0;
  padding: 0;
  text-align: inherit;
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
}

.wechat-body :deep([data-wechat-preserved="true"] blockquote) {
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 0;
  font-size: inherit;
}

.wechat-body :deep([data-wechat-preserved="true"] img) {
  max-width: 100%;
  height: auto;
  margin: 0;
  border-radius: 0;
  box-shadow: none;
  display: inline-block;
  vertical-align: bottom;
}

.wechat-body :deep([data-wechat-preserved="true"] ul),
.wechat-body :deep([data-wechat-preserved="true"] ol) {
  padding-left: 1.25em;
  margin: 0;
}

.wechat-body :deep([data-wechat-preserved="true"] li) {
  margin-bottom: 0;
}

.wechat-body :deep(code) {
  font-family: monospace;
  font-size: var(--ct-code-size, 13px);
  background: var(--ct-code-bg, #f5f6fa);
  color: var(--ct-code-color, #ff502c);
  padding: 2px 6px;
  border-radius: 3px;
}

.wechat-body :deep(pre) {
  background: var(--ct-pre-bg, #282c34);
  padding: 8px 14px 14px 14px;
  /* border-radius: 0 0 5px 5px; */
  /* box-shadow: rgba(0, 0, 0, 0.55) 0px 2px 10px; */
  text-align: left;
  overflow-x: auto !important;
  margin: 0;
  white-space: pre !important;
  word-break: normal !important;
  word-wrap: normal !important;
}

.wechat-body :deep(pre code) {
  background: transparent;
  color: #abb2bf;
  padding: 0;
  border-radius: 0;
  font-size: 13px;
  display: -webkit-box !important;
  min-width: 100%;
  white-space: pre !important;
  word-break: normal !important;
  word-wrap: normal !important;
}

.phone-article-footer {
  padding: 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: #8c8c8c;
  border-top: 1px solid #f2f2f2;
  background: #ffffff;
}

.read-more {
  color: #576b95;
}

.math-block {
  text-align: center;
  margin: 1.2em 0;
  overflow-x: auto;
}
.math-inline {
  display: inline-block;
  vertical-align: middle;
  margin: 0 2px;
  white-space: nowrap;
}
.markdown-body :deep(.katex) {
  display: inline-block;
  vertical-align: middle;
  color: var(--accent-color, #2775b6);
}
.markdown-body :deep(.katex-display) {
  display: block;
  margin: 1.2em 0;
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
.mermaid {
  display: flex;
  justify-content: center;
  margin: 1.5em 0;
  width: 100%;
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

/* ── ultra-thin blended code-block scrollbar ── */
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
</style>

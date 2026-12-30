<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import {
  buildMinimapLines,
  computeMinimapLayout,
  minimapYToEditorScrollTop,
  findHighlightAtMinimapY
} from '../utils/editorMinimap';
import { APPEARANCE_MODE_UPDATED_EVENT } from '../utils/appearanceMode';

const props = defineProps({
  content: {
    type: String,
    default: ''
  },
  highlights: {
    type: Array,
    default: () => []
  },
  activeSegmentId: {
    type: String,
    default: ''
  },
  scrollTop: {
    type: Number,
    default: 0
  },
  scrollHeight: {
    type: Number,
    default: 0
  },
  clientHeight: {
    type: Number,
    default: 0
  }
});

const emit = defineEmits(['scroll-to', 'scroll-delta', 'select-highlight']);

const containerRef = ref(null);
const canvasRef = ref(null);
const canvasSize = ref({ width: 104, height: 600 });
const isHovered = ref(false);
const isDragging = ref(false);
const themeTick = ref(0);

let resizeObserver = null;
let themeObserver = null;
let rafDrawId = 0;
let dragOffsetY = 0;
let dragStartedOnSlider = false;
let pointerDownY = 0;
let pointerMoved = false;

function resolvePalette() {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  const isDark = Boolean(
    root && (root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark')
  );
  const darkStyle = root?.getAttribute('data-dark-style') || 'graphite';

  if (!isDark) {
    return {
      heading1: 'rgba(23, 75, 131, 0.78)',
      heading2: 'rgba(36, 91, 158, 0.66)',
      heading3: 'rgba(59, 108, 168, 0.56)',
      text: 'rgba(51, 65, 85, 0.30)',
      code: 'rgba(148, 76, 38, 0.42)',
      codeBg: 'rgba(15, 23, 42, 0.035)',
      quote: 'rgba(100, 116, 139, 0.34)',
      list: 'rgba(176, 106, 40, 0.56)',
      hr: 'rgba(148, 163, 184, 0.45)',
      sliderIdle: 'rgba(15, 23, 42, 0.055)',
      sliderHover: 'rgba(15, 23, 42, 0.095)',
      sliderActive: 'rgba(15, 23, 42, 0.135)',
      sliderBorder: 'rgba(15, 23, 42, 0.11)',
      zhuqueFill: {
        human: 'rgba(128, 198, 112, 0.34)',
        suspected: 'rgba(238, 182, 88, 0.42)',
        ai: 'rgba(238, 118, 124, 0.42)'
      },
      zhuqueTick: {
        human: '#5B9A4A',
        suspected: '#C58524',
        ai: '#D6555B'
      },
      zhuqueActiveBorder: {
        human: '#2E7D32',
        suspected: '#B45309',
        ai: '#DC2626'
      }
    };
  }

  if (darkStyle === 'idea') {
    return {
      heading1: 'rgba(116, 170, 214, 0.84)',
      heading2: 'rgba(104, 151, 187, 0.72)',
      heading3: 'rgba(130, 166, 196, 0.58)',
      text: 'rgba(188, 190, 196, 0.30)',
      code: 'rgba(106, 171, 115, 0.46)',
      codeBg: 'rgba(255, 255, 255, 0.03)',
      quote: 'rgba(134, 138, 145, 0.34)',
      list: 'rgba(207, 142, 109, 0.58)',
      hr: 'rgba(134, 138, 145, 0.38)',
      sliderIdle: 'rgba(207, 210, 216, 0.075)',
      sliderHover: 'rgba(207, 210, 216, 0.12)',
      sliderActive: 'rgba(207, 210, 216, 0.17)',
      sliderBorder: 'rgba(207, 210, 216, 0.15)',
      zhuqueFill: {
        human: 'rgba(110, 206, 136, 0.28)',
        suspected: 'rgba(245, 184, 76, 0.34)',
        ai: 'rgba(244, 112, 118, 0.38)'
      },
      zhuqueTick: {
        human: '#6AD289',
        suspected: '#F4B852',
        ai: '#F6757B'
      },
      zhuqueActiveBorder: {
        human: '#86EFAC',
        suspected: '#FDE68A',
        ai: '#FCA5A5'
      }
    };
  }

  // Warm Graphite dark palette
  return {
    heading1: 'rgba(236, 234, 228, 0.76)',
    heading2: 'rgba(220, 217, 210, 0.62)',
    heading3: 'rgba(202, 199, 192, 0.50)',
    text: 'rgba(206, 204, 198, 0.28)',
    code: 'rgba(217, 155, 82, 0.44)',
    codeBg: 'rgba(255, 255, 255, 0.028)',
    quote: 'rgba(154, 151, 143, 0.32)',
    list: 'rgba(217, 155, 82, 0.54)',
    hr: 'rgba(154, 151, 143, 0.34)',
    sliderIdle: 'rgba(255, 255, 255, 0.068)',
    sliderHover: 'rgba(255, 255, 255, 0.11)',
    sliderActive: 'rgba(255, 255, 255, 0.16)',
    sliderBorder: 'rgba(255, 255, 255, 0.14)',
    zhuqueFill: {
      human: 'rgba(114, 206, 132, 0.28)',
      suspected: 'rgba(245, 184, 76, 0.34)',
      ai: 'rgba(244, 112, 118, 0.38)'
    },
    zhuqueTick: {
      human: '#6FD48B',
      suspected: '#F3B855',
      ai: '#F6777D'
    },
    zhuqueActiveBorder: {
      human: '#86EFAC',
      suspected: '#FDE68A',
      ai: '#FCA5A5'
    }
  };
}

const debouncedContent = ref(props.content || '');
let minimapContentTimer = 0;

watch(
  () => props.content,
  (nextVal) => {
    const text = nextVal || '';
    if (minimapContentTimer) {
      window.clearTimeout(minimapContentTimer);
      minimapContentTimer = 0;
    }
    if (text.length <= 8000) {
      debouncedContent.value = text;
      return;
    }
    minimapContentTimer = window.setTimeout(() => {
      minimapContentTimer = 0;
      debouncedContent.value = text;
    }, 260);
  }
);

const lines = computed(() =>
  buildMinimapLines(debouncedContent.value, props.highlights || [], props.activeSegmentId || '')
);

const highlightedLineCount = computed(() =>
  lines.value.reduce((count, line) => (line.dominantCategory ? count + 1 : count), 0)
);

const layout = computed(() =>
  computeMinimapLayout({
    lineCount: lines.value.length,
    canvasHeight: canvasSize.value.height,
    editorScrollTop: props.scrollTop,
    editorScrollHeight: props.scrollHeight,
    editorClientHeight: props.clientHeight
  })
);

function getStrokeColorForLine(line, palette, isAccent) {
  switch (line.kind) {
    case 'heading1':
      return palette.heading1;
    case 'heading2':
      return palette.heading2;
    case 'heading3':
      return palette.heading3;
    case 'code':
    case 'code-fence':
      return palette.code;
    case 'quote':
      return palette.quote;
    case 'list':
      return isAccent ? palette.list : palette.text;
    case 'hr':
      return palette.hr;
    default:
      return isAccent ? palette.code : palette.text;
  }
}

function drawMinimap() {
  rafDrawId = 0;
  const canvas = canvasRef.value;
  if (!canvas) return;

  const width = Math.max(1, Math.floor(canvasSize.value.width));
  const height = Math.max(1, Math.floor(canvasSize.value.height));
  const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));

  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const palette = resolvePalette();
  const currentLayout = layout.value;
  const allLines = lines.value;

  const padLeft = 8;
  const gutterWidth = 3.5;
  const gutterGap = 4;
  const drawWidth = Math.max(24, width - padLeft - gutterWidth - gutterGap - 3);
  const gutterX = width - gutterWidth - 2;

  // Determine visible line range for O(visible lines) rendering performance
  const firstVisibleLine = Math.max(
    0,
    Math.floor((currentLayout.minimapScrollTop - currentLayout.paddingTop) / currentLayout.lineStep) - 1
  );
  const lastVisibleLine = Math.min(
    allLines.length - 1,
    Math.ceil(
      (currentLayout.minimapScrollTop + height - currentLayout.paddingTop) / currentLayout.lineStep
    ) + 1
  );

  // Pass 1: Code block subtle backdrop + Zhuque AI detection colored regions
  for (let i = firstVisibleLine; i <= lastVisibleLine; i += 1) {
    const line = allLines[i];
    const y = currentLayout.paddingTop + i * currentLayout.lineStep - currentLayout.minimapScrollTop;
    if (y + currentLayout.lineStep < 0 || y > height) continue;

    if (line.kind === 'code' || line.kind === 'code-fence') {
      ctx.fillStyle = palette.codeBg;
      ctx.fillRect(padLeft - 3, y - 0.5, drawWidth + 6, currentLayout.lineStep + 0.5);
    }

    if (line.highlights.length > 0) {
      for (const h of line.highlights) {
        const hx = padLeft + h.startRatio * drawWidth;
        const hw = Math.max(4, (h.endRatio - h.startRatio) * drawWidth);
        ctx.fillStyle = palette.zhuqueFill[h.category];
        ctx.fillRect(hx - 1.5, y - 0.5, Math.min(drawWidth - (hx - padLeft) + 3, hw + 3), currentLayout.lineStep + 0.4);
      }

      if (line.hasActiveHighlight && line.dominantCategory) {
        ctx.fillStyle = palette.zhuqueActiveBorder[line.dominantCategory];
        ctx.fillRect(padLeft - 4, y - 0.4, 2, currentLayout.lineStep + 0.4);
      }
    }
  }

  // Pass 2: Crisp miniature document text / code strokes
  for (let i = firstVisibleLine; i <= lastVisibleLine; i += 1) {
    const line = allLines[i];
    if (line.kind === 'blank' || line.chunks.length === 0) continue;
    const y = currentLayout.paddingTop + i * currentLayout.lineStep - currentLayout.minimapScrollTop;
    if (y + currentLayout.lineStep < 0 || y > height) continue;

    const strokeH =
      line.kind === 'heading1'
        ? Math.min(currentLayout.lineStep - 0.4, currentLayout.lineHeight + 0.7)
        : line.kind === 'heading2'
          ? Math.min(currentLayout.lineStep - 0.5, currentLayout.lineHeight + 0.35)
          : currentLayout.lineHeight;

    for (const chunk of line.chunks) {
      const cx = padLeft + chunk.startRatio * drawWidth;
      const cw = Math.max(1.5, chunk.widthRatio * drawWidth);
      ctx.fillStyle = getStrokeColorForLine(line, palette, Boolean(chunk.accent));
      ctx.fillRect(cx, y, cw, strokeH);
    }
  }

  // Pass 3: Right-edge IDE overview gutter ticks for Zhuque AI highlights
  if (highlightedLineCount.value > 0) {
    for (let i = firstVisibleLine; i <= lastVisibleLine; i += 1) {
      const line = allLines[i];
      if (!line.dominantCategory) continue;
      const y = currentLayout.paddingTop + i * currentLayout.lineStep - currentLayout.minimapScrollTop;
      if (y + currentLayout.lineStep < 0 || y > height) continue;

      ctx.fillStyle = line.hasActiveHighlight
        ? palette.zhuqueActiveBorder[line.dominantCategory]
        : palette.zhuqueTick[line.dominantCategory];
      const tickW = line.hasActiveHighlight ? gutterWidth + 1 : gutterWidth - 0.5;
      const tickX = line.hasActiveHighlight ? gutterX - 1 : gutterX;
      ctx.fillRect(tickX, y - 0.3, tickW, Math.max(2, currentLayout.lineStep + 0.4));
    }
  }

  // Pass 4: Translucent viewport slider band
  const sliderY = Math.round(currentLayout.sliderTop);
  const sliderH = Math.max(18, Math.round(currentLayout.sliderHeight));
  ctx.fillStyle = isDragging.value
    ? palette.sliderActive
    : isHovered.value
      ? palette.sliderHover
      : palette.sliderIdle;
  ctx.fillRect(0, sliderY, width, sliderH);

  // Subtle top & bottom slider hairlines
  ctx.fillStyle = palette.sliderBorder;
  ctx.fillRect(0, sliderY, width, 1);
  ctx.fillRect(0, sliderY + sliderH - 1, width, 1);

  ctx.restore();
}

function scheduleDraw() {
  if (rafDrawId) return;
  rafDrawId = window.requestAnimationFrame(drawMinimap);
}

function getLocalY(e) {
  const el = containerRef.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  return e.clientY - rect.top;
}

function handlePointerDown(e) {
  if (e.button !== 0) return;
  const el = containerRef.value;
  if (!el) return;

  const y = getLocalY(e);
  pointerDownY = y;
  pointerMoved = false;

  const currentLayout = layout.value;
  const insideSlider =
    y >= currentLayout.sliderTop && y <= currentLayout.sliderTop + currentLayout.sliderHeight;

  isDragging.value = true;
  dragStartedOnSlider = insideSlider;
  dragOffsetY = insideSlider ? y - currentLayout.sliderTop : currentLayout.sliderHeight / 2;

  try {
    el.setPointerCapture(e.pointerId);
  } catch {
    // Ignore synthetic pointer events without active pointerId
  }

  if (!insideSlider) {
    const nextScrollTop = minimapYToEditorScrollTop(
      y,
      currentLayout,
      props.scrollHeight,
      props.clientHeight
    );
    emit('scroll-to', nextScrollTop);
  }
  scheduleDraw();
}

function handlePointerMove(e) {
  if (!isDragging.value) return;
  const y = getLocalY(e);
  if (Math.abs(y - pointerDownY) > 3) {
    pointerMoved = true;
  }

  const currentLayout = layout.value;
  const targetCenterY = dragStartedOnSlider
    ? y - dragOffsetY + currentLayout.sliderHeight / 2
    : y;

  const nextScrollTop = minimapYToEditorScrollTop(
    targetCenterY,
    currentLayout,
    props.scrollHeight,
    props.clientHeight
  );
  emit('scroll-to', nextScrollTop);
}

function handlePointerUp(e) {
  if (!isDragging.value) return;
  const el = containerRef.value;
  const y = getLocalY(e);
  const wasClick = !pointerMoved;

  isDragging.value = false;
  dragStartedOnSlider = false;
  try {
    el?.releasePointerCapture(e.pointerId);
  } catch {
    // Ignore release errors
  }

  if (wasClick) {
    const hit = findHighlightAtMinimapY(y, layout.value, lines.value);
    if (hit) {
      emit('select-highlight', { id: hit.segmentId, from: hit.from, to: hit.to });
    }
  }
  scheduleDraw();
}

function handleWheel(e) {
  if (!e.deltaY) return;
  e.preventDefault();
  emit('scroll-delta', e.deltaY);
}

let lastThemeKey = '';
let themeRedrawTimer = 0;

function readCurrentThemeKey() {
  if (typeof document === 'undefined' || !document.documentElement) return '';
  const root = document.documentElement;
  const dark = root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
  const style = root.getAttribute('data-dark-style') || 'graphite';
  return `${dark ? 'dark' : 'light'}:${style}`;
}

function handleThemeChange() {
  const nextKey = readCurrentThemeKey();
  if (nextKey === lastThemeKey) return;
  lastThemeKey = nextKey;
  if (themeRedrawTimer) {
    window.clearTimeout(themeRedrawTimer);
  }
  themeRedrawTimer = window.setTimeout(() => {
    themeRedrawTimer = 0;
    themeTick.value += 1;
  }, 160);
}

watch(
  [
    lines,
    layout,
    canvasSize,
    isHovered,
    isDragging,
    themeTick
  ],
  () => {
    scheduleDraw();
  },
  { flush: 'post' }
);

onMounted(() => {
  lastThemeKey = readCurrentThemeKey();
  const el = containerRef.value;
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      canvasSize.value = { width: rect.width, height: rect.height };
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            canvasSize.value = { width, height };
          }
        }
      });
      resizeObserver.observe(el);
    }
  }

  window.addEventListener(APPEARANCE_MODE_UPDATED_EVENT, handleThemeChange);
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    themeObserver = new MutationObserver(handleThemeChange);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-color-mode', 'data-dark-style']
    });
  }

  scheduleDraw();
});

onUnmounted(() => {
  if (rafDrawId) {
    window.cancelAnimationFrame(rafDrawId);
    rafDrawId = 0;
  }
  if (minimapContentTimer) {
    window.clearTimeout(minimapContentTimer);
    minimapContentTimer = 0;
  }
  if (themeRedrawTimer) {
    window.clearTimeout(themeRedrawTimer);
    themeRedrawTimer = 0;
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  themeObserver?.disconnect();
  themeObserver = null;
  window.removeEventListener(APPEARANCE_MODE_UPDATED_EVENT, handleThemeChange);
});
</script>

<template>
  <div
    ref="containerRef"
    class="editor-minimap"
    :class="{ 'is-dragging': isDragging, 'has-highlights': highlightedLineCount > 0 }"
    role="region"
    aria-label="文档缩略图"
    data-testid="editor-minimap"
    :data-line-count="lines.length"
    :data-highlight-count="highlightedLineCount"
    :data-has-ai-highlights="highlightedLineCount > 0 ? 'true' : 'false'"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="handlePointerUp"
    @pointercancel="handlePointerUp"
    @wheel="handleWheel"
  >
    <canvas ref="canvasRef" class="editor-minimap-canvas" aria-hidden="true"></canvas>
  </div>
</template>

<style scoped>
.editor-minimap {
  position: relative;
  flex: 0 0 82px;
  width: 82px;
  height: 100%;
  min-height: 0;
  border-left: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.06));
  background: var(--bg-editor);
  user-select: none;
  touch-action: none;
  cursor: pointer;
  overflow: hidden;
  box-sizing: border-box;
  z-index: 6;
}

.editor-minimap.is-dragging {
  cursor: grabbing;
}

.editor-minimap-canvas {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@media (max-width: 1023px) {
  .editor-minimap {
    flex: 0 0 70px;
    width: 70px;
  }
}

@media (max-width: 768px) {
  .editor-minimap {
    display: none;
  }
}
</style>

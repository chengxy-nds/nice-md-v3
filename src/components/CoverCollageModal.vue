<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  X,
  LayoutGrid,
  Download,
  Copy,
  Plus,
  Trash2,
  UploadCloud,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Move,
  Crop,
  Image as ImageIcon
} from '@lucide/vue';
import ImageCropperModal from './ImageCropperModal.vue';
import {
  COLLAGE_RATIOS,
  COLLAGE_LAYOUTS,
  COLLAGE_BG_COLORS,
  extractImagesFromMarkdown,
  loadImage,
  checkCollageExportable,
  collageExportErrorMessage,
  computeCellGeometry,
  renderCollageToCanvas,
  canvasToBlob,
  downloadCanvas
} from '../utils/collageEngine';
import { writeImageBlobToClipboard } from '../utils/clipboard';
import { isStorageEnabled, uploadToOSS } from '../utils/fileStorage';
import { soundEngine } from '../utils/synthAudio';
import { logger } from '../utils/logger.js';

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  markdown: { type: String, default: '' }
});

const emit = defineEmits(['close', 'insert-image', 'toast']);

// ── State ──
const selectedRatioId = ref('wechat-cover');
const selectedLayoutId = ref('3-hero-left');
const activeLayoutCount = ref(3);
const outputWidth = ref(1880);
const outputHeight = ref(800);
const gap = ref(12);
const padding = ref(12);
const radius = ref(14);
const backgroundColor = ref('#FFFFFF');

const cellStates = ref([]);
const selectedCellIndex = ref(0);

const activeSourceTab = ref('doc'); // 'doc' | 'upload'
const mobilePanelTab = ref('source'); // 'source' | 'config' (used on ≤720px)
const docImages = ref([]);
const uploadedImages = ref([]);

const canvasRef = ref(null);
const fileInputRef = ref(null);
const imageMap = new Map();

const isExporting = ref(false);
const isUploading = ref(false);

// ── Computed ──
const activeRatio = computed(() => {
  const preset = COLLAGE_RATIOS.find(r => r.id === selectedRatioId.value);
  const width = getSafeDimension(outputWidth.value, preset?.width || 1200);
  const height = getSafeDimension(outputHeight.value, preset?.height || 800);
  return {
    ...(preset || { id: 'custom', name: '自定义尺寸', badge: '' }),
    width,
    height,
    ratio: width / height
  };
});

const isOutputSizeValid = computed(() => [outputWidth.value, outputHeight.value].every(value => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 12000;
}) && Number(outputWidth.value) * Number(outputHeight.value) <= 40000000);

// Layout mini icons must show cells in the same proportions as the live
// preview. The old fixed 68×40 (1.7:1) box never matched any output ratio
// (e.g. 1880×1600 = 1.175:1), so its cells looked wide and flat while the
// real cells were narrower — reading as "width squeezed". The box now fits
// inside a 68×68 square at the live output aspect ratio, so the icon follows
// any ratio/size change.
const layoutPreviewBoxStyle = computed(() => {
  const ratio = activeRatio.value.ratio || 1;
  const maxSide = 68;
  const minSide = 16;
  let width;
  let height;
  if (ratio >= 1) {
    width = maxSide;
    height = Math.max(minSide, maxSide / ratio);
  } else {
    height = maxSide;
    width = Math.max(minSide, maxSide * ratio);
  }
  return { width: `${Math.round(width)}px`, height: `${Math.round(height)}px` };
});

const activeLayout = computed(() => {
  return COLLAGE_LAYOUTS.find(l => l.id === selectedLayoutId.value) || COLLAGE_LAYOUTS[0];
});

const layoutCountOptions = computed(() => [...new Set(COLLAGE_LAYOUTS.map(layout => layout.cellsCount))].sort((a, b) => a - b));
const layoutsForCount = computed(() => COLLAGE_LAYOUTS.filter(layout => layout.cellsCount === activeLayoutCount.value));

const activeCellState = computed(() => {
  return cellStates.value[selectedCellIndex.value] || null;
});

function setLayoutCount(count) {
  activeLayoutCount.value = count;
  const firstLayout = COLLAGE_LAYOUTS.find(layout => layout.cellsCount === count);
  if (firstLayout && firstLayout.id !== selectedLayoutId.value) {
    selectedLayoutId.value = firstLayout.id;
  }
  soundEngine.playClick();
}

function selectLayout(layout) {
  activeLayoutCount.value = layout.cellsCount;
  selectedLayoutId.value = layout.id;
  soundEngine.playClick();
}

function getSafeDimension(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 1) return fallback;
  return Math.min(12000, Math.round(number));
}

// ── Initialize Cell States on Layout Change ──
function syncCellStates() {
  const count = activeLayout.value.cellsCount || 1;
  const next = [];
  for (let i = 0; i < count; i++) {
    next.push(cellStates.value[i] || {
      url: '',
      zoom: 1,
      panX: 0,
      panY: 0,
      alt: ''
    });
  }
  cellStates.value = next;
  if (selectedCellIndex.value >= count) {
    selectedCellIndex.value = 0;
  }
}

// ── Image Source Management ──
function refreshDocImages() {
  docImages.value = extractImagesFromMarkdown(props.markdown);
}

function handleAssignImageToCell(url, alt = '') {
  if (!url) return;
  soundEngine.playClick();
  const index = selectedCellIndex.value;
  if (!cellStates.value[index]) {
    cellStates.value[index] = { url: '', zoom: 1, panX: 0, panY: 0, alt: '' };
  }
  cellStates.value[index].url = url;
  cellStates.value[index].alt = alt || `拼块 #${index + 1}`;
  cellStates.value[index].zoom = 1;
  cellStates.value[index].panX = 0;
  cellStates.value[index].panY = 0;

  loadImage(url).then(img => {
    imageMap.set(url, img);
    triggerRender();
  }).catch(err => {
    // The image cannot be exported (e.g. its host sends no CORS headers).
    // Clear the cell instead of leaving a seemingly-assigned image that
    // would poison the canvas and fail only at export time.
    logger.warn('[Collage] Image load failed:', err);
    if (cellStates.value[index]) {
      cellStates.value[index].url = '';
      cellStates.value[index].alt = '';
      cellStates.value[index].zoom = 1;
      cellStates.value[index].panX = 0;
      cellStates.value[index].panY = 0;
    }
    imageMap.delete(url);
    emit('toast', err?.message || '该图片无法使用，请换一张图');
    triggerRender();
  });

  // Automatically advance to next empty cell for rapid collage assembly
  const nextEmpty = cellStates.value.findIndex((c, i) => i > index && !c.url);
  if (nextEmpty !== -1) {
    selectedCellIndex.value = nextEmpty;
  }
}

function handleRemoveCellImage(index) {
  soundEngine.playClick();
  if (cellStates.value[index]) {
    cellStates.value[index].url = '';
    cellStates.value[index].zoom = 1;
    cellStates.value[index].panX = 0;
    cellStates.value[index].panY = 0;
  }
  triggerRender();
}

function handleResetCellTransform() {
  soundEngine.playClick();
  const c = activeCellState.value;
  if (c) {
    c.zoom = 1;
    c.panX = 0;
    c.panY = 0;
    triggerRender();
  }
}

// ── In-modal Cropper Integration ──
const isCropperOpen = ref(false);
const cropperTargetUrl = ref('');
const cropperTargetAlt = ref('');
const cropperTargetCellIndex = ref(null);

function handleCropActiveCell() {
  const c = activeCellState.value;
  if (!c || !c.url) return;
  soundEngine.playClick();
  cropperTargetUrl.value = c.url;
  cropperTargetAlt.value = c.alt || `拼块 #${selectedCellIndex.value + 1}`;
  cropperTargetCellIndex.value = selectedCellIndex.value;
  isCropperOpen.value = true;
}

function handleCropSourceImage(url, alt = '') {
  soundEngine.playClick();
  cropperTargetUrl.value = url;
  cropperTargetAlt.value = alt || '配图';
  cropperTargetCellIndex.value = null;
  isCropperOpen.value = true;
}

function handleCropperComplete({ newUrl, alt }) {
  if (cropperTargetCellIndex.value !== null) {
    const idx = cropperTargetCellIndex.value;
    if (cellStates.value[idx]) {
      cellStates.value[idx].url = newUrl;
      cellStates.value[idx].zoom = 1;
      cellStates.value[idx].panX = 0;
      cellStates.value[idx].panY = 0;
    }
  } else {
    uploadedImages.value.unshift({ url: newUrl, alt: alt || '裁剪图片' });
    handleAssignImageToCell(newUrl, alt);
  }
  loadImage(newUrl).then(img => {
    imageMap.set(newUrl, img);
    triggerRender();
  }).catch(err => {
    logger.warn('[Collage] Cropped image load failed:', err);
    if (cropperTargetCellIndex.value !== null && cellStates.value[cropperTargetCellIndex.value]) {
      const idx = cropperTargetCellIndex.value;
      cellStates.value[idx].url = '';
      cellStates.value[idx].alt = '';
      cellStates.value[idx].zoom = 1;
      cellStates.value[idx].panX = 0;
      cellStates.value[idx].panY = 0;
    }
    imageMap.delete(newUrl);
    emit('toast', err?.message || '裁剪后的图片无法使用，请换一张图');
    triggerRender();
  });
}

function adjustZoom(delta) {
  const c = activeCellState.value;
  if (!c) return;
  c.zoom = Math.max(1, Math.min(3, Math.round((c.zoom + delta) * 10) / 10));
  triggerRender();
}

// ── Upload Local Images ──
function triggerUpload() {
  fileInputRef.value?.click();
}

function handleFilesSelected(e) {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  processFiles(files);
  e.target.value = '';
}

function processFiles(files) {
  files.forEach(file => {
    if (!file.type.startsWith('image/')) return;
    const objectUrl = URL.createObjectURL(file);
    uploadedImages.value.unshift({
      url: objectUrl,
      alt: file.name,
      file
    });
    // Fill into currently selected cell
    handleAssignImageToCell(objectUrl, file.name);
  });
}

// ── Live Canvas Rendering ──
function renderCanvasNow() {
  if (!canvasRef.value || !isOutputSizeValid.value) return;
  renderCollageToCanvas(canvasRef.value, {
    width: activeRatio.value.width,
    height: activeRatio.value.height,
    layout: activeLayout.value,
    gap: gap.value,
    padding: padding.value,
    radius: radius.value,
    backgroundColor: backgroundColor.value,
    cellStates: cellStates.value,
    selectedCellIndex: selectedCellIndex.value,
    dragState: swapDrag.value
  }, imageMap);
}

function triggerRender() {
  if (!isOutputSizeValid.value) return;
  nextTick(() => {
    renderCanvasNow();
  });
}

// A swap drag can only be in flight while a finger is on the canvas, but a
// second finger could still tap an export button — never export the ghost.
function ensureCleanCanvasForExport() {
  if (!swapDrag.value && !isDragging) return;
  clearLongPressTimer();
  swapDrag.value = null;
  isDragging = false;
  dragMode = null;
  downPointerId = null;
  downCellIndex = -1;
  renderCanvasNow();
}

// ── Canvas Interactive Cell Selection, Panning & Drag-to-Swap ──
// Quick drag = pan the image inside its cell (today's behaviour).
// Long-press (~350ms, finger held nearly still) on a filled tile picks it up:
// dragging then carries a ghost of the tile, and releasing over a different
// cell swaps the two tiles (whole cell state travels, so the crop follows).
// Releasing over the same cell, or outside any cell, cancels.
const LONG_PRESS_MS = 350;
const LONG_PRESS_MOVE_PX = 10;
const swapDrag = ref(null); // { fromIndex, overIndex, ghostX, ghostY } in canvas coords, or null
let longPressTimer = null;
let dragMode = null; // 'pan' | 'swap' | null (pointer down, gesture undecided)
let downPointerId = null;
let downClientX = 0;
let downClientY = 0;
let downCellIndex = -1;

function clearLongPressTimer() {
  if (longPressTimer !== null) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function canvasPointFromClient(clientX, clientY) {
  const rect = canvasRef.value.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (canvasRef.value.width / rect.width),
    y: (clientY - rect.top) * (canvasRef.value.height / rect.height)
  };
}

function cellIndexAtPoint(clientX, clientY) {
  if (!canvasRef.value) return -1;
  const { x: clickX, y: clickY } = canvasPointFromClient(clientX, clientY);
  const cells = activeLayout.value.cells || [];
  for (let i = 0; i < cells.length; i++) {
    const geom = computeCellGeometry(
      cells[i],
      activeRatio.value.width,
      activeRatio.value.height,
      gap.value,
      padding.value
    );
    if (
      clickX >= geom.x &&
      clickX <= geom.x + geom.w &&
      clickY >= geom.y &&
      clickY <= geom.y + geom.h
    ) {
      return i;
    }
  }
  return -1;
}

let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let initialPanX = 0;
let initialPanY = 0;

function handleCanvasPointerDown(e) {
  if (!canvasRef.value || isDragging) return;
  e.preventDefault();
  e.currentTarget?.setPointerCapture?.(e.pointerId);

  // Find clicked cell
  const clickedIndex = cellIndexAtPoint(e.clientX, e.clientY);

  if (clickedIndex !== -1) {
    soundEngine.playClick();
    selectedCellIndex.value = clickedIndex;
    const clickedState = cellStates.value[clickedIndex];
    if (!clickedState?.url) {
      mobilePanelTab.value = 'source';
    }
    isDragging = true;
    dragMode = null;
    downPointerId = e.pointerId;
    downClientX = e.clientX;
    downClientY = e.clientY;
    downCellIndex = clickedIndex;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    const state = cellStates.value[clickedIndex];
    initialPanX = state?.panX || 0;
    initialPanY = state?.panY || 0;
    // Long-press on a filled tile picks it up for a swap drag. A quick drag
    // before the timer fires stays a pan, and an empty cell has nothing to
    // carry, so it never arms the timer.
    clearLongPressTimer();
    if (state?.url) {
      longPressTimer = setTimeout(() => {
        if (!isDragging || dragMode !== null || downCellIndex === -1) return;
        dragMode = 'swap';
        const p = canvasPointFromClient(downClientX, downClientY);
        swapDrag.value = { fromIndex: downCellIndex, overIndex: downCellIndex, ghostX: p.x, ghostY: p.y };
        soundEngine.playClick();
        triggerRender();
      }, LONG_PRESS_MS);
    }
    triggerRender();
  }
}

function handleCanvasPointerMove(e) {
  if (!isDragging || e.pointerId !== downPointerId) return;

  if (dragMode === 'swap') {
    const p = canvasPointFromClient(e.clientX, e.clientY);
    swapDrag.value = {
      ...swapDrag.value,
      overIndex: cellIndexAtPoint(e.clientX, e.clientY),
      ghostX: p.x,
      ghostY: p.y
    };
    triggerRender();
    return;
  }

  // Gesture undecided: moving past the threshold cancels the long-press and
  // becomes a pan (today's behaviour).
  const moved = Math.hypot(e.clientX - downClientX, e.clientY - downClientY);
  if (moved > LONG_PRESS_MOVE_PX) {
    clearLongPressTimer();
    dragMode = 'pan';
  }
  if (dragMode !== 'pan') return;

  const state = activeCellState.value;
  if (!state || !state.url) return;

  const dx = e.clientX - dragStartX;
  const dy = e.clientY - dragStartY;

  // Sensitivity factor
  state.panX = Math.max(-1, Math.min(1, initialPanX + dx / 150));
  state.panY = Math.max(-1, Math.min(1, initialPanY + dy / 150));

  triggerRender();
}

function handleCanvasPointerUp(e) {
  if (e?.pointerId !== undefined && downPointerId !== null && e.pointerId !== downPointerId) return;
  clearLongPressTimer();
  const hadSwapDrag = dragMode === 'swap' && swapDrag.value !== null;
  if (hadSwapDrag) {
    const { fromIndex, overIndex } = swapDrag.value;
    if (overIndex !== null && overIndex !== -1 && overIndex !== fromIndex) {
      // Swap the whole cell state (image + zoom/pan/crop) so the crop travels
      // with the tile. Swapping with an empty cell moves the image there.
      const emptyState = { url: '', zoom: 1, panX: 0, panY: 0, alt: '' };
      const fromState = cellStates.value[fromIndex] || { ...emptyState };
      const overState = cellStates.value[overIndex] || { ...emptyState };
      cellStates.value[fromIndex] = overState;
      cellStates.value[overIndex] = fromState;
      // The selection follows the moved image to its new cell.
      selectedCellIndex.value = overIndex;
      soundEngine.playChime();
    }
    swapDrag.value = null;
  }
  isDragging = false;
  dragMode = null;
  downPointerId = null;
  downCellIndex = -1;
  // Only a swap drag needs a final render (to clear the ghost / show the
  // swap); a pan or tap already rendered on its last move / pointerdown.
  if (hadSwapDrag) triggerRender();
}

function handleCanvasWheel(e) {
  if (dragMode === 'swap') return;
  const state = activeCellState.value;
  if (!state || !state.url) return;
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.1 : -0.1;
  state.zoom = Math.max(1, Math.min(3, Math.round((state.zoom + delta) * 10) / 10));
  triggerRender();
}

// ── Export Actions ──
function guardExportable() {
  const { ok, badUrls } = checkCollageExportable(cellStates.value, imageMap);
  return ok ? null : collageExportErrorMessage(badUrls);
}

async function handleCopyImage() {
  if (!canvasRef.value) return;
  ensureCleanCanvasForExport();
  const blocked = guardExportable();
  if (blocked) {
    emit('toast', blocked);
    return;
  }
  isExporting.value = true;
  try {
    const blob = await canvasToBlob(canvasRef.value);
    await writeImageBlobToClipboard(blob);
    soundEngine.playChime();
    emit('toast', '已成功复制拼图到剪贴板，可在公众号后台直接 Ctrl+V 粘贴！');
  } catch (err) {
    logger.error('[Collage] Copy failed:', err);
    const msg = String(err?.message || '');
    emit('toast', /跨域|污染|导出失败/.test(msg) ? msg : '复制失败，请尝试直接下载保存图片');
  } finally {
    isExporting.value = false;
  }
}

function handleDownloadImage() {
  if (!canvasRef.value) return;
  ensureCleanCanvasForExport();
  const blocked = guardExportable();
  if (blocked) {
    emit('toast', blocked);
    return;
  }
  try {
    soundEngine.playChime();
    const filename = `collage-cover-${Date.now()}.png`;
    downloadCanvas(canvasRef.value, filename);
    emit('toast', `封面拼图已保存为 ${filename}`);
  } catch (err) {
    logger.error('[Collage] Download failed:', err);
    emit('toast', err?.message || '下载失败，请换一张图再试');
  }
}

async function handleInsertToDoc() {
  if (!canvasRef.value) return;
  ensureCleanCanvasForExport();
  const blocked = guardExportable();
  if (blocked) {
    emit('toast', blocked);
    return;
  }
  isUploading.value = true;
  try {
    const blob = await canvasToBlob(canvasRef.value);
    let finalUrl = '';

    if (isStorageEnabled()) {
      // Direct upload to configured OSS bucket
      const file = new File([blob], `cover-collage-${Date.now()}.png`, { type: 'image/png' });
      finalUrl = await uploadToOSS(file);
    } else {
      // Local Base64 Data URL fallback
      finalUrl = canvasRef.value.toDataURL('image/png', 0.96);
    }

    const mdSnippet = `![封面拼图](${finalUrl})`;
    soundEngine.playChime();
    emit('insert-image', { markdown: mdSnippet, url: finalUrl });
    emit('toast', '已成功将封面拼图插入文档');
    emit('close');
  } catch (err) {
    logger.error('[Collage] Insert failed:', err);
    emit('toast', '插入图片失败: ' + err.message);
  } finally {
    isUploading.value = false;
  }
}

function handleKeyDown(e) {
  if (e.key === 'Escape' && props.isOpen) {
    emit('close');
  }
}

// ── Watchers & Lifecycle ──
watch(() => props.isOpen, (open) => {
  if (open) {
    refreshDocImages();
    syncCellStates();
    // Preload document images
    docImages.value.forEach(img => {
      loadImage(img.url).then(loaded => imageMap.set(img.url, loaded)).catch(() => {});
    });
    nextTick(() => {
      triggerRender();
    });
  }
});

watch(selectedRatioId, (id) => {
  if (id === 'custom') return;
  const preset = COLLAGE_RATIOS.find(ratio => ratio.id === id);
  if (preset) {
    outputWidth.value = preset.width;
    outputHeight.value = preset.height;
  }
});

watch([selectedRatioId, selectedLayoutId, outputWidth, outputHeight, gap, padding, radius, backgroundColor], () => {
  syncCellStates();
  triggerRender();
});

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('pointerup', handleCanvasPointerUp);
  window.addEventListener('pointercancel', handleCanvasPointerUp);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('pointerup', handleCanvasPointerUp);
  window.removeEventListener('pointercancel', handleCanvasPointerUp);
  uploadedImages.value.forEach(item => {
    if (item.url?.startsWith('blob:')) {
      URL.revokeObjectURL(item.url);
    }
  });
});
</script>

<template>
  <Teleport to="body">
    <Transition name="nx-modal-lg">
      <div v-if="isOpen" class="collage-backdrop" @click.self="$emit('close')">
        <div class="collage-modal-container nx-modal-card">
          <!-- ── Header ── -->
          <div class="collage-header">
            <div class="header-left">
              <div class="header-icon-box">
                <LayoutGrid size="19" class="header-icon" />
              </div>
              <div class="header-title-box">
                <div class="header-title">
                  <span>拼图工坊</span>
                  <span class="header-badge">高清 PNG</span>
                </div>
                <div class="header-subtitle">
                  选图 · 排版 · 导出
                </div>
              </div>
            </div>
            <button class="btn-close" @click="$emit('close')" aria-label="关闭拼图窗口">
              <X size="18" />
            </button>
          </div>

          <!-- ── Body: 3-column workspace (mobile: pinned stage + tabbed source/config) ── -->
          <div class="collage-body">
            <!-- Mobile-only tab bar placed between pinned stage and scrollable drawer -->
            <div class="mobile-panel-tabs" role="tablist" aria-label="拼图工具切换">
              <button
                type="button"
                role="tab"
                class="mobile-panel-tab"
                :class="{ 'is-active': mobilePanelTab === 'source' }"
                :aria-selected="mobilePanelTab === 'source'"
                @click="mobilePanelTab = 'source'"
              >
                <ImageIcon size="13.5" />
                <span>选图素材</span>
              </button>
              <button
                type="button"
                role="tab"
                class="mobile-panel-tab"
                :class="{ 'is-active': mobilePanelTab === 'config' }"
                :aria-selected="mobilePanelTab === 'config'"
                @click="mobilePanelTab = 'config'"
              >
                <LayoutGrid size="13.5" />
                <span>布局与样式</span>
              </button>
            </div>

            <!-- Column 1: Image Source Picker -->
            <div class="source-panel" :class="{ 'is-mobile-hidden': mobilePanelTab !== 'source' }">
              <div class="source-tabs">
                <button
                  class="source-tab-btn"
                  :class="{ 'is-active': activeSourceTab === 'doc' }"
                  @click="activeSourceTab = 'doc'"
                >
                  <ImageIcon size="13.5" />
                  <span>文档图片（{{ docImages.length }}）</span>
                </button>
                <button
                  class="source-tab-btn"
                  :class="{ 'is-active': activeSourceTab === 'upload' }"
                  @click="activeSourceTab = 'upload'"
                >
                  <UploadCloud size="13.5" />
                  <span>本地图片（{{ uploadedImages.length }}）</span>
                </button>
              </div>

              <!-- Doc Images Tab -->
              <div v-if="activeSourceTab === 'doc'" class="source-list-scroll">
                <div v-if="docImages.length === 0" class="source-empty-state">
                  <ImageIcon size="28" class="empty-icon" />
                  <p>本文暂无图片</p>
                  <small>上传图片开始</small>
                </div>
                <div v-else class="image-grid-flow">
                  <div
                    v-for="(img, idx) in docImages"
                    :key="idx"
                    class="source-image-card"
                    :class="{ 'is-used': cellStates.some(c => c.url === img.url) }"
                    @click="handleAssignImageToCell(img.url, img.alt)"
                  >
                    <img :src="img.url" :alt="img.alt" loading="lazy" />
                    <button class="card-crop-btn" @click.stop="handleCropSourceImage(img.url, img.alt)" title="裁剪">
                      <Crop size="12" />
                    </button>
                    <div class="card-overlay">
                      <Plus size="14" />
                  <span>填入 #{{ selectedCellIndex + 1 }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Upload Images Tab -->
              <div v-else class="source-list-scroll">
                <input
                  ref="fileInputRef"
                  type="file"
                  accept="image/*"
                  multiple
                  class="source-file-input"
                  @change="handleFilesSelected"
                />
                <div
                  class="upload-dropzone"
                  @click="triggerUpload"
                  @dragover.prevent
                  @drop.prevent="e => processFiles(Array.from(e.dataTransfer.files || []))"
                >
                  <span class="upload-drop-icon-box"><UploadCloud size="18" class="upload-drop-icon" /></span>
                  <div class="upload-drop-copy">
                    <p class="upload-drop-title">拖拽或上传</p>
                    <small class="upload-drop-hint">JPG、PNG、WebP · 支持多选</small>
                  </div>
                  <button type="button" class="upload-select-btn" @click.stop="triggerUpload">选择图片</button>
                </div>

                <div v-if="uploadedImages.length > 0" class="image-grid-flow mt-3">
                  <div
                    v-for="(img, idx) in uploadedImages"
                    :key="idx"
                    class="source-image-card"
                    @click="handleAssignImageToCell(img.url, img.alt)"
                  >
                    <img :src="img.url" :alt="img.alt" />
                    <button class="card-crop-btn" @click.stop="handleCropSourceImage(img.url, img.alt)" title="裁剪">
                      <Crop size="12" />
                    </button>
                    <div class="card-overlay">
                      <Plus size="14" />
                      <span>填入格 #{{ selectedCellIndex + 1 }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Column 2: Live Canvas Stage -->
            <div class="stage-panel">
              <div class="stage-canvas-wrapper" @pointerdown="handleCanvasPointerDown" @pointermove="handleCanvasPointerMove" @wheel="handleCanvasWheel" @contextmenu.prevent>
                <canvas ref="canvasRef" class="collage-main-canvas"></canvas>
              </div>

              <!-- Interactive Floating Bar for Selected Cell -->
              <div v-if="activeCellState" class="cell-action-bar">
                <div class="cell-label-pill">
                  <span>拼块 #{{ selectedCellIndex + 1 }}</span>
                </div>
                <template v-if="activeCellState.url">
                  <span class="cell-bar-sep"></span>
                  <div class="zoom-controls">
                    <button class="btn-tool" @click="adjustZoom(-0.1)" aria-label="缩小"><ZoomOut size="13" /></button>
                    <span class="zoom-val">{{ Math.round((activeCellState.zoom || 1) * 100) }}%</span>
                    <button class="btn-tool" @click="adjustZoom(0.1)" aria-label="放大"><ZoomIn size="13" /></button>
                  </div>
                  <span class="cell-bar-sep"></span>
                  <button class="btn-tool is-text" @click="handleCropActiveCell">
                    <Crop size="12" />
                    <span>裁剪</span>
                  </button>
                  <button class="btn-tool is-text" @click="handleResetCellTransform">
                    <RotateCcw size="12" />
                    <span>居中</span>
                  </button>
                  <button class="btn-tool is-danger is-text" @click="handleRemoveCellImage(selectedCellIndex)">
                    <Trash2 size="12" />
                    <span>清除</span>
                  </button>
                </template>
                <template v-else>
                  <span class="cell-empty-hint">选择图片填入此格</span>
                </template>
              </div>
            </div>

            <!-- Column 3: Customization Panel -->
            <div class="config-panel" :class="{ 'is-mobile-hidden': mobilePanelTab !== 'config' }">
              <!-- Ratio Selection -->
              <div class="config-section">
                <label class="section-title" for="collage-ratio-select">输出尺寸</label>
                <select id="collage-ratio-select" v-model="selectedRatioId" class="ratio-select">
                  <option v-for="r in COLLAGE_RATIOS" :key="r.id" :value="r.id">{{ r.name }} · {{ r.width }} × {{ r.height }} px</option>
                  <option value="custom">自定义</option>
                </select>
                <div class="dimension-fields">
                  <label class="dimension-field">
                    <span>宽度</span>
                    <span class="dimension-input-wrap"><input v-model.number="outputWidth" type="number" min="1" max="12000" step="1" inputmode="numeric" @input="selectedRatioId = 'custom'" /><span>px</span></span>
                  </label>
                  <label class="dimension-field">
                    <span>高度</span>
                    <span class="dimension-input-wrap"><input v-model.number="outputHeight" type="number" min="1" max="12000" step="1" inputmode="numeric" @input="selectedRatioId = 'custom'" /><span>px</span></span>
                  </label>
                </div>
                <small v-if="!isOutputSizeValid" class="dimension-error">尺寸无效或超过 4000 万像素</small>
              </div>

              <!-- Layout Presets -->
              <div class="config-section">
                <div class="layout-section-heading">
                <label class="section-title">拼图布局</label>
                </div>
                <div class="layout-count-tabs" role="tablist" aria-label="选择拼图图片数量">
                  <button
                    v-for="count in layoutCountOptions"
                    :key="count"
                    class="layout-count-tab"
                    :class="{ 'is-selected': count === activeLayoutCount }"
                    role="tab"
                    :aria-selected="count === activeLayoutCount"
                    @click="setLayoutCount(count)"
                  >{{ count }}</button>
                </div>
                <div class="layout-grid-select">
                  <button
                    v-for="l in layoutsForCount"
                    :key="l.id"
                    class="layout-btn"
                    :class="{ 'is-selected': l.id === selectedLayoutId }"
                    @click="selectLayout(l)"
                    :aria-label="`${l.cellsCount} 张图片，${l.name}`"
                  >
                    <div class="layout-preview-box" :style="layoutPreviewBoxStyle">
                      <div
                        v-for="(c, cIdx) in l.cells"
                        :key="cIdx"
                        class="layout-mini-cell"
                        :style="{
                          left: `${c.x * 100}%`,
                          top: `${c.y * 100}%`,
                          width: `${c.w * 100}%`,
                          height: `${c.h * 100}%`
                        }"
                      ></div>
                    </div>
                  </button>
                </div>
              </div>

              <!-- Spacing, Gap, Radius Sliders -->
              <div class="config-section">
                <label class="section-title">布局细节</label>
                <div class="slider-row">
                  <div class="slider-meta">
                    <span>拼块间距</span>
                    <span class="slider-val">{{ gap }} px</span>
                  </div>
                  <input v-model.number="gap" type="range" min="0" max="36" step="2" class="range-slider" />
                </div>

                <div class="slider-row">
                  <div class="slider-meta">
                    <span>画布边距</span>
                    <span class="slider-val">{{ padding }} px</span>
                  </div>
                  <input v-model.number="padding" type="range" min="0" max="40" step="2" class="range-slider" />
                </div>

                <div class="slider-row">
                  <div class="slider-meta">
                    <span>圆角</span>
                    <span class="slider-val">{{ radius }} px</span>
                  </div>
                  <input v-model.number="radius" type="range" min="0" max="32" step="2" class="range-slider" />
                </div>
              </div>

              <!-- Background Color -->
              <div class="config-section">
                <label class="section-title">底色</label>
                <div class="color-swatches">
                  <button
                    v-for="bg in COLLAGE_BG_COLORS"
                    :key="bg.value"
                    class="color-swatch-btn"
                    :class="{ 'is-selected': backgroundColor === bg.value, 'is-checker': bg.isTransparent }"
                    :style="{ backgroundColor: bg.value, borderColor: bg.border }"
                    @click="backgroundColor = bg.value; soundEngine.playClick()"
                    :title="bg.label"
                  >
                    <Check v-if="backgroundColor === bg.value" size="13" :class="bg.value === '#FFFFFF' || bg.isTransparent ? 'text-slate-800' : 'text-white'" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- ── Footer: Actions ── -->
          <div class="collage-footer">
            <div class="footer-meta">
              <span class="dim-tag">{{ activeRatio.width }} × {{ activeRatio.height }} px · PNG</span>
              <span class="guide-hint"><Move size="12" class="inline mr-1" />拖动调整 · 滚轮缩放 · 长按拖动换位</span>
            </div>
            <div class="footer-actions">
              <button
                class="btn-footer-action is-secondary"
                :disabled="!isOutputSizeValid"
                @click="handleDownloadImage"
              >
                <Download size="14.5" />
                <span>下载</span>
              </button>

              <button
                class="btn-footer-action is-secondary"
                :disabled="isExporting || !isOutputSizeValid"
                @click="handleCopyImage"
              >
                <Copy size="14.5" />
                <span>{{ isExporting ? '生成中…' : '复制图片' }}</span>
              </button>

              <button
                class="btn-footer-action is-primary"
                :disabled="isUploading || !isOutputSizeValid"
                @click="handleInsertToDoc"
              >
                <Sparkles size="14.5" />
                <span>{{ isUploading ? '上传中…' : '插入文档' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>

    <!-- In-modal Image Cropper for Cell or Source Images -->
    <ImageCropperModal
      :isOpen="isCropperOpen"
      :imageUrl="cropperTargetUrl"
      :altText="cropperTargetAlt"
      :canReplace="false"
      @close="isCropperOpen = false"
      @replace="handleCropperComplete"
      @insert="handleCropperComplete"
      @toast="emit('toast', $event)"
    />
  </Teleport>
</template>

<style scoped>
.card-crop-btn {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(18, 24, 38, 0.56);
  backdrop-filter: blur(12px) saturate(180%);
  -webkit-backdrop-filter: blur(12px) saturate(180%);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.24);
  color: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 5;
  opacity: 0;
  transition: all 0.15s ease;
}

.source-image-card:hover .card-crop-btn {
  opacity: 1;
}

.card-crop-btn:hover {
  background: rgba(0, 200, 215, 0.88);
  transform: scale(1.08);
}

.collage-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(20px) saturate(145%);
  -webkit-backdrop-filter: blur(20px) saturate(145%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(10px, 2vw, 24px);
}

.collage-modal-container {
  width: min(1440px, 100%);
  height: min(900px, calc(100vh - 32px));
  height: min(900px, calc(100dvh - 32px));
  min-width: 0;
  min-height: 0;
  background: linear-gradient(180deg, rgba(252, 254, 255, 0.82) 0%, rgba(242, 246, 252, 0.74) 100%);
  -webkit-backdrop-filter: blur(36px) saturate(190%);
  backdrop-filter: blur(36px) saturate(190%);
  border-radius: 22px;
  box-shadow:
    0 28px 64px -16px rgba(15, 23, 42, 0.34),
    0 4px 16px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.88);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ── Header ── */
.collage-header {
  min-height: 62px;
  padding: 10px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.46);
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  box-shadow: inset 0 -1px 0 rgba(255, 255, 255, 0.55);
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.header-icon-box {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--brand-subtle, var(--brand-subtle, #E6F7F9));
  color: var(--brand-primary, #00C8D7);
  display: flex;
  align-items: center;
  justify-content: center;
}

.header-title-box {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-main, #0F172A);
}

.header-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: #DCFCE7;
  color: #15803D;
}

.header-subtitle {
  font-size: 12px;
  color: var(--text-muted, #64748B);
  margin-top: 1px;
  max-width: min(76vw, 980px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 关闭按钮：iOS 26 轻透玻璃圆钮 */
.btn-close {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.78);
  background: rgba(15, 23, 42, 0.055);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
  color: var(--modal-close-fg, #64748b);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-close:hover {
  background: rgba(15, 23, 42, 0.1);
  color: var(--modal-close-fg-hover, #0f172a);
}

/* ── 3-Column Body ── */
.collage-body {
  flex: 1 1 0;
  display: grid;
  grid-template-columns: minmax(190px, 240px) minmax(0, 1fr) minmax(270px, 320px);
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  scrollbar-width: none;
}

.collage-body::-webkit-scrollbar {
  width: 0;
  height: 0;
}

/* ── Mobile-only panel tabs (hidden on desktop/tablet) ── */
.mobile-panel-tabs {
  display: none;
}

/* ── Col 1: Source Panel ── */
.source-panel {
  min-width: 0;
  border-right: 1px solid rgba(15, 23, 42, 0.06);
  display: flex;
  flex-direction: column;
  background: rgba(242, 246, 253, 0.54);
  flex-shrink: 0;
}

.source-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin: 10px 10px 4px;
  padding: 3px;
  gap: 3px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
}

.source-tab-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 29px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  border: none;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  transition: all 0.16s ease;
}

.source-tab-btn.is-active {
  background: rgba(255, 255, 255, 0.94);
  color: var(--brand-primary-hover, #00A9B8);
  box-shadow:
    0 2px 7px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.98);
}

.source-list-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.source-empty-state {
  height: 100%;
  min-height: 200px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-muted, #64748B);
  text-align: center;
  padding: 20px;
}

.source-empty-state .empty-icon {
  margin-bottom: 8px;
  opacity: 0.45;
}

.source-empty-state p {
  font-size: 13px;
  font-weight: 600;
  margin: 0;
}

.source-empty-state small {
  font-size: 11px;
  margin-top: 4px;
  opacity: 0.8;
}

.image-grid-flow {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

.source-image-card {
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border-color, #E2E8F0);
  background: #E2E8F0;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.source-image-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
}

.source-image-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.source-image-card .card-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 200, 215, 0.85);
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 600;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.source-image-card:hover .card-overlay {
  opacity: 1;
}

.source-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
}

.upload-dropzone {
  width: 100%;
  min-height: 84px;
  border: 1px dashed rgba(148, 163, 184, 0.65);
  border-radius: 13px;
  padding: 10px;
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  align-items: center;
  gap: 9px;
  text-align: left;
  background: rgba(255, 255, 255, 0.56);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.upload-dropzone:hover,
.upload-dropzone:focus-within {
  border-color: var(--brand-primary, #00C8D7);
  background: var(--brand-subtle, var(--brand-subtle, #E6F7F9));
  outline: none;
}

.upload-drop-icon-box {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: var(--brand-primary, #00C8D7);
  background: var(--brand-subtle, var(--brand-subtle, #E6F7F9));
}

.upload-drop-icon {
  color: inherit;
}

.upload-drop-copy {
  min-width: 0;
}

.upload-drop-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main, #0F172A);
  margin: 0;
  line-height: 1.35;
}

.upload-drop-hint {
  display: block;
  font-size: 10px;
  color: var(--text-muted, #64748B);
  margin-top: 3px;
  line-height: 1.3;
}

.upload-select-btn {
  height: 30px;
  padding: 0 11px;
  border: 1px solid rgba(255, 255, 255, 0.88);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), inset 0 1px 0 #ffffff;
  color: var(--brand-primary-hover, #00A9B8);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.upload-select-btn:hover {
  border-color: rgba(0, 200, 215, 0.5);
}

.ratio-select {
  width: 100%;
  min-width: 0;
  height: 38px;
  padding: 0 11px;
  border: 1px solid rgba(255, 255, 255, 0.88);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.94);
  color: var(--text-main, #0F172A);
  font: inherit;
  font-size: 12px;
  outline: none;
}

.ratio-select:focus {
  border-color: var(--brand-primary, #00C8D7);
  box-shadow: 0 0 0 2px rgba(0, 200, 215, 0.14);
}

.dimension-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.dimension-field {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  color: var(--text-muted, #64748B);
  font-size: 11px;
  font-weight: 600;
}

.dimension-input-wrap {
  min-width: 0;
  height: 34px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: 1px solid rgba(255, 255, 255, 0.88);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.94);
  color: var(--text-muted, #64748B);
  font-size: 10px;
  font-weight: 500;
}

.dimension-input-wrap:focus-within {
  border-color: var(--brand-primary, #00C8D7);
  box-shadow: 0 0 0 2px rgba(0, 200, 215, 0.12);
}

.dimension-input-wrap input {
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text-main, #0F172A);
  font: inherit;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.dimension-input-wrap input::-webkit-inner-spin-button,
.dimension-input-wrap input::-webkit-outer-spin-button {
  margin: 0;
}

.dimension-error {
  color: #DC2626;
  font-size: 10.5px;
}

/* ── Col 2: Live Stage Panel ── */
.stage-panel {
  min-width: 0;
  background: #111720;
  background-image: 
    radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.2) 0%, transparent 80%),
    linear-gradient(rgba(148, 163, 184, 0.075) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.075) 1px, transparent 1px);
  background-size: 100% 100%, 24px 24px, 24px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  position: relative;
  padding: clamp(12px, 2vw, 24px);
  overflow: hidden;
}

.stage-canvas-wrapper {
  width: 100%;
  height: 100%;
  min-height: 0;
  max-width: 100%;
  max-height: calc(100% - 50px);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: crosshair;
}

.collage-main-canvas {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 8px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  touch-action: none;
  /* Long-press drag-to-swap must not trigger the iOS callout or text selection. */
  -webkit-touch-callout: none;
  user-select: none;
}

.cell-action-bar {
  position: absolute;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: linear-gradient(180deg, rgba(40, 49, 68, 0.6) 0%, rgba(18, 24, 38, 0.52) 100%);
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 999px;
  color: #FFFFFF;
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.32);
  z-index: 10;
}

.cell-label-pill {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-primary-light, #C9F2F6);
}

.cell-empty-hint {
  font-size: 11.5px;
  color: #cbd5e1;
}

.cell-bar-sep {
  width: 1px;
  height: 14px;
  background: rgba(255, 255, 255, 0.2);
}

.zoom-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.zoom-val {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  min-width: 38px;
  text-align: center;
}

.btn-tool {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.07) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
  color: #FFFFFF;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-tool:hover {
  background: rgba(255, 255, 255, 0.24);
  border-color: rgba(255, 255, 255, 0.3);
}

.btn-tool.is-text {
  width: auto;
  padding: 0 9px;
  font-size: 11.5px;
  gap: 4px;
}

.btn-tool.is-danger:hover {
  background: rgba(239, 68, 68, 0.35);
  border-color: rgba(248, 113, 113, 0.5);
  color: #FECACA;
}

/* ── Col 3: Config Panel ── */
.config-panel {
  min-width: 0;
  border-left: 1px solid rgba(15, 23, 42, 0.06);
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.42);
  overflow-y: auto;
  padding: 16px;
  gap: 16px;
  overflow-x: hidden;
  scrollbar-width: none;
  overscroll-behavior: contain;
}

.config-panel::-webkit-scrollbar {
  width: 0;
  height: 0;
}

.config-section {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main, #0F172A);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.ratio-select-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ratio-card {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-color, #E2E8F0);
  background: var(--bg-card, #FFFFFF);
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ratio-card:hover {
  border-color: var(--brand-primary, #00C8D7);
}

.ratio-card.is-selected {
  border-color: var(--brand-primary, #00C8D7);
  background: var(--brand-subtle, var(--brand-subtle, #E6F7F9));
}

.ratio-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ratio-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-main, #0F172A);
}

.ratio-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: #C9F2F6;
  color: var(--brand-primary-hover, #00A9B8);
}

.ratio-dim {
  font-size: 11px;
  color: var(--text-muted, #64748B);
  margin-top: 2px;
}

.layout-grid-select {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.layout-section-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.layout-count-caption {
  color: var(--text-muted, #64748B);
  font-size: 11px;
  white-space: nowrap;
}

.layout-count-tabs {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 11px;
  background: rgba(15, 23, 42, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
}

.layout-count-tab {
  height: 27px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted, #64748B);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.layout-count-tab:hover {
  color: var(--text-main, #0F172A);
}

.layout-count-tab.is-selected {
  background: rgba(255, 255, 255, 0.94);
  color: var(--brand-primary-hover, #00A9B8);
  box-shadow:
    0 2px 6px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.98);
}

.layout-btn {
  min-width: 0;
  min-height: 58px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.56);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.92);
  cursor: pointer;
  transition: all 0.16s ease;
}

.layout-btn:not(.is-selected):hover {
  border-color: rgba(0, 200, 215, 0.35);
  background: rgba(255, 255, 255, 0.82);
}

.layout-btn.is-selected {
  border-color: rgba(0, 200, 215, 0.65);
  background: rgba(230, 247, 249, 0.72);
  box-shadow:
    0 2px 10px rgba(0, 200, 215, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.layout-preview-box {
  width: min(100%, 68px);
  height: 40px;
  background: #F1F5F9;
  border: 1px solid var(--border-color, #E2E8F0);
  border-radius: 3px;
  position: relative;
  overflow: hidden;
}

.layout-mini-cell {
  position: absolute;
  box-sizing: border-box;
  background: #94A3B8;
  border: 1px solid #F8FAFC;
}

.layout-btn.is-selected .layout-mini-cell {
  background: var(--brand-primary, #00C8D7);
}

.slider-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 6px;
}

.slider-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--text-muted, #64748B);
}

.slider-val {
  font-weight: 600;
  color: var(--text-main, #0F172A);
  font-variant-numeric: tabular-nums;
}

.range-slider {
  width: 100%;
  accent-color: var(--brand-primary, #00C8D7);
  cursor: pointer;
}

.color-swatches {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.color-swatch-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1.5px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.color-swatch-btn:hover {
  transform: scale(1.1);
}

.color-swatch-btn.is-selected {
  box-shadow: 0 0 0 2px var(--brand-primary, #00C8D7);
}

.color-swatch-btn.is-checker {
  background-image: linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%);
  background-size: 8px 8px;
}

/* ── Footer ── */
.collage-footer {
  min-height: 60px;
  padding: 8px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.58);
  backdrop-filter: blur(24px) saturate(185%);
  -webkit-backdrop-filter: blur(24px) saturate(185%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84);
  flex-shrink: 0;
}

.footer-meta {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dim-tag {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-main, #0F172A);
}

.guide-hint {
  font-size: 11.5px;
  color: var(--text-muted, #64748B);
}

.footer-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.btn-footer-action {
  height: 36px;
  padding: 0 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-footer-action.is-secondary {
  border: 1px solid rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.78);
  box-shadow:
    0 2px 6px rgba(15, 23, 42, 0.05),
    0 0 0 1px rgba(15, 23, 42, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.98);
  color: var(--text-main, #0F172A);
}

.btn-footer-action.is-secondary:hover {
  background: rgba(255, 255, 255, 0.96);
  border-color: rgba(0, 200, 215, 0.4);
}

.btn-footer-action.is-primary {
  border: 1px solid rgba(255, 255, 255, 0.34);
  background: linear-gradient(180deg, rgba(0, 217, 227, 0.96) 0%, rgba(0, 188, 208, 0.96) 100%);
  color: #FFFFFF;
  box-shadow:
    0 6px 18px -4px rgba(0, 200, 215, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.42);
}

.btn-footer-action.is-primary:hover {
  opacity: 0.95;
  transform: translateY(-1px);
  box-shadow:
    0 8px 22px -4px rgba(0, 200, 215, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.48);
}

.btn-footer-action:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

/* ── Responsive workspace ── */
@media (max-width: 1080px) {
  .collage-body {
    grid-template-columns: minmax(0, 1fr) minmax(260px, 34%);
    grid-template-rows: minmax(128px, 24%) minmax(0, 1fr);
  }

  .source-panel {
    grid-column: 1 / -1;
    grid-row: 1;
    border-right: 0;
    border-bottom: 1px solid var(--border-subtle, #EDF1F7);
  }

  .source-tabs {
    padding: 6px 10px;
  }

  .source-list-scroll {
    padding: 8px 12px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .image-grid-flow {
    display: flex;
    width: max-content;
    gap: 8px;
  }

  .source-image-card {
    width: 112px;
    flex: 0 0 112px;
  }

  .source-empty-state {
    min-height: 0;
    flex-direction: row;
    justify-content: flex-start;
    gap: 8px;
    padding: 10px 4px;
    text-align: left;
  }

  .source-empty-state .empty-icon {
    width: 18px;
    margin: 0;
  }

  .source-empty-state small {
    margin: 0 0 0 4px;
  }

  .upload-dropzone {
    min-height: 76px;
    padding: 8px;
    max-width: 420px;
  }

  .stage-panel {
    grid-column: 1;
    grid-row: 2;
  }

  .config-panel {
    grid-column: 2;
    grid-row: 2;
    padding: 14px 12px;
  }

  .ratio-select-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ratio-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 3px;
  }

  .collage-footer {
    padding: 8px 14px;
  }

  .guide-hint {
    display: none;
  }

  .footer-actions {
    gap: 6px;
  }

  .btn-footer-action {
    padding: 0 10px;
    font-size: 12px;
  }
}

@keyframes collage-pane-glide {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.992);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (max-width: 720px) {
  .collage-backdrop {
    padding: 0;
    background: rgba(16, 16, 19, 0.56);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
  }

  .collage-modal-container {
    width: 100%;
    height: 100vh;
    height: 100dvh;
    border-radius: 0;
    border: 0;
    background: #efeee9 !important;
    color: #18181b;
    --brand-primary: #18181b;
    --brand-primary-hover: #09090b;
    --brand-primary-tint: rgba(24, 24, 27, 0.08);
  }

  :global(html.dark) .collage-modal-container,
  :global(html[data-color-mode="dark"]) .collage-modal-container {
    background: #111114 !important;
    color: #f4f4f5;
    --brand-primary: #f4f4f5;
    --brand-primary-hover: #ffffff;
    --brand-primary-tint: rgba(255, 255, 255, 0.12);
  }

  .collage-header {
    min-height: 52px;
    padding: calc(8px + env(safe-area-inset-top)) 14px 8px;
    gap: 8px;
    background: linear-gradient(180deg, rgba(254, 253, 250, 0.94) 0%, rgba(247, 246, 241, 0.9) 100%) !important;
    border-bottom: 1px solid rgba(24, 24, 27, 0.06) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92);
  }

  :global(html.dark) .collage-header,
  :global(html[data-color-mode="dark"]) .collage-header {
    background: linear-gradient(180deg, rgba(26, 26, 30, 0.94) 0%, rgba(18, 18, 22, 0.9) 100%) !important;
    border-bottom-color: rgba(255, 255, 255, 0.08) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }

  .header-left {
    gap: 9px;
  }

  .header-icon-box {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    flex: 0 0 32px;
    background: rgba(24, 24, 27, 0.07) !important;
    color: #18181b !important;
    border: 1px solid rgba(24, 24, 27, 0.06);
  }

  :global(html.dark) .header-icon-box,
  :global(html[data-color-mode="dark"]) .header-icon-box {
    background: rgba(255, 255, 255, 0.1) !important;
    color: #f4f4f5 !important;
    border-color: rgba(255, 255, 255, 0.12);
  }

  .header-title {
    gap: 6px;
    font-size: 15px;
    font-weight: 650;
    letter-spacing: -0.02em;
    color: #111215;
  }

  :global(html.dark) .header-title,
  :global(html[data-color-mode="dark"]) .header-title {
    color: #f4f4f5;
  }

  .header-badge {
    font-size: 10px;
    background: rgba(24, 24, 27, 0.065) !important;
    color: #52525b !important;
    border: 1px solid rgba(24, 24, 27, 0.08);
  }

  :global(html.dark) .header-badge,
  :global(html[data-color-mode="dark"]) .header-badge {
    background: rgba(255, 255, 255, 0.1) !important;
    color: #d4d4d8 !important;
    border-color: rgba(255, 255, 255, 0.12);
  }

  .header-subtitle {
    display: none;
  }

  .btn-close {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: linear-gradient(155deg, rgba(255, 255, 255, 0.92) 0%, rgba(240, 239, 233, 0.85) 100%);
    border: 1px solid rgba(24, 24, 27, 0.08);
    color: #3f3f46;
    box-shadow: 0 2px 8px rgba(17, 18, 21, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.96);
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1));
  }

  .btn-close:active {
    transform: scale(0.92);
  }

  :global(html.dark) .btn-close,
  :global(html[data-color-mode="dark"]) .btn-close {
    background: linear-gradient(155deg, rgba(44, 44, 50, 0.9) 0%, rgba(28, 28, 33, 0.86) 100%);
    border-color: rgba(255, 255, 255, 0.12);
    color: #e4e4e7;
  }

  .collage-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
    background: #efeee9;
  }

  :global(html.dark) .collage-body,
  :global(html[data-color-mode="dark"]) .collage-body {
    background: #111114;
  }

  /* Matte Obsidian Darkroom Stage */
  .stage-panel {
    order: 1;
    flex: 0 0 auto;
    width: 100%;
    height: clamp(190px, 31dvh, 250px);
    min-height: 185px;
    padding: 10px 12px 48px;
    background: radial-gradient(circle at 50% 42%, #232328 0%, #141417 100%) !important;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }

  .stage-canvas-wrapper {
    max-height: 100%;
  }

  .collage-main-canvas {
    max-width: 100%;
    max-height: 100%;
    border-radius: 10px;
    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45);
  }

  .cell-action-bar {
    bottom: 8px;
    max-width: calc(100% - 16px);
    overflow-x: auto;
    scrollbar-width: none;
    white-space: nowrap;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.88) 0%, rgba(20, 20, 24, 0.84) 100%) !important;
    border: 1px solid rgba(255, 255, 255, 0.16) !important;
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.2) !important;
  }

  .cell-action-bar::-webkit-scrollbar {
    display: none;
  }

  .cell-label-pill {
    background: rgba(255, 255, 255, 0.14) !important;
    color: #f4f4f5 !important;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }

  .cell-label-pill,
  .cell-empty-hint,
  .zoom-val,
  .btn-tool {
    flex-shrink: 0;
  }

  .btn-tool {
    transition: transform 0.2s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background-color 0.18s ease;
  }

  .btn-tool:active {
    transform: scale(0.92);
  }

  .btn-tool.is-text {
    padding: 0 7px;
    font-size: 11px;
  }

  /* Smoked Stone Segmented Switch: 选图 / 排版 */
  .mobile-panel-tabs {
    order: 2;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3px;
    margin: 10px 14px 4px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(24, 24, 27, 0.065);
    border: 1px solid rgba(24, 24, 27, 0.05);
    box-shadow: inset 0 1px 2px rgba(17, 18, 21, 0.06);
    flex-shrink: 0;
  }

  :global(html.dark) .mobile-panel-tabs,
  :global(html[data-color-mode="dark"]) .mobile-panel-tabs {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.09);
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
  }

  .mobile-panel-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 32px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #52525b;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition:
      transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)),
      background 0.2s ease,
      color 0.2s ease,
      box-shadow 0.22s ease;
  }

  .mobile-panel-tab:active {
    transform: scale(0.96);
  }

  .mobile-panel-tab.is-active {
    background: linear-gradient(180deg, #ffffff 0%, #faf9f6 100%);
    color: #111215;
    box-shadow:
      0 3px 10px -2px rgba(17, 18, 21, 0.12),
      0 1px 3px rgba(17, 18, 21, 0.06),
      inset 0 1px 0 rgba(255, 255, 255, 1);
  }

  :global(html.dark) .mobile-panel-tab,
  :global(html[data-color-mode="dark"]) .mobile-panel-tab {
    color: #a1a1aa;
  }

  :global(html.dark) .mobile-panel-tab.is-active,
  :global(html[data-color-mode="dark"]) .mobile-panel-tab.is-active {
    background: linear-gradient(180deg, rgba(64, 64, 72, 0.96) 0%, rgba(46, 46, 52, 0.92) 100%);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.18);
  }

  .source-panel,
  .config-panel {
    order: 3;
    width: 100%;
    flex: 1 1 0;
    min-height: 0;
    border-right: 0;
    border-left: 0;
    border-top: 0;
    background: transparent !important;
    animation: collage-pane-glide 260ms var(--ios-ease-liquid-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
  }

  .source-panel.is-mobile-hidden,
  .config-panel.is-mobile-hidden {
    display: none !important;
  }

  .source-tabs {
    padding: 3px;
    margin: 6px 14px 4px;
    border-radius: 999px;
    background: rgba(24, 24, 27, 0.055) !important;
    border: 1px solid rgba(24, 24, 27, 0.05) !important;
    flex-shrink: 0;
  }

  :global(html.dark) .source-tabs,
  :global(html[data-color-mode="dark"]) .source-tabs {
    background: rgba(255, 255, 255, 0.07) !important;
    border-color: rgba(255, 255, 255, 0.09) !important;
  }

  .source-tab-btn,
  .layout-count-tab {
    border-radius: 999px;
    color: #52525b;
    transition: transform 0.2s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background 0.18s ease, color 0.18s ease;
  }

  .source-tab-btn:active,
  .layout-count-tab:active {
    transform: scale(0.96);
  }

  .source-tab-btn.is-active,
  .layout-count-tab.is-selected {
    background: linear-gradient(180deg, #ffffff 0%, #faf9f6 100%) !important;
    color: #111215 !important;
    box-shadow: 0 2px 8px rgba(17, 18, 21, 0.1), inset 0 1px 0 #ffffff !important;
  }

  :global(html.dark) .source-tab-btn,
  :global(html.dark) .layout-count-tab,
  :global(html[data-color-mode="dark"]) .source-tab-btn,
  :global(html[data-color-mode="dark"]) .layout-count-tab {
    color: #a1a1aa;
  }

  :global(html.dark) .source-tab-btn.is-active,
  :global(html.dark) .layout-count-tab.is-selected,
  :global(html[data-color-mode="dark"]) .source-tab-btn.is-active,
  :global(html[data-color-mode="dark"]) .layout-count-tab.is-selected {
    background: rgba(64, 64, 72, 0.95) !important;
    color: #ffffff !important;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.16) !important;
  }

  .source-list-scroll {
    flex: 1 1 0;
    min-height: 0;
    max-height: none;
    padding: 8px 14px 16px;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }

  .image-grid-flow {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    width: 100%;
    gap: 8px;
  }

  .source-image-card {
    width: 100%;
    flex: none;
    aspect-ratio: 4 / 3;
    border-radius: 14px;
    border: 1px solid rgba(24, 24, 27, 0.08);
    box-shadow: 0 4px 12px -4px rgba(17, 18, 21, 0.1);
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1));
  }

  .source-image-card:active {
    transform: scale(0.95);
  }

  .card-overlay {
    background: linear-gradient(180deg, rgba(24, 24, 27, 0.14) 0%, rgba(24, 24, 27, 0.45) 100%);
  }

  /* Show crop button directly on touch screens instead of hover-only */
  .card-crop-btn {
    opacity: 0.94;
    width: 26px;
    height: 26px;
    border-radius: 999px;
    background: rgba(20, 20, 24, 0.78) !important;
    color: #ffffff !important;
    border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(10px);
  }

  .source-empty-state {
    min-height: 110px;
    flex-direction: column;
    justify-content: center;
    text-align: center;
    gap: 4px;
    padding: 16px 8px;
  }

  .source-empty-state .empty-icon {
    width: 24px;
    margin-bottom: 4px;
  }

  .source-empty-state p {
    font-size: 12.5px;
  }

  .source-empty-state small {
    display: block;
    margin: 2px 0 0;
  }

  .upload-dropzone {
    min-height: 78px;
    max-width: none;
    grid-template-columns: 36px minmax(0, 1fr) auto;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 18px;
    background: linear-gradient(165deg, rgba(255, 255, 255, 0.92) 0%, rgba(250, 249, 245, 0.86) 100%);
    border: 1px dashed rgba(24, 24, 27, 0.18);
  }

  .upload-drop-icon-box {
    background: rgba(24, 24, 27, 0.06) !important;
    color: #18181b !important;
  }

  .upload-select-btn {
    border-radius: 999px;
    background: #18181b !important;
    color: #ffffff !important;
    border-color: #18181b !important;
  }

  :global(html.dark) .upload-dropzone,
  :global(html[data-color-mode="dark"]) .upload-dropzone {
    background: rgba(32, 32, 38, 0.88);
    border-color: rgba(255, 255, 255, 0.16);
  }

  :global(html.dark) .upload-drop-icon-box,
  :global(html[data-color-mode="dark"]) .upload-drop-icon-box {
    background: rgba(255, 255, 255, 0.1) !important;
    color: #f4f4f5 !important;
  }

  :global(html.dark) .upload-select-btn,
  :global(html[data-color-mode="dark"]) .upload-select-btn {
    background: #f4f4f5 !important;
    color: #111215 !important;
    border-color: #f4f4f5 !important;
  }

  .config-panel {
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 10px 14px 18px;
    gap: 14px;
  }

  .layout-count-tabs {
    border-radius: 999px;
    background: rgba(24, 24, 27, 0.06);
    border: 1px solid rgba(24, 24, 27, 0.05);
  }

  .layout-btn,
  .ratio-card {
    border-radius: 16px;
    background: linear-gradient(165deg, rgba(255, 255, 255, 0.94) 0%, rgba(250, 249, 245, 0.88) 100%);
    border: 1px solid rgba(24, 24, 27, 0.07);
    box-shadow: 0 4px 12px -6px rgba(17, 18, 21, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.96);
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), border-color 0.18s ease, box-shadow 0.2s ease;
  }

  .layout-btn:active,
  .ratio-card:active {
    transform: scale(0.95);
  }

  .layout-btn.is-selected,
  .ratio-card.is-selected {
    background: linear-gradient(165deg, #ffffff 0%, #f7f6f2 100%) !important;
    border-color: #18181b !important;
    box-shadow: 0 6px 18px -6px rgba(17, 18, 21, 0.2), 0 0 0 1px #18181b !important;
  }

  .layout-btn.is-selected .layout-mini-cell {
    background: #18181b !important;
  }

  .layout-btn.is-selected .layout-name,
  .ratio-card.is-selected .ratio-name {
    color: #111215 !important;
    font-weight: 650;
  }

  :global(html.dark) .layout-btn,
  :global(html.dark) .ratio-card,
  :global(html[data-color-mode="dark"]) .layout-btn,
  :global(html[data-color-mode="dark"]) .ratio-card {
    background: rgba(32, 32, 38, 0.9) !important;
    border-color: rgba(255, 255, 255, 0.1) !important;
    color: #e4e4e7;
  }

  :global(html.dark) .layout-btn.is-selected,
  :global(html.dark) .ratio-card.is-selected,
  :global(html[data-color-mode="dark"]) .layout-btn.is-selected,
  :global(html[data-color-mode="dark"]) .ratio-card.is-selected {
    background: rgba(48, 48, 56, 0.96) !important;
    border-color: #f4f4f5 !important;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42), 0 0 0 1px #f4f4f5 !important;
  }

  :global(html.dark) .layout-btn.is-selected .layout-mini-cell,
  :global(html[data-color-mode="dark"]) .layout-btn.is-selected .layout-mini-cell {
    background: #f4f4f5 !important;
  }

  :global(html.dark) .layout-btn.is-selected .layout-name,
  :global(html.dark) .ratio-card.is-selected .ratio-name,
  :global(html[data-color-mode="dark"]) .layout-btn.is-selected .layout-name,
  :global(html[data-color-mode="dark"]) .ratio-card.is-selected .ratio-name {
    color: #ffffff !important;
  }

  .color-swatch-btn.is-selected {
    border-color: #18181b !important;
    box-shadow: 0 0 0 2px rgba(24, 24, 27, 0.22) !important;
  }

  :global(html.dark) .color-swatch-btn.is-selected,
  :global(html[data-color-mode="dark"]) .color-swatch-btn.is-selected {
    border-color: #ffffff !important;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.28) !important;
  }

  .range-slider {
    accent-color: #18181b;
  }

  :global(html.dark) .range-slider,
  :global(html[data-color-mode="dark"]) .range-slider {
    accent-color: #f4f4f5;
  }

  .ratio-select-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ratio-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 3px;
  }

  .layout-grid-select {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  /* 底部雪花石膏毛玻璃工具栏 */
  .collage-footer {
    flex: 0 0 auto;
    min-height: auto;
    align-items: stretch;
    flex-direction: column;
    gap: 7px;
    padding: 9px 14px max(11px, env(safe-area-inset-bottom));
    background: linear-gradient(180deg, rgba(252, 251, 248, 0.94) 0%, rgba(245, 244, 239, 0.96) 100%) !important;
    border-top: 1px solid rgba(24, 24, 27, 0.06) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.94);
  }

  :global(html.dark) .collage-footer,
  :global(html[data-color-mode="dark"]) .collage-footer {
    background: linear-gradient(180deg, rgba(26, 26, 30, 0.94) 0%, rgba(18, 18, 22, 0.96) 100%) !important;
    border-top-color: rgba(255, 255, 255, 0.08) !important;
  }

  .footer-meta {
    justify-content: space-between;
  }

  .dim-tag {
    font-size: 11px;
    color: #52525b;
  }

  :global(html.dark) .dim-tag,
  :global(html[data-color-mode="dark"]) .dim-tag {
    color: #a1a1aa;
  }

  .footer-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.35fr);
    gap: 7px;
    width: 100%;
  }

  .btn-footer-action {
    min-width: 0;
    height: 38px;
    justify-content: center;
    padding: 0 9px;
    border-radius: 999px !important;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), box-shadow 0.2s ease;
  }

  .btn-footer-action:active:not(:disabled) {
    transform: scale(0.95);
  }

  .btn-footer-action.is-secondary {
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.95) 0%, rgba(242, 241, 236, 0.9) 100%) !important;
    border: 1px solid rgba(24, 24, 27, 0.1) !important;
    color: #18181b !important;
    box-shadow: 0 2px 8px rgba(17, 18, 21, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
  }

  :global(html.dark) .btn-footer-action.is-secondary,
  :global(html[data-color-mode="dark"]) .btn-footer-action.is-secondary {
    background: linear-gradient(180deg, rgba(46, 46, 54, 0.92) 0%, rgba(30, 30, 36, 0.88) 100%) !important;
    border-color: rgba(255, 255, 255, 0.14) !important;
    color: #f4f4f5 !important;
  }

  .btn-footer-action.is-primary {
    grid-column: auto;
    background:
      radial-gradient(120% 90% at 50% 0%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0) 58%),
      linear-gradient(180deg, #2b2b30 0%, #141417 100%) !important;
    color: #ffffff !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    box-shadow:
      0 8px 20px -6px rgba(17, 18, 21, 0.42),
      inset 0 1px 0 rgba(255, 255, 255, 0.22) !important;
  }

  :global(html.dark) .btn-footer-action.is-primary,
  :global(html[data-color-mode="dark"]) .btn-footer-action.is-primary {
    background: linear-gradient(180deg, #ffffff 0%, #e4e4e7 100%) !important;
    color: #111215 !important;
    border-color: rgba(255, 255, 255, 0.85) !important;
    box-shadow: 0 8px 22px -6px rgba(0, 0, 0, 0.55), inset 0 1px 0 #ffffff !important;
  }
}

@media (max-width: 720px) and (prefers-reduced-motion: reduce) {
  .source-panel,
  .config-panel {
    animation: none;
  }
  .btn-close,
  .btn-tool,
  .mobile-panel-tab,
  .source-tab-btn,
  .layout-count-tab,
  .source-image-card,
  .layout-btn,
  .ratio-card,
  .btn-footer-action {
    transition: none;
  }
}

@media (max-width: 420px) {
  .header-badge {
    display: none;
  }

  .layout-grid-select {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .layout-count-tabs {
    gap: 2px;
    padding: 2px;
  }

  .layout-count-tab {
    height: 26px;
  }

  .layout-btn {
    min-height: 54px;
  }
}

@media (max-height: 620px) and (min-width: 721px) {
  .collage-modal-container {
    height: calc(100vh - 16px);
    height: calc(100dvh - 16px);
  }

  .collage-header {
    min-height: 54px;
  }

  .collage-footer {
    min-height: 52px;
  }

  .config-panel {
    padding-top: 10px;
    padding-bottom: 10px;
    gap: 12px;
  }
}

/* B. 弹窗过渡改走 style.css 的共享 nx-modal-lg。 */

html.dark .collage-modal-container {
  background: linear-gradient(180deg, rgba(24, 30, 44, 0.84) 0%, rgba(15, 20, 32, 0.8) 100%);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow:
    0 28px 64px -16px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

html.dark .source-panel,
html.dark .config-panel,
html.dark .collage-header,
html.dark .collage-footer {
  background: rgba(20, 25, 38, 0.58);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: none;
}

html.dark .btn-close {
  background: rgba(255, 255, 255, 0.09);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

html.dark .source-tabs,
html.dark .mobile-panel-tabs,
html.dark .layout-count-tabs {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.1);
}

html.dark .source-tab-btn.is-active,
html.dark .mobile-panel-tab.is-active,
html.dark .layout-count-tab.is-selected {
  background: rgba(255, 255, 255, 0.16);
  color: var(--brand-primary-light, #C9F2F6);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

html.dark .ratio-card,
html.dark .layout-btn,
html.dark .upload-dropzone,
html.dark .ratio-select,
html.dark .dimension-input-wrap,
html.dark .upload-select-btn,
html.dark .btn-footer-action.is-secondary {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
  color: #F9FAFB;
}

html.dark .ratio-card.is-selected,
html.dark .layout-btn.is-selected {
  border-color: var(--brand-primary, #00C8D7);
  background: var(--brand-primary-tint, rgba(0, 200, 215, 0.15));
}

html.dark .layout-btn:not(.is-selected):hover {
  border-color: rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.14);
}

html.dark .layout-preview-box {
  background: #0F172A;
  border-color: #374151;
}

html.dark .dimension-input-wrap input {
  color: #F9FAFB;
}

html.dark .upload-drop-icon-box {
  background: var(--brand-primary-tint, rgba(0, 200, 215, 0.15));
}

html.dark .layout-mini-cell {
  border-color: #1F2937;
}
</style>


<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import {
  X,
  Crop,
  RotateCw,
  FlipHorizontal,
  RotateCcw,
  Download,
  Copy,
  Sparkles,
  Check,
  Plus
} from '@lucide/vue';
import {
  CROP_RATIO_PRESETS,
  getOrientedDimensions,
  getInitialCropBox,
  cropImageToCanvas,
  canvasToBlob,
  downloadCanvas
} from '../utils/imageCropper';
import { loadImage } from '../utils/collageEngine';
import { writeImageBlobToClipboard } from '../utils/clipboard';
import { isStorageEnabled, uploadToOSS } from '../utils/fileStorage';
import { soundEngine } from '../utils/synthAudio';
import { logger } from '../utils/logger.js';

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  imageUrl: { type: String, default: '' },
  altText: { type: String, default: '' },
  canReplace: { type: Boolean, default: true }
});

const emit = defineEmits(['close', 'replace', 'insert', 'toast']);

// ── Image State ──
const imageElement = ref(null);
const imageLoaded = ref(false);
const imageLoadError = ref(false);
const imageLoadErrorMessage = ref('');
const naturalWidth = ref(0);
const naturalHeight = ref(0);

// ── Transform State ──
const rotation = ref(0); // 0, 90, 180, 270
const flipH = ref(false);
const selectedRatio = ref('free'); // 'free' | '1:1' | '2.35:1' | ...

// ── Crop Box (Normalized 0..1 relative to oriented image) ──
const cropBox = ref(getInitialCropBox(null));

// ── DOM References ──
const previewCanvasRef = ref(null);

const isExporting = ref(false);
const isUploading = ref(false);

const activeRatioObj = computed(() => {
  return CROP_RATIO_PRESETS.find(p => p.id === selectedRatio.value) || CROP_RATIO_PRESETS[0];
});

const orientedDimensions = computed(() => {
  if (!naturalWidth.value || !naturalHeight.value) return { width: 0, height: 0 };
  return getOrientedDimensions(naturalWidth.value, naturalHeight.value, rotation.value);
});

// Calculate actual pixel dimensions of current crop box in natural image pixels
const cropPixelDimensions = computed(() => {
  const ow = orientedDimensions.value.width;
  const oh = orientedDimensions.value.height;
  if (!ow || !oh) return { width: 0, height: 0 };
  return {
    width: Math.round(cropBox.value.width * ow),
    height: Math.round(cropBox.value.height * oh)
  };
});

// ── Initialize & Load Image ──
// Shared loader from collageEngine: only ever resolves CLEAN images
// (fetch-as-blob, then crossOrigin='anonymous'). A host without CORS
// headers is rejected with a friendly error instead of silently falling
// back to a non-CORS image that would taint the canvas and fail export.
function initImage(src) {
  if (!src) return;
  imageLoaded.value = false;
  imageLoadError.value = false;
  imageLoadErrorMessage.value = '';

  loadImage(src).then((img) => {
    imageElement.value = img;
    naturalWidth.value = img.naturalWidth;
    naturalHeight.value = img.naturalHeight;
    imageLoaded.value = true;
    resetCropBox();
    nextTick(renderPreviewCanvas);
  }).catch((err) => {
    logger.warn('[Cropper] Image load failed:', err);
    imageLoadError.value = true;
    imageLoadErrorMessage.value = err?.message || '图片无法加载，请尝试下载原图后上传';
    emit('toast', imageLoadErrorMessage.value);
  });
}

// ── Draw Displayed Preview on Stage Canvas ──
function renderPreviewCanvas() {
  if (!previewCanvasRef.value || !imageElement.value) return;
  const canvas = previewCanvasRef.value;
  const origW = imageElement.value.naturalWidth;
  const origH = imageElement.value.naturalHeight;
  const oriented = getOrientedDimensions(origW, origH, rotation.value);
  const currentW = oriented.width;
  const currentH = oriented.height;

  canvas.width = currentW;
  canvas.height = currentH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, currentW, currentH);
  ctx.save();
  ctx.translate(currentW / 2, currentH / 2);

  const normRot = ((rotation.value % 360) + 360) % 360;
  ctx.rotate((normRot * Math.PI) / 180);
  if (flipH.value) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(imageElement.value, -origW / 2, -origH / 2);
  ctx.restore();
}

// ── Reset Crop Box based on Ratio ──
function resetCropBox() {
  const targetRatio = activeRatioObj.value.ratio;
  const ow = orientedDimensions.value.width;
  const oh = orientedDimensions.value.height;
  cropBox.value = getInitialCropBox(targetRatio, ow, oh);
}

// ── Rotate & Flip ──
function rotateClockwise() {
  soundEngine.playClick();
  rotation.value = (rotation.value + 90) % 360;
  resetCropBox();
  nextTick(renderPreviewCanvas);
}

function toggleFlipHorizontal() {
  soundEngine.playClick();
  flipH.value = !flipH.value;
  nextTick(renderPreviewCanvas);
}

function resetAll() {
  soundEngine.playClick();
  rotation.value = 0;
  flipH.value = false;
  selectedRatio.value = 'free';
  resetCropBox();
  nextTick(renderPreviewCanvas);
}

function handleRatioSelect(ratioId) {
  soundEngine.playClick();
  selectedRatio.value = ratioId;
  resetCropBox();
}

// ── Crop Box Dragging & Resizing ──
let dragAction = null; // 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w'
let dragStartMouse = { x: 0, y: 0 };
let dragStartBox = { x: 0, y: 0, width: 1, height: 1 };

function startDrag(action, e) {
  e.preventDefault();
  e.stopPropagation();
  dragAction = action;
  dragStartMouse = { x: e.clientX, y: e.clientY };
  dragStartBox = { ...cropBox.value };

  e.currentTarget?.setPointerCapture?.(e.pointerId);
  window.addEventListener('pointermove', onMouseMove);
  window.addEventListener('pointerup', onMouseUp);
  window.addEventListener('pointercancel', onMouseUp);
}

function onMouseMove(e) {
  if (!dragAction || !previewCanvasRef.value) return;

  const rect = previewCanvasRef.value.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const dx = (e.clientX - dragStartMouse.x) / rect.width;
  const dy = (e.clientY - dragStartMouse.y) / rect.height;

  const ratio = activeRatioObj.value.ratio;
  const ow = orientedDimensions.value.width;
  const oh = orientedDimensions.value.height;

  let { x, y, width, height } = { ...dragStartBox };

  if (dragAction === 'move') {
    x = Math.max(0, Math.min(1 - width, dragStartBox.x + dx));
    y = Math.max(0, Math.min(1 - height, dragStartBox.y + dy));
  } else {
    // Handle edge and corner resizing
    if (dragAction.includes('e')) {
      width = Math.max(0.08, Math.min(1 - dragStartBox.x, dragStartBox.width + dx));
      if (ratio) {
        height = Math.max(0.08, Math.min(1 - y, (width * ow) / (ratio * oh)));
        width = (height * oh * ratio) / ow;
      }
    }
    if (dragAction.includes('s')) {
      height = Math.max(0.08, Math.min(1 - dragStartBox.y, dragStartBox.height + dy));
      if (ratio) {
        width = Math.max(0.08, Math.min(1 - x, (height * oh * ratio) / ow));
        height = (width * ow) / (ratio * oh);
      }
    }
    if (dragAction.includes('w')) {
      const rightEdge = dragStartBox.x + dragStartBox.width;
      let targetW = Math.max(0.08, Math.min(rightEdge, dragStartBox.width - dx));
      if (ratio) {
        height = Math.max(0.08, Math.min(1 - y, (targetW * ow) / (ratio * oh)));
        targetW = (height * oh * ratio) / ow;
      }
      x = rightEdge - targetW;
      width = targetW;
    }
    if (dragAction.includes('n')) {
      const bottomEdge = dragStartBox.y + dragStartBox.height;
      let targetH = Math.max(0.08, Math.min(bottomEdge, dragStartBox.height - dy));
      if (ratio) {
        width = Math.max(0.08, Math.min(1 - x, (targetH * oh * ratio) / ow));
        targetH = (width * ow) / (ratio * oh);
      }
      y = bottomEdge - targetH;
      height = targetH;
    }

    // Boundary constraints
    x = Math.max(0, x);
    y = Math.max(0, y);
    if (x + width > 1) width = 1 - x;
    if (y + height > 1) height = 1 - y;
  }

  cropBox.value = { x, y, width, height };
}

function onMouseUp() {
  dragAction = null;
  window.removeEventListener('pointermove', onMouseMove);
  window.removeEventListener('pointerup', onMouseUp);
  window.removeEventListener('pointercancel', onMouseUp);
}

// ── Export Canvas Generation ──
function getRenderedCanvas() {
  if (!imageElement.value) return null;
  const ow = orientedDimensions.value.width;
  const oh = orientedDimensions.value.height;

  const naturalCropBox = {
    x: Math.round(cropBox.value.x * ow),
    y: Math.round(cropBox.value.y * oh),
    width: Math.round(cropBox.value.width * ow),
    height: Math.round(cropBox.value.height * oh)
  };

  return cropImageToCanvas(imageElement.value, naturalCropBox, {
    rotation: rotation.value,
    flipH: flipH.value
  });
}

// ── Action Handlers ──
async function handleCopy() {
  const canvas = getRenderedCanvas();
  if (!canvas) return;
  isExporting.value = true;
  try {
    const blob = await canvasToBlob(canvas);
    await writeImageBlobToClipboard(blob);
    soundEngine.playChime();
    emit('toast', '已成功复制裁剪图片到剪贴板！');
  } catch (err) {
    logger.error('[Cropper] Copy failed:', err);
    const msg = String(err?.message || '');
    emit('toast', /跨域|污染|导出失败/.test(msg) ? msg : '复制失败，请尝试直接下载保存');
  } finally {
    isExporting.value = false;
  }
}

function handleDownload() {
  const canvas = getRenderedCanvas();
  if (!canvas) return;
  try {
    soundEngine.playChime();
    const filename = `cropped-${Date.now()}.png`;
    downloadCanvas(canvas, filename);
    emit('toast', `裁剪图片已下载为 ${filename}`);
  } catch (err) {
    logger.error('[Cropper] Download failed:', err);
    emit('toast', err?.message || '下载失败，请换一张图再试');
  }
}

async function handleReplaceOriginal() {
  const canvas = getRenderedCanvas();
  if (!canvas) return;
  isUploading.value = true;
  try {
    const blob = await canvasToBlob(canvas);
    let finalUrl = '';

    if (isStorageEnabled()) {
      const file = new File([blob], `cropped-${Date.now()}.png`, { type: 'image/png' });
      finalUrl = await uploadToOSS(file);
    } else {
      finalUrl = canvas.toDataURL('image/png', 0.96);
    }

    soundEngine.playChime();
    emit('replace', {
      originalUrl: props.imageUrl,
      newUrl: finalUrl,
      alt: props.altText || '裁剪图片'
    });
    emit('toast', '已成功替换正文中的原图！');
    emit('close');
  } catch (err) {
    logger.error('[Cropper] Replace failed:', err);
    emit('toast', '替换图片失败: ' + err.message);
  } finally {
    isUploading.value = false;
  }
}

async function handleInsertNew() {
  const canvas = getRenderedCanvas();
  if (!canvas) return;
  isUploading.value = true;
  try {
    const blob = await canvasToBlob(canvas);
    let finalUrl = '';

    if (isStorageEnabled()) {
      const file = new File([blob], `cropped-${Date.now()}.png`, { type: 'image/png' });
      finalUrl = await uploadToOSS(file);
    } else {
      finalUrl = canvas.toDataURL('image/png', 0.96);
    }

    const mdSnippet = `![${props.altText || '裁剪图片'}](${finalUrl})`;
    soundEngine.playChime();
    emit('insert', {
      newUrl: finalUrl,
      markdownSnippet: mdSnippet
    });
    emit('toast', '已将裁剪图片插入当前文档');
    emit('close');
  } catch (err) {
    logger.error('[Cropper] Insert failed:', err);
    emit('toast', '插入图片失败: ' + err.message);
  } finally {
    isUploading.value = false;
  }
}

function handleKeydown(e) {
  if (e.key === 'Escape' && props.isOpen) {
    emit('close');
  }
}

// ── Watchers & Lifecycle ──
watch(() => props.isOpen, (open) => {
  if (open) {
    rotation.value = 0;
    flipH.value = false;
    selectedRatio.value = 'free';
    initImage(props.imageUrl);
  }
});

watch(() => props.imageUrl, (newUrl) => {
  if (props.isOpen && newUrl) {
    initImage(newUrl);
  }
});

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  onMouseUp();
});
</script>

<template>
  <Teleport to="body">
    <Transition name="nx-modal-lg">
      <div v-if="isOpen" class="cropper-backdrop" @click.self="$emit('close')">
        <div class="cropper-modal-container nx-modal-card">
          <!-- ── Header ── -->
          <div class="cropper-header">
            <div class="header-left">
              <div class="header-icon-box">
                <Crop size="19" class="header-icon" />
              </div>
              <div class="header-title-box">
                <div class="header-title">
                  <span>图片裁剪</span>
                </div>
                <div class="header-subtitle">
                  拖动取景 · 调整比例、旋转与翻转
                </div>
              </div>
            </div>
            <button class="btn-close" @click="$emit('close')" aria-label="关闭裁剪窗口">
              <X size="18" />
            </button>
          </div>

          <!-- ── Toolbar Controls ── -->
          <div class="cropper-toolbar">
            <!-- Ratio Presets -->
            <div class="ratio-pills">
              <button
                v-for="r in CROP_RATIO_PRESETS"
                :key="r.id"
                class="ratio-pill-btn"
                :class="{ 'is-active': selectedRatio === r.id }"
                @click="handleRatioSelect(r.id)"
              >
                {{ r.label }}
              </button>
            </div>

            <span class="toolbar-sep"></span>

            <!-- Rotation & Flip Actions -->
            <div class="transform-actions">
              <button class="btn-transform" @click="rotateClockwise">
                <RotateCw size="14" />
                <span>旋转</span>
              </button>
              <button class="btn-transform" :class="{ 'is-active': flipH }" @click="toggleFlipHorizontal">
                <FlipHorizontal size="14" />
                <span>翻转</span>
              </button>
              <button class="btn-transform" @click="resetAll">
                <RotateCcw size="14" />
                <span>重置</span>
              </button>
            </div>
          </div>

          <!-- ── Interactive Cropping Stage ── -->
          <div class="cropper-stage">
            <div v-if="!imageLoaded && !imageLoadError" class="cropper-loading">
              <div class="loading-spinner"></div>
              <span>正在加载原始图片...</span>
            </div>

            <div v-else-if="imageLoadError" class="cropper-error">
              <span>{{ imageLoadErrorMessage || '图片无法加载或受跨域保护，请尝试下载原图后上传' }}</span>
            </div>

            <!-- Oriented Canvas Box (Guaranteed 100% overlay alignment) -->
            <div v-show="imageLoaded && !imageLoadError" class="stage-canvas-box">
              <canvas ref="previewCanvasRef" class="stage-preview-canvas"></canvas>

              <!-- Overlay Mask & Crop Box directly on top of the image canvas -->
              <div class="crop-overlay-layer">
                <!-- Darkened Surroundings -->
                <div class="mask-box mask-top" :style="{ height: `${cropBox.y * 100}%` }"></div>
                <div
                  class="mask-box mask-bottom"
                  :style="{ top: `${(cropBox.y + cropBox.height) * 100}%`, height: `${(1 - (cropBox.y + cropBox.height)) * 100}%` }"
                ></div>
                <div
                  class="mask-box mask-left"
                  :style="{
                    top: `${cropBox.y * 100}%`,
                    height: `${cropBox.height * 100}%`,
                    width: `${cropBox.x * 100}%`
                  }"
                ></div>
                <div
                  class="mask-box mask-right"
                  :style="{
                    top: `${cropBox.y * 100}%`,
                    height: `${cropBox.height * 100}%`,
                    left: `${(cropBox.x + cropBox.width) * 100}%`,
                    width: `${(1 - (cropBox.x + cropBox.width)) * 100}%`
                  }"
                ></div>

                <!-- Active Crop Box (Draggable & Resizable) -->
                <div
                  class="interactive-crop-box"
                  :style="{
                    left: `${cropBox.x * 100}%`,
                    top: `${cropBox.y * 100}%`,
                    width: `${cropBox.width * 100}%`,
                    height: `${cropBox.height * 100}%`
                  }"
                  @pointerdown="startDrag('move', $event)"
                >
                  <!-- Rule of Thirds Grid Lines -->
                  <div class="grid-line line-h1"></div>
                  <div class="grid-line line-h2"></div>
                  <div class="grid-line line-v1"></div>
                  <div class="grid-line line-v2"></div>

                  <!-- 8 Anchor Drag Handles -->
                  <div class="crop-handle handle-nw" @pointerdown="startDrag('nw', $event)"></div>
                  <div class="crop-handle handle-n" @pointerdown="startDrag('n', $event)"></div>
                  <div class="crop-handle handle-ne" @pointerdown="startDrag('ne', $event)"></div>
                  <div class="crop-handle handle-e" @pointerdown="startDrag('e', $event)"></div>
                  <div class="crop-handle handle-se" @pointerdown="startDrag('se', $event)"></div>
                  <div class="crop-handle handle-s" @pointerdown="startDrag('s', $event)"></div>
                  <div class="crop-handle handle-sw" @pointerdown="startDrag('sw', $event)"></div>
                  <div class="crop-handle handle-w" @pointerdown="startDrag('w', $event)"></div>

                  <!-- Floating Size Tooltip Badge -->
                  <div class="crop-size-badge">
                    {{ cropPixelDimensions.width }} × {{ cropPixelDimensions.height }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ── Footer Action Bar ── -->
          <div class="cropper-footer">
            <div class="footer-meta">
              <span class="meta-label">原图尺寸:</span>
              <span class="meta-val">{{ naturalWidth }} × {{ naturalHeight }} px</span>
              <span class="meta-sep">/</span>
              <span class="meta-label">裁剪后:</span>
              <span class="meta-val is-highlight">{{ cropPixelDimensions.width }} × {{ cropPixelDimensions.height }} px</span>
            </div>

            <div class="footer-actions">
              <button class="btn-footer-secondary" @click="handleDownload">
                <Download size="14" />
                <span>下载图片</span>
              </button>

              <button class="btn-footer-secondary" :disabled="isExporting" @click="handleCopy">
                <Copy size="14" />
                <span>{{ isExporting ? '处理中...' : '复制剪贴板' }}</span>
              </button>

              <button class="btn-footer-secondary" :disabled="isUploading" @click="handleInsertNew">
                <Plus size="14" />
                <span>作为新图插入</span>
              </button>

              <button
                v-if="canReplace"
                class="btn-footer-primary"
                :disabled="isUploading"
                @click="handleReplaceOriginal"
              >
                <Sparkles size="14.5" />
                <span>{{ isUploading ? '正在上传云端...' : '替换正文原图' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cropper-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10000;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(20px) saturate(145%);
  -webkit-backdrop-filter: blur(20px) saturate(145%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(8px, 2vw, 24px);
}

.cropper-modal-container {
  width: min(1280px, 100%);
  height: min(820px, calc(100vh - 32px));
  height: min(820px, calc(100dvh - 32px));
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
.cropper-header {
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
  width: 34px;
  height: 34px;
  border-radius: 9px;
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
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text-main, #0F172A);
}

.header-badge {
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 1px 7px;
  border-radius: 999px;
  background: #C9F2F6;
  color: var(--brand-primary-hover, #00A9B8);
}

.header-subtitle {
  font-size: 12px;
  color: var(--text-muted, #64748B);
  margin-top: 1px;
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

/* ── Toolbar ── */
.cropper-toolbar {
  min-height: 48px;
  padding: 7px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(241, 246, 253, 0.52);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  flex-shrink: 0;
}

.ratio-pills {
  min-width: 0;
  flex: 1;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.ratio-pills::-webkit-scrollbar {
  display: none;
}

.ratio-pill-btn {
  height: 29px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted, #64748B);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.16s ease;
}

.ratio-pill-btn:hover {
  background: rgba(255, 255, 255, 0.54);
  color: var(--text-main, #0F172A);
}

.ratio-pill-btn.is-active {
  background: rgba(255, 255, 255, 0.92);
  border-color: rgba(0, 200, 215, 0.45);
  color: var(--brand-primary-hover, #00A9B8);
  font-weight: 600;
  box-shadow:
    0 2px 8px rgba(0, 200, 215, 0.14),
    0 1px 2px rgba(15, 23, 42, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.98);
}

.toolbar-sep {
  width: 1px;
  height: 20px;
  background: rgba(15, 23, 42, 0.09);
  margin: 0 10px;
}

.transform-actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.btn-transform {
  height: 29px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.88);
  background: rgba(255, 255, 255, 0.68);
  box-shadow:
    0 1px 3px rgba(15, 23, 42, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.94);
  color: var(--text-main, #0F172A);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-transform:hover {
  background: rgba(255, 255, 255, 0.92);
  border-color: rgba(0, 200, 215, 0.48);
  color: var(--brand-primary-hover, #00A9B8);
}

.btn-transform.is-active {
  background: rgba(230, 247, 249, 0.9);
  border-color: rgba(0, 200, 215, 0.55);
  color: var(--brand-primary-hover, #00A9B8);
}

/* ── Cropper Stage ── */
.cropper-stage {
  flex: 1 1 0;
  min-height: 0;
  background: #111720;
  background-image:
    radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.2) 0%, transparent 85%),
    linear-gradient(rgba(148, 163, 184, 0.075) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.075) 1px, transparent 1px);
  background-size: 100% 100%, 24px 24px, 24px 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
  user-select: none;
  padding: 20px;
}

.stage-canvas-box {
  position: relative;
  display: inline-flex;
  max-width: 100%;
  max-height: 100%;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  box-shadow: 0 16px 45px rgba(0, 0, 0, 0.65);
  line-height: 0;
}

.stage-preview-canvas {
  display: block;
  max-width: min(900px, 100%);
  max-height: min(600px, calc(100dvh - 280px));
  width: auto;
  height: auto;
  border-radius: 2px;
}

/* ── Overlay & Crop Box ── */
.crop-overlay-layer {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}

.mask-box {
  position: absolute;
  background: rgba(0, 0, 0, 0.62);
  pointer-events: none;
}
.mask-top { top: 0; left: 0; width: 100%; }
.mask-bottom { left: 0; width: 100%; }
.mask-left { left: 0; }
.mask-right { }

.interactive-crop-box {
  position: absolute;
  box-sizing: border-box;
  border: 1.5px solid var(--brand-primary, #00C8D7);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.9), 0 0 8px var(--brand-primary-tint, rgba(0, 200, 215, 0.15));
  cursor: move;
  pointer-events: auto;
  touch-action: none;
}

/* Rule of Thirds Grid Lines */
.grid-line {
  position: absolute;
  background: rgba(255, 255, 255, 0.4);
  pointer-events: none;
}
.line-h1 { top: 33.33%; left: 0; width: 100%; height: 1px; }
.line-h2 { top: 66.66%; left: 0; width: 100%; height: 1px; }
.line-v1 { left: 33.33%; top: 0; width: 1px; height: 100%; }
.line-v2 { left: 66.66%; top: 0; width: 1px; height: 100%; }

/* 8 Resize Handles */
.crop-handle {
  position: absolute;
  box-sizing: border-box;
  background: #FFFFFF;
  border: 2px solid var(--brand-primary, #00C8D7);
  border-radius: 2px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
  touch-action: none;
}

.crop-handle::after {
  content: '';
  position: absolute;
  inset: -7px;
}

.handle-nw { top: -6px; left: -6px; width: 12px; height: 12px; cursor: nwse-resize; }
.handle-ne { top: -6px; right: -6px; width: 12px; height: 12px; cursor: nesw-resize; }
.handle-se { bottom: -6px; right: -6px; width: 12px; height: 12px; cursor: nwse-resize; }
.handle-sw { bottom: -6px; left: -6px; width: 12px; height: 12px; cursor: nesw-resize; }

.handle-n { top: -4px; left: calc(50% - 10px); width: 20px; height: 8px; border-radius: 4px; cursor: ns-resize; }
.handle-s { bottom: -4px; left: calc(50% - 10px); width: 20px; height: 8px; border-radius: 4px; cursor: ns-resize; }
.handle-w { left: -4px; top: calc(50% - 10px); width: 8px; height: 20px; border-radius: 4px; cursor: ew-resize; }
.handle-e { right: -4px; top: calc(50% - 10px); width: 8px; height: 20px; border-radius: 4px; cursor: ew-resize; }

.crop-size-badge {
  position: absolute;
  bottom: 8px;
  right: 8px;
  background: linear-gradient(180deg, rgba(36, 44, 62, 0.64) 0%, rgba(15, 23, 42, 0.58) 100%);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  color: #FFFFFF;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 3px 8px;
  border-radius: 999px;
  pointer-events: none;
  backdrop-filter: blur(18px) saturate(185%);
  -webkit-backdrop-filter: blur(18px) saturate(185%);
}

.cropper-loading, .cropper-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: #94A3B8;
  font-size: 13px;
}
.loading-spinner {
  width: 24px;
  height: 24px;
  border: 2.5px solid rgba(255, 255, 255, 0.2);
  border-top-color: var(--brand-primary, #00C8D7);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ── Footer ── */
.cropper-footer {
  min-height: 58px;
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
  gap: 6px;
  font-size: 12px;
}
.meta-label { color: var(--text-muted, #64748B); }
.meta-val {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-main, #0F172A);
}
.meta-val.is-highlight { color: var(--brand-primary-hover, #00A9B8); }
.meta-sep { color: rgba(15, 23, 42, 0.16); margin: 0 2px; }

.footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-footer-secondary {
  height: 35px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 500;
  border: 1px solid rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.78);
  box-shadow:
    0 2px 6px rgba(15, 23, 42, 0.05),
    0 0 0 1px rgba(15, 23, 42, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.98);
  color: var(--text-main, #0F172A);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-footer-secondary:hover {
  background: rgba(255, 255, 255, 0.96);
  border-color: rgba(0, 200, 215, 0.4);
}

.btn-footer-primary {
  height: 35px;
  padding: 0 17px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  border: 1px solid rgba(255, 255, 255, 0.34);
  background: linear-gradient(180deg, rgba(0, 217, 227, 0.96) 0%, rgba(0, 188, 208, 0.96) 100%);
  color: #FFFFFF;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-shadow:
    0 6px 18px -4px rgba(0, 200, 215, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.42);
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-footer-primary:hover {
  opacity: 0.95;
  transform: translateY(-1px);
  box-shadow:
    0 8px 22px -4px rgba(0, 200, 215, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.48);
}

.btn-footer-primary:disabled, .btn-footer-secondary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

@media (max-width: 720px) {
  .cropper-backdrop {
    padding: 0;
    background: rgba(16, 16, 19, 0.56);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
  }

  .cropper-modal-container {
    width: 100%;
    height: 100vh;
    height: 100dvh;
    border: 0;
    border-radius: 0;
    background: #efeee9 !important;
    color: #18181b;
    --brand-primary: #18181b;
    --brand-primary-hover: #09090b;
    --brand-primary-tint: rgba(24, 24, 27, 0.08);
  }

  :global(html.dark) .cropper-modal-container,
  :global(html[data-color-mode="dark"]) .cropper-modal-container {
    background: #111114 !important;
    color: #f4f4f5;
    --brand-primary: #f4f4f5;
    --brand-primary-hover: #ffffff;
    --brand-primary-tint: rgba(255, 255, 255, 0.12);
  }

  .cropper-header {
    min-height: 54px;
    padding: calc(8px + env(safe-area-inset-top)) 14px 8px;
    background: linear-gradient(180deg, rgba(254, 253, 250, 0.94) 0%, rgba(247, 246, 241, 0.9) 100%) !important;
    border-bottom: 1px solid rgba(24, 24, 27, 0.06) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92);
  }

  :global(html.dark) .cropper-header,
  :global(html[data-color-mode="dark"]) .cropper-header {
    background: linear-gradient(180deg, rgba(26, 26, 30, 0.94) 0%, rgba(18, 18, 22, 0.9) 100%) !important;
    border-bottom-color: rgba(255, 255, 255, 0.08) !important;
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

  .header-left {
    gap: 9px;
  }

  .header-title {
    font-size: 15px;
    font-weight: 650;
    letter-spacing: -0.02em;
    color: #111215;
  }

  :global(html.dark) .header-title,
  :global(html[data-color-mode="dark"]) .header-title {
    color: #f4f4f5;
  }

  .header-subtitle {
    max-width: calc(100vw - 96px);
    font-size: 11px;
    color: #71717a;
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

  .cropper-toolbar {
    min-height: 0;
    padding: 8px 12px;
    flex-wrap: wrap;
    gap: 7px;
    background: linear-gradient(180deg, rgba(247, 246, 241, 0.92) 0%, rgba(242, 241, 236, 0.88) 100%) !important;
    border-bottom: 1px solid rgba(24, 24, 27, 0.06) !important;
  }

  :global(html.dark) .cropper-toolbar,
  :global(html[data-color-mode="dark"]) .cropper-toolbar {
    background: linear-gradient(180deg, rgba(22, 22, 26, 0.92) 0%, rgba(18, 18, 21, 0.88) 100%) !important;
    border-bottom-color: rgba(255, 255, 255, 0.08) !important;
  }

  .ratio-pills {
    flex: 1 1 100%;
    order: 1;
    gap: 5px;
    padding: 3px;
    border-radius: 999px;
    background: rgba(24, 24, 27, 0.06);
    border: 1px solid rgba(24, 24, 27, 0.045);
  }

  :global(html.dark) .ratio-pills,
  :global(html[data-color-mode="dark"]) .ratio-pills {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.08);
  }

  .ratio-pill-btn {
    height: 29px;
    padding: 0 11px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 550;
    color: #52525b;
    transition:
      transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)),
      background 0.2s ease,
      color 0.2s ease,
      box-shadow 0.2s ease;
  }

  .ratio-pill-btn:active {
    transform: scale(0.94);
  }

  .ratio-pill-btn.is-active {
    background: linear-gradient(180deg, #ffffff 0%, #faf9f6 100%) !important;
    color: #111215 !important;
    border-color: transparent !important;
    font-weight: 650;
    box-shadow:
      0 3px 10px -2px rgba(17, 18, 21, 0.14),
      inset 0 1px 0 #ffffff !important;
  }

  :global(html.dark) .ratio-pill-btn,
  :global(html[data-color-mode="dark"]) .ratio-pill-btn {
    color: #a1a1aa;
  }

  :global(html.dark) .ratio-pill-btn.is-active,
  :global(html[data-color-mode="dark"]) .ratio-pill-btn.is-active {
    background: rgba(64, 64, 72, 0.96) !important;
    color: #ffffff !important;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.16) !important;
  }

  .toolbar-sep {
    display: none;
  }

  .transform-actions {
    flex: 1 1 100%;
    order: 2;
    justify-content: flex-end;
    gap: 6px;
  }

  .btn-transform {
    height: 32px;
    border-radius: 999px;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.94) 0%, rgba(244, 243, 238, 0.88) 100%) !important;
    border: 1px solid rgba(24, 24, 27, 0.09) !important;
    color: #27272a !important;
    box-shadow: 0 2px 6px rgba(17, 18, 21, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), background 0.18s ease;
  }

  .btn-transform:active {
    transform: scale(0.94);
  }

  .btn-transform.is-active {
    background: linear-gradient(180deg, #2b2b30 0%, #141417 100%) !important;
    color: #ffffff !important;
    border-color: #18181b !important;
  }

  :global(html.dark) .btn-transform,
  :global(html[data-color-mode="dark"]) .btn-transform {
    background: rgba(42, 42, 49, 0.92) !important;
    border-color: rgba(255, 255, 255, 0.12) !important;
    color: #e4e4e7 !important;
  }

  :global(html.dark) .btn-transform.is-active,
  :global(html[data-color-mode="dark"]) .btn-transform.is-active {
    background: #f4f4f5 !important;
    color: #111215 !important;
    border-color: #f4f4f5 !important;
  }

  /* Matte Obsidian Darkroom Stage */
  .cropper-stage {
    min-height: clamp(120px, 26vh, 200px);
    padding: 14px;
    background: radial-gradient(circle at 50% 42%, #232328 0%, #141417 100%) !important;
  }

  .stage-preview-canvas {
    max-width: calc(100vw - 28px);
    max-height: calc(100dvh - 340px);
    border-radius: 6px;
  }

  .interactive-crop-box {
    border: 1.5px solid #ffffff !important;
    box-shadow: 0 0 0 9999px rgba(10, 10, 13, 0.62), 0 0 0 1px rgba(24, 24, 27, 0.35) !important;
  }

  .crop-handle {
    background: #ffffff !important;
    border: 2px solid #18181b !important;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4) !important;
  }

  .crop-size-badge {
    background: linear-gradient(160deg, rgba(44, 44, 50, 0.88) 0%, rgba(20, 20, 24, 0.84) 100%) !important;
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: #f4f4f5;
    border-radius: 999px;
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
  }

  .loading-spinner {
    border-top-color: #ffffff !important;
  }

  /* 底部雪花石膏毛玻璃操作栏 */
  .cropper-footer {
    height: auto;
    min-height: 0;
    padding: 10px 14px max(12px, env(safe-area-inset-bottom));
    align-items: stretch;
    flex-direction: column;
    gap: 9px;
    background: linear-gradient(180deg, rgba(252, 251, 248, 0.94) 0%, rgba(245, 244, 239, 0.96) 100%) !important;
    border-top: 1px solid rgba(24, 24, 27, 0.06) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.94);
  }

  :global(html.dark) .cropper-footer,
  :global(html[data-color-mode="dark"]) .cropper-footer {
    background: linear-gradient(180deg, rgba(26, 26, 30, 0.94) 0%, rgba(18, 18, 22, 0.96) 100%) !important;
    border-top-color: rgba(255, 255, 255, 0.08) !important;
  }

  .footer-meta {
    flex-wrap: wrap;
    gap: 4px;
    font-size: 11px;
    color: #71717a;
  }

  .meta-val.is-highlight {
    color: #111215 !important;
    font-weight: 650;
  }

  :global(html.dark) .meta-val.is-highlight,
  :global(html[data-color-mode="dark"]) .meta-val.is-highlight {
    color: #f4f4f5 !important;
  }

  .footer-actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 7px;
  }

  .btn-footer-secondary,
  .btn-footer-primary {
    min-width: 0;
    height: 38px;
    justify-content: center;
    padding: 0 8px;
    border-radius: 999px !important;
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
    transition: transform 0.22s var(--ios-ease-liquid, cubic-bezier(0.22, 1.15, 0.36, 1)), box-shadow 0.2s ease;
  }

  .btn-footer-primary {
    height: 41px;
    font-size: 13px;
  }

  .btn-footer-secondary:active:not(:disabled),
  .btn-footer-primary:active:not(:disabled) {
    transform: scale(0.95);
  }

  .btn-footer-secondary {
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.95) 0%, rgba(242, 241, 236, 0.9) 100%) !important;
    border: 1px solid rgba(24, 24, 27, 0.1) !important;
    color: #18181b !important;
    box-shadow: 0 2px 8px rgba(17, 18, 21, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
  }

  :global(html.dark) .btn-footer-secondary,
  :global(html[data-color-mode="dark"]) .btn-footer-secondary {
    background: linear-gradient(180deg, rgba(46, 46, 54, 0.92) 0%, rgba(30, 30, 36, 0.88) 100%) !important;
    border-color: rgba(255, 255, 255, 0.14) !important;
    color: #f4f4f5 !important;
  }

  .btn-footer-primary {
    grid-column: 1 / -1;
    background:
      radial-gradient(120% 90% at 50% 0%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0) 58%),
      linear-gradient(180deg, #2b2b30 0%, #141417 100%) !important;
    color: #ffffff !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    box-shadow:
      0 8px 20px -6px rgba(17, 18, 21, 0.42),
      inset 0 1px 0 rgba(255, 255, 255, 0.22) !important;
  }

  :global(html.dark) .btn-footer-primary,
  :global(html[data-color-mode="dark"]) .btn-footer-primary {
    background: linear-gradient(180deg, #ffffff 0%, #e4e4e7 100%) !important;
    color: #111215 !important;
    border-color: rgba(255, 255, 255, 0.85) !important;
    box-shadow: 0 8px 22px -6px rgba(0, 0, 0, 0.55), inset 0 1px 0 #ffffff !important;
  }
}

@media (max-width: 720px) and (prefers-reduced-motion: reduce) {
  .btn-close,
  .ratio-pill-btn,
  .btn-transform,
  .btn-footer-secondary,
  .btn-footer-primary {
    transition: none;
  }
}

@media (max-width: 420px) {
  .header-subtitle {
    display: none;
  }

  .transform-actions {
    gap: 5px;
  }

  .btn-transform {
    flex: 1;
    justify-content: center;
    padding: 0 6px;
    font-size: 10.5px;
  }

  .crop-size-badge {
    right: 5px;
    bottom: 5px;
    font-size: 9px;
  }
}

@media (max-height: 640px) and (min-width: 721px) {
  .cropper-modal-container {
    height: calc(100dvh - 16px);
  }

  .cropper-stage {
    padding: 12px 16px;
  }

  .stage-preview-canvas {
    max-height: calc(100dvh - 210px);
  }
}

/* B. 弹窗过渡改走 style.css 的共享 nx-modal-lg。 */

html.dark .cropper-modal-container {
  background: linear-gradient(180deg, rgba(24, 30, 44, 0.84) 0%, rgba(15, 20, 32, 0.8) 100%);
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow:
    0 28px 64px -16px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

html.dark .cropper-header,
html.dark .cropper-toolbar,
html.dark .cropper-footer {
  background: rgba(20, 25, 38, 0.58);
  border-color: rgba(255, 255, 255, 0.08);
  box-shadow: none;
}

html.dark .btn-close {
  background: rgba(255, 255, 255, 0.09);
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

html.dark .ratio-pill-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #F8FAFC;
}

html.dark .ratio-pill-btn.is-active,
html.dark .btn-transform,
html.dark .btn-footer-secondary {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.18);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  color: #F9FAFB;
}

html.dark .btn-transform:hover,
html.dark .btn-footer-secondary:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(0, 200, 215, 0.55);
}

html.dark .meta-sep {
  color: rgba(255, 255, 255, 0.18);
}
</style>

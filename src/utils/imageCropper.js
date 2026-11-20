/**
 * Image Cropper Engine
 * Pure canvas utility for precise bounding box cropping,
 * arbitrary aspect ratio clamping, 90-degree step rotations, and horizontal flips.
 */

export const CROP_RATIO_PRESETS = [
  { id: 'free', label: '自由比例', ratio: null },
  { id: '1:1', label: '1:1 正方形', ratio: 1 },
  { id: '2.35:1', label: '2.35:1 公众号', ratio: 2.35 },
  { id: '16:9', label: '16:9 宽屏', ratio: 16 / 9 },
  { id: '4:3', label: '4:3 经典', ratio: 4 / 3 },
  { id: '3:4', label: '3:4 竖版', ratio: 3 / 4 },
  { id: '9:16', label: '9:16 竖屏', ratio: 9 / 16 }
];

export function getOrientedDimensions(width, height, rotation = 0) {
  const normRot = ((rotation % 360) + 360) % 360;
  const isPerp = normRot === 90 || normRot === 270;
  return {
    width: isPerp ? height : width,
    height: isPerp ? width : height
  };
}

/**
 * Compute initial normalized crop box (0..1) for a target aspect ratio.
 * Free mode (no targetRatio) covers 100% of the entire oriented image.
 */
export function getInitialCropBox(targetRatio, imageWidth, imageHeight) {
  if (!targetRatio || !imageWidth || !imageHeight) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const imageAspect = imageWidth / imageHeight;
  let w;
  let h;

  if (targetRatio > imageAspect) {
    w = 0.92;
    h = (w * imageWidth) / (targetRatio * imageHeight);
  } else {
    h = 0.92;
    w = (h * imageHeight * targetRatio) / imageWidth;
  }

  w = Math.min(1, Math.max(0.08, w));
  h = Math.min(1, Math.max(0.08, h));

  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    width: w,
    height: h
  };
}

/**
 * Crop image to high-resolution Canvas
 * @param {HTMLImageElement} image
 * @param {Object} cropBox { x, y, width, height } in oriented image coordinates
 * @param {Object} options { rotation, flipH }
 * @returns {HTMLCanvasElement}
 */
export function cropImageToCanvas(image, cropBox, options = {}) {
  const { rotation = 0, flipH = false } = options;
  const origW = image.naturalWidth || image.width;
  const origH = image.naturalHeight || image.height;

  const oriented = getOrientedDimensions(origW, origH, rotation);
  const currentW = oriented.width;
  const currentH = oriented.height;

  // Clamp crop rectangle to boundary
  const x = Math.max(0, Math.min(cropBox.x, currentW));
  const y = Math.max(0, Math.min(cropBox.y, currentH));
  const w = Math.max(1, Math.min(cropBox.width, currentW - x));
  const h = Math.max(1, Math.min(cropBox.height, currentH - y));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d');

  if (!ctx) return canvas;

  // 1. Shift canvas origin so crop box top-left becomes (0, 0)
  ctx.translate(-x, -y);

  // 2. Move to center of oriented image
  ctx.translate(currentW / 2, currentH / 2);

  // 3. Rotate
  const normRot = ((rotation % 360) + 360) % 360;
  ctx.rotate((normRot * Math.PI) / 180);

  // 4. Flip
  if (flipH) {
    ctx.scale(-1, 1);
  }

  // 5. Draw original image centered
  ctx.drawImage(image, -origW / 2, -origH / 2);

  return canvas;
}

export function canvasToBlob(canvas, quality = 0.95) {
  return new Promise((resolve, reject) => {
    if (!canvas) return reject(new Error('Canvas 不存在'));
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('图片导出失败：画布包含不支持跨域导出的图片，请先下载到本地再上传，或换一张图'));
      }, 'image/png', quality);
    } catch (err) {
      const msg = String(err?.message || '');
      if (err?.name === 'SecurityError' || /taint/i.test(msg)) {
        reject(new Error('图片导出失败：画布包含不支持跨域导出的图片，请先下载到本地再上传，或换一张图'));
      } else {
        reject(err);
      }
    }
  });
}

export function downloadCanvas(canvas, filename = 'cropped-image.png') {
  const link = document.createElement('a');
  link.download = filename;
  try {
    link.href = canvas.toDataURL('image/png', 0.96);
  } catch (err) {
    const msg = String(err?.message || '');
    if (err?.name === 'SecurityError' || /taint/i.test(msg)) {
      throw new Error('图片导出失败：画布包含不支持跨域导出的图片，请先下载到本地再上传，或换一张图');
    }
    throw err;
  }
  link.click();
}


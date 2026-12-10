/**
 * Image upload & compact local encoding helper for article widgets.
 * Uses configured OSS storage if enabled, falling back cleanly to a
 * compact raster DataURL (safe for WeChat HTML and localStorage persistence).
 */
import { isStorageEnabled, uploadToOSS } from './fileStorage';
import { sanitizeWidgetImageUrl } from './widgetSchema';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(String(ev.target?.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function compactImageDataUrl(rawDataUrl, mimeType = 'image/png', maxDim = 720) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        resolve(rawDataUrl);
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      // Keep small crisp raster images untouched when already compact
      if (scale === 1 && rawDataUrl.length < 180 * 1024 && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(rawDataUrl)) {
        resolve(rawDataUrl);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outType = mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      const encoded = outType === 'image/jpeg'
        ? canvas.toDataURL('image/jpeg', 0.88)
        : canvas.toDataURL('image/png');
      resolve(encoded);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function processWidgetImageFile(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('请选择图片文件');
  }

  if (isStorageEnabled()) {
    try {
      const ossUrl = await uploadToOSS(file);
      const safeUrl = sanitizeWidgetImageUrl(ossUrl);
      if (safeUrl) {
        return { url: safeUrl, source: 'oss' };
      }
    } catch {
      // Fallback gracefully to compact local DataURL below
    }
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const compacted = await compactImageDataUrl(rawDataUrl, file.type);
  const safeUrl = sanitizeWidgetImageUrl(compacted);
  if (!safeUrl) {
    throw new Error('仅支持 PNG、JPG、WebP、GIF 图片格式');
  }
  return { url: safeUrl, source: 'local' };
}

export function openWidgetImagePicker(onPicked) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.nx-hidden-file-input').forEach((el) => el.remove());
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/gif';
  input.className = 'nx-hidden-file-input';
  input.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  input.onchange = (e) => {
    const file = e.target?.files?.[0] || null;
    input.remove();
    if (file) onPicked(file);
  };
  input.oncancel = () => input.remove();
  document.body.appendChild(input);
  input.click();
}

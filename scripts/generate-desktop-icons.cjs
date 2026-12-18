/**
 * Pure-Node Desktop Icon Generator & Packager
 *
 * Generates crisp, anti-aliased EasyMD desktop icons with zero native or
 * browser dependencies (works identically on macOS, Windows, and Linux CI):
 *   - `build/icon.png`  (1024x1024 RGBA PNG — rendered automatically if absent)
 *   - `build/icon.ico`  (Windows multi-size icon: 16, 24, 32, 48, 64, 128, 256 px)
 *   - `build/icon.icns` (macOS Apple ICNS: 16, 32, 64, 128, 256, 512, 1024 px)
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// CRC32 table for PNG encoding
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // Filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  const makeChunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.subarray(0, 8).compare(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) !== 0) {
    throw new Error(`Not a valid PNG file: ${filePath}`);
  }

  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idats = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    }
    pos += 12 + len;
  }

  const decompressed = zlib.inflateSync(Buffer.concat(idats));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);

  for (let y = 0; y < height; y++) {
    const filter = decompressed[y * (stride + 1)];
    const scan = decompressed.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);

    for (let x = 0; x < stride; x++) {
      const raw = scan[x];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let val = raw;
      if (filter === 1) val = (raw + a) & 0xff;
      else if (filter === 2) val = (raw + b) & 0xff;
      else if (filter === 3) val = (raw + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        val = (raw + pr) & 0xff;
      }
      cur[x] = val;
    }
    prev = cur;

    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      if (colorType === 2) {
        rgba[dst] = cur[x * 3];
        rgba[dst + 1] = cur[x * 3 + 1];
        rgba[dst + 2] = cur[x * 3 + 2];
        rgba[dst + 3] = 255;
      } else {
        rgba[dst] = cur[x * 4];
        rgba[dst + 1] = cur[x * 4 + 1];
        rgba[dst + 2] = cur[x * 4 + 2];
        rgba[dst + 3] = cur[x * 4 + 3];
      }
    }
  }

  return { width, height, rgba };
}

// ─── Pure-Node SDF Rasterizer for Official EasyMD Brand Icon (1024x1024) ─────

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  const outX = qx > 0 ? qx : 0;
  const outY = qy > 0 ? qy : 0;
  const inside = Math.min(Math.max(qx, qy), 0);
  return Math.hypot(outX, outY) + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom > 0 ? clamp((pax * bax + pay * bay) / denom, 0, 1) : 0;
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function softShadowAlpha(dist, blurRadius, maxOpacity) {
  if (dist <= 0) return maxOpacity;
  if (dist >= blurRadius * 2.6) return 0;
  // Smooth Gaussian-like falloff outside the shape boundary
  const t = dist / blurRadius;
  return maxOpacity * Math.exp(-0.5 * t * t);
}

/**
 * Synthesize the official 1024x1024 EasyMD desktop icon (Editorial Ink Squircle
 * + Warm Paper Sheet + Folded Corner + Markdown 'M' + Rule + Amber Cursor)
 * directly in pure Node.js with smooth analytic anti-aliasing.
 */
function renderDefaultIconRgba(size = 1024) {
  const rgba = Buffer.alloc(size * size * 4);
  const invScale = 1024 / size;
  const SQRT1_2 = Math.SQRT1_2;

  // Gradient vector from (140, 100) to (884, 924)
  const gx0 = 140;
  const gy0 = 100;
  const gdx = 884 - gx0;
  const gdy = 924 - gy0;
  const gLenSq = gdx * gdx + gdy * gdy;

  for (let y = 0; y < size; y++) {
    const py = (y + 0.5) * invScale;
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * invScale;

      // Accumulate premultiplied RGBA
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      const over = (sr, sg, sb, sa) => {
        if (sa <= 0.0005) return;
        const inv = 1 - sa;
        r = sr * sa + r * inv;
        g = sg * sa + g * inv;
        b = sb * sa + b * inv;
        a = sa + a * inv;
      };

      // 1. Outer squircle soft drop shadow (dy=22, blur~24, opacity 0.30)
      const dOuterShadow = sdRoundedBox(px, py - 22, 512, 512, 416, 416, 192);
      const outerShadowA = softShadowAlpha(dOuterShadow, 26, 0.30);
      if (outerShadowA > 0) {
        over(9, 9, 11, outerShadowA);
      }

      // 2. Main Editorial Ink Squircle (96..928, rx=192)
      const dOuter = sdRoundedBox(px, py, 512, 512, 416, 416, 192);
      const outerCov = clamp(0.5 - dOuter / invScale, 0, 1);
      if (outerCov > 0) {
        const gt = clamp(((px - gx0) * gdx + (py - gy0) * gdy) / gLenSq, 0, 1);
        const bgR = 39 + (17 - 39) * gt;
        const bgG = 39 + (17 - 39) * gt;
        const bgB = 42 + (19 - 42) * gt;
        over(bgR, bgG, bgB, outerCov);

        // 3. Subtle inner highlight stroke (104..920, rx=184, width=16, rgba(255,255,255,0.16))
        const dStrokeBox = sdRoundedBox(px, py, 512, 512, 408, 408, 184);
        const dStroke = Math.abs(dStrokeBox) - 8;
        const strokeCov = clamp(0.5 - dStroke / invScale, 0, 1);
        if (strokeCov > 0) {
          over(255, 255, 255, strokeCov * 0.16 * outerCov);
        }
      }

      // 4. Warm-Paper Sheet drop shadow (dy=18, blur~18, opacity 0.32)
      const dPaperBoxShadow = sdRoundedBox(px, py - 18, 515.25, 524.5, 224.25, 292.5, 65);
      const dPaperClipShadow = ((px - 583.5) - ((py - 18) - 232)) * SQRT1_2;
      const dPaperShadow = Math.max(dPaperBoxShadow, dPaperClipShadow);
      const paperShadowA = softShadowAlpha(dPaperShadow, 20, 0.32);
      if (paperShadowA > 0 && outerCov > 0) {
        over(9, 9, 11, paperShadowA * outerCov);
      }

      // 5. Crisp Warm-Paper Sheet (#FAF9F6)
      const dPaperBox = sdRoundedBox(px, py, 515.25, 524.5, 224.25, 292.5, 65);
      const dPaperClip = ((px - 583.5) - (py - 232)) * SQRT1_2;
      const dPaper = Math.max(dPaperBox, dPaperClip);
      const paperCov = clamp(0.5 - dPaper / invScale, 0, 1);
      if (paperCov > 0) {
        over(250, 249, 246, paperCov);

        // 6. Folded Corner (#DDD9D0) — rounded BL corner (r=39) at (622.5, 349)
        const dFoldLeft = 583.5 - px;
        const dFoldBottom = py - 388;
        let dFoldCorner;
        if (px < 622.5 && py > 349) {
          dFoldCorner = Math.hypot(px - 622.5, py - 349) - 39;
        } else {
          dFoldCorner = Math.max(dFoldLeft, dFoldBottom);
        }
        const dFold = Math.max(dFoldCorner, dPaperClip);
        const foldCov = clamp(0.5 - dFold / invScale, 0, 1);
        if (foldCov > 0) {
          over(221, 217, 208, foldCov * paperCov);
        }

        // 7. Crisp Markdown 'M' (#18181B, stroke-width=54, round caps & joins)
        if (px >= 330 && px <= 695 && py >= 415 && py <= 660) {
          const dM1 = sdSegment(px, py, 369, 622, 369, 453);
          const dM2 = sdSegment(px, py, 369, 453, 512, 570);
          const dM3 = sdSegment(px, py, 512, 570, 655, 453);
          const dM4 = sdSegment(px, py, 655, 453, 655, 622);
          const dM = Math.min(dM1, dM2, dM3, dM4) - 27;
          const mCov = clamp(0.5 - dM / invScale, 0, 1);
          if (mCov > 0) {
            over(24, 24, 27, mCov * paperCov);
          }
        }

        // 8. Rule line (#D4D0C7, (388,706) -> (532,706), stroke-width=34)
        if (px >= 360 && px <= 560 && py >= 680 && py <= 735) {
          const dRule = sdSegment(px, py, 388, 706, 532, 706) - 17;
          const ruleCov = clamp(0.5 - dRule / invScale, 0, 1);
          if (ruleCov > 0) {
            over(212, 208, 199, ruleCov * paperCov);
          }
        }

        // 9. Subtle Amber Cursor (#B45309, x:570..612, y:661..751, rx=21)
        if (px >= 560 && px <= 622 && py >= 650 && py <= 762) {
          const dCursor = sdRoundedBox(px, py, 591, 706, 21, 45, 21);
          const cursorCov = clamp(0.5 - dCursor / invScale, 0, 1);
          if (cursorCov > 0) {
            over(180, 83, 9, cursorCov * paperCov);
          }
        }
      }

      const idx = (y * size + x) * 4;
      if (a > 0.001) {
        rgba[idx] = clamp(Math.round(r / a), 0, 255);
        rgba[idx + 1] = clamp(Math.round(g / a), 0, 255);
        rgba[idx + 2] = clamp(Math.round(b / a), 0, 255);
        rgba[idx + 3] = clamp(Math.round(a * 255), 0, 255);
      }
    }
  }

  return rgba;
}

/**
 * Area-averaging box filter downsampler (crisp, alias-free icons at small sizes).
 */
function resizeRgba(src, srcW, srcH, dstW, dstH) {
  if (srcW === dstW && srcH === dstH) return Buffer.from(src);
  const dst = Buffer.alloc(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const y0 = Math.floor(y * scaleY);
    const y1 = Math.min(srcH, Math.max(y0 + 1, Math.ceil((y + 1) * scaleY)));
    for (let x = 0; x < dstW; x++) {
      const x0 = Math.floor(x * scaleX);
      const x1 = Math.min(srcW, Math.max(x0 + 1, Math.ceil((x + 1) * scaleX)));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let count = 0;

      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const idx = (sy * srcW + sx) * 4;
          const a = src[idx + 3];
          // Premultiply RGB by alpha so edges never get dark halos
          rSum += src[idx] * a;
          gSum += src[idx + 1] * a;
          bSum += src[idx + 2] * a;
          aSum += a;
          count++;
        }
      }

      const dstIdx = (y * dstW + x) * 4;
      const avgA = aSum / count;
      if (avgA > 0.5) {
        dst[dstIdx] = Math.min(255, Math.round(rSum / aSum));
        dst[dstIdx + 1] = Math.min(255, Math.round(gSum / aSum));
        dst[dstIdx + 2] = Math.min(255, Math.round(bSum / aSum));
        dst[dstIdx + 3] = Math.min(255, Math.round(avgA));
      } else {
        dst[dstIdx] = 0;
        dst[dstIdx + 1] = 0;
        dst[dstIdx + 2] = 0;
        dst[dstIdx + 3] = 0;
      }
    }
  }
  return dst;
}

/**
 * Pack PNG buffers into a Windows `.ico` container (Vista+ PNG-in-ICO format).
 */
function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size; // 0 represents 256
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // Color palette
    entry[3] = 0; // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

/**
 * Pack PNG buffers into an Apple `.icns` container.
 */
function buildIcns(entries) {
  const chunks = entries.map(({ type, png }) => {
    const chunkHeader = Buffer.alloc(8);
    chunkHeader.write(type, 0, 4, 'ascii');
    chunkHeader.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([chunkHeader, png]);
  });

  const totalSize = 8 + chunks.reduce((sum, c) => sum + c.length, 0);
  const fileHeader = Buffer.alloc(8);
  fileHeader.write('icns', 0, 4, 'ascii');
  fileHeader.writeUInt32BE(totalSize, 4);

  return Buffer.concat([fileHeader, ...chunks]);
}

function generateIcons(options = {}) {
  const buildDir = path.resolve(options.buildDir || path.resolve(__dirname, '../build'));
  const forceRender = Boolean(options.forceRender);
  fs.mkdirSync(buildDir, { recursive: true });

  const srcPngPath = path.join(buildDir, 'icon.png');
  let width;
  let height;
  let rgba;

  if (!forceRender && fs.existsSync(srcPngPath)) {
    ({ width, height, rgba } = decodePng(srcPngPath));
  } else {
    width = 1024;
    height = 1024;
    rgba = renderDefaultIconRgba(1024);
    const pngBuf = encodePng(width, height, rgba);
    fs.writeFileSync(srcPngPath, pngBuf);
    console.log(`[desktop-icons] Synthesized build/icon.png (${(pngBuf.length / 1024).toFixed(1)} KB)`);
  }

  const cache = new Map();
  const getPng = (size) => {
    if (!cache.has(size)) {
      const scaled = resizeRgba(rgba, width, height, size, size);
      cache.set(size, encodePng(size, size, scaled));
    }
    return cache.get(size);
  };

  // Windows multi-resolution .ico
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoBuf = buildIco(icoSizes.map((size) => ({ size, png: getPng(size) })));
  const icoPath = path.join(buildDir, 'icon.ico');
  fs.writeFileSync(icoPath, icoBuf);

  // macOS Apple .icns (modern PNG-based icon types supported on macOS 10.7 -> macOS 15+)
  const icnsSpecs = [
    { type: 'icp4', size: 16 },
    { type: 'icp5', size: 32 },
    { type: 'icp6', size: 64 },
    { type: 'ic07', size: 128 },
    { type: 'ic08', size: 256 },
    { type: 'ic09', size: 512 },
    { type: 'ic10', size: 1024 },
  ];
  const icnsBuf = buildIcns(icnsSpecs.map(({ type, size }) => ({ type, png: getPng(size) })));
  const icnsPath = path.join(buildDir, 'icon.icns');
  fs.writeFileSync(icnsPath, icnsBuf);

  console.log(`[desktop-icons] Generated build/icon.ico (${(icoBuf.length / 1024).toFixed(1)} KB)`);
  console.log(`[desktop-icons] Generated build/icon.icns (${(icnsBuf.length / 1024).toFixed(1)} KB)`);

  return { srcPngPath, icoPath, icnsPath };
}

function generateExtensionIcons(options = {}) {
  const iconsDir = path.resolve(options.iconsDir || path.resolve(__dirname, '../extension/icons'));
  const buildDir = path.resolve(options.buildDir || path.resolve(__dirname, '../build'));
  const forceRender = Boolean(options.forceRender);
  fs.mkdirSync(iconsDir, { recursive: true });

  const srcPngPath = path.join(buildDir, 'icon.png');
  let width;
  let height;
  let rgba;

  if (!forceRender && fs.existsSync(srcPngPath)) {
    ({ width, height, rgba } = decodePng(srcPngPath));
  } else {
    width = 1024;
    height = 1024;
    rgba = renderDefaultIconRgba(1024);
  }

  const sizes = [16, 32, 48, 128];
  const outputs = {};
  for (const size of sizes) {
    const scaled = resizeRgba(rgba, width, height, size, size);
    const pngBuf = encodePng(size, size, scaled);
    const outPath = path.join(iconsDir, `icon${size}.png`);
    fs.writeFileSync(outPath, pngBuf);
    outputs[size] = outPath;
  }

  console.log(`[desktop-icons] Generated extension icons (16/32/48/128px) in ${iconsDir}`);
  return outputs;
}

if (require.main === module) {
  const forceRender = process.argv.includes('--force-render');
  generateIcons({ forceRender });
  if (process.argv.includes('--with-extension')) {
    generateExtensionIcons({ forceRender });
  }
}

module.exports = {
  generateIcons,
  generateExtensionIcons,
  renderDefaultIconRgba,
  resizeRgba,
  encodePng,
  buildIco,
  buildIcns,
};

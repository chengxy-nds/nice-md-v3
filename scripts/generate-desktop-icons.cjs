/**
 * Pure-Node Desktop Icon Packager
 *
 * Reads `build/icon.png` (1024x1024 RGBA PNG) and generates:
 *   - `build/icon.ico`  (Windows multi-size icon: 16, 32, 48, 64, 128, 256 px)
 *   - `build/icon.icns` (macOS Apple ICNS: 16, 32, 64, 128, 256, 512, 1024 px)
 *
 * Zero external native image dependencies — works identically on macOS,
 * Windows, and Linux CI runners.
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

function generateIcons() {
  const buildDir = path.resolve(__dirname, '../build');
  const srcPngPath = path.join(buildDir, 'icon.png');
  if (!fs.existsSync(srcPngPath)) {
    throw new Error(`Missing source icon PNG at ${srcPngPath}`);
  }

  const { width, height, rgba } = decodePng(srcPngPath);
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
}

if (require.main === module) {
  generateIcons();
}

module.exports = { generateIcons, buildIco, buildIcns };

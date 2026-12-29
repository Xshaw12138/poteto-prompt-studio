import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');
const PNG_SIZE = 512;
const ICO_SIZE = 256;

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function blend(dst, r, g, b, a) {
  const srcA = a;
  const dstA = dst.a;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (r * srcA + dst.r * dstA * (1 - srcA)) / outA,
    g: (g * srcA + dst.g * dstA * (1 - srcA)) / outA,
    b: (b * srcA + dst.b * dstA * (1 - srcA)) / outA,
    a: outA,
  };
}

function renderBrandIcon(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const outerHalf = size * 0.44;
  const outerRadius = size * 0.12;
  const innerHalf = size * 0.22;
  const innerRadius = size * 0.04;
  const stroke = size * 0.045;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter byte: None
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Subtle vertical gradient matching terracotta #B4532A -> #9E4622
      const t = y / size;
      const bgR = 186 - t * 24;
      const bgG = 92 - t * 20;
      const bgB = 48 - t * 14;

      let col = { r: 0, g: 0, b: 0, a: 0 };

      // Outer rounded square with 1.5px antialiasing
      const dOuter = sdRoundedBox(px, py, cx, cy, outerHalf, outerHalf, outerRadius);
      const outerAlpha = Math.max(0, Math.min(1, 0.5 - dOuter));
      if (outerAlpha > 0) {
        col = blend(col, bgR, bgG, bgB, outerAlpha);
      }

      // Crisp white inner square stroke (matching .brand-mark::after)
      const dInner = sdRoundedBox(px, py, cx, cy, innerHalf, innerHalf, innerRadius);
      const ringDist = Math.abs(dInner) - stroke;
      const ringAlpha = Math.max(0, Math.min(1, 0.5 - ringDist));
      if (ringAlpha > 0 && outerAlpha > 0) {
        col = blend(col, 250, 249, 245, ringAlpha * outerAlpha);
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = Math.round(col.r);
      raw[idx + 1] = Math.round(col.g);
      raw[idx + 2] = Math.round(col.b);
      raw[idx + 3] = Math.round(col.a * 255);
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function pngToIco(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(1, 4); // count: 1 image

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size; // width (0 means 256)
  entry[1] = size >= 256 ? 0 : size; // height
  entry[2] = 0; // palette count
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8); // bytes in resource
  entry.writeUInt32LE(6 + 16, 12); // offset

  return Buffer.concat([header, entry, pngBuf]);
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });
const png = renderBrandIcon(PNG_SIZE);
const ico = pngToIco(renderBrandIcon(ICO_SIZE), ICO_SIZE);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), png);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), ico);
console.log(`Generated icon.png (${PNG_SIZE}x${PNG_SIZE}, ${png.length} bytes) and icon.ico (${ICO_SIZE}x${ICO_SIZE}, ${ico.length} bytes)`);

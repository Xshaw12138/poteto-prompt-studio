import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(REPO_ROOT, 'extension');
const ENGINE_SRC = path.join(REPO_ROOT, 'app', 'engine');
const KB_SRC = path.join(REPO_ROOT, 'knowledge-base', 'structured');
const APP_PKG_PATH = path.join(REPO_ROOT, 'app', 'package.json');

const CHECK_ONLY = process.argv.includes('--check');
const ICON_SIZES = [16, 32, 48, 128];
const ENGINE_FILES = ['offline-engine.mjs', 'anti-slop-linter.mjs'];

function removePath(target) {
  if (!fs.existsSync(target)) return;
  const st = fs.lstatSync(target);
  if (st.isDirectory() && !st.isSymbolicLink()) {
    for (const entry of fs.readdirSync(target)) {
      removePath(path.join(target, entry));
    }
    fs.rmdirSync(target);
  } else {
    fs.unlinkSync(target);
  }
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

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
  const stroke = Math.max(size * 0.045, size <= 16 ? 0.85 : 1.0);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const t = y / size;
      const bgR = 186 - t * 24;
      const bgG = 92 - t * 20;
      const bgB = 48 - t * 14;

      let col = { r: 0, g: 0, b: 0, a: 0 };
      const dOuter = sdRoundedBox(px, py, cx, cy, outerHalf, outerHalf, outerRadius);
      const outerAlpha = Math.max(0, Math.min(1, 0.5 - dOuter));
      if (outerAlpha > 0) col = blend(col, bgR, bgG, bgB, outerAlpha);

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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function buildKbBundle() {
  const operators = readJson(path.join(KB_SRC, 'operators.json'));
  const patterns = readJson(path.join(KB_SRC, 'patterns.json'));
  const principles = readJson(path.join(KB_SRC, 'principles.json'));
  const vocabulary = readJson(path.join(KB_SRC, 'vocabulary.json'));
  const antiSlop = readJson(path.join(KB_SRC, 'anti_slop_rules.json'));
  return {
    operators,
    patterns,
    principles,
    vocabulary,
    antiSlop,
    userKb: { terms: [], patterns: [], bannedZh: [], bannedEn: [] },
    stats: {
      operators: operators.length,
      patterns: patterns.length,
      pstackPrinciples: (principles.pstack_principles || []).length,
      laurenPotetoRules: (principles.lauren_poteto_rules || []).length,
      vocabulary: vocabulary.length,
      bannedWordsEn: (antiSlop.banned_words_en || []).length,
      bannedWordsZh: (antiSlop.banned_words_zh || []).length,
      regexRules: (antiSlop.banned_phrases_regex || []).length,
      customTerms: 0,
      customPatterns: 0,
      customBanned: 0,
      pstackVersion: principles.pstack_version || '0.15.51',
    },
  };
}

function normalizeEol(buf) {
  return buf.toString('utf8').replace(/\r\n/g, '\n');
}

const pkg = readJson(APP_PKG_PATH);
const targetVersion = String(pkg.version || '1.0.0');
const expectedKbText = `${JSON.stringify(buildKbBundle())}\n`;
const manifestPath = path.join(EXT_DIR, 'manifest.json');

if (CHECK_ONLY) {
  const issues = [];
  if (!fs.existsSync(manifestPath)) {
    issues.push('Missing extension/manifest.json');
  } else {
    const manifest = readJson(manifestPath);
    if (manifest.manifest_version !== 3) issues.push('manifest_version must be 3');
    if (manifest.version !== targetVersion) {
      issues.push(`extension/manifest.json version (${manifest.version}) != app/package.json (${targetVersion})`);
    }
  }

  for (const file of ENGINE_FILES) {
    const src = path.join(ENGINE_SRC, file);
    const dst = path.join(EXT_DIR, 'engine', file);
    if (!fs.existsSync(dst)) {
      issues.push(`Missing extension/engine/${file}`);
    } else if (normalizeEol(fs.readFileSync(src)) !== normalizeEol(fs.readFileSync(dst))) {
      issues.push(`Out-of-sync extension/engine/${file}`);
    }
  }

  const kbDst = path.join(EXT_DIR, 'data', 'kb.json');
  if (!fs.existsSync(kbDst)) {
    issues.push('Missing extension/data/kb.json');
  } else if (normalizeEol(fs.readFileSync(kbDst)) !== expectedKbText) {
    issues.push('Out-of-sync extension/data/kb.json');
  }

  for (const size of ICON_SIZES) {
    const iconDst = path.join(EXT_DIR, 'icons', `icon-${size}.png`);
    if (!fs.existsSync(iconDst)) {
      issues.push(`Missing extension/icons/icon-${size}.png`);
    } else {
      const buf = fs.readFileSync(iconDst);
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : 0;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : 0;
      if (w !== size || h !== size) {
        issues.push(`extension/icons/icon-${size}.png has size ${w}x${h}, expected ${size}x${size}`);
      }
    }
  }

  for (const file of ['background.js', 'content.js', 'popup.html', 'popup.css', 'popup.js']) {
    if (!fs.existsSync(path.join(EXT_DIR, file))) {
      issues.push(`Missing extension/${file}`);
    }
  }

  if (issues.length > 0) {
    console.error(`Extension check FAILED:\n- ${issues.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Extension check PASSED (v${targetVersion}, synced engine/KB/icons).`);
  process.exit(0);
}

// Sync engine, data, icons, and manifest version
const engineOut = path.join(EXT_DIR, 'engine');
const dataOut = path.join(EXT_DIR, 'data');
const iconsOut = path.join(EXT_DIR, 'icons');

removePath(engineOut);
removePath(dataOut);
removePath(iconsOut);
fs.mkdirSync(engineOut, { recursive: true });
fs.mkdirSync(dataOut, { recursive: true });
fs.mkdirSync(iconsOut, { recursive: true });

for (const file of ENGINE_FILES) {
  const srcText = normalizeEol(fs.readFileSync(path.join(ENGINE_SRC, file)));
  fs.writeFileSync(path.join(engineOut, file), srcText, 'utf8');
}

fs.writeFileSync(path.join(dataOut, 'kb.json'), expectedKbText, 'utf8');

for (const size of ICON_SIZES) {
  const png = renderBrandIcon(size);
  fs.writeFileSync(path.join(iconsOut, `icon-${size}.png`), png);
}

if (fs.existsSync(manifestPath)) {
  const manifest = readJson(manifestPath);
  if (manifest.version !== targetVersion) {
    manifest.version = targetVersion;
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }
}

console.log(`Built extension assets (v${targetVersion}): ${ENGINE_FILES.length} engine modules, kb.json, ${ICON_SIZES.length} icons.`);

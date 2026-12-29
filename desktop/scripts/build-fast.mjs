import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import asar from '@electron/asar';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(DESKTOP_DIR, 'dist');
const KB_SRC = path.resolve(DESKTOP_DIR, '../knowledge-base/structured');
const MANIFEST_SRC = path.resolve(DESKTOP_DIR, '../sources/manifest.json');
const PRESETS_SRC = path.resolve(DESKTOP_DIR, '../docs/presets');

function parseArgs(argv) {
  const opts = { tag: 'v6', portable: false, clean: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tag' && argv[i + 1]) {
      opts.tag = String(argv[++i]).trim();
    } else if (a === '--portable') {
      opts.portable = true;
    } else if (a === '--clean') {
      opts.clean = true;
    }
  }
  return opts;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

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

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function findBaseRuntime(distDir, targetFastName) {
  if (!fs.existsSync(distDir)) return null;
  const entries = fs.readdirSync(distDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  const candidates = entries
    .map((e) => e.name)
    .filter((name) => name !== targetFastName && (name === 'win-unpacked' || /^Poteto-Prompt-Studio-.*-fast$/.test(name)))
    .map((name) => {
      const full = path.join(distDir, name);
      const exe = path.join(full, 'Poteto Prompt Studio.exe');
      const mtime = fs.existsSync(exe) ? fs.statSync(exe).mtimeMs : 0;
      return { name, full, exe, mtime };
    })
    .filter((c) => c.mtime > 0)
    .sort((a, b) => b.mtime - a.mtime);
  return candidates[0] || null;
}

function verifyAsarMatch(asarPath, asarInnerPath, srcPath) {
  const winInner = asarInnerPath.replace(/\//g, '\\');
  const packed = asar.extractFile(asarPath, winInner);
  const src = fs.readFileSync(srcPath);
  const packedHash = sha256(packed);
  const srcHash = sha256(src);
  if (packedHash !== srcHash) {
    throw new Error(`ASAR mismatch for ${asarInnerPath}: packed=${packedHash} src=${srcHash}`);
  }
  console.log(`  [OK] verified ${asarInnerPath} SHA256=${srcHash.slice(0, 16)}...`);
}

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSizeBytes(p);
    else if (entry.isFile()) total += fs.statSync(p).size;
  }
  return total;
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function runAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, opts);
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

async function waitForFileUnlocked(filePath, retries = 10, delayMs = 150) {
  await new Promise((r) => setTimeout(r, 400));
  for (let i = 0; i < retries; i++) {
    try {
      const fd = fs.openSync(filePath, 'r+');
      fs.closeSync(fd);
      return true;
    } catch (err) {
      if ((err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') && i < retries - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  return false;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(DESKTOP_DIR, 'package.json'), 'utf8'));
  const version = pkg.version || '1.0.0';
  const fastName = `Poteto-Prompt-Studio-${opts.tag}-fast`;
  const fastDir = path.join(DIST_DIR, fastName);
  const portableName = `Poteto-Prompt-Studio-${version}-${opts.tag}-portable.exe`;
  const portableDst = path.join(DIST_DIR, portableName);

  console.log(`Building Poteto Prompt Studio ${opts.tag} (portable=${opts.portable}, clean=${opts.clean})`);

  // 1. Prepare clean app-bundle
  execFileSync(process.execPath, [path.join(__dirname, 'prepare-bundle.mjs')], { stdio: 'inherit', cwd: DESKTOP_DIR });

  // 2. Locate base Electron unpacked runtime
  const base = findBaseRuntime(DIST_DIR, fastName);
  if (!base) {
    throw new Error(`No existing unpacked runtime found in ${DIST_DIR}. Run full electron-builder --win once first.`);
  }
  console.log(`Using base runtime: ${base.name}`);

  // 3. Stage clean folder for app.asar packing
  const stageDir = path.join(DESKTOP_DIR, '.asar-stage');
  removePath(stageDir);
  fs.mkdirSync(stageDir, { recursive: true });

  fs.copyFileSync(path.join(DESKTOP_DIR, 'main.mjs'), path.join(stageDir, 'main.mjs'));
  fs.copyFileSync(path.join(DESKTOP_DIR, 'preload.cjs'), path.join(stageDir, 'preload.cjs'));
  fs.writeFileSync(
    path.join(stageDir, 'package.json'),
    JSON.stringify(
      {
        name: pkg.name,
        version: pkg.version,
        productName: pkg.productName,
        description: pkg.description,
        author: pkg.author,
        type: pkg.type,
        main: pkg.main,
      },
      null,
      2
    ),
    'utf8'
  );
  copyDir(path.join(DESKTOP_DIR, 'assets'), path.join(stageDir, 'assets'));
  copyDir(path.join(DESKTOP_DIR, 'app-bundle'), path.join(stageDir, 'app-bundle'));

  // 4. Copy base runtime -> fastDir
  removePath(fastDir);
  copyDir(base.full, fastDir);

  // 5. Pack resources/app.asar
  const asarOut = path.join(fastDir, 'resources', 'app.asar');
  await asar.createPackage(stageDir, asarOut);
  removePath(stageDir);

  // 6. Refresh extraResources (knowledge-base, sources manifest & presets)
  const kbDst = path.join(fastDir, 'resources', 'knowledge-base', 'structured');
  removePath(kbDst);
  copyDir(KB_SRC, kbDst);
  const manifestDst = path.join(fastDir, 'resources', 'sources', 'manifest.json');
  fs.mkdirSync(path.dirname(manifestDst), { recursive: true });
  if (fs.existsSync(MANIFEST_SRC)) fs.copyFileSync(MANIFEST_SRC, manifestDst);
  const presetsDst = path.join(fastDir, 'resources', 'presets');
  removePath(presetsDst);
  if (fs.existsSync(PRESETS_SRC)) copyDir(PRESETS_SRC, presetsDst);

  // 7. Verify SHA256 inside packed asar
  console.log('Verifying packed app.asar contents...');
  verifyAsarMatch(asarOut, 'app-bundle/public/styles.css', path.resolve(DESKTOP_DIR, '../app/public/styles.css'));
  verifyAsarMatch(asarOut, 'app-bundle/server.mjs', path.resolve(DESKTOP_DIR, '../app/server.mjs'));
  verifyAsarMatch(asarOut, 'main.mjs', path.join(DESKTOP_DIR, 'main.mjs'));
  verifyAsarMatch(asarOut, 'preload.cjs', path.join(DESKTOP_DIR, 'preload.cjs'));
  asar.uncacheAll();
  await waitForFileUnlocked(asarOut);
  console.log(`Fast unpacked build ready: ${path.join(fastDir, 'Poteto Prompt Studio.exe')}`);

  // 8. Optional portable single-file build via --prepackaged
  if (opts.portable) {
    for (const f of fs.readdirSync(DIST_DIR)) {
      if (f.endsWith('.nsis.7z')) {
        removePath(path.join(DIST_DIR, f));
      }
    }
    const defaultPortable = path.join(DIST_DIR, `Poteto-Prompt-Studio-${version}-portable.exe`);
    removePath(defaultPortable);
    removePath(portableDst);
    if (fs.readdirSync(DIST_DIR).some((f) => f.endsWith('.nsis.7z'))) {
      throw new Error('Failed to remove stale .nsis.7z archive before portable packaging.');
    }

    console.log('Packaging single-file portable executable via electron-builder --prepackaged...');
    const ebCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const exitCode = await runAsync(
      ebCmd,
      ['electron-builder', '--win', 'portable', '--prepackaged', fastDir],
      { cwd: DESKTOP_DIR, stdio: 'inherit', shell: process.platform === 'win32' }
    );
    if (exitCode !== 0) {
      throw new Error(`electron-builder exited with code ${exitCode}`);
    }
    if (!fs.existsSync(defaultPortable)) {
      throw new Error(`Expected portable artifact missing: ${defaultPortable}`);
    }
    fs.renameSync(defaultPortable, portableDst);
    const pBuf = fs.readFileSync(portableDst);
    console.log(`Portable build ready: ${portableDst}`);
    console.log(`  Size:   ${formatMB(pBuf.length)} (${pBuf.length} bytes)`);
    console.log(`  SHA256: ${sha256(pBuf)}`);
  }

  // 9. Optional cleanup of legacy dist artifacts
  if (opts.clean) {
    const keep = new Set([fastName, portableName]);
    const before = dirSizeBytes(DIST_DIR);
    const skipped = [];
    for (const entry of fs.readdirSync(DIST_DIR, { withFileTypes: true })) {
      if (keep.has(entry.name)) continue;
      const target = path.join(DIST_DIR, entry.name);
      try {
        removePath(target);
        if (fs.existsSync(target)) {
          skipped.push(`${entry.name} (still exists)`);
        } else {
          console.log(`  [DEL] ${entry.name}`);
        }
      } catch (err) {
        skipped.push(`${entry.name} (${err.code || err.message})`);
      }
    }
    const after = dirSizeBytes(DIST_DIR);
    console.log(`Cleanup summary: ${formatMB(before)} -> ${formatMB(after)} (freed ${formatMB(before - after)})`);
    if (skipped.length > 0) {
      console.log(`Skipped locked/busy items: ${skipped.join('; ')}`);
    }
  }
}

main().catch((err) => {
  console.error('build-fast failed:', err);
  process.exit(1);
});

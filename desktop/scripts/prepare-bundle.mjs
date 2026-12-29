import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_SRC = path.resolve(__dirname, '../../app');
const BUNDLE_DST = path.resolve(__dirname, '../app-bundle');

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      count += copyRecursive(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
      count++;
    }
  }
  return count;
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

removePath(BUNDLE_DST);
fs.mkdirSync(BUNDLE_DST, { recursive: true });

let total = 0;
for (const file of ['server.mjs', 'package.json']) {
  const srcFile = path.join(APP_SRC, file);
  if (fs.existsSync(srcFile)) {
    fs.copyFileSync(srcFile, path.join(BUNDLE_DST, file));
    total++;
  }
}
for (const dir of ['engine', 'public']) {
  total += copyRecursive(path.join(APP_SRC, dir), path.join(BUNDLE_DST, dir));
}

console.log(`Prepared desktop/app-bundle with ${total} files (tests excluded).`);

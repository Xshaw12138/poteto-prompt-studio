import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');

const THRESHOLDS = {
  maxBackdropFilterRules: 6,
  minTokenVars: 250,
};

function extractCssBlocksWithoutTokens(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const lines = noComments.split('\n');
  let depth = 0;
  let inTokenBlock = false;
  let tokenBlockStartDepth = 0;
  let tokenVarCount = 0;
  const tokenLines = new Set();

  const tokenHeaderRe = /(?:^|,|\s)(?::root|\[data-theme\s*=\s*["']?dark["']?\])\s*\{/;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inTokenBlock && tokenHeaderRe.test(line)) {
      inTokenBlock = true;
      tokenBlockStartDepth = depth;
    }
    if (inTokenBlock) {
      tokenLines.add(i + 1);
      const varMatches = line.match(/--[a-zA-Z0-9_-]+\s*:/g);
      if (varMatches) tokenVarCount += varMatches.length;
    }
    for (const ch of line) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth = Math.max(0, depth - 1);
        if (inTokenBlock && depth === tokenBlockStartDepth) {
          inTokenBlock = false;
        }
      }
    }
  }

  return { lines, tokenLines, tokenVarCount, noComments };
}

function auditCss(cssPath) {
  const raw = fs.readFileSync(cssPath, 'utf8');
  const { lines, tokenLines, tokenVarCount, noComments } = extractCssBlocksWithoutTokens(raw.replace(/\r\n/g, '\n'));

  const hexHits = [];
  const fnColorHits = [];
  const unitHits = [];
  const zIndexLiteralHits = [];
  const backdropRules = [];

  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(noComments)) !== null) {
    const sel = m[1].trim().replace(/\s+/g, ' ');
    const body = m[2];
    if (/(?:^|;|\s)backdrop-filter\s*:/i.test(body) && !/backdrop-filter\s*:\s*none\b/i.test(body)) {
      backdropRules.push(sel);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = lines[i];
    if (tokenLines.has(lineNo)) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^\s*@media\b/.test(line)) continue;

    const hexMatches = line.match(/#[0-9a-fA-F]{3,8}\b/g);
    if (hexMatches) {
      const colonIdx = line.indexOf(':');
      if (colonIdx !== -1 && !/^\s*@/.test(line) && !/\{$/.test(trimmed)) {
        const val = line.slice(colonIdx + 1);
        const vh = val.match(/#[0-9a-fA-F]{3,8}\b/g);
        if (vh) hexHits.push({ line: lineNo, values: vh, text: trimmed });
      }
    }

    const fnMatches = line.match(/\b(?:rgba?|hsla?)\s*\([^)]*\)/gi);
    if (fnMatches) {
      fnColorHits.push({ line: lineNo, values: fnMatches, text: trimmed });
    }

    if (
      (trimmed.includes(':') &&
        !trimmed.endsWith('{') &&
        !/^[a-zA-Z0-9._\-\s,>+~:*()[\]="'#]+:/.test(trimmed.split('{')[0].trim())) ||
      /^\s*[a-z-]+\s*:/.test(line)
    ) {
      const declPart = line.includes('{') ? line.slice(line.indexOf('{') + 1) : line;
      const decls = declPart.replace(/}.*$/, '').split(';');
      for (const d of decls) {
        const cIdx = d.indexOf(':');
        if (cIdx === -1) continue;
        const prop = d.slice(0, cIdx).trim().toLowerCase();
        const val = d.slice(cIdx + 1).trim();
        if (!prop || prop.startsWith('--')) continue;
        if (!/^[a-z-]+$/.test(prop)) continue;

        const unitMatches = val.match(/(?<![a-zA-Z0-9_-])-?(?:\d+\.\d+|\d+)(?:px|rem|em|vw|vh|ms|s|deg)\b/gi);
        if (unitMatches) {
          unitHits.push({ line: lineNo, prop, values: unitMatches, text: d.trim() });
        }

        if (prop === 'z-index' && /^-?\d+$/.test(val)) {
          zIndexLiteralHits.push({ line: lineNo, prop, val, text: d.trim() });
        }
      }
    }
  }

  return {
    tokenVarCount,
    hardcodedHexCount: hexHits.reduce((a, b) => a + b.values.length, 0),
    hardcodedHexHits: hexHits,
    hardcodedFnColorCount: fnColorHits.reduce((a, b) => a + b.values.length, 0),
    hardcodedFnColorHits: fnColorHits,
    hardcodedUnitCount: unitHits.reduce((a, b) => a + b.values.length, 0),
    hardcodedUnitHits: unitHits,
    zIndexLiteralCount: zIndexLiteralHits.length,
    zIndexLiteralHits,
    backdropFilterRuleCount: backdropRules.length,
    backdropFilterSelectors: backdropRules,
  };
}

function auditHtmlAndJs(dir) {
  const inlineStyleHits = [];
  const files = ['index.html'];
  const jsDir = path.join(dir, 'js');
  if (fs.existsSync(jsDir)) {
    for (const f of fs.readdirSync(jsDir).filter((x) => x.endsWith('.js')).sort()) {
      files.push(`js/${f}`);
    }
  }

  for (const rel of files) {
    const content = fs.readFileSync(path.join(dir, rel), 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/\bstyle\s*=\s*["']/.test(line)) {
        inlineStyleHits.push({ file: rel, line: idx + 1, text: line.trim().slice(0, 140) });
      }
    });
  }

  return {
    inlineStyleCount: inlineStyleHits.length,
    inlineStyleHits,
  };
}

const css = auditCss(path.join(PUBLIC_DIR, 'styles.css'));
const markup = auditHtmlAndJs(PUBLIC_DIR);

const failures = [];
if (css.hardcodedHexCount !== 0) {
  failures.push(`hardcodedHexCount=${css.hardcodedHexCount} (expected 0)\n${css.hardcodedHexHits.map((h) => `  L${h.line}: ${h.text}`).join('\n')}`);
}
if (css.hardcodedFnColorCount !== 0) {
  failures.push(`hardcodedFnColorCount=${css.hardcodedFnColorCount} (expected 0)\n${css.hardcodedFnColorHits.map((h) => `  L${h.line}: ${h.text}`).join('\n')}`);
}
if (css.hardcodedUnitCount !== 0) {
  failures.push(`hardcodedUnitCount=${css.hardcodedUnitCount} (expected 0)\n${css.hardcodedUnitHits.slice(0, 20).map((h) => `  L${h.line}: ${h.text}`).join('\n')}`);
}
if (css.zIndexLiteralCount !== 0) {
  failures.push(`zIndexLiteralCount=${css.zIndexLiteralCount} (expected 0)\n${css.zIndexLiteralHits.map((h) => `  L${h.line}: ${h.text}`).join('\n')}`);
}
if (markup.inlineStyleCount !== 0) {
  failures.push(`inlineStyleCount=${markup.inlineStyleCount} (expected 0)\n${markup.inlineStyleHits.map((h) => `  ${h.file}:${h.line}: ${h.text}`).join('\n')}`);
}
if (css.backdropFilterRuleCount > THRESHOLDS.maxBackdropFilterRules) {
  failures.push(`backdropFilterRuleCount=${css.backdropFilterRuleCount} (max ${THRESHOLDS.maxBackdropFilterRules}): ${css.backdropFilterSelectors.join(', ')}`);
}
if (css.tokenVarCount < THRESHOLDS.minTokenVars) {
  failures.push(`tokenVarCount=${css.tokenVarCount} (min ${THRESHOLDS.minTokenVars})`);
}

if (failures.length > 0) {
  console.error(`CSS audit FAILED (${failures.length} check(s)):\n${failures.join('\n')}`);
  process.exit(1);
}

console.log(
  `CSS audit PASSED: ${css.tokenVarCount} tokens, 0 hardcoded colors/units/z-index/inline styles, ${css.backdropFilterRuleCount} backdrop-filter rules.`
);

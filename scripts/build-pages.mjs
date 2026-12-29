import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PUBLIC_SRC = path.join(REPO_ROOT, 'app', 'public');
const ENGINE_SRC = path.join(REPO_ROOT, 'app', 'engine');
const KB_SRC = path.join(REPO_ROOT, 'knowledge-base', 'structured');
const MANIFEST_SRC = path.join(REPO_ROOT, 'sources', 'manifest.json');
const PRESETS_SRC = path.join(REPO_ROOT, 'docs', 'presets');
const APP_PKG_PATH = path.join(REPO_ROOT, 'app', 'package.json');

const outArg = process.argv[2];
const OUT_DIR = outArg ? path.resolve(outArg) : path.join(REPO_ROOT, 'dist-pages');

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

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function buildDemoEntrySource() {
  return `import { transformOffline, refineOffline } from './engine/offline-engine.mjs';
import { lintAntiSlop, autoCleanSlop } from './engine/anti-slop-linter.mjs';
import { checkLatestRelease, REPO_URL, RELEASES_URL, ISSUES_URL, DEMO_URL } from './engine/update-checker.mjs';

const STORAGE_DEMO_USER_KB = 'poteto_demo_user_kb_v1';
const MAX_CUSTOM_ITEMS = 200;

function emptyUserKb() {
  return { terms: [], patterns: [], bannedZh: [], bannedEn: [] };
}

function normalizeUserKb(raw) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    terms: arr(safe.terms),
    patterns: arr(safe.patterns),
    bannedZh: arr(safe.bannedZh).map((s) => String(s || '').trim()).filter(Boolean),
    bannedEn: arr(safe.bannedEn).map((s) => String(s || '').trim()).filter(Boolean),
  };
}

function loadUserKb() {
  try {
    return normalizeUserKb(JSON.parse(localStorage.getItem(STORAGE_DEMO_USER_KB) || 'null'));
  } catch {
    return emptyUserKb();
  }
}

function saveUserKb(kb) {
  try {
    localStorage.setItem(STORAGE_DEMO_USER_KB, JSON.stringify(kb));
  } catch {}
}

function mergeUniqueStrings(base, extra) {
  const seen = new Set(base.map((s) => String(s).toLowerCase()));
  const out = [...base];
  for (const item of extra) {
    const str = String(item || '').trim();
    if (!str || seen.has(str.toLowerCase())) continue;
    seen.add(str.toLowerCase());
    out.push(str);
  }
  return out;
}

function makeId(prefix) {
  return prefix + '-' + Math.random().toString(36).slice(2, 10);
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function buildKnowledgeView(bundle) {
  const userKb = loadUserKb();
  const patterns = userKb.patterns.length ? [...userKb.patterns, ...bundle.patterns] : bundle.patterns;
  const vocabulary = userKb.terms.length ? [...userKb.terms, ...bundle.vocabulary] : bundle.vocabulary;
  const antiSlop = {
    ...bundle.antiSlop,
    banned_words_zh: userKb.bannedZh.length
      ? mergeUniqueStrings(bundle.antiSlop.banned_words_zh || [], userKb.bannedZh)
      : bundle.antiSlop.banned_words_zh,
    banned_words_en: userKb.bannedEn.length
      ? mergeUniqueStrings(bundle.antiSlop.banned_words_en || [], userKb.bannedEn)
      : bundle.antiSlop.banned_words_en,
  };
  const stats = {
    operators: bundle.operators.length,
    patterns: patterns.length,
    pstackPrinciples: bundle.principles.pstack_principles.length,
    laurenPotetoRules: bundle.principles.lauren_poteto_rules.length,
    vocabulary: vocabulary.length,
    bannedWordsEn: antiSlop.banned_words_en.length,
    bannedWordsZh: antiSlop.banned_words_zh.length,
    regexRules: antiSlop.banned_phrases_regex.length,
    customTerms: userKb.terms.length,
    customPatterns: userKb.patterns.length,
    customBanned: userKb.bannedZh.length + userKb.bannedEn.length,
    pstackVersion: bundle.principles.pstack_version || '0.15.51',
    manifestSummary: bundle.manifestSummary || null,
  };
  return {
    ok: true,
    operators: bundle.operators,
    patterns,
    principles: bundle.principles,
    vocabulary,
    antiSlop,
    userKb,
    clientAccess: { isLocal: true, lanReadOnlyKb: false, canEditCustomKb: true },
    stats,
  };
}

function mutateUserKb(bundle, action, item = {}) {
  const current = loadUserKb();
  const payload = item && typeof item === 'object' ? item : {};
  let importedCounts = null;

  if (action === 'add_term') {
    const term = String(payload.term || '').trim();
    const definition = String(payload.definition || '').trim();
    if (!term || !definition) throw new Error('Term and definition are required');
    if (current.terms.length >= MAX_CUSTOM_ITEMS) throw new Error('Limit reached');
    if (current.terms.some((t) => t.term.toLowerCase() === term.toLowerCase())) throw new Error('Term already exists');
    current.terms.unshift({
      id: makeId('ut'),
      term: term.slice(0, 80),
      zh: String(payload.zh || '').trim().slice(0, 80),
      domain: String(payload.domain || 'agent_meta').trim().slice(0, 40),
      definition: definition.slice(0, 400),
      prompt_effect: String(payload.prompt_effect || 'Improves precision over vague adjectives').trim().slice(0, 240),
      usage_example: String(payload.usage_example || '').trim().slice(0, 300),
      source: 'Custom',
      isCustom: true,
    });
  } else if (action === 'delete_term') {
    current.terms = current.terms.filter((t) => t.id !== String(payload.id || ''));
  } else if (action === 'add_pattern') {
    const title = String(payload.title || '').trim();
    const proZh = String(payload.pro_prompt_zh || '').trim();
    if (!title || !proZh) throw new Error('Title and prompt text are required');
    if (current.patterns.length >= MAX_CUSTOM_ITEMS) throw new Error('Limit reached');
    current.patterns.unshift({
      id: 'C' + String(Date.now()).slice(-4),
      title: title.slice(0, 100),
      category: String(payload.category || 'intent_alignment').trim().slice(0, 40),
      raw_prompt_example: String(payload.raw_prompt_example || title).trim().slice(0, 600),
      pro_prompt_zh: proZh.slice(0, 3000),
      pro_prompt_en: String(payload.pro_prompt_en || proZh).trim().slice(0, 3000),
      operators_applied: ['custom'],
      guardrails: [],
      isCustom: true,
    });
  } else if (action === 'delete_pattern') {
    current.patterns = current.patterns.filter((p) => p.id !== String(payload.id || ''));
  } else if (action === 'add_banned') {
    const word = String(payload.word || '').trim().slice(0, 80);
    if (!word) throw new Error('Banned phrase required');
    const bucket = payload.lang === 'en' ? 'bannedEn' : 'bannedZh';
    if (!current[bucket].some((w) => w.toLowerCase() === word.toLowerCase())) {
      current[bucket].unshift(word);
    }
  } else if (action === 'delete_banned') {
    const word = String(payload.word || '').trim().toLowerCase();
    const bucket = payload.lang === 'en' ? 'bannedEn' : 'bannedZh';
    current[bucket] = current[bucket].filter((w) => w.toLowerCase() !== word);
  } else if (action === 'import_bulk') {
    const incoming = normalizeUserKb(payload.customKb || payload);
    const next = payload.mode === 'replace' ? emptyUserKb() : current;
    let terms = 0;
    let patterns = 0;
    let banned = 0;
    const tSeen = new Set(next.terms.map((t) => String(t.term || '').toLowerCase()));
    for (const raw of incoming.terms) {
      if (!raw?.term || !raw?.definition || next.terms.length >= MAX_CUSTOM_ITEMS) continue;
      const k = String(raw.term).trim().toLowerCase();
      if (tSeen.has(k)) continue;
      tSeen.add(k);
      next.terms.push({ ...raw, id: String(raw.id || makeId('ut')), isCustom: true, source: raw.source || 'Custom' });
      terms++;
    }
    const pSeen = new Set(next.patterns.map((p) => String(p.id || '')));
    const pKeySeen = new Set(next.patterns.map((p) => String(p.title || '') + '::' + String(p.pro_prompt_zh || '')));
    for (const raw of incoming.patterns) {
      if (!raw?.title || !raw?.pro_prompt_zh || next.patterns.length >= MAX_CUSTOM_ITEMS) continue;
      const key = String(raw.title) + '::' + String(raw.pro_prompt_zh);
      if ((raw.id && pSeen.has(String(raw.id))) || pKeySeen.has(key)) continue;
      const id = String(raw.id || 'C' + Math.random().toString(36).slice(2, 6).toUpperCase());
      pSeen.add(id);
      pKeySeen.add(key);
      next.patterns.push({ ...raw, id, isCustom: true });
      patterns++;
    }
    const zhSeen = new Set(next.bannedZh.map((w) => w.toLowerCase()));
    for (const w of incoming.bannedZh) {
      if (!w || zhSeen.has(w.toLowerCase()) || next.bannedZh.length >= MAX_CUSTOM_ITEMS) continue;
      zhSeen.add(w.toLowerCase());
      next.bannedZh.push(w);
      banned++;
    }
    const enSeen = new Set(next.bannedEn.map((w) => w.toLowerCase()));
    for (const w of incoming.bannedEn) {
      if (!w || enSeen.has(w.toLowerCase()) || next.bannedEn.length >= MAX_CUSTOM_ITEMS) continue;
      enSeen.add(w.toLowerCase());
      next.bannedEn.push(w);
      banned++;
    }
    saveUserKb(next);
    importedCounts = { terms, patterns, banned };
    return { ok: true, customKb: next, stats: buildKnowledgeView(bundle).stats, importedCounts };
  } else {
    throw new Error('Unsupported action: ' + action);
  }

  saveUserKb(current);
  return { ok: true, customKb: current, stats: buildKnowledgeView(bundle).stats, importedCounts };
}

async function bootDemo() {
  window.__POTETO_STATIC_DEMO__ = true;
  const nativeFetch = window.fetch.bind(window);
  const bundleRes = await nativeFetch('./data/bundle.json');
  const bundle = await bundleRes.json();

  const llmUnavailableMsg =
    'Live Demo runs offline in your browser only. For LLM API relay, download the Windows portable app or run "npm start" locally.';

  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : input?.url || '';
    const parsed = new URL(rawUrl, window.location.href);
    const pathname = parsed.pathname;

    if (!pathname.startsWith('/api/')) {
      return nativeFetch(input, init);
    }

    const method = String(init.method || 'GET').toUpperCase();
    let body = {};
    if (init.body && typeof init.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = {};
      }
    }

    if (method === 'GET' && pathname === '/api/auth/status') {
      return jsonResponse({ ok: true, authRequired: false, authenticated: true });
    }

    if (method === 'GET' && pathname === '/api/health') {
      const kb = buildKnowledgeView(bundle);
      return jsonResponse({
        ok: true,
        version: bundle.version,
        demo: true,
        links: { repoUrl: REPO_URL, releasesUrl: RELEASES_URL, issuesUrl: ISSUES_URL, demoUrl: DEMO_URL },
        clientAccess: kb.clientAccess,
        knowledgeStats: kb.stats,
      });
    }

    if (method === 'GET' && pathname === '/api/knowledge') {
      return jsonResponse(buildKnowledgeView(bundle));
    }

    if (method === 'GET' && pathname === '/api/presets') {
      return jsonResponse({ ok: true, presets: bundle.presets || [] });
    }

    if (method === 'GET' && pathname === '/api/custom-kb') {
      const kb = buildKnowledgeView(bundle);
      return jsonResponse({ ok: true, path: 'browser://localStorage/' + STORAGE_DEMO_USER_KB, customKb: kb.userKb, stats: kb.stats });
    }

    if (method === 'POST' && pathname === '/api/custom-kb') {
      try {
        return jsonResponse(mutateUserKb(bundle, body.action, body.item));
      } catch (err) {
        return jsonResponse({ ok: false, error: String(err?.message || err) }, 400);
      }
    }

    if (method === 'POST' && pathname === '/api/transform') {
      const rawPrompt = String(body.rawPrompt || '').trim();
      if (!rawPrompt) return jsonResponse({ ok: false, error: 'Prompt is required' }, 400);
      const kb = buildKnowledgeView(bundle);
      const result = transformOffline({ ...body, mode: 'offline' }, kb);
      return jsonResponse({ ok: true, result });
    }

    if (method === 'POST' && pathname === '/api/transform-stream') {
      const rawPrompt = String(body.rawPrompt || '').trim();
      if (!rawPrompt) return jsonResponse({ ok: false, error: 'Prompt is required' }, 400);
      const kb = buildKnowledgeView(bundle);
      const result = transformOffline({ ...body, mode: 'offline' }, kb);
      const sse = 'event: done\\ndata: ' + JSON.stringify({ ok: true, result }) + '\\n\\n';
      return new Response(sse, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      });
    }

    if (method === 'POST' && pathname === '/api/refine') {
      const currentPrompt = String(body.currentPrompt || '').trim();
      const instruction = String(body.instruction || body.presetAction || '').trim();
      if (!currentPrompt || !instruction) return jsonResponse({ ok: false, error: 'Prompt and instruction are required' }, 400);
      const kb = buildKnowledgeView(bundle);
      const result = refineOffline({ ...body, mode: 'offline' }, kb);
      return jsonResponse({ ok: true, result });
    }

    if (method === 'POST' && pathname === '/api/refine-stream') {
      const currentPrompt = String(body.currentPrompt || '').trim();
      const instruction = String(body.instruction || body.presetAction || '').trim();
      if (!currentPrompt || !instruction) return jsonResponse({ ok: false, error: 'Prompt and instruction are required' }, 400);
      const kb = buildKnowledgeView(bundle);
      const result = refineOffline({ ...body, mode: 'offline' }, kb);
      const sse = 'event: done\\ndata: ' + JSON.stringify({ ok: true, result }) + '\\n\\n';
      return new Response(sse, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      });
    }

    if (method === 'POST' && (pathname === '/api/arena' || pathname === '/api/arena-stream')) {
      return jsonResponse({ ok: false, error: llmUnavailableMsg }, 400);
    }

    if (method === 'POST' && pathname === '/api/lint') {
      const kb = buildKnowledgeView(bundle);
      const text = String(body.text || '');
      const report = body.clean ? autoCleanSlop(text, kb.antiSlop) : { beforeLint: lintAntiSlop(text, kb.antiSlop) };
      return jsonResponse({ ok: true, ...report });
    }

    if (method === 'GET' && pathname === '/api/check-update') {
      const res = await checkLatestRelease(bundle.version, { fetchImpl: nativeFetch });
      return jsonResponse(res);
    }

    if (method === 'POST' && (pathname === '/api/test-llm' || pathname === '/api/list-models' || pathname === '/api/get-models')) {
      return jsonResponse({ ok: false, error: llmUnavailableMsg }, 400);
    }

    return jsonResponse({ ok: false, error: 'Endpoint unavailable in static demo: ' + pathname }, 404);
  };

  await import('./js/app.js');
}

bootDemo().catch((err) => {
  console.error('Failed to initialize Poteto Prompt Studio demo:', err);
});
`;
}

// 1. Clean & recreate output dir (using unlinkSync/rmdirSync for Windows non-ASCII safety)
removePath(OUT_DIR);
fs.mkdirSync(OUT_DIR, { recursive: true });

// 2. Copy static web assets
copyRecursive(PUBLIC_SRC, OUT_DIR);

// 3. Copy browser-compatible engine modules
const engineOut = path.join(OUT_DIR, 'engine');
fs.mkdirSync(engineOut, { recursive: true });
for (const file of ['offline-engine.mjs', 'anti-slop-linter.mjs', 'update-checker.mjs']) {
  fs.copyFileSync(path.join(ENGINE_SRC, file), path.join(engineOut, file));
}

// 4. Bundle structured KB, manifest summary, presets & version
const pkg = readJson(APP_PKG_PATH);
let manifestSummary = null;
if (fs.existsSync(MANIFEST_SRC)) {
  const m = readJson(MANIFEST_SRC);
  manifestSummary = {
    generatedAt: m.generated_at,
    repoCount: Array.isArray(m.github_repos) ? m.github_repos.length : 0,
    potetoFyiCounts: m.poteto_fyi?.counts || null,
    xInspectedAt: m.x_and_web?.x_inspected_at || null,
  };
}
const presets = [];
if (fs.existsSync(PRESETS_SRC)) {
  for (const f of fs.readdirSync(PRESETS_SRC).filter((x) => x.endsWith('.json')).sort()) {
    const parsed = readJson(path.join(PRESETS_SRC, f));
    if (parsed && parsed.schema === 'poteto_kb_preset_v1' && parsed.customKb) {
      presets.push({ ...parsed, file: f });
    }
  }
}

const bundle = {
  version: String(pkg.version || '1.0.0'),
  generatedAt: new Date().toISOString(),
  operators: readJson(path.join(KB_SRC, 'operators.json')),
  patterns: readJson(path.join(KB_SRC, 'patterns.json')),
  principles: readJson(path.join(KB_SRC, 'principles.json')),
  vocabulary: readJson(path.join(KB_SRC, 'vocabulary.json')),
  antiSlop: readJson(path.join(KB_SRC, 'anti_slop_rules.json')),
  manifestSummary,
  presets,
};

const dataOut = path.join(OUT_DIR, 'data');
fs.mkdirSync(dataOut, { recursive: true });
fs.writeFileSync(path.join(dataOut, 'bundle.json'), JSON.stringify(bundle), 'utf8');

// 5. Write demo-entry.js
fs.writeFileSync(path.join(OUT_DIR, 'demo-entry.js'), buildDemoEntrySource(), 'utf8');

// 6. Rewrite index.html entry script to ./demo-entry.js
const indexPath = path.join(OUT_DIR, 'index.html');
const indexHtml = fs.readFileSync(indexPath, 'utf8');
const updatedHtml = indexHtml.replace(
  /<script\s+type="module"\s+src="\.?\/?js\/app\.js"><\/script>/,
  '<script type="module" src="./demo-entry.js"></script>'
);
if (updatedHtml === indexHtml) {
  throw new Error('Failed to rewrite app.js script tag in dist-pages/index.html');
}
fs.writeFileSync(indexPath, updatedHtml, 'utf8');

// 7. Write .nojekyll
fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '', 'utf8');

console.log(`Built GitHub Pages Live Demo at ${OUT_DIR} (v${bundle.version}, ${presets.length} preset packs).`);

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const KB_DIR = path.resolve(__dirname, '../../knowledge-base/structured');
export const MANIFEST_PATH = path.resolve(__dirname, '../../sources/manifest.json');
export const DEFAULT_USER_KB_PATH = path.resolve(__dirname, '../data/user-kb.json');

const MAX_CUSTOM_ITEMS = 200;

export function resolveKbPaths() {
  return {
    kbDir: process.env.POTETO_KB_DIR ? path.resolve(process.env.POTETO_KB_DIR) : KB_DIR,
    manifestPath: process.env.POTETO_MANIFEST_PATH ? path.resolve(process.env.POTETO_MANIFEST_PATH) : MANIFEST_PATH,
    userKbPath: process.env.POTETO_USER_KB_PATH ? path.resolve(process.env.POTETO_USER_KB_PATH) : DEFAULT_USER_KB_PATH,
  };
}

const FILES = {
  operators: 'operators.json',
  patterns: 'patterns.json',
  principles: 'principles.json',
  vocabulary: 'vocabulary.json',
  antiSlop: 'anti_slop_rules.json',
};

let cache = {
  kbDir: '',
  manifestPath: '',
  userKbPath: '',
  mtimes: {},
  data: null,
};

function emptyUserKb() {
  return {
    terms: [],
    patterns: [],
    bannedZh: [],
    bannedEn: [],
  };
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

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function loadUserKnowledge() {
  const { userKbPath } = resolveKbPaths();
  if (!fs.existsSync(userKbPath)) {
    return emptyUserKb();
  }
  try {
    return normalizeUserKb(readJson(userKbPath));
  } catch {
    return emptyUserKb();
  }
}

function makeId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function mutateUserKnowledge(action, item = {}) {
  const { userKbPath } = resolveKbPaths();
  const current = loadUserKnowledge();
  const act = String(action || '').trim();
  const payload = item && typeof item === 'object' ? item : {};

  if (act === 'add_term') {
    if (current.terms.length >= MAX_CUSTOM_ITEMS) {
      throw new Error(`自定义术语已达上限 (${MAX_CUSTOM_ITEMS})`);
    }
    const term = String(payload.term || '').trim();
    const zh = String(payload.zh || '').trim();
    const definition = String(payload.definition || '').trim();
    if (!term || !definition) {
      throw new Error('请输入术语名称与释义');
    }
    if (current.terms.some((t) => t.term.toLowerCase() === term.toLowerCase())) {
      throw new Error(`术语「${term}」已存在`);
    }
    current.terms.unshift({
      id: makeId('ut'),
      term: term.slice(0, 80),
      zh: zh.slice(0, 80),
      domain: String(payload.domain || 'agent_meta').trim().slice(0, 40),
      definition: definition.slice(0, 400),
      prompt_effect: String(payload.prompt_effect || '强化表达精确度，减少模糊形容词').trim().slice(0, 240),
      usage_example: String(payload.usage_example || '').trim().slice(0, 300),
      source: '自定义术语',
      isCustom: true,
    });
  } else if (act === 'delete_term') {
    const id = String(payload.id || '').trim();
    const term = String(payload.term || '').trim().toLowerCase();
    current.terms = current.terms.filter((t) => (id ? t.id !== id : t.term.toLowerCase() !== term));
  } else if (act === 'add_pattern') {
    if (current.patterns.length >= MAX_CUSTOM_ITEMS) {
      throw new Error(`自定义模板已达上限 (${MAX_CUSTOM_ITEMS})`);
    }
    const title = String(payload.title || '').trim();
    const rawExample = String(payload.raw_prompt_example || '').trim();
    const proZh = String(payload.pro_prompt_zh || '').trim();
    if (!title || !proZh) {
      throw new Error('请输入模板标题与升级版内容');
    }
    current.patterns.unshift({
      id: `C${String(Date.now()).slice(-4)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`,
      title: title.slice(0, 100),
      category: String(payload.category || 'intent_alignment').trim().slice(0, 40),
      raw_prompt_example: (rawExample || title).slice(0, 600),
      pro_prompt_zh: proZh.slice(0, 3000),
      pro_prompt_en: String(payload.pro_prompt_en || proZh).trim().slice(0, 3000),
      operators_applied: Array.isArray(payload.operators_applied) ? payload.operators_applied.map(String).slice(0, 6) : ['custom'],
      guardrails: String(payload.guardrail || '').trim() ? [String(payload.guardrail).trim().slice(0, 200)] : [],
      isCustom: true,
    });
  } else if (act === 'delete_pattern') {
    const id = String(payload.id || '').trim();
    current.patterns = current.patterns.filter((p) => p.id !== id);
  } else if (act === 'add_banned') {
    const word = String(payload.word || '').trim().slice(0, 80);
    const lang = payload.lang === 'en' ? 'en' : 'zh';
    if (!word) throw new Error('请输入要加入的禁词');
    const bucket = lang === 'en' ? 'bannedEn' : 'bannedZh';
    if (current[bucket].length >= MAX_CUSTOM_ITEMS) {
      throw new Error(`自定义禁词已达上限 (${MAX_CUSTOM_ITEMS})`);
    }
    if (!current[bucket].some((w) => w.toLowerCase() === word.toLowerCase())) {
      current[bucket].unshift(word);
    }
  } else if (act === 'delete_banned') {
    const word = String(payload.word || '').trim().toLowerCase();
    const lang = payload.lang === 'en' ? 'en' : 'zh';
    const bucket = lang === 'en' ? 'bannedEn' : 'bannedZh';
    current[bucket] = current[bucket].filter((w) => w.toLowerCase() !== word);
  } else if (act === 'import_bulk') {
    const mode = payload.mode === 'replace' ? 'replace' : 'merge';
    const incoming = normalizeUserKb(payload.customKb || payload);
    const next = mode === 'replace' ? emptyUserKb() : current;
    let importedTerms = 0;
    let importedPatterns = 0;
    let importedBanned = 0;

    const termSeen = new Set(next.terms.map((t) => String(t.term || '').toLowerCase()));
    for (const raw of incoming.terms) {
      if (!raw || typeof raw !== 'object') continue;
      if (next.terms.length >= MAX_CUSTOM_ITEMS) break;
      const term = String(raw.term || '').trim().slice(0, 80);
      const definition = String(raw.definition || '').trim().slice(0, 400);
      if (!term || !definition || termSeen.has(term.toLowerCase())) continue;
      termSeen.add(term.toLowerCase());
      next.terms.push({
        id: String(raw.id || makeId('ut')).slice(0, 40),
        term,
        zh: String(raw.zh || '').trim().slice(0, 80),
        domain: String(raw.domain || 'agent_meta').trim().slice(0, 40),
        definition,
        prompt_effect: String(raw.prompt_effect || '强化表达精确度，减少模糊形容词').trim().slice(0, 240),
        usage_example: String(raw.usage_example || '').trim().slice(0, 300),
        source: '自定义术语',
        isCustom: true,
      });
      importedTerms++;
    }

    const patSeenIds = new Set(next.patterns.map((p) => String(p.id || '')));
    const patSeenKeys = new Set(next.patterns.map((p) => `${String(p.title || '').trim()}::${String(p.pro_prompt_zh || '').trim()}`));
    for (const raw of incoming.patterns) {
      if (!raw || typeof raw !== 'object') continue;
      if (next.patterns.length >= MAX_CUSTOM_ITEMS) break;
      const title = String(raw.title || '').trim().slice(0, 100);
      const proZh = String(raw.pro_prompt_zh || '').trim().slice(0, 3000);
      const rawKey = `${title}::${proZh}`;
      const candidateId = raw.id ? String(raw.id).trim().slice(0, 40) : '';
      if (!title || !proZh || patSeenKeys.has(rawKey) || (candidateId && patSeenIds.has(candidateId))) continue;
      const id = candidateId || `C${String(Date.now()).slice(-4)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
      patSeenIds.add(id);
      patSeenKeys.add(rawKey);
      next.patterns.push({
        id,
        title,
        category: String(raw.category || 'intent_alignment').trim().slice(0, 40),
        raw_prompt_example: String(raw.raw_prompt_example || title).trim().slice(0, 600),
        pro_prompt_zh: proZh,
        pro_prompt_en: String(raw.pro_prompt_en || proZh).trim().slice(0, 3000),
        operators_applied: Array.isArray(raw.operators_applied) ? raw.operators_applied.map(String).slice(0, 6) : ['custom'],
        guardrails: Array.isArray(raw.guardrails) ? raw.guardrails.map(String).slice(0, 3) : [],
        isCustom: true,
      });
      importedPatterns++;
    }

    const zhSeen = new Set(next.bannedZh.map((w) => w.toLowerCase()));
    for (const rawWord of incoming.bannedZh) {
      if (next.bannedZh.length >= MAX_CUSTOM_ITEMS) break;
      const w = String(rawWord || '').trim().slice(0, 80);
      if (!w || zhSeen.has(w.toLowerCase())) continue;
      zhSeen.add(w.toLowerCase());
      next.bannedZh.push(w);
      importedBanned++;
    }

    const enSeen = new Set(next.bannedEn.map((w) => w.toLowerCase()));
    for (const rawWord of incoming.bannedEn) {
      if (next.bannedEn.length >= MAX_CUSTOM_ITEMS) break;
      const w = String(rawWord || '').trim().slice(0, 80);
      if (!w || enSeen.has(w.toLowerCase())) continue;
      enSeen.add(w.toLowerCase());
      next.bannedEn.push(w);
      importedBanned++;
    }

    writeJsonAtomic(userKbPath, next);
    cache.data = null;
    const reloaded = loadKnowledge(true);
    return {
      path: userKbPath,
      customKb: next,
      stats: reloaded.stats,
      importedCounts: { terms: importedTerms, patterns: importedPatterns, banned: importedBanned },
    };
  } else {
    throw new Error(`不支持的操作类型: ${act}`);
  }

  writeJsonAtomic(userKbPath, current);
  cache.data = null;
  const reloaded = loadKnowledge(true);
  return {
    path: userKbPath,
    customKb: current,
    stats: reloaded.stats,
  };
}

function getCurrentMtimes(kbDir, manifestPath, userKbPath) {
  const mtimes = {};
  for (const [key, filename] of Object.entries(FILES)) {
    const full = path.join(kbDir, filename);
    mtimes[key] = fs.statSync(full).mtimeMs;
  }
  if (fs.existsSync(manifestPath)) {
    mtimes.manifest = fs.statSync(manifestPath).mtimeMs;
  }
  if (fs.existsSync(userKbPath)) {
    mtimes.userKb = fs.statSync(userKbPath).mtimeMs;
  }
  return mtimes;
}

function mtimesEqual(a, b) {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => a[k] === b[k]);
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

export function loadKnowledge(forceReload = false) {
  const { kbDir, manifestPath, userKbPath } = resolveKbPaths();
  const current = getCurrentMtimes(kbDir, manifestPath, userKbPath);
  if (
    !forceReload &&
    cache.data &&
    cache.kbDir === kbDir &&
    cache.manifestPath === manifestPath &&
    cache.userKbPath === userKbPath &&
    mtimesEqual(cache.mtimes, current)
  ) {
    return cache.data;
  }

  const operators = readJson(path.join(kbDir, FILES.operators));
  const basePatterns = readJson(path.join(kbDir, FILES.patterns));
  const principles = readJson(path.join(kbDir, FILES.principles));
  const baseVocabulary = readJson(path.join(kbDir, FILES.vocabulary));
  const baseAntiSlop = readJson(path.join(kbDir, FILES.antiSlop));
  const userKb = loadUserKnowledge();

  const patterns = userKb.patterns.length ? [...userKb.patterns, ...basePatterns] : basePatterns;
  const vocabulary = userKb.terms.length ? [...userKb.terms, ...baseVocabulary] : baseVocabulary;
  const antiSlop = {
    ...baseAntiSlop,
    banned_words_zh: userKb.bannedZh.length
      ? mergeUniqueStrings(baseAntiSlop.banned_words_zh || [], userKb.bannedZh)
      : baseAntiSlop.banned_words_zh,
    banned_words_en: userKb.bannedEn.length
      ? mergeUniqueStrings(baseAntiSlop.banned_words_en || [], userKb.bannedEn)
      : baseAntiSlop.banned_words_en,
  };

  let manifestSummary = null;
  if (fs.existsSync(manifestPath)) {
    const m = readJson(manifestPath);
    manifestSummary = {
      generatedAt: m.generated_at,
      repoCount: Array.isArray(m.github_repos) ? m.github_repos.length : 0,
      potetoFyiCounts: m.poteto_fyi?.counts || null,
      xInspectedAt: m.x_and_web?.x_inspected_at || null,
    };
  }

  const stats = {
    operators: operators.length,
    patterns: patterns.length,
    pstackPrinciples: principles.pstack_principles.length,
    laurenPotetoRules: principles.lauren_poteto_rules.length,
    vocabulary: vocabulary.length,
    bannedWordsEn: antiSlop.banned_words_en.length,
    bannedWordsZh: antiSlop.banned_words_zh.length,
    regexRules: antiSlop.banned_phrases_regex.length,
    customTerms: userKb.terms.length,
    customPatterns: userKb.patterns.length,
    customBanned: userKb.bannedZh.length + userKb.bannedEn.length,
    pstackVersion: principles.pstack_version || '0.15.51',
    manifestSummary,
  };

  cache = {
    kbDir,
    manifestPath,
    userKbPath,
    mtimes: current,
    data: {
      operators,
      patterns,
      principles,
      vocabulary,
      antiSlop,
      userKb,
      manifestSummary,
      stats,
      loadedAt: new Date().toISOString(),
    },
  };

  return cache.data;
}

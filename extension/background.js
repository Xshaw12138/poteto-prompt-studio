import { transformOffline } from './engine/offline-engine.mjs';
import { lintAntiSlop, autoCleanSlop } from './engine/anti-slop-linter.mjs';

const DEFAULT_PREFS = {
  outputLang: 'auto',
  promptType: 'user',
  style: 'standard',
  useLocalBridge: false,
  bridgeUrl: 'http://127.0.0.1:3456',
  bridgeToken: '',
  uiLang: 'zh',
};

let kbPromise = null;

function loadKb() {
  if (!kbPromise) {
    kbPromise = fetch(chrome.runtime.getURL('data/kb.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load bundled KB (HTTP ${res.status})`);
        return res.json();
      })
      .catch((err) => {
        kbPromise = null;
        throw err;
      });
  }
  return kbPromise;
}

function normalizeBridgeUrl(raw) {
  const s = String(raw || '').trim().replace(/\/+$/, '');
  return s || DEFAULT_PREFS.bridgeUrl;
}

async function getPrefs() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_PREFS));
  return {
    ...DEFAULT_PREFS,
    ...stored,
    bridgeUrl: normalizeBridgeUrl(stored.bridgeUrl),
  };
}

async function setPrefs(patch) {
  const current = await getPrefs();
  const next = {
    ...current,
    ...(patch && typeof patch === 'object' ? patch : {}),
  };
  next.bridgeUrl = normalizeBridgeUrl(next.bridgeUrl);
  await chrome.storage.local.set(next);
  return next;
}

function resolveOutputLang(rawPrompt, setting) {
  if (setting === 'zh' || setting === 'en' || setting === 'bilingual') return setting;
  return /[\u4e00-\u9fff]/.test(String(rawPrompt || '')) ? 'zh' : 'en';
}

function makeAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  const t = String(token || '').trim();
  if (t) headers.Authorization = `Bearer ${t}`;
  return headers;
}

async function fetchWithTimeout(url, options, timeoutMs = 6000) {
  const ac = new AbortController();
  const tid = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ac.signal });
  } finally {
    clearTimeout(tid);
  }
}

async function handleUpgrade(payload = {}) {
  const prefs = await getPrefs();
  const rawPrompt = String(payload.rawPrompt || '').trim();
  if (!rawPrompt) {
    return { ok: false, error: prefs.uiLang === 'en' ? 'Enter a prompt first' : '请先输入需要升级的提示词' };
  }

  const outputLang = resolveOutputLang(rawPrompt, payload.outputLang || prefs.outputLang);
  const promptType = payload.promptType || prefs.promptType || 'user';
  const style = payload.style || prefs.style || 'standard';
  const reqBody = {
    rawPrompt,
    outputLang,
    promptType,
    style,
    domain: payload.domain || 'auto',
    trmLevel: payload.trmLevel || 'auto',
    mode: 'offline',
  };

  if (prefs.useLocalBridge) {
    try {
      const bridgeRes = await fetchWithTimeout(
        `${prefs.bridgeUrl}/api/transform`,
        {
          method: 'POST',
          headers: makeAuthHeaders(prefs.bridgeToken),
          body: JSON.stringify(reqBody),
        },
        6000
      );
      if (bridgeRes.ok) {
        const data = await bridgeRes.json();
        if (data?.ok && data.result) {
          return { ok: true, result: data.result, via: 'bridge' };
        }
      }
    } catch {
      // Seamless fallback to bundled offline engine
    }
  }

  const kb = await loadKb();
  const result = transformOffline(reqBody, kb);
  return { ok: true, result, via: 'offline' };
}

async function handleLint(payload = {}) {
  const kb = await loadKb();
  const text = String(payload.text || '');
  const report = payload.clean ? autoCleanSlop(text, kb.antiSlop) : { beforeLint: lintAntiSlop(text, kb.antiSlop) };
  return { ok: true, ...report };
}

async function handlePingBridge(payload = {}) {
  const prefs = await getPrefs();
  const baseUrl = normalizeBridgeUrl(payload.bridgeUrl ?? prefs.bridgeUrl);
  const token = payload.bridgeToken !== undefined ? String(payload.bridgeToken || '') : prefs.bridgeToken;
  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/api/health`,
      {
        method: 'GET',
        headers: token.trim() ? { Authorization: `Bearer ${token.trim()}` } : {},
      },
      4000
    );
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json().catch(() => null);
    if (!data?.ok) {
      return { ok: false, error: 'Invalid response' };
    }
    return {
      ok: true,
      version: data.version || 'unknown',
      authRequired: Boolean(data.authRequired),
      authenticated: data.authenticated !== false,
    };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Timeout' : String(err?.message || 'Unreachable') };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  const run = async () => {
    if (type === 'POTETO_UPGRADE') return handleUpgrade(message.payload);
    if (type === 'POTETO_LINT') return handleLint(message.payload);
    if (type === 'POTETO_PING_BRIDGE') return handlePingBridge(message.payload);
    if (type === 'POTETO_GET_PREFS') return { ok: true, prefs: await getPrefs() };
    if (type === 'POTETO_SET_PREFS') return { ok: true, prefs: await setPrefs(message.payload) };
    return { ok: false, error: `Unknown message: ${String(type)}` };
  };

  run()
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));

  return true;
});

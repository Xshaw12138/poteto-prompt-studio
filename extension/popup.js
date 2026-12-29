const I18N = {
  zh: {
    langBtn: 'EN',
    rawLabel: '原始提示词',
    rawPh: '贴入模糊、保守或口语化的提示词草稿...',
    typeLabel: '类型',
    langLabel: '输出语言',
    optAuto: '自动识别',
    optBi: '双语',
    hint: 'Ctrl+Enter 升级 · 页内 Alt+Shift+U',
    upgrade: '升级提示词',
    upgrading: '升级中...',
    copy: '复制结果',
    copied: '已复制 ✓',
    viaOffline: '离线引擎',
    viaBridge: '本地服务',
    bridgeSummary: '本地服务桥接（可选）',
    bridgeEnable: '优先转发到本地 Poteto 服务（失败自动回退离线）',
    bridgeUrl: '服务地址',
    bridgeToken: '访问密码（可选，ACCESS_PASSWORD）',
    bridgeTokenPh: '未开启密码可留空',
    bridgeTest: '测试连接',
    bridgeOk: '已连接 v{v}',
    bridgeAuthWarn: '已连接 v{v}（需密码）',
    bridgeFail: '连接失败：{err}',
    emptyErr: '请先输入需要升级的提示词',
  },
  en: {
    langBtn: '中文',
    rawLabel: 'Raw Prompt',
    rawPh: 'Paste a rough, vague, or timid prompt draft...',
    typeLabel: 'Type',
    langLabel: 'Output Lang',
    optAuto: 'Auto',
    optBi: 'Bilingual',
    hint: 'Ctrl+Enter · Page Alt+Shift+U',
    upgrade: 'Upgrade Prompt',
    upgrading: 'Upgrading...',
    copy: 'Copy',
    copied: 'Copied ✓',
    viaOffline: 'Offline',
    viaBridge: 'Bridge',
    bridgeSummary: 'Local Server Bridge (Optional)',
    bridgeEnable: 'Prefer local Poteto server (auto-fallback offline)',
    bridgeUrl: 'Server URL',
    bridgeToken: 'Access Password (optional, ACCESS_PASSWORD)',
    bridgeTokenPh: 'Leave blank if disabled',
    bridgeTest: 'Test',
    bridgeOk: 'Connected v{v}',
    bridgeAuthWarn: 'Connected v{v} (auth required)',
    bridgeFail: 'Failed: {err}',
    emptyErr: 'Enter a prompt first',
  },
};

const hasChromeRuntime = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);
let uiLang = 'zh';
let lastUpgraded = '';
let previewEngine = null;
let previewKb = null;

const el = (id) => document.getElementById(id);

function tr(key, vars = {}) {
  let text = I18N[uiLang]?.[key] || I18N.zh[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replace(`{${k}}`, String(v));
  }
  return text;
}

function applyLang() {
  document.documentElement.lang = uiLang === 'en' ? 'en' : 'zh-CN';
  el('btn-ui-lang').textContent = tr('langBtn');
  el('lbl-raw').textContent = tr('rawLabel');
  el('raw-input').placeholder = tr('rawPh');
  el('lbl-type').textContent = tr('typeLabel');
  el('lbl-lang').textContent = tr('langLabel');
  el('sel-lang').querySelector('option[value="auto"]').textContent = tr('optAuto');
  el('sel-lang').querySelector('option[value="bilingual"]').textContent = tr('optBi');
  el('lbl-hint').textContent = tr('hint');
  if (!el('btn-upgrade').disabled) el('btn-upgrade').textContent = tr('upgrade');
  el('btn-copy').textContent = tr('copy');
  el('lbl-bridge-summary').textContent = tr('bridgeSummary');
  el('lbl-bridge-enable').textContent = tr('bridgeEnable');
  el('lbl-bridge-url').textContent = tr('bridgeUrl');
  el('lbl-bridge-token').textContent = tr('bridgeToken');
  el('inp-bridge-token').placeholder = tr('bridgeTokenPh');
  el('btn-ping-bridge').textContent = tr('bridgeTest');
}

function sendMsg(type, payload = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, payload }, (res) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(res || { ok: false, error: 'Empty response' });
      }
    });
  });
}

async function runPreviewUpgrade(payload) {
  if (!previewEngine) {
    previewEngine = await import('./engine/offline-engine.mjs');
  }
  if (!previewKb) {
    const res = await fetch('./data/kb.json');
    previewKb = await res.json();
  }
  const rawPrompt = String(payload.rawPrompt || '').trim();
  const outputLang = payload.outputLang === 'auto'
    ? (/[\u4e00-\u9fff]/.test(rawPrompt) ? 'zh' : 'en')
    : payload.outputLang;
  const result = previewEngine.transformOffline({ ...payload, rawPrompt, outputLang, mode: 'offline' }, previewKb);
  return { ok: true, result, via: 'offline' };
}

async function loadPrefs() {
  if (!hasChromeRuntime) {
    applyLang();
    return;
  }
  const res = await sendMsg('POTETO_GET_PREFS');
  if (res?.ok && res.prefs) {
    uiLang = res.prefs.uiLang === 'en' ? 'en' : 'zh';
    el('sel-type').value = res.prefs.promptType || 'user';
    el('sel-lang').value = res.prefs.outputLang || 'auto';
    el('chk-bridge').checked = Boolean(res.prefs.useLocalBridge);
    el('inp-bridge-url').value = res.prefs.bridgeUrl || 'http://127.0.0.1:3456';
    el('inp-bridge-token').value = res.prefs.bridgeToken || '';
  }
  applyLang();
}

async function savePrefs(patch) {
  if (!hasChromeRuntime) return;
  await sendMsg('POTETO_SET_PREFS', patch);
}

function showError(msg) {
  const box = el('error-box');
  if (!msg) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.textContent = msg;
  box.classList.remove('hidden');
}

function renderResult(res) {
  const result = res.result;
  lastUpgraded = result.upgradedPrompt || '';
  const before = result.scores?.before?.total ?? 0;
  const after = result.scores?.after?.total ?? 0;

  el('score-badge').textContent = `${before} → ${after}`;
  el('via-badge').textContent = res.via === 'bridge' ? tr('viaBridge') : tr('viaOffline');
  el('upgraded-output').textContent = lastUpgraded;

  const symRow = el('symptoms-row');
  symRow.innerHTML = '';
  for (const s of (result.diagnosis?.symptoms || []).slice(0, 4)) {
    const pill = document.createElement('span');
    pill.className = 'symptom-pill';
    pill.textContent = uiLang === 'en' ? (s.en || s.label) : (s.label || s.en);
    symRow.appendChild(pill);
  }

  el('result-card').classList.remove('hidden');
}

async function doUpgrade() {
  const rawPrompt = el('raw-input').value.trim();
  showError('');
  if (!rawPrompt) {
    showError(tr('emptyErr'));
    return;
  }

  const btn = el('btn-upgrade');
  btn.disabled = true;
  btn.textContent = tr('upgrading');

  const payload = {
    rawPrompt,
    promptType: el('sel-type').value,
    outputLang: el('sel-lang').value,
  };

  try {
    const res = hasChromeRuntime
      ? await sendMsg('POTETO_UPGRADE', payload)
      : await runPreviewUpgrade(payload);
    if (!res?.ok || !res.result) {
      showError(res?.error || 'Upgrade failed');
      return;
    }
    renderResult(res);
  } catch (err) {
    showError(String(err?.message || err));
  } finally {
    btn.disabled = false;
    btn.textContent = tr('upgrade');
  }
}

el('btn-ui-lang').addEventListener('click', () => {
  uiLang = uiLang === 'zh' ? 'en' : 'zh';
  applyLang();
  savePrefs({ uiLang });
});

el('sel-type').addEventListener('change', () => savePrefs({ promptType: el('sel-type').value }));
el('sel-lang').addEventListener('change', () => savePrefs({ outputLang: el('sel-lang').value }));
el('chk-bridge').addEventListener('change', () => savePrefs({ useLocalBridge: el('chk-bridge').checked }));
el('inp-bridge-url').addEventListener('change', () => savePrefs({ bridgeUrl: el('inp-bridge-url').value.trim() }));
el('inp-bridge-token').addEventListener('change', () => savePrefs({ bridgeToken: el('inp-bridge-token').value }));

el('btn-upgrade').addEventListener('click', doUpgrade);
el('raw-input').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    doUpgrade();
  }
});

el('btn-copy').addEventListener('click', async () => {
  if (!lastUpgraded) return;
  try {
    await navigator.clipboard.writeText(lastUpgraded);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = lastUpgraded;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  const btn = el('btn-copy');
  btn.textContent = tr('copied');
  setTimeout(() => { btn.textContent = tr('copy'); }, 1500);
});

el('btn-ping-bridge').addEventListener('click', async () => {
  const statusEl = el('bridge-status');
  const bridgeUrl = (el('inp-bridge-url').value.trim() || 'http://127.0.0.1:3456').replace(/\/+$/, '');
  const bridgeToken = el('inp-bridge-token').value;
  await savePrefs({ bridgeUrl, bridgeToken });

  statusEl.className = 'bridge-status';
  statusEl.textContent = '...';

  if (!hasChromeRuntime) {
    statusEl.classList.add('err');
    statusEl.textContent = tr('bridgeFail', { err: 'Preview mode' });
    return;
  }

  const res = await sendMsg('POTETO_PING_BRIDGE', { bridgeUrl, bridgeToken });
  if (res?.ok) {
    statusEl.classList.add('ok');
    statusEl.textContent = res.authRequired && !res.authenticated
      ? tr('bridgeAuthWarn', { v: res.version })
      : tr('bridgeOk', { v: res.version });
  } else {
    statusEl.classList.add('err');
    statusEl.textContent = tr('bridgeFail', { err: res?.error || 'Unreachable' });
  }
});

loadPrefs();

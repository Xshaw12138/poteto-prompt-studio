import { renderWorkbench, loadPromptIntoWorkbench, injectTermIntoWorkbench, handleClipboardCandidate } from './workbench.js';
import { renderPatternsView, renderLexiconView } from './library.js';
import { renderLinterHistoryView, sendToLinter } from './linter-history.js';

const STORAGE_SETTINGS = 'poteto_studio_settings_v1';
const STORAGE_HISTORY = 'poteto_studio_history_v1';
const STORAGE_THEME = 'poteto_studio_theme_v1';

const LLM_PRESETS = {
  deepseek: { provider: 'openai-compatible', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', contextWindowK: 128, maxOutputK: 0 },
  openai: { provider: 'openai-compatible', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', contextWindowK: 128, maxOutputK: 0 },
  openrouter: { provider: 'openai-compatible', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-4', contextWindowK: 200, maxOutputK: 0 },
  anthropic: { provider: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514', contextWindowK: 200, maxOutputK: 16 },
  gemini: { provider: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash', contextWindowK: 1024, maxOutputK: 0 },
  ollama: { provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:14b', contextWindowK: 32, maxOutputK: 0 },
};

const CTX_PRESET_VALUES = new Set(['0', '32', '64', '128', '200', '256', '1024']);
const OUT_PRESET_VALUES = new Set(['0', '4', '8', '16', '32', '64']);

export const state = {
  kb: null,
  activeView: 'workbench',
  settings: loadSettings(),
  history: loadHistory(),
  lastResult: null,
  lastAppCopiedText: '',
};

function defaultLlmConfig() {
  return {
    provider: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: '',
    temperature: 0.3,
    contextWindowK: 128,
    maxOutputK: 0,
    reasoningEffort: '',
  };
}

function makeProfileId() {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeProfiles(rawProfiles, fallbackConfig) {
  const base = defaultLlmConfig();
  const list = Array.isArray(rawProfiles)
    ? rawProfiles
        .filter((p) => p && typeof p === 'object')
        .map((p) => ({
          id: String(p.id || makeProfileId()),
          name: String(p.name || p.config?.model || '未命名配置').trim() || '未命名配置',
          config: { ...base, ...(p.config || {}) },
        }))
    : [];
  if (list.length === 0) {
    list.push({
      id: 'default',
      name: fallbackConfig?.model ? `默认 (${fallbackConfig.model})` : '默认配置',
      config: { ...base, ...(fallbackConfig || {}) },
    });
  }
  return list;
}

function loadSettings() {
  const baseCfg = defaultLlmConfig();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || 'null');
    if (saved && typeof saved === 'object') {
      const mergedCfg = { ...baseCfg, ...(saved.llmConfig || {}) };
      const profiles = normalizeProfiles(saved.profiles, mergedCfg);
      const activeProfileId = profiles.some((p) => p.id === saved.activeProfileId)
        ? saved.activeProfileId
        : profiles[0].id;
      const active = profiles.find((p) => p.id === activeProfileId) || profiles[0];
      return {
        mode: saved.mode === 'llm' ? 'llm' : 'offline',
        activeProfileId: active.id,
        profiles,
        llmConfig: { ...baseCfg, ...active.config },
      };
    }
  } catch {}
  return {
    mode: 'offline',
    activeProfileId: 'default',
    profiles: [{ id: 'default', name: '默认配置', config: baseCfg }],
    llmConfig: baseCfg,
  };
}

export function saveSettings(next) {
  const baseCfg = defaultLlmConfig();
  const profiles = normalizeProfiles(next?.profiles || state.settings.profiles, next?.llmConfig || baseCfg);
  const activeProfileId = profiles.some((p) => p.id === next?.activeProfileId)
    ? next.activeProfileId
    : profiles[0].id;
  const active = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  state.settings = {
    mode: next?.mode === 'llm' ? 'llm' : 'offline',
    activeProfileId: active.id,
    profiles,
    llmConfig: { ...baseCfg, ...(next?.llmConfig || active.config) },
  };
  localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.settings));
  updateEnginePill();
  const runBtn = document.getElementById('btn-transform');
  if (runBtn && !runBtn.disabled) {
    runBtn.textContent = state.settings.mode === 'llm' ? '升级提示词 (LLM)' : '升级提示词 (离线)';
  }
}

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_HISTORY) || '[]');
    if (Array.isArray(saved)) return saved;
  } catch {}
  return [];
}

export function addHistoryEntry(rawPrompt, result) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ts: new Date().toISOString(),
    rawPrompt,
    upgradedPrompt: result.upgradedPrompt,
    mode: result.mode,
    scoreBefore: result.scores?.before?.total ?? 0,
    scoreAfter: result.scores?.after?.total ?? 0,
    symptoms: result.diagnosis?.symptoms?.map((s) => s.label) || [],
    starred: false,
    result,
  };
  state.history = [entry, ...state.history].slice(0, 100);
  localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history));
  if (state.activeView === 'linter') {
    renderLinterHistoryView(ctx);
  }
}

export function persistHistory() {
  localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history));
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

const copiedTimers = new WeakMap();
export function flashCopied(btn, label = '✓ 已复制', ms = 1500) {
  if (!btn) return;
  if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
  btn.textContent = label;
  btn.classList.add('is-copied');
  clearTimeout(copiedTimers.get(btn));
  const tid = setTimeout(() => {
    btn.textContent = btn.dataset.origLabel || label;
    btn.classList.remove('is-copied');
  }, ms);
  copiedTimers.set(btn, tid);
}

export async function copyText(text, label = '已复制到剪贴板', triggerBtn = null) {
  state.lastAppCopiedText = String(text || '').trim();
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      flashCopied(triggerBtn);
      showToast(label);
      return;
    }
    throw new Error('Insecure context fallback');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'copy-offscreen';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    flashCopied(triggerBtn);
    showToast(label);
  }
}

const VIEW_ORDER = ['workbench', 'patterns', 'lexicon', 'linter'];

function positionNavGlider(animate = true) {
  const nav = document.getElementById('nav-tabs');
  const activeBtn = nav?.querySelector('.nav-tab.active');
  if (!nav || !activeBtn) return;

  nav.classList.toggle('glider-animate', Boolean(animate));
  nav.style.setProperty('--nav-pill-x', `${activeBtn.offsetLeft}px`);
  nav.style.setProperty('--nav-pill-y', `${activeBtn.offsetTop}px`);
  nav.style.setProperty('--nav-pill-w', `${activeBtn.offsetWidth}px`);
  nav.style.setProperty('--nav-pill-h', `${activeBtn.offsetHeight}px`);
  nav.classList.add('has-glider');
}

export function switchView(viewName) {
  const prevIdx = VIEW_ORDER.indexOf(state.activeView);
  const nextIdx = VIEW_ORDER.indexOf(viewName);
  const dirClass = prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx
    ? (nextIdx > prevIdx ? 'enter-from-right' : 'enter-from-left')
    : '';

  state.activeView = viewName;
  for (const btn of document.querySelectorAll('.nav-tab')) {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  for (const sec of document.querySelectorAll('.view')) {
    const isTarget = sec.id === `view-${viewName}`;
    sec.classList.remove('enter-from-right', 'enter-from-left');
    sec.classList.toggle('active', isTarget);
    if (isTarget && dirClass) {
      void sec.offsetWidth;
      sec.classList.add(dirClass);
    }
  }
  positionNavGlider(true);
  if (viewName === 'linter') renderLinterHistoryView(ctx);
}

function updateEnginePill() {
  const pill = document.getElementById('btn-open-settings');
  const dot = document.getElementById('engine-dot');
  const label = document.getElementById('engine-pill-label');
  if (state.settings.mode === 'llm') {
    const cfg = state.settings.llmConfig;
    const ctxText = Number(cfg.contextWindowK) > 0 ? `${cfg.contextWindowK}K` : '自动';
    const outText = Number(cfg.maxOutputK) > 0 ? `${cfg.maxOutputK}K` : '自动';
    dot.classList.add('llm');
    label.textContent = `LLM: ${cfg.model || '未配置'}`;
    if (pill) pill.title = `点击配置 · 上下文 ${ctxText} / 输出 ${outText}${cfg.reasoningEffort ? ` / 推理 ${cfg.reasoningEffort}` : ''}`;
  } else {
    dot.classList.remove('llm');
    label.textContent = '离线规则引擎';
    if (pill) pill.title = '配置引擎与大模型 API';
  }
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_THEME) || 'light';
  document.documentElement.dataset.theme = saved;
  const btn = document.getElementById('btn-theme-toggle');
  const updateIcon = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const dark = theme === 'dark';
    btn.innerHTML = dark
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
    if (window.potetoDesktop && typeof window.potetoDesktop.setTheme === 'function') {
      window.potetoDesktop.setTheme(theme);
    }
  };
  updateIcon();
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem(STORAGE_THEME, next);
    updateIcon();
    btn.classList.remove('theme-spin');
    void btn.offsetWidth;
    btn.classList.add('theme-spin');
  });
}

function initSettingsModal() {
  const modal = document.getElementById('settings-modal');
  const openBtn = document.getElementById('btn-open-settings');
  const closeBtn = document.getElementById('btn-close-settings');
  const cancelBtn = document.getElementById('btn-cancel-settings');
  const saveBtn = document.getElementById('btn-save-settings');
  const llmPanel = document.getElementById('llm-config-panel');
  const providerEl = document.getElementById('cfg-provider');
  const baseUrlEl = document.getElementById('cfg-baseurl');
  const modelEl = document.getElementById('cfg-model');
  const apiKeyEl = document.getElementById('cfg-apikey');
  const tempEl = document.getElementById('cfg-temp');
  const tempVal = document.getElementById('cfg-temp-val');
  const ctxPresetEl = document.getElementById('cfg-ctx-preset');
  const ctxCustomEl = document.getElementById('cfg-ctx-custom');
  const outPresetEl = document.getElementById('cfg-out-preset');
  const outCustomEl = document.getElementById('cfg-out-custom');
  const reasoningEl = document.getElementById('cfg-reasoning');
  const profileSelectEl = document.getElementById('cfg-profile-select');
  const profileNameEl = document.getElementById('cfg-profile-name');
  const profileAddBtn = document.getElementById('btn-profile-add');
  const profileDelBtn = document.getElementById('btn-profile-del');
  const testBtn = document.getElementById('btn-test-llm');
  const testStatus = document.getElementById('llm-test-status');
  const toggleKeyBtn = document.getElementById('btn-toggle-key');
  const fetchModelsBtn = document.getElementById('btn-fetch-models');
  const fetchedModelsWrap = document.getElementById('fetched-models-wrap');
  const exportSnapshotBtn = document.getElementById('btn-export-snapshot');
  const importSnapshotBtn = document.getElementById('btn-import-snapshot');
  const importSnapshotInput = document.getElementById('input-import-snapshot');
  const redactChk = document.getElementById('chk-backup-redact');

  function setKControl(presetEl, customEl, value, presetSet, fallback) {
    const num = Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.round(Number(value)) : fallback;
    const str = String(num);
    if (presetSet.has(str)) {
      presetEl.value = str;
      customEl.classList.add('hidden');
      customEl.value = '';
    } else {
      presetEl.value = 'custom';
      customEl.classList.remove('hidden');
      customEl.value = str;
    }
  }

  function readKControl(presetEl, customEl, fallback) {
    if (presetEl.value === 'custom') {
      const n = Number(customEl.value);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
    }
    const n = Number(presetEl.value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
  }

  function buildDraftConfig() {
    return {
      provider: providerEl.value,
      baseUrl: baseUrlEl.value.trim(),
      model: modelEl.value.trim(),
      apiKey: apiKeyEl.value.trim(),
      temperature: Number(tempEl.value),
      contextWindowK: readKControl(ctxPresetEl, ctxCustomEl, 128),
      maxOutputK: readKControl(outPresetEl, outCustomEl, 0),
      reasoningEffort: reasoningEl.value || '',
    };
  }

  ctxPresetEl.addEventListener('change', () => {
    ctxCustomEl.classList.toggle('hidden', ctxPresetEl.value !== 'custom');
    if (ctxPresetEl.value === 'custom' && !ctxCustomEl.value) ctxCustomEl.value = '128';
  });
  outPresetEl.addEventListener('change', () => {
    outCustomEl.classList.toggle('hidden', outPresetEl.value !== 'custom');
    if (outPresetEl.value === 'custom' && !outCustomEl.value) outCustomEl.value = '16';
  });

  let draftMode = state.settings.mode;
  let draftProfiles = [];
  let draftActiveId = '';

  function fillFormFromConfig(cfg) {
    providerEl.value = cfg.provider || 'openai-compatible';
    baseUrlEl.value = cfg.baseUrl || '';
    modelEl.value = cfg.model || '';
    apiKeyEl.value = cfg.apiKey || '';
    tempEl.value = String(cfg.temperature ?? 0.3);
    tempVal.textContent = tempEl.value;
    setKControl(ctxPresetEl, ctxCustomEl, cfg.contextWindowK, CTX_PRESET_VALUES, 128);
    setKControl(outPresetEl, outCustomEl, cfg.maxOutputK, OUT_PRESET_VALUES, 0);
    reasoningEl.value = cfg.reasoningEffort || '';
    testStatus.textContent = '';
    testStatus.className = 'test-status';
    clearFetchedModels();
  }

  function stashCurrentDraftProfile() {
    const idx = draftProfiles.findIndex((p) => p.id === draftActiveId);
    if (idx === -1) return;
    draftProfiles[idx] = {
      ...draftProfiles[idx],
      name: (profileNameEl.value || '').trim() || modelEl.value.trim() || '未命名配置',
      config: buildDraftConfig(),
    };
  }

  function renderProfileSelect() {
    if (!profileSelectEl) return;
    profileSelectEl.innerHTML = draftProfiles
      .map((p) => `<option value="${escapeHtml(p.id)}"${p.id === draftActiveId ? ' selected' : ''}>${escapeHtml(p.name)}</option>`)
      .join('');
    const active = draftProfiles.find((p) => p.id === draftActiveId) || draftProfiles[0];
    if (profileNameEl && active) profileNameEl.value = active.name;
    if (profileDelBtn) profileDelBtn.disabled = draftProfiles.length <= 1;
  }

  if (profileSelectEl) {
    profileSelectEl.addEventListener('change', () => {
      stashCurrentDraftProfile();
      draftActiveId = profileSelectEl.value;
      const target = draftProfiles.find((p) => p.id === draftActiveId);
      if (target) {
        if (profileNameEl) profileNameEl.value = target.name;
        fillFormFromConfig(target.config);
      }
      renderProfileSelect();
    });
  }

  if (profileNameEl) {
    profileNameEl.addEventListener('input', () => {
      const idx = draftProfiles.findIndex((p) => p.id === draftActiveId);
      if (idx === -1) return;
      draftProfiles[idx].name = profileNameEl.value.trim() || '未命名配置';
      const opt = profileSelectEl?.querySelector(`option[value="${draftActiveId}"]`);
      if (opt) opt.textContent = draftProfiles[idx].name;
    });
  }

  if (profileAddBtn) {
    profileAddBtn.addEventListener('click', () => {
      stashCurrentDraftProfile();
      const newId = makeProfileId();
      const copyCfg = buildDraftConfig();
      const newName = `新档案 ${draftProfiles.length + 1}`;
      draftProfiles.push({ id: newId, name: newName, config: copyCfg });
      draftActiveId = newId;
      renderProfileSelect();
      if (profileNameEl) {
        profileNameEl.focus();
        profileNameEl.select();
      }
      showToast(`已新建档案：${newName}`);
    });
  }

  if (profileDelBtn) {
    profileDelBtn.addEventListener('click', () => {
      if (draftProfiles.length <= 1) return;
      const removed = draftProfiles.find((p) => p.id === draftActiveId);
      draftProfiles = draftProfiles.filter((p) => p.id !== draftActiveId);
      draftActiveId = draftProfiles[0].id;
      renderProfileSelect();
      fillFormFromConfig(draftProfiles[0].config);
      showToast(`已删除档案：${removed?.name || ''}`);
    });
  }

  function clearFetchedModels() {
    fetchedModelsWrap.innerHTML = '';
    fetchedModelsWrap.classList.add('hidden');
  }

  function renderFetchedModels(models, endpoint) {
    fetchedModelsWrap.classList.remove('hidden');
    if (!models.length) {
      fetchedModelsWrap.innerHTML = `<div class="fetched-models-err">接口 ${escapeHtml(endpoint)} 返回了空的模型列表。</div>`;
      return;
    }
    const showFilter = models.length > 12;
    fetchedModelsWrap.innerHTML = `
      <div class="fetched-models-head">
        <span>已拉取 ${models.length} 个可用模型（点击填入）</span>
        ${showFilter ? '<input type="text" class="fetched-models-filter" id="fetched-models-filter" placeholder="筛选模型..." />' : ''}
      </div>
      <div class="fetched-models-list" id="fetched-models-list"></div>
    `;
    const listEl = document.getElementById('fetched-models-list');
    const drawList = (q = '') => {
      const needle = q.trim().toLowerCase();
      const filtered = needle ? models.filter((m) => m.toLowerCase().includes(needle)) : models;
      listEl.innerHTML = filtered
        .map(
          (m) =>
            `<button type="button" class="chip ${modelEl.value.trim() === m ? 'active' : ''}" data-pick-model="${escapeHtml(m)}">${escapeHtml(m)}</button>`
        )
        .join('');
      for (const chip of listEl.querySelectorAll('[data-pick-model]')) {
        chip.addEventListener('click', () => {
          modelEl.value = chip.dataset.pickModel;
          for (const x of listEl.querySelectorAll('[data-pick-model]')) x.classList.toggle('active', x === chip);
          showToast(`已选择模型: ${modelEl.value}`);
        });
      }
    };
    drawList('');
    if (showFilter) {
      document.getElementById('fetched-models-filter').addEventListener('input', (e) => drawList(e.target.value));
    }
  }

  function syncModeButtons(mode) {
    draftMode = mode;
    const seg = document.getElementById('mode-segmented');
    if (seg) seg.dataset.activeMode = mode;
    for (const b of modal.querySelectorAll('.seg-btn')) {
      b.classList.toggle('active', b.dataset.mode === mode);
    }
    llmPanel.classList.toggle('hidden', mode !== 'llm');
  }

  function open() {
    draftProfiles = state.settings.profiles.map((p) => ({
      id: p.id,
      name: p.name,
      config: { ...p.config },
    }));
    draftActiveId = draftProfiles.some((p) => p.id === state.settings.activeProfileId)
      ? state.settings.activeProfileId
      : draftProfiles[0].id;
    syncModeButtons(state.settings.mode);
    renderProfileSelect();
    const active = draftProfiles.find((p) => p.id === draftActiveId) || draftProfiles[0];
    fillFormFromConfig(active.config);
    modal.classList.remove('hidden');
  }

  function close() {
    modal.classList.add('hidden');
  }

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      e.preventDefault();
      close();
    }
  });

  for (const b of modal.querySelectorAll('.seg-btn')) {
    b.addEventListener('click', () => syncModeButtons(b.dataset.mode));
  }

  for (const c of modal.querySelectorAll('#llm-presets .chip')) {
    c.addEventListener('click', () => {
      const p = LLM_PRESETS[c.dataset.preset];
      if (!p) return;
      providerEl.value = p.provider;
      baseUrlEl.value = p.baseUrl;
      modelEl.value = p.model;
      setKControl(ctxPresetEl, ctxCustomEl, p.contextWindowK, CTX_PRESET_VALUES, 128);
      setKControl(outPresetEl, outCustomEl, p.maxOutputK, OUT_PRESET_VALUES, 0);
      clearFetchedModels();
      showToast(`已填入 ${c.textContent} 预设`);
    });
  }

  tempEl.addEventListener('input', () => {
    tempVal.textContent = tempEl.value;
  });

  toggleKeyBtn.addEventListener('click', () => {
    const isPwd = apiKeyEl.type === 'password';
    apiKeyEl.type = isPwd ? 'text' : 'password';
    toggleKeyBtn.textContent = isPwd ? '隐藏' : '显示';
  });

  fetchModelsBtn.addEventListener('click', async () => {
    fetchModelsBtn.disabled = true;
    fetchModelsBtn.textContent = '获取中...';
    fetchedModelsWrap.classList.remove('hidden');
    fetchedModelsWrap.innerHTML = '<div class="fetched-models-head">正在请求模型列表...</div>';
    try {
      const res = await fetch('/api/list-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llmConfig: {
            provider: providerEl.value,
            baseUrl: baseUrlEl.value.trim(),
            apiKey: apiKeyEl.value.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        fetchedModelsWrap.innerHTML = `<div class="fetched-models-err">${escapeHtml(data.error || res.statusText)}</div>`;
      } else {
        renderFetchedModels(data.models || [], data.endpoint || '');
      }
    } catch (err) {
      fetchedModelsWrap.innerHTML = `<div class="fetched-models-err">网络错误: ${escapeHtml(err.message)}</div>`;
    } finally {
      fetchModelsBtn.disabled = false;
      fetchModelsBtn.textContent = '获取模型';
    }
  });

  testBtn.addEventListener('click', async () => {
    testStatus.textContent = '正在测试连接...';
    testStatus.className = 'test-status';
    try {
      const res = await fetch('/api/test-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llmConfig: buildDraftConfig() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        testStatus.textContent = `失败: ${data.error || res.statusText}`;
        testStatus.className = 'test-status err';
      } else {
        testStatus.textContent = `连接成功 (${data.replyPreview || 'OK'})`;
        testStatus.className = 'test-status ok';
      }
    } catch (err) {
      testStatus.textContent = `网络错误: ${err.message}`;
      testStatus.className = 'test-status err';
    }
  });

  saveBtn.addEventListener('click', () => {
    stashCurrentDraftProfile();
    const active = draftProfiles.find((p) => p.id === draftActiveId) || draftProfiles[0];
    saveSettings({
      mode: draftMode,
      activeProfileId: active.id,
      profiles: draftProfiles,
      llmConfig: active.config,
    });
    close();
    showToast(draftMode === 'llm' ? `已保存并启用档案：${active.name}` : '已切换至离线规则引擎模式');
  });

  if (exportSnapshotBtn) {
    exportSnapshotBtn.addEventListener('click', async () => {
      try {
        exportSnapshotBtn.disabled = true;
        let customKb = { terms: [], patterns: [], bannedZh: [], bannedEn: [] };
        try {
          const kbRes = await fetch('/api/custom-kb');
          if (kbRes.ok) {
            const kbData = await kbRes.json();
            if (kbData.ok && kbData.customKb) customKb = kbData.customKb;
          }
        } catch {
          // Proceed with empty customKb fallback if unreachable
        }
        const redactApiKeys = Boolean(redactChk?.checked);
        const profiles = state.settings.profiles.map((p) => ({
          id: p.id,
          name: p.name,
          config: {
            ...p.config,
            apiKey: redactApiKeys ? '' : p.config.apiKey || '',
          },
        }));
        const snapshot = {
          schema: 'poteto_workspace_snapshot_v1',
          exportedAt: new Date().toISOString(),
          redactedApiKeys: redactApiKeys,
          settings: {
            mode: state.settings.mode,
            activeProfileId: state.settings.activeProfileId,
            profiles,
          },
          customKb,
          history: state.history,
        };
        const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `poteto-workspace-snapshot-${day}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(redactApiKeys ? '已导出脱敏工作区快照' : '已导出含 Key 全量工作区快照');
      } finally {
        exportSnapshotBtn.disabled = false;
      }
    });
  }

  if (importSnapshotBtn && importSnapshotInput) {
    importSnapshotBtn.addEventListener('click', () => {
      importSnapshotInput.value = '';
      importSnapshotInput.click();
    });
    importSnapshotInput.addEventListener('change', async () => {
      const file = importSnapshotInput.files?.[0];
      if (!file) return;
      try {
        const rawText = await file.text();
        const data = JSON.parse(rawText);
        if (Array.isArray(data)) {
          const histSeen = new Set(state.history.map((h) => h.id));
          const merged = [...data.filter((h) => h && h.id && !histSeen.has(h.id)), ...state.history]
            .sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')))
            .slice(0, 100);
          state.history = merged;
          persistHistory();
          if (state.activeView === 'linter') renderLinterHistoryView(ctx);
          showToast(`已导入历史记录（共 ${state.history.length} 条）`);
          return;
        }
        if (!data || data.schema !== 'poteto_workspace_snapshot_v1') {
          showToast('快照格式无效：请导入 Poteto 工作区快照 JSON');
          return;
        }

        const localProfiles = state.settings.profiles.map((p) => ({ id: p.id, name: p.name, config: { ...p.config } }));
        let mergedProfileCount = 0;
        if (Array.isArray(data.settings?.profiles)) {
          const byId = new Map(localProfiles.map((p) => [p.id, p]));
          for (const rawP of data.settings.profiles) {
            if (!rawP || typeof rawP !== 'object') continue;
            const pCfg = { ...defaultLlmConfig(), ...(rawP.config || {}) };
            const existingById = byId.get(rawP.id);
            const existingByKey =
              existingById ||
              localProfiles.find(
                (lp) => lp.name === rawP.name && String(lp.config.baseUrl || '').trim() === String(pCfg.baseUrl || '').trim()
              );
            if (!pCfg.apiKey && existingByKey?.config?.apiKey) {
              pCfg.apiKey = existingByKey.config.apiKey;
            }
            if (existingById) {
              existingById.name = String(rawP.name || existingById.name);
              existingById.config = pCfg;
            } else {
              const nextP = {
                id: String(rawP.id || makeProfileId()),
                name: String(rawP.name || pCfg.model || '导入档案'),
                config: pCfg,
              };
              localProfiles.push(nextP);
              byId.set(nextP.id, nextP);
            }
            mergedProfileCount++;
          }
          const nextActiveId = localProfiles.some((p) => p.id === data.settings?.activeProfileId)
            ? data.settings.activeProfileId
            : state.settings.activeProfileId;
          const activeP = localProfiles.find((p) => p.id === nextActiveId) || localProfiles[0];
          saveSettings({
            mode: data.settings?.mode === 'llm' ? 'llm' : state.settings.mode,
            activeProfileId: activeP.id,
            profiles: localProfiles,
            llmConfig: activeP.config,
          });
          draftProfiles = state.settings.profiles.map((p) => ({ id: p.id, name: p.name, config: { ...p.config } }));
          draftActiveId = state.settings.activeProfileId;
          syncModeButtons(state.settings.mode);
          renderProfileSelect();
          fillFormFromConfig(state.settings.llmConfig);
        }

        let mergedHistoryCount = 0;
        if (Array.isArray(data.history)) {
          const histSeen = new Set(state.history.map((h) => h.id));
          const additions = data.history.filter((h) => h && h.id && !histSeen.has(h.id));
          mergedHistoryCount = additions.length;
          if (additions.length > 0) {
            state.history = [...additions, ...state.history]
              .sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')))
              .slice(0, 100);
            persistHistory();
            if (state.activeView === 'linter') renderLinterHistoryView(ctx);
          }
        }

        let kbNote = '';
        if (data.customKb && typeof data.customKb === 'object') {
          const kbRes = await fetch('/api/custom-kb', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'import_bulk', item: { mode: 'merge', customKb: data.customKb } }),
          });
          if (kbRes.status === 403) {
            kbNote = '（定制库受局域网只读保护跳过）';
          } else if (kbRes.ok) {
            const kbData = await kbRes.json();
            const c = kbData.importedCounts || {};
            kbNote = ` · 词库 +${(c.terms || 0) + (c.patterns || 0) + (c.banned || 0)}`;
            await reloadKnowledge();
          }
        }

        showToast(`还原完成：档案 ${mergedProfileCount} 个 · 历史 +${mergedHistoryCount}${kbNote}`);
      } catch (err) {
        showToast(`导入失败：${err.message || 'JSON 解析错误'}`);
      }
    });
  }
}

function initEngineQuickSwitcher() {
  const btn = document.getElementById('btn-profile-quick');
  const popover = document.getElementById('engine-popover');
  const openSettingsBtn = document.getElementById('btn-open-settings');
  if (!btn || !popover) return;

  let open = false;
  const close = () => {
    open = false;
    popover.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  };

  const render = () => {
    const isOffline = state.settings.mode !== 'llm';
    popover.innerHTML = `
      <div class="dm-section-label">快速切换引擎</div>
      <button type="button" class="dm-item" role="menuitemradio" aria-checked="${isOffline}" data-quick-mode="offline">
        <span class="dm-item-text">
          <span>离线规则引擎</span>
          <span class="dm-item-sub">零 Key · 即开即用</span>
        </span>
        ${isOffline ? '<span class="dm-item-action">当前</span>' : ''}
      </button>
      <div class="dm-sep" role="separator"></div>
      <div class="dm-section-label">已保存的模型档案 (${state.settings.profiles.length})</div>
      ${state.settings.profiles
        .map((p) => {
          const active = !isOffline && state.settings.activeProfileId === p.id;
          return `
            <button type="button" class="dm-item" role="menuitemradio" aria-checked="${active}" data-quick-profile="${escapeHtml(p.id)}">
              <span class="dm-item-text">
                <span>${escapeHtml(p.name)}</span>
                <span class="dm-item-sub">${escapeHtml(p.config.model || '未填模型')}</span>
              </span>
              ${active ? '<span class="dm-item-action">当前</span>' : ''}
            </button>`;
        })
        .join('')}
      <div class="dm-sep" role="separator"></div>
      <button type="button" class="dm-item" role="menuitem" id="quick-open-full-settings">管理档案与 API 设置...</button>
    `;

    popover.querySelector('[data-quick-mode="offline"]')?.addEventListener('click', () => {
      saveSettings({ ...state.settings, mode: 'offline' });
      close();
      showToast('已切换至离线规则引擎');
    });
    for (const el of popover.querySelectorAll('[data-quick-profile]')) {
      el.addEventListener('click', () => {
        const pid = el.dataset.quickProfile;
        const target = state.settings.profiles.find((p) => p.id === pid);
        if (!target) return;
        saveSettings({
          ...state.settings,
          mode: 'llm',
          activeProfileId: target.id,
          llmConfig: { ...target.config },
        });
        close();
        showToast(`已切换至档案：${target.name}`);
      });
    }
    popover.querySelector('#quick-open-full-settings')?.addEventListener('click', () => {
      close();
      openSettingsBtn?.click();
    });
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (open) {
      close();
      return;
    }
    open = true;
    render();
    popover.classList.remove('hidden');
    btn.setAttribute('aria-expanded', 'true');
  });

  document.addEventListener('click', (e) => {
    if (open && !btn.contains(e.target) && !popover.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      close();
      btn.focus();
    }
  });
}

async function reloadKnowledge() {
  const res = await fetch('/api/knowledge');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  state.kb = data;
  document.getElementById('nav-patterns-count').textContent = String(data.patterns.length);
  document.getElementById('nav-vocab-count').textContent = String(data.vocabulary.length);
  renderPatternsView(ctx);
  renderLexiconView(ctx);
  positionNavGlider(false);
}

const ctx = {
  state,
  escapeHtml,
  showToast,
  copyText,
  flashCopied,
  switchView,
  saveSettings,
  openSettingsModal: () => document.getElementById('btn-open-settings')?.click(),
  openSettingsToBackup: () => {
    document.getElementById('btn-open-settings')?.click();
    requestAnimationFrame(() => {
      document.getElementById('backup-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  },
  addHistoryEntry,
  persistHistory,
  reloadKnowledge,
  loadIntoWorkbench: (raw, result = null) => {
    switchView('workbench');
    loadPromptIntoWorkbench(raw, result, ctx);
  },
  injectTerm: (term) => {
    switchView('workbench');
    injectTermIntoWorkbench(term, ctx);
  },
  openLinterWithText: (text) => {
    switchView('linter');
    sendToLinter(text, ctx);
  },
};

function initDesktopMenu() {
  const api = window.potetoDesktop;
  if (!api || !api.isDesktop) return;

  const wrap = document.getElementById('desktop-menu-wrap');
  const btn = document.getElementById('btn-desktop-menu');
  const popover = document.getElementById('desktop-menu-popover');
  if (!wrap || !btn || !popover) return;

  document.documentElement.classList.add('is-desktop');
  wrap.classList.remove('hidden');

  let open = false;
  let info = null;

  const closeMenu = () => {
    open = false;
    popover.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  };

  const renderMenu = () => {
    if (!info) {
      popover.innerHTML = '<div class="dm-empty">正在读取桌面端状态...</div>';
      return;
    }
    const lanUrls = Array.isArray(info.lanUrls) ? info.lanUrls : [];
    const localUrl = info.localUrl || `http://127.0.0.1:${info.boundPort || 3456}`;
    popover.innerHTML = `
      <div class="dm-section-label">局域网共享</div>
      <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${Boolean(info.lanEnabled)}" id="dm-toggle-lan">
        <span>开放局域网访问</span>
        <span class="dm-switch ${info.lanEnabled ? 'on' : ''}" aria-hidden="true"></span>
      </button>
      <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.lanReadOnlyKb !== false}" id="dm-toggle-lan-readonly">
        <span class="dm-item-text">
          <span>来宾只读保护（禁改定制库）</span>
          <span class="dm-item-sub">仅本机可增删自定义术语与模板</span>
        </span>
        <span class="dm-switch ${info.lanReadOnlyKb !== false ? 'on' : ''}" aria-hidden="true"></span>
      </button>
      ${
        lanUrls.length > 0
          ? lanUrls
              .map(
                (l) => `
              <button type="button" class="dm-item" role="menuitem" data-dm-copy="${escapeHtml(l.url)}">
                <span class="dm-item-text">
                  <span>${escapeHtml(l.name)}</span>
                  <span class="dm-item-sub">${escapeHtml(l.url)}</span>
                </span>
                <span class="dm-item-action">复制</span>
              </button>`
              )
              .join('')
          : `<div class="dm-empty">${info.lanEnabled ? '未检测到可用的局域网 IPv4 地址' : '当前仅限本机访问'}</div>`
      }
      <button type="button" class="dm-item" role="menuitem" id="dm-open-browser">
        <span class="dm-item-text">
          <span>在默认浏览器打开</span>
          <span class="dm-item-sub">${escapeHtml(localUrl)}</span>
        </span>
      </button>
      <div class="dm-sep" role="separator"></div>
      <div class="dm-section-label">桌面常驻</div>
      <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.minimizeToTray !== false}" id="dm-toggle-tray">
        <span>关闭时最小化到托盘</span>
        <span class="dm-switch ${info.minimizeToTray !== false ? 'on' : ''}" aria-hidden="true"></span>
      </button>
      <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${Boolean(info.openAtLogin)}" id="dm-toggle-autostart">
        <span class="dm-item-text">
          <span>开机静默启动入托盘</span>
          <span class="dm-item-sub">${info.canAutoLaunch === false ? '仅打包版客户端可用' : '登录系统后自动驻留托盘'}</span>
        </span>
        <span class="dm-switch ${info.openAtLogin ? 'on' : ''}" aria-hidden="true"></span>
      </button>
      <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.shortcutEnabled !== false}" id="dm-toggle-shortcut">
        <span class="dm-item-text">
          <span>全局快捷键唤起</span>
          <span class="dm-item-sub">${escapeHtml(info.globalShortcut || 'Alt+Shift+P')}${info.shortcutEnabled && info.shortcutRegistered === false ? ' · 已被占用' : ''}</span>
        </span>
        <span class="dm-switch ${info.shortcutEnabled !== false ? 'on' : ''}" aria-hidden="true"></span>
      </button>
      <div class="dm-sep" role="separator"></div>
      <div class="dm-section-label">工具与数据</div>
      <button type="button" class="dm-item" role="menuitem" id="dm-open-backup">备份 / 导入工作区快照...</button>
      <button type="button" class="dm-item" role="menuitem" data-dm-path="kb">打开知识库目录</button>
      <button type="button" class="dm-item" role="menuitem" data-dm-path="userData">打开应用数据目录</button>
      <button type="button" class="dm-item" role="menuitem" data-dm-win="reload">
        <span>刷新页面</span>
        <span class="dm-item-sub">Ctrl+R</span>
      </button>
      <button type="button" class="dm-item" role="menuitem" data-dm-win="toggleDevTools">
        <span>开发者工具</span>
        <span class="dm-item-sub">F12</span>
      </button>
      <div class="dm-sep" role="separator"></div>
      <button type="button" class="dm-item dm-item-danger" role="menuitem" data-dm-win="quit">
        <span>退出应用</span>
        <span class="dm-item-sub">Ctrl+Q</span>
      </button>
      <div class="dm-footer">
        <span>Poteto Prompt Studio</span>
        <span>v${escapeHtml(info.version || '1.0.0')}</span>
      </div>
    `;

    const toggleLanBtn = document.getElementById('dm-toggle-lan');
    if (toggleLanBtn) {
      toggleLanBtn.addEventListener('click', async () => {
        const res = await api.toggleLan(!info.lanEnabled);
        if (res && res.info) info = res.info;
        renderMenu();
        if (res && res.ok) {
          showToast(info.lanEnabled ? '已开放局域网访问' : '已切换为仅本机访问');
        } else {
          showToast(`切换失败: ${res?.error || '未知错误'}`);
        }
      });
    }
    const toggleLanReadOnlyBtn = document.getElementById('dm-toggle-lan-readonly');
    if (toggleLanReadOnlyBtn && typeof api.toggleLanReadOnly === 'function') {
      toggleLanReadOnlyBtn.addEventListener('click', async () => {
        const res = await api.toggleLanReadOnly(!(info.lanReadOnlyKb !== false));
        if (res && res.info) info = res.info;
        renderMenu();
        await reloadKnowledge();
        showToast(info.lanReadOnlyKb !== false ? '已开启局域网来宾只读保护' : '已允许局域网访客修改定制库');
      });
    }
    const toggleTrayBtn = document.getElementById('dm-toggle-tray');
    if (toggleTrayBtn && typeof api.toggleTray === 'function') {
      toggleTrayBtn.addEventListener('click', async () => {
        const res = await api.toggleTray(!(info.minimizeToTray !== false));
        if (res && res.info) info = res.info;
        renderMenu();
        showToast(info.minimizeToTray !== false ? '已开启关闭最小化到托盘' : '已设为关闭即退出');
      });
    }
    const toggleAutoStartBtn = document.getElementById('dm-toggle-autostart');
    if (toggleAutoStartBtn && typeof api.toggleAutoStart === 'function') {
      toggleAutoStartBtn.addEventListener('click', async () => {
        if (info.canAutoLaunch === false) {
          showToast('仅在打包后的桌面客户端中支持开机自启');
          return;
        }
        const res = await api.toggleAutoStart(!info.openAtLogin);
        if (res && res.info) info = res.info;
        renderMenu();
        if (res && !res.ok && res.error) {
          showToast(res.error);
        } else {
          showToast(info.openAtLogin ? '已开启开机静默启动入托盘' : '已关闭开机自启');
        }
      });
    }
    const openBackupBtn = document.getElementById('dm-open-backup');
    if (openBackupBtn) {
      openBackupBtn.addEventListener('click', () => {
        closeMenu();
        ctx.openSettingsToBackup();
      });
    }
    const toggleShortcutBtn = document.getElementById('dm-toggle-shortcut');
    if (toggleShortcutBtn && typeof api.toggleShortcut === 'function') {
      toggleShortcutBtn.addEventListener('click', async () => {
        const res = await api.toggleShortcut(!(info.shortcutEnabled !== false));
        if (res && res.info) info = res.info;
        renderMenu();
        if (res && res.info?.shortcutEnabled && res.info?.shortcutRegistered === false) {
          showToast('快捷键 Alt+Shift+P 已被其他软件占用');
        } else {
          showToast(info.shortcutEnabled !== false ? '已开启全局快捷键唤起 (Alt+Shift+P)' : '已关闭全局快捷键');
        }
      });
    }
    const openBrowserBtn = document.getElementById('dm-open-browser');
    if (openBrowserBtn) {
      openBrowserBtn.addEventListener('click', () => {
        api.openExternal(localUrl);
        closeMenu();
      });
    }
    for (const el of popover.querySelectorAll('[data-dm-copy]')) {
      el.addEventListener('click', async () => {
        const url = el.dataset.dmCopy;
        await api.copyText(url);
        showToast(`已复制: ${url}`);
        closeMenu();
      });
    }
    for (const el of popover.querySelectorAll('[data-dm-path]')) {
      el.addEventListener('click', async () => {
        const res = await api.openPath(el.dataset.dmPath);
        if (res && !res.ok) showToast(`打开失败: ${res.error}`);
        closeMenu();
      });
    }
    for (const el of popover.querySelectorAll('[data-dm-win]')) {
      el.addEventListener('click', () => {
        api.windowAction(el.dataset.dmWin);
        closeMenu();
      });
    }
  };

  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (open) {
      closeMenu();
      return;
    }
    open = true;
    popover.classList.remove('hidden');
    btn.setAttribute('aria-expanded', 'true');
    renderMenu();
    try {
      info = await api.getInfo();
      if (open) renderMenu();
    } catch {
      popover.innerHTML = '<div class="dm-empty">无法读取桌面端状态</div>';
    }
  });

  document.addEventListener('click', (e) => {
    if (open && !wrap.contains(e.target) && !popover.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
      btn.focus();
    }
  });
}

async function bootstrap() {
  initTheme();
  initDesktopMenu();
  initEngineQuickSwitcher();
  initSettingsModal();
  updateEnginePill();

  for (const btn of document.querySelectorAll('.nav-tab')) {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  }

  // Global keyboard ergonomics: Ctrl+1..4 switches views, Ctrl+K focuses primary input/search
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const key = String(e.key || '').toLowerCase();
    if (key >= '1' && key <= '4') {
      const targetView = VIEW_ORDER[Number(key) - 1];
      if (targetView) {
        e.preventDefault();
        switchView(targetView);
      }
      return;
    }
    if (key === 'k') {
      e.preventDefault();
      const map = {
        workbench: '#raw-prompt-input',
        patterns: '#pattern-search',
        lexicon: '#lex-search',
        linter: '#history-search',
      };
      const el = document.querySelector(map[state.activeView] || '#raw-prompt-input');
      if (el) {
        el.focus();
        if (typeof el.select === 'function' && el.tagName === 'INPUT') el.select();
      }
    }
  });

  const navEl = document.getElementById('nav-tabs');
  if (navEl && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => positionNavGlider(false)).observe(navEl);
  }
  window.addEventListener('resize', () => positionNavGlider(false));

  requestAnimationFrame(() => positionNavGlider(false));
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => positionNavGlider(false));
  }

  try {
    const res = await fetch('/api/knowledge');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.kb = data;
    document.getElementById('nav-patterns-count').textContent = String(data.patterns.length);
    document.getElementById('nav-vocab-count').textContent = String(data.vocabulary.length);
    positionNavGlider(false);
  } catch (err) {
    document.getElementById('view-workbench').innerHTML = `<div class="error-box">无法加载本地知识库: ${escapeHtml(err.message)}。请确认本地服务正常启动。</div>`;
    return;
  }

  renderWorkbench(ctx);
  renderPatternsView(ctx);
  renderLexiconView(ctx);
  renderLinterHistoryView(ctx);

  if (window.potetoDesktop && typeof window.potetoDesktop.onClipboardCheck === 'function') {
    window.potetoDesktop.onClipboardCheck((payload) => {
      handleClipboardCandidate(payload?.text || '', ctx);
    });
  }
}

bootstrap();

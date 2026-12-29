import { renderWorkbench, loadPromptIntoWorkbench, injectTermIntoWorkbench, handleClipboardCandidate } from './workbench.js';
import { renderPatternsView, renderLexiconView } from './library.js';
import { renderLinterHistoryView, sendToLinter } from './linter-history.js';
import { t, isEn, getUiLang, toggleUiLang, applyStaticTranslations } from './i18n.js';

const STORAGE_SETTINGS = 'poteto_studio_settings_v1';
const STORAGE_HISTORY = 'poteto_studio_history_v1';
const STORAGE_THEME = 'poteto_studio_theme_v1';

const REPO_URL = 'https://github.com/Xshaw12138/poteto-prompt-studio';
const ISSUES_URL = `${REPO_URL}/issues`;
const RELEASES_LATEST_URL = `${REPO_URL}/releases/latest`;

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
  presets: [],
  version: '1.1.0',
  authRequired: false,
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
          name: String(p.name || p.config?.model || t('settings.profile.unnamed')).trim() || t('settings.profile.unnamed'),
          config: { ...base, ...(p.config || {}) },
        }))
    : [];
  if (list.length === 0) {
    list.push({
      id: 'default',
      name: fallbackConfig?.model ? t('settings.profile.defaultWithModel', { model: fallbackConfig.model }) : t('settings.profile.defaultName'),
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
    profiles: [{ id: 'default', name: t('settings.profile.defaultName'), config: baseCfg }],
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
    runBtn.textContent = state.settings.mode === 'llm' ? t('engine.btn.llm') : t('engine.btn.offline');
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
    symptoms: result.diagnosis?.symptoms?.map((s) => ({ label: s.label, en: s.en || s.label })) || [],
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

function openExternalUrl(url) {
  if (!/^https?:\/\//i.test(String(url || ''))) return;
  if (window.potetoDesktop && typeof window.potetoDesktop.openExternal === 'function') {
    window.potetoDesktop.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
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
export function flashCopied(btn, label = null, ms = 1500) {
  if (!btn) return;
  const text = label || t('wb.copiedBadge');
  if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
  btn.textContent = text;
  btn.classList.add('is-copied');
  clearTimeout(copiedTimers.get(btn));
  const tid = setTimeout(() => {
    btn.textContent = btn.dataset.origLabel || text;
    delete btn.dataset.origLabel;
    btn.classList.remove('is-copied');
  }, ms);
  copiedTimers.set(btn, tid);
}

export async function copyText(text, label = null, triggerBtn = null) {
  const toastMsg = label || t('wb.copied');
  state.lastAppCopiedText = String(text || '').trim();
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      flashCopied(triggerBtn);
      showToast(toastMsg);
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
    showToast(toastMsg);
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
  if (!dot || !label) return;
  if (state.settings.mode === 'llm' && !window.__POTETO_STATIC_DEMO__) {
    const cfg = state.settings.llmConfig;
    const ctxText = Number(cfg.contextWindowK) > 0 ? `${cfg.contextWindowK}K` : t('engine.pill.auto');
    const outText = Number(cfg.maxOutputK) > 0 ? `${cfg.maxOutputK}K` : t('engine.pill.auto');
    const effortText = cfg.reasoningEffort ? t('engine.pill.effort', { effort: cfg.reasoningEffort }) : '';
    dot.classList.add('llm');
    label.textContent = `LLM: ${cfg.model || t('engine.pill.unconfigured')}`;
    if (pill) pill.title = t('engine.pill.llmTip', { ctx: ctxText, out: outText, effort: effortText });
  } else {
    dot.classList.remove('llm');
    label.textContent = window.__POTETO_STATIC_DEMO__ ? t('engine.offline.demo') : t('engine.offline');
    if (pill) pill.title = t('engine.open.title');
  }
}

function syncSettingsSub() {
  const sub = document.getElementById('settings-sub');
  if (!sub) return;
  sub.textContent = window.__POTETO_STATIC_DEMO__ ? t('settings.sub.demo') : t('settings.sub');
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

function initLanguageToggle() {
  const btn = document.getElementById('btn-lang-toggle');
  if (!btn) return;
  applyStaticTranslations();
  syncSettingsSub();
  btn.addEventListener('click', () => {
    toggleUiLang();
    applyStaticTranslations();
    syncSettingsSub();
    updateEnginePill();
    if (state.kb) {
      renderWorkbench(ctx, { preserveState: true });
      renderPatternsView(ctx);
      renderLexiconView(ctx);
      renderLinterHistoryView(ctx, { forceRerender: true });
    }
    requestAnimationFrame(() => positionNavGlider(false));
    showToast(t('lang.switched'));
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
      name: (profileNameEl.value || '').trim() || modelEl.value.trim() || t('settings.profile.unnamed'),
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
      draftProfiles[idx].name = profileNameEl.value.trim() || t('settings.profile.unnamed');
      const opt = profileSelectEl?.querySelector(`option[value="${draftActiveId}"]`);
      if (opt) opt.textContent = draftProfiles[idx].name;
    });
  }

  if (profileAddBtn) {
    profileAddBtn.addEventListener('click', () => {
      stashCurrentDraftProfile();
      const newId = makeProfileId();
      const copyCfg = buildDraftConfig();
      const newName = t('settings.profile.newName', { n: draftProfiles.length + 1 });
      draftProfiles.push({ id: newId, name: newName, config: copyCfg });
      draftActiveId = newId;
      renderProfileSelect();
      if (profileNameEl) {
        profileNameEl.focus();
        profileNameEl.select();
      }
      showToast(t('settings.profile.created', { name: newName }));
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
      showToast(t('settings.profile.deleted', { name: removed?.name || '' }));
    });
  }

  function clearFetchedModels() {
    fetchedModelsWrap.innerHTML = '';
    fetchedModelsWrap.classList.add('hidden');
  }

  function renderFetchedModels(models, endpoint) {
    fetchedModelsWrap.classList.remove('hidden');
    if (!models.length) {
      fetchedModelsWrap.innerHTML = `<div class="fetched-models-err">${escapeHtml(t('settings.modelsEmpty', { endpoint }))}</div>`;
      return;
    }
    const showFilter = models.length > 12;
    fetchedModelsWrap.innerHTML = `
      <div class="fetched-models-head">
        <span>${escapeHtml(t('settings.modelsCount', { count: models.length }))}</span>
        ${showFilter ? `<input type="text" class="fetched-models-filter" id="fetched-models-filter" placeholder="${escapeHtml(t('settings.modelsFilter'))}" />` : ''}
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
          showToast(t('settings.modelPicked', { model: modelEl.value }));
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
    syncSettingsSub();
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
    toggleKeyBtn.textContent = apiKeyEl.type === 'password' ? t('settings.show') : t('settings.hide');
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
      showToast(t('settings.preset.filled', { name: c.textContent }));
    });
  }

  tempEl.addEventListener('input', () => {
    tempVal.textContent = tempEl.value;
  });

  toggleKeyBtn.addEventListener('click', () => {
    const isPwd = apiKeyEl.type === 'password';
    apiKeyEl.type = isPwd ? 'text' : 'password';
    toggleKeyBtn.textContent = isPwd ? t('settings.hide') : t('settings.show');
  });

  fetchModelsBtn.addEventListener('click', async () => {
    fetchModelsBtn.disabled = true;
    fetchModelsBtn.textContent = t('settings.fetchingModels');
    fetchedModelsWrap.classList.remove('hidden');
    fetchedModelsWrap.innerHTML = `<div class="fetched-models-head">${escapeHtml(t('settings.fetchingModelsMsg'))}</div>`;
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
      fetchedModelsWrap.innerHTML = `<div class="fetched-models-err">${escapeHtml(t('settings.netErr', { err: err.message }))}</div>`;
    } finally {
      fetchModelsBtn.disabled = false;
      fetchModelsBtn.textContent = t('settings.fetchModels');
    }
  });

  testBtn.addEventListener('click', async () => {
    testStatus.textContent = t('settings.testing');
    testStatus.className = 'test-status';
    try {
      const res = await fetch('/api/test-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ llmConfig: buildDraftConfig() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        testStatus.textContent = t('settings.testFail', { err: data.error || res.statusText });
        testStatus.className = 'test-status err';
      } else {
        testStatus.textContent = t('settings.testOk', { preview: data.replyPreview || 'OK' });
        testStatus.className = 'test-status ok';
      }
    } catch (err) {
      testStatus.textContent = t('settings.netErr', { err: err.message });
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
    showToast(draftMode === 'llm' ? t('settings.savedLlm', { name: active.name }) : t('settings.savedOffline'));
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
        } catch {}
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
        showToast(redactApiKeys ? t('settings.backup.exportedRedacted') : t('settings.backup.exportedFull'));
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
          showToast(t('settings.backup.historyImported', { count: state.history.length }));
          return;
        }
        if (data && data.schema === 'poteto_kb_preset_v1' && data.customKb) {
          const kbRes = await fetch('/api/custom-kb', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'import_bulk', item: { mode: 'merge', customKb: data.customKb } }),
          });
          if (kbRes.status === 403) {
            showToast(t('lib.readonlyNotice'));
            return;
          }
          const kbData = await kbRes.json();
          if (!kbRes.ok || !kbData.ok) {
            showToast(kbData.error || t('settings.backup.invalid'));
            return;
          }
          const c = kbData.importedCounts || {};
          const added = (c.terms || 0) + (c.patterns || 0) + (c.banned || 0);
          await reloadKnowledge();
          const packName = isEn() ? (data.name_en || data.name_zh || data.id) : (data.name_zh || data.name_en || data.id);
          showToast(t('settings.backup.presetImported', { name: packName, count: added }));
          return;
        }
        if (!data || data.schema !== 'poteto_workspace_snapshot_v1') {
          showToast(t('settings.backup.invalid'));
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
                name: String(rawP.name || pCfg.model || t('settings.profile.unnamed')),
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
            kbNote = t('settings.backup.kbReadOnly');
          } else if (kbRes.ok) {
            const kbData = await kbRes.json();
            const c = kbData.importedCounts || {};
            kbNote = t('settings.backup.kbNote', { count: (c.terms || 0) + (c.patterns || 0) + (c.banned || 0) });
            await reloadKnowledge();
          }
        }

        showToast(t('settings.backup.restored', { profiles: mergedProfileCount, history: mergedHistoryCount, kbNote }));
      } catch (err) {
        showToast(t('settings.backup.importFail', { err: err.message || 'JSON parse error' }));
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
    const isOffline = state.settings.mode !== 'llm' || Boolean(window.__POTETO_STATIC_DEMO__);
    popover.innerHTML = `
      <div class="dm-section-label">${escapeHtml(t('engine.pop.switch'))}</div>
      <button type="button" class="dm-item" role="menuitemradio" aria-checked="${isOffline}" data-quick-mode="offline">
        <span class="dm-item-text">
          <span>${escapeHtml(t('engine.offline'))}</span>
          <span class="dm-item-sub">${escapeHtml(t('engine.pop.offlineSub'))}</span>
        </span>
        ${isOffline ? `<span class="dm-item-action">${escapeHtml(t('engine.pop.current'))}</span>` : ''}
      </button>
      <div class="dm-sep" role="separator"></div>
      <div class="dm-section-label">${escapeHtml(t('engine.pop.profiles', { count: state.settings.profiles.length }))}</div>
      ${state.settings.profiles
        .map((p) => {
          const active = !isOffline && state.settings.activeProfileId === p.id;
          return `
            <button type="button" class="dm-item" role="menuitemradio" aria-checked="${active}" data-quick-profile="${escapeHtml(p.id)}">
              <span class="dm-item-text">
                <span>${escapeHtml(p.name)}</span>
                <span class="dm-item-sub">${escapeHtml(p.config.model || t('engine.pop.noModel'))}</span>
              </span>
              ${active ? `<span class="dm-item-action">${escapeHtml(t('engine.pop.current'))}</span>` : ''}
            </button>`;
        })
        .join('')}
      <div class="dm-sep" role="separator"></div>
      <button type="button" class="dm-item" role="menuitem" id="quick-open-full-settings">${escapeHtml(t('engine.pop.manage'))}</button>
    `;

    popover.querySelector('[data-quick-mode="offline"]')?.addEventListener('click', () => {
      saveSettings({ ...state.settings, mode: 'offline' });
      close();
      showToast(t('settings.quickOffline'));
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
        showToast(t('settings.quickProfile', { name: target.name }));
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
  t,
  isEn,
  getUiLang,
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

function initAppMenu() {
  const api = window.potetoDesktop && window.potetoDesktop.isDesktop ? window.potetoDesktop : null;
  const isDesktop = Boolean(api);
  const wrap = document.getElementById('desktop-menu-wrap');
  const btn = document.getElementById('btn-desktop-menu');
  const popover = document.getElementById('desktop-menu-popover');
  if (!wrap || !btn || !popover) return;

  if (isDesktop) {
    document.documentElement.classList.add('is-desktop');
  }
  wrap.classList.remove('hidden');

  let open = false;
  let info = null;
  let updateState = null;

  const closeMenu = () => {
    open = false;
    popover.classList.add('hidden');
    btn.setAttribute('aria-expanded', 'false');
  };

  const renderUpdateStatus = () => {
    if (!updateState) return '';
    if (updateState.status === 'checking') {
      return `<div class="dm-update-status" role="status">${escapeHtml(t('menu.checking'))}</div>`;
    }
    if (updateState.status === 'ok') {
      return `<div class="dm-update-status ok" role="status">${escapeHtml(t('menu.upToDate', { version: updateState.version }))}</div>`;
    }
    if (updateState.status === 'has-update') {
      return `<div class="dm-update-status has-update" role="status"><span>${escapeHtml(t('menu.hasUpdate', { latest: updateState.latest, current: updateState.current }))}</span><button type="button" class="btn-ghost-sm dm-update-link" id="dm-open-release">${escapeHtml(t('menu.downloadRelease'))}</button></div>`;
    }
    return `<div class="dm-update-status err" role="status">${escapeHtml(t('menu.updateFail', { error: updateState.error }))}</div>`;
  };

  const renderMenu = () => {
    const versionLabel = info?.version || state.version || '1.1.0';
    const desktopSection = isDesktop && info
      ? (() => {
          const lanUrls = Array.isArray(info.lanUrls) ? info.lanUrls : [];
          const localUrl = info.localUrl || `http://127.0.0.1:${info.boundPort || 3456}`;
          return `
            <div class="dm-section-label">${escapeHtml(t('menu.sec.lan'))}</div>
            <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${Boolean(info.lanEnabled)}" id="dm-toggle-lan">
              <span>${escapeHtml(t('menu.lan.enable'))}</span>
              <span class="dm-switch ${info.lanEnabled ? 'on' : ''}" aria-hidden="true"></span>
            </button>
            <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.lanReadOnlyKb !== false}" id="dm-toggle-lan-readonly">
              <span class="dm-item-text">
                <span>${escapeHtml(t('menu.lan.readonly'))}</span>
                <span class="dm-item-sub">${escapeHtml(t('menu.lan.readonlySub'))}</span>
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
                      <span class="dm-item-action">${escapeHtml(t('menu.lan.copy'))}</span>
                    </button>`
                    )
                    .join('')
                : `<div class="dm-empty">${escapeHtml(info.lanEnabled ? t('menu.lan.none') : t('menu.lan.localOnly'))}</div>`
            }
            <button type="button" class="dm-item" role="menuitem" id="dm-open-browser">
              <span class="dm-item-text">
                <span>${escapeHtml(t('menu.openBrowser'))}</span>
                <span class="dm-item-sub">${escapeHtml(localUrl)}</span>
              </span>
            </button>
            <div class="dm-sep" role="separator"></div>
            <div class="dm-section-label">${escapeHtml(t('menu.sec.desktop'))}</div>
            <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.minimizeToTray !== false}" id="dm-toggle-tray">
              <span>${escapeHtml(t('menu.tray'))}</span>
              <span class="dm-switch ${info.minimizeToTray !== false ? 'on' : ''}" aria-hidden="true"></span>
            </button>
            <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${Boolean(info.openAtLogin)}" id="dm-toggle-autostart">
              <span class="dm-item-text">
                <span>${escapeHtml(t('menu.autostart'))}</span>
                <span class="dm-item-sub">${escapeHtml(info.canAutoLaunch === false ? t('menu.autostartSubDev') : t('menu.autostartSubPackaged'))}</span>
              </span>
              <span class="dm-switch ${info.openAtLogin ? 'on' : ''}" aria-hidden="true"></span>
            </button>
            <button type="button" class="dm-item" role="menuitemcheckbox" aria-checked="${info.shortcutEnabled !== false}" id="dm-toggle-shortcut">
              <span class="dm-item-text">
                <span>${escapeHtml(t('menu.shortcut'))}</span>
                <span class="dm-item-sub">${escapeHtml(info.globalShortcut || 'Alt+Shift+P')}${info.shortcutEnabled && info.shortcutRegistered === false ? escapeHtml(t('menu.shortcutOccupied')) : ''}</span>
              </span>
              <span class="dm-switch ${info.shortcutEnabled !== false ? 'on' : ''}" aria-hidden="true"></span>
            </button>
            <div class="dm-sep" role="separator"></div>
            <div class="dm-section-label">${escapeHtml(t('menu.sec.tools'))}</div>
            <button type="button" class="dm-item" role="menuitem" id="dm-open-backup">${escapeHtml(t('menu.backup'))}</button>
            <button type="button" class="dm-item" role="menuitem" data-dm-path="kb">${escapeHtml(t('menu.openKb'))}</button>
            <button type="button" class="dm-item" role="menuitem" data-dm-path="userData">${escapeHtml(t('menu.openData'))}</button>
            <button type="button" class="dm-item" role="menuitem" data-dm-win="reload">
              <span>${escapeHtml(t('menu.reload'))}</span>
              <span class="dm-item-sub">Ctrl+R</span>
            </button>
            <button type="button" class="dm-item" role="menuitem" data-dm-win="toggleDevTools">
              <span>${escapeHtml(t('menu.devtools'))}</span>
              <span class="dm-item-sub">F12</span>
            </button>
            <div class="dm-sep" role="separator"></div>
          `;
        })()
      : `
        <div class="dm-section-label">${escapeHtml(t('menu.sec.tools'))}</div>
        <button type="button" class="dm-item" role="menuitem" id="dm-open-backup">${escapeHtml(t('menu.backup'))}</button>
        <div class="dm-sep" role="separator"></div>
      `;

    const modeBadge = isDesktop ? '' : ` · ${window.__POTETO_STATIC_DEMO__ ? t('menu.demoBadge') : t('menu.webBadge')}`;

    popover.innerHTML = `
      ${isDesktop && !info ? `<div class="dm-empty">${escapeHtml(t('menu.loading'))}</div>` : desktopSection}
      <div class="dm-section-label">${escapeHtml(t('menu.sec.oss'))}</div>
      <button type="button" class="dm-item" role="menuitem" id="dm-check-update">${escapeHtml(t('menu.checkUpdate'))}</button>
      ${renderUpdateStatus()}
      <button type="button" class="dm-item" role="menuitem" data-dm-ext="${REPO_URL}">${escapeHtml(t('menu.githubRepo'))}</button>
      <button type="button" class="dm-item" role="menuitem" data-dm-ext="${ISSUES_URL}">${escapeHtml(t('menu.reportIssue'))}</button>
      ${isDesktop ? '' : `<button type="button" class="dm-item" role="menuitem" data-dm-ext="${RELEASES_LATEST_URL}">${escapeHtml(t('menu.downloadDesktop'))}</button>`}
      ${
        state.authRequired && !isDesktop
          ? `<div class="dm-sep" role="separator"></div>
             <button type="button" class="dm-item dm-item-danger" role="menuitem" id="dm-auth-logout">${escapeHtml(t('menu.logout'))}</button>`
          : ''
      }
      ${
        isDesktop
          ? `<div class="dm-sep" role="separator"></div>
             <button type="button" class="dm-item dm-item-danger" role="menuitem" data-dm-win="quit">
               <span>${escapeHtml(t('menu.quit'))}</span>
               <span class="dm-item-sub">Ctrl+Q</span>
             </button>`
          : ''
      }
      <div class="dm-footer">
        <span>Poteto Prompt Studio</span>
        <span>v${escapeHtml(versionLabel)}${escapeHtml(modeBadge)}</span>
      </div>
    `;

    document.getElementById('dm-open-backup')?.addEventListener('click', () => {
      closeMenu();
      ctx.openSettingsToBackup();
    });

    document.getElementById('dm-check-update')?.addEventListener('click', async () => {
      updateState = { status: 'checking' };
      renderMenu();
      try {
        const res = await fetch('/api/check-update');
        const data = await res.json();
        if (!res.ok || !data.ok) {
          updateState = { status: 'err', error: data.error || `HTTP ${res.status}` };
        } else if (data.hasUpdate) {
          updateState = {
            status: 'has-update',
            latest: data.latestVersion,
            current: data.currentVersion,
            releaseUrl: data.releaseUrl || RELEASES_LATEST_URL,
          };
        } else {
          updateState = { status: 'ok', version: data.currentVersion || versionLabel };
        }
      } catch (err) {
        updateState = { status: 'err', error: err.message || 'Network error' };
      }
      if (open) renderMenu();
    });

    document.getElementById('dm-open-release')?.addEventListener('click', () => {
      openExternalUrl(updateState?.releaseUrl || RELEASES_LATEST_URL);
      closeMenu();
    });

    document.getElementById('dm-auth-logout')?.addEventListener('click', async () => {
      closeMenu();
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
      state.kb = null;
      showToast(t('menu.loggedOut'));
      openAuthModal();
    });

    for (const el of popover.querySelectorAll('[data-dm-ext]')) {
      el.addEventListener('click', () => {
        openExternalUrl(el.dataset.dmExt);
        closeMenu();
      });
    }

    if (!isDesktop || !info) return;

    const localUrl = info.localUrl || `http://127.0.0.1:${info.boundPort || 3456}`;
    document.getElementById('dm-toggle-lan')?.addEventListener('click', async () => {
      const res = await api.toggleLan(!info.lanEnabled);
      if (res && res.info) info = res.info;
      renderMenu();
      showToast(res && res.ok ? (info.lanEnabled ? t('menu.lan.enable') : t('menu.lan.localOnly')) : String(res?.error || 'Error'));
    });
    document.getElementById('dm-toggle-lan-readonly')?.addEventListener('click', async () => {
      const res = await api.toggleLanReadOnly(!(info.lanReadOnlyKb !== false));
      if (res && res.info) info = res.info;
      renderMenu();
      await reloadKnowledge();
      showToast(info.lanReadOnlyKb !== false ? t('menu.lan.readonly') : t('menu.lan.enable'));
    });
    document.getElementById('dm-toggle-tray')?.addEventListener('click', async () => {
      const res = await api.toggleTray(!(info.minimizeToTray !== false));
      if (res && res.info) info = res.info;
      renderMenu();
      showToast(t('menu.tray'));
    });
    document.getElementById('dm-toggle-autostart')?.addEventListener('click', async () => {
      if (info.canAutoLaunch === false) {
        showToast(t('menu.autostartSubDev'));
        return;
      }
      const res = await api.toggleAutoStart(!info.openAtLogin);
      if (res && res.info) info = res.info;
      renderMenu();
      showToast(res && !res.ok && res.error ? res.error : t('menu.autostart'));
    });
    document.getElementById('dm-toggle-shortcut')?.addEventListener('click', async () => {
      const res = await api.toggleShortcut(!(info.shortcutEnabled !== false));
      if (res && res.info) info = res.info;
      renderMenu();
      if (res && res.info?.shortcutEnabled && res.info?.shortcutRegistered === false) {
        showToast(`${info.globalShortcut || 'Alt+Shift+P'}${t('menu.shortcutOccupied')}`);
      } else {
        showToast(t('menu.shortcut'));
      }
    });
    document.getElementById('dm-open-browser')?.addEventListener('click', () => {
      api.openExternal(localUrl);
      closeMenu();
    });
    for (const el of popover.querySelectorAll('[data-dm-copy]')) {
      el.addEventListener('click', async () => {
        const url = el.dataset.dmCopy;
        await api.copyText(url);
        showToast(`${t('menu.lan.copy')}: ${url}`);
        closeMenu();
      });
    }
    for (const el of popover.querySelectorAll('[data-dm-path]')) {
      el.addEventListener('click', async () => {
        const res = await api.openPath(el.dataset.dmPath);
        if (res && !res.ok) showToast(String(res.error || 'Error'));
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
    if (isDesktop) {
      try {
        info = await api.getInfo();
        if (open) renderMenu();
      } catch {
        popover.innerHTML = `<div class="dm-empty">${escapeHtml(t('menu.loading'))}</div>`;
      }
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

let authBound = false;

function openAuthModal(errorMsg = '') {
  const modal = document.getElementById('auth-modal');
  const input = document.getElementById('auth-password-input');
  const errEl = document.getElementById('auth-error');
  if (!modal) return;
  modal.classList.remove('hidden');
  if (errEl) {
    if (errorMsg) {
      errEl.textContent = errorMsg;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }
  if (input) {
    input.value = '';
    setTimeout(() => input.focus(), 30);
  }
}

function closeAuthModal() {
  document.getElementById('auth-modal')?.classList.add('hidden');
}

function bindAuthForm() {
  if (authBound) return;
  authBound = true;
  const form = document.getElementById('auth-form');
  const input = document.getElementById('auth-password-input');
  const errEl = document.getElementById('auth-error');
  const submitBtn = document.getElementById('btn-auth-submit');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = String(input?.value || '');
    if (!password) {
      if (errEl) {
        errEl.textContent = t('auth.empty');
        errEl.classList.remove('hidden');
      }
      input?.focus();
      return;
    }
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = t('auth.submitting');
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        if (errEl) {
          errEl.textContent = t('auth.invalid');
          errEl.classList.remove('hidden');
        }
        input?.select();
        return;
      }
      closeAuthModal();
      showToast(t('auth.unlocked'));
      await loadWorkspaceData();
    } catch (err) {
      if (errEl) {
        errEl.textContent = String(err?.message || t('auth.invalid'));
        errEl.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = t('auth.submit');
      }
    }
  });
}

async function loadWorkspaceData() {
  try {
    const [kbRes, healthRes, presetsRes] = await Promise.all([
      fetch('/api/knowledge'),
      fetch('/api/health').catch(() => null),
      fetch('/api/presets').catch(() => null),
    ]);
    if (kbRes.status === 401) {
      state.authRequired = true;
      openAuthModal();
      return;
    }
    if (!kbRes.ok) throw new Error(`HTTP ${kbRes.status}`);
    const data = await kbRes.json();
    state.kb = data;
    if (healthRes && healthRes.ok) {
      const h = await healthRes.json().catch(() => null);
      if (h?.version) state.version = h.version;
      if (typeof h?.authRequired === 'boolean') state.authRequired = h.authRequired;
    }
    if (presetsRes && presetsRes.ok) {
      const pr = await presetsRes.json().catch(() => null);
      if (pr?.ok && Array.isArray(pr.presets)) state.presets = pr.presets;
    }
    document.getElementById('nav-patterns-count').textContent = String(data.patterns.length);
    document.getElementById('nav-vocab-count').textContent = String(data.vocabulary.length);
    positionNavGlider(false);
  } catch (err) {
    document.getElementById('view-workbench').innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
    return;
  }

  renderWorkbench(ctx);
  renderPatternsView(ctx);
  renderLexiconView(ctx);
  renderLinterHistoryView(ctx);
}

async function bootstrap() {
  initTheme();
  initLanguageToggle();
  initAppMenu();
  initEngineQuickSwitcher();
  initSettingsModal();
  bindAuthForm();
  updateEnginePill();

  for (const btn of document.querySelectorAll('.nav-tab')) {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  }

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
    const authRes = await fetch('/api/auth/status');
    if (authRes.ok) {
      const auth = await authRes.json().catch(() => null);
      if (auth?.ok) {
        state.authRequired = Boolean(auth.authRequired);
        if (auth.authRequired && !auth.authenticated) {
          openAuthModal();
          return;
        }
      }
    }
  } catch {
    // Fall through to workspace load so real error displays if server is unreachable
  }

  await loadWorkspaceData();

  if (window.potetoDesktop && typeof window.potetoDesktop.onClipboardCheck === 'function') {
    window.potetoDesktop.onClipboardCheck((payload) => {
      handleClipboardCandidate(payload?.text || '', ctx);
    });
  }
}

bootstrap();

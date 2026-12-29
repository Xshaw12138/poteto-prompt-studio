const PRESETS_ZH = [
  { label: '模糊群聊需求', text: '刚刚开会大家说了不少事，还有上次那个导出报错的问题，你顺便帮我一起搞定优化一下。' },
  { label: '保守性能优化', text: '帮我稍微优化一下这个导出接口，有点慢。' },
  { label: '词穷 UI 体验', text: '让这个仪表盘首页更有高级感、更丝滑、更有打击感，也别太乱。' },
  { label: '打补丁修 Bug', text: '我猜肯定是订阅重复导致通知发了两次，你帮我加个 try-catch 和去重补丁跳过报错，最小改动就行。' },
  { label: '通宵大迁移', text: '我要睡了，你帮我把整个项目的状态管理迁移干 4 小时，有问题随时问我。' },
  { label: '重复犯错固化', text: '说了三遍了，记住以后不许直接引用 internal 目录，每次新开会话又犯。' },
  { label: '规则文档瘦身', text: '帮我整理优化一下项目里几百行的 AGENTS.md 和 cursor rules，感觉 AI 越来越笨了。' },
  { label: '通用调研对比', text: '帮我调研对比一下 A 和 B 哪个好。' },
];

const PRESETS_EN = [
  { label: 'Messy chat ask', text: 'After that meeting everyone brought up a bunch of stuff plus the export bug from last time, please just sort it all out and improve it.' },
  { label: 'Timid perf ask', text: 'Make this export endpoint a bit faster, it feels slightly slow.' },
  { label: 'Vague UI polish', text: 'Make this dashboard landing page feel more polished, smoother, and cleaner without getting cluttered.' },
  { label: 'Bandaid bug fix', text: 'I bet duplicate subscriptions sent the notification twice. Just add a quick try-catch and dedupe workaround to skip the error with minimal changes.' },
  { label: 'Overnight migration', text: 'Going to bed now. Migrate our entire state management over the next 4 hours and ask me whenever you get stuck.' },
  { label: 'Recurring mistake', text: 'I have told you three times never to import from internal/ directly, and every fresh session you keep making the same mistake.' },
  { label: 'Bloated AGENTS.md', text: 'Clean up and optimize our bloated 400-line AGENTS.md and cursor rules; the model feels dumber lately.' },
  { label: 'Compare A vs B', text: 'Research and compare option A vs option B and tell me which is better.' },
];

const STORAGE_DRAFT = 'poteto_studio_draft_v1';
const DIFF_LCS_LINE_LIMIT = 400;
const DIFF_LCS_TOKEN_LIMIT = 180;
const TEMPLATE_VAR_RE = /\{\{\s*([A-Za-z0-9_\u4e00-\u9fff-]+)\s*\}\}/g;
const RELEASES_LATEST_URL = 'https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest';

let selectedOperators = new Set();
let manualOpMode = false;
let currentDiffMode = false;
let diffBaseline = 'raw'; // 'raw' | 'prev'
let currentResult = null;
let currentRawPrompt = '';
let activeOutputTab = 'main'; // 'main' | 'en' | 'arena'
let activeAbort = null;
let arenaAbort = null;
let draftTimer = null;
let lastDismissedClipboardText = '';
let rerunPopoverBound = false;
let rerunTriggerEl = null;
let globalCopyShortcutBound = false;
let lastOpts = { domain: 'auto', trm: 'auto', outputLang: '', style: 'standard', promptType: 'user' };

// v1.2 Workbench Pro state
let versionChain = []; // [{ version, note, result }]
let activeVersionIdx = 0;
let templateVarValues = {};
let arenaTestInput = '';
let arenaState = null; // { running, error, modelLabel, a: {...}, b: {...} }

function extractVars(text) {
  const seen = new Set();
  const list = [];
  TEMPLATE_VAR_RE.lastIndex = 0;
  let m;
  while ((m = TEMPLATE_VAR_RE.exec(String(text || ''))) !== null) {
    const name = m[1].trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    list.push(name);
  }
  return list;
}

function applyVars(text, values) {
  return String(text || '').replace(TEMPLATE_VAR_RE, (full, rawName) => {
    const name = String(rawName || '').trim();
    if (!Object.prototype.hasOwnProperty.call(values, name)) return full;
    const v = values[name];
    return v === undefined || v === null || String(v) === '' ? full : String(v);
  });
}

function getArenaProfile(ctx) {
  const profiles = ctx.state.settings.profiles || [];
  const active = profiles.find((p) => p.id === ctx.state.settings.activeProfileId) || profiles[0];
  if (!active || !active.config) return null;
  const cfg = active.config;
  const isLocalOllama = /127\.0\.0\.1|localhost/i.test(String(cfg.baseUrl || ''));
  if (!String(cfg.model || '').trim()) return null;
  if (!String(cfg.apiKey || '').trim() && !isLocalOllama) return null;
  return active;
}

function getPresets(ctx) {
  return ctx.isEn() ? PRESETS_EN : PRESETS_ZH;
}

function closeRerunPopover() {
  const pop = document.getElementById('rerun-popover');
  if (!pop || pop.classList.contains('hidden')) return;
  pop.classList.add('hidden');
  if (rerunTriggerEl) {
    rerunTriggerEl.setAttribute('aria-expanded', 'false');
    rerunTriggerEl = null;
  }
}

function openRerunPopover(triggerBtn, ctx) {
  const pop = document.getElementById('rerun-popover');
  if (!pop || !triggerBtn) return;

  if (!pop.classList.contains('hidden') && rerunTriggerEl === triggerBtn) {
    closeRerunPopover();
    return;
  }

  const isOffline = ctx.state.settings.mode !== 'llm' || Boolean(window.__POTETO_STATIC_DEMO__);
  pop.innerHTML = `
    <div class="dm-section-label">${ctx.escapeHtml(ctx.t('wb.rerun.sec'))}</div>
    <button type="button" class="dm-item" role="menuitem" id="rerun-current">${ctx.escapeHtml(ctx.t('wb.rerun.current'))}</button>
    <div class="dm-sep" role="separator"></div>
    <div class="dm-section-label">${ctx.escapeHtml(ctx.t('wb.rerun.switch'))}</div>
    <button type="button" class="dm-item" role="menuitemradio" aria-checked="${isOffline}" data-rerun-mode="offline">
      <span class="dm-item-text">
        <span>${ctx.escapeHtml(ctx.t('engine.offline'))}</span>
        <span class="dm-item-sub">${ctx.escapeHtml(ctx.t('engine.pop.offlineSub'))}</span>
      </span>
      ${isOffline ? `<span class="dm-item-action">${ctx.escapeHtml(ctx.t('engine.pop.current'))}</span>` : ''}
    </button>
    ${ctx.state.settings.profiles
      .map((p) => {
        const active = !isOffline && ctx.state.settings.activeProfileId === p.id;
        return `
          <button type="button" class="dm-item" role="menuitemradio" aria-checked="${active}" data-rerun-profile="${ctx.escapeHtml(p.id)}">
            <span class="dm-item-text">
              <span>${ctx.escapeHtml(p.name)}</span>
              <span class="dm-item-sub">${ctx.escapeHtml(p.config.model || ctx.t('engine.pop.noModel'))}</span>
            </span>
            ${active ? `<span class="dm-item-action">${ctx.escapeHtml(ctx.t('engine.pop.current'))}</span>` : ''}
          </button>`;
      })
      .join('')}
  `;

  pop.querySelector('#rerun-current')?.addEventListener('click', () => {
    closeRerunPopover();
    runTransform(ctx);
  });
  pop.querySelector('[data-rerun-mode="offline"]')?.addEventListener('click', () => {
    ctx.saveSettings?.({ ...ctx.state.settings, mode: 'offline' });
    closeRerunPopover();
    runTransform(ctx);
  });
  for (const el of pop.querySelectorAll('[data-rerun-profile]')) {
    el.addEventListener('click', () => {
      const target = ctx.state.settings.profiles.find((p) => p.id === el.dataset.rerunProfile);
      if (!target) return;
      ctx.saveSettings?.({
        ...ctx.state.settings,
        mode: 'llm',
        activeProfileId: target.id,
        llmConfig: { ...target.config },
      });
      closeRerunPopover();
      runTransform(ctx);
    });
  }

  const rect = triggerBtn.getBoundingClientRect();
  const topPx = Math.min(window.innerHeight - 140, Math.max(8, Math.round(rect.bottom + 6)));
  const rightPx = Math.min(window.innerWidth - 280, Math.max(8, Math.round(window.innerWidth - rect.right)));
  pop.style.setProperty('--rerun-top', `${topPx}px`);
  pop.style.setProperty('--rerun-right', `${rightPx}px`);
  pop.classList.remove('hidden');
  triggerBtn.setAttribute('aria-expanded', 'true');
  rerunTriggerEl = triggerBtn;

  if (!rerunPopoverBound) {
    rerunPopoverBound = true;
    document.addEventListener('click', (e) => {
      const p = document.getElementById('rerun-popover');
      if (p && !p.classList.contains('hidden') && !p.contains(e.target) && (!rerunTriggerEl || !rerunTriggerEl.contains(e.target))) {
        closeRerunPopover();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeRerunPopover();
    });
    window.addEventListener('scroll', closeRerunPopover, { passive: true });
    window.addEventListener('resize', closeRerunPopover);
  }
}

export function handleClipboardCandidate(text, ctx) {
  const banner = document.getElementById('clipboard-banner');
  const rawInput = document.getElementById('raw-prompt-input');
  if (!banner || !rawInput) return;

  const trimmed = String(text || '').trim();
  const localUrlRe = /^https?:\/\/(?:127\.0\.0\.1|localhost|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i;
  if (
    !trimmed ||
    trimmed.length < 6 ||
    trimmed.length > 8000 ||
    localUrlRe.test(trimmed) ||
    trimmed === String(ctx.state.lastAppCopiedText || '').trim() ||
    trimmed === rawInput.value.trim() ||
    trimmed === lastDismissedClipboardText
  ) {
    return;
  }

  const preview = trimmed.replace(/\s+/g, ' ').slice(0, 64) + (trimmed.length > 64 ? '…' : '');
  banner.innerHTML = `
    <div class="clipboard-banner-text">
      <span class="clipboard-banner-label">${ctx.escapeHtml(ctx.t('wb.clip.label', { count: trimmed.length }))}</span>
      <span class="clipboard-banner-preview">${ctx.escapeHtml(preview)}</span>
    </div>
    <div class="clipboard-banner-actions">
      <button type="button" class="btn-secondary btn-compact-xs" id="btn-clip-fill">${ctx.escapeHtml(ctx.t('wb.clip.fill'))}</button>
      <button type="button" class="btn-primary btn-compact-xs" id="btn-clip-run">${ctx.escapeHtml(ctx.t('wb.clip.run'))}</button>
      <button type="button" class="btn-ghost-sm" id="btn-clip-dismiss">${ctx.escapeHtml(ctx.t('wb.clip.dismiss'))}</button>
    </div>
  `;
  banner.classList.remove('hidden');

  const fillNow = () => {
    rawInput.value = trimmed;
    const countEl = document.getElementById('raw-char-count');
    if (countEl) countEl.textContent = ctx.t('wb.chars', { count: rawInput.value.length });
    pulseInput(rawInput);
    saveDraftNow();
    banner.classList.add('hidden');
    rawInput.focus();
  };

  banner.querySelector('#btn-clip-fill')?.addEventListener('click', () => {
    fillNow();
    ctx.showToast(ctx.t('wb.clip.filled'));
  });
  banner.querySelector('#btn-clip-run')?.addEventListener('click', () => {
    fillNow();
    runTransform(ctx);
  });
  banner.querySelector('#btn-clip-dismiss')?.addEventListener('click', () => {
    lastDismissedClipboardText = trimmed;
    banner.classList.add('hidden');
  });
}

function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_DRAFT) || 'null');
    if (saved && typeof saved === 'object') {
      return {
        rawPrompt: typeof saved.rawPrompt === 'string' ? saved.rawPrompt : '',
        extraContext: typeof saved.extraContext === 'string' ? saved.extraContext : '',
      };
    }
  } catch {}
  return { rawPrompt: '', extraContext: '' };
}

function saveDraftNow() {
  const rawInput = document.getElementById('raw-prompt-input');
  const extraInput = document.getElementById('opt-extra');
  if (!rawInput) return;
  const payload = {
    rawPrompt: rawInput.value,
    extraContext: extraInput ? extraInput.value : '',
  };
  try {
    if (!payload.rawPrompt && !payload.extraContext) {
      localStorage.removeItem(STORAGE_DRAFT);
    } else {
      localStorage.setItem(STORAGE_DRAFT, JSON.stringify(payload));
    }
  } catch {}
}

function scheduleSaveDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraftNow, 220);
}

function tokenizeDiffText(str) {
  return String(str || '').match(/[A-Za-z0-9_]+|[\u4e00-\u9fff]|\s+|./g) || [];
}

function computeLcsOps(a, b) {
  const m = a.length;
  const n = b.length;
  const cols = n + 1;
  const dp = new Uint16Array((m + 1) * cols);
  for (let i = m - 1; i >= 0; i--) {
    const row = i * cols;
    const nextRow = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[row + j] = dp[nextRow + j + 1] + 1;
      else dp[row + j] = dp[nextRow + j] >= dp[row + j + 1] ? dp[nextRow + j] : dp[row + j + 1];
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      ops.push({ type: 'del', text: a[i] });
      i++;
    } else {
      ops.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: 'del', text: a[i++] });
  while (j < n) ops.push({ type: 'add', text: b[j++] });
  return ops;
}

function buildInlineDiffHtml(delLine, addLine, escapeHtml) {
  const aTokens = tokenizeDiffText(delLine);
  const bTokens = tokenizeDiffText(addLine);
  if (aTokens.length > DIFF_LCS_TOKEN_LIMIT || bTokens.length > DIFF_LCS_TOKEN_LIMIT) {
    return {
      delHtml: escapeHtml(delLine),
      addHtml: escapeHtml(addLine),
    };
  }
  const ops = computeLcsOps(aTokens, bTokens);
  let delHtml = '';
  let addHtml = '';
  for (const op of ops) {
    const esc = escapeHtml(op.text);
    if (op.type === 'same') {
      delHtml += esc;
      addHtml += esc;
    } else if (op.type === 'del') {
      delHtml += `<mark class="diff-hl-del">${esc}</mark>`;
    } else {
      addHtml += `<mark class="diff-hl-add">${esc}</mark>`;
    }
  }
  return { delHtml, addHtml };
}

function buildLineDiff(beforeText, afterText) {
  const bLines = String(beforeText || '').split('\n').filter((l) => l.trim().length > 0);
  const aLines = String(afterText || '').split('\n').filter((l) => l.trim().length > 0);
  if (bLines.length > DIFF_LCS_LINE_LIMIT || aLines.length > DIFF_LCS_LINE_LIMIT) {
    const bSet = new Set(bLines);
    const aSet = new Set(aLines);
    return [
      ...bLines.map((line) => ({ type: aSet.has(line) ? 'same' : 'del', text: line })),
      ...aLines.filter((line) => !bSet.has(line)).map((line) => ({ type: 'add', text: line })),
    ];
  }
  return computeLcsOps(bLines, aLines);
}

function renderDiffHtml(diffOps, ctx) {
  const escapeHtml = ctx.escapeHtml;
  let sameCount = 0;
  let delCount = 0;
  let addCount = 0;
  const rows = [];

  for (let i = 0; i < diffOps.length; i++) {
    const cur = diffOps[i];
    if (cur.type === 'same') {
      sameCount++;
      rows.push(`<div class="diff-line same">  ${escapeHtml(cur.text)}</div>`);
    } else if (cur.type === 'del' && i + 1 < diffOps.length && diffOps[i + 1].type === 'add') {
      const next = diffOps[i + 1];
      delCount++;
      addCount++;
      const { delHtml, addHtml } = buildInlineDiffHtml(cur.text, next.text, escapeHtml);
      rows.push(`<div class="diff-line del">- ${delHtml}</div>`);
      rows.push(`<div class="diff-line add">+ ${addHtml}</div>`);
      i++;
    } else if (cur.type === 'del') {
      delCount++;
      rows.push(`<div class="diff-line del">- ${escapeHtml(cur.text)}</div>`);
    } else {
      addCount++;
      rows.push(`<div class="diff-line add">+ ${escapeHtml(cur.text)}</div>`);
    }
  }

  return `
    <div class="diff-summary" role="status">
      <span class="diff-stat-same">${escapeHtml(ctx.t('wb.diff.same', { n: sameCount }))}</span>
      <span class="diff-stat-del">${escapeHtml(ctx.t('wb.diff.del', { n: delCount }))}</span>
      <span class="diff-stat-add">${escapeHtml(ctx.t('wb.diff.add', { n: addCount }))}</span>
    </div>
    ${rows.join('')}
  `;
}

export function renderWorkbench(ctx, { preserveState = false } = {}) {
  const root = document.getElementById('view-workbench');
  const ops = ctx.state.kb?.operators || [];
  const presets = getPresets(ctx);

  const prevRawEl = document.getElementById('raw-prompt-input');
  const prevExtraEl = document.getElementById('opt-extra');
  const preservedRaw = preserveState && prevRawEl ? prevRawEl.value : null;
  const preservedExtra = preserveState && prevExtraEl ? prevExtraEl.value : null;
  const desiredOutLang = preserveState && lastOpts.outputLang ? lastOpts.outputLang : (ctx.isEn() ? 'en' : 'zh');
  if (!preserveState) {
    lastOpts = { domain: 'auto', trm: 'auto', outputLang: desiredOutLang, style: 'standard', promptType: 'user' };
  }

  const pType = lastOpts.promptType || 'user';

  root.innerHTML = `
    <div class="preset-bar">
      <span class="preset-label">${ctx.escapeHtml(ctx.t('wb.presets'))}</span>
      ${presets.map((p, i) => `<button type="button" class="chip" data-preset-idx="${i}">${ctx.escapeHtml(p.label)}</button>`).join('')}
    </div>

    <div class="workbench-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ctx.escapeHtml(ctx.t('wb.rawTitle'))}</h2>
          <div class="card-meta">
            <span id="raw-char-count">${ctx.escapeHtml(ctx.t('wb.chars', { count: 0 }))}</span>
            <button type="button" class="btn-ghost-sm" id="btn-clear-raw">${ctx.escapeHtml(ctx.t('wb.clear'))}</button>
          </div>
        </div>
        <div class="card-body">
          <div id="clipboard-banner" class="clipboard-banner hidden" role="region" aria-label="${ctx.escapeHtml(ctx.t('wb.clip.label', { count: 0 }))}"></div>
          <textarea id="raw-prompt-input" class="prompt-input" placeholder="${ctx.escapeHtml(ctx.t('wb.rawPlaceholder'))}"></textarea>

          <div class="prompt-type-bar" role="group" aria-label="${ctx.escapeHtml(ctx.t('wb.type.label'))}">
            <span class="preset-label">${ctx.escapeHtml(ctx.t('wb.type.label'))}</span>
            ${['user', 'system', 'agent_rules']
              .map(
                (kind) =>
                  `<button type="button" class="prompt-type-btn${pType === kind ? ' active' : ''}" data-prompt-type="${kind}" aria-pressed="${pType === kind}">${ctx.escapeHtml(ctx.t(`wb.type.${kind}`))}</button>`
              )
              .join('')}
          </div>

          <div class="controls-grid">
            <div class="field-group">
              <label for="opt-domain">${ctx.escapeHtml(ctx.t('wb.domain'))}</label>
              <select id="opt-domain">
                <option value="auto">${ctx.escapeHtml(ctx.t('wb.domain.auto'))}</option>
                <option value="coding">${ctx.escapeHtml(ctx.t('wb.domain.coding'))}</option>
                <option value="debugging">${ctx.escapeHtml(ctx.t('wb.domain.debugging'))}</option>
                <option value="architecture">${ctx.escapeHtml(ctx.t('wb.domain.architecture'))}</option>
                <option value="design_ux">${ctx.escapeHtml(ctx.t('wb.domain.design_ux'))}</option>
                <option value="research">${ctx.escapeHtml(ctx.t('wb.domain.research'))}</option>
                <option value="writing">${ctx.escapeHtml(ctx.t('wb.domain.writing'))}</option>
                <option value="automation">${ctx.escapeHtml(ctx.t('wb.domain.automation'))}</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-trm">${ctx.escapeHtml(ctx.t('wb.trm'))}</label>
              <select id="opt-trm">
                <option value="auto">${ctx.escapeHtml(ctx.t('wb.trm.auto'))}</option>
                <option value="low">${ctx.escapeHtml(ctx.t('wb.trm.low'))}</option>
                <option value="medium">${ctx.escapeHtml(ctx.t('wb.trm.medium'))}</option>
                <option value="high">${ctx.escapeHtml(ctx.t('wb.trm.high'))}</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-lang">${ctx.escapeHtml(ctx.t('wb.outLang'))}</label>
              <select id="opt-lang">
                <option value="zh">${ctx.escapeHtml(ctx.t('wb.outLang.zh'))}</option>
                <option value="en">${ctx.escapeHtml(ctx.t('wb.outLang.en'))}</option>
                <option value="bilingual">${ctx.escapeHtml(ctx.t('wb.outLang.bilingual'))}</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-style">${ctx.escapeHtml(ctx.t('wb.style'))}</label>
              <select id="opt-style">
                <option value="standard">${ctx.escapeHtml(ctx.t('wb.style.standard'))}</option>
                <option value="concise">${ctx.escapeHtml(ctx.t('wb.style.concise'))}</option>
                <option value="strict">${ctx.escapeHtml(ctx.t('wb.style.strict'))}</option>
              </select>
            </div>
          </div>

          <details class="disclosure" id="advanced-disclosure">
            <summary>
              <span class="disclosure-title">
                <svg class="disclosure-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <span>${ctx.escapeHtml(ctx.t('wb.advTitle'))}</span>
              </span>
              <span id="op-mode-summary" class="kbd-hint">${ctx.escapeHtml(ctx.t('wb.opAuto'))}</span>
            </summary>
            <div class="disclosure-body">
              <div class="field-group">
                <label for="opt-extra">${ctx.escapeHtml(ctx.t('wb.extraLabel'))}</label>
                <input type="text" id="opt-extra" placeholder="${ctx.escapeHtml(ctx.t('wb.extraPlaceholder'))}" />
              </div>
              <div class="row-between-wrap mt-sm">
                <label class="text-sm-label">${ctx.escapeHtml(ctx.t('wb.opsLabel'))}</label>
                <button type="button" class="btn-ghost-sm" id="btn-reset-ops">${ctx.escapeHtml(ctx.t('wb.resetOps'))}</button>
              </div>
              <div class="op-grid" id="op-selector">
                ${ops
                  .map(
                    (o) => `
                  <label class="op-check${selectedOperators.has(o.id) ? ' selected' : ''}" data-op-id="${ctx.escapeHtml(o.id)}" title="${ctx.escapeHtml(ctx.isEn() ? o.name_zh : o.name_en)}">
                    <input type="checkbox" value="${ctx.escapeHtml(o.id)}"${selectedOperators.has(o.id) ? ' checked' : ''} />
                    <span>${ctx.escapeHtml(ctx.isEn() ? (o.name_en || o.name_zh) : o.name_zh)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>
          </details>

          <div class="action-row">
            <span class="kbd-hint"><kbd class="kbd-key">Ctrl</kbd> + <kbd class="kbd-key">Enter</kbd> ${ctx.escapeHtml(ctx.t('wb.kbdUpgrade'))} · <kbd class="kbd-key">Ctrl</kbd> + <kbd class="kbd-key">Shift</kbd> + <kbd class="kbd-key">C</kbd> ${ctx.escapeHtml(ctx.t('wb.kbdCopy'))}</span>
            <div class="row-gap-md">
              <button type="button" class="btn-secondary hidden" id="btn-cancel-transform">${ctx.escapeHtml(ctx.t('wb.cancel'))}</button>
              <button type="button" class="btn-primary" id="btn-transform">
                ${ctx.escapeHtml(ctx.state.settings.mode === 'llm' && !window.__POTETO_STATIC_DEMO__ ? ctx.t('engine.btn.llm') : ctx.t('engine.btn.offline'))}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="card" id="result-pane">
        <div class="card-header">
          <h2 class="card-title">${ctx.escapeHtml(ctx.t('wb.resultTitle'))}</h2>
          <div class="card-meta" id="result-meta">${ctx.escapeHtml(ctx.t('wb.waiting'))}</div>
        </div>
        <div class="card-body" id="result-body">
          <div class="empty-state">
            <h3>${ctx.escapeHtml(ctx.t('wb.emptyTitle'))}</h3>
            <p>${ctx.escapeHtml(ctx.t('wb.emptyDesc'))}</p>
            <div class="empty-steps">
              <button type="button" class="empty-step-btn" data-empty-preset="1">
                <strong>${ctx.escapeHtml(ctx.t('wb.step1.title'))}</strong>${ctx.escapeHtml(ctx.t('wb.step1.desc'))}
                <span class="empty-step-cta">${ctx.escapeHtml(ctx.t('wb.step1.cta'))}</span>
              </button>
              <button type="button" class="empty-step-btn" data-empty-preset="2">
                <strong>${ctx.escapeHtml(ctx.t('wb.step2.title'))}</strong>${ctx.escapeHtml(ctx.t('wb.step2.desc'))}
                <span class="empty-step-cta">${ctx.escapeHtml(ctx.t('wb.step2.cta'))}</span>
              </button>
              <button type="button" class="empty-step-btn" data-empty-preset="3">
                <strong>${ctx.escapeHtml(ctx.t('wb.step3.title'))}</strong>${ctx.escapeHtml(ctx.t('wb.step3.desc'))}
                <span class="empty-step-cta">${ctx.escapeHtml(ctx.t('wb.step3.cta'))}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const rawInput = document.getElementById('raw-prompt-input');
  const extraInput = document.getElementById('opt-extra');
  const charCount = document.getElementById('raw-char-count');
  const runBtn = document.getElementById('btn-transform');
  const cancelBtn = document.getElementById('btn-cancel-transform');
  const optDomain = document.getElementById('opt-domain');
  const optTrm = document.getElementById('opt-trm');
  const optLang = document.getElementById('opt-lang');
  const optStyle = document.getElementById('opt-style');

  optDomain.value = lastOpts.domain || 'auto';
  optTrm.value = lastOpts.trm || 'auto';
  optLang.value = desiredOutLang;
  optStyle.value = lastOpts.style || 'standard';

  for (const [el, key] of [[optDomain, 'domain'], [optTrm, 'trm'], [optLang, 'outputLang'], [optStyle, 'style']]) {
    el.addEventListener('change', () => {
      lastOpts[key] = el.value;
    });
  }

  for (const typeBtn of root.querySelectorAll('[data-prompt-type]')) {
    typeBtn.addEventListener('click', () => {
      const nextType = typeBtn.dataset.promptType;
      lastOpts.promptType = nextType;
      for (const b of root.querySelectorAll('[data-prompt-type]')) {
        const active = b.dataset.promptType === nextType;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    });
  }

  const opSummary = document.getElementById('op-mode-summary');
  const syncOpSummary = () => {
    if (!opSummary) return;
    const opPart = selectedOperators.size > 0 ? ctx.t('wb.opManual', { count: selectedOperators.size }) : ctx.t('wb.opAuto');
    const extraLen = extraInput ? extraInput.value.trim().length : 0;
    opSummary.textContent = extraLen > 0 ? `${opPart}${ctx.t('wb.opExtra', { count: extraLen })}` : opPart;
  };

  const syncCount = () => {
    charCount.textContent = ctx.t('wb.chars', { count: rawInput.value.length });
  };
  const draft = loadDraft();
  if (preservedRaw !== null) rawInput.value = preservedRaw;
  else if (draft.rawPrompt) rawInput.value = draft.rawPrompt;
  if (extraInput) {
    if (preservedExtra !== null) extraInput.value = preservedExtra;
    else if (draft.extraContext) extraInput.value = draft.extraContext;
  }
  syncCount();
  syncOpSummary();

  rawInput.addEventListener('input', () => {
    syncCount();
    scheduleSaveDraft();
  });
  if (extraInput) {
    extraInput.addEventListener('input', () => {
      syncOpSummary();
      scheduleSaveDraft();
    });
  }
  rawInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runTransform(ctx);
    }
  });

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      if (activeAbort) {
        activeAbort.abort();
        ctx.showToast(ctx.t('wb.cancelled'));
      }
    });
  }

  let undoClearPayload = null;
  let undoClearTimer = null;
  const clearBtn = document.getElementById('btn-clear-raw');
  const resetClearBtn = () => {
    undoClearPayload = null;
    clearTimeout(undoClearTimer);
    clearBtn.textContent = ctx.t('wb.clear');
    clearBtn.classList.remove('btn-undo-active');
  };

  clearBtn.addEventListener('click', () => {
    if (undoClearPayload) {
      rawInput.value = undoClearPayload.raw;
      if (extraInput) extraInput.value = undoClearPayload.extra;
      syncCount();
      syncOpSummary();
      saveDraftNow();
      resetClearBtn();
      rawInput.focus();
      ctx.showToast(ctx.t('wb.undoDone'));
      return;
    }
    const prevRaw = rawInput.value;
    const prevExtra = extraInput ? extraInput.value : '';
    if (!prevRaw && !prevExtra) {
      rawInput.focus();
      return;
    }
    rawInput.value = '';
    if (extraInput) extraInput.value = '';
    syncCount();
    syncOpSummary();
    clearTimeout(draftTimer);
    try {
      localStorage.removeItem(STORAGE_DRAFT);
    } catch {}
    for (const c of root.querySelectorAll('[data-preset-idx]')) c.classList.remove('active');
    undoClearPayload = { raw: prevRaw, extra: prevExtra };
    clearBtn.textContent = ctx.t('wb.undoClear');
    clearBtn.classList.add('btn-undo-active');
    clearTimeout(undoClearTimer);
    undoClearTimer = setTimeout(resetClearBtn, 5000);
    rawInput.focus();
  });

  const applyPreset = (idx) => {
    const p = getPresets(ctx)[idx];
    if (!p) return;
    resetClearBtn();
    for (const c of root.querySelectorAll('[data-preset-idx]')) {
      c.classList.toggle('active', Number(c.dataset.presetIdx) === idx);
    }
    rawInput.value = p.text;
    syncCount();
    pulseInput(rawInput);
    saveDraftNow();
    runTransform(ctx);
  };

  for (const btn of root.querySelectorAll('[data-preset-idx]')) {
    btn.addEventListener('click', () => applyPreset(Number(btn.dataset.presetIdx)));
  }
  for (const btn of root.querySelectorAll('[data-empty-preset]')) {
    btn.addEventListener('click', () => applyPreset(Number(btn.dataset.emptyPreset)));
  }

  if (!globalCopyShortcutBound) {
    globalCopyShortcutBound = true;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'c') {
        if (!currentResult || ctx.state.activeView !== 'workbench') return;
        const text = activeOutputTab === 'en' && currentResult.upgradedPromptEn ? currentResult.upgradedPromptEn : currentResult.upgradedPrompt;
        if (text) {
          e.preventDefault();
          ctx.copyText(text, ctx.t('wb.copied'), document.getElementById('btn-copy-result'));
        }
      }
    });
  }

  const refreshOpLabels = () => {
    for (const el of root.querySelectorAll('.op-check')) {
      const on = selectedOperators.has(el.dataset.opId);
      el.classList.toggle('selected', on);
      el.querySelector('input').checked = on;
    }
    syncOpSummary();
  };

  for (const el of root.querySelectorAll('.op-check')) {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const id = el.dataset.opId;
      if (selectedOperators.has(id)) selectedOperators.delete(id);
      else selectedOperators.add(id);
      manualOpMode = selectedOperators.size > 0;
      refreshOpLabels();
    });
  }

  document.getElementById('btn-reset-ops').addEventListener('click', () => {
    selectedOperators.clear();
    manualOpMode = false;
    refreshOpLabels();
    ctx.showToast(ctx.t('wb.resetOpsDone'));
  });

  runBtn.addEventListener('click', () => runTransform(ctx));

  if (preserveState && currentResult) {
    renderResultPane(ctx, { animateScores: false });
  }
}

function pulseInput(el) {
  if (!el) return;
  el.classList.remove('input-pulse');
  void el.offsetWidth;
  el.classList.add('input-pulse');
}

function animateScoreNumbers(container) {
  if (!container) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const nums = container.querySelectorAll('.score-num[data-target]');
  if (!nums.length) return;
  const duration = 380;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    for (const el of nums) {
      const from = Number(el.dataset.from) || 0;
      const target = Number(el.dataset.target) || 0;
      el.textContent = String(Math.round(from + (target - from) * eased));
    }
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function loadPromptIntoWorkbench(raw, result = null, ctx) {
  const rawInput = document.getElementById('raw-prompt-input');
  if (!rawInput) return;
  rawInput.value = raw || '';
  document.getElementById('raw-char-count').textContent = ctx.t('wb.chars', { count: rawInput.value.length });
  pulseInput(rawInput);
  saveDraftNow();
  if (result) {
    currentRawPrompt = raw || '';
    currentResult = result;
    versionChain = [{ version: 1, note: '', result }];
    activeVersionIdx = 0;
    currentDiffMode = false;
    diffBaseline = 'raw';
    activeOutputTab = 'main';
    arenaState = null;
    if (result.promptType) {
      lastOpts.promptType = result.promptType;
      for (const b of document.querySelectorAll('[data-prompt-type]')) {
        const active = b.dataset.promptType === result.promptType;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    }
    renderResultPane(ctx, { animateScores: true });
  }
  rawInput.focus();
}

export function injectTermIntoWorkbench(term, ctx) {
  const rawInput = document.getElementById('raw-prompt-input');
  if (!rawInput) return;
  const suffix = ctx.isEn()
    ? (rawInput.value.trim() ? ` (anchor with: ${term.term})` : `Apply ${term.term} to design:`)
    : (rawInput.value.trim() ? `（重点考虑：${term.term} / ${term.zh}）` : `请结合 ${term.term}（${term.zh}）来设计：`);
  rawInput.value = `${rawInput.value.trim()}${suffix}`;
  document.getElementById('raw-char-count').textContent = ctx.t('wb.chars', { count: rawInput.value.length });
  pulseInput(rawInput);
  saveDraftNow();
  ctx.showToast(ctx.t('wb.injected', { term: term.term }));
  rawInput.focus();
}

function setFreshResult(rawPrompt, result, ctx) {
  currentRawPrompt = rawPrompt;
  currentResult = result;
  versionChain = [{ version: 1, note: '', result }];
  activeVersionIdx = 0;
  currentDiffMode = false;
  diffBaseline = 'raw';
  activeOutputTab = 'main';
  arenaState = null;
  ctx.state.lastResult = currentResult;
  ctx.addHistoryEntry(rawPrompt, currentResult);
  renderResultPane(ctx, { animateScores: true });
}

async function consumeSseStream(res, processBlock) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\n\n/);
    buffer = blocks.pop() || '';
    for (const blk of blocks) {
      if (blk.trim()) processBlock(blk);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const blk of buffer.split(/\n\n/)) {
      if (blk.trim()) processBlock(blk);
    }
  }
}

async function runTransform(ctx) {
  const rawInput = document.getElementById('raw-prompt-input');
  const rawPrompt = rawInput.value.trim();
  if (!rawPrompt) {
    ctx.showToast(ctx.t('wb.needPrompt'));
    rawInput.focus();
    return;
  }

  saveDraftNow();
  const runBtn = document.getElementById('btn-transform');
  const cancelBtn = document.getElementById('btn-cancel-transform');
  const mode = ctx.state.settings.mode === 'llm' && !window.__POTETO_STATIC_DEMO__ ? 'llm' : 'offline';
  const payload = {
    mode,
    rawPrompt,
    promptType: lastOpts.promptType || 'user',
    domain: document.getElementById('opt-domain').value,
    trm: document.getElementById('opt-trm').value,
    outputLang: document.getElementById('opt-lang').value,
    style: document.getElementById('opt-style').value,
    extraContext: document.getElementById('opt-extra').value.trim(),
    selectedOperators: manualOpMode && selectedOperators.size > 0 ? [...selectedOperators] : null,
    llmConfig: mode === 'llm' ? ctx.state.settings.llmConfig : undefined,
  };

  if (activeAbort) activeAbort.abort();
  const controller = new AbortController();
  activeAbort = controller;

  runBtn.disabled = true;
  if (cancelBtn) cancelBtn.classList.remove('hidden');
  runBtn.innerHTML = `<span class="spinner"></span> ${ctx.escapeHtml(mode === 'llm' ? ctx.t('engine.btn.llmBusy') : ctx.t('engine.btn.offlineBusy'))}`;

  try {
    if (mode === 'llm') {
      const metaEl = document.getElementById('result-meta');
      const bodyEl = document.getElementById('result-body');
      const startTs = performance.now();
      let reasoningText = '';
      let contentText = '';
      let stageLabel = ctx.t('wb.stream.connecting');

      metaEl.textContent = ctx.t('wb.stream.meta');
      bodyEl.innerHTML = `
        <div class="stream-panel">
          <div class="stream-status-row">
            <span class="stream-status-left"><span class="spinner spinner-inline"></span><span id="stream-stage-text">${ctx.escapeHtml(stageLabel)}</span></span>
            <span class="stream-timer" id="stream-timer">0.0s</span>
          </div>
          <details class="stream-reasoning-box hidden" id="stream-reasoning-wrap">
            <summary><span>${ctx.escapeHtml(ctx.t('wb.reasoningLive'))}</span><span class="kbd-hint" id="stream-reason-count">${ctx.escapeHtml(ctx.t('wb.reasoningChars', { n: 0 }))}</span></summary>
            <pre class="stream-reasoning-pre" id="stream-reasoning-pre"></pre>
          </details>
          <div class="output-card hidden" id="stream-content-wrap">
            <div class="output-toolbar">
              <span class="text-toolbar-note">${ctx.escapeHtml(ctx.t('wb.stream.previewNote'))}</span>
              <span class="kbd-hint" id="stream-content-count">${ctx.escapeHtml(ctx.t('wb.reasoningChars', { n: 0 }))}</span>
            </div>
            <pre class="output-pre stream-pre" id="stream-content-pre"></pre>
          </div>
        </div>
      `;

      const stageEl = document.getElementById('stream-stage-text');
      const timerEl = document.getElementById('stream-timer');
      const reasonWrap = document.getElementById('stream-reasoning-wrap');
      const reasonPre = document.getElementById('stream-reasoning-pre');
      const reasonCount = document.getElementById('stream-reason-count');
      const contentWrap = document.getElementById('stream-content-wrap');
      const contentPre = document.getElementById('stream-content-pre');
      const contentCount = document.getElementById('stream-content-count');

      const ticker = setInterval(() => {
        if (timerEl) timerEl.textContent = `${((performance.now() - startTs) / 1000).toFixed(1)}s`;
      }, 150);

      try {
        const res = await fetch('/api/transform-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (res.status === 404 || res.status === 405) {
          if (stageEl) stageEl.textContent = ctx.t('wb.stream.legacy');
          const legacyRes = await fetch('/api/transform', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          const legacyData = await legacyRes.json().catch(() => ({}));
          if (!legacyRes.ok || !legacyData.ok) {
            renderError(legacyData.error || `HTTP ${legacyRes.status}`, ctx);
            return;
          }
          setFreshResult(rawPrompt, legacyData.result, ctx);
          return;
        }
        if (!res.ok || !(res.headers.get('content-type') || '').includes('text/event-stream')) {
          const errData = await res.json().catch(() => ({}));
          renderError(errData.error || `HTTP ${res.status}`, ctx);
          return;
        }

        let finalResult = null;
        let streamError = '';

        await consumeSseStream(res, (blk) => {
          const ev = (blk.match(/^event:\s*(.+)$/m) || [])[1]?.trim() || 'message';
          const dt = (blk.match(/^data:\s*(.+)$/m) || [])[1]?.trim();
          if (!dt) return;
          let obj;
          try { obj = JSON.parse(dt); } catch { return; }
          if (ev === 'status') {
            if (obj.stage === 'connecting') stageLabel = `${ctx.t('wb.stream.connecting')} (${obj.model || 'LLM'})`;
            else if (obj.stage === 'parsing') stageLabel = ctx.t('wb.stream.parsing');
            if (stageEl) stageEl.textContent = stageLabel;
          } else if (ev === 'reasoning') {
            reasoningText += obj.delta || '';
            const n = obj.totalChars || reasoningText.length;
            if (stageEl) stageEl.textContent = ctx.t('wb.stream.thinking', { n });
            if (reasonWrap && reasonPre) {
              reasonWrap.classList.remove('hidden');
              reasonPre.textContent = reasoningText;
              reasonPre.scrollTop = reasonPre.scrollHeight;
            }
            if (reasonCount) reasonCount.textContent = ctx.t('wb.reasoningChars', { n });
          } else if (ev === 'content') {
            contentText += obj.delta || '';
            const n = obj.totalChars || contentText.length;
            if (stageEl) stageEl.textContent = ctx.t('wb.stream.generating', { n });
            if (contentWrap && contentPre) {
              contentWrap.classList.remove('hidden');
              contentPre.textContent = contentText;
              contentPre.scrollTop = contentPre.scrollHeight;
            }
            if (contentCount) contentCount.textContent = ctx.t('wb.reasoningChars', { n });
          } else if (ev === 'done' && obj.ok && obj.result) {
            finalResult = obj.result;
          } else if (ev === 'error') {
            streamError = obj.error || 'Stream error';
          }
        });

        if (streamError) {
          renderError(streamError, ctx);
          return;
        }
        if (!finalResult) {
          renderError(ctx.t('wb.stream.endedEarly'), ctx);
          return;
        }
        setFreshResult(rawPrompt, finalResult, ctx);
      } finally {
        clearInterval(ticker);
      }
      return;
    }

    const res = await fetch('/api/transform', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      renderError(data.error || `HTTP ${res.status}`, ctx);
      return;
    }
    setFreshResult(rawPrompt, data.result, ctx);
  } catch (err) {
    if (err.name !== 'AbortError') {
      renderError(err.message || 'Network error', ctx);
    }
  } finally {
    if (activeAbort === controller) {
      runBtn.disabled = false;
      if (cancelBtn) cancelBtn.classList.add('hidden');
      runBtn.textContent = ctx.state.settings.mode === 'llm' && !window.__POTETO_STATIC_DEMO__ ? ctx.t('engine.btn.llm') : ctx.t('engine.btn.offline');
      activeAbort = null;
    }
  }
}

async function runRefine(ctx, { instruction = '', presetAction = '' } = {}) {
  if (!currentResult) return;
  const trimmedInst = String(instruction || '').trim();
  if (!trimmedInst && !presetAction) {
    ctx.showToast(ctx.t('wb.refine.empty'));
    return;
  }

  const refineBtn = document.getElementById('btn-apply-refine');
  if (refineBtn) {
    refineBtn.disabled = true;
    refineBtn.textContent = ctx.t('wb.refine.busy');
  }

  const mode = ctx.state.settings.mode === 'llm' && !window.__POTETO_STATIC_DEMO__ ? 'llm' : 'offline';
  const payload = {
    mode,
    currentPrompt: activeOutputTab === 'en' && currentResult.upgradedPromptEn ? currentResult.upgradedPromptEn : currentResult.upgradedPrompt,
    rawPrompt: currentRawPrompt,
    instruction: trimmedInst,
    presetAction,
    promptType: currentResult.promptType || lastOpts.promptType || 'user',
    outputLang: document.getElementById('opt-lang')?.value || lastOpts.outputLang || (ctx.isEn() ? 'en' : 'zh'),
    style: document.getElementById('opt-style')?.value || lastOpts.style || 'standard',
    llmConfig: mode === 'llm' ? ctx.state.settings.llmConfig : undefined,
  };

  try {
    const res = await fetch('/api/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.result) {
      ctx.showToast(data.error || `HTTP ${res.status}`);
      return;
    }
    const nextVer = versionChain.length + 1;
    const note = data.result.refinementNote || trimmedInst || presetAction;
    versionChain.push({ version: nextVer, note, result: data.result });
    activeVersionIdx = versionChain.length - 1;
    currentResult = data.result;
    currentDiffMode = false;
    activeOutputTab = 'main';
    arenaState = null;
    ctx.state.lastResult = currentResult;
    if (data.result.promptType) {
      lastOpts.promptType = data.result.promptType;
      for (const b of document.querySelectorAll('[data-prompt-type]')) {
        const active = b.dataset.promptType === data.result.promptType;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    }
    ctx.addHistoryEntry(currentRawPrompt, currentResult);
    renderResultPane(ctx, { animateScores: true });
    ctx.showToast(ctx.t('wb.refine.done', { n: nextVer }));
  } catch (err) {
    ctx.showToast(err.message || 'Refine failed');
  } finally {
    const btnNow = document.getElementById('btn-apply-refine');
    if (btnNow) {
      btnNow.disabled = false;
      btnNow.textContent = ctx.t('wb.refine.btn');
    }
  }
}

async function runArena(ctx) {
  if (!currentResult) return;
  const profile = getArenaProfile(ctx);
  if (!profile || window.__POTETO_STATIC_DEMO__) return;

  if (arenaAbort) arenaAbort.abort();
  const controller = new AbortController();
  arenaAbort = controller;

  const baseUpgraded = currentResult.upgradedPrompt;
  const promptA = applyVars(currentRawPrompt, templateVarValues);
  const promptB = applyVars(baseUpgraded, templateVarValues);
  const promptType = currentResult.promptType || lastOpts.promptType || 'user';

  arenaState = {
    running: true,
    error: '',
    modelLabel: `${profile.name} (${profile.config.model})`,
    a: { status: 'running', content: '', metrics: null, lint: null, error: '' },
    b: { status: 'running', content: '', metrics: null, lint: null, error: '' },
  };
  renderResultPane(ctx);

  const updateSideDom = (side) => {
    const s = arenaState?.[side];
    if (!s) return;
    const outEl = document.getElementById(`arena-out-${side}`);
    const statsEl = document.getElementById(`arena-stats-${side}`);
    if (outEl) {
      outEl.classList.remove('is-muted', 'is-err');
      if (s.error) {
        outEl.classList.add('is-err');
        outEl.textContent = s.error;
      } else if (s.content) {
        outEl.textContent = s.content;
        outEl.scrollTop = outEl.scrollHeight;
      } else {
        outEl.classList.add('is-muted');
        outEl.textContent = ctx.t('wb.arena.connecting');
      }
    }
    if (statsEl && s.status === 'done') {
      statsEl.innerHTML = renderArenaSideStats(side, ctx);
    }
  };

  try {
    const res = await fetch('/api/arena-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptA,
        promptB,
        promptType,
        testInput: arenaTestInput,
        llmConfig: profile.config,
      }),
      signal: controller.signal,
    });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('text/event-stream')) {
      const errData = await res.json().catch(() => ({}));
      arenaState.running = false;
      arenaState.error = errData.error || `HTTP ${res.status}`;
      renderResultPane(ctx);
      return;
    }

    await consumeSseStream(res, (blk) => {
      const ev = (blk.match(/^event:\s*(.+)$/m) || [])[1]?.trim() || 'message';
      const dt = (blk.match(/^data:\s*(.+)$/m) || [])[1]?.trim();
      if (!dt) return;
      let obj;
      try { obj = JSON.parse(dt); } catch { return; }
      if (ev === 'side_content' && (obj.side === 'a' || obj.side === 'b')) {
        arenaState[obj.side].content += obj.delta || '';
        updateSideDom(obj.side);
      } else if (ev === 'side_done' && (obj.side === 'a' || obj.side === 'b')) {
        arenaState[obj.side] = {
          status: 'done',
          content: obj.content || arenaState[obj.side].content,
          metrics: obj.metrics || null,
          lint: obj.lint || null,
          error: '',
        };
        updateSideDom(obj.side);
        if (obj.side === 'a' || obj.side === 'b') {
          const other = obj.side === 'a' ? 'b' : 'a';
          if (arenaState[other]?.status === 'done') {
            const se = document.getElementById(`arena-stats-${other}`);
            if (se) se.innerHTML = renderArenaSideStats(other, ctx);
          }
        }
      } else if (ev === 'side_error' && (obj.side === 'a' || obj.side === 'b')) {
        arenaState[obj.side] = {
          status: 'error',
          content: '',
          metrics: obj.metrics || null,
          lint: null,
          error: obj.error || 'Error',
        };
        updateSideDom(obj.side);
      } else if (ev === 'error') {
        arenaState.error = obj.error || 'Arena error';
      }
    });
  } catch (err) {
    if (err.name !== 'AbortError' && arenaState) {
      arenaState.error = err.message || 'Network error';
    }
  } finally {
    if (arenaAbort === controller) {
      arenaAbort = null;
      if (arenaState) arenaState.running = false;
      renderResultPane(ctx);
    }
  }
}

function renderArenaSideStats(side, ctx) {
  const s = arenaState?.[side];
  if (!s || s.status !== 'done') return '';
  const badges = [];
  if (s.metrics && Number.isFinite(s.metrics.elapsedMs)) {
    const tStr = s.metrics.elapsedMs >= 1000 ? `${(s.metrics.elapsedMs / 1000).toFixed(1)}s` : `${s.metrics.elapsedMs}ms`;
    const tok = s.metrics.usage?.totalTokens > 0 ? ` · ${s.metrics.usage.totalTokens}t` : '';
    badges.push(`<span class="badge">${ctx.escapeHtml(tStr + tok)}</span>`);
  }
  if (s.lint && Number.isFinite(s.lint.score)) {
    const cls = s.lint.errorCount > 0 ? 'err' : s.lint.warnCount > 0 ? 'warn' : 'ok';
    let extra = '';
    if (side === 'b' && arenaState?.a?.lint && Number.isFinite(arenaState.a.lint.score)) {
      const diff = s.lint.score - arenaState.a.lint.score;
      if (diff !== 0) extra = ` (${diff > 0 ? '+' : ''}${diff})`;
    }
    badges.push(`<span class="badge ${cls}">${ctx.escapeHtml(ctx.t('wb.arena.cleanScore', { score: s.lint.score }) + extra)}</span>`);
  }
  return badges.join('');
}

function renderArenaHtml(ctx) {
  const isDemo = Boolean(window.__POTETO_STATIC_DEMO__);
  const profile = getArenaProfile(ctx);
  if (isDemo || !profile) {
    return `
      <div class="arena-panel">
        <div class="arena-notice">
          <div>${ctx.escapeHtml(isDemo ? ctx.t('wb.arena.demoNotice') : ctx.t('wb.arena.needLlm'))}</div>
          <div class="row-gap-sm">
            ${
              isDemo
                ? `<button type="button" class="btn-primary btn-compact-md" id="btn-arena-download">${ctx.escapeHtml(ctx.t('wb.arena.downloadDesktop'))}</button>`
                : `<button type="button" class="btn-primary btn-compact-md" id="btn-arena-settings">${ctx.escapeHtml(ctx.t('wb.arena.openSettings'))}</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  const pType = currentResult?.promptType || lastOpts.promptType || 'user';
  const showTestInput = pType === 'system' || pType === 'agent_rules';
  const running = Boolean(arenaState?.running);
  const a = arenaState?.a;
  const b = arenaState?.b;

  const sideBody = (side, data) => {
    if (!data) return `<pre class="arena-output is-muted" id="arena-out-${side}">${ctx.escapeHtml(ctx.t('wb.arena.waiting'))}</pre>`;
    if (data.error) return `<pre class="arena-output is-err" id="arena-out-${side}">${ctx.escapeHtml(ctx.t('wb.arena.failed', { err: data.error }))}</pre>`;
    if (!data.content) return `<pre class="arena-output is-muted" id="arena-out-${side}">${ctx.escapeHtml(ctx.t('wb.arena.connecting'))}</pre>`;
    return `<pre class="arena-output" id="arena-out-${side}">${ctx.escapeHtml(data.content)}</pre>`;
  };

  return `
    <div class="arena-panel">
      <div class="arena-toolbar">
        <span class="arena-meta">${ctx.escapeHtml(ctx.t('wb.arena.model', { name: profile.name, model: profile.config.model }))}</span>
        <div class="row-gap-sm">
          ${running ? `<button type="button" class="btn-secondary btn-compact-xs" id="btn-arena-cancel">${ctx.escapeHtml(ctx.t('wb.arena.cancel'))}</button>` : ''}
          <button type="button" class="btn-primary btn-compact-xs" id="btn-arena-run"${running ? ' disabled' : ''}>
            ${running ? `<span class="spinner spinner-inline"></span> ${ctx.escapeHtml(ctx.t('wb.arena.running'))}` : ctx.escapeHtml(arenaState ? ctx.t('wb.arena.rerun') : ctx.t('wb.arena.run'))}
          </button>
        </div>
      </div>
      ${
        showTestInput
          ? `<div class="arena-test-row">
              <label for="arena-test-input">${ctx.escapeHtml(ctx.t('wb.arena.testLabel'))}</label>
              <input type="text" id="arena-test-input" placeholder="${ctx.escapeHtml(ctx.t('wb.arena.testPh'))}" value="${ctx.escapeHtml(arenaTestInput)}" />
            </div>`
          : ''
      }
      ${arenaState?.error ? `<div class="error-box">${ctx.escapeHtml(arenaState.error)}</div>` : ''}
      <div class="arena-grid">
        <div class="arena-col">
          <div class="arena-col-head">
            <span>${ctx.escapeHtml(ctx.t('wb.arena.sideA'))}</span>
            <div class="arena-col-stats">
              <span id="arena-stats-a">${renderArenaSideStats('a', ctx)}</span>
              ${a?.content ? `<button type="button" class="btn-ghost-sm" id="btn-copy-arena-a">${ctx.escapeHtml(ctx.t('wb.arena.copyA'))}</button>` : ''}
            </div>
          </div>
          ${sideBody('a', a)}
        </div>
        <div class="arena-col">
          <div class="arena-col-head">
            <span>${ctx.escapeHtml(ctx.t('wb.arena.sideB'))}</span>
            <div class="arena-col-stats">
              <span id="arena-stats-b">${renderArenaSideStats('b', ctx)}</span>
              ${b?.content ? `<button type="button" class="btn-ghost-sm" id="btn-copy-arena-b">${ctx.escapeHtml(ctx.t('wb.arena.copyB'))}</button>` : ''}
            </div>
          </div>
          ${sideBody('b', b)}
        </div>
      </div>
    </div>
  `;
}

function renderError(msg, ctx) {
  const hasMultiProfiles = (ctx.state.settings.profiles || []).length > 1;
  document.getElementById('result-meta').textContent = ctx.t('wb.errorMeta');
  document.getElementById('result-body').innerHTML = `
    <div class="error-box">
      <strong>${ctx.escapeHtml(ctx.t('wb.errorTitle'))}</strong>: ${ctx.escapeHtml(msg)}
    </div>
    <div class="row-gap-md">
      <button type="button" class="btn-secondary" id="btn-fallback-offline">${ctx.escapeHtml(ctx.t('wb.retryOffline'))}</button>
      ${hasMultiProfiles ? `<button type="button" class="btn-secondary" id="btn-error-rerun" aria-haspopup="menu" aria-expanded="false">${ctx.escapeHtml(ctx.t('wb.rerunBtn'))}</button>` : ''}
      <button type="button" class="btn-primary btn-compact-md" id="btn-error-open-settings">${ctx.escapeHtml(ctx.t('wb.openSettings'))}</button>
    </div>
  `;
  document.getElementById('btn-fallback-offline').addEventListener('click', () => {
    const prev = ctx.state.settings.mode;
    ctx.state.settings.mode = 'offline';
    runTransform(ctx).finally(() => {
      ctx.state.settings.mode = prev;
    });
  });
  const errRerunBtn = document.getElementById('btn-error-rerun');
  if (errRerunBtn) {
    errRerunBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRerunPopover(errRerunBtn, ctx);
    });
  }
  document.getElementById('btn-error-open-settings').addEventListener('click', () => {
    ctx.openSettingsModal?.();
  });
}

function renderScoreBox(label, before, after, tip = '') {
  const delta = after - before;
  const deltaText = delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '';
  return `
    <div class="score-box"${tip ? ` title="${tip}"` : ''}>
      <span class="lbl">${label}</span>
      <span class="val"><span class="score-num" data-from="${before}" data-target="${after}">${after}</span>${deltaText ? `<span class="delta${delta < 0 ? ' neg' : ''}">${deltaText}</span>` : ''}</span>
    </div>
  `;
}

function renderResultPane(ctx, { animateScores = false } = {}) {
  const r = currentResult;
  if (!r) return;

  const metaEl = document.getElementById('result-meta');
  const bodyEl = document.getElementById('result-body');

  const trmLabel = ctx.t(`wb.trmTag.${r.diagnosis.trm}`);
  const domainLabel = ctx.t(`wb.domain.${r.diagnosis.domain}`);
  const typeLabel = ctx.t(`wb.type.${r.promptType || 'user'}`);

  const metrics = r.metrics || null;
  let metricsHtml = '';
  if (metrics && Number.isFinite(metrics.elapsedMs)) {
    const timeStr = metrics.elapsedMs >= 1000 ? `${(metrics.elapsedMs / 1000).toFixed(1)}s` : `${metrics.elapsedMs}ms`;
    const u = metrics.usage;
    const tokStr = u && u.totalTokens > 0 ? ` · ${u.totalTokens} tok` : '';
    const tokTip =
      u && u.totalTokens > 0
        ? `in ${u.promptTokens} / out ${u.completionTokens}${u.reasoningTokens ? ` / reasoning ${u.reasoningTokens}` : ''}`
        : timeStr;
    metricsHtml = ` <span class="metrics-pill" title="${ctx.escapeHtml(tokTip)}">${ctx.escapeHtml(`${timeStr}${tokStr}`)}</span>`;
  }

  metaEl.innerHTML = `${r.mode === 'llm' ? ctx.escapeHtml(r.providerUsed || 'LLM') : ctx.escapeHtml(ctx.t('wb.offlineEngine'))} · ${ctx.escapeHtml(ctx.t('wb.overall'))} ${r.scores.before.total} → <strong>${r.scores.after.total}</strong>${metricsHtml}`;

  const lintAfter = r.lint?.after || { clean: true, errorCount: 0, warnCount: 0, score: 100 };
  const lintBadgeClass = lintAfter.errorCount > 0 ? 'err' : lintAfter.warnCount > 0 ? 'warn' : 'ok';
  const lintBadgeText = lintAfter.errorCount > 0
    ? ctx.t('wb.lintErr', { err: lintAfter.errorCount, warn: lintAfter.warnCount })
    : lintAfter.warnCount > 0
      ? ctx.t('wb.lintWarn', { score: lintAfter.score, warn: lintAfter.warnCount })
      : ctx.t('wb.lintOk', { score: lintAfter.score });

  const displayedText =
    activeOutputTab === 'en' && r.upgradedPromptEn ? r.upgradedPromptEn : r.upgradedPrompt;

  const detectedVars = extractVars(displayedText);
  const canDiffPrev = versionChain.length > 1 && activeVersionIdx > 0;
  const effectiveDiffBaseline = diffBaseline === 'prev' && canDiffPrev ? 'prev' : 'raw';
  const diffSourceText =
    effectiveDiffBaseline === 'prev'
      ? versionChain[activeVersionIdx - 1].result.upgradedPrompt
      : currentRawPrompt;
  const diffLines = currentDiffMode ? buildLineDiff(diffSourceText, displayedText) : [];

  const langToggleChip = ctx.isEn()
    ? { action: 'to_zh', label: ctx.t('wb.refine.to_zh') }
    : { action: 'to_en', label: ctx.t('wb.refine.to_en') };
  const typeToggleChip =
    (r.promptType || 'user') === 'system'
      ? { action: 'to_rules', label: ctx.t('wb.refine.to_rules') }
      : { action: 'to_system', label: ctx.t('wb.refine.to_system') };

  bodyEl.innerHTML = `
    ${(r.diagnosis.brakes || [])
      .map(
        (b) => `<div class="brake-banner ${b.severity === 'info' ? 'info' : ''}"><strong>${ctx.escapeHtml(b.title)}:</strong> ${ctx.escapeHtml(b.message)}</div>`
      )
      .join('')}

    <div class="diag-strip">
      ${r.promptType && r.promptType !== 'user' ? `<span class="badge">${ctx.escapeHtml(typeLabel)}</span>` : ''}
      ${r.diagnosis.symptoms
        .map((s) => `<span class="badge accent" title="${ctx.escapeHtml(s.desc)}">${ctx.escapeHtml(ctx.isEn() ? (s.en || s.label) : s.label)}</span>`)
        .join('')}
      <span class="badge">${ctx.escapeHtml(domainLabel)}</span>
      <span class="badge">${ctx.escapeHtml(trmLabel)}</span>
      <span class="badge ${lintBadgeClass}">${ctx.escapeHtml(lintBadgeText)}</span>
    </div>

    <div class="score-row">
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.overall')), r.scores.before.total, r.scores.after.total, ctx.escapeHtml(ctx.t('wb.tip.overall')))}
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.intent')), r.scores.before.intent, r.scores.after.intent, ctx.escapeHtml(ctx.t('wb.tip.intent')))}
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.depth')), r.scores.before.depth, r.scores.after.depth, ctx.escapeHtml(ctx.t('wb.tip.depth')))}
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.verification')), r.scores.before.verification, r.scores.after.verification, ctx.escapeHtml(ctx.t('wb.tip.verification')))}
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.antiSlop')), r.scores.before.antiSlop, r.scores.after.antiSlop, ctx.escapeHtml(ctx.t('wb.tip.antiSlop')))}
      ${renderScoreBox(ctx.escapeHtml(ctx.t('wb.autonomy')), r.scores.before.autonomyBalance, r.scores.after.autonomyBalance, ctx.escapeHtml(ctx.t('wb.tip.autonomy')))}
    </div>

    ${
      versionChain.length > 1
        ? `<div class="version-strip" role="group" aria-label="${ctx.escapeHtml(ctx.t('wb.ver.label'))}">
            <div class="version-pills">
              <span class="preset-label">${ctx.escapeHtml(ctx.t('wb.ver.label'))}</span>
              ${versionChain
                .map(
                  (item, idx) =>
                    `<button type="button" class="version-pill${idx === activeVersionIdx ? ' active' : ''}" data-ver-idx="${idx}" title="${ctx.escapeHtml(item.note || ctx.t('wb.ver.initial'))}">v${item.version}${item.note ? ` · ${ctx.escapeHtml(item.note.slice(0, 12))}` : ''}</button>`
                )
                .join('')}
            </div>
            ${
              currentDiffMode && canDiffPrev
                ? `<div class="diff-base-toggle">
                    <button type="button" class="chip${effectiveDiffBaseline === 'raw' ? ' active' : ''}" data-diff-base="raw">${ctx.escapeHtml(ctx.t('wb.ver.diffRaw'))}</button>
                    <button type="button" class="chip${effectiveDiffBaseline === 'prev' ? ' active' : ''}" data-diff-base="prev">${ctx.escapeHtml(ctx.t('wb.ver.diffPrev', { n: versionChain[activeVersionIdx - 1].version }))}</button>
                  </div>`
                : ''
            }
          </div>`
        : ''
    }

    <div class="output-card">
      <div class="output-toolbar">
        <div class="toolbar-group">
          <button type="button" class="chip ${!currentDiffMode && activeOutputTab === 'main' ? 'active' : ''}" id="btn-tab-main">${ctx.escapeHtml(ctx.t('wb.tab.main'))}</button>
          ${r.upgradedPromptEn && r.upgradedPromptEn !== r.upgradedPrompt ? `<button type="button" class="chip ${!currentDiffMode && activeOutputTab === 'en' ? 'active' : ''}" id="btn-tab-en">${ctx.escapeHtml(ctx.t('wb.tab.en'))}</button>` : ''}
          <button type="button" class="chip ${currentDiffMode ? 'active' : ''}" id="btn-toggle-diff">${ctx.escapeHtml(ctx.t('wb.tab.diff'))}</button>
          <button type="button" class="chip ${!currentDiffMode && activeOutputTab === 'arena' ? 'active' : ''}" id="btn-tab-arena">${ctx.escapeHtml(ctx.t('wb.tab.arena'))}</button>
        </div>
        <div class="toolbar-group">
          ${lintAfter.errorCount > 0 || lintAfter.warnCount > 0 ? `<button type="button" class="btn-secondary" id="btn-autoclean-out">${ctx.escapeHtml(ctx.t('wb.autoclean'))}</button>` : ''}
          <button type="button" class="btn-secondary" id="btn-rerun-menu" aria-haspopup="menu" aria-expanded="false">${ctx.escapeHtml(ctx.t('wb.rerunBtn'))}</button>
          <button type="button" class="btn-secondary" id="btn-use-as-draft" title="${ctx.escapeHtml(ctx.t('wb.useDraftTitle'))}">${ctx.escapeHtml(ctx.t('wb.useDraft'))}</button>
          <button type="button" class="btn-secondary" id="btn-send-linter">${ctx.escapeHtml(ctx.t('wb.sendLinter'))}</button>
          <button type="button" class="btn-primary btn-compact-md" id="btn-copy-result">${ctx.escapeHtml(ctx.t('wb.copyOne'))}</button>
        </div>
      </div>
      ${
        activeOutputTab === 'arena' && !currentDiffMode
          ? renderArenaHtml(ctx)
          : currentDiffMode
            ? `<div class="diff-view">${renderDiffHtml(diffLines, ctx)}</div>`
            : `<pre class="output-pre" id="upgraded-output-text">${ctx.escapeHtml(displayedText)}</pre>`
      }
    </div>

    ${
      detectedVars.length > 0 && activeOutputTab !== 'arena'
        ? `<div class="vars-panel">
            <div class="vars-head">
              <span class="vars-title">${ctx.escapeHtml(ctx.t('wb.vars.title'))} (${detectedVars.length})</span>
              <div class="row-gap-sm">
                <button type="button" class="btn-ghost-sm" id="btn-clear-vars">${ctx.escapeHtml(ctx.t('wb.vars.clear'))}</button>
                <button type="button" class="btn-primary btn-compact-xs" id="btn-copy-filled">${ctx.escapeHtml(ctx.t('wb.vars.copyFilled'))}</button>
              </div>
            </div>
            <div class="vars-hint">${ctx.escapeHtml(ctx.t('wb.vars.hint'))}</div>
            <div class="vars-grid">
              ${detectedVars
                .map(
                  (name) => `
                  <div class="var-field">
                    <label for="var-input-${ctx.escapeHtml(name)}">{{${ctx.escapeHtml(name)}}}</label>
                    <input type="text" id="var-input-${ctx.escapeHtml(name)}" data-var-name="${ctx.escapeHtml(name)}" value="${ctx.escapeHtml(templateVarValues[name] || '')}" placeholder="${ctx.escapeHtml(ctx.t('wb.vars.placeholder', { name }))}" />
                  </div>`
                )
                .join('')}
            </div>
          </div>`
        : ''
    }

    ${
      activeOutputTab !== 'arena'
        ? `<div class="refine-bar">
            <div class="refine-chips">
              <span class="preset-label">${ctx.escapeHtml(ctx.t('wb.refine.label'))}</span>
              <button type="button" class="chip" data-refine-preset="shorter">${ctx.escapeHtml(ctx.t('wb.refine.shorter'))}</button>
              <button type="button" class="chip" data-refine-preset="guardrails">${ctx.escapeHtml(ctx.t('wb.refine.guardrails'))}</button>
              <button type="button" class="chip" data-refine-preset="${langToggleChip.action}">${ctx.escapeHtml(langToggleChip.label)}</button>
              <button type="button" class="chip" data-refine-preset="unslop">${ctx.escapeHtml(ctx.t('wb.refine.unslop'))}</button>
              <button type="button" class="chip" data-refine-preset="${typeToggleChip.action}">${ctx.escapeHtml(typeToggleChip.label)}</button>
            </div>
            <div class="refine-input-row">
              <input type="text" id="refine-instruction-input" placeholder="${ctx.escapeHtml(ctx.t('wb.refine.placeholder'))}" aria-label="${ctx.escapeHtml(ctx.t('wb.refine.aria'))}" />
              <button type="button" class="btn-secondary btn-compact-xs" id="btn-apply-refine">${ctx.escapeHtml(ctx.t('wb.refine.btn'))}</button>
            </div>
          </div>`
        : ''
    }

    ${
      r.reasoningSummary
        ? `<details class="stream-reasoning-box mb-md">
            <summary><span>${ctx.escapeHtml(ctx.t('wb.reasoningFolded'))}</span><span class="kbd-hint">${ctx.escapeHtml(ctx.t('wb.reasoningChars', { n: r.reasoningSummary.length }))}</span></summary>
            <pre class="stream-reasoning-pre">${ctx.escapeHtml(r.reasoningSummary)}</pre>
          </details>`
        : ''
    }

    <div class="diag-strip mb-sm">
      <span class="preset-label">${ctx.escapeHtml(ctx.t('wb.opsUsed'))}</span>
      ${r.operatorsUsed.map((o) => `<span class="badge">${ctx.escapeHtml(ctx.isEn() ? (o.name_en || o.name_zh) : o.name_zh)}</span>`).join('')}
    </div>

    <div class="breakdown-grid">
      <div class="mini-panel">
        <h4>${ctx.escapeHtml(ctx.t('wb.addTitle'))}</h4>
        <ul class="mini-list">
          ${(r.changes.added.length ? r.changes.added : [ctx.t('wb.addFallback')]).map((a) => `<li>${ctx.escapeHtml(a)}</li>`).join('')}
        </ul>
      </div>
      <div class="mini-panel">
        <h4>${ctx.escapeHtml(ctx.t('wb.removeTitle'))}</h4>
        <ul class="mini-list">
          ${(r.changes.removed.length ? r.changes.removed : [ctx.t('wb.removeFallback')]).map((a) => `<li>${ctx.escapeHtml(a)}</li>`).join('')}
        </ul>
      </div>
    </div>

    ${
      r.changes.injectedTerms?.length
        ? `<div class="mini-panel mb-md">
            <h4>${ctx.escapeHtml(ctx.t('wb.termsTitle'))}</h4>
            <div class="term-pills">
              ${r.changes.injectedTerms
                .map((t, idx) => `<button type="button" class="term-pill" data-term-idx="${idx}">${ctx.escapeHtml(t.term)}${!ctx.isEn() && t.zh ? ` · ${ctx.escapeHtml(t.zh)}` : ''}</button>`)
                .join('')}
            </div>
            <div id="term-detail-box" class="term-detail hidden"></div>
          </div>`
        : ''
    }

    ${
      r.changes.principlesApplied?.length
        ? `<div class="mini-panel mb-md">
            <h4>${ctx.escapeHtml(ctx.t('wb.principlesTitle'))}</h4>
            <ul class="mini-list">
              ${r.changes.principlesApplied
                .map((p) => `<li><strong>${ctx.escapeHtml(p.title)}</strong>${!ctx.isEn() && p.zh ? `（${ctx.escapeHtml(p.zh)}）` : ''}: ${ctx.escapeHtml(p.rule)}</li>`)
                .join('')}
            </ul>
          </div>`
        : ''
    }

    ${
      r.clarifyingQuestion
        ? `<div class="question-box">
            <strong>${ctx.escapeHtml(ctx.t('wb.questionTitle'))}</strong>
            <span>${ctx.escapeHtml(r.clarifyingQuestion)}</span>
            <div class="question-reply-row">
              <input type="text" id="clarify-answer-input" placeholder="${ctx.escapeHtml(ctx.t('wb.questionPlaceholder'))}" aria-label="${ctx.escapeHtml(ctx.t('wb.questionAria'))}" />
              <button type="button" class="btn-primary btn-compact-md" id="btn-apply-clarify">${ctx.escapeHtml(ctx.t('wb.questionBtn'))}</button>
            </div>
          </div>`
        : ''
    }
  `;

  document.getElementById('btn-tab-main').addEventListener('click', () => {
    currentDiffMode = false;
    activeOutputTab = 'main';
    renderResultPane(ctx);
  });
  document.getElementById('btn-tab-en')?.addEventListener('click', () => {
    currentDiffMode = false;
    activeOutputTab = 'en';
    renderResultPane(ctx);
  });
  document.getElementById('btn-toggle-diff').addEventListener('click', () => {
    currentDiffMode = !currentDiffMode;
    renderResultPane(ctx);
  });
  document.getElementById('btn-tab-arena')?.addEventListener('click', () => {
    currentDiffMode = false;
    activeOutputTab = 'arena';
    renderResultPane(ctx);
  });

  // Version chain pills & diff baseline toggle
  for (const vp of bodyEl.querySelectorAll('[data-ver-idx]')) {
    vp.addEventListener('click', () => {
      const idx = Number(vp.dataset.verIdx);
      if (!versionChain[idx]) return;
      activeVersionIdx = idx;
      currentResult = versionChain[idx].result;
      renderResultPane(ctx);
    });
  }
  for (const db of bodyEl.querySelectorAll('[data-diff-base]')) {
    db.addEventListener('click', () => {
      diffBaseline = db.dataset.diffBase === 'prev' ? 'prev' : 'raw';
      renderResultPane(ctx);
    });
  }

  // Template variable inputs
  for (const vi of bodyEl.querySelectorAll('[data-var-name]')) {
    vi.addEventListener('input', () => {
      templateVarValues[vi.dataset.varName] = vi.value;
    });
  }
  document.getElementById('btn-clear-vars')?.addEventListener('click', () => {
    for (const k of detectedVars) delete templateVarValues[k];
    renderResultPane(ctx);
  });
  const copyFilledBtn = document.getElementById('btn-copy-filled');
  if (copyFilledBtn) {
    copyFilledBtn.addEventListener('click', () => {
      ctx.copyText(applyVars(displayedText, templateVarValues), ctx.t('wb.vars.copiedFilled'), copyFilledBtn);
    });
  }

  // Targeted refinement chips & input
  for (const rc of bodyEl.querySelectorAll('[data-refine-preset]')) {
    rc.addEventListener('click', () => {
      runRefine(ctx, { presetAction: rc.dataset.refinePreset, instruction: rc.textContent.trim() });
    });
  }
  const refineInput = document.getElementById('refine-instruction-input');
  const refineBtn = document.getElementById('btn-apply-refine');
  if (refineInput && refineBtn) {
    refineBtn.addEventListener('click', () => runRefine(ctx, { instruction: refineInput.value }));
    refineInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runRefine(ctx, { instruction: refineInput.value });
      }
    });
  }

  // Arena controls
  document.getElementById('btn-arena-settings')?.addEventListener('click', () => ctx.openSettingsModal?.());
  document.getElementById('btn-arena-download')?.addEventListener('click', () => {
    if (window.potetoDesktop?.openExternal) window.potetoDesktop.openExternal(RELEASES_LATEST_URL);
    else window.open(RELEASES_LATEST_URL, '_blank', 'noopener,noreferrer');
  });
  const arenaTestEl = document.getElementById('arena-test-input');
  if (arenaTestEl) {
    arenaTestEl.addEventListener('input', () => {
      arenaTestInput = arenaTestEl.value;
    });
  }
  document.getElementById('btn-arena-run')?.addEventListener('click', () => runArena(ctx));
  document.getElementById('btn-arena-cancel')?.addEventListener('click', () => {
    if (arenaAbort) {
      arenaAbort.abort();
      ctx.showToast(ctx.t('wb.arena.cancelled'));
    }
  });
  document.getElementById('btn-copy-arena-a')?.addEventListener('click', (e) => {
    if (arenaState?.a?.content) ctx.copyText(arenaState.a.content, ctx.t('wb.arena.copied'), e.currentTarget);
  });
  document.getElementById('btn-copy-arena-b')?.addEventListener('click', (e) => {
    if (arenaState?.b?.content) ctx.copyText(arenaState.b.content, ctx.t('wb.arena.copied'), e.currentTarget);
  });

  const rerunMenuBtn = document.getElementById('btn-rerun-menu');
  if (rerunMenuBtn) {
    rerunMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openRerunPopover(rerunMenuBtn, ctx);
    });
  }
  const copyResultBtn = document.getElementById('btn-copy-result');
  copyResultBtn.addEventListener('click', () => {
    ctx.copyText(displayedText, ctx.t('wb.copied'), copyResultBtn);
  });
  const useDraftBtn = document.getElementById('btn-use-as-draft');
  if (useDraftBtn) {
    useDraftBtn.addEventListener('click', () => {
      const rawInput = document.getElementById('raw-prompt-input');
      if (!rawInput) return;
      rawInput.value = displayedText;
      document.getElementById('raw-char-count').textContent = ctx.t('wb.chars', { count: rawInput.value.length });
      pulseInput(rawInput);
      saveDraftNow();
      rawInput.focus();
      ctx.showToast(ctx.t('wb.useDraftDone'));
    });
  }
  if (animateScores) {
    animateScoreNumbers(bodyEl);
  }
  document.getElementById('btn-send-linter').addEventListener('click', () => {
    ctx.openLinterWithText(displayedText);
  });

  const clarifyInput = document.getElementById('clarify-answer-input');
  const applyClarifyBtn = document.getElementById('btn-apply-clarify');
  if (clarifyInput && applyClarifyBtn) {
    const submitClarify = () => {
      const ans = clarifyInput.value.trim();
      if (!ans) {
        ctx.showToast(ctx.t('wb.questionEmpty'));
        clarifyInput.focus();
        return;
      }
      const extraInput = document.getElementById('opt-extra');
      if (extraInput) {
        const snippet = ctx.isEn()
          ? `Clarification (${r.clarifyingQuestion}): ${ans}`
          : `补充确认（${r.clarifyingQuestion}）：${ans}`;
        extraInput.value = extraInput.value.trim() ? `${extraInput.value.trim()}; ${snippet}` : snippet;
      }
      saveDraftNow();
      ctx.showToast(ctx.t('wb.questionApplied'));
      runTransform(ctx);
    };
    applyClarifyBtn.addEventListener('click', submitClarify);
    clarifyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitClarify();
      }
    });
  }

  const cleanBtn = document.getElementById('btn-autoclean-out');
  if (cleanBtn) {
    cleanBtn.addEventListener('click', async () => {
      const res = await fetch('/api/lint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: r.upgradedPrompt, clean: true }),
      });
      const data = await res.json();
      if (data.ok) {
        r.upgradedPrompt = data.cleanedText;
        r.lint.after = data.afterLint;
        r.scores.after.antiSlop = data.afterLint.score;
        renderResultPane(ctx);
        ctx.showToast(ctx.t('wb.autocleanDone', { count: data.appliedFixes.length }));
      }
    });
  }

  for (const pill of bodyEl.querySelectorAll('[data-term-idx]')) {
    pill.addEventListener('click', () => {
      const t = r.changes.injectedTerms[Number(pill.dataset.termIdx)];
      const box = document.getElementById('term-detail-box');
      if (!t || !box) return;
      box.innerHTML = `<strong>${ctx.escapeHtml(t.term)}</strong>${t.zh ? ` (${ctx.escapeHtml(t.zh)})` : ''}: ${ctx.escapeHtml(t.definition)}${t.usage_example ? `<br><code>${ctx.escapeHtml(t.usage_example)}</code>` : ''}`;
      box.classList.remove('hidden');
    });
  }
}

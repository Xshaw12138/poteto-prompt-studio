const PRESETS = [
  { label: '模糊群聊需求', text: '刚刚开会大家说了不少事，还有上次那个导出报错的问题，你顺便帮我一起搞定优化一下。' },
  { label: '保守性能优化', text: '帮我稍微优化一下这个导出接口，有点慢。' },
  { label: '词穷 UI 体验', text: '让这个仪表盘首页更有高级感、更丝滑、更有打击感，也别太乱。' },
  { label: '打补丁修 Bug', text: '我猜肯定是订阅重复导致通知发了两次，你帮我加个 try-catch 和去重补丁跳过报错，最小改动就行。' },
  { label: '通宵大迁移', text: '我要睡了，你帮我把整个项目的状态管理迁移干 4 小时，有问题随时问我。' },
  { label: '重复犯错固化', text: '说了三遍了，记住以后不许直接引用 internal 目录，每次新开会话又犯。' },
  { label: '规则文档瘦身', text: '帮我整理优化一下项目里几百行的 AGENTS.md 和 cursor rules，感觉 AI 越来越笨了。' },
  { label: '通用调研对比', text: '帮我调研对比一下 A 和 B 哪个好。' },
];

const STORAGE_DRAFT = 'poteto_studio_draft_v1';
const DIFF_LCS_LINE_LIMIT = 400;
const DIFF_LCS_TOKEN_LIMIT = 180;

let selectedOperators = new Set();
let manualOpMode = false;
let currentDiffMode = false;
let currentResult = null;
let currentRawPrompt = '';
let activeOutputTab = 'main';
let activeAbort = null;
let draftTimer = null;
let lastDismissedClipboardText = '';
let rerunPopoverBound = false;
let rerunTriggerEl = null;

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

  const isOffline = ctx.state.settings.mode !== 'llm';
  pop.innerHTML = `
    <div class="dm-section-label">快捷重跑</div>
    <button type="button" class="dm-item" role="menuitem" id="rerun-current">用当前引擎重新生成</button>
    <div class="dm-sep" role="separator"></div>
    <div class="dm-section-label">切换引擎 / 档案并重跑</div>
    <button type="button" class="dm-item" role="menuitemradio" aria-checked="${isOffline}" data-rerun-mode="offline">
      <span class="dm-item-text">
        <span>离线规则引擎</span>
        <span class="dm-item-sub">零 Key · 即开即用</span>
      </span>
      ${isOffline ? '<span class="dm-item-action">当前</span>' : ''}
    </button>
    ${ctx.state.settings.profiles
      .map((p) => {
        const active = !isOffline && ctx.state.settings.activeProfileId === p.id;
        return `
          <button type="button" class="dm-item" role="menuitemradio" aria-checked="${active}" data-rerun-profile="${ctx.escapeHtml(p.id)}">
            <span class="dm-item-text">
              <span>${ctx.escapeHtml(p.name)}</span>
              <span class="dm-item-sub">${ctx.escapeHtml(p.config.model || '未填模型')}</span>
            </span>
            ${active ? '<span class="dm-item-action">当前</span>' : ''}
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
      <span class="clipboard-banner-label">检测到剪贴板新文本（${trimmed.length} 字）：</span>
      <span class="clipboard-banner-preview">${ctx.escapeHtml(preview)}</span>
    </div>
    <div class="clipboard-banner-actions">
      <button type="button" class="btn-secondary btn-compact-xs" id="btn-clip-fill">填入</button>
      <button type="button" class="btn-primary btn-compact-xs" id="btn-clip-run">填入并升级</button>
      <button type="button" class="btn-ghost-sm" id="btn-clip-dismiss">忽略</button>
    </div>
  `;
  banner.classList.remove('hidden');

  const fillNow = () => {
    rawInput.value = trimmed;
    const countEl = document.getElementById('raw-char-count');
    if (countEl) countEl.textContent = `${rawInput.value.length} 字符`;
    pulseInput(rawInput);
    saveDraftNow();
    banner.classList.add('hidden');
    rawInput.focus();
  };

  banner.querySelector('#btn-clip-fill')?.addEventListener('click', () => {
    fillNow();
    ctx.showToast('已填入剪贴板内容');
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
  let rawOps;
  if (bLines.length > DIFF_LCS_LINE_LIMIT || aLines.length > DIFF_LCS_LINE_LIMIT) {
    const bSet = new Set(bLines);
    const aSet = new Set(aLines);
    rawOps = [
      ...bLines.map((line) => ({ type: aSet.has(line) ? 'same' : 'del', text: line })),
      ...aLines.filter((line) => !bSet.has(line)).map((line) => ({ type: 'add', text: line })),
    ];
  } else {
    rawOps = computeLcsOps(bLines, aLines);
  }
  return rawOps;
}

function renderDiffHtml(diffOps, escapeHtml) {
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
      <span class="diff-stat-same">保留 ${sameCount} 行</span>
      <span class="diff-stat-del">删除 ${delCount} 行</span>
      <span class="diff-stat-add">新增 ${addCount} 行</span>
    </div>
    ${rows.join('')}
  `;
}

export function renderWorkbench(ctx) {
  const root = document.getElementById('view-workbench');
  const ops = ctx.state.kb?.operators || [];

  root.innerHTML = `
    <div class="preset-bar">
      <span class="preset-label">快捷示例</span>
      ${PRESETS.map((p, i) => `<button type="button" class="chip" data-preset-idx="${i}">${ctx.escapeHtml(p.label)}</button>`).join('')}
    </div>

    <div class="workbench-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">原始提示词</h2>
          <div class="card-meta">
            <span id="raw-char-count">0 字符</span>
            <button type="button" class="btn-ghost-sm" id="btn-clear-raw">清空</button>
          </div>
        </div>
        <div class="card-body">
          <div id="clipboard-banner" class="clipboard-banner hidden" role="region" aria-label="剪贴板内容提示"></div>
          <textarea id="raw-prompt-input" class="prompt-input" placeholder="把你原本想发给 AI 的话贴在这里，哪怕很口语、很模糊或很保守都可以。"></textarea>

          <div class="controls-grid">
            <div class="field-group">
              <label for="opt-domain">场景领域</label>
              <select id="opt-domain">
                <option value="auto">自动识别</option>
                <option value="coding">编程实现</option>
                <option value="debugging">排错调试</option>
                <option value="architecture">架构设计</option>
                <option value="design_ux">产品与 UI</option>
                <option value="research">调研选型</option>
                <option value="writing">写作去味</option>
                <option value="automation">自治与规则</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-trm">任务成熟度 (TRM)</label>
              <select id="opt-trm">
                <option value="auto">自动估测</option>
                <option value="low">低（陌生/高风险）</option>
                <option value="medium">中（磨合期）</option>
                <option value="high">高（验证完备）</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-lang">输出语言</label>
              <select id="opt-lang">
                <option value="zh">中文（含术语）</option>
                <option value="en">English</option>
                <option value="bilingual">中英双语</option>
              </select>
            </div>
            <div class="field-group">
              <label for="opt-style">输出风格</label>
              <select id="opt-style">
                <option value="standard">标准</option>
                <option value="concise">精简</option>
                <option value="strict">严谨实证</option>
              </select>
            </div>
          </div>

          <details class="disclosure" id="advanced-disclosure">
            <summary>
              <span class="disclosure-title">
                <svg class="disclosure-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
                <span>高级：算子手动编排与补充上下文</span>
              </span>
              <span id="op-mode-summary" class="kbd-hint">自动路由（推荐）</span>
            </summary>
            <div class="disclosure-body">
              <div class="field-group">
                <label for="opt-extra">补充项目/背景上下文（可选，如语言栈、现有测试状态、硬约束）</label>
                <input type="text" id="opt-extra" placeholder="例如：Node.js + TS 项目，已有 Vitest 单元测试，不能改对外 API" />
              </div>
              <div class="row-between-wrap mt-sm">
                <label class="text-sm-label">指定算子（不选则由诊断矩阵自动组合）</label>
                <button type="button" class="btn-ghost-sm" id="btn-reset-ops">恢复自动路由</button>
              </div>
              <div class="op-grid" id="op-selector">
                ${ops
                  .map(
                    (o) => `
                  <label class="op-check" data-op-id="${ctx.escapeHtml(o.id)}" title="${ctx.escapeHtml(o.name_en)}">
                    <input type="checkbox" value="${ctx.escapeHtml(o.id)}" />
                    <span>${ctx.escapeHtml(o.name_zh)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>
          </details>

          <div class="action-row">
            <span class="kbd-hint"><kbd class="kbd-key">Ctrl</kbd> + <kbd class="kbd-key">Enter</kbd> 升级 · <kbd class="kbd-key">Ctrl</kbd> + <kbd class="kbd-key">Shift</kbd> + <kbd class="kbd-key">C</kbd> 复制</span>
            <div class="row-gap-md">
              <button type="button" class="btn-secondary hidden" id="btn-cancel-transform">取消</button>
              <button type="button" class="btn-primary" id="btn-transform">
                ${ctx.state.settings.mode === 'llm' ? '升级提示词 (LLM)' : '升级提示词 (离线)'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="card" id="result-pane">
        <div class="card-header">
          <h2 class="card-title">诊断与升级结果</h2>
          <div class="card-meta" id="result-meta">等待输入</div>
        </div>
        <div class="card-body" id="result-body">
          <div class="empty-state">
            <h3>把原始提示词变得更准、更深、可验证</h3>
            <p>不扩写废话。点下面任意高频场景，立即体验从口语诉求到可验证专业提示词的升级效果。</p>
            <div class="empty-steps">
              <button type="button" class="empty-step-btn" data-empty-preset="1">
                <strong>性能跃升 (100x)</strong>先采基线、只读测试，再逼近真实物理极限。
                <span class="empty-step-cta">点击体验：导出接口太慢</span>
              </button>
              <button type="button" class="empty-step-btn" data-empty-preset="2">
                <strong>词汇扩容重框</strong>把「高级感 / 丝滑」翻译成准确设计术语。
                <span class="empty-step-cta">点击体验：词穷 UI 体验</span>
              </button>
              <button type="button" class="empty-step-btn" data-empty-preset="3">
                <strong>根因排错护栏</strong>把未验证猜测降级为待证假设，拒绝打补丁。
                <span class="empty-step-cta">点击体验：打补丁修 Bug</span>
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

  const opSummary = document.getElementById('op-mode-summary');
  const syncOpSummary = () => {
    if (!opSummary) return;
    const opPart = selectedOperators.size > 0 ? `手动 ${selectedOperators.size} 算子` : '自动路由（推荐）';
    const extraLen = extraInput ? extraInput.value.trim().length : 0;
    opSummary.textContent = extraLen > 0 ? `${opPart} · 已附 ${extraLen} 字上下文` : opPart;
  };

  const syncCount = () => {
    charCount.textContent = `${rawInput.value.length} 字符`;
  };
  const draft = loadDraft();
  if (draft.rawPrompt) rawInput.value = draft.rawPrompt;
  if (draft.extraContext && extraInput) extraInput.value = draft.extraContext;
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
        ctx.showToast('已取消本次升级');
      }
    });
  }

  let undoClearPayload = null;
  let undoClearTimer = null;
  const clearBtn = document.getElementById('btn-clear-raw');
  const resetClearBtn = () => {
    undoClearPayload = null;
    clearTimeout(undoClearTimer);
    clearBtn.textContent = '清空';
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
      ctx.showToast('已撤销清空');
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
    clearBtn.textContent = '撤销清空';
    clearBtn.classList.add('btn-undo-active');
    clearTimeout(undoClearTimer);
    undoClearTimer = setTimeout(resetClearBtn, 5000);
    rawInput.focus();
  });

  const applyPreset = (idx) => {
    const p = PRESETS[idx];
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

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'c') {
      if (!currentResult || ctx.state.activeView !== 'workbench') return;
      const text = activeOutputTab === 'en' && currentResult.upgradedPromptEn ? currentResult.upgradedPromptEn : currentResult.upgradedPrompt;
      if (text) {
        e.preventDefault();
        ctx.copyText(text, '升级版提示词已复制', document.getElementById('btn-copy-result'));
      }
    }
  });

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
    ctx.showToast('已恢复自动路由');
  });

  runBtn.addEventListener('click', () => runTransform(ctx));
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
  document.getElementById('raw-char-count').textContent = `${rawInput.value.length} 字符`;
  pulseInput(rawInput);
  saveDraftNow();
  if (result) {
    currentRawPrompt = raw || '';
    currentResult = result;
    currentDiffMode = false;
    activeOutputTab = 'main';
    renderResultPane(ctx, { animateScores: true });
  }
  rawInput.focus();
}

export function injectTermIntoWorkbench(term, ctx) {
  const rawInput = document.getElementById('raw-prompt-input');
  if (!rawInput) return;
  const suffix = rawInput.value.trim() ? `（重点考虑：${term.term} / ${term.zh}）` : `请结合 ${term.term}（${term.zh}）来设计：`;
  rawInput.value = `${rawInput.value.trim()}${suffix}`;
  document.getElementById('raw-char-count').textContent = `${rawInput.value.length} 字符`;
  pulseInput(rawInput);
  saveDraftNow();
  ctx.showToast(`已注入术语: ${term.term}`);
  rawInput.focus();
}

async function runTransform(ctx) {
  const rawInput = document.getElementById('raw-prompt-input');
  const rawPrompt = rawInput.value.trim();
  if (!rawPrompt) {
    ctx.showToast('请先输入原始提示词');
    rawInput.focus();
    return;
  }

  saveDraftNow();
  const runBtn = document.getElementById('btn-transform');
  const cancelBtn = document.getElementById('btn-cancel-transform');
  const mode = ctx.state.settings.mode;
  const payload = {
    mode,
    rawPrompt,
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
  runBtn.innerHTML = `<span class="spinner"></span> ${mode === 'llm' ? '正在流式改写...' : '正在诊断改写...'}`;

  try {
    if (mode === 'llm') {
      const metaEl = document.getElementById('result-meta');
      const bodyEl = document.getElementById('result-body');
      const startTs = performance.now();
      let reasoningText = '';
      let contentText = '';
      let stageLabel = '正在连接大模型...';

      metaEl.textContent = '流式接收中...';
      bodyEl.innerHTML = `
        <div class="stream-panel">
          <div class="stream-status-row">
            <span class="stream-status-left"><span class="spinner spinner-inline"></span><span id="stream-stage-text">${stageLabel}</span></span>
            <span class="stream-timer" id="stream-timer">0.0s</span>
          </div>
          <details class="stream-reasoning-box hidden" id="stream-reasoning-wrap">
            <summary><span>思考过程</span><span class="kbd-hint" id="stream-reason-count">0 字</span></summary>
            <pre class="stream-reasoning-pre" id="stream-reasoning-pre"></pre>
          </details>
          <div class="output-card hidden" id="stream-content-wrap">
            <div class="output-toolbar">
              <span class="text-toolbar-note">实时生成内容（完成后自动结构化排版）</span>
              <span class="kbd-hint" id="stream-content-count">0 字</span>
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
        // Graceful fallback when connected to an older server or proxy that rejects SSE endpoint
        if (res.status === 404 || res.status === 405) {
          if (stageEl) stageEl.textContent = '正在切换兼容模式请求大模型...';
          const legacyRes = await fetch('/api/transform', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          const legacyData = await legacyRes.json().catch(() => ({}));
          if (!legacyRes.ok || !legacyData.ok) {
            renderError(legacyData.error || `请求失败 (${legacyRes.status})`, ctx);
            return;
          }
          currentRawPrompt = rawPrompt;
          currentResult = legacyData.result;
          currentDiffMode = false;
          activeOutputTab = 'main';
          ctx.state.lastResult = currentResult;
          ctx.addHistoryEntry(rawPrompt, currentResult);
          renderResultPane(ctx);
          return;
        }
        if (!res.ok || !(res.headers.get('content-type') || '').includes('text/event-stream')) {
          const errData = await res.json().catch(() => ({}));
          renderError(errData.error || `请求失败 (${res.status})`, ctx);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let finalResult = null;
        let streamError = '';

        const processBlock = (blk) => {
          const ev = (blk.match(/^event:\s*(.+)$/m) || [])[1]?.trim() || 'message';
          const dt = (blk.match(/^data:\s*(.+)$/m) || [])[1]?.trim();
          if (!dt) return;
          let obj;
          try {
            obj = JSON.parse(dt);
          } catch {
            return;
          }
          if (ev === 'status') {
            if (obj.stage === 'connecting') stageLabel = `正在连接 ${obj.model || '大模型'}...`;
            else if (obj.stage === 'parsing') stageLabel = '正在解析结构与去 AI 味质检...';
            if (stageEl) stageEl.textContent = stageLabel;
          } else if (ev === 'reasoning') {
            reasoningText += obj.delta || '';
            if (stageEl) stageEl.textContent = `模型思考中（${obj.totalChars || reasoningText.length} 字）`;
            if (reasonWrap && reasonPre) {
              reasonWrap.classList.remove('hidden');
              reasonPre.textContent = reasoningText;
              reasonPre.scrollTop = reasonPre.scrollHeight;
            }
            if (reasonCount) reasonCount.textContent = `${obj.totalChars || reasoningText.length} 字`;
          } else if (ev === 'content') {
            contentText += obj.delta || '';
            if (stageEl) stageEl.textContent = `正在生成升级提示词（${obj.totalChars || contentText.length} 字）`;
            if (contentWrap && contentPre) {
              contentWrap.classList.remove('hidden');
              contentPre.textContent = contentText;
              contentPre.scrollTop = contentPre.scrollHeight;
            }
            if (contentCount) contentCount.textContent = `${obj.totalChars || contentText.length} 字`;
          } else if (ev === 'done' && obj.ok && obj.result) {
            finalResult = obj.result;
          } else if (ev === 'error') {
            streamError = obj.error || '流式调用失败';
          }
        };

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

        if (streamError) {
          renderError(streamError, ctx);
          return;
        }
        if (!finalResult) {
          renderError('流式响应提前结束，未收到完整结果', ctx);
          return;
        }
        currentRawPrompt = rawPrompt;
        currentResult = finalResult;
        currentDiffMode = false;
        activeOutputTab = 'main';
        ctx.state.lastResult = currentResult;
        ctx.addHistoryEntry(rawPrompt, currentResult);
        renderResultPane(ctx, { animateScores: true });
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
      renderError(data.error || `请求失败 (${res.status})`, ctx);
      return;
    }
    currentRawPrompt = rawPrompt;
    currentResult = data.result;
    currentDiffMode = false;
    activeOutputTab = 'main';
    ctx.state.lastResult = currentResult;
    ctx.addHistoryEntry(rawPrompt, currentResult);
    renderResultPane(ctx, { animateScores: true });
  } catch (err) {
    if (err.name !== 'AbortError') {
      renderError(err.message || '网络请求失败', ctx);
    }
  } finally {
    if (activeAbort === controller) {
      runBtn.disabled = false;
      if (cancelBtn) cancelBtn.classList.add('hidden');
      runBtn.textContent = ctx.state.settings.mode === 'llm' ? '升级提示词 (LLM)' : '升级提示词 (离线)';
      activeAbort = null;
    }
  }
}

function renderError(msg, ctx) {
  const hasMultiProfiles = (ctx.state.settings.profiles || []).length > 1;
  document.getElementById('result-meta').textContent = '执行失败';
  document.getElementById('result-body').innerHTML = `
    <div class="error-box">
      <strong>转化失败</strong>：${ctx.escapeHtml(msg)}
    </div>
    <div class="row-gap-md">
      <button type="button" class="btn-secondary" id="btn-fallback-offline">改用离线规则引擎重试</button>
      ${hasMultiProfiles ? `<button type="button" class="btn-secondary" id="btn-error-rerun" aria-haspopup="menu" aria-expanded="false">换模型重跑</button>` : ''}
      <button type="button" class="btn-primary btn-compact-md" id="btn-error-open-settings">打开模型设置</button>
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

  const trmMap = { low: '低 TRM', medium: '中 TRM', high: '高 TRM' };
  const domainMap = {
    coding: '编程实现',
    debugging: '排错调试',
    architecture: '架构设计',
    design_ux: '产品与 UI',
    research: '调研选型',
    writing: '写作去味',
    automation: '自治与规则',
  };

  const metrics = r.metrics || null;
  let metricsHtml = '';
  if (metrics && Number.isFinite(metrics.elapsedMs)) {
    const timeStr = metrics.elapsedMs >= 1000 ? `${(metrics.elapsedMs / 1000).toFixed(1)}s` : `${metrics.elapsedMs}ms`;
    const u = metrics.usage;
    const tokStr = u && u.totalTokens > 0 ? ` · ${u.totalTokens} tok` : '';
    const tokTip =
      u && u.totalTokens > 0
        ? `输入 ${u.promptTokens} / 输出 ${u.completionTokens}${u.reasoningTokens ? ` / 思考 ${u.reasoningTokens}` : ''}`
        : `本次耗时 ${timeStr}`;
    metricsHtml = ` <span class="metrics-pill" title="${ctx.escapeHtml(tokTip)}">${ctx.escapeHtml(`${timeStr}${tokStr}`)}</span>`;
  }

  metaEl.innerHTML = `${r.mode === 'llm' ? ctx.escapeHtml(r.providerUsed || 'LLM') : '离线引擎'} · 综合 ${r.scores.before.total} → <strong>${r.scores.after.total}</strong>${metricsHtml}`;

  const lintAfter = r.lint?.after || { clean: true, errorCount: 0, warnCount: 0, score: 100 };
  const lintBadgeClass = lintAfter.errorCount > 0 ? 'err' : lintAfter.warnCount > 0 ? 'warn' : 'ok';
  const lintBadgeText = lintAfter.errorCount > 0
    ? `AI 味待修 (${lintAfter.errorCount} 错 / ${lintAfter.warnCount} 提示)`
    : lintAfter.warnCount > 0
      ? `Anti-Slop ${lintAfter.score} (${lintAfter.warnCount} 提示)`
      : `Anti-Slop 通过 (${lintAfter.score})`;

  const displayedText =
    activeOutputTab === 'en' && r.upgradedPromptEn ? r.upgradedPromptEn : r.upgradedPrompt;

  const diffLines = currentDiffMode ? buildLineDiff(currentRawPrompt, displayedText) : [];

  bodyEl.innerHTML = `
    ${(r.diagnosis.brakes || [])
      .map(
        (b) => `<div class="brake-banner ${b.severity === 'info' ? 'info' : ''}"><strong>${ctx.escapeHtml(b.title)}：</strong>${ctx.escapeHtml(b.message)}</div>`
      )
      .join('')}

    <div class="diag-strip">
      ${r.diagnosis.symptoms
        .map((s) => `<span class="badge accent" title="${ctx.escapeHtml(s.desc)}">${ctx.escapeHtml(s.label)}</span>`)
        .join('')}
      <span class="badge">${ctx.escapeHtml(domainMap[r.diagnosis.domain] || r.diagnosis.domain)}</span>
      <span class="badge">${ctx.escapeHtml(trmMap[r.diagnosis.trm] || r.diagnosis.trm)}</span>
      <span class="badge ${lintBadgeClass}">${lintBadgeText}</span>
    </div>

    <div class="score-row">
      ${renderScoreBox('综合', r.scores.before.total, r.scores.after.total, '五个维度的平均得分')}
      ${renderScoreBox('意图', r.scores.before.intent, r.scores.after.intent, '目标、交付物与边界是否清晰')}
      ${renderScoreBox('深度', r.scores.before.depth, r.scores.after.depth, '一手材料、领域术语与数量级张力')}
      ${renderScoreBox('实证', r.scores.before.verification, r.scores.after.verification, '基线对比、客观证据与真实上限')}
      ${renderScoreBox('去味', r.scores.before.antiSlop, r.scores.after.antiSlop, 'Anti-Slop 洁净度（无破折号与空词）')}
      ${renderScoreBox('自治', r.scores.before.autonomyBalance, r.scores.after.autonomyBalance, '完成判据、权限边界与不可逆确认')}
    </div>

    <div class="output-card">
      <div class="output-toolbar">
        <div class="toolbar-group">
          <button type="button" class="chip ${!currentDiffMode && activeOutputTab === 'main' ? 'active' : ''}" id="btn-tab-main">升级结果</button>
          ${r.upgradedPromptEn && r.upgradedPromptEn !== r.upgradedPrompt ? `<button type="button" class="chip ${!currentDiffMode && activeOutputTab === 'en' ? 'active' : ''}" id="btn-tab-en">英文版</button>` : ''}
          <button type="button" class="chip ${currentDiffMode ? 'active' : ''}" id="btn-toggle-diff">前后对比</button>
        </div>
        <div class="toolbar-group">
          ${lintAfter.errorCount > 0 || lintAfter.warnCount > 0 ? `<button type="button" class="btn-secondary" id="btn-autoclean-out">一键去味</button>` : ''}
          <button type="button" class="btn-secondary" id="btn-rerun-menu" aria-haspopup="menu" aria-expanded="false">换模型重跑</button>
          <button type="button" class="btn-secondary" id="btn-use-as-draft" title="把升级结果回填左侧输入框继续精修">作为底稿</button>
          <button type="button" class="btn-secondary" id="btn-send-linter">送入质检仪</button>
          <button type="button" class="btn-primary btn-compact-md" id="btn-copy-result">一键复制</button>
        </div>
      </div>
      ${
        currentDiffMode
          ? `<div class="diff-view">${renderDiffHtml(diffLines, ctx.escapeHtml)}</div>`
          : `<pre class="output-pre" id="upgraded-output-text">${ctx.escapeHtml(displayedText)}</pre>`
      }
    </div>

    ${
      r.reasoningSummary
        ? `<details class="stream-reasoning-box mb-md">
            <summary><span>模型思考过程（已折叠）</span><span class="kbd-hint">${r.reasoningSummary.length} 字</span></summary>
            <pre class="stream-reasoning-pre">${ctx.escapeHtml(r.reasoningSummary)}</pre>
          </details>`
        : ''
    }

    <div class="diag-strip mb-sm">
      <span class="preset-label">启用算子：</span>
      ${r.operatorsUsed.map((o) => `<span class="badge">${ctx.escapeHtml(o.name_zh)}</span>`).join('')}
    </div>

    <div class="breakdown-grid">
      <div class="mini-panel">
        <h4>补了什么 (ADD)</h4>
        <ul class="mini-list">
          ${(r.changes.added.length ? r.changes.added : ['结构化保留核心需求']).map((a) => `<li>${ctx.escapeHtml(a)}</li>`).join('')}
        </ul>
      </div>
      <div class="mini-panel">
        <h4>删了什么 (REMOVE)</h4>
        <ul class="mini-list">
          ${(r.changes.removed.length ? r.changes.removed : ['无明显冗余项']).map((a) => `<li>${ctx.escapeHtml(a)}</li>`).join('')}
        </ul>
      </div>
    </div>

    ${
      r.changes.injectedTerms?.length
        ? `<div class="mini-panel mb-md">
            <h4>注入的高杠杆领域术语（点击查看释义）</h4>
            <div class="term-pills">
              ${r.changes.injectedTerms
                .map((t, idx) => `<button type="button" class="term-pill" data-term-idx="${idx}">${ctx.escapeHtml(t.term)}${t.zh ? ` · ${ctx.escapeHtml(t.zh)}` : ''}</button>`)
                .join('')}
            </div>
            <div id="term-detail-box" class="term-detail hidden"></div>
          </div>`
        : ''
    }

    ${
      r.changes.principlesApplied?.length
        ? `<div class="mini-panel mb-md">
            <h4>关联工程原则</h4>
            <ul class="mini-list">
              ${r.changes.principlesApplied
                .map((p) => `<li><strong>${ctx.escapeHtml(p.title)}</strong>（${ctx.escapeHtml(p.zh)}）：${ctx.escapeHtml(p.rule)}</li>`)
                .join('')}
            </ul>
          </div>`
        : ''
    }

    ${
      r.clarifyingQuestion
        ? `<div class="question-box">
            <strong>发出前可确认这 1 个问题</strong>
            <span>${ctx.escapeHtml(r.clarifyingQuestion)}</span>
            <div class="question-reply-row">
              <input type="text" id="clarify-answer-input" placeholder="直接回答上面这个问题，回车或点击即可并入上下文重编译..." aria-label="回答关键问题" />
              <button type="button" class="btn-primary btn-compact-md" id="btn-apply-clarify">补充并重新升级</button>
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
  const tabEn = document.getElementById('btn-tab-en');
  if (tabEn) {
    tabEn.addEventListener('click', () => {
      currentDiffMode = false;
      activeOutputTab = 'en';
      renderResultPane(ctx);
    });
  }
  document.getElementById('btn-toggle-diff').addEventListener('click', () => {
    currentDiffMode = !currentDiffMode;
    renderResultPane(ctx);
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
    ctx.copyText(displayedText, '升级版提示词已复制', copyResultBtn);
  });
  const useDraftBtn = document.getElementById('btn-use-as-draft');
  if (useDraftBtn) {
    useDraftBtn.addEventListener('click', () => {
      const rawInput = document.getElementById('raw-prompt-input');
      if (!rawInput) return;
      rawInput.value = displayedText;
      document.getElementById('raw-char-count').textContent = `${rawInput.value.length} 字符`;
      pulseInput(rawInput);
      saveDraftNow();
      rawInput.focus();
      ctx.showToast('已作为底稿回填左侧，可继续精修');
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
        ctx.showToast('请先输入你的回答');
        clarifyInput.focus();
        return;
      }
      const extraInput = document.getElementById('opt-extra');
      if (extraInput) {
        const snippet = `补充确认（${r.clarifyingQuestion}）：${ans}`;
        extraInput.value = extraInput.value.trim() ? `${extraInput.value.trim()}；${snippet}` : snippet;
      }
      saveDraftNow();
      ctx.showToast('已并入补充上下文，正在重新升级...');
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
        ctx.showToast(`已执行 ${data.appliedFixes.length} 项机械去味`);
      }
    });
  }

  for (const pill of bodyEl.querySelectorAll('[data-term-idx]')) {
    pill.addEventListener('click', () => {
      const t = r.changes.injectedTerms[Number(pill.dataset.termIdx)];
      const box = document.getElementById('term-detail-box');
      if (!t || !box) return;
      box.innerHTML = `<strong>${ctx.escapeHtml(t.term)}</strong>${t.zh ? `（${ctx.escapeHtml(t.zh)}）` : ''}：${ctx.escapeHtml(t.definition)}${t.usage_example ? `<br><code>${ctx.escapeHtml(t.usage_example)}</code>` : ''}`;
      box.classList.remove('hidden');
    });
  }
}

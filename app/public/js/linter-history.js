let pendingLintText = '';
let historyQuery = '';
let lintDebounce = null;

export function sendToLinter(text, ctx) {
  pendingLintText = String(text || '');
  const ta = document.getElementById('linter-input');
  if (ta) {
    ta.value = pendingLintText;
    runLint(ctx, false);
  }
}

function buildLintPreviewHtml(text, issues, escapeHtml) {
  const src = String(text || '');
  const spans = (issues || [])
    .filter((i) => i && i.type !== 'structure' && Number.isInteger(i.index) && i.index >= 0 && i.length > 0 && i.index < src.length)
    .sort((a, b) => a.index - b.index || (a.severity === 'error' ? -1 : 1) || a.length - b.length);
  if (spans.length === 0) return '';

  let html = '';
  let cursor = 0;
  for (const span of spans) {
    if (span.index < cursor) continue;
    const end = Math.min(src.length, span.index + span.length);
    if (end <= span.index) continue;
    if (span.index > cursor) html += escapeHtml(src.slice(cursor, span.index));
    const sevClass = span.severity === 'error' ? 'err' : 'warn';
    html += `<mark class="lint-hl lint-hl-${sevClass}" title="${escapeHtml(span.message)}">${escapeHtml(src.slice(span.index, end))}</mark>`;
    cursor = end;
  }
  if (cursor < src.length) html += escapeHtml(src.slice(cursor));
  return html;
}

async function runLint(ctx, doClean = false) {
  const ta = document.getElementById('linter-input');
  const outEl = document.getElementById('linter-report');
  if (!ta || !outEl) return;

  const text = ta.value;
  if (!text.trim()) {
    outEl.innerHTML = `<div class="kbd-hint">贴入任意提示词、推文、PR 描述或技术文档，实时扫描 AI 腔、破折号、不仅...而且... 和装腔词。</div>`;
    return;
  }

  try {
    const res = await fetch('/api/lint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, clean: doClean }),
    });
    const data = await res.json();
    if (!data.ok) return;

    const report = doClean ? data.afterLint : data.beforeLint;
    const previewSource = doClean ? data.cleanedText : text;
    const previewHtml = buildLintPreviewHtml(previewSource, report.issues, ctx.escapeHtml);
    const scoreBadge = report.errorCount > 0 ? 'err' : report.warnCount > 0 ? 'warn' : 'ok';

    outEl.innerHTML = `
      <div class="diag-strip">
        <span class="badge ${scoreBadge}">洁净度 ${report.score}/100</span>
        <span class="badge">${report.errorCount} 错误</span>
        <span class="badge">${report.warnCount} 提示</span>
        <span class="badge">${report.stats.chars} 字符 / ${report.stats.sentences} 句</span>
      </div>
      ${
        doClean
          ? `<div class="output-card mb-md">
              <div class="output-toolbar">
                <span class="text-toolbar-note">已自动清理 ${data.appliedFixes.length} 项机械问题</span>
                <div class="toolbar-group">
                  <button type="button" class="btn-secondary btn-compact-xs" id="btn-apply-cleaned">替换到输入框</button>
                  <button type="button" class="btn-secondary btn-compact-xs" id="btn-send-cleaned-wb">送回工作台</button>
                  <button type="button" class="btn-primary btn-compact-xs" id="btn-copy-cleaned">复制清理后文本</button>
                </div>
              </div>
              <pre class="output-pre">${ctx.escapeHtml(data.cleanedText)}</pre>
            </div>`
          : ''
      }
      ${
        previewHtml
          ? `<div class="lint-preview-box">
              <div class="lint-preview-head">命中位置预览（红=必改 / 黄=建议，悬停看原因）</div>
              <div class="lint-preview-body">${previewHtml}</div>
            </div>`
          : ''
      }
      ${
        report.issues.length === 0
          ? `<div class="badge ok badge-padded">未命中已知 AI 腔规则。读起来干净直接。</div>`
          : report.issues
              .slice(0, 30)
              .map(
                (i) => `
              <div class="issue-item ${i.severity === 'error' ? 'error' : ''}">
                <div class="row-between-gap">
                  <span><code>${ctx.escapeHtml(i.match)}</code></span>
                  <span class="kbd-hint">${i.severity === 'error' ? '必改' : '建议'}</span>
                </div>
                <div class="mt-xs">${ctx.escapeHtml(i.message)}</div>
                <div class="kbd-hint mt-2xs">建议：${ctx.escapeHtml(i.suggestion)}</div>
              </div>`
              )
              .join('')
      }
    `;

    const applyBtn = document.getElementById('btn-apply-cleaned');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        ta.value = data.cleanedText;
        runLint(ctx, false);
        ctx.showToast('已替换到输入框');
      });
    }
    const sendWbBtn = document.getElementById('btn-send-cleaned-wb');
    if (sendWbBtn) {
      sendWbBtn.addEventListener('click', () => {
        ctx.loadIntoWorkbench(data.cleanedText, null);
        ctx.showToast('已送回工作台');
      });
    }
    const copyBtn = document.getElementById('btn-copy-cleaned');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => ctx.copyText(data.cleanedText, '已复制去味文本', copyBtn));
    }
  } catch (err) {
    outEl.innerHTML = `<div class="error-box">质检请求失败: ${ctx.escapeHtml(err.message)}</div>`;
  }
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function drawHistoryList(ctx) {
  const listEl = document.getElementById('history-list');
  const countEl = document.getElementById('history-count');
  if (!listEl) return;
  if (countEl) countEl.textContent = String(ctx.state.history.length);

  const q = historyQuery.trim().toLowerCase();
  const filteredHistory = ctx.state.history.filter((h) => {
    if (!q) return true;
    return `${h.rawPrompt} ${h.upgradedPrompt} ${(h.symptoms || []).join(' ')}`.toLowerCase().includes(q);
  });

  listEl.innerHTML =
    filteredHistory.length === 0
      ? `<div class="kbd-hint">暂无匹配记录。在工作台升级提示词后会自动保存在本机浏览器。</div>`
      : filteredHistory
          .map(
            (h) => `
          <div class="history-item">
            <div class="history-head">
              <span>${new Date(h.ts).toLocaleString('zh-CN')} · ${h.mode === 'llm' ? 'LLM' : '离线'} · ${h.scoreBefore}→${h.scoreAfter}</span>
              <span>${(h.symptoms || []).slice(0, 2).map((s) => `<span class="badge">${ctx.escapeHtml(s)}</span>`).join(' ')}</span>
            </div>
            <div class="history-preview">${ctx.escapeHtml(h.rawPrompt)}</div>
            <div class="history-actions">
              <button type="button" class="btn-ghost-sm" data-restore-h="${ctx.escapeHtml(h.id)}">恢复到工作台</button>
              <button type="button" class="btn-ghost-sm" data-copy-h="${ctx.escapeHtml(h.id)}">复制结果</button>
              <button type="button" class="btn-ghost-sm" data-star-h="${ctx.escapeHtml(h.id)}">${h.starred ? '取消收藏' : '收藏'}</button>
              <button type="button" class="btn-ghost-sm text-danger" data-del-h="${ctx.escapeHtml(h.id)}">删除</button>
            </div>
          </div>`
          )
          .join('');

  for (const b of listEl.querySelectorAll('[data-restore-h]')) {
    b.addEventListener('click', () => {
      const h = ctx.state.history.find((x) => x.id === b.dataset.restoreH);
      if (h) ctx.loadIntoWorkbench(h.rawPrompt, h.result || null);
    });
  }
  for (const b of listEl.querySelectorAll('[data-copy-h]')) {
    b.addEventListener('click', () => {
      const h = ctx.state.history.find((x) => x.id === b.dataset.copyH);
      if (h) ctx.copyText(h.upgradedPrompt, '已复制历史升级结果');
    });
  }
  for (const b of listEl.querySelectorAll('[data-star-h]')) {
    b.addEventListener('click', () => {
      const h = ctx.state.history.find((x) => x.id === b.dataset.starH);
      if (h) {
        h.starred = !h.starred;
        ctx.state.history.sort((a, b) => Number(b.starred) - Number(a.starred));
        ctx.persistHistory();
        drawHistoryList(ctx);
      }
    });
  }
  for (const b of listEl.querySelectorAll('[data-del-h]')) {
    b.addEventListener('click', () => {
      ctx.state.history = ctx.state.history.filter((x) => x.id !== b.dataset.delH);
      ctx.persistHistory();
      drawHistoryList(ctx);
      ctx.showToast('已删除记录');
    });
  }
}

export function renderLinterHistoryView(ctx) {
  const root = document.getElementById('view-linter');
  const alreadyMounted = Boolean(document.getElementById('history-list') && document.getElementById('linter-input'));
  if (alreadyMounted) {
    if (pendingLintText) {
      const ta = document.getElementById('linter-input');
      ta.value = pendingLintText;
      pendingLintText = '';
      runLint(ctx, false);
    }
    drawHistoryList(ctx);
    return;
  }

  const existingVal = pendingLintText || '';
  pendingLintText = '';

  root.innerHTML = `
    <div class="linter-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Anti-Slop 去 AI 味质检仪</h2>
          <div class="card-meta">
            <button type="button" class="btn-ghost-sm" id="btn-fill-slop-demo">填入反面示例</button>
          </div>
        </div>
        <div class="card-body">
          <textarea id="linter-input" class="prompt-input linter-textarea" placeholder="贴入任何提示词、推文、文档或 PR 描述，立即检查破折号、不仅...而且...、抽象空词和客服套话。">${ctx.escapeHtml(existingVal)}</textarea>
          <div class="action-row mb-lg">
            <span class="kbd-hint">基于 anti_slop_rules.json 实时规则</span>
            <div class="row-gap-md">
              <button type="button" class="btn-secondary" id="btn-run-lint">重新检测</button>
              <button type="button" class="btn-primary" id="btn-clean-lint">一键清理机械 AI 味</button>
            </div>
          </div>
          <div id="linter-report"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">本地转化历史 (<span id="history-count">${ctx.state.history.length}</span>)</h2>
          <div class="card-meta">
            <button type="button" class="btn-ghost-sm" id="btn-export-md">导出 MD</button>
            <button type="button" class="btn-ghost-sm" id="btn-export-json">导出 JSON</button>
          </div>
        </div>
        <div class="card-body">
          <input type="text" id="history-search" class="mb-md" placeholder="搜索历史记录... (Ctrl+K)" value="${ctx.escapeHtml(historyQuery)}" />
          <div id="history-list" class="history-list"></div>
        </div>
      </div>
    </div>
  `;

  const ta = document.getElementById('linter-input');
  ta.addEventListener('input', () => {
    clearTimeout(lintDebounce);
    lintDebounce = setTimeout(() => runLint(ctx, false), 180);
  });

  document.getElementById('btn-fill-slop-demo').addEventListener('click', () => {
    ta.value = '好问题！🚀 今天深度剖析如何赋能研发效能——写提示词不仅是发号施令，而且是底层逻辑的范式转移！！！为了能够 leverage crucial AI 能力，你必须 delve 进去。你怎么看？欢迎评论区留言';
    runLint(ctx, false);
  });
  document.getElementById('btn-run-lint').addEventListener('click', () => runLint(ctx, false));
  document.getElementById('btn-clean-lint').addEventListener('click', () => runLint(ctx, true));

  document.getElementById('history-search').addEventListener('input', (e) => {
    historyQuery = e.target.value;
    drawHistoryList(ctx);
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    downloadFile('poteto-prompt-history.json', JSON.stringify(ctx.state.history, null, 2), 'application/json;charset=utf-8');
    ctx.showToast('已导出 JSON');
  });

  document.getElementById('btn-export-md').addEventListener('click', () => {
    const md = ctx.state.history
      .map(
        (h) => `## ${new Date(h.ts).toLocaleString('zh-CN')} (${h.scoreBefore} → ${h.scoreAfter})\n\n### 原始提示词\n\n${h.rawPrompt}\n\n### 升级版\n\n\`\`\`text\n${h.upgradedPrompt}\n\`\`\`\n`
      )
      .join('\n---\n\n');
    downloadFile('poteto-prompt-history.md', `# Poteto Prompt Studio 转化历史\n\n${md}`, 'text/markdown;charset=utf-8');
    ctx.showToast('已导出 Markdown');
  });

  drawHistoryList(ctx);
  runLint(ctx, false);
}

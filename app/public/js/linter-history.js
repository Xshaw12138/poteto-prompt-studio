let pendingLintText = '';
let historyQuery = '';
let lintDebounce = null;

const SLOP_DEMO_ZH = '好问题！🚀 今天深度剖析如何赋能研发效能——写提示词不仅是发号施令，而且是底层逻辑的范式转移！！！为了能够 leverage crucial AI 能力，你必须 delve 进去。你怎么看？欢迎评论区留言';
const SLOP_DEMO_EN = "Great question! 🚀 Today let's delve into how to leverage crucial AI capabilities — it's not just about prompting, it's a pivotal paradigm shift!!! Additionally, we should utilize this synergy to enhance outcomes. Let me know what you think!";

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
    outEl.innerHTML = `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('lint.emptyHint'))}</div>`;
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
        <span class="badge ${scoreBadge}">${ctx.escapeHtml(ctx.t('lint.score', { score: report.score }))}</span>
        <span class="badge">${ctx.escapeHtml(ctx.t('lint.errors', { n: report.errorCount }))}</span>
        <span class="badge">${ctx.escapeHtml(ctx.t('lint.warns', { n: report.warnCount }))}</span>
        <span class="badge">${ctx.escapeHtml(ctx.t('lint.stats', { chars: report.stats.chars, sentences: report.stats.sentences }))}</span>
      </div>
      ${
        doClean
          ? `<div class="output-card mb-md">
              <div class="output-toolbar">
                <span class="text-toolbar-note">${ctx.escapeHtml(ctx.t('lint.cleanedNote', { n: data.appliedFixes.length }))}</span>
                <div class="toolbar-group">
                  <button type="button" class="btn-secondary btn-compact-xs" id="btn-apply-cleaned">${ctx.escapeHtml(ctx.t('lint.applyCleaned'))}</button>
                  <button type="button" class="btn-secondary btn-compact-xs" id="btn-send-cleaned-wb">${ctx.escapeHtml(ctx.t('lint.sendWb'))}</button>
                  <button type="button" class="btn-primary btn-compact-xs" id="btn-copy-cleaned">${ctx.escapeHtml(ctx.t('lint.copyCleaned'))}</button>
                </div>
              </div>
              <pre class="output-pre">${ctx.escapeHtml(data.cleanedText)}</pre>
            </div>`
          : ''
      }
      ${
        previewHtml
          ? `<div class="lint-preview-box">
              <div class="lint-preview-head">${ctx.escapeHtml(ctx.t('lint.previewHead'))}</div>
              <div class="lint-preview-body">${previewHtml}</div>
            </div>`
          : ''
      }
      ${
        report.issues.length === 0
          ? `<div class="badge ok badge-padded">${ctx.escapeHtml(ctx.t('lint.allClean'))}</div>`
          : report.issues
              .slice(0, 30)
              .map(
                (i) => `
              <div class="issue-item ${i.severity === 'error' ? 'error' : ''}">
                <div class="row-between-gap">
                  <span><code>${ctx.escapeHtml(i.match)}</code></span>
                  <span class="kbd-hint">${ctx.escapeHtml(i.severity === 'error' ? ctx.t('lint.sevErr') : ctx.t('lint.sevWarn'))}</span>
                </div>
                <div class="mt-xs">${ctx.escapeHtml(i.message)}</div>
                <div class="kbd-hint mt-2xs">${ctx.escapeHtml(ctx.t('lint.suggestion', { text: i.suggestion }))}</div>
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
        ctx.showToast(ctx.t('lint.replaced'));
      });
    }
    const sendWbBtn = document.getElementById('btn-send-cleaned-wb');
    if (sendWbBtn) {
      sendWbBtn.addEventListener('click', () => {
        ctx.loadIntoWorkbench(data.cleanedText, null);
        ctx.showToast(ctx.t('lint.sentWb'));
      });
    }
    const copyBtn = document.getElementById('btn-copy-cleaned');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => ctx.copyText(data.cleanedText, ctx.t('lint.copiedCleaned'), copyBtn));
    }
  } catch (err) {
    outEl.innerHTML = `<div class="error-box">${ctx.escapeHtml(ctx.t('lint.reqFail', { err: err.message }))}</div>`;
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

function formatSymptomChip(s, ctx) {
  if (s && typeof s === 'object') {
    return ctx.isEn() ? (s.en || s.label || '') : (s.label || s.en || '');
  }
  return String(s || '');
}

function drawHistoryList(ctx) {
  const listEl = document.getElementById('history-list');
  const countEl = document.getElementById('history-count');
  if (!listEl) return;
  if (countEl) countEl.textContent = String(ctx.state.history.length);

  const locale = ctx.isEn() ? 'en-US' : 'zh-CN';
  const q = historyQuery.trim().toLowerCase();
  const filteredHistory = ctx.state.history.filter((h) => {
    if (!q) return true;
    const symStr = (h.symptoms || []).map((s) => formatSymptomChip(s, ctx)).join(' ');
    return `${h.rawPrompt} ${h.upgradedPrompt} ${symStr}`.toLowerCase().includes(q);
  });

  listEl.innerHTML =
    filteredHistory.length === 0
      ? `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('hist.empty'))}</div>`
      : filteredHistory
          .map(
            (h) => `
          <div class="history-item">
            <div class="history-head">
              <span>${new Date(h.ts).toLocaleString(locale)} · ${h.mode === 'llm' ? 'LLM' : ctx.escapeHtml(ctx.t('hist.offline'))} · ${h.scoreBefore}→${h.scoreAfter}</span>
              <span>${(h.symptoms || []).slice(0, 2).map((s) => `<span class="badge">${ctx.escapeHtml(formatSymptomChip(s, ctx))}</span>`).join(' ')}</span>
            </div>
            <div class="history-preview">${ctx.escapeHtml(h.rawPrompt)}</div>
            <div class="history-actions">
              <button type="button" class="btn-ghost-sm" data-restore-h="${ctx.escapeHtml(h.id)}">${ctx.escapeHtml(ctx.t('hist.restore'))}</button>
              <button type="button" class="btn-ghost-sm" data-copy-h="${ctx.escapeHtml(h.id)}">${ctx.escapeHtml(ctx.t('hist.copy'))}</button>
              <button type="button" class="btn-ghost-sm" data-star-h="${ctx.escapeHtml(h.id)}">${ctx.escapeHtml(h.starred ? ctx.t('hist.unstar') : ctx.t('hist.star'))}</button>
              <button type="button" class="btn-ghost-sm text-danger" data-del-h="${ctx.escapeHtml(h.id)}">${ctx.escapeHtml(ctx.t('hist.del'))}</button>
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
      if (h) ctx.copyText(h.upgradedPrompt, ctx.t('hist.copied'));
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
      ctx.showToast(ctx.t('hist.deleted'));
    });
  }
}

export function renderLinterHistoryView(ctx, { forceRerender = false } = {}) {
  const root = document.getElementById('view-linter');
  const existingTa = document.getElementById('linter-input');
  const alreadyMounted = Boolean(document.getElementById('history-list') && existingTa);
  if (alreadyMounted && !forceRerender) {
    if (pendingLintText) {
      existingTa.value = pendingLintText;
      pendingLintText = '';
      runLint(ctx, false);
    }
    drawHistoryList(ctx);
    return;
  }

  const existingVal = pendingLintText || (alreadyMounted && existingTa ? existingTa.value : '');
  pendingLintText = '';

  root.innerHTML = `
    <div class="linter-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ctx.escapeHtml(ctx.t('lint.title'))}</h2>
          <div class="card-meta">
            <button type="button" class="btn-ghost-sm" id="btn-fill-slop-demo">${ctx.escapeHtml(ctx.t('lint.fillDemo'))}</button>
          </div>
        </div>
        <div class="card-body">
          <textarea id="linter-input" class="prompt-input linter-textarea" placeholder="${ctx.escapeHtml(ctx.t('lint.placeholder'))}">${ctx.escapeHtml(existingVal)}</textarea>
          <div class="action-row mb-lg">
            <span class="kbd-hint">${ctx.escapeHtml(ctx.t('lint.hint'))}</span>
            <div class="row-gap-md">
              <button type="button" class="btn-secondary" id="btn-run-lint">${ctx.escapeHtml(ctx.t('lint.rerun'))}</button>
              <button type="button" class="btn-primary" id="btn-clean-lint">${ctx.escapeHtml(ctx.t('lint.clean'))}</button>
            </div>
          </div>
          <div id="linter-report"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ctx.escapeHtml(ctx.t('hist.title'))} (<span id="history-count">${ctx.state.history.length}</span>)</h2>
          <div class="card-meta">
            <button type="button" class="btn-ghost-sm" id="btn-export-md">${ctx.escapeHtml(ctx.t('hist.exportMd'))}</button>
            <button type="button" class="btn-ghost-sm" id="btn-export-json">${ctx.escapeHtml(ctx.t('hist.exportJson'))}</button>
          </div>
        </div>
        <div class="card-body">
          <input type="text" id="history-search" class="mb-md" placeholder="${ctx.escapeHtml(ctx.t('hist.searchPh'))}" value="${ctx.escapeHtml(historyQuery)}" />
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
    ta.value = ctx.isEn() ? SLOP_DEMO_EN : SLOP_DEMO_ZH;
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
    ctx.showToast('JSON exported');
  });

  document.getElementById('btn-export-md').addEventListener('click', () => {
    const locale = ctx.isEn() ? 'en-US' : 'zh-CN';
    const md = ctx.state.history
      .map(
        (h) => `## ${new Date(h.ts).toLocaleString(locale)} (${h.scoreBefore} → ${h.scoreAfter})\n\n### Raw\n\n${h.rawPrompt}\n\n### Upgraded\n\n\`\`\`text\n${h.upgradedPrompt}\n\`\`\`\n`
      )
      .join('\n---\n\n');
    downloadFile('poteto-prompt-history.md', `# Poteto Prompt Studio History\n\n${md}`, 'text/markdown;charset=utf-8');
    ctx.showToast('Markdown exported');
  });

  drawHistoryList(ctx);
  runLint(ctx, false);
}

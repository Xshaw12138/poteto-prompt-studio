const CAT_LABELS_ZH = {
  all: '全部',
  intent_alignment: '意图对齐',
  vocabulary_reframe: '词汇重框',
  depth_sharpen: '四维深化',
  delusional_perf: '100x 性能',
  delusional_refactor: '激进减法',
  delusional_testing: '属性测试',
  formal_verification: '形式验证',
  verification: '实证验真',
  bug_diagnosis: '排错根因',
  design_exploration: '原型探索',
  architecture: '架构迁移',
  unfamiliar_code: '陌生代码',
  hardening: '环境加固',
  overnight_autonomy: '通宵自治',
  general_research: '调研选型',
  writing_unslop: '写作去味',
  skill_authoring: '沉淀 Skill',
};

const CAT_LABELS_EN = {
  all: 'All',
  intent_alignment: 'Intent Alignment',
  vocabulary_reframe: 'Vocabulary',
  depth_sharpen: 'Depth Sharpen',
  delusional_perf: '100x Perf',
  delusional_refactor: 'Refactor',
  delusional_testing: 'Property Test',
  formal_verification: 'Formal Verify',
  verification: 'Empirical Proof',
  bug_diagnosis: 'Root Cause',
  design_exploration: 'Exploration',
  architecture: 'Architecture',
  unfamiliar_code: 'Unfamiliar Code',
  hardening: 'Hardening',
  overnight_autonomy: 'Overnight Run',
  general_research: 'Research',
  writing_unslop: 'Unslop',
  skill_authoring: 'Skill Authoring',
};

const DOMAIN_LABELS_ZH = {
  all: '全部领域',
  ux_frontend: '前端与 UX',
  game_feel_interaction: '游戏手感与交互',
  systems_formal: '并发与形式验证',
  testing_perf: '测试与性能',
  agent_meta: 'Agent 元术语',
};

const DOMAIN_LABELS_EN = {
  all: 'All Domains',
  ux_frontend: 'Frontend & UX',
  game_feel_interaction: 'Interaction & Feel',
  systems_formal: 'Systems & Formal',
  testing_perf: 'Testing & Perf',
  agent_meta: 'Agent Meta',
};

function getCatLabel(cat, ctx) {
  const map = ctx.isEn() ? CAT_LABELS_EN : CAT_LABELS_ZH;
  return map[cat] || cat;
}

function getDomainLabels(ctx) {
  return ctx.isEn() ? DOMAIN_LABELS_EN : DOMAIN_LABELS_ZH;
}

export function renderPatternsView(ctx) {
  const root = document.getElementById('view-patterns');
  const patterns = ctx.state.kb?.patterns || [];
  let activeCat = 'all';
  let query = '';

  const categories = ['all', ...new Set(patterns.map((p) => p.category))];

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="subtabs" id="pattern-cats">
        ${categories
          .map(
            (c) => `<button type="button" class="chip ${c === 'all' ? 'active' : ''}" data-cat="${ctx.escapeHtml(c)}">${ctx.escapeHtml(getCatLabel(c, ctx))}</button>`
          )
          .join('')}
      </div>
      <input type="text" class="search-input" id="pattern-search" placeholder="${ctx.escapeHtml(ctx.t('lib.searchPatterns'))}" />
    </div>
    <div class="cards-grid" id="patterns-grid"></div>
  `;

  function draw() {
    const q = query.trim().toLowerCase();
    const list = patterns.filter((p) => {
      if (activeCat !== 'all' && p.category !== activeCat) return false;
      if (!q) return true;
      return `${p.id} ${p.title} ${p.raw_prompt_example} ${p.pro_prompt_zh} ${p.pro_prompt_en}`.toLowerCase().includes(q);
    });

    const grid = document.getElementById('patterns-grid');
    if (list.length === 0) {
      grid.innerHTML = `<div class="card card-body">${ctx.escapeHtml(ctx.t('lib.noPatterns'))}</div>`;
      return;
    }

    const preferEn = ctx.isEn();
    grid.innerHTML = list
      .map((p) => {
        const afterText = preferEn ? (p.pro_prompt_en || p.pro_prompt_zh) : p.pro_prompt_zh;
        return `
      <article class="card pattern-card">
        <div class="row-between-start">
          <h3>${ctx.escapeHtml(p.id)} · ${ctx.escapeHtml(p.title)}</h3>
          <span class="badge${p.isCustom ? ' accent' : ''}">${ctx.escapeHtml(p.isCustom ? ctx.t('lib.customBadge') : getCatLabel(p.category, ctx))}</span>
        </div>
        <div class="ba-block before"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.beforeLabel'))}</span>${ctx.escapeHtml(p.raw_prompt_example)}</div>
        <div class="ba-block after"><span class="ba-label">${ctx.escapeHtml(preferEn ? ctx.t('lib.afterLabelEn') : ctx.t('lib.afterLabelZh'))}</span>${ctx.escapeHtml(afterText)}</div>
        <div class="row-wrap-tight">
          ${(p.operators_applied || []).map((o) => `<span class="badge badge-regular">${ctx.escapeHtml(o)}</span>`).join('')}
        </div>
        <div class="card-footer-actions">
          <span class="kbd-hint">${p.guardrails?.length ? ctx.escapeHtml(ctx.t('lib.guardrail', { text: p.guardrails[0] })) : ''}</span>
          <div class="row-gap-sm">
            <button type="button" class="btn-secondary" data-copy-pat="${ctx.escapeHtml(p.id)}">${ctx.escapeHtml(ctx.t('lib.copy'))}</button>
            <button type="button" class="btn-primary btn-compact" data-load-pat="${ctx.escapeHtml(p.id)}">${ctx.escapeHtml(ctx.t('lib.loadWb'))}</button>
          </div>
        </div>
      </article>`;
      })
      .join('');

    for (const b of grid.querySelectorAll('[data-copy-pat]')) {
      b.addEventListener('click', () => {
        const pat = patterns.find((x) => x.id === b.dataset.copyPat);
        if (pat) {
          const text = preferEn ? (pat.pro_prompt_en || pat.pro_prompt_zh) : pat.pro_prompt_zh;
          ctx.copyText(text, `${pat.id}`, b);
        }
      });
    }
    for (const b of grid.querySelectorAll('[data-load-pat]')) {
      b.addEventListener('click', () => {
        const pat = patterns.find((x) => x.id === b.dataset.loadPat);
        if (pat) ctx.loadIntoWorkbench(pat.raw_prompt_example, null);
      });
    }
  }

  for (const c of root.querySelectorAll('#pattern-cats .chip')) {
    c.addEventListener('click', () => {
      activeCat = c.dataset.cat;
      for (const x of root.querySelectorAll('#pattern-cats .chip')) x.classList.toggle('active', x === c);
      draw();
    });
  }
  document.getElementById('pattern-search').addEventListener('input', (e) => {
    query = e.target.value;
    draw();
  });

  draw();
}

let savedLexSubtab = 'vocab';

export function renderLexiconView(ctx) {
  const root = document.getElementById('view-lexicon');
  const kb = ctx.state.kb;
  let subtab = savedLexSubtab;
  let domainFilter = 'all';
  let query = '';
  const customCount = (kb.stats?.customTerms || 0) + (kb.stats?.customPatterns || 0) + (kb.stats?.customBanned || 0);
  const domainLabels = getDomainLabels(ctx);

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="subtabs" id="lex-subtabs">
        <button type="button" class="chip ${subtab === 'vocab' ? 'active' : ''}" data-sub="vocab">${ctx.escapeHtml(ctx.t('lib.sub.vocab', { n: kb.vocabulary.length }))}</button>
        <button type="button" class="chip ${subtab === 'principles' ? 'active' : ''}" data-sub="principles">${ctx.escapeHtml(ctx.t('lib.sub.principles', { p: kb.principles.pstack_principles.length, r: kb.principles.lauren_poteto_rules.length }))}</button>
        <button type="button" class="chip ${subtab === 'operators' ? 'active' : ''}" data-sub="operators">${ctx.escapeHtml(ctx.t('lib.sub.operators', { n: kb.operators.length }))}</button>
        <button type="button" class="chip ${subtab === 'custom' ? 'active' : ''}" data-sub="custom">${ctx.escapeHtml(ctx.t('lib.sub.custom', { n: customCount }))}</button>
      </div>
      <input type="text" class="search-input" id="lex-search" placeholder="${ctx.escapeHtml(ctx.t('lib.searchLex'))}" />
    </div>
    <div class="preset-bar" id="vocab-domain-bar">
      ${Object.entries(domainLabels)
        .map(([k, lbl]) => `<button type="button" class="chip ${k === 'all' ? 'active' : ''}" data-dom="${k}">${ctx.escapeHtml(lbl)}</button>`)
        .join('')}
    </div>
    <div class="cards-grid" id="lex-grid"></div>
  `;

  async function mutateCustom(action, item, okMsg) {
    try {
      const res = await fetch('/api/custom-kb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, item }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        ctx.showToast(data.error || 'Error');
        return null;
      }
      if (okMsg) ctx.showToast(okMsg);
      await ctx.reloadKnowledge();
      return data;
    } catch (err) {
      ctx.showToast(ctx.t('settings.netErr', { err: err.message }));
      return null;
    }
  }

  function draw() {
    const q = query.trim().toLowerCase();
    const grid = document.getElementById('lex-grid');
    document.getElementById('vocab-domain-bar').classList.toggle('hidden', subtab !== 'vocab');
    document.getElementById('lex-search').classList.toggle('hidden', subtab === 'custom');
    grid.className = subtab === 'custom' ? 'custom-kb-grid' : 'cards-grid';

    if (subtab === 'custom') {
      const u = kb.userKb || { terms: [], patterns: [], bannedZh: [], bannedEn: [] };
      const canEdit = kb.clientAccess?.canEditCustomKb !== false;
      const disAttr = canEdit ? '' : ' disabled';
      const presets = Array.isArray(ctx.state.presets) ? ctx.state.presets : [];

      grid.innerHTML = `
        ${canEdit ? '' : `<div class="readonly-notice" role="status">${ctx.escapeHtml(ctx.t('lib.readonlyNotice'))}</div>`}
        <article class="card pattern-card preset-packs-card">
          <div class="row-between-center">
            <div>
              <h3>${ctx.escapeHtml(ctx.t('lib.presets.title'))}</h3>
              <div class="custom-item-sub">${ctx.escapeHtml(ctx.t('lib.presets.sub'))}</div>
            </div>
            <span class="badge accent">${presets.length}</span>
          </div>
          <div class="preset-packs-list">
            ${
              presets.length === 0
                ? `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('lib.presets.empty'))}</div>`
                : presets
                    .map((pack) => {
                      const pName = ctx.isEn() ? (pack.name_en || pack.name_zh || pack.id) : (pack.name_zh || pack.name_en || pack.id);
                      const pDesc = ctx.isEn() ? (pack.description_en || pack.description_zh || '') : (pack.description_zh || pack.description_en || '');
                      const c = pack.customKb || {};
                      const statsStr = ctx.t('lib.presets.stats', {
                        t: (c.terms || []).length,
                        p: (c.patterns || []).length,
                        b: (c.bannedZh || []).length + (c.bannedEn || []).length,
                      });
                      return `
                        <div class="preset-pack-row">
                          <div class="preset-pack-main">
                            <span class="preset-pack-title">${ctx.escapeHtml(pName)}</span>
                            <span class="preset-pack-desc">${ctx.escapeHtml(pDesc)}</span>
                            <span class="preset-pack-stats">${ctx.escapeHtml(statsStr)}</span>
                          </div>
                          <button type="button" class="btn-secondary btn-compact-xs" data-import-preset="${ctx.escapeHtml(pack.id)}"${disAttr}>${ctx.escapeHtml(ctx.t('lib.presets.import'))}</button>
                        </div>`;
                    })
                    .join('')
            }
          </div>
        </article>

        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>${ctx.escapeHtml(ctx.t('lib.customTerms'))}</h3>
            <span class="badge accent">${ctx.escapeHtml(ctx.t('lib.countItems', { n: u.terms.length }))}</span>
          </div>
          <form class="custom-form" id="form-custom-term">
            <div class="form-grid-2">
              <input type="text" id="ct-term" placeholder="${ctx.escapeHtml(ctx.t('lib.ct.termPh'))}" required${disAttr} />
              <input type="text" id="ct-zh" placeholder="${ctx.escapeHtml(ctx.t('lib.ct.zhPh'))}"${disAttr} />
            </div>
            <input type="text" id="ct-def" placeholder="${ctx.escapeHtml(ctx.t('lib.ct.defPh'))}" required${disAttr} />
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>${ctx.escapeHtml(ctx.t('lib.ct.add'))}</button>
          </form>
          <div class="custom-item-list">
            ${
              u.terms.length === 0
                ? `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('lib.ct.empty'))}</div>`
                : u.terms
                    .map(
                      (t) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(t.term)}</strong>${t.zh ? ` · ${ctx.escapeHtml(t.zh)}` : ''}
                      <div class="custom-item-sub">${ctx.escapeHtml(t.definition)}</div>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-term="${ctx.escapeHtml(t.id)}"${disAttr}>${ctx.escapeHtml(ctx.t('lib.delete'))}</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>

        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>${ctx.escapeHtml(ctx.t('lib.customPatterns'))}</h3>
            <span class="badge accent">${ctx.escapeHtml(ctx.t('lib.countItems', { n: u.patterns.length }))}</span>
          </div>
          <form class="custom-form" id="form-custom-pat">
            <input type="text" id="cp-title" placeholder="${ctx.escapeHtml(ctx.t('lib.cp.titlePh'))}" required${disAttr} />
            <input type="text" id="cp-raw" placeholder="${ctx.escapeHtml(ctx.t('lib.cp.rawPh'))}"${disAttr} />
            <textarea class="custom-textarea" id="cp-pro" placeholder="${ctx.escapeHtml(ctx.t('lib.cp.proPh'))}" required${disAttr}></textarea>
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>${ctx.escapeHtml(ctx.t('lib.cp.add'))}</button>
          </form>
          <div class="custom-item-list">
            ${
              u.patterns.length === 0
                ? `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('lib.cp.empty'))}</div>`
                : u.patterns
                    .map(
                      (p) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(p.id)} · ${ctx.escapeHtml(p.title)}</strong>
                      <div class="custom-item-sub">${ctx.escapeHtml((p.pro_prompt_zh || p.pro_prompt_en || '').slice(0, 90))}</div>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-pat="${ctx.escapeHtml(p.id)}"${disAttr}>${ctx.escapeHtml(ctx.t('lib.delete'))}</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>

        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>${ctx.escapeHtml(ctx.t('lib.customBanned'))}</h3>
            <span class="badge accent">${ctx.escapeHtml(ctx.t('lib.countItems', { n: u.bannedZh.length + u.bannedEn.length }))}</span>
          </div>
          <form class="custom-form" id="form-custom-banned">
            <div class="form-grid-2">
              <input type="text" id="cb-word" placeholder="${ctx.escapeHtml(ctx.t('lib.cb.wordPh'))}" required${disAttr} />
              <select id="cb-lang" aria-label="${ctx.escapeHtml(ctx.t('lib.cb.langAria'))}"${disAttr}>
                <option value="zh">${ctx.escapeHtml(ctx.t('lib.cb.zh'))}</option>
                <option value="en">${ctx.escapeHtml(ctx.t('lib.cb.en'))}</option>
              </select>
            </div>
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>${ctx.escapeHtml(ctx.t('lib.cb.add'))}</button>
          </form>
          <div class="custom-item-list">
            ${
              u.bannedZh.length + u.bannedEn.length === 0
                ? `<div class="kbd-hint">${ctx.escapeHtml(ctx.t('lib.cb.empty'))}</div>`
                : [
                    ...u.bannedZh.map((w) => ({ w, lang: 'zh', lbl: ctx.t('lib.cb.zhShort') })),
                    ...u.bannedEn.map((w) => ({ w, lang: 'en', lbl: ctx.t('lib.cb.enShort') })),
                  ]
                    .map(
                      (x) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(x.w)}</strong> <span class="badge">${ctx.escapeHtml(x.lbl)}</span>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-banned="${ctx.escapeHtml(x.w)}" data-banned-lang="${x.lang}"${disAttr}>${ctx.escapeHtml(ctx.t('lib.delete'))}</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>
      `;

      for (const b of grid.querySelectorAll('[data-import-preset]')) {
        b.addEventListener('click', async () => {
          const pack = presets.find((p) => p.id === b.dataset.importPreset);
          if (!pack) return;
          b.disabled = true;
          b.textContent = ctx.t('lib.presets.importing');
          const res = await mutateCustom('import_bulk', { mode: 'merge', customKb: pack.customKb }, '');
          if (res) {
            const c = res.importedCounts || {};
            const added = (c.terms || 0) + (c.patterns || 0) + (c.banned || 0);
            const pName = ctx.isEn() ? (pack.name_en || pack.name_zh || pack.id) : (pack.name_zh || pack.name_en || pack.id);
            ctx.showToast(added > 0 ? ctx.t('lib.presets.imported', { name: pName, added }) : ctx.t('lib.presets.allDup', { name: pName }));
          } else {
            b.disabled = false;
            b.textContent = ctx.t('lib.presets.import');
          }
        });
      }

      document.getElementById('form-custom-term').addEventListener('submit', (e) => {
        e.preventDefault();
        mutateCustom(
          'add_term',
          {
            term: document.getElementById('ct-term').value,
            zh: document.getElementById('ct-zh').value,
            definition: document.getElementById('ct-def').value,
          },
          ctx.t('lib.ct.added')
        );
      });
      document.getElementById('form-custom-pat').addEventListener('submit', (e) => {
        e.preventDefault();
        mutateCustom(
          'add_pattern',
          {
            title: document.getElementById('cp-title').value,
            raw_prompt_example: document.getElementById('cp-raw').value,
            pro_prompt_zh: document.getElementById('cp-pro').value,
          },
          ctx.t('lib.cp.added')
        );
      });
      document.getElementById('form-custom-banned').addEventListener('submit', (e) => {
        e.preventDefault();
        mutateCustom(
          'add_banned',
          {
            word: document.getElementById('cb-word').value,
            lang: document.getElementById('cb-lang').value,
          },
          ctx.t('lib.cb.added')
        );
      });

      for (const b of grid.querySelectorAll('[data-del-term]')) {
        b.addEventListener('click', () => mutateCustom('delete_term', { id: b.dataset.delTerm }, ctx.t('lib.ct.deleted')));
      }
      for (const b of grid.querySelectorAll('[data-del-pat]')) {
        b.addEventListener('click', () => mutateCustom('delete_pattern', { id: b.dataset.delPat }, ctx.t('lib.cp.deleted')));
      }
      for (const b of grid.querySelectorAll('[data-del-banned]')) {
        b.addEventListener('click', () =>
          mutateCustom('delete_banned', { word: b.dataset.delBanned, lang: b.dataset.bannedLang }, ctx.t('lib.cb.deleted'))
        );
      }
      return;
    }

    if (subtab === 'vocab') {
      const list = kb.vocabulary.filter((v) => {
        if (domainFilter !== 'all' && v.domain !== domainFilter) return false;
        if (!q) return true;
        return `${v.term} ${v.zh} ${v.definition} ${v.prompt_effect} ${v.usage_example}`.toLowerCase().includes(q);
      });
      grid.innerHTML = list
        .map(
          (v) => `
        <article class="card pattern-card">
          <div class="row-between-start">
            <h3>${ctx.escapeHtml(v.term)}${!ctx.isEn() && v.zh ? ` <span class="text-muted-inline">· ${ctx.escapeHtml(v.zh)}</span>` : ''}</h3>
            <span class="badge${v.isCustom ? ' accent' : ''}">${ctx.escapeHtml(v.isCustom ? ctx.t('lib.customBadge') : (domainLabels[v.domain] || v.domain))}</span>
          </div>
          <div class="text-card-def">${ctx.escapeHtml(v.definition)}</div>
          <div class="ba-block"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.termEffect'))}</span>${ctx.escapeHtml(v.prompt_effect)}</div>
          <div class="ba-block after ba-expanded"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.termExample'))}</span>${ctx.escapeHtml(v.usage_example)}</div>
          <div class="card-footer-actions">
            <span class="kbd-hint">${ctx.escapeHtml(v.source)}</span>
            <div class="row-gap-sm">
              <button type="button" class="btn-secondary" data-copy-term="${ctx.escapeHtml(v.term)}">${ctx.escapeHtml(ctx.t('lib.copy'))}</button>
              <button type="button" class="btn-primary btn-compact" data-inject-term="${ctx.escapeHtml(v.term)}">${ctx.escapeHtml(ctx.t('lib.injectWb'))}</button>
            </div>
          </div>
        </article>`
        )
        .join('');

      for (const b of grid.querySelectorAll('[data-copy-term]')) {
        b.addEventListener('click', () => {
          const t = kb.vocabulary.find((x) => x.term === b.dataset.copyTerm);
          if (t) ctx.copyText(ctx.isEn() ? t.term : `${t.term} (${t.zh})`, t.term, b);
        });
      }
      for (const b of grid.querySelectorAll('[data-inject-term]')) {
        b.addEventListener('click', () => {
          const t = kb.vocabulary.find((x) => x.term === b.dataset.injectTerm);
          if (t) ctx.injectTerm(t);
        });
      }
      return;
    }

    if (subtab === 'principles') {
      const ps = kb.principles.pstack_principles.filter((p) =>
        !q || `${p.title} ${p.zh} ${p.rule} ${p.group}`.toLowerCase().includes(q)
      );
      const lr = kb.principles.lauren_poteto_rules.filter((r) =>
        !q || `${r.title} ${r.summary}`.toLowerCase().includes(q)
      );
      grid.innerHTML = [
        ...ps.map(
          (p) => `
          <article class="card pattern-card">
            <div class="row-between-center">
              <h3>${ctx.escapeHtml(p.title)}${!ctx.isEn() && p.zh ? ` · ${ctx.escapeHtml(p.zh)}` : ''}</h3>
              <span class="badge accent">${ctx.escapeHtml(p.group)}</span>
            </div>
            <div class="text-rule">${ctx.escapeHtml(p.rule)}</div>
            <div class="card-footer-actions">
              <span class="kbd-hint">pstack v${ctx.escapeHtml(kb.principles.pstack_version || '0.15.51')}</span>
              <button type="button" class="btn-secondary" data-copy-prin="${ctx.escapeHtml(p.title)}: ${ctx.escapeHtml(p.rule)}">${ctx.escapeHtml(ctx.t('lib.copyPrinciple'))}</button>
            </div>
          </article>`
        ),
        ...lr.map(
          (r) => `
          <article class="card pattern-card">
            <div class="row-between-center">
              <h3>${ctx.escapeHtml(r.title)}</h3>
              <span class="badge">lauren-poteto-rules</span>
            </div>
            <div class="text-rule">${ctx.escapeHtml(r.summary)}</div>
          </article>`
        ),
      ].join('');

      for (const b of grid.querySelectorAll('[data-copy-prin]')) {
        b.addEventListener('click', () => ctx.copyText(b.dataset.copyPrin, null, b));
      }
      return;
    }

    const preferEn = ctx.isEn();
    const ops = kb.operators.filter((o) =>
      !q || `${o.id} ${o.name_zh} ${o.name_en} ${o.add.join(' ')} ${o.remove.join(' ')}`.toLowerCase().includes(q)
    );
    grid.innerHTML = ops
      .map(
        (o) => `
      <article class="card pattern-card">
        <div class="row-between-center">
          <h3>${ctx.escapeHtml(preferEn ? (o.name_en || o.name_zh) : o.name_zh)} <span class="text-muted-inline">· ${ctx.escapeHtml(o.id)}</span></h3>
          <span class="badge">${ctx.escapeHtml(o.phase)}</span>
        </div>
        <div class="ba-block"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.opAdd'))}</span>${ctx.escapeHtml(o.add.join('; '))}</div>
        <div class="ba-block before"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.opRemove'))}</span>${ctx.escapeHtml(o.remove.join('; '))}</div>
        <div class="ba-block after"><span class="ba-label">${ctx.escapeHtml(ctx.t('lib.opTpl'))}</span>${ctx.escapeHtml(preferEn ? (o.template_en || o.template_zh) : o.template_zh)}</div>
        <div class="card-footer-actions">
          <span class="kbd-hint">${ctx.escapeHtml(o.skill_ref)}</span>
          <button type="button" class="btn-secondary" data-copy-op="${ctx.escapeHtml(o.id)}">${ctx.escapeHtml(ctx.t('lib.copyOp'))}</button>
        </div>
      </article>`
      )
      .join('');

    for (const b of grid.querySelectorAll('[data-copy-op]')) {
      b.addEventListener('click', () => {
        const op = kb.operators.find((x) => x.id === b.dataset.copyOp);
        if (op) ctx.copyText(preferEn ? (op.template_en || op.template_zh) : op.template_zh, op.id, b);
      });
    }
  }

  for (const b of root.querySelectorAll('#lex-subtabs .chip')) {
    b.addEventListener('click', () => {
      subtab = b.dataset.sub;
      savedLexSubtab = subtab;
      for (const x of root.querySelectorAll('#lex-subtabs .chip')) x.classList.toggle('active', x === b);
      draw();
    });
  }
  for (const b of root.querySelectorAll('#vocab-domain-bar .chip')) {
    b.addEventListener('click', () => {
      domainFilter = b.dataset.dom;
      for (const x of root.querySelectorAll('#vocab-domain-bar .chip')) x.classList.toggle('active', x === b);
      draw();
    });
  }
  document.getElementById('lex-search').addEventListener('input', (e) => {
    query = e.target.value;
    draw();
  });

  draw();
}

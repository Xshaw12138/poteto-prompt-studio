const CAT_LABELS = {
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

const DOMAIN_LABELS = {
  all: '全部领域',
  ux_frontend: '前端与 UX',
  game_feel_interaction: '游戏手感与交互',
  systems_formal: '并发与形式验证',
  testing_perf: '测试与性能',
  agent_meta: 'Agent 元术语',
};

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
            (c) => `<button type="button" class="chip ${c === 'all' ? 'active' : ''}" data-cat="${ctx.escapeHtml(c)}">${ctx.escapeHtml(CAT_LABELS[c] || c)}</button>`
          )
          .join('')}
      </div>
      <input type="text" class="search-input" id="pattern-search" placeholder="搜索模式标题、示例或算子... (Ctrl+K)" />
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
      grid.innerHTML = `<div class="card card-body">没有匹配的模式，换个关键词试试。</div>`;
      return;
    }

    grid.innerHTML = list
      .map(
        (p) => `
      <article class="card pattern-card">
        <div class="row-between-start">
          <h3>${ctx.escapeHtml(p.id)} · ${ctx.escapeHtml(p.title)}</h3>
          <span class="badge${p.isCustom ? ' accent' : ''}">${p.isCustom ? '自定义' : ctx.escapeHtml(CAT_LABELS[p.category] || p.category)}</span>
        </div>
        <div class="ba-block before"><span class="ba-label">Before 原始低效写法</span>${ctx.escapeHtml(p.raw_prompt_example)}</div>
        <div class="ba-block after"><span class="ba-label">After 升级版（中文）</span>${ctx.escapeHtml(p.pro_prompt_zh)}</div>
        <div class="row-wrap-tight">
          ${(p.operators_applied || []).map((o) => `<span class="badge badge-regular">${ctx.escapeHtml(o)}</span>`).join('')}
        </div>
        <div class="card-footer-actions">
          <span class="kbd-hint">${p.guardrails?.length ? `护栏: ${ctx.escapeHtml(p.guardrails[0])}` : ''}</span>
          <div class="row-gap-sm">
            <button type="button" class="btn-secondary" data-copy-pat="${ctx.escapeHtml(p.id)}">复制</button>
            <button type="button" class="btn-primary btn-compact" data-load-pat="${ctx.escapeHtml(p.id)}">载入工作台</button>
          </div>
        </div>
      </article>`
      )
      .join('');

    for (const b of grid.querySelectorAll('[data-copy-pat]')) {
      b.addEventListener('click', () => {
        const pat = patterns.find((x) => x.id === b.dataset.copyPat);
        if (pat) ctx.copyText(pat.pro_prompt_zh, `已复制 ${pat.id} 升级版`, b);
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

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="subtabs" id="lex-subtabs">
        <button type="button" class="chip ${subtab === 'vocab' ? 'active' : ''}" data-sub="vocab">高杠杆词库 (${kb.vocabulary.length})</button>
        <button type="button" class="chip ${subtab === 'principles' ? 'active' : ''}" data-sub="principles">工程原则 (${kb.principles.pstack_principles.length}+${kb.principles.lauren_poteto_rules.length})</button>
        <button type="button" class="chip ${subtab === 'operators' ? 'active' : ''}" data-sub="operators">转化算子 (${kb.operators.length})</button>
        <button type="button" class="chip ${subtab === 'custom' ? 'active' : ''}" data-sub="custom">我的定制库 (${customCount})</button>
      </div>
      <input type="text" class="search-input" id="lex-search" placeholder="搜索术语、释义、原则或算子... (Ctrl+K)" />
    </div>
    <div class="preset-bar" id="vocab-domain-bar">
      ${Object.entries(DOMAIN_LABELS)
        .map(([k, lbl]) => `<button type="button" class="chip ${k === 'all' ? 'active' : ''}" data-dom="${k}">${lbl}</button>`)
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
        ctx.showToast(data.error || '操作失败');
        return;
      }
      ctx.showToast(okMsg);
      await ctx.reloadKnowledge();
    } catch (err) {
      ctx.showToast(`网络错误: ${err.message}`);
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
      grid.innerHTML = `
        ${
          canEdit
            ? ''
            : `<div class="readonly-notice" role="status">当前处于局域网来宾只读保护模式：可浏览和注入词条，如需增删定制库请在本机操作。</div>`
        }
        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>自定义业务术语</h3>
            <span class="badge accent">${u.terms.length} 条</span>
          </div>
          <form class="custom-form" id="form-custom-term">
            <div class="form-grid-2">
              <input type="text" id="ct-term" placeholder="英文/专业词，如 zero-copy" required${disAttr} />
              <input type="text" id="ct-zh" placeholder="中文译名，如 零拷贝"${disAttr} />
            </div>
            <input type="text" id="ct-def" placeholder="一句话释义（用于重框与提示词注入）" required${disAttr} />
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>添加术语</button>
          </form>
          <div class="custom-item-list">
            ${
              u.terms.length === 0
                ? '<div class="kbd-hint">还没有自定义术语。添加后会立刻并入词库并支持离线自动匹配与一键注入。</div>'
                : u.terms
                    .map(
                      (t) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(t.term)}</strong>${t.zh ? ` · ${ctx.escapeHtml(t.zh)}` : ''}
                      <div class="custom-item-sub">${ctx.escapeHtml(t.definition)}</div>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-term="${ctx.escapeHtml(t.id)}"${disAttr}>删除</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>

        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>自定义提示词模板</h3>
            <span class="badge accent">${u.patterns.length} 条</span>
          </div>
          <form class="custom-form" id="form-custom-pat">
            <input type="text" id="cp-title" placeholder="模板标题，如 发版前回滚核对" required${disAttr} />
            <input type="text" id="cp-raw" placeholder="常见原始低效问法（可选）"${disAttr} />
            <textarea class="custom-textarea" id="cp-pro" placeholder="标准升级版提示词正文..." required${disAttr}></textarea>
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>添加模板</button>
          </form>
          <div class="custom-item-list">
            ${
              u.patterns.length === 0
                ? '<div class="kbd-hint">还没有自定义模板。添加后会置顶出现在「模式库」。</div>'
                : u.patterns
                    .map(
                      (p) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(p.id)} · ${ctx.escapeHtml(p.title)}</strong>
                      <div class="custom-item-sub">${ctx.escapeHtml(p.pro_prompt_zh.slice(0, 90))}</div>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-pat="${ctx.escapeHtml(p.id)}"${disAttr}>删除</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>

        <article class="card pattern-card">
          <div class="row-between-center">
            <h3>团队禁词（Anti-Slop）</h3>
            <span class="badge accent">${u.bannedZh.length + u.bannedEn.length} 条</span>
          </div>
          <form class="custom-form" id="form-custom-banned">
            <div class="form-grid-2">
              <input type="text" id="cb-word" placeholder="禁词，如 全面拉齐颗粒度" required${disAttr} />
              <select id="cb-lang" aria-label="禁词语言"${disAttr}>
                <option value="zh">中文禁词</option>
                <option value="en">英文禁词</option>
              </select>
            </div>
            <button type="submit" class="btn-primary btn-compact-md"${disAttr}>加入质检禁词表</button>
          </form>
          <div class="custom-item-list">
            ${
              u.bannedZh.length + u.bannedEn.length === 0
                ? '<div class="kbd-hint">还没有自定义禁词。加入后「去 AI 味质检仪」会立刻扫描拦截。</div>'
                : [
                    ...u.bannedZh.map((w) => ({ w, lang: 'zh', lbl: '中文' })),
                    ...u.bannedEn.map((w) => ({ w, lang: 'en', lbl: '英文' })),
                  ]
                    .map(
                      (x) => `
                  <div class="custom-item-row">
                    <div class="custom-item-main">
                      <strong>${ctx.escapeHtml(x.w)}</strong> <span class="badge">${x.lbl}</span>
                    </div>
                    <button type="button" class="btn-ghost-sm text-danger" data-del-banned="${ctx.escapeHtml(x.w)}" data-banned-lang="${x.lang}"${disAttr}>删除</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </article>
      `;

      document.getElementById('form-custom-term').addEventListener('submit', (e) => {
        e.preventDefault();
        mutateCustom(
          'add_term',
          {
            term: document.getElementById('ct-term').value,
            zh: document.getElementById('ct-zh').value,
            definition: document.getElementById('ct-def').value,
          },
          '已添加自定义术语'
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
          '已添加自定义模板'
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
          '已加入质检禁词表'
        );
      });

      for (const b of grid.querySelectorAll('[data-del-term]')) {
        b.addEventListener('click', () => mutateCustom('delete_term', { id: b.dataset.delTerm }, '已删除自定义术语'));
      }
      for (const b of grid.querySelectorAll('[data-del-pat]')) {
        b.addEventListener('click', () => mutateCustom('delete_pattern', { id: b.dataset.delPat }, '已删除自定义模板'));
      }
      for (const b of grid.querySelectorAll('[data-del-banned]')) {
        b.addEventListener('click', () =>
          mutateCustom('delete_banned', { word: b.dataset.delBanned, lang: b.dataset.bannedLang }, '已移除禁词')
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
          (v, idx) => `
        <article class="card pattern-card">
          <div class="row-between-start">
            <h3>${ctx.escapeHtml(v.term)} <span class="text-muted-inline">· ${ctx.escapeHtml(v.zh)}</span></h3>
            <span class="badge${v.isCustom ? ' accent' : ''}">${v.isCustom ? '自定义' : ctx.escapeHtml(DOMAIN_LABELS[v.domain] || v.domain)}</span>
          </div>
          <div class="text-card-def">${ctx.escapeHtml(v.definition)}</div>
          <div class="ba-block"><span class="ba-label">对提示词的效果</span>${ctx.escapeHtml(v.prompt_effect)}</div>
          <div class="ba-block after ba-expanded"><span class="ba-label">英文用法示例</span>${ctx.escapeHtml(v.usage_example)}</div>
          <div class="card-footer-actions">
            <span class="kbd-hint">${ctx.escapeHtml(v.source)}</span>
            <div class="row-gap-sm">
              <button type="button" class="btn-secondary" data-copy-term="${ctx.escapeHtml(v.term)}">复制</button>
              <button type="button" class="btn-primary btn-compact" data-inject-term="${ctx.escapeHtml(v.term)}">+ 注入工作台</button>
            </div>
          </div>
        </article>`
        )
        .join('');

      for (const b of grid.querySelectorAll('[data-copy-term]')) {
        b.addEventListener('click', () => {
          const t = kb.vocabulary.find((x) => x.term === b.dataset.copyTerm);
          if (t) ctx.copyText(`${t.term} (${t.zh})`, `已复制术语 ${t.term}`, b);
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
              <h3>${ctx.escapeHtml(p.title)} · ${ctx.escapeHtml(p.zh)}</h3>
              <span class="badge accent">${ctx.escapeHtml(p.group)}</span>
            </div>
            <div class="text-rule">${ctx.escapeHtml(p.rule)}</div>
            <div class="card-footer-actions">
              <span class="kbd-hint">pstack v${ctx.escapeHtml(kb.principles.pstack_version || '0.15.51')}</span>
              <button type="button" class="btn-secondary" data-copy-prin="${ctx.escapeHtml(p.title)}: ${ctx.escapeHtml(p.rule)}">复制点名句</button>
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
        b.addEventListener('click', () => ctx.copyText(b.dataset.copyPrin, '已复制原则纠偏句', b));
      }
      return;
    }

    // operators
    const ops = kb.operators.filter((o) =>
      !q || `${o.id} ${o.name_zh} ${o.name_en} ${o.add.join(' ')} ${o.remove.join(' ')}`.toLowerCase().includes(q)
    );
    grid.innerHTML = ops
      .map(
        (o) => `
      <article class="card pattern-card">
        <div class="row-between-center">
          <h3>${ctx.escapeHtml(o.name_zh)} <span class="text-muted-inline">· ${ctx.escapeHtml(o.id)}</span></h3>
          <span class="badge">${ctx.escapeHtml(o.phase)}</span>
        </div>
        <div class="ba-block"><span class="ba-label">ADD 补入</span>${ctx.escapeHtml(o.add.join('；'))}</div>
        <div class="ba-block before"><span class="ba-label">REMOVE 剔除</span>${ctx.escapeHtml(o.remove.join('；'))}</div>
        <div class="ba-block after"><span class="ba-label">模板示例（中文）</span>${ctx.escapeHtml(o.template_zh)}</div>
        <div class="card-footer-actions">
          <span class="kbd-hint">${ctx.escapeHtml(o.skill_ref)}</span>
          <button type="button" class="btn-secondary" data-copy-op="${ctx.escapeHtml(o.id)}">复制模板</button>
        </div>
      </article>`
      )
      .join('');

    for (const b of grid.querySelectorAll('[data-copy-op]')) {
      b.addEventListener('click', () => {
        const op = kb.operators.find((x) => x.id === b.dataset.copyOp);
        if (op) ctx.copyText(op.template_zh, `已复制算子模板 ${op.id}`, b);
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

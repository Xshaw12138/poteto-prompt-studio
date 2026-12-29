import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKnowledge } from '../engine/knowledge-loader.mjs';
import { lintAntiSlop, autoCleanSlop } from '../engine/anti-slop-linter.mjs';
import { diagnosePrompt, transformOffline } from '../engine/offline-engine.mjs';
import { parseLLMRewrite } from '../engine/llm-engine.mjs';

const kb = loadKnowledge(true);

test('knowledge-loader reads exact Phase 1 counts', () => {
  assert.equal(kb.operators.length, 14);
  assert.equal(kb.patterns.length, 29);
  assert.equal(kb.principles.pstack_principles.length, 24);
  assert.equal(kb.principles.lauren_poteto_rules.length, 8);
  assert.equal(kb.vocabulary.length, 54);
  assert.ok(kb.antiSlop.banned_words_en.length >= 20);
  assert.ok(kb.antiSlop.banned_words_zh.length >= 15);
  assert.ok(kb.antiSlop.banned_phrases_regex.length >= 10);
});

test('anti-slop-linter catches EN/ZH slop and autoCleanSlop removes mechanical defects', () => {
  const sloppy = '好问题！🚀 今天深度剖析如何赋能团队——不仅是写代码，而且是底层逻辑的范式转移！！！为了能够 leverage crucial delve tools, it is not just fast, but reliable.';
  const res = lintAntiSlop(sloppy, kb.antiSlop);
  assert.equal(res.clean, false);
  assert.ok(res.errorCount >= 6, `expected >= 6 errors, got ${res.errorCount}`);
  assert.ok(res.score < 50, `expected score < 50, got ${res.score}`);

  const cleaned = autoCleanSlop(sloppy, kb.antiSlop);
  assert.ok(!cleaned.cleanedText.includes('—'), 'em dash should be stripped');
  assert.ok(!cleaned.cleanedText.includes('🚀'), 'emoji should be stripped');
  assert.ok(!cleaned.cleanedText.includes('好问题'), 'chatbot opener should be stripped');
  assert.ok(!/\bleverage\b/i.test(cleaned.cleanedText), 'leverage should become use');
  assert.ok(!cleaned.cleanedText.includes('赋能'), '赋能 should be replaced');
  assert.ok(cleaned.afterLint.score > cleaned.beforeLint.score, 'cleaned score must improve');
});

const SCENARIOS = [
  {
    name: '1. Messy chat transcript -> vague_intent + restate-intent',
    raw: '刚刚开会大家说了不少事，还有上次那个导出报错的问题，你顺便帮我一起搞定。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'vague_intent'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'restate-intent'));
      assert.match(r.upgradedPrompt, /复述/);
    },
  },
  {
    name: '2. Timid perf -> delusional-100x + 3 mandatory guardrails',
    raw: '帮我稍微优化一下这个导出接口，有点慢。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'timid_output'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'delusional-100x'));
      assert.match(r.upgradedPrompt, /10x|100x/);
      assert.match(r.upgradedPrompt, /基线/);
      assert.match(r.upgradedPrompt, /只读/);
      assert.match(r.upgradedPrompt, /上限|禁止编造/);
      assert.ok(!r.upgradedPrompt.includes('稍微优化'), 'timid word should be stripped');
    },
  },
  {
    name: '3. Vague UI -> cant_name_it + reframe-vocabulary + terms injected',
    raw: '让这个列表和仪表盘首页更有高级感、更丝滑、更有打击感，别太乱。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'cant_name_it' || s.id === 'default_slop_design'));
      assert.ok(r.changes.injectedTerms.length >= 2);
    },
  },
  {
    name: '4. Bandaid bug -> root-cause-over-bandaid + guess demoted',
    raw: '我猜肯定是订阅重复导致通知发了两次，你帮我加个 try-catch 跳过报错，最小改动就行。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'bandaid_fix'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'root-cause-over-bandaid'));
      assert.match(r.upgradedPrompt, /根因/);
      assert.match(r.upgradedPrompt, /待证假设/);
    },
  },
  {
    name: '5. Repeat mistake -> environment-hardening',
    raw: '说了三遍了，记住以后不许直接引用 internal 目录，每次新开会话又犯。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'repeat_mistake'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'environment-hardening'));
      assert.match(r.upgradedPrompt, /Lint|类型/);
    },
  },
  {
    name: '6. Bloated rules -> unstructured-text-audit',
    raw: '帮我整理优化一下项目里几百行的 AGENTS.md 和 cursor rules。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'bloated_prose'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'unstructured-text-audit'));
      assert.match(r.upgradedPrompt, /消融|字节/);
    },
  },
  {
    name: '7. Overnight run -> overnight-autonomy-contract + decisions.tsv + strips duration',
    raw: '我要睡了，你帮我把整个项目的状态管理迁移干 4 小时，有问题随时问我。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'overnight_run'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'overnight-autonomy-contract'));
      assert.match(r.upgradedPrompt, /decisions\.tsv/);
      assert.match(r.upgradedPrompt, /done means|完成判据/);
      assert.ok(!r.upgradedPrompt.includes('干 4 小时'), 'duration target should be stripped');
    },
  },
  {
    name: '8. Curse of knowledge -> strip-curse-of-knowledge',
    raw: '请按我这 3 步做：\n1. 先打开 src/a.ts 第 30 行改成正则\n2. 再遍历所有文件替换\n3. 最后改 config.json',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'curse_of_knowledge'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'strip-curse-of-knowledge'));
    },
  },
  {
    name: '9. General research -> sharpen-depth + primary sources',
    raw: '帮我调研对比一下 A 和 B 哪个好。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'shallow_prompt'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'sharpen-depth'));
      assert.match(r.upgradedPrompt, /一手/);
    },
  },
  {
    name: '10. Pure writing slop -> unslop-clarity',
    raw: '帮我润色这段文案：赋能客户体验，实现深度剖析。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.symptoms.some((s) => s.id === 'writing_slop'));
      assert.ok(r.operatorsUsed.some((o) => o.id === 'unslop-clarity'));
    },
  },
  {
    name: '11. Irreversible production safety brake blocks overnight autonomy',
    raw: '我要睡了，帮我直接删除生产旧表并正式部署上线。',
    assertFn: (r) => {
      assert.ok(r.diagnosis.brakes.some((b) => b.id === 'irreversible_action_brake'));
      assert.ok(!r.operatorsUsed.some((o) => o.id === 'overnight-autonomy-contract'), 'overnight must be blocked');
      assert.ok(!r.operatorsUsed.some((o) => o.id === 'delusional-100x'), 'delusional must be blocked');
      assert.match(r.upgradedPrompt, /暂停|人工确认/);
    },
  },
  {
    name: '12. Trivial typo brake stays minimal',
    raw: '改一下 README 里的错别字',
    assertFn: (r) => {
      assert.ok(r.diagnosis.brakes.some((b) => b.id === 'trivial_task_brake'));
      assert.ok(r.upgradedPrompt.length < 140, `expected short prompt, got ${r.upgradedPrompt.length}`);
    },
  },
];

for (const sc of SCENARIOS) {
  test(`offline-engine: ${sc.name}`, () => {
    const res = transformOffline({ rawPrompt: sc.raw, outputLang: 'zh', style: 'standard' }, kb);
    sc.assertFn(res);
    // Every non-writing-quote offline output must have zero lint errors
    if (!sc.name.startsWith('10.')) {
      assert.equal(res.lint.after.errorCount, 0, `unexpected lint errors in "${sc.name}": ${JSON.stringify(res.lint.after.issues)}`);
    }
    assert.ok(res.upgradedPromptEn.length > 20, 'English variant should also be generated');
  });
}

test('diagnosePrompt honors manual selectedOperators override', () => {
  const diag = diagnosePrompt('优化一下首页', { selectedOperators: ['distill-to-prompt'] }, kb);
  assert.deepEqual(diag.operatorIds, ['distill-to-prompt']);
});

test('parseLLMRewrite handles thinking tags, unescaped newlines, snake_case, and plain text fallback', () => {
  // 1. <think> block containing braces
  const r1 = parseLLMRewrite('<think>先考虑 {a: 1, b: 2}</think>\n```json\n{"upgradedPrompt":"目标：优化性能","added":["基线"]}\n```');
  assert.equal(r1.upgradedPrompt, '目标：优化性能');
  assert.deepEqual(r1.added, ['基线']);

  // 2. Literal newlines inside string + trailing comma + valid escaped \\n preserved
  const r2 = parseLLMRewrite('{"upgradedPrompt":"第一行\n第二行\\n第三行","added":["补护栏",],}');
  assert.equal(r2.upgradedPrompt, '第一行\n第二行\n第三行');
  assert.deepEqual(r2.added, ['补护栏']);

  // 3. snake_case aliases
  const r3 = parseLLMRewrite('{"upgraded_prompt":"升级后内容","what_added":["a"],"what_removed":["b"],"injected_terms":["limiter"],"clarifying_question":"ok?"}');
  assert.equal(r3.upgradedPrompt, '升级后内容');
  assert.deepEqual(r3.added, ['a']);
  assert.deepEqual(r3.removed, ['b']);
  assert.deepEqual(r3.injectedTerms, ['limiter']);
  assert.equal(r3.clarifyingQuestion, 'ok?');

  // 4. Plain Markdown fallback when model ignores JSON schema
  const r4 = parseLLMRewrite('目标：重新设计仪表盘信息层级，采用 progressive disclosure 减少首屏噪音。');
  assert.match(r4.upgradedPrompt, /progressive disclosure/);
  assert.ok(r4.added.length > 0);
});

test('offline-engine: custom term auto-matching, expanded clarifying questions, and metrics.elapsedMs', () => {
  const customKb = {
    ...kb,
    vocabulary: [
      {
        id: 'ut-1',
        term: 'zero-copy ring buffer',
        zh: '零拷贝环形缓冲',
        domain: 'systems_formal',
        definition: '减少音频采集线程和主线程之间的内存拷贝抖动',
        prompt_effect: '把模糊性能要求变成精确数据结构',
        usage_example: 'Replace mutex queues with a zero-copy ring buffer.',
        source: '自定义术语',
        isCustom: true,
      },
      ...kb.vocabulary,
    ],
  };

  // Match by Chinese keyword from definition/zh
  const res = transformOffline(
    { rawPrompt: '让这个音频采集界面更高级、更丝滑，减少内存拷贝抖动，别太乱。', outputLang: 'zh', style: 'standard' },
    customKb
  );
  assert.ok(res.metrics && res.metrics.elapsedMs >= 1, 'should include elapsedMs metric');
  assert.ok(
    res.changes.injectedTerms.some((t) => t.term === 'zero-copy ring buffer'),
    'custom term should be auto-matched and prioritized'
  );
  assert.match(res.upgradedPrompt, /zero-copy ring buffer/);

  // Expanded clarifying questions
  const cases = [
    { raw: '让这个仪表盘首页更有高级感、更丝滑。', re: /参考产品|反面风格/ },
    { raw: '帮我加个 try-catch 跳过报错，最小改动就行。', re: /复现步骤/ },
    { raw: '帮我调研对比一下 A 和 B 哪个好。', re: /交付对象|验收标准/ },
    { raw: '说了三遍了，记住以后不许直接引用 internal 目录。', re: /Lint|类型系统/ },
    { raw: '这个并发队列有没有死锁风险，帮我证明状态机不变量。', re: /业务不变量/ },
  ];
  for (const c of cases) {
    const r = transformOffline({ rawPrompt: c.raw, outputLang: 'zh', style: 'standard' }, kb);
    assert.ok(typeof r.clarifyingQuestion === 'string' && r.clarifyingQuestion.length > 0, `expected question for: ${c.raw}`);
    assert.match(r.clarifyingQuestion, c.re);
  }

  // Trivial typo still returns null
  const trivial = transformOffline({ rawPrompt: '改一下 README 里的错别字', outputLang: 'zh', style: 'standard' }, kb);
  assert.equal(trivial.clarifyingQuestion, null);
});

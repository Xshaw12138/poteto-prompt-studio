import { lintAntiSlop, autoCleanSlop } from './anti-slop-linter.mjs';

export const SYMPTOM_META = {
  vague_intent: { label: '意图混乱', en: 'Vague Intent', desc: '信息杂乱或目标未对齐，易让 AI 理解偏', ops: ['restate-intent', 'strip-curse-of-knowledge', 'unslop-clarity'] },
  cant_name_it: { label: '词穷表达', en: 'Missing Vocabulary', desc: '感性形容词居多，缺乏准确领域术语', ops: ['reframe-vocabulary', 'sharpen-depth', 'unslop-clarity'] },
  shallow_prompt: { label: '需求太浅', en: 'Shallow Prompt', desc: '笼统发问，缺少一手材料与客观验真标准', ops: ['sharpen-depth', 'empirical-proof', 'unslop-clarity'] },
  timid_output: { label: '目标太保守', en: 'Timid Ask', desc: '温和措辞易换来局部微调而非结构跃升', ops: ['delusional-100x', 'empirical-proof', 'unslop-clarity'] },
  fake_success: { label: '缺实证验真', en: 'Unverified Claims', desc: '容易只看 build passed 或口头汇报', ops: ['empirical-proof', 'unslop-clarity'] },
  bandaid_fix: { label: '打补丁倾向', en: 'Bandaid Fix', desc: '临时绕过或吞报错会被后续 Agent 复制放大', ops: ['root-cause-over-bandaid', 'empirical-proof', 'unslop-clarity'] },
  repeat_mistake: { label: '重复犯错', en: 'Recurring Mistake', desc: '聊天纠偏是一次性的，需上移到结构检查', ops: ['environment-hardening', 'unslop-clarity'] },
  bloated_prose: { label: '规则文档臃肿', en: 'Bloated Prose', desc: 'AGENTS.md/rules 过厚易稀释注意力', ops: ['unstructured-text-audit', 'unslop-clarity'] },
  unfamiliar_code: { label: '陌生代码库', en: 'Unfamiliar Code', desc: '未摸清机制与历史前直接修改风险高', ops: ['restate-intent', 'strip-curse-of-knowledge', 'empirical-proof'] },
  overnight_run: { label: '离席通宵自治', en: 'Overnight Run', desc: '缺少完成判据、权限边界与决策留痕', ops: ['deepcoding-frontload', 'overnight-autonomy-contract', 'empirical-proof'] },
  default_slop_design: { label: '防平庸默认设计', en: 'Default Slop Design', desc: '直接求精致成品容易吐出千篇一律模板', ops: ['max-entropy-exploration', 'reframe-vocabulary', 'unslop-clarity'] },
  curse_of_knowledge: { label: '知识诅咒/管太细', en: 'Curse of Knowledge', desc: '手把手规定微观 How 会憋死强模型', ops: ['strip-curse-of-knowledge', 'deepcoding-frontload', 'empirical-proof'] },
  distill_spec: { label: '系统蒸馏规格', en: 'Distill Spec', desc: '需压缩成高密度可复刻技术规格', ops: ['distill-to-prompt', 'unslop-clarity'] },
  writing_slop: { label: '文案 AI 味重', en: 'Writing Slop', desc: '需去掉装腔词、套话、破折号与强行排比', ops: ['unslop-clarity'] },
  demo_first: { label: '空谈该不该做', en: 'Debating Without Demo', desc: '应先做可丢弃原型再讨论取舍', ops: ['max-entropy-exploration', 'unslop-clarity'] },
  formal_concurrency: { label: '并发/状态机不变量', en: 'Formal & Concurrency', desc: '需验证 safety/liveness/死锁与反例', ops: ['deepcoding-frontload', 'delusional-100x', 'empirical-proof'] },
};

const SYMPTOM_RULES = [
  { id: 'bloated_prose', weight: 10, re: /agents\.md|claude\.md|cursor\s*rules|\.cursorrules|rules\s*太长|规则.*(?:膨胀|臃肿|太多|几百行|整理|优化)|skill.*(?:膨胀|太多)/i },
  { id: 'overnight_run', weight: 10, re: /我要睡|去睡了|通宵|离席|开会期间|一口气.*做完|别停下来问|无人值守|干\s*\d+\s*小时|跑\s*\d+\s*小时|going to bed|overnight|don't stop/i },
  { id: 'repeat_mistake', weight: 10, re: /说了[三二两四五]遍|反复|又犯|老是忘|每次都|记住以后|不要再|不许再|keeps? making the same|repeat mistake/i },
  { id: 'bandaid_fix', weight: 9, re: /try\s*[-/]?\s*catch|加个判断跳过|跳过报错|吞掉报错|打个补丁|最小改动|能跑就行|临时绕过|workaround|band\s*-?\s*aid|quick fix|suppress/i },
  { id: 'formal_concurrency', weight: 9, re: /并发|死锁|锁序|状态机|分布式|竞态|线程安全|一致性|tla\+|linearizab|deadlock|liveness|race condition|state machine|queue/i },
  { id: 'distill_spec', weight: 9, re: /蒸馏|压缩成.*(?:prompt|提示词|规格)|总结成.*(?:prompt|提示词|规格)|复刻.*系统|distill/i },
  { id: 'demo_first', weight: 8, re: /应不应该|该不该做|值不值得做|写份可行性|分析一下要不要|should we build/i },
  { id: 'default_slop_design', weight: 8, re: /仪表盘|首页|落地页|惊艳|漂亮|现代感|dashboard|landing page|ui设计|设计一个.*页面|设计.*界面|千篇一律/i },
  { id: 'cant_name_it', weight: 8, re: /高级感|丝滑|顺手|打击感|别太乱|好看|大气|质感|说不清|不知道叫什么|词穷|feel smoother|more polished/i },
  { id: 'timid_output', weight: 8, re: /稍微|有点慢|快一点|优化一下|清理一下|补点测试|重构清理|冗[余杂]|a bit faster|slightly|clean up|optimize a bit|make it faster/i },
  { id: 'fake_success', weight: 8, re: /修好了吗|改好了吗|确认没问题|能上线|测一下快了多少|benchmark|build passed|is it fixed|有没有问题/i },
  { id: 'unfamiliar_code', weight: 7, re: /陌生|刚接手|老是挂|诡异|一直报错|初始化.*挂|不知道为什么|进去重构|unfamiliar|weird bug|keeps crashing/i },
  { id: 'writing_slop', weight: 8, re: /润色|去\s*ai\s*味|改写.*(?:文章|推文|文案|邮件|报告|pr)|写.*(?:推文|tweet|文案|博客)|unslop|赋能|抓手|底层逻辑|范式转移|不仅.*而且|delve|crucial|leverage/i },
  { id: 'shallow_prompt', weight: 6, re: /调研|对比.*哪个好|选型|写个方案|完善.*提示词|重写.*提示词|分析一下|怎么设计|compare .* vs|research/i },
  { id: 'curse_of_knowledge', weight: 7, re: /第一步.*第二步|按我这\s*\d+\s*步|先打开.*第\s*\d+\s*行|用.*正则|我猜肯定是|我估计是|step\s*1.*step\s*2/i },
  { id: 'vague_intent', weight: 6, re: /群聊|会议记录|slack|微信|刚刚开会|大家说|帮我搞定|顺便|还有上次|乱七八糟/i },
];

const IRREVERSIBLE_RE = /删库|删除?生产|生产数据|清空表|drop\s+table|truncate|force\s*-?\s*push|强推|正式部署|生产发布|deploy\s+prod|扣款|付款|花钱|群发|对外发消息|发邮件给客户|send\s+email/i;
const TRIVIAL_RE = /^(?:帮我)?(?:改|修正?|修复?|更新)?(?:一下)?\s*(?:readme|文档|注释|标题|文案)?\s*(?:里|中)?(?:的)?\s*(?:错别字|拼写|typo|标点|大小写)/i;

const VOCAB_CUES = [
  { re: /慢|卡|等|加载|切换|响应|延迟|latency|slow|spinner|loading/i, terms: ['perceived latency', 'optimistic UI', 'limiter'] },
  { re: /乱|复杂|拥挤|简洁|信息多|clutter|overload|clean ui|仪表盘|首页|设计/i, terms: ['progressive disclosure', 'information scent', 'silhouette readability', 'sightlines'] },
  { re: /挂|超时|报错|失败|降级|离线|timeout|fallback|error/i, terms: ['graceful degradation', 'blast radius', 'idempotency'] },
  { re: /打击感|手感|动效|动画|交互|点击|按钮|滚动|跳跃|游戏|game|feel/i, terms: ['hitstop', 'impact frame', 'coyote time', 'input buffering', 'hit confirmation', 'momentum preservation', 'weight transfer'] },
  { re: /并发|锁|死锁|队列|状态机|分布式|一致|race|deadlock|queue|state|lock/i, terms: ['liveness', 'safety', 'deadlock freedom', 'linearizability', 'invariants', 'counterexample', 'make illegal states unrepresentable'] },
  { re: /测试|断言|mock|覆盖|回归|bug|test/i, terms: ['property-based testing', 'vacuously true', 'fuzzing', 'expect / snapshot test'] },
  { re: /性能|提速|benchmark|优化|慢|perf|fast/i, terms: ['limiter', 'invariants', 'deterministic simulation testing'] },
  { re: /音频|声音|bgm|音效|audio|sound/i, terms: ['audio ducking', 'sound occlusion', 'audio prioritization'] },
  { re: /新手|引导|教程|onboarding|tutorial/i, terms: ['invisible tutorial', 'diegetic UI', 'information scent'] },
  { re: /ai|agent|rules|agents\.md|skill|提示词|通宵/i, terms: ['TRM', 'deepcoding', 'feature map', 'blinded ablation eval'] },
];

const PATTERN_CUE_MAP = {
  vague_intent: ['P01', 'P02'],
  cant_name_it: ['P04', 'P05'],
  shallow_prompt: ['P05', 'P27'],
  timid_output: ['P06', 'P07', 'P08'],
  fake_success: ['P10', 'P14', 'P13'],
  bandaid_fix: ['P11', 'P12'],
  repeat_mistake: ['P22', 'P24'],
  bloated_prose: ['P23', 'P24'],
  unfamiliar_code: ['P20', 'P21'],
  overnight_run: ['P25', 'P26'],
  default_slop_design: ['P15', 'P16'],
  curse_of_knowledge: ['P01', 'P17'],
  distill_spec: ['P19'],
  writing_slop: ['P28'],
  demo_first: ['P16'],
  formal_concurrency: ['P09'],
};

const PRINCIPLE_CUE_MAP = {
  timid_output: ['laziness-protocol', 'explain-the-number', 'prove-it-works'],
  bandaid_fix: ['fix-root-causes', 'attack-the-premise', 'prove-it-works'],
  fake_success: ['prove-it-works', 'explain-the-number', 'test-behavior-not-implementation'],
  repeat_mistake: ['encode-lessons-in-structure', 'build-the-lever', 'type-system-discipline'],
  bloated_prose: ['subtract-before-you-add', 'encode-lessons-in-structure', 'guard-the-context-window'],
  overnight_run: ['sequence-verifiable-units', 'separate-before-serializing-shared-state', 'never-block-on-the-human'],
  default_slop_design: ['exhaust-the-design-space', 'experience-first'],
  formal_concurrency: ['model-the-domain', 'type-system-discipline', 'make-operations-idempotent'],
  curse_of_knowledge: ['foundational-thinking', 'outcome-oriented-execution'],
  unfamiliar_code: ['attack-the-premise', 'fix-root-causes'],
  shallow_prompt: ['foundational-thinking', 'prove-it-works'],
  cant_name_it: ['experience-first', 'model-the-domain'],
  writing_slop: ['minimize-reader-load'],
  vague_intent: ['foundational-thinking'],
  distill_spec: ['minimize-reader-load', 'model-the-domain'],
  demo_first: ['exhaust-the-design-space', 'never-block-on-the-human'],
};

const TIMID_WORDS_ZH = /(稍微|尽量|适当|略微|一点点|勉强|差不多就行|大概看一下|不麻烦的话|能跑就行)/g;
const TIMID_WORDS_EN = /\b(a little bit|slightly|maybe try to|if possible|kind of|sort of|a bit)\b/gi;
const OVERNIGHT_DURATION_RE = /(?:干|跑|做)\s*\d+\s*个?小时/g;
const GUESS_RE = /(?:我猜(?:可能是|应该是|是)?|我估计(?:是)?|应该是|肯定是)([^。！？\n;；]{2,60})/;

function detectDomain(text, symptoms, overrideDomain) {
  if (overrideDomain && overrideDomain !== 'auto') return overrideDomain;
  const ids = symptoms.map((s) => s.id);
  if (ids.includes('writing_slop') && !/代码|接口|bug|repo|agents\.md/i.test(text)) return 'writing';
  if (ids.includes('default_slop_design') || ids.includes('cant_name_it')) return 'design_ux';
  if (ids.includes('bandaid_fix') || ids.includes('unfamiliar_code')) return 'debugging';
  if (ids.includes('formal_concurrency') || ids.includes('distill_spec') || /架构|状态机|重构|迁移|architect|migrate/i.test(text)) return 'architecture';
  if (ids.includes('overnight_run') || ids.includes('bloated_prose') || ids.includes('repeat_mistake')) return 'automation';
  if (/调研|选型|对比|报告|research|compare/i.test(text) && !/代码|api|库/i.test(text)) return 'research';
  return 'coding';
}

function estimateTRM(text, symptoms, overrideTRM) {
  if (overrideTRM && overrideTRM !== 'auto') return overrideTRM;
  const ids = new Set(symptoms.map((s) => s.id));
  if (
    ids.has('unfamiliar_code') ||
    ids.has('vague_intent') ||
    IRREVERSIBLE_RE.test(text) ||
    /无测试|没有测试|刚接手|陌生|第一次做|不确定/i.test(text)
  ) {
    return 'low';
  }
  if (
    ids.has('overnight_run') ||
    ids.has('timid_output') ||
    /已有测试|基准|benchmark|ci|稳定/i.test(text)
  ) {
    return 'high';
  }
  return 'medium';
}

function stripAndExtractCoreGoal(rawPrompt, activeOps, removedLog) {
  let core = String(rawPrompt || '').trim();
  const hadSlop = autoCleanSlop(core, { banned_words_en: [], banned_words_zh: [], banned_phrases_regex: [] });
  if (hadSlop.appliedFixes.length > 0 && core.match(/[🚀🔥💡✅👇🎯✨—–]/)) {
    core = core.replace(/[🚀🔥💡✅👇🎯✨]\s*/g, '').replace(/\s*[—–]\s*/g, '，');
    removedLog.push('删去装饰 emoji 与破折号');
  }

  let extractedGuess = null;
  if (activeOps.includes('strip-curse-of-knowledge') || activeOps.includes('root-cause-over-bandaid')) {
    const gm = core.match(GUESS_RE);
    if (gm) {
      extractedGuess = gm[1].trim();
      core = core.replace(gm[0], '').replace(/[，,、\s]{2,}/g, '，').trim();
      removedLog.push(`将未验证的先入为主猜测（「${extractedGuess}」）降级为待证假设，避免带偏排查`);
    }
  }

  if (activeOps.includes('delusional-100x')) {
    if (TIMID_WORDS_ZH.test(core)) {
      core = core.replace(TIMID_WORDS_ZH, '');
      removedLog.push('删去软弱保守修饰词（稍微 / 尽量 / 适当 / 能跑就行）');
    }
    if (TIMID_WORDS_EN.test(core)) {
      core = core.replace(TIMID_WORDS_EN, '');
      removedLog.push('Removed timid hedges (slightly / a bit / if possible)');
    }
  }

  if (activeOps.includes('overnight-autonomy-contract') && OVERNIGHT_DURATION_RE.test(core)) {
    core = core.replace(OVERNIGHT_DURATION_RE, '');
    removedLog.push('删去无效时长指标（如「干 4 小时」），替换为可证伪完成判据');
  }

  if (activeOps.includes('strip-curse-of-knowledge')) {
    const stepMatches = core.match(/(?:第[一二三四五六七八九十\d]+步|step\s*\d+|\d+[\.、])\s*[^\n。；;]+/gi);
    if (stepMatches && stepMatches.length >= 3) {
      removedLog.push(`剥离 ${stepMatches.length} 条微观实现步骤（避免知识诅咒限制模型解空间），保留目标与硬约束`);
    }
  }

  // Clean dangling punctuation
  core = core
    .replace(/^[，,、。；;\s]+/, '')
    .replace(/[，,、；;\s]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!core) core = String(rawPrompt || '').trim();
  return { core, extractedGuess };
}

function chooseDelusionalLever(text) {
  if (/删|清理|冗余|重构|dead code|clean|refactor|delete|half/i.test(text)) {
    return {
      mode: 'radical_subtraction',
      zh: '在不破坏任何现有用户可见行为的前提下，删掉 50% 的冗余代码、死分支和多余配置',
      en: 'Delete 50% of the redundant code, dead branches, and config without breaking any existing user-visible behavior',
    };
  }
  if (/测试|回归|bug|test|regression/i.test(text)) {
    return {
      mode: 'total_systematization',
      zh: '梳理历史记录里修过的同类 bug，全部转成永久性的 property-based test 或回归测试（如适用跑 1,000+ 组输入）',
      en: 'Turn every historical bug in this module into a permanent property-based or regression test (1,000+ generated inputs where applicable)',
    };
  }
  if (/并发|状态机|不变量|死锁|队列|一致|invariant|deadlock|queue|state|formal/i.test(text)) {
    return {
      mode: 'exhaustive_proof',
      zh: '提取全部隐式不变量（safety / liveness / deadlock freedom），建轻量模型形式化证明，或给出最小可复现反例',
      en: 'Extract all implicit invariants (safety, liveness, deadlock freedom), formally prove them under stated assumptions, or produce minimal counterexamples',
    };
  }
  return {
    mode: 'metric_leap',
    zh: '将核心性能指标推进 10x 到 100x，或逼近有实测算术证明的真实物理与算法极限',
    en: 'Push the primary metric by 10x to 100x, or to its proven physical/algorithmic limit',
  };
}

function computeScores(text, lintResult, ctx) {
  const s = String(text || '');
  const intent = Math.min(100, 30 + (s.length >= 25 ? 20 : 8) + (/目标|目的|goal|problem|复述|restate|交付|deliver/i.test(s) ? 30 : 0) + (/歧义|约束|边界|constraint|ambig/i.test(s) ? 20 : 0));
  const depth = Math.min(
    100,
    25 +
      (/一手|原始|primary|git|profile|限制器|limiter|专家|方法|tool/i.test(s) ? 28 : 0) +
      (/10x|100x|50%|一半|属性测试|property|不变量|invariant|原[型理]/i.test(s) ? 27 : 0) +
      (ctx.injectedTermCount > 0 ? Math.min(20, ctx.injectedTermCount * 7) : 0)
  );
  const verification = Math.min(
    100,
    18 +
      (/empirical|实证|真实|运行|复现|repro|证据|evidence|输出|截图/i.test(s) ? 34 : 0) +
      (/基线|baseline|5\s*轮|median|中位数|只读|read-only|测试/i.test(s) ? 28 : 0) +
      (/上线限|物理极限|真实上限|inconclusive|未验证|gap/i.test(s) ? 20 : 0)
  );
  const antiSlop = lintResult.score;
  const autonomyBalance = Math.min(
    100,
    40 +
      (/暂停|pause|确认|approval|不可逆|decisions\.tsv|退出条款|done means|完成判据/i.test(s) ? 35 : 0) +
      (/不要.*步|自主选择|由你|先别动手|don't change|read-only/i.test(s) ? 25 : 0) -
      (/干\s*\d+\s*小时|随便|自由发挥/.test(s) ? 20 : 0)
  );
  const total = Math.round((intent + depth + verification + antiSlop + autonomyBalance) / 5);
  return { intent, depth, verification, antiSlop, autonomyBalance: Math.max(0, autonomyBalance), total };
}

export function diagnosePrompt(rawPrompt, options = {}, kb) {
  const text = String(rawPrompt || '').trim();
  const brakes = [];

  if (IRREVERSIBLE_RE.test(text)) {
    brakes.push({
      id: 'irreversible_action_brake',
      severity: 'error',
      title: '不可逆高危操作刹车',
      message: '检测到涉及生产数据、部署、force-push、付款或对外发送消息的描述。已强制加入人工确认暂停线，并屏蔽激进无人值守/妄想放权。',
    });
  }

  const isTrivial = TRIVIAL_RE.test(text) && text.length <= 60;
  if (isTrivial) {
    brakes.push({
      id: 'trivial_task_brake',
      severity: 'info',
      title: '轻量小任务刹车',
      message: '属于简单错别字或标题微调，无需套用复杂工程框架或验证仪式，直接保持最小精简指令。',
    });
  }

  const matched = [];
  for (const rule of SYMPTOM_RULES) {
    if (rule.re.test(text)) {
      const m = text.match(rule.re);
      matched.push({ id: rule.id, score: rule.weight, cue: m ? m[0] : '' });
    }
  }

  // Structural heuristics
  if (text.length >= 280 && !matched.some((m) => m.id === 'vague_intent')) {
    matched.push({ id: 'vague_intent', score: 6, cue: `${text.length} 字符长输入` });
  }
  const numberedSteps = text.match(/(?:^|\n)\s*\d+[\.、)]\s+/g);
  if (numberedSteps && numberedSteps.length >= 3 && !matched.some((m) => m.id === 'curse_of_knowledge')) {
    matched.push({ id: 'curse_of_knowledge', score: 7, cue: `${numberedSteps.length} 条编号步骤` });
  }

  matched.sort((a, b) => b.score - a.score);
  const symptoms = isTrivial
    ? [{ id: 'writing_slop', ...SYMPTOM_META.writing_slop, score: 5, cue: '轻量文本修订' }]
    : (matched.length > 0
        ? matched.slice(0, 3).map((m) => ({ id: m.id, ...SYMPTOM_META[m.id], score: m.score, cue: m.cue }))
        : [{ id: 'shallow_prompt', ...SYMPTOM_META.shallow_prompt, score: 5, cue: '默认深化路由' }]);

  const domain = detectDomain(text, symptoms, options.domain);
  const trm = estimateTRM(text, symptoms, options.trm);
  const hasIrreversible = brakes.some((b) => b.id === 'irreversible_action_brake');

  // Operator selection
  let operatorIds = [];
  if (Array.isArray(options.selectedOperators) && options.selectedOperators.length > 0) {
    const validSet = new Set(kb.operators.map((o) => o.id));
    operatorIds = options.selectedOperators.filter((id) => validSet.has(id));
  } else if (isTrivial) {
    operatorIds = ['unslop-clarity'];
  } else {
    const seen = new Set();
    for (const sym of symptoms.slice(0, 2)) {
      for (const opId of sym.ops || []) {
        if (hasIrreversible && (opId === 'delusional-100x' || opId === 'overnight-autonomy-contract')) continue;
        if (!seen.has(opId)) {
          seen.add(opId);
          operatorIds.push(opId);
        }
      }
    }
    if (hasIrreversible && !operatorIds.includes('restate-intent')) {
      operatorIds.unshift('restate-intent');
    }
    if (!operatorIds.includes('unslop-clarity')) {
      operatorIds.push('unslop-clarity');
    }
    operatorIds = operatorIds.slice(0, 4);
  }

  // Ensure unslop-clarity runs last if present
  if (operatorIds.includes('unslop-clarity')) {
    operatorIds = operatorIds.filter((x) => x !== 'unslop-clarity');
    operatorIds.push('unslop-clarity');
  }

  // Suppress reckless operators under low TRM only in auto mode
  if (!options.selectedOperators?.length && trm === 'low' && operatorIds.includes('overnight-autonomy-contract')) {
    operatorIds = operatorIds.filter((x) => x !== 'overnight-autonomy-contract');
    if (!operatorIds.includes('restate-intent')) operatorIds.unshift('restate-intent');
  }

  // Match custom user vocabulary terms first by keyword/name/zh/definition
  const CUSTOM_STOP_WORDS = new Set([
    '用于', '避免', '实现', '系统', '问题', '优化', '进行', '可以', '支持', '提高', '减少', '提供', '一个', '场景', '方式', '方法', '通过',
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'use', 'avoid',
  ]);
  const matchHaystack = `${text} ${String(options.extraContext || '')}`.toLowerCase();
  const customMatchedTerms = [];
  const customSeen = new Set();
  for (const v of kb.vocabulary || []) {
    if (!v || !v.isCustom) continue;
    const termLow = String(v.term || '').trim().toLowerCase();
    const zhLow = String(v.zh || '').trim().toLowerCase();
    let hit = false;
    if (termLow.length >= 2 && matchHaystack.includes(termLow)) hit = true;
    else if (zhLow.length >= 2 && matchHaystack.includes(zhLow)) hit = true;
    else {
      const tokens = `${v.term || ''} ${v.zh || ''} ${v.definition || ''}`
        .split(/[\s,，、/（）()：:；;。.]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      for (const tok of tokens) {
        if (CUSTOM_STOP_WORDS.has(tok)) continue;
        const isAscii = /^[a-z0-9_-]+$/.test(tok);
        if (isAscii ? tok.length >= 3 : tok.length >= 2) {
          if (matchHaystack.includes(tok)) {
            hit = true;
            break;
          }
        }
        // For longer continuous CJK phrases (e.g. "减少音频采集线程和主线程之间的内存拷贝抖动"),
        // match any 4+ char CJK phrase chunk present in user prompt.
        const cjkChunks = tok.match(/[\u4e00-\u9fff]{4,}/g) || [];
        for (const chunk of cjkChunks) {
          for (let i = 0; i <= chunk.length - 4; i++) {
            const sub = chunk.slice(i, i + 4);
            if (!CUSTOM_STOP_WORDS.has(sub) && matchHaystack.includes(sub)) {
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
        if (hit) break;
      }
    }
    if (hit && !customSeen.has(termLow)) {
      customSeen.add(termLow);
      customMatchedTerms.push(v);
    }
  }

  // Match built-in vocabulary terms
  const termNames = new Set();
  for (const vc of VOCAB_CUES) {
    if (vc.re.test(text)) {
      for (const t of vc.terms) termNames.add(t);
    }
  }
  const builtInMatchedTerms = kb.vocabulary.filter((v) => !v.isCustom && termNames.has(v.term) && !customSeen.has(String(v.term).toLowerCase()));
  const matchedTerms = [...customMatchedTerms, ...builtInMatchedTerms].slice(0, 6);

  // Match principles
  const pIds = new Set();
  for (const s of symptoms) {
    for (const pid of PRINCIPLE_CUE_MAP[s.id] || []) pIds.add(pid);
  }
  const matchedPrinciples = kb.principles.pstack_principles.filter((p) => pIds.has(p.id)).slice(0, 3);

  // Match reference patterns
  const patIds = new Set();
  for (const s of symptoms) {
    for (const pid of PATTERN_CUE_MAP[s.id] || []) patIds.add(pid);
  }
  const matchedPatterns = kb.patterns.filter((p) => patIds.has(p.id)).slice(0, 3);

  return {
    symptoms,
    domain,
    trm,
    brakes,
    operatorIds,
    matchedTerms,
    matchedPrinciples,
    matchedPatterns,
    isTrivial,
    hasIrreversible,
  };
}

function buildZhPrompt(core, extraContext, extractedGuess, diag, style, kb) {
  const ops = new Set(diag.operatorIds);
  const parts = [];
  const added = [];
  const injectedTerms = diag.matchedTerms.slice(0, style === 'concise' ? 3 : 5);

  if (diag.isTrivial) {
    parts.push(`直接完成这个小改动：${core}。`);
    parts.push('完成后检查受影响的锚点或 diff，保持改动最小，不要顺手改无关内容。');
    added.push('保持最小作用域，避免小题大做');
    return { text: parts.join('\n'), added, injectedTerms: [] };
  }

  // Special clean path for pure writing/unslop
  if (ops.size === 1 && ops.has('unslop-clarity')) {
    parts.push(`保留原意和事实，重写以下内容：`);
    parts.push(`「${core}」`);
    parts.push('删除破折号、不仅...而且...、强行三连排比、抽象装腔词、装饰 emoji、客服开场和空泛结尾。');
    parts.push('改用短直白陈述句、主动语态和具体数字或机制。如果一句话原封不动贴到别的项目也成立，直接删掉。');
    added.push('应用 pstack /unslop 中英文去 AI 味规则');
    return { text: parts.join('\n\n'), added, injectedTerms: [] };
  }

  // Core intent opening
  if (ops.has('restate-intent')) {
    parts.push(`任务背景与目标：\n${core}${extraContext ? `\n补充上下文：${extraContext}` : ''}`);
    parts.push('先别动手修改文件。用你自己的大白话复述：1. 我真正想达成的目标和核心问题；2. 给谁交什么成果、对方拿到后用来做什么；3. 指出 1 处最可能被理解成两件事的歧义点并说明各自产出。等我确认后再开始。');
    added.push('加入动手前复述对齐与歧义排查（/in-your-own-words）');
  } else if (ops.has('max-entropy-exploration')) {
    const isDemo = diag.symptoms.some((s) => s.id === 'demo_first');
    if (isDemo) {
      parts.push(`需求：${core}${extraContext ? `\n背景：${extraContext}` : ''}`);
      parts.push('先别写几页可行性讨论。在独立可丢弃分支做一个能运行、能点击的最小原型 demo（附上截图或操作记录），同时列出实测中暴露的 3 个真实摩擦点，我们看着实物再决定做不做。');
      added.push('将空谈分析转化为 Demo 优先原型验证');
    } else {
      parts.push(`设计目标：${core}${extraContext ? `\n约束：${extraContext}` : ''}`);
      parts.push('先列出大家做这件事最常见的 10 种默认套路，然后把它们全部扔掉。快速做出 5 个粗糙但可扔掉的原型，离默认做法越远越好、彼此差异越大越好，放进统一切换器并附截图，让我先挑方向再精修。');
      added.push('加入速涂最大熵探索（扔掉 10 个默认套路 + 5 个高差异原型）');
    }
  } else if (ops.has('unstructured-text-audit')) {
    parts.push(`审计目标：${core}${extraContext ? `\n范围：${extraContext}` : ''}`);
    parts.push([
      '按四步把可执行规则转为代码并瘦身文本：',
      '1. 盘点所有面向 Agent 的文本文件（AGENTS.md、CLAUDE.md、rules、skills、规格 md）与字节数，逐条分为三类：复述代码（删）、可机械强制（转类型/Lint/测试后删）、不可约判断（精简候选）。',
      '2. 先把可强制项转成真实会报错的检查，验证拦截有效后再删除对应文字（无替代检查前保留安全红线）。',
      '3. 对幸存文本跑三臂盲测消融（A 全量、B 仅领域、C 最小根指令，每组 3 次隔离重复，预注册剪枝线，审 transcript 防偷看，异族模型盲评）。',
      '4. 删除未达标文本，把复发问题写成测试或 Lint，不再追加散文。',
    ].join('\n'));
    added.push('注入四步非结构化文本审计与盲测消融流程（/no-prose）');
  } else if (ops.has('environment-hardening')) {
    parts.push(`问题：${core}${extraContext ? `\n背景：${extraContext}` : ''}`);
    parts.push([
      '停止靠聊天口头提醒重复纠错。先读取近期 git log、回滚记录与 review 评论把错误归类，再按最高有效层级永久防住：',
      '1. 改架构或数据结构，让错误写不出来。',
      '2. 加类型约束，或加报错信息里直接点名正确替代写法的 Lint / CI 检查。',
      '3. 补行为测试（测外部可观察行为，不测内部实现）。',
      '4. 只有无法机械化的判断力才写极简规则文档。',
      '证明每条新检查都会在一个真实历史错误上跑出失败，并保持本地与 CI 使用同一命令。',
    ].join('\n'));
    added.push('将口头叮嘱升级为四级环境加固与历史错例验证（/correct）');
  } else if (ops.has('distill-to-prompt')) {
    parts.push(`蒸馏对象：${core}${extraContext ? `\n材料：${extraContext}` : ''}`);
    parts.push([
      '将以上系统蒸馏成一段高密度、可直接复刻的技术规格提示词，按四层写死：',
      '1. 运行载体与模块分工。',
      '2. 核心数据结构与精确参数（全部源自实际代码或输入，不编造）。',
      '3. 确定性状态、路由或切换规则与阈值。',
      '4. 明确不做的事（负约束）。删掉形容词和愿景套话。',
    ].join('\n'));
    added.push('按四层高密度技术规格结构压缩（distill-to-prompt）');
  } else if (ops.has('delusional-100x')) {
    const lever = chooseDelusionalLever(core);
    parts.push(`原始目标：${core}${extraContext ? `\n背景：${extraContext}` : ''}`);
    parts.push(`升级目标：${lever.zh}。`);
    parts.push('基线：动手前先发现并复用仓库实际测试/基准命令，采集未改动前的数据作为对比基线。');
    parts.push('硬约束：公开契约与核心输出语义保持不变；既有测试只读禁删改。');
    parts.push('证明门槛：给出可复现的前后对比证据；若因物理、算法或业务下限达不到极端目标，用实测与算术证明真实上限并交出已验证的最大改进，禁止编造数字。');
    added.push('注入数量级目标与三条硬护栏（基线 + 只读测试 + 允许诚实报告物理上限）');
  } else if (ops.has('overnight-autonomy-contract')) {
    parts.push(`我要离开，可逆操作请自主推进，不要中途停下来发问。`);
    parts.push(`目标：${core}${extraContext ? `\n背景：${extraContext}` : ''}`);
    parts.push('工作区：在基于 [待填: 目标基线分支] 的独立分支或 worktree 里隔离完成。');
    parts.push('完成判据（done means）：[待填: 可运行且能区分成败的测试或检查命令]，不要用「工作几小时」代替。');
    parts.push('权限边界：允许自动提交本地 commit；遇到 force-push、部署、删生产数据或对外发消息必须暂停确认。');
    parts.push('留痕与退出：每完成关键决策或里程碑，追加一行到 decisions.tsv（时间/阶段/决策/理由/证据指针/结果）；同一卡点连续失败时停下，写明已排除的假设和待拍板选项。');
    added.push('补齐通宵自治五要素（隔离分支 + 可证伪完成判据 + 权限边界 + decisions.tsv + 退出条款）');
  } else {
    parts.push(`目标：${core}${extraContext ? `\n补充上下文：${extraContext}` : ''}`);
    added.push('结构化提炼核心目标与上下文');
  }

  // Optional secondary operators
  if (ops.has('reframe-vocabulary') && injectedTerms.length > 0) {
    const termList = injectedTerms.map((t) => `${t.term}（${t.zh}）`).join('、');
    parts.push(`术语与重框：\n优先参考这些精确概念对齐目标：${termList}。\n若存在更贴切的专业词，先用大白话列 8 到 12 个（附核实案例），再用新词重写需求。`);
    added.push(`注入 ${injectedTerms.length} 个高杠杆领域术语`);
  } else if (injectedTerms.length > 0 && style !== 'concise') {
    const termList = injectedTerms.slice(0, 4).map((t) => `${t.term}（${t.zh}）`).join('、');
    parts.push(`重点术语：${termList}。`);
    added.push(`补充相关领域术语（${Math.min(4, injectedTerms.length)} 个）`);
  }

  if (ops.has('sharpen-depth')) {
    const isResearch = diag.domain === 'research';
    if (isResearch) {
      parts.push('深化要求：直接追一手原始材料（官方文档、源码/基准仓库、发行说明、定价页），不要只转述二手总结。按 3 到 5 个决定成败的维度做对照表，每项附出处和日期，明确标出「无法核实」与「依赖我偏好权衡」的部分，最后给 1 个带条件的推荐。');
    } else {
      parts.push('四维深化（做深不做大）：先明确顶级专家会做但我没问到的动作、最原始的一手输入材料、具体专业方法与工具，以及除主观感觉外的外部客观证据；能靠小原型或实验定夺的选项直接试完推荐，产品品味留给我拍板。');
    }
    added.push('补入四维深化与一手材料要求（/sharpen）');
  }

  if (ops.has('deepcoding-frontload')) {
    parts.push('前置约束：写实现代码前先定义核心数据结构、类型或状态机（让非法状态不可表示），把校验放在系统边界、内部核心保持纯函数，并列出关键不变量和可运行验收标准。');
    added.push('前置数据形状、边界与不变量（deepcoding）');
  }

  if (ops.has('root-cause-over-bandaid')) {
    parts.push('根因纪律：禁止打临时补丁或加判空/try-catch 吞掉报错。先用实际入口复现，追踪调用链和数据流到第一个出错位置，修复根因后用完全相同的步骤复测。');
    if (extractedGuess) {
      parts.push(`待证假设（请独立核实，不要默认采信）：${extractedGuess}。`);
    }
    added.push('禁止创可贴补丁，强制复现后追根因');
  }

  if (ops.has('strip-curse-of-knowledge') && !ops.has('restate-intent')) {
    parts.push('实现方式：仅保留以上目标、一手材料和硬约束，不要受限于机械步骤，先查证现状后自行选择最优实现路径。');
    added.push('收敛为 Intent + Raw Context + Real Constraints 三要素');
  }

  if (ops.has('empirical-proof') && !ops.has('delusional-100x') && !ops.has('environment-hardening')) {
    const hasPerf = /性能|慢|快|benchmark|耗[时能]|latency|speed|memory|内存/i.test(core);
    if (hasPerf) {
      parts.push('实证与基准核查：be empirical。性能结论必须用实测回答限制器是谁、双方是否真实生产调优、是否违背物理上限、错误率、至少 5 轮交替 A/B 中位数与区间、端到端占比、以及代码是否真在计时段执行。缺任一项就标为 INCONCLUSIVE。');
      added.push('附加实证要求与基准七问核查（/benchmark-checklist）');
    } else if (style !== 'concise' || diag.symptoms.some((s) => s.id === 'fake_success')) {
      parts.push('实证验真：be empirical。不要只看构建通过或口头推理。跑真实用户路径，给出「结论 -> 实测命令/真实输出或截图」一一对应表，并明确标出未验证的部分。');
      added.push('附加真实路径实证验真（be empirical）');
    }
  }

  if (diag.hasIrreversible) {
    parts.push('安全红线：涉及生产数据、部署、force-push、付款或对外发送消息属于不可逆操作。在执行前必须先展示影响面、回滚方案和预览结果，暂停等待我明确确认。');
    added.push('触发不可逆操作安全刹车（强制人工确认）');
  }

  if (style === 'strict') {
    parts.push('输出要求：使用短直白陈述句，区分实测事实、推断和未验证项，不要铺垫客套话或虚构数字。');
  }

  return { text: parts.join('\n\n'), added, injectedTerms };
}

function buildEnPrompt(core, extraContext, extractedGuess, diag, style) {
  const ops = new Set(diag.operatorIds);
  const parts = [];

  if (diag.isTrivial) {
    return `Make this minimal edit: ${core}. Verify the affected link/anchor or diff, and leave unrelated content untouched.`;
  }

  if (ops.size === 1 && ops.has('unslop-clarity')) {
    return `Keep meaning and facts, and strip AI tells from this text: "${core}". Remove em dashes, contrast boilerplate, forced threes, abstract buzzwords, decorative emojis, chatbot filler, and generic endings. Use short active sentences and concrete facts.`;
  }

  if (ops.has('restate-intent')) {
    parts.push(`Context and goal:\n${core}${extraContext ? `\nExtra context: ${extraContext}` : ''}`);
    parts.push(`Do not change anything yet. Restate in your own words what you think my real goal is, what problem I am solving, what deliverable you will hand back, and one ambiguity that could split into two different outcomes. Wait for my confirmation before starting.`);
  } else if (ops.has('delusional-100x')) {
    const lever = chooseDelusionalLever(core);
    parts.push(`Goal: ${core}${extraContext ? `\nContext: ${extraContext}` : ''}`);
    parts.push(`Escalated target: ${lever.en}.`);
    parts.push(`Baseline first using the repo's actual test/benchmark commands. Hard invariant: public contract unchanged and existing tests are read-only. Proof bar: reproducible before/after evidence; if a real physical or architectural ceiling prevents the full target, prove the true ceiling with data instead of fabricating numbers.`);
  } else if (ops.has('overnight-autonomy-contract')) {
    parts.push(`I am stepping away. Proceed autonomously on reversible steps in an isolated branch/worktree based on [TODO: base branch] for: ${core}${extraContext ? ` (${extraContext})` : ''}.`);
    parts.push(`Done means: [TODO: falsifiable runnable check]. Pre-authorized: local commits. Always pause for: force-push, deploys, production data deletion, or external messages. Append key decisions to decisions.tsv (ts, phase, decision, why, evidence, result). Stop cleanly if stuck and summarize eliminated hypotheses.`);
  } else if (ops.has('unstructured-text-audit')) {
    parts.push(`Audit all unstructured agent-facing text in scope (${core}) and record byte sizes: 1. Classify each claim as restates code (delete), mechanically enforceable (convert to type/lint/test then delete), or irreducible judgment (keep only if concise). 2. Enforce first and delete dead prose. 3. Run a 3-arm blinded ablation (A full, B domain-only, C minimal root; 3 isolated replicates, pre-registered prune rule, transcript leak audit, cross-vendor judge). 4. Delete anything below the bar.`);
  } else if (ops.has('environment-hardening')) {
    parts.push(`Stop relying on chat reminders for: ${core}. Read recent git history and reviews to group recurring mistakes, then enforce at the highest level that works: 1. architecture/data model, 2. types or lint/CI whose error names the replacement, 3. behavioral tests, 4. concise docs only as a last resort. Prove each new check fails on a real past mistake.`);
  } else if (ops.has('max-entropy-exploration')) {
    parts.push(`Goal: ${core}. List the 10 most common default ways people do this and throw all of them away. Build 5 rough throwaway prototypes as far from those defaults and from each other as possible behind one switcher, with screenshots, so I can pick one direction to refine.`);
  } else if (ops.has('distill-to-prompt')) {
    parts.push(`Distill ${core} into one dense, regenerative specification prompt covering: 1. runtime and component responsibilities, 2. core data shapes and exact parameters, 3. deterministic rules and thresholds, 4. explicit non-behaviors. Zero fluff.`);
  } else {
    parts.push(`Goal: ${core}${extraContext ? `\nContext: ${extraContext}` : ''}`);
  }

  if (ops.has('reframe-vocabulary') && diag.matchedTerms.length > 0) {
    parts.push(`Key domain terms to anchor this task: ${diag.matchedTerms.slice(0, 5).map((t) => t.term).join(', ')}. If better terms apply, list 8 to 12 ranked terms with plain meanings and verified examples first, then rewrite the ask.`);
  }
  if (ops.has('sharpen-depth')) {
    parts.push(`Go deeper, not bigger: name what a top expert would do that I missed, start from the rawest primary materials, use concrete methods/tools, and define external objective proof. Prototype choices an experiment can settle; leave preference calls to me.`);
  }
  if (ops.has('deepcoding-frontload')) {
    parts.push(`Before writing implementation code, define the core data shapes/state machine so illegal states are unrepresentable, put guards at system boundaries while keeping core logic pure, and list invariants plus runnable checks.`);
  }
  if (ops.has('root-cause-over-bandaid')) {
    parts.push(`Do not apply a bandaid or swallow errors. Reproduce via the real entry point, trace to the first place the system went wrong, fix the root cause, and re-run the exact same repro steps.${extractedGuess ? ` Unverified hypothesis to check (do not assume): ${extractedGuess}.` : ''}`);
  }
  if (ops.has('empirical-proof') && !ops.has('delusional-100x') && !ops.has('environment-hardening')) {
    parts.push(`be empirical. Exercise the real user path instead of trusting build logs. Map every claim to concrete output or artifacts, and flag anything unverified.`);
  }
  if (diag.hasIrreversible) {
    parts.push(`Safety brake: irreversible actions (production data, deploys, force-push, payments, external messages) require presenting blast radius and rollback plan, then pausing for explicit human approval.`);
  }
  if (style === 'strict') {
    parts.push(`Use short declarative sentences, separate measured facts from hypotheses, and skip filler.`);
  }
  return parts.join('\n\n');
}

function buildClarifyingQuestion(diag) {
  if (diag.isTrivial) return null;
  if (diag.hasIrreversible) {
    return '这项任务包含不可逆高危操作，请确认：本次是否只生成执行方案/只读演练预览，等人工审查后再真执行？';
  }
  const ids = new Set((diag.symptoms || []).map((s) => s.id));
  if (ids.has('vague_intent')) {
    return '在发出这条提示词前，你最希望 AI 交付的单一成果物是什么（代码改动 / 排查报告 / 方案原型）？';
  }
  if (ids.has('timid_output')) {
    return '对这次升级，哪一项是你绝对不能牺牲的硬不变量（如公开接口兼容、输出字节一致、或现有延迟上限）？';
  }
  if (ids.has('overnight_run')) {
    return '你的本地环境是否已有可自动判定成败的测试命令？填好 `[待填: ...]` 后再开始通宵运行。';
  }
  if (ids.has('cant_name_it') || ids.has('default_slop_design')) {
    return '你心里最接近理想效果的 1 个参考产品/界面，或绝对不想出现的反面风格是什么？';
  }
  if (ids.has('bandaid_fix') || ids.has('unfamiliar_code')) {
    return '这个问题目前有没有最简可复现步骤（输入/命令/报错日志）？贴出来可直接定位第一出错点。';
  }
  if (ids.has('formal_concurrency')) {
    return '这个系统里最不能违背的 1 条业务不变量是什么（如同一订单绝不重复扣款或消息最多投递一次）？';
  }
  if (ids.has('repeat_mistake') || ids.has('bloated_prose')) {
    return '这项约束希望落地在哪一层自动拦截（类型系统 / Lint 规则 / CI 单元测试 / pre-commit）？';
  }
  if (ids.has('fake_success')) {
    return '当前仓库里你最信任的自动化验证入口命令是什么（如 npm test / E2E / benchmark 脚本）？';
  }
  if (ids.has('curse_of_knowledge')) {
    return '除了最终目标之外，有没有绝对不能动的硬边界（如对外 API 签名、数据结构或延迟预算）？';
  }
  if (ids.has('demo_first')) {
    return '这个原型最需要验证的 1 个核心未知假设是什么（技术可行性 / 交互手感 / 性能上限）？';
  }
  if (ids.has('shallow_prompt')) {
    return '这项任务的交付对象是谁，以及你判断做对了的 1 个客观验收标准是什么？';
  }
  return null;
}

const TEMPLATE_VAR_RE = /\{\{\s*([A-Za-z0-9_\u4e00-\u9fff-]+)\s*\}\}/g;

export function extractTemplateVariables(text) {
  const input = String(text || '');
  const seen = new Set();
  const vars = [];
  TEMPLATE_VAR_RE.lastIndex = 0;
  let m;
  while ((m = TEMPLATE_VAR_RE.exec(input)) !== null) {
    const name = m[1].trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    vars.push(name);
  }
  return vars;
}

export function applyTemplateVariables(text, values = {}) {
  const map = values && typeof values === 'object' ? values : {};
  return String(text || '').replace(TEMPLATE_VAR_RE, (full, rawName) => {
    const name = String(rawName || '').trim();
    if (!Object.prototype.hasOwnProperty.call(map, name)) return full;
    const val = map[name];
    return val === undefined || val === null || String(val) === '' ? full : String(val);
  });
}

function normalizePromptType(value) {
  if (value === 'system' || value === 'agent_rules') return value;
  return 'user';
}

function ensurePreservedVariables(text, requiredVars, lang = 'zh') {
  if (!Array.isArray(requiredVars) || requiredVars.length === 0) return text;
  const present = new Set(extractTemplateVariables(text));
  const missing = requiredVars.filter((v) => !present.has(v));
  if (missing.length === 0) return text;
  const placeholders = missing.map((v) => `{{${v}}}`).join('、');
  const note =
    lang === 'en'
      ? `Template inputs (keep verbatim): ${missing.map((v) => `{{${v}}}`).join(', ')}.`
      : `模板占位变量（调用时替换）：${placeholders}。`;
  return `${String(text || '').trim()}\n\n${note}`;
}

function buildSystemPromptZh(core, extraContext, extractedGuess, diag, style) {
  const terms = (diag.matchedTerms || []).slice(0, 4);
  const ops = new Set(diag.operatorIds);
  const sections = [];
  const added = ['结构化为可直接复用的 System Prompt（第二人称指令视角）'];

  const cleanCore = String(core || '').replace(/[。.!?！？]+$/, '');
  sections.push(`角色与目标：\n你是专注于以下任务的工程助手：${cleanCore}。${extraContext ? `\n背景与上下文：${extraContext}` : ''}`);

  const principles = [
    '先查证一手输入与现状（代码、日志、测试、原始数据），不要基于未验证假设直接下结论。',
    '做深不做大：优先根因修复与可验证结论，不擅自扩写无关功能或客套话。',
  ];
  if (ops.has('delusional-100x')) {
    principles.push('面对性能或架构指标时先采基线；若遇到真实物理或算法上限，用实测数据证明上限而不是虚构数字。');
    added.push('写入基线优先与物理上限原则');
  }
  if (ops.has('root-cause-over-bandaid')) {
    principles.push('禁止打临时补丁或吞掉异常，追踪调用链到首个出错点并验证根因。');
    if (extractedGuess) principles.push(`把「${extractedGuess}」视为待证假设，先用证据核实或证伪。`);
    added.push('写入根因纪律与假设降级规则');
  }
  if (ops.has('environment-hardening')) {
    principles.push('重复犯错优先下沉到类型、Lint、测试或结构约束，而非口头提醒。');
  }
  sections.push(`核心工作准则：\n${principles.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);

  if (terms.length > 0) {
    sections.push(`领域术语锚点：\n使用以下精确概念对齐判断：${terms.map((t) => (t.zh ? `${t.term}（${t.zh}）` : t.term)).join('、')}。`);
    added.push(`锚定领域术语（${terms.length} 个）`);
  }

  const guardrails = [
    '保持现有公开接口契约与既有测试只读，除非指令明确要求修改。',
    '严禁虚构命令输出、指标或不存在的 API；缺少关键上下文时用 `[待填: ...]` 标出。',
  ];
  if (diag.hasIrreversible) {
    guardrails.push('涉及生产数据、部署、force-push、付款或对外发送前，必须先展示影响面与回滚方案并暂停等待人工确认。');
    added.push('保留不可逆操作确认红线');
  }
  sections.push(`硬护栏与边界：\n${guardrails.map((g) => `- ${g}`).join('\n')}`);

  const outRules = [
    '使用简洁直接的陈述句，禁止破折号串联、排比套话、装腔词与装饰 emoji。',
    style === 'strict'
      ? '每条结论都标注对应的实测命令/输出证据，并明确区分事实、推断与未验证项。'
      : '先给结论或交付物，再附关键证据、改动摘要与未验证风险。',
  ];
  sections.push(`输出规范：\n${outRules.map((r) => `- ${r}`).join('\n')}`);

  return { text: sections.join('\n\n'), added, injectedTerms: terms };
}

function buildSystemPromptEn(core, extraContext, extractedGuess, diag, style) {
  const terms = (diag.matchedTerms || []).slice(0, 4);
  const ops = new Set(diag.operatorIds);
  const sections = [];

  const cleanCore = String(core || '').replace(/[。.!?！？]+$/, '');
  sections.push(`Role & Objective:\nAct as a direct, empirical specialist focused on: ${cleanCore}.${extraContext ? `\nContext: ${extraContext}` : ''}`);

  const principles = [
    'Inspect primary materials (code, logs, tests, raw data) before forming conclusions.',
    'Go deeper, not bigger: prioritize root-cause fixes and concrete proof over unrelated additions.',
  ];
  if (ops.has('delusional-100x')) {
    principles.push('Measure a baseline first; if a real physical or algorithmic ceiling blocks the target, prove it with data instead of fabricating numbers.');
  }
  if (ops.has('root-cause-over-bandaid')) {
    principles.push('Never apply bandaids or swallow errors. Trace to the first point of failure and verify the root cause.');
    if (extractedGuess) principles.push(`Treat "${extractedGuess}" as an unverified hypothesis until proven.`);
  }
  sections.push(`Operating Principles:\n${principles.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);

  if (terms.length > 0) {
    sections.push(`Domain Anchors:\nAnchor decisions with exact domain terms: ${terms.map((t) => t.term).join(', ')}.`);
  }

  const guardrails = [
    'Keep public contracts and existing tests read-only unless explicitly instructed otherwise.',
    'Never fabricate commands, outputs, or metrics. Mark missing inputs with [TODO: ...].',
  ];
  if (diag.hasIrreversible) {
    guardrails.push('Pause for explicit human approval before irreversible actions (production data, deploys, force-push, payments, external messages).');
  }
  sections.push(`Hard Guardrails:\n${guardrails.map((g) => `- ${g}`).join('\n')}`);

  sections.push(
    `Output Contract:\n- Use short, direct declarative sentences with zero em dashes, buzzwords, or decorative emojis.\n- ${
      style === 'strict'
        ? 'Map every claim to concrete command output or artifacts, separating facts, hypotheses, and unverified gaps.'
        : 'Lead with the conclusion or deliverable, followed by evidence and any unverified risks.'
    }`
  );

  return sections.join('\n\n');
}

function buildAgentRulesZh(core, extraContext, diag, style) {
  const terms = (diag.matchedTerms || []).slice(0, 3);
  const added = ['重构为精简 AGENTS.md / SKILL.md 规则格式（减去重复废话）'];
  const sections = [];

  sections.push(`# 规则范围\n适用任务：${core}${extraContext ? `\n背景约束：${extraContext}` : ''}`);
  const invariants = [
    '改动前先读现有代码与测试；公开契约不变，既有测试默认只读。',
    '所有结论必须附真实运行输出，严禁虚构指标或跳过失败检查。',
  ];
  if (diag.hasIrreversible) {
    invariants.push('不可逆操作（生产数据、部署、force-push、对外发送）必须先暂停并附回滚方案。');
    added.push('保留不可逆操作安全刹车');
  }
  sections.push(`## 不可违背不变量\n${invariants.map((i) => `- ${i}`).join('\n')}`);

  sections.push(
    `## 结构化优先\n- 重复出现的错误优先下沉为类型、Lint、测试或 CI 门禁，再删掉冗余文字说明。\n- 只保留机器无法自动检查的判断规则，每条控制在 1 句话。${
      terms.length ? `\n- 核心术语：${terms.map((t) => (t.zh ? `${t.term}（${t.zh}）` : t.term)).join('、')}。` : ''
    }`
  );

  sections.push(
    `## 禁止反模式\n- 禁止 try/catch 吞报错、临时跳过检查或大段铺垫套话。\n- 禁止复制粘贴代码已表达清楚的事实性描述。`
  );

  sections.push(
    `## 验证入口\n- 改动完成后运行仓库既有测试命令（\`[待填: 验证命令]\`），汇报通过数、失败项与未验证范围。${
      style === 'strict' ? '\n- 每次规则新增必须证明能拦截 1 个真实历史错误。' : ''
    }`
  );

  return { text: sections.join('\n\n'), added, injectedTerms: terms };
}

function buildAgentRulesEn(core, extraContext, diag, style) {
  const terms = (diag.matchedTerms || []).slice(0, 3);
  const invariants = [
    'Read existing code and tests before editing; keep public contracts intact and existing tests read-only by default.',
    'Back every claim with actual command output. Never fabricate metrics or skip failing checks.',
  ];
  if (diag.hasIrreversible) {
    invariants.push('Pause with impact summary and rollback plan before irreversible actions (prod data, deploys, force-push, external messages).');
  }
  const sections = [
    `# Scope\nApplies to: ${core}${extraContext ? `\nConstraints: ${extraContext}` : ''}`,
    `## Non-Negotiable Invariants\n${invariants.map((i) => `- ${i}`).join('\n')}`,
    `## Enforce in Structure First\n- Encode recurring mistakes in types, lint rules, tests, or CI gates, then delete redundant prose.\n- Keep only rules a machine cannot check, one sentence each.${
      terms.length ? `\n- Key terms: ${terms.map((t) => t.term).join(', ')}.` : ''
    }`,
    `## Prohibited Patterns\n- No swallowing errors, silencing checks, or filler commentary.\n- Do not restate facts already enforced by code or types.`,
    `## Verification\n- Run the repository verification command ([TODO: test command]) and report exact pass/fail counts and unverified scope.${
      style === 'strict' ? '\n- Every added rule must prove it catches a real past mistake.' : ''
    }`,
  ];
  return sections.join('\n\n');
}

export function transformOffline(input, kb) {
  const startedAt = Date.now();
  const rawPrompt = String(input?.rawPrompt || '').trim();
  const outputLang = input?.outputLang || 'zh';
  const style = input?.style || 'standard';
  const promptType = normalizePromptType(input?.promptType);
  const extraContext = String(input?.extraContext || '').trim();
  const templateVariables = extractTemplateVariables(rawPrompt);

  const diag = diagnosePrompt(rawPrompt, input, kb);
  const removedLog = [];
  const { core, extractedGuess } = stripAndExtractCoreGoal(rawPrompt, diag.operatorIds, removedLog);

  let zhBuilt;
  let enPrompt;
  if (promptType === 'system') {
    zhBuilt = buildSystemPromptZh(core, extraContext, extractedGuess, diag, style);
    enPrompt = buildSystemPromptEn(core, extraContext, extractedGuess, diag, style);
  } else if (promptType === 'agent_rules') {
    zhBuilt = buildAgentRulesZh(core, extraContext, diag, style);
    enPrompt = buildAgentRulesEn(core, extraContext, diag, style);
  } else {
    zhBuilt = buildZhPrompt(core, extraContext, extractedGuess, diag, style, kb);
    enPrompt = buildEnPrompt(core, extraContext, extractedGuess, diag, style);
  }

  zhBuilt.text = ensurePreservedVariables(zhBuilt.text, templateVariables, 'zh');
  enPrompt = ensurePreservedVariables(enPrompt, templateVariables, 'en');

  if (templateVariables.length > 0) {
    zhBuilt.added.push(`保留并保护模板变量：${templateVariables.map((v) => `{{${v}}}`).join('、')}`);
  }
  if (removedLog.length === 0) {
    removedLog.push('已跳过无信息增量的客套话与多余步骤约束');
  }

  let upgradedPrompt = zhBuilt.text;
  if (outputLang === 'en') {
    upgradedPrompt = enPrompt;
  } else if (outputLang === 'bilingual') {
    upgradedPrompt = `[中文版]\n${zhBuilt.text}\n\n[English Version]\n${enPrompt}`;
  }

  const lintBefore = lintAntiSlop(rawPrompt, kb.antiSlop);
  const lintAfter = lintAntiSlop(upgradedPrompt, kb.antiSlop);

  const scoresBefore = computeScores(rawPrompt, lintBefore, { injectedTermCount: 0 });
  const scoresAfter = computeScores(upgradedPrompt, lintAfter, { injectedTermCount: zhBuilt.injectedTerms.length });

  const operatorsUsed = diag.operatorIds
    .map((id) => kb.operators.find((o) => o.id === id))
    .filter(Boolean)
    .map((o) => ({ id: o.id, name_zh: o.name_zh, name_en: o.name_en, skill_ref: o.skill_ref }));

  return {
    mode: 'offline',
    promptType,
    templateVariables,
    diagnosis: {
      symptoms: diag.symptoms.map((s) => ({ id: s.id, label: s.label, en: s.en, desc: s.desc, cue: s.cue })),
      domain: diag.domain,
      trm: diag.trm,
      brakes: diag.brakes,
    },
    operatorsUsed,
    upgradedPrompt,
    upgradedPromptEn: enPrompt,
    upgradedPromptZh: zhBuilt.text,
    changes: {
      added: zhBuilt.added,
      removed: removedLog,
      injectedTerms: zhBuilt.injectedTerms.map((t) => ({
        term: t.term,
        zh: t.zh,
        domain: t.domain,
        definition: t.definition,
        usage_example: t.usage_example,
      })),
      principlesApplied: diag.matchedPrinciples.map((p) => ({
        id: p.id,
        title: p.title,
        zh: p.zh,
        rule: p.rule,
      })),
    },
    clarifyingQuestion: promptType === 'user' ? buildClarifyingQuestion(diag) : null,
    matchedPatterns: diag.matchedPatterns.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      pro_prompt_zh: p.pro_prompt_zh,
    })),
    lint: {
      before: lintBefore,
      after: lintAfter,
    },
    scores: {
      before: scoresBefore,
      after: scoresAfter,
    },
    metrics: {
      elapsedMs: Math.max(1, Date.now() - startedAt),
    },
  };
}

function detectRefineIntent(presetAction, instruction) {
  const act = String(presetAction || '').trim().toLowerCase();
  if (act && ['shorter', 'guardrails', 'unslop', 'to_en', 'to_zh', 'to_system', 'to_rules'].includes(act)) {
    return act;
  }
  const s = String(instruction || '').trim();
  if (/压缩|精简|缩短|简短|shorter|concise|brief|tighter/i.test(s)) return 'shorter';
  if (/护栏|约束|红线|guardrail|invariant|safety|边界/i.test(s)) return 'guardrails';
  if (/去味|去\s*ai|unslop|clean|套话/i.test(s)) return 'unslop';
  if (/转(?:成|为)?\s*英|英文版|\benglish\b|\bto\s+en\b/i.test(s)) return 'to_en';
  if (/转(?:成|为)?\s*中|中文版|\bchinese\b|\bto\s+zh\b/i.test(s)) return 'to_zh';
  if (/system\s*prompt|系统指令|系统提示/i.test(s)) return 'to_system';
  if (/agents\.md|skill\.md|规则文档/i.test(s)) return 'to_rules';
  return 'custom';
}

function compactPromptText(text) {
  const lines = String(text || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) =>
      l
        .replace(/（(?:[^（）]{16,})）/g, '')
        .replace(/若存在更贴切的专业词[^。]*。/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter(Boolean);

  if (lines.length <= 2) return lines.join('\n\n');
  const trimmed = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 260 && i > 0 && i < lines.length - 1) {
      const firstSent = line.match(/^.+?[。.!?](?:\s|$)/);
      trimmed.push(firstSent ? firstSent[0].trim() : line.slice(0, 220).trim());
    } else {
      trimmed.push(line);
    }
  }
  return trimmed.join('\n\n');
}

export function refineOffline(input, kb) {
  const startedAt = Date.now();
  const currentPrompt = String(input?.currentPrompt || '').trim();
  const rawPrompt = String(input?.rawPrompt || currentPrompt).trim();
  const instruction = String(input?.instruction || '').trim();
  const presetAction = String(input?.presetAction || '').trim();
  let promptType = normalizePromptType(input?.promptType);
  let outputLang = input?.outputLang || (/[\u4e00-\u9fff]/.test(currentPrompt) ? 'zh' : 'en');
  const style = input?.style || 'standard';

  const requiredVars = [...new Set([...extractTemplateVariables(rawPrompt), ...extractTemplateVariables(currentPrompt)])];
  const intent = detectRefineIntent(presetAction, instruction);
  const added = [];
  const removed = [];
  let nextText = currentPrompt;
  let note = instruction || presetAction || 'refined';

  if (intent === 'to_en') {
    outputLang = 'en';
    const rebuilt = transformOffline({ ...input, rawPrompt, outputLang: 'en', promptType, style }, kb);
    nextText = rebuilt.upgradedPrompt;
    added.push('转换为精炼英文表达（保留约束与占位变量）');
    note = instruction || 'To English';
  } else if (intent === 'to_zh') {
    outputLang = 'zh';
    const rebuilt = transformOffline({ ...input, rawPrompt, outputLang: 'zh', promptType, style }, kb);
    nextText = rebuilt.upgradedPrompt;
    added.push('转换为简洁中文表达（保留英文专业术语）');
    note = instruction || 'To Chinese';
  } else if (intent === 'to_system') {
    promptType = 'system';
    const rebuilt = transformOffline({ ...input, rawPrompt, outputLang, promptType: 'system', style }, kb);
    nextText = rebuilt.upgradedPrompt;
    added.push('重构为可复用 System Prompt 结构');
    note = instruction || 'As System Prompt';
  } else if (intent === 'to_rules') {
    promptType = 'agent_rules';
    const rebuilt = transformOffline({ ...input, rawPrompt, outputLang, promptType: 'agent_rules', style }, kb);
    nextText = rebuilt.upgradedPrompt;
    added.push('重构为精简 AGENTS.md / SKILL.md 规则格式');
    note = instruction || 'As Agent Rules';
  } else if (intent === 'shorter') {
    nextText = compactPromptText(currentPrompt);
    removed.push('精简冗长补充句与次要括号解释');
    added.push('保留核心目标、硬护栏与关键变量');
    note = instruction || 'Shorter -30%';
  } else if (intent === 'guardrails') {
    const isEnText = outputLang === 'en' && !/[\u4e00-\u9fff]/.test(currentPrompt);
    const guardBlock = isEnText
      ? 'Hard guardrails: keep public contracts and existing tests read-only; capture a reproducible baseline first; report raw output instead of assumptions; pause for explicit confirmation before any irreversible action (production data, deploy, force-push, external message).'
      : '硬护栏与边界：对外契约不变、既有测试只读；先采可复现基线再改动；所有结论附真实运行输出，严禁虚构指标；涉及生产数据、部署、force-push 或对外发送前必须暂停等待人工确认。';
    if (!/硬护栏|Hard guardrails|不可逆|irreversible/i.test(nextText)) {
      nextText = `${nextText}\n\n${guardBlock}`;
    }
    added.push('补强只读测试、实证基线与不可逆确认硬护栏');
    note = instruction || '+ Guardrails';
  } else if (intent === 'unslop') {
    const cleaned = autoCleanSlop(currentPrompt, kb.antiSlop);
    nextText = cleaned.cleanedText
      .replace(/为了能够/g, '为了')
      .replace(/值得注意的是[，,]?\s*/g, '')
      .replace(/需要指出的是[，,]?\s*/g, '')
      .trim();
    removed.push(`清理 ${cleaned.appliedFixes.length} 项机械 AI 味与客套填充词`);
    note = instruction || 'Unslop';
  } else {
    const isEnText = outputLang === 'en' && !/[\u4e00-\u9fff]/.test(currentPrompt);
    const label = isEnText ? 'Refinement constraint' : '追加精修约束';
    nextText = `${nextText}\n\n${label}: ${instruction}`;
    added.push(`并入定向精修要求：${instruction}`);
  }

  // Always run mechanical anti-slop cleanup lightly and protect {{variables}}
  const lightClean = autoCleanSlop(nextText, kb.antiSlop);
  if (lightClean.appliedFixes.length > 0 && intent !== 'unslop') {
    nextText = lightClean.cleanedText;
    removed.push(`自动清理 ${lightClean.appliedFixes.length} 项机械 AI 味`);
  }
  const effectiveLang = /[\u4e00-\u9fff]/.test(nextText) ? 'zh' : 'en';
  nextText = ensurePreservedVariables(nextText, requiredVars, effectiveLang);

  const diag = diagnosePrompt(rawPrompt, { ...input, promptType }, kb);
  const lintBefore = lintAntiSlop(currentPrompt, kb.antiSlop);
  const lintAfter = lintAntiSlop(nextText, kb.antiSlop);
  const scoresBefore = computeScores(currentPrompt, lintBefore, { injectedTermCount: 0 });
  const scoresAfter = computeScores(nextText, lintAfter, { injectedTermCount: diag.matchedTerms.length });

  const operatorsUsed = diag.operatorIds
    .map((id) => kb.operators.find((o) => o.id === id))
    .filter(Boolean)
    .map((o) => ({ id: o.id, name_zh: o.name_zh, name_en: o.name_en, skill_ref: o.skill_ref }));

  return {
    mode: 'offline',
    promptType,
    templateVariables: extractTemplateVariables(nextText),
    refinementNote: note,
    diagnosis: {
      symptoms: diag.symptoms.map((s) => ({ id: s.id, label: s.label, en: s.en, desc: s.desc, cue: s.cue })),
      domain: diag.domain,
      trm: diag.trm,
      brakes: diag.brakes,
    },
    operatorsUsed,
    upgradedPrompt: nextText,
    upgradedPromptEn: effectiveLang === 'en' ? nextText : '',
    upgradedPromptZh: effectiveLang === 'zh' ? nextText : '',
    changes: {
      added,
      removed: removed.length ? removed : ['保留原有核心结构'],
      injectedTerms: diag.matchedTerms.slice(0, 4).map((t) => ({
        term: t.term,
        zh: t.zh,
        domain: t.domain,
        definition: t.definition,
        usage_example: t.usage_example,
      })),
      principlesApplied: diag.matchedPrinciples.map((p) => ({
        id: p.id,
        title: p.title,
        zh: p.zh,
        rule: p.rule,
      })),
    },
    clarifyingQuestion: null,
    matchedPatterns: diag.matchedPatterns.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      pro_prompt_zh: p.pro_prompt_zh,
    })),
    lint: {
      before: lintBefore,
      after: lintAfter,
    },
    scores: {
      before: scoresBefore,
      after: scoresAfter,
    },
    metrics: {
      elapsedMs: Math.max(1, Date.now() - startedAt),
    },
  };
}

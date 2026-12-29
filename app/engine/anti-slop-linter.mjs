function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

const LITERAL_ALLOW_CONTEXT = {
  harness: /agent\s+harness|test\s+harness|eval\s+harness|deepseek\s+harness|\bharness\b/i,
  surface: /user\s+surface|attack\s+surface|api\s+surface|command\s+surface/i,
  primitive: /semantic\s+primitive|branded\s+primitive|primitive\s+type/i,
};

const EN_REPLACEMENTS = {
  utilize: 'use',
  leverage: 'use',
  additionally: 'also',
  enhance: 'improve',
  crucial: 'key',
  pivotal: 'key',
  delve: 'inspect',
};

const ZH_REPLACEMENTS = [
  [/为了能够/g, '为了'],
  [/值得注意的是[，,]?\s*/g, ''],
  [/需要指出的是[，,]?\s*/g, ''],
  [/综上所述[，,]?\s*/g, ''],
  [/总而言之[，,]?\s*/g, ''],
  [/在某种程度上[，,]?\s*/g, ''],
  [/极大地提升了/g, '明显提升了'],
  [/显著增强了/g, '增强了'],
  [/赋能/g, '支持'],
  [/抓手/g, '切入点'],
  [/底层逻辑/g, '核心原理'],
  [/范式转移/g, '做法变化'],
  [/降维打击/g, '明显优势'],
  [/生态闭环/g, '完整流程'],
  [/深度剖析/g, '拆解'],
  [/欢迎评论区留言[。！!]?/g, ''],
  [/你怎么看[？?]/g, ''],
  [/建议收藏[。！!]?/g, ''],
  [/干货满满[，,。！!]?/g, ''],
  [/家人们谁懂啊[，,。！!]?/g, ''],
  [/未来已来[，,。！!]?/g, ''],
];

export function lintAntiSlop(text, rules) {
  const input = String(text || '');
  if (!input.trim()) {
    return {
      clean: true,
      score: 100,
      errorCount: 0,
      warnCount: 0,
      issues: [],
      stats: { chars: 0, sentences: 0, emDashCount: 0, emojiCount: 0, hedgeCount: 0 },
    };
  }

  const issues = [];
  const seenKeys = new Set();

  function addIssue(issue) {
    const key = `${issue.id}:${issue.index}:${issue.match}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    issues.push(issue);
  }

  // 1. Regex phrase rules
  for (const rule of rules?.banned_phrases_regex || []) {
    const flags = rule.id.includes('opener') ? 'gimu' : 'giu';
    let re;
    try {
      re = new RegExp(rule.pattern, flags);
    } catch {
      try {
        re = new RegExp(rule.pattern, rule.id.includes('opener') ? 'gim' : 'gi');
      } catch {
        continue;
      }
    }
    let m;
    while ((m = re.exec(input)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      addIssue({
        id: rule.id,
        type: 'phrase',
        severity: rule.severity || 'warn',
        match: m[0],
        index: m.index,
        length: m[0].length,
        message: rule.message,
        suggestion:
          rule.id === 'em_dash'
            ? '用句号或逗号拆开'
            : rule.id === 'marketing_emoji_list'
              ? '删除装饰 emoji，列表改用纯圆点 • '
              : rule.id === 'triple_bang'
                ? '改成单个 ! 或句号'
                : '删去或换成直白短句',
      });
      if (issues.length >= 120) break;
    }
  }

  // 2. Banned English words
  for (const word of rules?.banned_words_en || []) {
    const re = new RegExp(`\\b${escapeRegExp(word)}\\b`, 'gi');
    let m;
    while ((m = re.exec(input)) !== null) {
      if (LITERAL_ALLOW_CONTEXT[word.toLowerCase()]) {
        const snippet = input.slice(Math.max(0, m.index - 18), Math.min(input.length, m.index + m[0].length + 18));
        if (word.toLowerCase() === 'primitive' && /semantic|branded|type/i.test(snippet)) continue;
        if (word.toLowerCase() === 'surface' && /user|attack|api|command/i.test(snippet)) continue;
        if (word.toLowerCase() === 'harness' && /test|eval|deepseek|agent/i.test(snippet)) continue;
      }
      addIssue({
        id: `banned_en_${word.toLowerCase().replace(/\s+/g, '_')}`,
        type: 'word_en',
        severity: ['delve', 'crucial', 'pivotal', 'landscape', 'testament', 'leverage', 'utilize', 'paradigm', 'flywheel'].includes(word.toLowerCase()) ? 'error' : 'warn',
        match: m[0],
        index: m.index,
        length: m[0].length,
        message: `命中 AI 高频空词或抽象隐喻词 "${word}"（unslop #7 / #26 / #31）。`,
        suggestion: EN_REPLACEMENTS[word.toLowerCase()] || '换成字面具体的动词、名词或数字',
      });
    }
  }

  // 3. Banned Chinese words
  for (const word of rules?.banned_words_zh || []) {
    let idx = input.indexOf(word);
    while (idx !== -1) {
      const severity = ['赋能', '抓手', '底层逻辑', '范式转移', '降维打击', '生态闭环', '深度剖析', '未来已来', '欢迎评论区留言', '你怎么看？', '建议收藏', '家人们谁懂啊'].includes(word)
        ? 'error'
        : 'warn';
      addIssue({
        id: `banned_zh_${word}`,
        type: 'word_zh',
        severity,
        match: word,
        index: idx,
        length: word.length,
        message: `命中中文 AI 装腔词或营销套话「${word}」。`,
        suggestion: '删掉或换成具体做法、机制与数字',
      });
      idx = input.indexOf(word, idx + word.length);
    }
  }

  // 4. Structural heuristics
  const emDashCount = (input.match(/[—–]/g) || []).length;
  const emojiCount = (input.match(/[🚀🔥💡✅👇🎯✨]/g) || []).length;
  const hedgeMatches = input.match(/\b(maybe|perhaps|possibly|somewhat|might)\b|也许|或许|可能|大概|一定程度上/gi) || [];
  const hedgeCount = hedgeMatches.length;

  if (hedgeCount >= 3) {
    addIssue({
      id: 'excessive_hedging',
      type: 'structure',
      severity: 'warn',
      match: `${hedgeCount} 处模糊限定词`,
      index: 0,
      length: 0,
      message: `模糊限定词过多（${hedgeCount} 处，建议全篇最多 1 个「可能 / may」）。`,
      suggestion: '删除多余叠甲，明确区分已验证事实与假设',
    });
  }

  const sentences = input
    .split(/[。！？.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const longSentences = sentences.filter((s) => s.length >= 110);
  if (longSentences.length > 0 && input.length > 180) {
    addIssue({
      id: 'long_sentence',
      type: 'structure',
      severity: 'warn',
      match: longSentences[0].slice(0, 32) + '...',
      index: Math.max(0, input.indexOf(longSentences[0])),
      length: longSentences[0].length,
      message: `检测到 ${longSentences.length} 个超长句（≥110 字符），建议一句只放一个念头（unslop #28）。`,
      suggestion: '在语义转折处拆分成短直白陈述句',
    });
  }

  issues.sort((a, b) => (a.index - b.index) || (a.severity === 'error' ? -1 : 1));

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  const penalty = errorCount * 14 + warnCount * 6;
  const score = clamp(100 - penalty, 0, 100);

  return {
    clean: errorCount === 0 && warnCount === 0,
    score,
    errorCount,
    warnCount,
    issues,
    stats: {
      chars: input.length,
      sentences: sentences.length,
      emDashCount,
      emojiCount,
      hedgeCount,
    },
  };
}

export function autoCleanSlop(text, rules) {
  let out = String(text || '');
  const appliedFixes = [];

  function replaceStep(label, regex, replacement) {
    const before = out;
    out = out.replace(regex, replacement);
    if (out !== before) appliedFixes.push(label);
  }

  // Strip leading chatbot openers
  replaceStep(
    '删除客服吹捧开场',
    /^(好问题|当然可以|没问题！|非常乐意|Great question|Certainly|Sure!|Of course|I'd be happy to)[!！。,.，\s]*/i,
    ''
  );
  replaceStep(
    '删除客服客套结尾',
    /(希望对你有帮助|有任何问题随时[^。\n]*|I hope this helps!?|Let me know if[^.\n]*)[。！!\s]*$/i,
    ''
  );

  // Strip marketing emojis
  replaceStep('删除营销号装饰 emoji', /[🚀🔥💡✅👇🎯✨]\s*/gu, '');

  // Replace em/en dashes with comma or period-safe punctuation
  replaceStep('替换破折号 — / – 为逗号或句号', /\s*[—–]\s*/g, (match, offset, full) => {
    const prev = full[offset - 1] || '';
    const isAscii = /[a-zA-Z0-9]/.test(prev);
    return isAscii ? ', ' : '，';
  });

  // Collapse repeated bangs
  replaceStep('收敛连续感叹号', /[!！]{2,}/g, '!');

  // Simplify ZH filler and common buzzwords
  for (const [re, rep] of ZH_REPLACEMENTS) {
    replaceStep(`简化中文套话: ${re.source}`, re, rep);
  }

  // Simplify basic EN words
  for (const [bad, good] of Object.entries(EN_REPLACEMENTS)) {
    const re = new RegExp(`\\b${escapeRegExp(bad)}\\b`, 'gi');
    replaceStep(`替换英文空词 ${bad} -> ${good}`, re, (m) => {
      return m[0] === m[0].toUpperCase() ? good[0].toUpperCase() + good.slice(1) : good;
    });
  }

  // Tidy punctuation artifacts left by deletions
  out = out
    .replace(/，[，。！？,.!?]/g, (m) => m[1])
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[，,、\s]+/gm, (m) => (m.includes('\n') ? m : ''))
    .trim();

  const beforeLint = lintAntiSlop(text, rules);
  const afterLint = lintAntiSlop(out, rules);

  return {
    cleanedText: out,
    appliedFixes,
    beforeLint,
    afterLint,
  };
}

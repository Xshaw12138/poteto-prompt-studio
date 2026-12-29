import { diagnosePrompt, extractTemplateVariables } from './offline-engine.mjs';
import { lintAntiSlop } from './anti-slop-linter.mjs';

function buildPromptTypeRule(promptType) {
  if (promptType === 'system') {
    return 'Format upgradedPrompt as a reusable SYSTEM PROMPT in second-person directive voice (sections: Role & Objective, Operating Principles, Domain Anchors, Hard Guardrails, Output Contract). Do NOT put clarifying questions or first-person handoff requests inside upgradedPrompt; set clarifyingQuestion to null.';
  }
  if (promptType === 'agent_rules') {
    return 'Format upgradedPrompt as ultra-concise AGENTS.md / SKILL.md rules (sections: # Scope, ## Non-Negotiable Invariants, ## Enforce in Structure First, ## Prohibited Patterns, ## Verification). One crisp sentence per rule; delete anything code or types already enforce; set clarifyingQuestion to null.';
  }
  return 'Format upgradedPrompt as a direct, copy-pasteable USER TASK prompt.';
}

function buildRefineSystemPrompt(input, requiredVars) {
  const langRule =
    input.outputLang === 'en'
      ? 'Write upgradedPrompt in crisp English.'
      : input.outputLang === 'bilingual'
        ? 'Write upgradedPrompt with both [中文版] and [English Version].'
        : 'Write upgradedPrompt in concise natural Chinese, keeping exact English technical terms where useful.';
  const varRule =
    requiredVars.length > 0
      ? `Preserve ALL template variable placeholders verbatim: ${requiredVars.map((v) => `{{${v}}}`).join(', ')}.`
      : 'If any {{variable}} placeholders exist, preserve them verbatim.';

  return `You are a surgical prompt editor grounded in Lauren Tan's (@poteto) engineering methodology.
Your job: apply ONLY the user's requested refinement to the existing prompt while preserving its proven structure and hard guardrails.

Rules:
1. Keep edits focused and incremental. Do NOT rewrite from scratch unless asked to change language or prompt type.
2. ${buildPromptTypeRule(input.promptType || 'user')}
3. ${langRule}
4. ${varRule}
5. Strict anti-slop: ZERO em/en dashes (— or –), ZERO "not just X, but Y", ZERO "不仅…而且…", ZERO decorative emojis, ZERO buzzwords.
6. Respond with STRICT JSON only:
{
  "upgradedPrompt": "string",
  "upgradedPromptEn": "string",
  "added": ["short bullet"],
  "removed": ["short bullet"],
  "injectedTerms": ["term"],
  "clarifyingQuestion": null
}`;
}

function buildSystemPrompt(diag, input, kb, contextWindowK = 128) {
  const ultraCompact = contextWindowK > 0 && contextWindowK <= 16;
  const requiredVars = extractTemplateVariables(input?.rawPrompt || '');
  const ops = diag.operatorIds
    .slice(0, ultraCompact ? 2 : diag.operatorIds.length)
    .map((id) => kb.operators.find((o) => o.id === id))
    .filter(Boolean);

  const opsBlock = ops
    .map((o) =>
      ultraCompact
        ? `- ${o.id} (${o.name_zh})`
        : `- ${o.id} (${o.name_zh}): ADD=[${o.add.join('; ')}]; REMOVE=[${o.remove.join('; ')}]; GUARD=[${o.guardrails.join('; ')}]`
    )
    .join('\n');

  const termsBlock = diag.matchedTerms.length
    ? diag.matchedTerms
        .map((t) => (ultraCompact ? `${t.term} (${t.zh})` : `${t.term} (${t.zh}): ${t.definition}`))
        .join('\n')
    : '(select up to 3 concrete domain terms only if they sharpen intent)';

  const prinBlock = diag.matchedPrinciples.map((p) => (ultraCompact ? p.title : `${p.title}: ${p.rule}`)).join('\n');

  const langRule =
    input.outputLang === 'en'
      ? 'Write upgradedPrompt in crisp English.'
      : input.outputLang === 'bilingual'
        ? 'Write upgradedPrompt with both [中文版] and [English Version].'
        : 'Write upgradedPrompt in concise natural Chinese, keeping exact English technical terms where useful.';
  const varRule =
    requiredVars.length > 0
      ? `\n10. Preserve ALL template variable placeholders verbatim: ${requiredVars.map((v) => `{{${v}}}`).join(', ')}.`
      : '';

  return `You are a prompt compiler grounded in Lauren Tan's (@poteto) engineering methodology.
Your job: rewrite the user's raw prompt into a sharper, deeper, verifiable, directly copy-pasteable prompt.

Core rules:
1. Go deeper, not bigger. Do NOT invent unrelated features or bloat the prompt into a bureaucratic essay.
2. Do NOT micromanage step-by-step "How" for strong models; give Intent + Raw Context + Real Constraints.
3. If escalating with a 10x/100x/delete-half/formal goal, always bind three guardrails: capture baseline first, keep existing tests/public contracts read-only, allow proving the true physical ceiling instead of fabricating numbers.
4. Never fabricate repository commands, metrics, or facts. Use [待填: ...] or [TODO: ...] when essential context is missing.
5. Irreversible actions (production DB deletes, deploys, force-push, payments, external messages) MUST keep an explicit human confirmation pause.
6. Strict anti-slop: ZERO em/en dashes (— or –), ZERO "not just X, but Y", ZERO "不仅…而且…", ZERO decorative emojis, ZERO chatbot openers/closers, ZERO buzzwords (delve, crucial, pivotal, landscape, leverage, utilize, paradigm, flywheel, 赋能, 抓手, 底层逻辑, 范式转移, 降维打击, 生态闭环, 深度剖析).
7. ${langRule}
8. ${buildPromptTypeRule(input.promptType || 'user')}
9. Target style: ${input.style || 'standard'} (concise = shortest copyable version; standard = balanced; strict = explicit verification gates and factual separation). Keep internal reasoning brief and output JSON promptly.${varRule}

Detected TRM: ${diag.trm} | Domain: ${diag.domain}
Selected transformation operators:
${opsBlock}

Candidate high-leverage vocabulary:
${termsBlock}

Relevant engineering principles:
${prinBlock}

Respond with STRICT JSON only (no markdown explanation outside JSON):
{
  "upgradedPrompt": "string",
  "upgradedPromptEn": "string",
  "added": ["short bullet 1", "short bullet 2"],
  "removed": ["short bullet 1"],
  "injectedTerms": ["term1", "term2"],
  "clarifyingQuestion": "one critical question or null"
}`;
}

function stripThinkingTags(text) {
  let out = String(text || '');
  out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // If an unclosed leading <think> exists without closing tag, strip only if nothing useful precedes it
  if (/<think>/i.test(out) && !/<\/think>/i.test(out)) {
    const idx = out.search(/<think>/i);
    if (idx === 0) out = '';
    else out = out.slice(0, idx);
  }
  return out.trim();
}

function repairJsonText(str) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inString = false;
      } else if (ch === '\r') {
        if (str[i + 1] === '\n') i++;
        out += '\\n';
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  // Remove trailing commas before } or ]
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function findBalancedJsonObjects(text) {
  const candidates = [];
  const starts = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      starts.push(i);
    } else if (ch === '}' && starts.length > 0) {
      const start = starts.pop();
      if (starts.length === 0) {
        candidates.push(text.slice(start, i + 1));
      }
    }
  }
  return candidates;
}

function tryParseObject(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const v = JSON.parse(trimmed);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    try {
      const v = JSON.parse(repairJsonText(trimmed));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  }
}

function normalizeRewriteObject(obj) {
  const upgradedPrompt = String(
    obj.upgradedPrompt || obj.upgraded_prompt || obj.prompt || obj.rewritten_prompt || obj.result || ''
  ).trim();
  if (!upgradedPrompt) return null;
  const toArray = (v) => (Array.isArray(v) ? v.map(String) : []);
  return {
    upgradedPrompt,
    upgradedPromptEn: String(obj.upgradedPromptEn || obj.upgraded_prompt_en || '').trim(),
    added: toArray(obj.added ?? obj.what_added),
    removed: toArray(obj.removed ?? obj.what_removed),
    injectedTerms: toArray(obj.injectedTerms ?? obj.injected_terms),
    clarifyingQuestion: obj.clarifyingQuestion ?? obj.clarifying_question ?? null,
  };
}

export function parseLLMRewrite(rawReply) {
  const cleaned = stripThinkingTags(rawReply);
  if (!cleaned) {
    throw new Error('模型返回内容为空，请重试或调大输出上限 / 切换非推理模型');
  }

  // 1. Direct JSON
  const direct = tryParseObject(cleaned);
  if (direct) {
    const norm = normalizeRewriteObject(direct);
    if (norm) return norm;
  }

  // 2. Last fenced block (```json ... ``` or ``` ... ```)
  const fences = [...cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fences.length - 1; i >= 0; i--) {
    const parsed = tryParseObject(fences[i][1]);
    if (parsed) {
      const norm = normalizeRewriteObject(parsed);
      if (norm) return norm;
    }
  }

  // 3. Balanced { ... } blocks from end backwards
  const balanced = findBalancedJsonObjects(cleaned);
  for (let i = balanced.length - 1; i >= 0; i--) {
    const parsed = tryParseObject(balanced[i]);
    if (parsed) {
      const norm = normalizeRewriteObject(parsed);
      if (norm) return norm;
    }
  }

  // 4. Graceful plain-text fallback when the model outputs clean prose/Markdown instead of JSON
  const looksLikeHtml = /<!doctype\s+html|<html[\s>]/i.test(cleaned);
  if (!looksLikeHtml && cleaned.length >= 10) {
    let fallbackText = cleaned;
    const singleFence = cleaned.match(/^```(?:\w+)?\s*([\s\S]*?)```$/);
    if (singleFence) fallbackText = singleFence[1].trim();
    return {
      upgradedPrompt: fallbackText,
      upgradedPromptEn: '',
      added: ['大模型直接输出改写结果（非严格 JSON，已自动兜底解析）'],
      removed: [],
      injectedTerms: [],
      clarifyingQuestion: null,
    };
  }

  throw new Error(`模型未返回可解析内容（前 140 字：${cleaned.slice(0, 140)}）`);
}

function extractMessageContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((item) => (typeof item === 'string' ? item : item?.text || ''))
      .join('');
  }
  return '';
}

function normalizeUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const promptTokens = Number(raw.prompt_tokens ?? raw.input_tokens ?? raw.promptTokenCount ?? 0) || 0;
  const completionTokens = Number(raw.completion_tokens ?? raw.output_tokens ?? raw.candidatesTokenCount ?? 0) || 0;
  const reasoningTokens = Number(
    raw.completion_tokens_details?.reasoning_tokens ?? raw.reasoning_tokens ?? raw.thoughtsTokenCount ?? 0
  ) || 0;
  const totalRaw = Number(raw.total_tokens ?? raw.totalTokenCount ?? 0) || 0;
  const totalTokens = totalRaw > 0 ? totalRaw : promptTokens + completionTokens + (raw.thoughtsTokenCount ? reasoningTokens : 0);
  if (promptTokens <= 0 && completionTokens <= 0 && reasoningTokens <= 0 && totalTokens <= 0) {
    return null;
  }
  return {
    promptTokens: Math.max(0, Math.round(promptTokens)),
    completionTokens: Math.max(0, Math.round(completionTokens)),
    reasoningTokens: Math.max(0, Math.round(reasoningTokens)),
    totalTokens: Math.max(0, Math.round(totalTokens)),
  };
}

function parseOpenAIResponse(rawText, url, model, { allowReasoningOnly = false } = {}) {
  const text = String(rawText || '').trim();
  if (!text) {
    throw new Error(`LLM API 返回空响应体 [${url} · model=${model}]`);
  }

  // Handle SSE stream responses even when stream: false was sent
  if (/^data:\s*/m.test(text)) {
    let content = '';
    let reasoning = '';
    let finishReason = '';
    let usage = null;
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(dataStr);
        if (chunk.usage) usage = normalizeUsage(chunk.usage) || usage;
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        content += extractMessageContent(choice.delta?.content ?? choice.message?.content ?? choice.text);
        reasoning += String(choice.delta?.reasoning_content ?? choice.message?.reasoning_content ?? '');
        if (choice.finish_reason) finishReason = choice.finish_reason;
      } catch {
        // Ignore non-JSON SSE keepalive lines
      }
    }
    if (!content.trim() && reasoning.trim()) {
      if (allowReasoningOnly) return { content: '已连通（推理模型）', usage };
      throw new Error(`模型只输出了思考过程，未生成最终结果 [${url} · model=${model} · finish_reason=${finishReason || 'unknown'}]`);
    }
    return { content, usage };
  }

  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`LLM API 返回了非 JSON 响应 [${url} · model=${model}]：${text.slice(0, 140)}`);
  }

  const choice = body.choices?.[0];
  const content =
    extractMessageContent(choice?.message?.content) ||
    String(choice?.text || body.output_text || '');
  const reasoning = String(choice?.message?.reasoning_content ?? choice?.reasoning_content ?? '');
  const finishReason = choice?.finish_reason || '';
  const usage = normalizeUsage(body.usage);

  if (!content.trim() && reasoning.trim()) {
    if (allowReasoningOnly) return { content: '已连通（推理模型）', usage };
    throw new Error(`模型思考 token 占满输出，未生成最终结果 [${url} · model=${model} · finish_reason=${finishReason || 'unknown'}]`);
  }
  return { content, usage };
}

function normalizeNonNegK(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

function normalizeProvider(config, { requireModel = true } = {}) {
  const provider = config?.provider || 'openai-compatible';
  const model = String(config?.model || '').trim();
  const baseUrl = String(config?.baseUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(?:chat\/completions|messages)$/i, '');
  const apiKey = String(config?.apiKey || '').trim();
  const temperature = typeof config?.temperature === 'number' ? config.temperature : 0.3;
  const contextWindowK = normalizeNonNegK(config?.contextWindowK, 128);
  const maxOutputK = normalizeNonNegK(config?.maxOutputK, 0);
  const rawEffort = String(config?.reasoningEffort || '').trim().toLowerCase();
  const reasoningEffort = ['none', 'low', 'medium', 'high'].includes(rawEffort) ? rawEffort : '';

  if (!baseUrl) throw new Error('缺少 Base URL 配置');
  if (requireModel && !model) throw new Error('缺少 Model 名称配置');
  const isLocalOllama = /127\.0\.0\.1|localhost/i.test(baseUrl);
  if (!apiKey && !isLocalOllama) throw new Error('缺少 API Key（仅本地 Ollama 允许留空）');

  return { provider, model, baseUrl, apiKey, temperature, contextWindowK, maxOutputK, reasoningEffort };
}

async function callProvider(
  cfg,
  systemPrompt,
  userMessage,
  maxTokensOverride = null,
  { jsonMode = false, allowReasoningOnly = false, timeoutMs = 120000, signal: externalSignal = null } = {}
) {
  const signal = combineSignals(timeoutMs, externalSignal);
  const effectiveMaxTokens =
    maxTokensOverride !== null && maxTokensOverride !== undefined
      ? maxTokensOverride
      : cfg.maxOutputK > 0
        ? Math.round(cfg.maxOutputK * 1024)
        : null;

  if (cfg.provider === 'anthropic') {
    const endpoint = `${cfg.baseUrl}/messages`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: effectiveMaxTokens || 16384,
        temperature: cfg.temperature,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      }),
      signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Anthropic API 错误 (${res.status}) [${endpoint} · model=${cfg.model}]: ${body.error?.message || res.statusText}`);
    }
    const content = body.content?.map((c) => c.text || '').join('') || '';
    return { content, usage: normalizeUsage(body.usage) };
  }

  if (cfg.provider === 'gemini') {
    const endpoint = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const safeEndpoint = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const generationConfig = { temperature: cfg.temperature };
    if (effectiveMaxTokens && effectiveMaxTokens > 0) {
      generationConfig.maxOutputTokens = effectiveMaxTokens;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        generationConfig,
      }),
      signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Gemini API 错误 (${res.status}) [${safeEndpoint} · model=${cfg.model}]: ${body.error?.message || res.statusText}`);
    }
    const content = body.candidates?.[0]?.content?.parts?.map((p) => (p.thought ? '' : p.text || '')).join('') || '';
    return { content, usage: normalizeUsage(body.usageMetadata) };
  }

  // Default: OpenAI-compatible (OpenAI / DeepSeek / OpenRouter / Ollama / Custom)
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const url = `${cfg.baseUrl}/chat/completions`;
  const payload = {
    model: cfg.model,
    temperature: cfg.temperature,
    stream: false,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
  };
  if (effectiveMaxTokens && effectiveMaxTokens > 0) {
    payload.max_tokens = effectiveMaxTokens;
  }
  if (cfg.reasoningEffort) {
    payload.reasoning_effort = cfg.reasoningEffort;
  }
  if (cfg.contextWindowK > 0 && /11434/.test(cfg.baseUrl)) {
    payload.options = { num_ctx: Math.round(cfg.contextWindowK * 1024) };
  }

  let res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(jsonMode ? { ...payload, response_format: { type: 'json_object' } } : payload),
    signal,
  });

  // Fallback 1: strip response_format if rejected
  if (jsonMode && !res.ok && (res.status === 400 || res.status === 422)) {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  }

  // Fallback 2: strip reasoning_effort if gateway does not support it
  if (payload.reasoning_effort && !res.ok && (res.status === 400 || res.status === 422)) {
    const withoutEffort = { ...payload };
    delete withoutEffort.reasoning_effort;
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(withoutEffort),
      signal,
    });
  }

  const rawText = await res.text();
  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const errBody = JSON.parse(rawText);
      errMsg = errBody.error?.message || errBody.message || rawText.slice(0, 180) || res.statusText;
    } catch {
      errMsg = rawText.slice(0, 180) || res.statusText;
    }
    throw new Error(`LLM API 错误 (${res.status}) [${url} · model=${cfg.model}]: ${errMsg}`);
  }
  return parseOpenAIResponse(rawText, url, cfg.model, { allowReasoningOnly });
}

function scorePromptGeneric(text, lintResult) {
  const s = String(text || '');
  const intent = Math.min(100, 35 + (s.length >= 25 ? 20 : 8) + (/目标|goal|problem|复述|restate|交付/i.test(s) ? 30 : 0) + (/约束|边界|constraint|ambig/i.test(s) ? 15 : 0));
  const depth = Math.min(100, 30 + (/一手|primary|profile|limiter|限制器|专家|方法/i.test(s) ? 30 : 0) + (/10x|100x|50%|property|invariant|不变量|原型/i.test(s) ? 30 : 0));
  const verification = Math.min(100, 20 + (/empirical|实证|真实|复现|repro|证据|evidence|输出/i.test(s) ? 35 : 0) + (/baseline|基线|read-only|只读|5\s*轮|上限/i.test(s) ? 30 : 0));
  const antiSlop = lintResult.score;
  const autonomyBalance = Math.min(100, 45 + (/暂停|pause|approval|确认|decisions\.tsv|done means|完成判据/i.test(s) ? 35 : 0) + (/先别动手|don't change|自主/i.test(s) ? 20 : 0));
  return { intent, depth, verification, antiSlop, autonomyBalance, total: Math.round((intent + depth + verification + antiSlop + autonomyBalance) / 5) };
}

function assembleLLMResult(
  rawPrompt,
  diag,
  parsed,
  cfg,
  kb,
  { reasoningSummary = '', usage = null, elapsedMs = 0, promptType = 'user', refinementNote = null } = {}
) {
  const upgradedPrompt = String(parsed.upgradedPrompt || '').trim();
  if (!upgradedPrompt) {
    throw new Error('模型返回的 upgradedPrompt 为空');
  }

  const normalizedType = promptType === 'system' || promptType === 'agent_rules' ? promptType : 'user';
  const lintBefore = lintAntiSlop(rawPrompt, kb.antiSlop);
  const lintAfter = lintAntiSlop(upgradedPrompt, kb.antiSlop);

  const injectedNames = Array.isArray(parsed.injectedTerms) ? parsed.injectedTerms : [];
  const enrichedTerms = injectedNames.map((name) => {
    const found = kb.vocabulary.find((v) => v.term.toLowerCase() === String(name).toLowerCase() || v.zh === name);
    return found
      ? { term: found.term, zh: found.zh, domain: found.domain, definition: found.definition, usage_example: found.usage_example }
      : { term: String(name), zh: '', domain: 'custom', definition: '模型建议的专业术语', usage_example: '' };
  });

  const out = {
    mode: 'llm',
    promptType: normalizedType,
    templateVariables: extractTemplateVariables(upgradedPrompt),
    ...(refinementNote ? { refinementNote } : {}),
    providerUsed: `${cfg.provider} / ${cfg.model}`,
    diagnosis: {
      symptoms: diag.symptoms.map((s) => ({ id: s.id, label: s.label, en: s.en, desc: s.desc, cue: s.cue })),
      domain: diag.domain,
      trm: diag.trm,
      brakes: diag.brakes,
    },
    operatorsUsed: diag.operatorIds
      .map((id) => kb.operators.find((o) => o.id === id))
      .filter(Boolean)
      .map((o) => ({ id: o.id, name_zh: o.name_zh, name_en: o.name_en, skill_ref: o.skill_ref })),
    upgradedPrompt,
    upgradedPromptEn: String(parsed.upgradedPromptEn || upgradedPrompt),
    upgradedPromptZh: upgradedPrompt,
    changes: {
      added: Array.isArray(parsed.added) ? parsed.added.map(String) : [],
      removed: Array.isArray(parsed.removed) ? parsed.removed.map(String) : [],
      injectedTerms: enrichedTerms,
      principlesApplied: diag.matchedPrinciples.map((p) => ({ id: p.id, title: p.title, zh: p.zh, rule: p.rule })),
    },
    clarifyingQuestion: normalizedType === 'user' && parsed.clarifyingQuestion ? String(parsed.clarifyingQuestion) : null,
    matchedPatterns: diag.matchedPatterns.map((p) => ({ id: p.id, title: p.title, category: p.category, pro_prompt_zh: p.pro_prompt_zh })),
    lint: {
      before: lintBefore,
      after: lintAfter,
    },
    scores: {
      before: scorePromptGeneric(rawPrompt, lintBefore),
      after: scorePromptGeneric(upgradedPrompt, lintAfter),
    },
    metrics: {
      elapsedMs: Math.max(1, Math.round(elapsedMs)),
      ...(usage ? { usage } : {}),
    },
  };
  if (reasoningSummary) {
    out.reasoningSummary = reasoningSummary;
  }
  return out;
}

function combineSignals(timeoutMs, externalSignal) {
  const timer = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timer;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timer, externalSignal]);
  }
  return externalSignal;
}

function createStreamEmitter(onEvent) {
  let fullContent = '';
  let fullReasoning = '';
  let pendingR = '';
  let pendingC = '';
  let lastEmitR = 0;
  let lastEmitC = 0;

  const flush = (force = false) => {
    const now = Date.now();
    if (pendingR && (force || now - lastEmitR >= 50)) {
      onEvent('reasoning', { delta: pendingR, totalChars: fullReasoning.length });
      pendingR = '';
      lastEmitR = now;
    }
    if (pendingC && (force || now - lastEmitC >= 50)) {
      onEvent('content', { delta: pendingC, totalChars: fullContent.length });
      pendingC = '';
      lastEmitC = now;
    }
  };

  return {
    addReasoning(delta) {
      if (!delta) return;
      fullReasoning += delta;
      pendingR += delta;
    },
    addContent(delta) {
      if (!delta) return;
      fullContent += delta;
      pendingC += delta;
    },
    flush,
    getContent: () => fullContent,
    getReasoning: () => fullReasoning,
  };
}

async function readSseLines(body, onLine) {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) onLine(line);
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const line of buffer.split(/\r?\n/)) onLine(line);
  }
}

export async function transformWithLLM(input, llmConfig, kb) {
  const cfg = normalizeProvider(llmConfig);
  const rawPrompt = String(input?.rawPrompt || '').trim();
  const diag = diagnosePrompt(rawPrompt, input, kb);
  const systemPrompt = buildSystemPrompt(diag, input, kb, cfg.contextWindowK);
  const userMessage = `Raw user prompt:\n${rawPrompt}${input?.extraContext ? `\n\nExtra context:\n${input.extraContext}` : ''}`;

  if (cfg.contextWindowK > 0) {
    const estTokens = Math.ceil((systemPrompt.length + userMessage.length) / 2.2);
    const limitTokens = cfg.contextWindowK * 1024;
    if (estTokens > limitTokens) {
      throw new Error(`当前输入估算约 ${estTokens} tokens，超出所选上下文窗口 ${cfg.contextWindowK}K (${limitTokens} tokens)。请在设置中调大「上下文窗口 (K)」或精简输入内容。`);
    }
  }

  const startedAt = Date.now();
  const { content: rawReply, usage } = await callProvider(cfg, systemPrompt, userMessage, null, { jsonMode: true, timeoutMs: 120000 });
  const parsed = parseLLMRewrite(rawReply);
  return assembleLLMResult(rawPrompt, diag, parsed, cfg, kb, {
    usage,
    elapsedMs: Date.now() - startedAt,
    promptType: input?.promptType || 'user',
  });
}

async function streamProviderCompletion(
  cfg,
  systemPrompt,
  userMessage,
  { onEvent = () => {}, signal: externalSignal = null, maxTokensOverride = null, jsonMode = true, timeoutMs = 180000, allowReasoningOnly = false } = {}
) {
  const combinedSignal = combineSignals(timeoutMs, externalSignal);
  const effectiveMaxTokens =
    maxTokensOverride !== null && maxTokensOverride !== undefined
      ? maxTokensOverride
      : cfg.maxOutputK > 0
        ? Math.round(cfg.maxOutputK * 1024)
        : null;
  const emitter = createStreamEmitter(onEvent);
  let usage = null;

  // 1. Anthropic Messages SSE Streaming
  if (cfg.provider === 'anthropic') {
    const endpoint = `${cfg.baseUrl}/messages`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: effectiveMaxTokens || 16384,
        temperature: cfg.temperature,
        stream: true,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      }),
      signal: combinedSignal,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`Anthropic API 错误 (${res.status}) [${endpoint} · model=${cfg.model}]: ${body.error?.message || res.statusText}`);
    }

    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/event-stream') && res.body && typeof res.body.getReader === 'function') {
      let inputTokens = 0;
      let outputTokens = 0;
      await readSseLines(res.body, (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') return;
        let chunk;
        try {
          chunk = JSON.parse(dataStr);
        } catch {
          return;
        }
        if (chunk.type === 'error') {
          throw new Error(`Anthropic 流式错误: ${chunk.error?.message || 'unknown error'}`);
        }
        if (chunk.type === 'message_start') {
          inputTokens = Number(chunk.message?.usage?.input_tokens || 0) || inputTokens;
        } else if (chunk.type === 'content_block_delta') {
          if (chunk.delta?.type === 'thinking_delta') {
            emitter.addReasoning(String(chunk.delta.thinking || ''));
          } else if (chunk.delta?.type === 'text_delta') {
            emitter.addContent(String(chunk.delta.text || ''));
          }
        } else if (chunk.type === 'message_delta') {
          outputTokens = Number(chunk.usage?.output_tokens || 0) || outputTokens;
        }
        emitter.flush(false);
      });
      emitter.flush(true);
      usage = normalizeUsage({ input_tokens: inputTokens, output_tokens: outputTokens });
    } else {
      const body = await res.json().catch(() => ({}));
      const text = body.content?.map((c) => c.text || '').join('') || '';
      emitter.addContent(text);
      emitter.flush(true);
      usage = normalizeUsage(body.usage);
    }

    return { content: emitter.getContent(), reasoning: emitter.getReasoning(), usage };
  }

  // 2. Gemini SSE Streaming (:streamGenerateContent?alt=sse)
  if (cfg.provider === 'gemini') {
    const endpoint = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(cfg.apiKey)}`;
    const safeEndpoint = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:streamGenerateContent`;
    const generationConfig = { temperature: cfg.temperature };
    if (effectiveMaxTokens && effectiveMaxTokens > 0) {
      generationConfig.maxOutputTokens = effectiveMaxTokens;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        generationConfig,
      }),
      signal: combinedSignal,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`Gemini API 错误 (${res.status}) [${safeEndpoint} · model=${cfg.model}]: ${body.error?.message || res.statusText}`);
    }

    const consumeGeminiChunk = (chunk) => {
      if (!chunk || typeof chunk !== 'object') return;
      const parts = chunk.candidates?.[0]?.content?.parts || [];
      for (const p of parts) {
        if (p?.thought === true && p.text) emitter.addReasoning(String(p.text));
        else if (p?.text) emitter.addContent(String(p.text));
      }
      if (chunk.usageMetadata) {
        usage = normalizeUsage(chunk.usageMetadata) || usage;
      }
    };

    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/event-stream') && res.body && typeof res.body.getReader === 'function') {
      await readSseLines(res.body, (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') return;
        try {
          consumeGeminiChunk(JSON.parse(dataStr));
        } catch {
          return;
        }
        emitter.flush(false);
      });
      emitter.flush(true);
    } else {
      const body = await res.json().catch(() => null);
      if (Array.isArray(body)) {
        for (const item of body) consumeGeminiChunk(item);
      } else if (body) {
        consumeGeminiChunk(body);
      }
      emitter.flush(true);
    }

    return { content: emitter.getContent(), reasoning: emitter.getReasoning(), usage };
  }

  // 3. OpenAI-compatible SSE Streaming (with fallback chain for gateway quirks)
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const url = `${cfg.baseUrl}/chat/completions`;
  const payload = {
    model: cfg.model,
    temperature: cfg.temperature,
    stream: true,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
  };
  if (effectiveMaxTokens && effectiveMaxTokens > 0) payload.max_tokens = effectiveMaxTokens;
  if (cfg.reasoningEffort) payload.reasoning_effort = cfg.reasoningEffort;
  if (cfg.contextWindowK > 0 && /11434/.test(cfg.baseUrl)) {
    payload.options = { num_ctx: Math.round(cfg.contextWindowK * 1024) };
  }

  const doPost = (bodyObj) =>
    fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: combinedSignal,
    });

  let res = await doPost(
    jsonMode
      ? { ...payload, response_format: { type: 'json_object' }, stream_options: { include_usage: true } }
      : { ...payload, stream_options: { include_usage: true } }
  );
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    res = await doPost(jsonMode ? { ...payload, response_format: { type: 'json_object' } } : payload);
  }
  if (jsonMode && !res.ok && (res.status === 400 || res.status === 422)) {
    res = await doPost(payload);
  }
  if (!res.ok && payload.reasoning_effort && (res.status === 400 || res.status === 422)) {
    const withoutEffort = { ...payload };
    delete withoutEffort.reasoning_effort;
    res = await doPost(withoutEffort);
  }

  if (!res.ok) {
    const errText = await res.text();
    let errMsg = res.statusText;
    try {
      const errBody = JSON.parse(errText);
      errMsg = errBody.error?.message || errBody.message || errText.slice(0, 180) || res.statusText;
    } catch {
      errMsg = errText.slice(0, 180) || res.statusText;
    }
    throw new Error(`LLM API 错误 (${res.status}) [${url} · model=${cfg.model}]: ${errMsg}`);
  }

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  let finishReason = '';

  if (contentType.includes('text/event-stream') && res.body && typeof res.body.getReader === 'function') {
    await readSseLines(res.body, (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) return;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') return;
      try {
        const chunk = JSON.parse(dataStr);
        if (chunk.usage) usage = normalizeUsage(chunk.usage) || usage;
        const choice = chunk.choices?.[0];
        if (!choice) return;
        const rDelta = String(choice.delta?.reasoning_content ?? choice.message?.reasoning_content ?? '');
        const cDelta = extractMessageContent(choice.delta?.content ?? choice.message?.content ?? choice.text);
        if (rDelta) emitter.addReasoning(rDelta);
        if (cDelta) emitter.addContent(cDelta);
        if (choice.finish_reason) finishReason = choice.finish_reason;
      } catch {
        // Ignore keepalive or partial SSE lines
      }
      emitter.flush(false);
    });
    emitter.flush(true);

    if (!emitter.getContent().trim() && emitter.getReasoning().trim() && !allowReasoningOnly) {
      throw new Error(`模型思考 token 占满输出，未生成最终结果 [${url} · model=${cfg.model} · finish_reason=${finishReason || 'unknown'}]`);
    }
  } else {
    const rawText = await res.text();
    const parsedResp = parseOpenAIResponse(rawText, url, cfg.model, { allowReasoningOnly });
    usage = parsedResp.usage || usage;
    emitter.addContent(parsedResp.content);
    emitter.flush(true);
  }

  return { content: emitter.getContent(), reasoning: emitter.getReasoning(), usage };
}

export async function transformWithLLMStream(input, llmConfig, kb, { onEvent = () => {}, signal: externalSignal } = {}) {
  const cfg = normalizeProvider(llmConfig);
  const rawPrompt = String(input?.rawPrompt || '').trim();
  const diag = diagnosePrompt(rawPrompt, input, kb);
  const systemPrompt = buildSystemPrompt(diag, input, kb, cfg.contextWindowK);
  const userMessage = `Raw user prompt:\n${rawPrompt}${input?.extraContext ? `\n\nExtra context:\n${input.extraContext}` : ''}`;

  if (cfg.contextWindowK > 0) {
    const estTokens = Math.ceil((systemPrompt.length + userMessage.length) / 2.2);
    const limitTokens = cfg.contextWindowK * 1024;
    if (estTokens > limitTokens) {
      throw new Error(`当前输入估算约 ${estTokens} tokens，超出所选上下文窗口 ${cfg.contextWindowK}K (${limitTokens} tokens)。请在设置中调大「上下文窗口 (K)」或精简输入内容。`);
    }
  }

  const startedAt = Date.now();
  onEvent('status', { stage: 'connecting', model: cfg.model, provider: cfg.provider });
  const { content, reasoning, usage } = await streamProviderCompletion(cfg, systemPrompt, userMessage, {
    onEvent,
    signal: externalSignal,
    jsonMode: true,
    timeoutMs: 180000,
  });

  onEvent('status', { stage: 'parsing' });
  const parsed = parseLLMRewrite(content);
  return assembleLLMResult(rawPrompt, diag, parsed, cfg, kb, {
    reasoningSummary: reasoning.trim().slice(0, 6000),
    usage,
    elapsedMs: Date.now() - startedAt,
    promptType: input?.promptType || 'user',
  });
}

export async function refineWithLLM(input, llmConfig, kb) {
  const cfg = normalizeProvider(llmConfig);
  const currentPrompt = String(input?.currentPrompt || '').trim();
  const rawPrompt = String(input?.rawPrompt || currentPrompt).trim();
  const instruction = String(input?.instruction || input?.presetAction || '').trim();
  if (!currentPrompt || !instruction) {
    throw new Error('缺少当前提示词或精修指令');
  }
  const requiredVars = [...new Set([...extractTemplateVariables(rawPrompt), ...extractTemplateVariables(currentPrompt)])];
  const systemPrompt = buildRefineSystemPrompt(input, requiredVars);
  const userMessage = `Current prompt:\n${currentPrompt}\n\nRequested refinement:\n${instruction}`;
  const diag = diagnosePrompt(rawPrompt, input, kb);
  const startedAt = Date.now();
  const { content: rawReply, usage } = await callProvider(cfg, systemPrompt, userMessage, null, { jsonMode: true, timeoutMs: 120000 });
  const parsed = parseLLMRewrite(rawReply);
  return assembleLLMResult(currentPrompt, diag, parsed, cfg, kb, {
    usage,
    elapsedMs: Date.now() - startedAt,
    promptType: input?.promptType || 'user',
    refinementNote: instruction,
  });
}

export async function refineWithLLMStream(input, llmConfig, kb, { onEvent = () => {}, signal: externalSignal } = {}) {
  const cfg = normalizeProvider(llmConfig);
  const currentPrompt = String(input?.currentPrompt || '').trim();
  const rawPrompt = String(input?.rawPrompt || currentPrompt).trim();
  const instruction = String(input?.instruction || input?.presetAction || '').trim();
  if (!currentPrompt || !instruction) {
    throw new Error('缺少当前提示词或精修指令');
  }
  const requiredVars = [...new Set([...extractTemplateVariables(rawPrompt), ...extractTemplateVariables(currentPrompt)])];
  const systemPrompt = buildRefineSystemPrompt(input, requiredVars);
  const userMessage = `Current prompt:\n${currentPrompt}\n\nRequested refinement:\n${instruction}`;
  const diag = diagnosePrompt(rawPrompt, input, kb);
  const startedAt = Date.now();
  onEvent('status', { stage: 'connecting', model: cfg.model, provider: cfg.provider });
  const { content, reasoning, usage } = await streamProviderCompletion(cfg, systemPrompt, userMessage, {
    onEvent,
    signal: externalSignal,
    jsonMode: true,
    timeoutMs: 180000,
  });
  onEvent('status', { stage: 'parsing' });
  const parsed = parseLLMRewrite(content);
  return assembleLLMResult(currentPrompt, diag, parsed, cfg, kb, {
    reasoningSummary: reasoning.trim().slice(0, 6000),
    usage,
    elapsedMs: Date.now() - startedAt,
    promptType: input?.promptType || 'user',
    refinementNote: instruction,
  });
}

function resolveArenaMessages(promptText, testInput, promptType) {
  if (promptType === 'system' || promptType === 'agent_rules') {
    const fallbackTask = /[\u4e00-\u9fff]/.test(promptText)
      ? '请针对当前任务给出一个简洁、可直接执行的方案与验证步骤。'
      : 'Provide a concise, actionable plan and concrete verification steps for this task.';
    return {
      systemPrompt: promptText,
      userMessage: String(testInput || '').trim() || fallbackTask,
    };
  }
  return {
    systemPrompt: 'You are a helpful, direct assistant. Answer the user request plainly without filler.',
    userMessage: promptText,
  };
}

export async function runArenaCompareStream(input, llmConfig, kb, { onEvent = () => {}, signal: externalSignal } = {}) {
  const cfg = normalizeProvider(llmConfig);
  const promptA = String(input?.promptA || '').trim();
  const promptB = String(input?.promptB || '').trim();
  const promptType = input?.promptType === 'system' || input?.promptType === 'agent_rules' ? input.promptType : 'user';
  const testInput = String(input?.testInput || '').trim();

  if (!promptA || !promptB) {
    throw new Error('A/B 对比需要同时提供原始提示词和升级版提示词');
  }

  const runSide = async (side, promptText) => {
    const startedAt = Date.now();
    onEvent('side_status', { side, stage: 'connecting', model: cfg.model });
    const { systemPrompt, userMessage } = resolveArenaMessages(promptText, testInput, promptType);
    try {
      const { content, reasoning, usage } = await streamProviderCompletion(cfg, systemPrompt, userMessage, {
        signal: externalSignal,
        jsonMode: false,
        timeoutMs: 180000,
        allowReasoningOnly: true,
        onEvent: (ev, data) => {
          if (ev === 'reasoning') onEvent('side_reasoning', { side, ...data });
          else if (ev === 'content') onEvent('side_content', { side, ...data });
        },
      });
      const result = {
        side,
        ok: true,
        content: content.trim(),
        reasoning: reasoning.trim().slice(0, 4000),
        metrics: {
          elapsedMs: Math.max(1, Date.now() - startedAt),
          ...(usage ? { usage } : {}),
        },
        lint: lintAntiSlop(content, kb.antiSlop),
      };
      onEvent('side_done', result);
      return result;
    } catch (err) {
      const fail = {
        side,
        ok: false,
        error: err?.message || String(err),
        metrics: { elapsedMs: Math.max(1, Date.now() - startedAt) },
      };
      onEvent('side_error', fail);
      return fail;
    }
  };

  const [a, b] = await Promise.all([runSide('a', promptA), runSide('b', promptB)]);
  return {
    ok: true,
    providerUsed: `${cfg.provider} / ${cfg.model}`,
    promptType,
    a,
    b,
  };
}

export async function runArenaCompare(input, llmConfig, kb) {
  return runArenaCompareStream(input, llmConfig, kb, { onEvent: () => {} });
}

export async function testLLMConnection(llmConfig) {
  const cfg = normalizeProvider(llmConfig);
  const pingMax = cfg.maxOutputK > 0 ? Math.min(Math.round(cfg.maxOutputK * 1024), 1024) : 512;
  const { content: reply } = await callProvider(cfg, 'Reply with OK only.', 'Ping', pingMax, {
    jsonMode: false,
    allowReasoningOnly: true,
    timeoutMs: 30000,
  });
  return {
    ok: true,
    provider: cfg.provider,
    model: cfg.model,
    replyPreview: String(reply || '').trim().slice(0, 60),
  };
}

function extractModelIds(body) {
  const rawList = Array.isArray(body)
    ? body
    : Array.isArray(body?.data)
      ? body.data
      : Array.isArray(body?.models)
        ? body.models
        : [];
  const ids = rawList
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (!item || typeof item !== 'object') return '';
      return String(item.id || item.name || '').trim().replace(/^models\//, '');
    })
    .filter(Boolean);
  return [...new Set(ids)].sort();
}

export async function listLLMModels(llmConfig) {
  const cfg = normalizeProvider(llmConfig, { requireModel: false });
  const signal = AbortSignal.timeout(20000);

  if (cfg.provider === 'gemini') {
    const safeEndpoint = `${cfg.baseUrl}/models`;
    const res = await fetch(`${safeEndpoint}?key=${encodeURIComponent(cfg.apiKey)}`, { signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`获取模型失败 (${res.status}) [${safeEndpoint}]: ${body.error?.message || res.statusText}`);
    }
    return { ok: true, endpoint: safeEndpoint, models: extractModelIds(body) };
  }

  const headers = {};
  if (cfg.provider === 'anthropic') {
    headers['x-api-key'] = cfg.apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }

  let endpoint = `${cfg.baseUrl}/models`;
  let res = await fetch(endpoint, { headers, signal });

  // Retry with /v1/models when openai-compatible baseUrl omits /v1
  if (cfg.provider === 'openai-compatible' && res.status === 404 && !/\/v1$/i.test(cfg.baseUrl)) {
    endpoint = `${cfg.baseUrl}/v1/models`;
    res = await fetch(endpoint, { headers, signal });
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`获取模型失败 (${res.status}) [${endpoint}]: ${body.error?.message || res.statusText}`);
  }
  return { ok: true, endpoint, models: extractModelIds(body) };
}

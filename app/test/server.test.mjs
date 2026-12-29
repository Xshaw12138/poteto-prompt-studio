import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

let server;
let baseUrl;

test.before(async () => {
  server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET / returns 200 HTML shell', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Poteto Prompt Studio/);
});

test('GET /api/health returns knowledge stats, instanceId, and LAN metadata', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(typeof data.instanceId, 'string');
  assert.ok(data.instanceId.length >= 6);
  assert.equal(typeof data.bindHost, 'string');
  assert.ok(Array.isArray(data.lanUrls));
  assert.equal(data.knowledgeStats.operators, 14);
  assert.equal(data.knowledgeStats.patterns, 29);
  assert.equal(data.knowledgeStats.vocabulary, 54);
});

test('GET /api/knowledge serves all datasets', async () => {
  const res = await fetch(`${baseUrl}/api/knowledge`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.operators.length, 14);
  assert.equal(data.patterns.length, 29);
  assert.equal(data.vocabulary.length, 54);
});

test('POST /api/transform offline supports zh, en, bilingual', async () => {
  for (const outputLang of ['zh', 'en', 'bilingual']) {
    const res = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'offline',
        rawPrompt: '帮我稍微优化一下导出接口，有点慢。',
        outputLang,
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.result.mode, 'offline');
    if (outputLang === 'bilingual') {
      assert.match(data.result.upgradedPrompt, /\[中文版\]/);
      assert.match(data.result.upgradedPrompt, /\[English Version\]/);
    }
  }
});

test('POST /api/transform rejects empty prompt and missing LLM key cleanly', async () => {
  const emptyRes = await fetch(`${baseUrl}/api/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'offline', rawPrompt: '   ' }),
  });
  assert.equal(emptyRes.status, 400);

  const llmRes = await fetch(`${baseUrl}/api/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'llm',
      rawPrompt: '优化这段代码',
      llmConfig: { provider: 'openai-compatible', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', apiKey: '' },
    }),
  });
  assert.equal(llmRes.status, 400);
  const data = await llmRes.json();
  assert.equal(data.ok, false);
  assert.match(data.error, /API Key/);
});

test('POST /api/lint reports slop and cleans mechanically', async () => {
  const res = await fetch(`${baseUrl}/api/lint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '好问题！🚀 这是赋能——delve 进去。', clean: true }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.ok(data.beforeLint.errorCount >= 3);
  assert.ok(!data.cleanedText.includes('—'));
  assert.ok(!data.cleanedText.includes('🚀'));
});

test('Mock OpenAI-compatible gateway: list-models, ping (no response_format), baseUrl normalization, and LLM transform', async () => {
  const seen = [];
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      const body = bodyStr ? JSON.parse(bodyStr) : null;
      seen.push({ method: req.method, url: req.url, body });

      if (req.method === 'GET' && req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'model-b' }, { id: 'model-a' }, { id: 'model-a' }] }));
        return;
      }
      if (req.method === 'POST' && req.url === '/v1/chat/completions') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (body?.max_tokens === 512) {
          res.end(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }));
          return;
        }
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    upgradedPrompt: '目标：优化导出接口。\n基线：先采集当前耗时。\n约束：既有测试只读禁删改。',
                    upgradedPromptEn: 'Goal: optimize export API with baseline and read-only tests.',
                    added: ['基线对比', '只读测试护栏'],
                    removed: ['稍微优化'],
                    injectedTerms: ['limiter'],
                    clarifyingQuestion: null,
                  }),
                },
              },
            ],
          })
        );
        return;
      }
      res.writeHead(404);
      res.end('{}');
    });
  });

  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockPort = mock.address().port;
  const mockBase = `http://127.0.0.1:${mockPort}/v1`;

  try {
    // 1. list-models
    const listRes = await fetch(`${baseUrl}/api/list-models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llmConfig: { provider: 'openai-compatible', baseUrl: `${mockBase}/chat/completions`, apiKey: 'test-key' } }),
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.ok, true);
    assert.deepEqual(listData.models, ['model-a', 'model-b']);

    // 1b. get-models alias + auto /v1/models fallback when baseUrl omits /v1
    const getModelsRes = await fetch(`${baseUrl}/api/get-models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llmConfig: { provider: 'openai-compatible', baseUrl: `http://127.0.0.1:${mockPort}`, apiKey: 'test-key' } }),
    });
    assert.equal(getModelsRes.status, 200);
    const getModelsData = await getModelsRes.json();
    assert.equal(getModelsData.ok, true);
    assert.deepEqual(getModelsData.models, ['model-a', 'model-b']);
    assert.equal(getModelsData.endpoint, `${mockBase}/models`);

    // 2. test-llm ping must NOT send response_format and must normalize trailing /chat/completions
    const pingRes = await fetch(`${baseUrl}/api/test-llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llmConfig: { provider: 'openai-compatible', baseUrl: `${mockBase}/chat/completions`, model: 'model-a', apiKey: 'test-key' } }),
    });
    assert.equal(pingRes.status, 200);
    const pingData = await pingRes.json();
    assert.equal(pingData.ok, true);
    assert.equal(pingData.replyPreview, 'OK');
    const pingReq = seen.find((s) => s.method === 'POST' && s.body?.max_tokens === 512);
    assert.ok(pingReq, 'mock should receive ping request');
    assert.equal(pingReq.body.response_format, undefined, 'ping must not send response_format');

    // 3. LLM transform sends response_format and post-lints result
    const txRes = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '帮我稍微优化导出接口',
        llmConfig: { provider: 'openai-compatible', baseUrl: mockBase, model: 'model-a', apiKey: 'test-key' },
      }),
    });
    assert.equal(txRes.status, 200);
    const txData = await txRes.json();
    assert.equal(txData.ok, true);
    assert.equal(txData.result.mode, 'llm');
    assert.equal(txData.result.lint.after.errorCount, 0);
    const txReq = seen.find((s) => s.method === 'POST' && s.body?.max_tokens !== 512);
    assert.ok(txReq, 'mock should receive transform request');
    assert.equal(txReq.body.stream, false, 'transform must send stream: false');
    assert.equal(txReq.body.max_tokens, undefined, 'maxOutputK=0 should omit max_tokens for uncapped reasoning');
    assert.deepEqual(txReq.body.response_format, { type: 'json_object' });
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('Mock gateway returning SSE stream on transform is parsed end-to-end', async () => {
  const mock = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      if (req.method === 'POST' && req.url === '/v1/chat/completions') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
        const chunks = [
          'data: {"choices":[{"delta":{"content":"{\\"upgradedPrompt\\":\\""}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"目标：SSE 流式兜底解析成功。","role":"assistant"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"\\",\\"added\\":[\\"SSE 解析\\"]}"}}]}\n\n',
          'data: [DONE]\n\n',
        ];
        res.end(chunks.join(''));
        return;
      }
      res.writeHead(404);
      res.end('{}');
    });
  });

  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;
  try {
    const res = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化这个界面',
        llmConfig: { provider: 'openai-compatible', baseUrl: mockBase, model: 'sse-model', apiKey: 'test-key' },
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.result.upgradedPrompt, '目标：SSE 流式兜底解析成功。');
    assert.deepEqual(data.result.changes.added, ['SSE 解析']);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('POST /api/test-llm succeeds when reasoning model uses only reasoning_content', async () => {
  const mock = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      if (req.method === 'POST' && req.url === '/v1/chat/completions') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: { content: '', reasoning_content: 'let me think about this ping...' },
                finish_reason: 'length',
              },
            ],
          })
        );
        return;
      }
      res.writeHead(404);
      res.end('{}');
    });
  });

  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;
  try {
    const res = await fetch(`${baseUrl}/api/test-llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        llmConfig: { provider: 'openai-compatible', baseUrl: mockBase, model: 'deepseek-v4.1-flash', apiKey: 'test-key' },
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.match(data.replyPreview, /推理模型/);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('maxOutputK, reasoningEffort fallback, and contextWindowK limit work correctly', async () => {
  const seen = [];
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      seen.push(body);
      if (body.reasoning_effort) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'unknown field reasoning_effort' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ upgradedPrompt: '目标：验证自定义 K 输出上限成功。' }) } }],
        })
      );
    });
  });

  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;
  try {
    // 1. maxOutputK=16 + reasoningEffort='low' retries without reasoning_effort on 400
    const res = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化界面布局',
        llmConfig: {
          provider: 'openai-compatible',
          baseUrl: mockBase,
          model: 'test-model',
          apiKey: 'test-key',
          contextWindowK: 128,
          maxOutputK: 16,
          reasoningEffort: 'low',
        },
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(seen[0].max_tokens, 16384);
    assert.equal(seen[0].reasoning_effort, 'low');
    assert.equal(seen[seen.length - 1].reasoning_effort, undefined);

    // 2. contextWindowK=1 rejects oversized prompt clearly
    const tooBig = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '字'.repeat(4000),
        llmConfig: {
          provider: 'openai-compatible',
          baseUrl: mockBase,
          model: 'test-model',
          apiKey: 'test-key',
          contextWindowK: 1,
          maxOutputK: 0,
        },
      }),
    });
    assert.equal(tooBig.status, 400);
    const bigData = await tooBig.json();
    assert.match(bigData.error, /上下文窗口/);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('POST /api/transform-stream forwards SSE reasoning/content/done events cleanly', async () => {
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
      send({ choices: [{ delta: { reasoning_content: '先分析目标。' } }] });
      send({ choices: [{ delta: { reasoning_content: '再补充护栏。' } }] });
      send({ choices: [{ delta: { content: '{"upgradedPrompt":"目标：流式优化。\\n约束：测试只读。",' } }] });
      send({ choices: [{ delta: { content: '"added":["流式输出"],"removed":[],"injectedTerms":[],"clarifyingQuestion":null}' } }] });
      send({ choices: [{ delta: {}, finish_reason: 'stop' }] });
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;

  try {
    const res = await fetch(`${baseUrl}/api/transform-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化这段代码',
        llmConfig: {
          provider: 'openai-compatible',
          baseUrl: mockBase,
          model: 'stream-model',
          apiKey: 'test-key',
          contextWindowK: 128,
          maxOutputK: 0,
        },
      }),
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const rawSse = await res.text();
    const events = rawSse
      .split(/\n\n+/)
      .map((blk) => blk.trim())
      .filter(Boolean)
      .map((blk) => {
        const ev = (blk.match(/^event:\s*(.+)$/m) || [])[1] || 'message';
        const dt = (blk.match(/^data:\s*(.+)$/m) || [])[1] || '{}';
        return { event: ev.trim(), data: JSON.parse(dt) };
      });

    assert.ok(events.some((e) => e.event === 'status' && e.data.stage === 'connecting'));
    assert.ok(events.some((e) => e.event === 'reasoning'));
    assert.ok(events.some((e) => e.event === 'content'));
    const done = events.find((e) => e.event === 'done');
    assert.ok(done && done.data.ok);
    assert.match(done.data.result.upgradedPrompt, /流式优化/);
    assert.match(done.data.result.reasoningSummary || '', /先分析目标/);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('GET/POST /api/custom-kb persists custom term/pattern/banned word and feeds /api/lint', async () => {
  const prevEnv = process.env.POTETO_USER_KB_PATH;
  const tmpFile = path.join(os.tmpdir(), `poteto-user-kb-test-${Date.now()}.json`);
  process.env.POTETO_USER_KB_PATH = tmpFile;

  try {
    const r0 = await (await fetch(`${baseUrl}/api/custom-kb`)).json();
    assert.equal(r0.ok, true);
    assert.equal(r0.stats.customTerms, 0);

    // Add custom term
    const rTerm = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_term',
          item: { term: 'zero-copy ring buffer', zh: '零拷贝环形缓冲', definition: '避免用户态与内核态重复内存拷贝' },
        }),
      })
    ).json();
    assert.equal(rTerm.ok, true);
    assert.equal(rTerm.stats.vocabulary, 55);
    assert.equal(rTerm.stats.customTerms, 1);

    // Add custom pattern
    const rPat = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_pattern',
          item: { title: '发布前回滚检查', raw_prompt_example: '准备上线', pro_prompt_zh: '先验证回滚步骤可逆再申请上线。' },
        }),
      })
    ).json();
    assert.equal(rPat.ok, true);
    assert.equal(rPat.stats.patterns, 30);

    // Add custom banned word and verify /api/lint detects it immediately
    const rBan = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_banned', item: { word: '全面拉齐颗粒度', lang: 'zh' } }),
      })
    ).json();
    assert.equal(rBan.ok, true);
    assert.equal(rBan.stats.customBanned, 1);

    const lintRes = await (
      await fetch(`${baseUrl}/api/lint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '明天我们先全面拉齐颗粒度再推进。' }),
      })
    ).json();
    assert.equal(lintRes.ok, true);
    assert.ok(lintRes.beforeLint.issues.some((i) => i.match.includes('全面拉齐颗粒度')));

    // Cleanup via API delete
    const termId = rTerm.customKb.terms[0].id;
    const patId = rPat.customKb.patterns[0].id;
    await fetch(`${baseUrl}/api/custom-kb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_term', item: { id: termId } }),
    });
    await fetch(`${baseUrl}/api/custom-kb`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_pattern', item: { id: patId } }),
    });
    const rFinal = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_banned', item: { word: '全面拉齐颗粒度', lang: 'zh' } }),
      })
    ).json();
    assert.equal(rFinal.stats.vocabulary, 54);
    assert.equal(rFinal.stats.patterns, 29);
    assert.equal(rFinal.stats.customBanned, 0);
  } finally {
    if (prevEnv === undefined) delete process.env.POTETO_USER_KB_PATH;
    else process.env.POTETO_USER_KB_PATH = prevEnv;
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('Anthropic SSE stream returns reasoning, content, usage metrics, and elapsedMs', async () => {
  let seenStreamFlag = false;
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      seenStreamFlag = body.stream === true;
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      const send = (ev, obj) => res.write(`event: ${ev}\ndata: ${JSON.stringify(obj)}\n\n`);
      send('message_start', { type: 'message_start', message: { usage: { input_tokens: 120 } } });
      send('content_block_delta', { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: '先检查结构。' } });
      send('content_block_delta', { type: 'content_block_delta', delta: { type: 'text_delta', text: '{"upgradedPrompt":"目标：Anthropic 真流式。","added":["Anthropic SSE"]}' } });
      send('message_delta', { type: 'message_delta', usage: { output_tokens: 45 } });
      res.end();
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;

  try {
    const res = await fetch(`${baseUrl}/api/transform-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化这个接口',
        llmConfig: { provider: 'anthropic', baseUrl: mockBase, model: 'claude-sonnet-4-20250514', apiKey: 'test-key' },
      }),
    });
    assert.equal(res.status, 200);
    const events = (await res.text())
      .split(/\n\n+/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => ({
        event: ((b.match(/^event:\s*(.+)$/m) || [])[1] || 'message').trim(),
        data: JSON.parse(((b.match(/^data:\s*(.+)$/m) || [])[1] || '{}').trim()),
      }));
    assert.equal(seenStreamFlag, true);
    assert.ok(events.some((e) => e.event === 'reasoning' && /先检查结构/.test(e.data.delta)));
    assert.ok(events.some((e) => e.event === 'content'));
    const done = events.find((e) => e.event === 'done');
    assert.ok(done && done.data.ok);
    assert.equal(done.data.result.metrics.usage.promptTokens, 120);
    assert.equal(done.data.result.metrics.usage.completionTokens, 45);
    assert.equal(done.data.result.metrics.usage.totalTokens, 165);
    assert.ok(done.data.result.metrics.elapsedMs >= 1);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('Gemini SSE stream hits :streamGenerateContent?alt=sse with thoughts and usageMetadata', async () => {
  let seenUrl = '';
  const mock = http.createServer((req, res) => {
    seenUrl = req.url || '';
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
      send({ candidates: [{ content: { parts: [{ thought: true, text: '先评估意图。' }] } }] });
      send({
        candidates: [{ content: { parts: [{ text: '{"upgradedPrompt":"目标：Gemini 真流式。","added":["Gemini SSE"]}' }] } }],
        usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 30, thoughtsTokenCount: 15, totalTokenCount: 125 },
      });
      res.end();
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1beta`;

  try {
    const res = await fetch(`${baseUrl}/api/transform-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化这个接口',
        llmConfig: { provider: 'gemini', baseUrl: mockBase, model: 'gemini-2.5-flash', apiKey: 'test-key' },
      }),
    });
    assert.equal(res.status, 200);
    const events = (await res.text())
      .split(/\n\n+/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => ({
        event: ((b.match(/^event:\s*(.+)$/m) || [])[1] || 'message').trim(),
        data: JSON.parse(((b.match(/^data:\s*(.+)$/m) || [])[1] || '{}').trim()),
      }));
    assert.match(seenUrl, /:streamGenerateContent\?alt=sse/);
    assert.ok(events.some((e) => e.event === 'reasoning' && /先评估意图/.test(e.data.delta)));
    const done = events.find((e) => e.event === 'done');
    assert.ok(done && done.data.ok);
    assert.equal(done.data.result.metrics.usage.totalTokens, 125);
    assert.equal(done.data.result.metrics.usage.reasoningTokens, 15);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('OpenAI SSE stream falls back when stream_options rejected and extracts empty-choices usage chunk', async () => {
  const seenBodies = [];
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      seenBodies.push(body);
      if (body.stream_options) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'stream_options is not supported' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"upgradedPrompt":"目标：兼容回退成功。","added":["usage"]}' } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 90, completion_tokens: 22, total_tokens: 112 } })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const mockBase = `http://127.0.0.1:${mock.address().port}/v1`;

  try {
    const res = await fetch(`${baseUrl}/api/transform-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        rawPrompt: '优化这个接口',
        llmConfig: { provider: 'openai-compatible', baseUrl: mockBase, model: 'compat-model', apiKey: 'test-key' },
      }),
    });
    assert.equal(res.status, 200);
    const events = (await res.text())
      .split(/\n\n+/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => ({
        event: ((b.match(/^event:\s*(.+)$/m) || [])[1] || 'message').trim(),
        data: JSON.parse(((b.match(/^data:\s*(.+)$/m) || [])[1] || '{}').trim()),
      }));
    assert.equal(seenBodies.length, 2);
    assert.ok(seenBodies[0].stream_options);
    assert.equal(seenBodies[1].stream_options, undefined);
    const done = events.find((e) => e.event === 'done');
    assert.ok(done && done.data.ok);
    assert.equal(done.data.result.metrics.usage.totalTokens, 112);
    assert.equal(done.data.result.metrics.usage.promptTokens, 90);
    assert.equal(done.data.result.metrics.usage.completionTokens, 22);
  } finally {
    await new Promise((resolve) => mock.close(resolve));
  }
});

test('POST /api/custom-kb import_bulk merges and deduplicates cleanly', async () => {
  const prevEnv = process.env.POTETO_USER_KB_PATH;
  const tmpFile = path.join(os.tmpdir(), `poteto-bulk-kb-test-${Date.now()}.json`);
  process.env.POTETO_USER_KB_PATH = tmpFile;

  try {
    const first = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'import_bulk',
          item: {
            mode: 'merge',
            customKb: {
              terms: [{ term: 'idempotency key', zh: '幂等键', definition: '确保重试请求最多生效一次' }],
              patterns: [{ title: '灰度回滚清单', pro_prompt_zh: '列出回滚开关与监控阈值。' }],
              bannedZh: ['闭环赋能'],
              bannedEn: ['synergize'],
            },
          },
        }),
      })
    ).json();
    assert.equal(first.ok, true);
    assert.deepEqual(first.importedCounts, { terms: 1, patterns: 1, banned: 2 });

    // Re-importing same items must deduplicate cleanly
    const second = await (
      await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'import_bulk',
          item: {
            mode: 'merge',
            customKb: {
              terms: [{ term: 'IDEMPOTENCY KEY', zh: '幂等键', definition: '重复项' }],
              patterns: [{ title: '灰度回滚清单', pro_prompt_zh: '列出回滚开关与监控阈值。' }],
              bannedZh: ['闭环赋能'],
              bannedEn: ['SYNERGIZE'],
            },
          },
        }),
      })
    ).json();
    assert.equal(second.ok, true);
    assert.deepEqual(second.importedCounts, { terms: 0, patterns: 0, banned: 0 });
    assert.equal(second.stats.customTerms, 1);
    assert.equal(second.stats.customPatterns, 1);
    assert.equal(second.stats.customBanned, 2);
  } finally {
    if (prevEnv === undefined) delete process.env.POTETO_USER_KB_PATH;
    else process.env.POTETO_USER_KB_PATH = prevEnv;
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('LAN read-only guard reports clientAccess on /api/health and blocks non-loopback POST /api/custom-kb', async () => {
  const guardServer = createAppServer({ getLanReadOnlyKb: () => true });
  await new Promise((resolve) => guardServer.listen(0, '127.0.0.1', resolve));
  const guardUrl = `http://127.0.0.1:${guardServer.address().port}`;
  try {
    const health = await (await fetch(`${guardUrl}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.clientAccess.lanReadOnlyKb, true);
    assert.equal(health.clientAccess.isLocal, true);
    assert.equal(health.clientAccess.canEditCustomKb, true);

    // Invoke server request listener directly with simulated non-loopback socket address
    const { Readable } = await import('node:stream');
    const fakeReq = Object.assign(Readable.from([JSON.stringify({ action: 'add_banned', item: { word: 'test', lang: 'zh' } })]), {
      method: 'POST',
      url: '/api/custom-kb',
      headers: { host: '192.168.1.10:3456', 'content-type': 'application/json' },
      socket: { remoteAddress: '192.168.1.25', localPort: 3456 },
    });
    const fakeRes = await new Promise((resolve) => {
      let statusCode = 0;
      let bodyText = '';
      const resObj = {
        writableEnded: false,
        writeHead(code) {
          statusCode = code;
        },
        end(chunk = '') {
          bodyText += String(chunk);
          this.writableEnded = true;
          resolve({ statusCode, body: JSON.parse(bodyText || '{}') });
        },
      };
      guardServer.emit('request', fakeReq, resObj);
    });
    assert.equal(fakeRes.statusCode, 403);
    assert.equal(fakeRes.body.ok, false);
    assert.match(fakeRes.body.error, /只读保护/);
  } finally {
    await new Promise((resolve) => guardServer.close(resolve));
  }
});

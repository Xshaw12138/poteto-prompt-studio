import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnowledge } from '../engine/knowledge-loader.mjs';
import {
  extractTemplateVariables,
  applyTemplateVariables,
  transformOffline,
  refineOffline,
} from '../engine/offline-engine.mjs';
import { createAppServer } from '../server.mjs';
import { handleMcpMessage } from '../mcp-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(APP_ROOT, 'cli.mjs');

function parseSseEvents(raw) {
  const events = [];
  for (const block of raw.split(/\n\n/)) {
    if (!block.trim()) continue;
    const ev = (block.match(/^event:\s*(.+)$/m) || [])[1]?.trim() || 'message';
    const dt = (block.match(/^data:\s*(.+)$/m) || [])[1]?.trim();
    if (!dt) continue;
    events.push({ event: ev, data: JSON.parse(dt) });
  }
  return events;
}

test('extractTemplateVariables and applyTemplateVariables preserve unmatched placeholders', () => {
  const text = 'Review {{module}} written in {{language}} and focus on {{module}} errors ({{missing}}).';
  assert.deepEqual(extractTemplateVariables(text), ['module', 'language', 'missing']);
  assert.equal(
    applyTemplateVariables(text, { module: 'orders', language: 'TypeScript', missing: '' }),
    'Review orders written in TypeScript and focus on orders errors ({{missing}}).'
  );
});

test('transformOffline supports system and agent_rules prompt types and preserves {{variables}}', () => {
  const kb = loadKnowledge(true);
  const raw = 'Optimize {{module}} in {{language}} because it feels a bit slow.';

  const sysZh = transformOffline({ rawPrompt: raw, promptType: 'system', outputLang: 'zh' }, kb);
  assert.equal(sysZh.promptType, 'system');
  assert.match(sysZh.upgradedPrompt, /角色与目标/);
  assert.match(sysZh.upgradedPrompt, /硬护栏与边界/);
  assert.equal(sysZh.clarifyingQuestion, null);
  assert.ok(sysZh.upgradedPrompt.includes('{{module}}'));
  assert.ok(sysZh.upgradedPrompt.includes('{{language}}'));
  assert.deepEqual(sysZh.templateVariables, ['module', 'language']);

  const rulesEn = transformOffline({ rawPrompt: raw, promptType: 'agent_rules', outputLang: 'en' }, kb);
  assert.equal(rulesEn.promptType, 'agent_rules');
  assert.match(rulesEn.upgradedPrompt, /^# Scope/m);
  assert.match(rulesEn.upgradedPrompt, /## Non-Negotiable Invariants/);
  assert.equal(rulesEn.clarifyingQuestion, null);
  assert.ok(rulesEn.upgradedPrompt.includes('{{module}}'));
  assert.ok(rulesEn.upgradedPrompt.includes('{{language}}'));
});

test('refineOffline handles shorter, guardrails, unslop, to_en, to_system, and custom instructions', () => {
  const kb = loadKnowledge(true);
  const base = transformOffline(
    { rawPrompt: 'Review {{service}} for latency and bugs.', promptType: 'user', outputLang: 'zh' },
    kb
  );

  const shorter = refineOffline(
    { currentPrompt: base.upgradedPrompt, rawPrompt: 'Review {{service}}', presetAction: 'shorter' },
    kb
  );
  assert.ok(shorter.upgradedPrompt.includes('{{service}}'));
  assert.ok(shorter.upgradedPrompt.length <= base.upgradedPrompt.length);

  const guarded = refineOffline(
    { currentPrompt: 'Optimize {{service}}.', rawPrompt: 'Optimize {{service}}.', presetAction: 'guardrails', outputLang: 'zh' },
    kb
  );
  assert.match(guarded.upgradedPrompt, /硬护栏/);
  assert.ok(guarded.upgradedPrompt.includes('{{service}}'));

  const unslopped = refineOffline(
    {
      currentPrompt: 'Great question! We must leverage this crucial {{service}} — really!',
      rawPrompt: '{{service}}',
      presetAction: 'unslop',
    },
    kb
  );
  assert.ok(unslopped.lint.after.score >= unslopped.lint.before.score);
  assert.ok(unslopped.upgradedPrompt.includes('{{service}}'));

  const asEn = refineOffline(
    { currentPrompt: base.upgradedPrompt, rawPrompt: 'Optimize {{service}}', presetAction: 'to_en' },
    kb
  );
  assert.ok(asEn.upgradedPrompt.includes('{{service}}'));
  assert.match(asEn.upgradedPrompt, /Goal|Role|Scope/i);

  const asSys = refineOffline(
    { currentPrompt: base.upgradedPrompt, rawPrompt: 'Optimize {{service}}', presetAction: 'to_system', outputLang: 'en' },
    kb
  );
  assert.equal(asSys.promptType, 'system');
  assert.match(asSys.upgradedPrompt, /Role & Objective/);

  const custom = refineOffline(
    { currentPrompt: base.upgradedPrompt, rawPrompt: 'Optimize {{service}}', instruction: '必须输出 SQL 执行计划' },
    kb
  );
  assert.match(custom.upgradedPrompt, /必须输出 SQL 执行计划/);
  assert.ok(custom.upgradedPrompt.includes('{{service}}'));
});

test('POST /api/refine, /api/refine-stream, /api/arena, and /api/arena-stream work with mock SSE LLM', async () => {
  const mockGateway = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const userText = body.messages?.find((m) => m.role === 'user')?.content || '';
      const sysText = body.messages?.find((m) => m.role === 'system')?.content || '';
      const isJsonRefine = /surgical prompt editor/i.test(sysText);
      const isSideB = /Hard Guardrails|硬护栏|baseline|empirical|实证/i.test(`${sysText}\n${userText}`);

      const replyText = isJsonRefine
        ? JSON.stringify({
            upgradedPrompt: 'Role & Objective: Audit {{module}} with baseline first and read-only tests.',
            upgradedPromptEn: 'Role & Objective: Audit {{module}} with baseline first and read-only tests.',
            added: ['Tightened constraints'],
            removed: ['Removed filler'],
            injectedTerms: ['baseline'],
            clarifyingQuestion: null,
          })
        : isSideB
          ? 'Baseline first: run the existing test suite, record p99 latency, and isolate the root cause.'
          : 'Great question! We should delve into this crucial paradigm shift — let us leverage synergy!';

      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      res.write(
        `data: ${JSON.stringify({
          choices: [{ delta: { content: replyText }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 18, completion_tokens: 24, total_tokens: 42 },
        })}\n\n`
      );
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });

  await new Promise((r) => mockGateway.listen(0, '127.0.0.1', r));
  const gwPort = mockGateway.address().port;

  const appServer = createAppServer();
  await new Promise((r) => appServer.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${appServer.address().port}`;
  const llmConfig = {
    provider: 'openai-compatible',
    baseUrl: `http://127.0.0.1:${gwPort}/v1`,
    model: 'mock-arena-model',
    apiKey: 'mock-key',
    temperature: 0.2,
  };

  try {
    // 1. Offline refine endpoint
    const offRes = await fetch(`${baseUrl}/api/refine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'offline',
        currentPrompt: 'Optimize {{module}}.',
        rawPrompt: 'Optimize {{module}}.',
        presetAction: 'guardrails',
      }),
    });
    const offData = await offRes.json();
    assert.equal(offRes.status, 200);
    assert.equal(offData.ok, true);
    assert.ok(offData.result.upgradedPrompt.includes('{{module}}'));

    // 2. LLM refine SSE stream endpoint
    const refStreamRes = await fetch(`${baseUrl}/api/refine-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'llm',
        currentPrompt: 'Optimize {{module}}.',
        rawPrompt: 'Optimize {{module}}.',
        instruction: 'Make it stricter',
        promptType: 'system',
        outputLang: 'en',
        llmConfig,
      }),
    });
    const refEvents = parseSseEvents(await refStreamRes.text());
    const refDone = refEvents.find((e) => e.event === 'done');
    assert.ok(refDone?.data?.ok);
    assert.match(refDone.data.result.upgradedPrompt, /\{\{module\}\}/);

    // 3. Parallel A/B Arena SSE endpoint
    const arenaRes = await fetch(`${baseUrl}/api/arena-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        promptA: 'Make this faster.',
        promptB: 'Baseline first, hard guardrails, be empirical.',
        promptType: 'user',
        llmConfig,
      }),
    });
    const arenaEvents = parseSseEvents(await arenaRes.text());
    const sideDoneA = arenaEvents.find((e) => e.event === 'side_done' && e.data.side === 'a');
    const sideDoneB = arenaEvents.find((e) => e.event === 'side_done' && e.data.side === 'b');
    const doneEvent = arenaEvents.find((e) => e.event === 'done');
    assert.ok(sideDoneA && sideDoneB && doneEvent);
    assert.ok(sideDoneB.data.lint.score > sideDoneA.data.lint.score, 'Expected clean Side B reply to outscore sloppy Side A reply');
    assert.equal(sideDoneB.data.metrics.usage.totalTokens, 42);
  } finally {
    await new Promise((r) => appServer.close(r));
    await new Promise((r) => mockGateway.close(r));
  }
});

test('CLI --type system and MCP promptType agent_rules work cleanly', () => {
  const cliOut = execFileSync(
    process.execPath,
    [CLI_PATH, 'upgrade', '--type', 'system', '--lang', 'en', '--json', 'Audit {{service}} latency'],
    { encoding: 'utf8' }
  );
  const cliJson = JSON.parse(cliOut);
  assert.equal(cliJson.promptType, 'system');
  assert.match(cliJson.upgradedPrompt, /Role & Objective/);
  assert.ok(cliJson.upgradedPrompt.includes('{{service}}'));

  const mcpResp = handleMcpMessage(
    {
      jsonrpc: '2.0',
      id: 42,
      method: 'tools/call',
      params: {
        name: 'upgrade_prompt',
        arguments: { rawPrompt: 'Enforce lint on {{repo}}', promptType: 'agent_rules', outputLang: 'en' },
      },
    },
    loadKnowledge()
  );
  assert.equal(mcpResp.result.structuredContent.promptType, 'agent_rules');
  assert.match(mcpResp.result.structuredContent.upgradedPrompt, /# Scope/);
  assert.ok(mcpResp.result.structuredContent.upgradedPrompt.includes('{{repo}}'));
});

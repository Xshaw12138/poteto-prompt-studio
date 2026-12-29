#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadKnowledge } from './engine/knowledge-loader.mjs';
import { diagnosePrompt, transformOffline } from './engine/offline-engine.mjs';
import { lintAntiSlop, autoCleanSlop } from './engine/anti-slop-linter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    return String(pkg.version || '1.0.0');
  } catch {
    return '1.0.0';
  }
})();

export const MCP_TOOLS = [
  {
    name: 'upgrade_prompt',
    description:
      'Diagnose and upgrade a raw, vague, timid, or bloated prompt using the offline Poteto Prompt Studio rule engine. Returns upgraded prompt, 5-dimension before/after scores, anti-slop lint report, applied operators, and an optional clarifying question.',
    inputSchema: {
      type: 'object',
      properties: {
        rawPrompt: { type: 'string', description: 'The raw draft prompt to diagnose and upgrade.' },
        outputLang: {
          type: 'string',
          enum: ['zh', 'en', 'bilingual'],
          description: 'Output language for the upgraded prompt (default: en for English input or zh for Chinese input; explicit zh/en/bilingual recommended).',
        },
        promptType: {
          type: 'string',
          enum: ['user', 'system', 'agent_rules'],
          description: 'Target prompt format: user task prompt (default), reusable system prompt, or concise AGENTS.md/SKILL.md rules.',
        },
        style: {
          type: 'string',
          enum: ['standard', 'concise', 'strict'],
          description: 'Rewrite density/strictness preset.',
        },
        domain: {
          type: 'string',
          enum: ['auto', 'coding', 'debugging', 'architecture', 'design_ux', 'research', 'writing', 'automation'],
          description: 'Optional domain override.',
        },
        trm: {
          type: 'string',
          enum: ['auto', 'low', 'medium', 'high'],
          description: 'Optional Task/Tool Readiness level override.',
        },
        extraContext: { type: 'string', description: 'Optional project context or hard constraints.' },
        selectedOperators: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional explicit operator IDs to force instead of automatic routing.',
        },
      },
      required: ['rawPrompt'],
    },
  },
  {
    name: 'diagnose_prompt',
    description:
      'Classify symptoms, domain, TRM level, safety brakes, and recommended transformation operators for a draft prompt without rewriting it.',
    inputSchema: {
      type: 'object',
      properties: {
        rawPrompt: { type: 'string', description: 'Draft prompt to analyze.' },
        domain: {
          type: 'string',
          enum: ['auto', 'coding', 'debugging', 'architecture', 'design_ux', 'research', 'writing', 'automation'],
        },
        trm: {
          type: 'string',
          enum: ['auto', 'low', 'medium', 'high'],
        },
      },
      required: ['rawPrompt'],
    },
  },
  {
    name: 'lint_anti_slop',
    description:
      'Scan English or Chinese text for AI-slop phrasing, buzzwords, em-dash overuse, emojis, and filler openers. Optionally apply deterministic mechanical cleanup.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text to lint (prompt, PR description, docs, tweet, email).' },
        clean: { type: 'boolean', description: 'When true, also return mechanically cleaned text and applied fixes.' },
      },
      required: ['text'],
    },
  },
  {
    name: 'search_knowledge_base',
    description:
      'Search Poteto Prompt Studio structured knowledge base (bilingual patterns, domain vocabulary, engineering principles, and prompt transformation operators).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword to search (case-insensitive).' },
        section: {
          type: 'string',
          enum: ['all', 'patterns', 'vocabulary', 'principles', 'operators'],
          description: 'Limit search to one section (default: all).',
        },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum matches to return (default: 10).' },
      },
      required: ['query'],
    },
  },
];

function guessLang(text) {
  return /[\u4e00-\u9fff]/.test(String(text || '')) ? 'zh' : 'en';
}

function searchKnowledge(kb, query, section = 'all', limit = 10) {
  const needle = String(query || '').trim().toLowerCase();
  const cap = Math.max(1, Math.min(50, Number(limit) || 10));
  const results = [];
  const pushIfMatch = (type, item, haystack) => {
    if (results.length >= cap) return;
    if (!needle || haystack.toLowerCase().includes(needle)) {
      results.push({ type, item });
    }
  };

  if (section === 'all' || section === 'patterns') {
    for (const p of kb.patterns || []) {
      pushIfMatch('pattern', p, `${p.id} ${p.title} ${p.category} ${p.raw_prompt_example} ${p.pro_prompt_zh} ${p.pro_prompt_en}`);
    }
  }
  if (section === 'all' || section === 'vocabulary') {
    for (const v of kb.vocabulary || []) {
      pushIfMatch('vocabulary', v, `${v.term} ${v.zh} ${v.domain} ${v.definition} ${v.prompt_effect} ${v.usage_example}`);
    }
  }
  if (section === 'all' || section === 'principles') {
    for (const p of kb.principles?.pstack_principles || []) {
      pushIfMatch('principle', p, `${p.title} ${p.zh} ${p.rule} ${p.group}`);
    }
    for (const r of kb.principles?.lauren_poteto_rules || []) {
      pushIfMatch('rule', r, `${r.title} ${r.summary}`);
    }
  }
  if (section === 'all' || section === 'operators') {
    for (const o of kb.operators || []) {
      pushIfMatch('operator', o, `${o.id} ${o.name_zh} ${o.name_en} ${(o.add || []).join(' ')} ${(o.remove || []).join(' ')}`);
    }
  }
  return results;
}

function toolResult(structuredContent, text) {
  return {
    content: [{ type: 'text', text: text ?? JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

function toolError(message) {
  return {
    isError: true,
    content: [{ type: 'text', text: String(message || 'Tool execution error') }],
  };
}

export function handleMcpMessage(msg, kb = loadKnowledge()) {
  if (!msg || typeof msg !== 'object') {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
  const method = String(msg.method || '');

  // Notifications have no id and must never produce a response.
  if (!hasId) {
    return null;
  }

  const reply = (result) => ({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id: msg.id, error: { code, message } });

  if (method === 'initialize') {
    return reply({
      protocolVersion: String(msg.params?.protocolVersion || '2024-11-05'),
      capabilities: { tools: {} },
      serverInfo: {
        name: 'poteto-prompt-studio',
        version: APP_VERSION,
      },
    });
  }

  if (method === 'ping') {
    return reply({});
  }

  if (method === 'tools/list') {
    return reply({ tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const name = String(msg.params?.name || '');
    const args = msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {};

    try {
      if (name === 'upgrade_prompt') {
        const rawPrompt = String(args.rawPrompt || '').trim();
        if (!rawPrompt) return reply(toolError('rawPrompt is required'));
        const outputLang = ['zh', 'en', 'bilingual'].includes(args.outputLang) ? args.outputLang : guessLang(rawPrompt);
        const result = transformOffline(
          {
            rawPrompt,
            outputLang,
            promptType: args.promptType || 'user',
            style: args.style || 'standard',
            domain: args.domain || 'auto',
            trm: args.trm || 'auto',
            extraContext: args.extraContext || '',
            selectedOperators: Array.isArray(args.selectedOperators) ? args.selectedOperators : null,
          },
          kb
        );
        return reply(toolResult(result, result.upgradedPrompt));
      }

      if (name === 'diagnose_prompt') {
        const rawPrompt = String(args.rawPrompt || '').trim();
        if (!rawPrompt) return reply(toolError('rawPrompt is required'));
        const diag = diagnosePrompt(
          rawPrompt,
          {
            domain: args.domain || 'auto',
            trm: args.trm || 'auto',
          },
          kb
        );
        return reply(toolResult(diag));
      }

      if (name === 'lint_anti_slop') {
        const text = String(args.text || '');
        if (!text.trim()) return reply(toolError('text is required'));
        const report = args.clean ? autoCleanSlop(text, kb.antiSlop) : { beforeLint: lintAntiSlop(text, kb.antiSlop) };
        return reply(toolResult(report));
      }

      if (name === 'search_knowledge_base') {
        const query = String(args.query || '');
        if (!query.trim()) return reply(toolError('query is required'));
        const matches = searchKnowledge(kb, query, args.section || 'all', args.limit || 10);
        return reply(toolResult({ query, count: matches.length, matches }));
      }

      return fail(-32601, `Unknown tool: ${name}`);
    } catch (err) {
      return reply(toolError(err?.message || String(err)));
    }
  }

  return fail(-32601, `Method not found: ${method}`);
}

export function runMcpServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`
      );
      return;
    }
    const response = handleMcpMessage(parsed, loadKnowledge());
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runMcpServer();
}

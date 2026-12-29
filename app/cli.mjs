#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnowledge } from './engine/knowledge-loader.mjs';
import { transformOffline } from './engine/offline-engine.mjs';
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

function printHelp() {
  process.stdout.write(`Poteto Prompt Studio CLI v${APP_VERSION}

Usage:
  poteto-prompt upgrade [prompt...] [options]   Diagnose and upgrade a prompt offline
  poteto-prompt lint [text...] [options]        Check or clean AI-slop phrasing
  poteto-prompt serve [options]                 Start the local Web UI & HTTP/SSE server
  poteto-prompt mcp                             Run stdio JSON-RPC MCP server
  poteto-prompt --version                       Print version
  poteto-prompt --help                          Show this help

Upgrade options:
  --lang <zh|en|bilingual>     Output language (auto-detected if omitted)
  --type <user|system|agent_rules>  Prompt format type (default: user)
  --style <standard|concise|strict>
  --domain <auto|coding|debugging|architecture|design_ux|research|writing|automation>
  --trm <auto|low|medium|high>
  --extra "<context>"          Extra project context or constraints
  --json                       Print full JSON output to stdout

Lint options:
  --clean                      Output mechanically cleaned text
  --fail-on-error              Exit with code 1 when errorCount > 0
  --json                       Print full JSON output to stdout

Serve options:
  --host <ip>                  Bind address (default: 0.0.0.0)
  --port <port>                Port number (default: 3456)
  --lan-readonly               Disallow remote LAN edits to custom KB
`);
}

function parseFlags(argv) {
  const positionals = [];
  const flags = {};
  const boolFlags = new Set(['json', 'clean', 'fail-on-error', 'lan-readonly', 'help', 'version']);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') {
      flags.help = true;
    } else if (a === '-v') {
      flags.version = true;
    } else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        if (boolFlags.has(key)) {
          flags[key] = true;
        } else if (i + 1 < argv.length) {
          flags[key] = argv[++i];
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(a);
    }
  }

  return { positionals, flags };
}

async function readStdinIfPiped() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function guessLang(text) {
  return /[\u4e00-\u9fff]/.test(String(text || '')) ? 'zh' : 'en';
}

async function main() {
  const args = process.argv.slice(2);
  const first = args[0];

  if (!first || first === 'help' || first === '--help' || first === '-h') {
    printHelp();
    return;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    process.stdout.write(`${APP_VERSION}\n`);
    return;
  }

  const command = first;
  const { positionals, flags } = parseFlags(args.slice(1));

  if (flags.help) {
    printHelp();
    return;
  }

  if (command === 'mcp') {
    const { runMcpServer } = await import('./mcp-server.mjs');
    runMcpServer();
    return;
  }

  if (command === 'serve') {
    const { createAppServer, listenWithFallback, getLanUrls } = await import('./server.mjs');
    const host = String(flags.host || process.env.HOST || '0.0.0.0');
    const port = Number(flags.port || process.env.PORT || 3456);
    const lanReadOnlyKb = Boolean(
      flags['lan-readonly'] || process.env.POTETO_LAN_READONLY_KB === '1' || process.env.POTETO_LAN_READONLY_KB === 'true'
    );
    const kb = loadKnowledge();
    const server = createAppServer({
      getBindHost: () => host,
      getLanReadOnlyKb: () => lanReadOnlyKb,
    });
    const actualPort = await listenWithFallback(server, port, host);
    console.log(`Poteto Prompt Studio running:`);
    console.log(`  Local:   http://127.0.0.1:${actualPort}`);
    for (const l of getLanUrls(actualPort)) {
      if (!l.isVirtual) console.log(`  LAN:     ${l.url}  (${l.name})`);
    }
    console.log(`  Bind:    ${host}:${actualPort}${lanReadOnlyKb ? ' (LAN read-only KB)' : ''}`);
    console.log(`  Loaded:  ${kb.stats.operators} operators, ${kb.stats.patterns} patterns, ${kb.stats.vocabulary} terms`);
    return;
  }

  if (command === 'upgrade') {
    const rawPrompt = (positionals.join(' ').trim() || (await readStdinIfPiped())).trim();
    if (!rawPrompt) {
      process.stderr.write('Error: provide a prompt argument or pipe text via stdin.\n');
      process.exitCode = 1;
      return;
    }
    const kb = loadKnowledge();
    const outputLang = ['zh', 'en', 'bilingual'].includes(flags.lang) ? flags.lang : guessLang(rawPrompt);
    const result = transformOffline(
      {
        rawPrompt,
        outputLang,
        promptType: flags.type || 'user',
        style: flags.style || 'standard',
        domain: flags.domain || 'auto',
        trm: flags.trm || 'auto',
        extraContext: flags.extra || '',
      },
      kb
    );
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(`${result.upgradedPrompt}\n`);
      const syms = result.diagnosis.symptoms.map((s) => s.id).join(', ');
      process.stderr.write(
        `[poteto-prompt] score ${result.scores.before.total} -> ${result.scores.after.total} | symptoms: ${syms} | elapsed: ${result.metrics?.elapsedMs ?? 0}ms\n`
      );
    }
    return;
  }

  if (command === 'lint') {
    const text = (positionals.join(' ') || (await readStdinIfPiped())).trim();
    if (!text) {
      process.stderr.write('Error: provide text argument or pipe text via stdin.\n');
      process.exitCode = 1;
      return;
    }
    const kb = loadKnowledge();
    const report = flags.clean ? autoCleanSlop(text, kb.antiSlop) : { beforeLint: lintAntiSlop(text, kb.antiSlop) };
    const lintData = flags.clean ? report.afterLint : report.beforeLint;

    if (flags.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else if (flags.clean) {
      process.stdout.write(`${report.cleanedText}\n`);
      process.stderr.write(
        `[poteto-prompt] cleaned ${report.appliedFixes.length} issue(s) | score ${report.beforeLint.score} -> ${report.afterLint.score}\n`
      );
    } else {
      process.stdout.write(
        `score=${lintData.score}/100 errors=${lintData.errorCount} warnings=${lintData.warnCount} chars=${lintData.stats.chars}\n`
      );
      for (const issue of lintData.issues) {
        process.stdout.write(`  [${issue.severity}] ${JSON.stringify(issue.match)} - ${issue.message}\n`);
      }
    }

    if (flags['fail-on-error'] && lintData.errorCount > 0) {
      process.exitCode = 1;
    }
    return;
  }

  process.stderr.write(`Unknown command: ${command}\nRun "poteto-prompt --help" for usage.\n`);
  process.exitCode = 1;
}

main().catch((err) => {
  process.stderr.write(`Error: ${err?.message || err}\n`);
  process.exitCode = 1;
});

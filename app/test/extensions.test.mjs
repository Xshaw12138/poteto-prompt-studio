import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSemver, checkLatestRelease } from '../engine/update-checker.mjs';
import { createAppServer } from '../server.mjs';
import { handleMcpMessage } from '../mcp-server.mjs';
import { loadKnowledge } from '../engine/knowledge-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const CLI_PATH = path.join(APP_ROOT, 'cli.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('compareSemver handles versions and prereleases accurately', () => {
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
  assert.equal(compareSemver('v1.2.0', '1.1.9'), 1);
  assert.equal(compareSemver('1.0.0', '1.0.1'), -1);
  assert.equal(compareSemver('1.1.0-alpha.1', '1.1.0'), -1);
  assert.equal(compareSemver('2.0.0', 'v1.9.9'), 1);
});

test('checkLatestRelease detects newer, equal, and error responses', async () => {
  const newer = await checkLatestRelease('1.0.0', {
    fetchImpl: async () =>
      new Response(JSON.stringify({ tag_name: 'v1.2.0', html_url: 'https://github.com/test/r/v1.2.0', name: 'v1.2.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(newer.ok, true);
  assert.equal(newer.hasUpdate, true);
  assert.equal(newer.latestVersion, '1.2.0');

  const same = await checkLatestRelease('1.0.0', {
    fetchImpl: async () =>
      new Response(JSON.stringify({ tag_name: 'v1.0.0', html_url: 'https://github.com/test/r/v1.0.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(same.ok, true);
  assert.equal(same.hasUpdate, false);

  const err = await checkLatestRelease('1.0.0', {
    fetchImpl: async () => new Response('Rate limited', { status: 403 }),
  });
  assert.equal(err.ok, false);
  assert.match(err.error, /403/);
});

test('GET /api/presets returns 3 preset packs that merge cleanly into /api/custom-kb', async () => {
  const tmpDir = makeTempDir('poteto-presets-test-');
  const prevUserKb = process.env.POTETO_USER_KB_PATH;
  process.env.POTETO_USER_KB_PATH = path.join(tmpDir, 'user-kb.json');

  const server = createAppServer({ getLanReadOnlyKb: () => false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${baseUrl}/api/presets`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.presets.length, 3);
    const ids = data.presets.map((p) => p.id).sort();
    assert.deepEqual(ids, ['backend-perf-reliability', 'frontend-ui-design', 'technical-writing-unslop']);

    for (const pack of data.presets) {
      const impRes = await fetch(`${baseUrl}/api/custom-kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import_bulk', item: { mode: 'merge', customKb: pack.customKb } }),
      });
      assert.equal(impRes.status, 200);
      const impData = await impRes.json();
      assert.equal(impData.ok, true);
      assert.ok(impData.importedCounts.terms > 0);
      assert.ok(impData.importedCounts.patterns > 0);
      assert.ok(impData.importedCounts.banned > 0);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (prevUserKb === undefined) delete process.env.POTETO_USER_KB_PATH;
    else process.env.POTETO_USER_KB_PATH = prevUserKb;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CLI supports --version, upgrade --json, piped stdin, and lint --clean/--fail-on-error', async () => {
  const expectedVersion = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8')).version;
  const versionOut = execFileSync(process.execPath, [CLI_PATH, '--version'], { encoding: 'utf8' }).trim();
  assert.equal(versionOut, expectedVersion);

  const upgJson = execFileSync(process.execPath, [CLI_PATH, 'upgrade', '--lang', 'en', '--json', 'Make this dashboard feel smoother'], {
    encoding: 'utf8',
  });
  const parsed = JSON.parse(upgJson);
  assert.ok(parsed.upgradedPrompt.length > 20);
  assert.ok(parsed.scores.after.total >= parsed.scores.before.total);

  const pipedOut = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI_PATH, 'upgrade', '--lang', 'en', '--json'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`exit ${code}`));
      else resolve(stdout);
    });
    child.stdin.write('Fix this slow endpoint with minimal changes');
    child.stdin.end();
  });
  assert.ok(JSON.parse(pipedOut).upgradedPrompt.length > 20);

  const cleanOut = execFileSync(process.execPath, [CLI_PATH, 'lint', '--clean', '--json', 'Great question! We must leverage this crucial tool — really!'], {
    encoding: 'utf8',
  });
  const cleanParsed = JSON.parse(cleanOut);
  assert.ok(cleanParsed.appliedFixes.length > 0);
  assert.ok(cleanParsed.afterLint.score >= cleanParsed.beforeLint.score);

  const failExit = await new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI_PATH, 'lint', '--fail-on-error', '写提示词不仅是发号施令，而且是底层逻辑——太强了🚀'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.on('close', resolve);
  });
  assert.equal(failExit, 1);
});

test('MCP stdio server handles initialize, tools/list, and all 4 tools without stdout noise', async () => {
  const kb = loadKnowledge();
  assert.equal(handleMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, kb), null);
  const bad = handleMcpMessage({ jsonrpc: '2.0', id: 9, method: 'unknown/method' }, kb);
  assert.equal(bad.error.code, -32601);

  const child = spawn(process.execPath, [CLI_PATH, 'mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const responses = [];
  let stderr = '';
  let buffer = '';

  child.stderr.on('data', (d) => (stderr += d.toString()));
  child.stdout.on('data', (d) => {
    buffer += d.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (line.trim()) responses.push(JSON.parse(line));
    }
  });

  const send = (obj) => child.stdin.write(`${JSON.stringify(obj)}\n`);
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'upgrade_prompt', arguments: { rawPrompt: 'Make this export endpoint a bit faster', outputLang: 'en' } } });
  send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'diagnose_prompt', arguments: { rawPrompt: 'Going to bed now, migrate everything for 4 hours' } } });
  send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'lint_anti_slop', arguments: { text: 'Let us delve into this crucial paradigm shift — awesome!', clean: true } } });
  send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'search_knowledge_base', arguments: { query: 'baseline', section: 'all', limit: 5 } } });
  child.stdin.end();

  await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`MCP exited ${code}: ${stderr}`))));
  });

  assert.equal(stderr, '');
  assert.equal(responses.length, 6);
  const byId = new Map(responses.map((r) => [r.id, r]));
  assert.equal(byId.get(1).result.serverInfo.name, 'poteto-prompt-studio');
  assert.equal(byId.get(2).result.tools.length, 4);
  assert.ok(byId.get(3).result.structuredContent.upgradedPrompt.length > 20);
  assert.ok(byId.get(4).result.structuredContent.symptoms.length > 0);
  assert.ok(byId.get(5).result.structuredContent.cleanedText);
  assert.ok(byId.get(6).result.structuredContent.count > 0);
});

test('build-pages.mjs produces self-contained subpath-safe static demo bundle', () => {
  const outDir = makeTempDir('poteto-pages-test-');
  try {
    execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'build-pages.mjs'), outDir], { encoding: 'utf8' });
    for (const rel of ['index.html', 'demo-entry.js', '.nojekyll', 'data/bundle.json', 'engine/offline-engine.mjs', 'engine/anti-slop-linter.mjs', 'engine/update-checker.mjs']) {
      assert.ok(fs.existsSync(path.join(outDir, rel)), `Missing ${rel}`);
    }
    const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
    assert.ok(!html.includes('href="/styles.css"'), 'index.html must use relative ./styles.css');
    assert.ok(!html.includes('src="/js/app.js"'), 'index.html must rewrite app.js to ./demo-entry.js');
    assert.ok(html.includes('src="./demo-entry.js"'));
    const bundle = JSON.parse(fs.readFileSync(path.join(outDir, 'data', 'bundle.json'), 'utf8'));
    assert.equal(bundle.presets.length, 3);
    assert.equal(bundle.operators.length, 14);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

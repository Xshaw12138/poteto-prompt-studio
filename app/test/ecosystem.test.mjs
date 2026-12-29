import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createAppServer } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');

function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${filePath} must be PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('ACCESS_PASSWORD auth is transparent when unset', async () => {
  const server = createAppServer({ getAccessPassword: () => '' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const statusRes = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(statusRes.status, 200);
    assert.deepEqual(await statusRes.json(), { ok: true, authRequired: false, authenticated: true });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.authRequired, false);
    assert.ok(health.knowledgeStats);

    const kbRes = await fetch(`${baseUrl}/api/knowledge`);
    assert.equal(kbRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('ACCESS_PASSWORD protects /api/* with timing-safe login cookie, Bearer token, and minimal /api/health', async () => {
  const secretPw = 'poteto-test-secret-2026';
  const server = createAppServer({ getAccessPassword: () => secretPw });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // 1. Auth status reports locked
    const st1 = await (await fetch(`${baseUrl}/api/auth/status`)).json();
    assert.deepEqual(st1, { ok: true, authRequired: true, authenticated: false });

    // 2. /api/health returns minimal payload (does not leak LAN URLs or KB stats)
    const healthLocked = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(healthLocked.ok, true);
    assert.equal(healthLocked.authRequired, true);
    assert.equal(healthLocked.authenticated, false);
    assert.equal(healthLocked.lanUrls, undefined);
    assert.equal(healthLocked.knowledgeStats, undefined);

    // 3. Static HTML still serves so the browser can render the login gate
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /id="auth-modal"/);

    // 4. Protected endpoints return 401
    for (const [method, route, body] of [
      ['GET', '/api/knowledge', null],
      ['GET', '/api/presets', null],
      ['POST', '/api/transform', { rawPrompt: 'Make this faster' }],
    ]) {
      const r = await fetch(`${baseUrl}${route}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, 401, `${method} ${route} should be 401`);
    }

    // 5. Wrong password rejected with 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    // 6. Bearer token works for programmatic/extension calls
    const bearerRes = await fetch(`${baseUrl}/api/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secretPw}` },
      body: JSON.stringify({ rawPrompt: 'Make this endpoint faster', outputLang: 'en' }),
    });
    assert.equal(bearerRes.status, 200);
    assert.equal((await bearerRes.json()).ok, true);

    // 7. Cookie login unlocks session
    const okLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: secretPw }),
    });
    assert.equal(okLogin.status, 200);
    const setCookie = okLogin.headers.get('set-cookie') || '';
    assert.match(setCookie, /poteto_auth=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const cookieHeader = setCookie.split(';')[0];

    const st2 = await (await fetch(`${baseUrl}/api/auth/status`, { headers: { Cookie: cookieHeader } })).json();
    assert.deepEqual(st2, { ok: true, authRequired: true, authenticated: true });

    const kbRes = await fetch(`${baseUrl}/api/knowledge`, { headers: { Cookie: cookieHeader } });
    assert.equal(kbRes.status, 200);

    const healthUnlocked = await (await fetch(`${baseUrl}/api/health`, { headers: { Cookie: cookieHeader } })).json();
    assert.equal(healthUnlocked.authenticated, true);
    assert.ok(healthUnlocked.knowledgeStats);

    // 8. Logout clears cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieHeader } });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Chrome/Edge MV3 extension is valid, synced, and executes offline upgrade', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'));
  const extDir = path.join(REPO_ROOT, 'extension');
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.background?.type, 'module');

  for (const rel of ['background.js', 'content.js', 'popup.html', 'popup.css', 'popup.js', 'data/kb.json', 'engine/offline-engine.mjs', 'engine/anti-slop-linter.mjs']) {
    assert.ok(fs.existsSync(path.join(extDir, rel)), `Missing extension/${rel}`);
  }

  for (const sz of [16, 32, 48, 128]) {
    const dim = readPngSize(path.join(extDir, 'icons', `icon-${sz}.png`));
    assert.deepEqual(dim, { width: sz, height: sz });
  }

  const extEngine = await import(pathToFileURL(path.join(extDir, 'engine', 'offline-engine.mjs')).href);
  const extKb = JSON.parse(fs.readFileSync(path.join(extDir, 'data', 'kb.json'), 'utf8'));
  const out = extEngine.transformOffline({ rawPrompt: '让这个仪表盘更丝滑高级', outputLang: 'zh' }, extKb);
  assert.ok(out.upgradedPrompt.length > 30);
  assert.ok(out.scores.after.total >= out.scores.before.total);
});

test('Official Agent Skill package and Docker files are present and well-formed', () => {
  const skillPath = path.join(REPO_ROOT, 'skills', 'poteto-prompt-studio', 'SKILL.md');
  const matrixPath = path.join(REPO_ROOT, 'skills', 'poteto-prompt-studio', 'references', 'quick-matrix.md');
  assert.ok(fs.existsSync(skillPath));
  assert.ok(fs.existsSync(matrixPath));
  const skill = fs.readFileSync(skillPath, 'utf8');
  assert.match(skill, /^---\r?\nname:\s*poteto-prompt-studio\r?\ndescription:\s*.+\r?\n---/);

  const dockerfile = fs.readFileSync(path.join(REPO_ROOT, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /FROM\s+node:22-alpine/);
  assert.match(dockerfile, /USER\s+node/);
  assert.match(dockerfile, /HEALTHCHECK/);
  assert.match(dockerfile, /EXPOSE\s+3456/);

  const dockerignore = fs.readFileSync(path.join(REPO_ROOT, '.dockerignore'), 'utf8');
  assert.match(dockerignore, /desktop/);
  assert.match(dockerignore, /app\/data/);

  const compose = fs.readFileSync(path.join(REPO_ROOT, 'docker-compose.yml'), 'utf8');
  assert.match(compose, /3456:3456/);
  assert.match(compose, /ACCESS_PASSWORD/);
});

test('Desktop PNG icon is 512x512 for macOS/Linux electron-builder compatibility', () => {
  const dim = readPngSize(path.join(REPO_ROOT, 'desktop', 'assets', 'icon.png'));
  assert.deepEqual(dim, { width: 512, height: 512 });
});

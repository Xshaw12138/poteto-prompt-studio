import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKnowledge, loadUserKnowledge, mutateUserKnowledge, resolveKbPaths } from './engine/knowledge-loader.mjs';
import { lintAntiSlop, autoCleanSlop } from './engine/anti-slop-linter.mjs';
import { transformOffline, refineOffline } from './engine/offline-engine.mjs';
import {
  transformWithLLM,
  transformWithLLMStream,
  refineWithLLM,
  refineWithLLMStream,
  runArenaCompare,
  runArenaCompareStream,
  testLLMConnection,
  listLLMModels,
} from './engine/llm-engine.mjs';
import { checkLatestRelease, REPO_URL, RELEASES_URL, ISSUES_URL, DEMO_URL } from './engine/update-checker.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_PRESETS_DIR = path.resolve(__dirname, '../docs/presets');
const MAX_BODY_BYTES = 1024 * 1024;
const HOST = process.env.HOST || '0.0.0.0';
const BASE_PORT = Number(process.env.PORT || 3456);
const APP_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    return String(pkg.version || '1.0.0');
  } catch {
    return '1.0.0';
  }
})();

export function resolvePresetsDir() {
  return process.env.POTETO_PRESETS_DIR ? path.resolve(process.env.POTETO_PRESETS_DIR) : DEFAULT_PRESETS_DIR;
}

export function loadPresetPacks() {
  const dir = resolvePresetsDir();
  if (!fs.existsSync(dir)) return [];
  const packs = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (parsed && parsed.schema === 'poteto_kb_preset_v1' && parsed.customKb) {
        packs.push({ ...parsed, file });
      }
    } catch {
      // Skip malformed preset JSON
    }
  }
  return packs;
}

function isLoopbackRequest(req) {
  const addr = String(req?.socket?.remoteAddress || '');
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

const VIRTUAL_IFACE_RE = /vmware|vmnet|virtualbox|vbox|vethernet|hyper-v|docker|wsl|meta|clash|tun|tap|zerotier|tailscale/i;

export function getLanUrls(port) {
  const nets = os.networkInterfaces();
  const entries = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.') || info.address.startsWith('198.18.')) continue;
      entries.push({
        name,
        ip: info.address,
        url: `http://${info.address}:${port}`,
        isVirtual: VIRTUAL_IFACE_RE.test(name),
      });
    }
  }
  entries.sort((a, b) => Number(a.isVirtual) - Number(b.isVirtual) || a.name.localeCompare(b.name));
  return entries;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求体过大（上限 1MB）'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('请求 JSON 格式无效'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, safePath);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== path.join(PUBLIC_DIR, 'index.html')) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' });
    return;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    // SPA fallback to index.html for unknown non-api paths without extension
    if (!path.extname(safePath)) {
      const idx = path.join(PUBLIC_DIR, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
        res.end(fs.readFileSync(idx));
        return;
      }
    }
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  res.end(fs.readFileSync(resolved));
}

const AUTH_COOKIE_NAME = 'poteto_auth';
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function sha256Buf(value) {
  return crypto.createHash('sha256').update(String(value ?? ''), 'utf8').digest();
}

function safeEqualPassword(input, expected) {
  const a = sha256Buf(input);
  const b = sha256Buf(expected);
  return crypto.timingSafeEqual(a, b);
}

function makeSessionToken(password, authSecret) {
  const pwHash = sha256Buf(password).toString('hex');
  return crypto.createHmac('sha256', authSecret).update(`poteto-session:${pwHash}`).digest('hex');
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isRequestAuthenticated(req, accessPassword, authSecret) {
  if (!accessPassword) return true;
  const authHeader = String(req.headers?.authorization || '');
  if (/^Bearer\s+/i.test(authHeader)) {
    const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (bearer && safeEqualPassword(bearer, accessPassword)) return true;
  }
  const cookies = parseCookies(req.headers?.cookie);
  const cookieToken = cookies[AUTH_COOKIE_NAME];
  if (cookieToken) {
    const expected = makeSessionToken(accessPassword, authSecret);
    if (safeEqualPassword(cookieToken, expected)) return true;
  }
  return false;
}

export function createAppServer({
  getBindHost = () => HOST,
  getLanReadOnlyKb = () => process.env.POTETO_LAN_READONLY_KB === '1' || process.env.POTETO_LAN_READONLY_KB === 'true',
  getAccessPassword = () => String(process.env.ACCESS_PASSWORD || ''),
  authSecret = crypto.randomBytes(32),
  instanceId = crypto.randomBytes(6).toString('hex'),
} = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = decodeURIComponent(url.pathname);
    const isLocal = isLoopbackRequest(req);
    const lanReadOnlyKb = Boolean(getLanReadOnlyKb());
    const clientAccess = { isLocal, lanReadOnlyKb, canEditCustomKb: isLocal || !lanReadOnlyKb };
    const accessPassword = String(getAccessPassword() || '');
    const authRequired = Boolean(accessPassword);
    const authenticated = isRequestAuthenticated(req, accessPassword, authSecret);

    try {
      if (req.method === 'GET' && pathname === '/api/auth/status') {
        sendJson(res, 200, { ok: true, authRequired, authenticated });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        if (!authRequired) {
          sendJson(res, 200, { ok: true, authRequired: false, authenticated: true });
          return;
        }
        const body = await readJsonBody(req);
        const password = String(body.password || '');
        if (!password || !safeEqualPassword(password, accessPassword)) {
          sendJson(res, 401, { ok: false, error: '访问密码错误 / Invalid access password', authRequired: true });
          return;
        }
        const token = makeSessionToken(accessPassword, authSecret);
        res.setHeader(
          'Set-Cookie',
          `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${AUTH_COOKIE_MAX_AGE}`
        );
        sendJson(res, 200, { ok: true, authRequired: true, authenticated: true });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        res.setHeader(
          'Set-Cookie',
          `${AUTH_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
        );
        sendJson(res, 200, { ok: true, authRequired, authenticated: false });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/health') {
        if (authRequired && !authenticated) {
          sendJson(res, 200, {
            ok: true,
            version: APP_VERSION,
            authRequired: true,
            authenticated: false,
          });
          return;
        }
        const kb = loadKnowledge();
        const port = req.socket?.localPort || BASE_PORT;
        sendJson(res, 200, {
          ok: true,
          version: APP_VERSION,
          instanceId,
          authRequired,
          authenticated: true,
          bindHost: getBindHost(),
          lanUrls: getLanUrls(port),
          clientAccess,
          links: {
            repoUrl: REPO_URL,
            releasesUrl: RELEASES_URL,
            issuesUrl: ISSUES_URL,
            demoUrl: DEMO_URL,
          },
          knowledgeStats: kb.stats,
        });
        return;
      }

      if (authRequired && !authenticated && pathname.startsWith('/api/')) {
        sendJson(res, 401, { ok: false, error: 'Authentication required', authRequired: true });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/presets') {
        sendJson(res, 200, {
          ok: true,
          presets: loadPresetPacks(),
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/check-update') {
        const result = await checkLatestRelease(APP_VERSION);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/knowledge') {
        const kb = loadKnowledge();
        sendJson(res, 200, {
          ok: true,
          operators: kb.operators,
          patterns: kb.patterns,
          principles: kb.principles,
          vocabulary: kb.vocabulary,
          antiSlop: kb.antiSlop,
          userKb: kb.userKb,
          clientAccess,
          stats: kb.stats,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/transform') {
        const body = await readJsonBody(req);
        const rawPrompt = String(body.rawPrompt || '').trim();
        if (!rawPrompt) {
          sendJson(res, 400, { ok: false, error: '请输入需要升级的原始提示词' });
          return;
        }
        const kb = loadKnowledge();
        const mode = body.mode === 'llm' ? 'llm' : 'offline';
        if (mode === 'llm') {
          try {
            const result = await transformWithLLM(body, body.llmConfig || {}, kb);
            sendJson(res, 200, { ok: true, result });
          } catch (err) {
            sendJson(res, 400, { ok: false, error: err.message || '大模型调用失败' });
          }
          return;
        }
        const result = transformOffline(body, kb);
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/transform-stream') {
        const body = await readJsonBody(req);
        const rawPrompt = String(body.rawPrompt || '').trim();
        if (!rawPrompt) {
          sendJson(res, 400, { ok: false, error: '请输入需要升级的原始提示词' });
          return;
        }
        const kb = loadKnowledge();
        const mode = body.mode === 'llm' ? 'llm' : 'offline';

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const ac = new AbortController();
        let closed = false;
        res.on('close', () => {
          if (!res.writableEnded) {
            closed = true;
            ac.abort();
          }
        });
        const emit = (event, data) => {
          if (closed || res.writableEnded) return;
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        try {
          if (mode === 'offline') {
            emit('status', { stage: 'parsing', model: 'offline' });
            const result = transformOffline(body, kb);
            emit('done', { ok: true, result });
          } else {
            const result = await transformWithLLMStream(body, body.llmConfig || {}, kb, {
              signal: ac.signal,
              onEvent: emit,
            });
            emit('done', { ok: true, result });
          }
        } catch (err) {
          if (!closed && err?.name !== 'AbortError') {
            emit('error', { ok: false, error: err.message || '大模型流式调用失败' });
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/refine') {
        const body = await readJsonBody(req);
        const currentPrompt = String(body.currentPrompt || '').trim();
        const instruction = String(body.instruction || body.presetAction || '').trim();
        if (!currentPrompt) {
          sendJson(res, 400, { ok: false, error: '缺少待精修的当前提示词' });
          return;
        }
        if (!instruction) {
          sendJson(res, 400, { ok: false, error: '请输入定向精修指令' });
          return;
        }
        const kb = loadKnowledge();
        const mode = body.mode === 'llm' ? 'llm' : 'offline';
        if (mode === 'llm') {
          try {
            const result = await refineWithLLM(body, body.llmConfig || {}, kb);
            sendJson(res, 200, { ok: true, result });
          } catch (err) {
            sendJson(res, 400, { ok: false, error: err.message || '大模型精修失败' });
          }
          return;
        }
        const result = refineOffline(body, kb);
        sendJson(res, 200, { ok: true, result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/refine-stream') {
        const body = await readJsonBody(req);
        const currentPrompt = String(body.currentPrompt || '').trim();
        const instruction = String(body.instruction || body.presetAction || '').trim();
        if (!currentPrompt || !instruction) {
          sendJson(res, 400, { ok: false, error: '缺少待精修提示词或精修指令' });
          return;
        }
        const kb = loadKnowledge();
        const mode = body.mode === 'llm' ? 'llm' : 'offline';

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const ac = new AbortController();
        let closed = false;
        res.on('close', () => {
          if (!res.writableEnded) {
            closed = true;
            ac.abort();
          }
        });
        const emit = (event, data) => {
          if (closed || res.writableEnded) return;
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        try {
          if (mode === 'offline') {
            emit('status', { stage: 'parsing', model: 'offline' });
            const result = refineOffline(body, kb);
            emit('done', { ok: true, result });
          } else {
            const result = await refineWithLLMStream(body, body.llmConfig || {}, kb, {
              signal: ac.signal,
              onEvent: emit,
            });
            emit('done', { ok: true, result });
          }
        } catch (err) {
          if (!closed && err?.name !== 'AbortError') {
            emit('error', { ok: false, error: err.message || '大模型流式精修失败' });
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/arena') {
        const body = await readJsonBody(req);
        if (!String(body.promptA || '').trim() || !String(body.promptB || '').trim()) {
          sendJson(res, 400, { ok: false, error: 'A/B 实测需要同时提供原始提示词与升级版提示词' });
          return;
        }
        const kb = loadKnowledge();
        try {
          const result = await runArenaCompare(body, body.llmConfig || {}, kb);
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err.message || 'A/B 实测失败' });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/arena-stream') {
        const body = await readJsonBody(req);
        if (!String(body.promptA || '').trim() || !String(body.promptB || '').trim()) {
          sendJson(res, 400, { ok: false, error: 'A/B 实测需要同时提供原始提示词与升级版提示词' });
          return;
        }
        const kb = loadKnowledge();

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const ac = new AbortController();
        let closed = false;
        res.on('close', () => {
          if (!res.writableEnded) {
            closed = true;
            ac.abort();
          }
        });
        const emit = (event, data) => {
          if (closed || res.writableEnded) return;
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        try {
          const result = await runArenaCompareStream(body, body.llmConfig || {}, kb, {
            signal: ac.signal,
            onEvent: emit,
          });
          emit('done', result);
        } catch (err) {
          if (!closed && err?.name !== 'AbortError') {
            emit('error', { ok: false, error: err.message || 'A/B 并行流式实测失败' });
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/custom-kb') {
        const kb = loadKnowledge();
        const { userKbPath } = resolveKbPaths();
        sendJson(res, 200, {
          ok: true,
          path: userKbPath,
          customKb: loadUserKnowledge(),
          stats: kb.stats,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/custom-kb') {
        if (!clientAccess.canEditCustomKb) {
          sendJson(res, 403, { ok: false, error: '当前已开启局域网来宾只读保护，仅本机可修改定制库' });
          return;
        }
        const body = await readJsonBody(req);
        try {
          const updated = mutateUserKnowledge(body.action, body.item);
          sendJson(res, 200, { ok: true, ...updated });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err.message || '自定义知识库写入失败' });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/lint') {
        const body = await readJsonBody(req);
        const text = String(body.text || '');
        const kb = loadKnowledge();
        const report = body.clean ? autoCleanSlop(text, kb.antiSlop) : { beforeLint: lintAntiSlop(text, kb.antiSlop) };
        sendJson(res, 200, { ok: true, ...report });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/test-llm') {
        const body = await readJsonBody(req);
        try {
          const result = await testLLMConnection(body.llmConfig || {});
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err.message || '连接测试失败' });
        }
        return;
      }

      if (req.method === 'POST' && (pathname === '/api/list-models' || pathname === '/api/get-models')) {
        const body = await readJsonBody(req);
        try {
          const result = await listLLMModels(body.llmConfig || {});
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err.message || '获取模型列表失败' });
        }
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        serveStatic(pathname, res);
        return;
      }

      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    } catch (err) {
      const status = err.status || 500;
      sendJson(res, status, { ok: false, error: err.message || '服务器内部错误' });
    }
  });
}

export function listenWithFallback(server, startPort = BASE_PORT, host = HOST, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    function tryListen(port) {
      const onError = (err) => {
        if (err.code === 'EADDRINUSE' && attempt < maxTries) {
          attempt++;
          tryListen(startPort + attempt);
        } else {
          reject(err);
        }
      };
      server.once('error', onError);
      server.listen({ port, host, exclusive: true }, () => {
        server.removeListener('error', onError);
        resolve(port);
      });
    }
    tryListen(startPort);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const kb = loadKnowledge();
  const server = createAppServer();
  listenWithFallback(server, BASE_PORT)
    .then((port) => {
      console.log(`Poteto Prompt Studio running:`);
      console.log(`  Local:   http://127.0.0.1:${port}`);
      const lans = getLanUrls(port);
      if (lans.length > 0) {
        const primary = lans.filter((l) => !l.isVirtual);
        const others = lans.filter((l) => l.isVirtual);
        for (const l of primary) console.log(`  LAN:     ${l.url}  (${l.name})`);
        for (const l of others) console.log(`  Virtual: ${l.url}  (${l.name})`);
      }
      console.log(`  Bind:    ${HOST}:${port} (override with HOST=127.0.0.1 or PORT=xxxx)`);
      if (process.env.ACCESS_PASSWORD) {
        console.log(`  Auth:    ACCESS_PASSWORD protection enabled`);
      }
      console.log(
        `Loaded knowledge base: ${kb.stats.operators} operators, ${kb.stats.patterns} patterns, ${kb.stats.vocabulary} terms, ${kb.stats.pstackPrinciples}+${kb.stats.laurenPotetoRules} principles`
      );
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}

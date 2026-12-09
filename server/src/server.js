// SPDX-License-Identifier: AGPL-3.0-only
// Match2B self-hosted server. Zero dependencies: node:http only.
// Serves the web app, and adds what a browser cannot do on its own:
// pulling GSTR-2B through a GSP and sending reminders through the WhatsApp Business Platform.

import { createServer as httpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { reconcile, summarize, parseGstr2bJson, reminderTemplateParams } from '@match2b/core';
import { loadConfig } from './config.js';
import { openStore } from './store.js';
import { createGsp, GspError } from './providers/gsp.js';
import { createWhatsApp, statusesFromWebhook, WhatsAppError } from './providers/whatsapp.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const STATIC = [
  ['/packages/core/src/', join(ROOT, 'packages/core/src')],
  ['/examples/', join(ROOT, 'examples')],
  ['/docs/assets/', join(ROOT, 'docs/assets')],
  ['/', join(ROOT, 'web')],
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.csv': 'text/csv; charset=utf-8', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, `Request is larger than ${Math.round(limit / 1048576)} MB.`);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

const parseJson = (buf) => {
  try { return JSON.parse(buf.toString('utf8') || '{}'); } catch { throw new HttpError(400, 'Body must be JSON.'); }
};

function authorised(req, key) {
  if (!key) return true;
  const h = req.headers.authorization ?? '';
  const got = Buffer.from(h.startsWith('Bearer ') ? h.slice(7) : String(req.headers['x-api-key'] ?? ''));
  const want = Buffer.from(key);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function serveStatic(res, pathname) {
  for (const [prefix, dir] of STATIC) {
    if (!pathname.startsWith(prefix)) continue;
    let rel = decodeURIComponent(pathname.slice(prefix.length)) || 'index.html';
    const file = normalize(join(dir, rel));
    if (file !== dir && !file.startsWith(dir + sep)) throw new HttpError(403, 'Forbidden');
    try {
      const st = await stat(file);
      const target = st.isDirectory() ? join(file, 'index.html') : file;
      const body = await readFile(target);
      res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': TYPES[extname(target)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
      return void res.end(body);
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
      if (prefix !== '/') continue;
    }
  }
  throw new HttpError(404, 'Not found');
}

export async function createApp(config = loadConfig(), deps = {}) {
  const store = deps.store ?? await openStore(config.dataDir);
  const gsp = deps.gsp ?? createGsp(config.gsp);
  const wa = deps.whatsapp ?? createWhatsApp(config.whatsapp, deps.fetch);

  const routes = {
    'GET /api/health': () => ({ ok: true, version: '0.2.0', gsp: gsp.name, whatsapp: wa.configured, auth: Boolean(config.apiKey) }),

    'POST /api/reconcile': ({ body }) => {
      const { books, gstr2b, options } = body;
      if (!Array.isArray(books) || !Array.isArray(gstr2b)) throw new HttpError(400, 'Send { books: [...], gstr2b: [...] }.');
      const rows = reconcile(books, gstr2b, options ?? {});
      return { summary: summarize(rows), rows };
    },

    'POST /api/gsp/otp': ({ body }) => gsp.requestOtp({ gstin: body.gstin, username: body.username }),

    'POST /api/gsp/gstr2b': async ({ body }) => {
      const json = await gsp.fetchGstr2b(body);
      const parsed = parseGstr2bJson(json);
      return { ...parsed, source: gsp.name };
    },

    'POST /api/whatsapp/send': async ({ body }) => {
      const { to, group, context, ref } = body;
      if (!group?.items?.length || !context?.client) throw new HttpError(400, 'Send { to, group, context: { client, period, firm } }.');
      const params = reminderTemplateParams(group, context);
      const entry = await store.add({ to, ref: ref ?? null, client: context.client, supplierGstin: group.gstin, supplier: group.supplier, amount: group.amount, invoices: group.items.map((r) => r.books?.invoice).filter(Boolean) });
      try {
        const { messageId, to: number } = await wa.sendTemplate({ to, params });
        return await store.update(entry.id, { status: 'sent', messageId, to: number });
      } catch (e) {
        await store.update(entry.id, { status: 'failed', error: e.message });
        throw e;
      }
    },

    'GET /api/reminders': () => ({ items: store.list() }),
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    try {
      // WhatsApp webhooks are authenticated by Meta's verify token and signature, not by our API key.
      if (p === '/api/whatsapp/webhook') {
        if (req.method === 'GET') {
          const challenge = wa.verifySubscription(url.searchParams);
          return challenge ? send(res, 200, challenge) : send(res, 403, 'Verification failed');
        }
        if (req.method === 'POST') {
          const raw = await readBody(req, 1024 * 1024);
          if (!wa.verifySignature(raw, req.headers['x-hub-signature-256'])) return send(res, 401, 'Bad signature');
          for (const s of statusesFromWebhook(parseJson(raw))) {
            const item = store.findByMessageId(s.messageId);
            if (item) await store.update(item.id, { status: s.status, error: s.error ?? item.error ?? null });
          }
          return send(res, 200, { ok: true });
        }
      }
      if (p.startsWith('/api/')) {
        const route = routes[`${req.method} ${p}`];
        if (!route) throw new HttpError(404, 'No such API route.');
        if (p !== '/api/health' && !authorised(req, config.apiKey)) throw new HttpError(401, 'Missing or wrong API key.');
        const body = req.method === 'POST' ? parseJson(await readBody(req, config.maxBodyBytes)) : {};
        return send(res, 200, await route({ body, query: url.searchParams }));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
      await serveStatic(res, p);
    } catch (e) {
      const status = e instanceof HttpError || e instanceof GspError || e instanceof WhatsAppError ? e.status : e.name === 'ParseError' ? 422 : 500;
      if (status === 500) console.error(e);
      send(res, status, { error: status === 500 ? 'Something went wrong on the server.' : e.message });
    }
  }

  return { handle, store, server: httpServer(handle) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = loadConfig();
  const { server } = await createApp(config);
  server.listen(config.port, config.host, () => {
    console.log(`Match2B running at http://${config.host}:${config.port}`);
    console.log(`  GSP: ${config.gsp.provider}   WhatsApp API: ${config.whatsapp.token ? 'configured' : 'off (click-to-chat links only)'}   API key: ${config.apiKey ? 'required' : 'off'}`);
    if (!config.apiKey && config.host !== '127.0.0.1' && config.host !== 'localhost') console.warn('  Warning: listening beyond localhost without MATCH2B_API_KEY. Set one before exposing this server.');
  });
}

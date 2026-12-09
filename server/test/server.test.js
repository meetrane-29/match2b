import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { toWaNumber } from '../src/providers/whatsapp.js';

const A = '24AAFCB4821K1ZE';
let base, app, sent = [];
const KEY = 'test-key-123';
const SECRET = 'app-secret';

before(async () => {
  const cfg = loadConfig({ DATA_DIR: await mkdtemp(join(tmpdir(), 'm2b-srv-')), MATCH2B_API_KEY: KEY, WA_TOKEN: 't', WA_PHONE_NUMBER_ID: '123', WA_APP_SECRET: SECRET, WA_VERIFY_TOKEN: 'verify-me' });
  const fakeFetch = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.TEST' + sent.length }] }), { status: 200 });
  };
  app = await createApp(cfg, { fetch: fakeFetch });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.server.close());

const api = (path, body, key = KEY) => fetch(base + path, {
  method: body ? 'POST' : 'GET',
  headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

test('health is public and reports capabilities', async () => {
  const j = await (await fetch(base + '/api/health')).json();
  assert.deepEqual(j, { ok: true, version: '0.2.0', gsp: 'sandbox', whatsapp: true, auth: true });
});

test('API key is required', async () => {
  assert.equal((await api('/api/reminders', null, null)).status, 401);
  assert.equal((await api('/api/reminders', null, 'wrong')).status, 401);
  assert.equal((await api('/api/reminders')).status, 200);
});

test('reconcile endpoint', async () => {
  const r = await api('/api/reconcile', { books: [{ gstin: A, invoice: '42', tax: 100 }], gstr2b: [{ gstin: A, invoice: 'INV/0042', tax: 100 }] });
  const j = await r.json();
  assert.equal(j.rows[0].status, 'check');
  assert.equal((await api('/api/reconcile', { books: 'x' })).status, 400);
});

test('sandbox GSP flow: OTP then GSTR-2B', async () => {
  const otp = await (await api('/api/gsp/otp', { gstin: '24AAKCS4410P1ZX', username: 'demo' })).json();
  assert.ok(otp.requestId);
  const bad = await api('/api/gsp/gstr2b', { gstin: '24AAKCS4410P1ZX', period: '112026', otp: '12', requestId: otp.requestId });
  assert.equal(bad.status, 400);
  const r = await (await api('/api/gsp/gstr2b', { gstin: '24AAKCS4410P1ZX', period: '112026', otp: '123456', requestId: otp.requestId })).json();
  assert.equal(r.rows.length, 3);
  assert.equal(r.period, '112026');
  assert.equal((await api('/api/gsp/otp', { gstin: 'nope' })).status, 400);
});

test('WhatsApp send builds a template message and logs it; webhook updates status', async () => {
  const group = { gstin: A, supplier: 'Balaji', amount: 1500, items: [{ status: 'not_in_2b', atRisk: 1500, books: { invoice: 'INV/1', tax: 1500, date: '2026-11-04' } }] };
  const r = await (await api('/api/whatsapp/send', { to: '98250 12345', group, context: { client: 'Shreeji', period: 'November 2026', firm: 'Mehta' } })).json();
  assert.equal(r.status, 'sent');
  assert.equal(r.to, '919825012345');
  const call = sent.at(-1);
  assert.equal(call.url, 'https://graph.facebook.com/v23.0/123/messages');
  assert.equal(call.init.headers.authorization, 'Bearer t');
  assert.equal(call.body.type, 'template');
  assert.equal(call.body.template.components[0].parameters.length, 6);

  const payload = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: r.messageId, status: 'delivered', timestamp: '1796700000' }] } }] }] });
  const sig = 'sha256=' + createHmac('sha256', SECRET).update(payload).digest('hex');
  const bad = await fetch(base + '/api/whatsapp/webhook', { method: 'POST', body: payload, headers: { 'x-hub-signature-256': 'sha256=00' } });
  assert.equal(bad.status, 401);
  const ok = await fetch(base + '/api/whatsapp/webhook', { method: 'POST', body: payload, headers: { 'x-hub-signature-256': sig } });
  assert.equal(ok.status, 200);
  const log = await (await api('/api/reminders')).json();
  assert.equal(log.items[0].status, 'delivered');
  assert.deepEqual(log.items[0].history.map((h) => h.status), ['sent', 'delivered']);
});

test('webhook subscription verification', async () => {
  assert.equal(await (await fetch(base + '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42')).text(), '42');
  assert.equal((await fetch(base + '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42')).status, 403);
});

test('serves the web app and the core modules, and blocks path traversal', async () => {
  const html = await fetch(base + '/');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type'), /text\/html/);
  assert.equal((await fetch(base + '/packages/core/src/index.js')).status, 200);
  assert.equal((await fetch(base + '/packages/core/src/..%2f..%2fpackage.json')).status, 403);
  assert.equal((await fetch(base + '/nope.txt')).status, 404);
});

test('toWaNumber', () => {
  assert.equal(toWaNumber('098250 12345'), '919825012345');
  assert.equal(toWaNumber('+44 7700 900123'), '447700900123');
  assert.equal(toWaNumber('123'), null);
});

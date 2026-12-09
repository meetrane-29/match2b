// SPDX-License-Identifier: AGPL-3.0-only
// Match2B web app. Runs fully in the browser; when served by the Match2B server it also
// pulls GSTR-2B through a GSP and sends reminders through the WhatsApp Business Platform.

import * as M from './packages/core/src/index.js';
import { sampleClients } from './examples/sample-data.js';

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr0 = (n) => M.formatINR(n, 0);
const ST = ['all', 'not_in_2b', 'check', 'mismatch', 'not_in_books', 'matched'];
const LBL = { all: 'All', ...M.STATUS_LABEL };
const ORDER = { not_in_2b: 0, check: 1, mismatch: 2, not_in_books: 3, matched: 4 };
const KEY = 'match2b:v2';
// Embedded previews (iframes) usually block downloads; offer Copy instead there.
const CAN_DOWNLOAD = (() => { try { return window.top === window; } catch { return false; } })();

/* ---------- state ---------- */
const S = {
  view: 'clients', cur: null, filter: 'all', q: '', server: null, serverLog: [],
  settings: { firm: 'Mehta and Associates, Chartered Accountants', tolerance: 1, dateWindowDays: 3, showSamples: true, apiKey: '' },
  phones: {}, decisions: {}, sent: {}, uploads: [],
};
const SAMPLES = sampleClients().map((c) => ({ ...c, sample: true }));
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  Object.assign(S.settings, saved.settings ?? {});
  S.phones = saved.phones ?? {}; S.decisions = saved.decisions ?? {}; S.sent = saved.sent ?? {}; S.uploads = saved.uploads ?? [];
} catch { /* private mode or corrupt: start fresh */ }

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings: S.settings, phones: S.phones, decisions: S.decisions, sent: S.sent, uploads: S.uploads }));
    return true;
  } catch {
    toast('Could not save in this browser (storage full or blocked). Work still runs, but will not survive a reload.');
    return false;
  }
}

const clients = () => [...(S.settings.showSamples ? SAMPLES : []), ...S.uploads];
const clientById = (id) => clients().find((c) => c.id === id);

let ver = 0;
const cache = new Map();
const touch = () => { ver++; };
function rowsOf(c) {
  const hit = cache.get(c.id);
  if (hit && hit.ver === ver) return hit.rows;
  const rows = M.reconcile(c.books, c.gstr2b, { tolerance: Number(S.settings.tolerance), dateWindowDays: Number(S.settings.dateWindowDays), decisions: S.decisions[c.id] ?? {} });
  cache.set(c.id, { ver, rows });
  return rows;
}
const sumOf = (c) => M.summarize(rowsOf(c));
const ctxOf = (c) => ({ client: c.name, clientGstin: c.gstin, period: c.period, firm: S.settings.firm });
const groups = () => clients().flatMap((c) => M.reminderGroups(rowsOf(c)).map((g) => ({ ...g, c, gid: c.id + '~' + g.gstin })));
const sentAt = (g) => S.sent[g.c.id]?.[g.gstin];
const gfind = (gid) => groups().find((g) => g.gid === gid);
const msg = (g) => M.reminderText(g, ctxOf(g.c));
const now = () => new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/* ---------- views ---------- */
function render() {
  const v = S.view === 'client' ? 'clients' : S.view;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.v === v));
  $('#remN').textContent = groups().filter((g) => !sentAt(g)).length;
  for (const k of ['clients', 'client', 'rem', 'up', 'set']) $('#v-' + k).hidden = S.view !== k;
  ({ clients: rClients, client: rClient, rem: rRem, up: () => {}, set: rSet })[S.view]();
}

function rClients() {
  const L = clients().map((c) => ({ c, s: sumOf(c) })).sort((a, b) => b.s.atRisk - a.s.atRisk);
  const t = (k) => L.reduce((a, x) => a + x.s[k], 0);
  const mx = Math.max(1, ...L.map((x) => x.s.atRisk));
  $('#h1').innerHTML = L.length
    ? `<span class="r">${inr0(t('atRisk'))}</span> of input tax credit at risk across ${L.length} client${L.length > 1 ? 's' : ''}`
    : 'Find the input tax credit your clients are about to lose';
  $('#sampleNote').hidden = !S.settings.showSamples;
  $('#hero').innerHTML = [
    [t('check'), 'Fuzzy matches waiting for a decision'],
    [groups().filter((g) => !sentAt(g)).length, 'Supplier reminders to send'],
    [(t('total') ? Math.round((t('matched') / t('total')) * 100) : 0) + '%', 'Invoices matched'],
  ].map(([n, l]) => `<div class="st"><div class="num">${esc(n)}</div><div class="lab">${esc(l)}</div></div>`).join('');
  $('#cEmpty').hidden = L.length > 0;
  $('#ctab').hidden = !L.length;
  $('#ctab').innerHTML = `<thead><tr><th>Client</th><th class="n">Invoices</th><th class="n">Matched</th><th class="n">To review</th><th class="n">Not in 2B</th><th class="n">Credit at risk</th></tr></thead><tbody>${L.map(({ c, s }) => `
    <tr class="go" data-act="open" data-id="${esc(c.id)}" tabindex="0">
     <td><b>${esc(c.name)}</b><small>${esc(c.gstin || 'GSTIN not given')} · ${esc(c.period)}${c.sample ? ' · sample' : ''}</small></td>
     <td class="n">${s.total}</td><td class="n">${s.matchedPct}%</td><td class="n">${s.check || '–'}</td><td class="n">${s.not_in_2b || '–'}</td>
     <td class="n risk"><b>${inr0(s.atRisk)}</b><span class="bar"><i style="width:${((s.atRisk / mx) * 100).toFixed(1)}%"></i></span></td></tr>`).join('')}</tbody>`;
}

function row(r, c) {
  let act = '';
  if (r.status === 'check') act = `<button class="b ok" data-act="confirm" data-id="${esc(r.id)}">Confirm</button><button class="b" data-act="reject" data-id="${esc(r.id)}">Reject</button>`;
  else if (r.confirmed) act = `<button class="b" data-act="undo" data-id="${esc(r.id)}">Undo confirm</button>`;
  else if (r.atRisk > 0) act = `<span class="mut">${S.sent[c.id]?.[r.gstin] ? 'Reminder sent' : 'In reminder queue'}</span>`;
  const notes = [];
  if (r.reason && r.reason !== 'exact') notes.push(esc(M.REASON_SHORT[r.reason]) + (r.reason === 'gstin' ? ': ' + esc(r.gstr2b.gstin) : ''));
  if (r.status === 'check' && Math.abs(r.taxDiff) > Number(S.settings.tolerance)) notes.push('tax differs too');
  if (r.duplicate) notes.push('<span class="warn">duplicate in books</span>');
  const d = r.taxDiff ?? 0;
  return `<tr>
   <td><span class="tag ${r.status}">${LBL[r.status]}</span>${notes.map((n) => `<small>${n}</small>`).join('')}</td>
   <td>${esc(r.supplier)}<small>${esc(r.gstin)}</small></td>
   <td class="inv">${esc(r.books?.invoice ?? '—')}</td><td class="inv">${esc(r.gstr2b?.invoice ?? '—')}</td>
   <td class="nw">${esc(M.formatDate(r.books?.date ?? r.gstr2b?.date))}</td>
   <td class="n">${r.books ? M.formatINR(r.books.tax) : '—'}</td>
   <td class="n">${r.gstr2b ? M.formatINR(r.gstr2b.tax) : '—'}${r.status === 'mismatch' ? `<small class="${d > 0 ? 'rd' : ''}">${d > 0 ? 'short by ' : 'over by '}${M.formatINR(Math.abs(d))}</small>` : ''}</td>
   <td>${act}</td></tr>`;
}

function rClient() {
  const c = clientById(S.cur);
  if (!c) { S.view = 'clients'; return render(); }
  const rows = rowsOf(c), s = M.summarize(rows), q = S.q.toLowerCase();
  const R = rows.filter((r) => (S.filter === 'all' || r.status === S.filter) && (!q || [r.supplier, r.gstin, r.books?.invoice, r.gstr2b?.invoice].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.atRisk - a.atRisk);
  const gv = c.gstin ? M.validateGstin(c.gstin) : null;
  const nNum = rows.filter((r) => r.status === 'check' && r.reason === 'number').length;
  $('#chead').innerHTML = `<button class="back" data-act="home">← All clients</button>
   <div class="ch"><div><h2>${esc(c.name)}</h2><p class="mut">${esc(c.gstin || 'GSTIN not given')}${gv && !gv.valid ? ' <span class="warn">(GSTIN check digit does not match)</span>' : ''} · ${esc(c.period)} · ${c.books.length} invoices in books, ${c.gstr2b.length} in GSTR-2B${c.src ? '<br>' + esc(c.src) : ''}</p></div>
   <div class="big"><div class="num r">${inr0(s.atRisk)}</div><div class="lab">credit at risk${s.check ? ` · ${M.formatINR(s.underReview, 0)} under review` : ''}</div></div></div>`;
  $('#chips').innerHTML = ST.map((k) => `<button class="chip${S.filter === k ? ' on' : ''}" data-act="filter" data-id="${k}">${k === 'all' ? '' : `<i class="dot ${k}"></i>`}${LBL[k]} <b>${k === 'all' ? s.total : s[k]}</b></button>`).join('');
  $('#cacts').innerHTML = `${CAN_DOWNLOAD ? '<button class="b" data-act="download">Download CSV report</button>' : ''}<button class="b" data-act="csv">Copy CSV</button>
   <button class="b" data-act="tab" data-id="rem">Reminder queue</button><button class="b" data-act="gsp">Pull 2B from GSTN</button>
   ${nNum ? `<button class="b" data-act="confirmall">Confirm all ${nNum} same-number matches</button>` : ''}
   ${c.sample ? '' : '<button class="b danger" data-act="del">Delete client</button>'}`;
  $('#rtab').innerHTML = `<thead><tr><th>Status</th><th>Supplier</th><th>Books invoice</th><th>2B invoice</th><th>Date</th><th class="n">Books tax</th><th class="n">2B tax</th><th>Action</th></tr></thead>
   <tbody>${R.map((r) => row(r, c)).join('') || '<tr><td colspan="8" class="empty">Nothing here for this filter.</td></tr>'}</tbody>`;
}

function card(g) {
  const m = msg(g), ph = S.phones[g.gstin] ?? '', id = esc(g.gid);
  return `<article class="card"><div class="ct"><div><b>${esc(g.supplier || g.gstin)}</b><small>${esc(g.gstin)} · for ${esc(g.c.name)}</small></div><div class="amt">${inr0(g.amount)}<small>${g.items.length} invoice${g.items.length > 1 ? 's' : ''}</small></div></div>
   <pre class="msg">${esc(m)}</pre>
   <div class="ca"><label class="ph"><span>Supplier WhatsApp</span><input inputmode="tel" placeholder="10-digit mobile" value="${esc(ph)}" data-ph="${esc(g.gstin)}"></label>
    ${S.server?.whatsapp ? `<button class="b wa" data-act="wasend" data-id="${id}">Send via WhatsApp API</button><a class="b" href="${esc(M.whatsappLink(ph, m))}" target="_blank" rel="noopener" data-wa="${id}">Open in WhatsApp</a>`
      : `<a class="b wa" href="${esc(M.whatsappLink(ph, m))}" target="_blank" rel="noopener" data-wa="${id}">Open in WhatsApp</a>`}
    <button class="b" data-act="copy" data-id="${id}">Copy</button><button class="b ok" data-act="send" data-id="${id}">Mark as sent</button></div></article>`;
}

function rRem() {
  const G = groups(), todo = G.filter((g) => !sentAt(g)), done = G.filter(sentAt);
  if (document.activeElement !== $('#firm')) $('#firm').value = S.settings.firm;
  $('#waMode').textContent = S.server?.whatsapp ? 'WhatsApp Business API is connected on this server.' : '';
  const status = (g) => S.serverLog.find((x) => x.ref === g.gid)?.status;
  $('#rlist').innerHTML = (todo.map(card).join('') || '<p class="empty">No reminders left to send.</p>')
    + (done.length ? `<h3 class="sh">Sent (${done.length})</h3>` + done.map((g) => `<div class="sent"><span><b>${esc(g.supplier)}</b> for ${esc(g.c.name)} · ${inr0(g.amount)}</span><span class="mut">${esc(sentAt(g))}${status(g) ? ' · ' + esc(status(g)) : ''}</span><button class="b" data-act="unsend" data-id="${esc(g.gid)}">Undo</button></div>`).join('') : '');
}

function rSet() {
  $('#sFirm').value = S.settings.firm;
  $('#sTol').value = S.settings.tolerance;
  $('#sWin').value = S.settings.dateWindowDays;
  $('#sSamples').checked = S.settings.showSamples;
  $('#sKey').value = S.settings.apiKey;
  $('#srvBox').hidden = !S.server;
  if (S.server) $('#srvInfo').textContent = `Connected to a Match2B server ${S.server.version}. GSP: ${S.server.gsp}. WhatsApp API: ${S.server.whatsapp ? 'on' : 'off'}.`;
}

/* ---------- helpers ---------- */
let toastTimer;
function toast(text, undo) {
  const t = $('#toast');
  t.innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button class="b" id="tu">Undo</button>' : '');
  t.hidden = false;
  if (undo) $('#tu').onclick = () => { undo(); t.hidden = true; render(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 6000);
}
const modal = (html) => { $('#mb').innerHTML = html + '<button class="b" data-act="close" style="justify-self:start">Close</button>'; $('#modal').hidden = false; };
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { modal(`<h3>Copy this text</h3><textarea rows="12" readonly>${esc(text)}</textarea>`); const a = $('#mb textarea'); a.focus(); a.select(); }
}
function download(name, text) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const decide = (c, id, v) => {
  S.decisions[c.id] ??= {};
  if (v) S.decisions[c.id][id] = v; else delete S.decisions[c.id][id];
  touch(); save();
};

async function api(path, body) {
  const res = await fetch(path.replace(/^\//, ''), {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(S.settings.apiKey ? { authorization: 'Bearer ' + S.settings.apiKey } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `Server error ${res.status}`);
  return j;
}

/* ---------- file reading ---------- */
let xl;
const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
const loadXL = () => (xl ??= loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js')
  .catch(() => loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'))
  .then(() => window.XLSX)
  .catch(() => { xl = null; throw new Error('The Excel reader could not load. Check your connection, or save the sheet as CSV.'); }));

async function readInvoices(file) {
  const name = file.name;
  try {
    if (/\.json$/i.test(name)) {
      const j = JSON.parse(await file.text());
      if (Array.isArray(j)) return { rows: j.map(M.toInvoice), info: `${name}: ${j.length} rows` };
      const p = M.parseGstr2bJson(j);
      return { rows: p.rows, info: `${name}: ${p.rows.length} B2B invoices (GSTR-2B JSON)`, period: p.period, gstin: p.gstin };
    }
    let grid, sheet = '';
    if (/\.(csv|txt)$/i.test(name)) grid = M.parseCsv(await file.text());
    else {
      const X = await loadXL();
      const wb = X.read(await file.arrayBuffer(), { type: 'array' });
      sheet = M.pickSheet(wb.SheetNames);
      grid = X.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: '' });
    }
    const p = M.parseGrid(grid);
    if (!p.rows.length) throw new Error('no invoice rows with a valid GSTIN were found');
    const cols = Object.values(p.columns).filter(Boolean).join(', ');
    return { rows: p.rows, info: `${name}${sheet ? ' › ' + sheet : ''}: ${p.rows.length} rows (${cols})${p.skipped ? `, ${p.skipped} other rows skipped` : ''}` };
  } catch (e) { throw new Error(`${name}: ${e.message}`); }
}

function addClient(c) {
  S.uploads.push(c);
  if (!save()) toast('Reconciled, but this browser could not store it. It will be gone after a reload.');
  touch(); S.cur = c.id; S.view = 'client'; S.filter = 'all'; S.q = ''; $('#q').value = '';
  render(); scrollTo(0, 0);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const periodText = (mmyyyy) => (/^\d{6}$/.test(mmyyyy ?? '') ? `${MONTHS[+mmyyyy.slice(0, 2) - 1]} ${mmyyyy.slice(2)}` : null);
function periodCode(text) {
  const m = String(text).match(/([A-Za-z]+)\s+(\d{4})/);
  const i = m ? MONTHS.findIndex((x) => x.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3))) : -1;
  return i >= 0 ? String(i + 1).padStart(2, '0') + m[2] : '';
}

/* ---------- GSP pull ---------- */
function gspDialog(c) {
  if (!S.server) {
    return modal(`<h3>Pull GSTR-2B from GSTN</h3><p>Pulling 2B directly needs the Match2B server, a GSP connection and the client's OTP. This page is running on its own, so it cannot reach GSTN.</p>
     <p class="mut">Run <b>npm start</b> or the Docker image to get the server, then set GSP_PROVIDER. Until then, download the GSTR-2B Excel or JSON from the portal and upload it.</p>
     <a class="b" href="https://github.com/meetrane-29/match2b/blob/main/docs/gsp-integration.md" target="_blank" rel="noopener">How the GSP connection works</a>`);
  }
  modal(`<h3>Pull GSTR-2B from GSTN</h3><p class="mut">Through ${esc(S.server.gsp === 'sandbox' ? 'the sandbox GSP (fictional data)' : 'your GSP')}. The client gets an OTP on their registered mobile.</p>
   <label class="fl"><span>Client GSTIN</span><input id="gG" value="${esc(c.gstin)}"></label>
   <label class="fl"><span>GST portal username</span><input id="gU" autocomplete="off"></label>
   <label class="fl"><span>Return period (MMYYYY)</span><input id="gP" value="${esc(periodCode(c.period))}" inputmode="numeric" maxlength="6"></label>
   <div id="gS"><button class="b ok" data-act="otp">Request OTP</button></div>`);
}
let gspReq = null;

/* ---------- events ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act, id = el.dataset.id, c = clientById(S.cur);
  try {
    switch (a) {
      case 'tab': S.view = id; break;
      case 'open': S.cur = id; S.view = 'client'; S.filter = 'all'; S.q = ''; $('#q').value = ''; scrollTo(0, 0); break;
      case 'home': S.view = 'clients'; break;
      case 'filter': S.filter = id; break;
      case 'confirm': case 'reject':
        decide(c, id, a);
        toast(a === 'confirm' ? 'Match confirmed' : 'Match rejected: the invoice is now Not in 2B', () => decide(c, id, null));
        break;
      case 'undo': decide(c, id, null); break;
      case 'confirmall': {
        const ids = rowsOf(c).filter((r) => r.status === 'check' && r.reason === 'number').map((r) => r.id);
        ids.forEach((x) => decide(c, x, 'confirm'));
        toast(`${ids.length} matches confirmed`, () => ids.forEach((x) => decide(c, x, null)));
        break;
      }
      case 'csv': return copyText(M.reportCsv(rowsOf(c)), 'Report copied as CSV, ready to paste into Excel');
      case 'download': return download(`match2b-${slug(c.name)}-${slug(c.period)}.csv`, M.reportCsv(rowsOf(c)));
      case 'del':
        return modal(`<h3>Delete ${esc(c.name)}?</h3><p>This removes the client, its files and decisions from this browser.</p><button class="b danger" data-act="delyes">Delete</button>`);
      case 'delyes':
        S.uploads = S.uploads.filter((x) => x.id !== S.cur); delete S.decisions[S.cur]; delete S.sent[S.cur];
        save(); touch(); $('#modal').hidden = true; S.view = 'clients'; break;
      case 'gsp': return gspDialog(c);
      case 'otp': {
        const gstin = $('#gG').value.trim().toUpperCase();
        gspReq = { gstin, username: $('#gU').value.trim(), period: $('#gP').value.trim() };
        const r = await api('/api/gsp/otp', gspReq);
        gspReq.requestId = r.requestId;
        $('#gS').innerHTML = `<p class="mut">${esc(r.message)}</p><label class="fl"><span>OTP</span><input id="gO" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label><button class="b ok" data-act="fetch2b">Fetch GSTR-2B</button>`;
        $('#gO').focus();
        return;
      }
      case 'fetch2b': {
        $('#gS').insertAdjacentHTML('beforeend', '<p class="mut" id="gW">Fetching…</p>');
        const r = await api('/api/gsp/gstr2b', { ...gspReq, otp: $('#gO').value.trim() });
        const target = S.uploads.find((x) => x.id === c.id);
        if (target) { target.gstr2b = r.rows; target.src = `2B pulled from GSTN (${r.source}) on ${now()}`; save(); }
        else c.gstr2b = r.rows;
        touch(); $('#modal').hidden = true;
        toast(`Pulled ${r.rows.length} invoices from GSTR-2B${r.source === 'sandbox' ? ' (sandbox data)' : ''}`);
        break;
      }
      case 'copy': return copyText(msg(gfind(id)), 'Message copied');
      case 'copyall': return copyText(groups().filter((g) => !sentAt(g)).map(msg).join('\n\n----------\n\n'), 'All unsent messages copied');
      case 'send': {
        const g = gfind(id);
        (S.sent[g.c.id] ??= {})[g.gstin] = now(); save();
        toast('Marked as sent: ' + g.supplier, () => { delete S.sent[g.c.id][g.gstin]; save(); });
        break;
      }
      case 'wasend': {
        const g = gfind(id);
        const to = S.phones[g.gstin];
        if (!to) return toast('Add the supplier\'s WhatsApp number first.');
        el.disabled = true; el.textContent = 'Sending…';
        const r = await api('/api/whatsapp/send', { to, ref: g.gid, context: ctxOf(g.c), group: { gstin: g.gstin, supplier: g.supplier, amount: g.amount, items: g.items } });
        (S.sent[g.c.id] ??= {})[g.gstin] = now() + ' via API'; save();
        S.serverLog.unshift(r);
        toast('Sent to ' + g.supplier + ' through the WhatsApp Business API');
        break;
      }
      case 'unsend': { const g = gfind(id); delete S.sent[g.c.id][g.gstin]; save(); break; }
      case 'trydemo': {
        const [b, t] = await Promise.all(['books.csv', 'gstr2b.csv'].map((f) => fetch('examples/' + f).then((r) => { if (!r.ok) throw new Error('Example files are not available here.'); return r.text(); })));
        addClient({ id: 'u' + Date.now(), name: 'Example: Shreeji Textiles', gstin: SAMPLES[0].gstin, period: 'November 2026', books: M.parseGrid(M.parseCsv(b)).rows, gstr2b: M.parseGrid(M.parseCsv(t)).rows, src: 'From examples/books.csv and examples/gstr2b.csv' });
        return;
      }
      case 'wipe':
        return modal('<h3>Delete all saved data?</h3><p>Uploaded clients, decisions, sent marks, supplier numbers and settings will be removed from this browser.</p><button class="b danger" data-act="wipeyes">Delete everything</button>');
      case 'wipeyes':
        try { localStorage.removeItem(KEY); } catch {}
        location.reload(); return;
      case 'close': $('#modal').hidden = true; return;
    }
    render();
  } catch (err) {
    if (el.dataset.act === 'wasend') { el.disabled = false; el.textContent = 'Send via WhatsApp API'; }
    const w = $('#gW'); if (w) w.remove();
    toast(err.message);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('tr.go')) e.target.click();
  if (e.key === 'Escape') $('#modal').hidden = true;
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q') { S.q = t.value; rClient(); }
  else if (t.id === 'firm') { S.settings.firm = t.value; save(); rRem(); }
  else if (t.dataset.ph) {
    S.phones[t.dataset.ph] = t.value; save();
    const card = t.closest('.card'), link = card.querySelector('a[data-wa]');
    link.href = M.whatsappLink(t.value, msg(gfind(link.dataset.wa)));
  }
});

$('#upf').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('#upMsg'), fb = $('#fB').files[0], ft = $('#fT').files[0];
  if (!fb || !ft) { out.textContent = 'Choose both files first.'; return; }
  out.textContent = 'Reading files…';
  try {
    const [b, t] = await Promise.all([readInvoices(fb), readInvoices(ft)]);
    const gstin = $('#uG').value.trim().toUpperCase() || t.gstin || '';
    addClient({
      id: 'u' + Date.now(), name: $('#uN').value.trim() || 'Uploaded client', gstin,
      period: $('#uP').value.trim() || periodText(t.period) || 'This period',
      books: b.rows, gstr2b: t.rows, src: `Books: ${b.info} · 2B: ${t.info}`,
    });
    out.textContent = '';
    e.target.reset();
  } catch (err) { out.textContent = err.message; }
});

$('#setf').addEventListener('submit', (e) => {
  e.preventDefault();
  const tol = Number($('#sTol').value), win = Number($('#sWin').value);
  Object.assign(S.settings, {
    firm: $('#sFirm').value.trim() || S.settings.firm,
    tolerance: tol >= 0 ? tol : 1, dateWindowDays: win >= 0 ? Math.round(win) : 3,
    showSamples: $('#sSamples').checked, apiKey: $('#sKey').value.trim(),
  });
  save(); touch(); toast('Settings saved'); render();
  if (S.server) loadServerLog();
});

/* ---------- start ---------- */
async function loadServerLog() {
  try { S.serverLog = (await api('/api/reminders')).items ?? []; if (S.view === 'rem') rRem(); } catch { /* key missing or wrong */ }
}
(async () => {
  render();
  try {
    const r = await fetch('api/health', { headers: { accept: 'application/json' } });
    const j = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : null;
    if (j?.ok) {
      S.server = j;
      $('#mode').textContent = `· Server mode: GSP ${j.gsp}, WhatsApp API ${j.whatsapp ? 'on' : 'off'}`;
      loadServerLog(); render();
    }
  } catch { /* static hosting: browser-only mode */ }
})();

// SPDX-License-Identifier: AGPL-3.0-only
// The reconciliation engine: purchase register (books) vs GSTR-2B.

import { cleanGstin, coreNumber, dayGap, invoiceKey, panOf, parseAmount, parseDate, round2 } from './normalize.js';

export const STATUS = Object.freeze({
  MATCHED: 'matched',
  CHECK: 'check',
  MISMATCH: 'mismatch',
  NOT_IN_2B: 'not_in_2b',
  NOT_IN_BOOKS: 'not_in_books',
});

export const STATUS_LABEL = {
  matched: 'Matched',
  check: 'Check match',
  mismatch: 'Tax mismatch',
  not_in_2b: 'Not in 2B',
  not_in_books: 'Not in books',
};

export const REASON_LABEL = {
  exact: 'Invoice numbers are identical',
  number: 'Same invoice number once prefixes, zeros and the financial year are removed',
  'amount-date': 'Same tax and date, different invoice number',
  gstin: 'Same supplier PAN and invoice, but a different GSTIN',
};

export const REASON_SHORT = {
  exact: 'Exact',
  number: 'Same number',
  'amount-date': 'Same tax and date',
  gstin: 'Other GSTIN, same PAN',
};

export const DEFAULTS = Object.freeze({ tolerance: 1, dateWindowDays: 3 });

/** Accepts loosely named fields and returns a clean invoice record. */
export function toInvoice(r = {}) {
  const tax = r.tax ?? r.total_tax ?? r.totalTax ??
    (['igst', 'cgst', 'sgst', 'cess'].some((k) => r[k] != null)
      ? ['igst', 'cgst', 'sgst', 'cess'].reduce((a, k) => a + parseAmount(r[k]), 0)
      : 0);
  return {
    gstin: cleanGstin(r.gstin ?? r.ctin ?? r.supplier_gstin),
    supplier: String(r.supplier ?? r.name ?? r.trade_name ?? '').trim(),
    invoice: String(r.invoice ?? r.invoice_no ?? r.inv ?? r.inum ?? '').trim(),
    date: parseDate(r.date ?? r.invoice_date ?? r.dt) ?? (r.date ? String(r.date) : null),
    tax: round2(parseAmount(tax)),
  };
}

const sideId = (x) => `${x.gstin}|${x.key}`;
/** Stable id for a books/2B pair: survives re-uploads of the same files. */
export const pairId = (b, t) => `${sideId(b)}~${sideId(t)}`;

function prepare(list, side) {
  const seen = new Map();
  return list.map((raw, idx) => {
    const r = toInvoice(raw);
    const x = { ...r, side, idx, key: invoiceKey(r.invoice), core: coreNumber(r.invoice), pan: panOf(r.gstin) };
    const id = sideId(x);
    x.duplicate = seen.has(id);
    seen.set(id, true);
    return x;
  });
}

/**
 * Reconcile books against GSTR-2B.
 * @param {object[]} books   purchase register rows: { gstin, supplier, invoice, date, tax }
 * @param {object[]} gstr2b  GSTR-2B B2B rows, same shape
 * @param {object}   [opts]
 * @param {number}   [opts.tolerance=1]      rupees of tax difference treated as a match
 * @param {number}   [opts.dateWindowDays=3] window for the amount + date pass
 * @param {Record<string,'confirm'|'reject'>} [opts.decisions] user decisions on fuzzy pairs, keyed by pairId
 * @returns {object[]} one row per books invoice and per unmatched 2B invoice
 */
export function reconcile(books, gstr2b, opts = {}) {
  const tol = opts.tolerance ?? DEFAULTS.tolerance;
  const win = opts.dateWindowDays ?? DEFAULTS.dateWindowDays;
  const decisions = opts.decisions ?? {};
  const B = prepare(books ?? [], 'books');
  const T = prepare(gstr2b ?? [], '2b');

  const byGstin = new Map();
  const byPan = new Map();
  for (const t of T) {
    if (!byGstin.has(t.gstin)) byGstin.set(t.gstin, []);
    byGstin.get(t.gstin).push(t);
    if (!byPan.has(t.pan)) byPan.set(t.pan, []);
    byPan.get(t.pan).push(t);
  }

  const used = new Set();
  const pairs = new Map(); // books idx -> { t, reason }
  const open = (b, t) => !used.has(t.idx) && decisions[pairId(b, t)] !== 'reject';
  const closest = (b, list) => list.sort((x, y) => Math.abs(b.tax - x.tax) - Math.abs(b.tax - y.tax) || dayGap(b.date, x.date) - dayGap(b.date, y.date))[0];

  const passes = [
    ['exact', (b) => (byGstin.get(b.gstin) ?? []).filter((t) => open(b, t) && t.key === b.key && b.key !== '')],
    ['number', (b) => (byGstin.get(b.gstin) ?? []).filter((t) => open(b, t) && t.core === b.core && b.core !== '')],
    ['amount-date', (b) => (byGstin.get(b.gstin) ?? []).filter((t) => open(b, t) && Math.abs(t.tax - b.tax) <= tol && dayGap(t.date, b.date) <= win)],
    ['gstin', (b) => (b.pan.length === 10 ? byPan.get(b.pan) ?? [] : []).filter((t) => open(b, t) && t.gstin !== b.gstin && (t.key === b.key || t.core === b.core))],
  ];
  for (const [reason, find] of passes) {
    for (const b of B) {
      if (pairs.has(b.idx)) continue;
      const t = closest(b, find(b));
      if (t) { used.add(t.idx); pairs.set(b.idx, { t, reason }); }
    }
  }

  const rows = [];
  for (const b of B) {
    const p = pairs.get(b.idx);
    if (!p) { rows.push(row(STATUS.NOT_IN_2B, null, b, null)); continue; }
    const id = pairId(b, p.t);
    const confirmed = decisions[id] === 'confirm';
    const diff = round2(b.tax - p.t.tax);
    const st = p.reason !== 'exact' && !confirmed ? STATUS.CHECK : Math.abs(diff) <= tol + 1e-9 ? STATUS.MATCHED : STATUS.MISMATCH;
    rows.push({ ...row(st, p.reason, b, p.t), id, confirmed, taxDiff: diff });
  }
  for (const t of T) if (!used.has(t.idx)) rows.push(row(STATUS.NOT_IN_BOOKS, null, null, t));
  for (const r of rows) r.atRisk = riskOf(r);
  return rows;
}

const pick = (x) => (x ? { invoice: x.invoice, date: x.date, tax: x.tax, gstin: x.gstin, supplier: x.supplier } : null);
function row(status, reason, b, t) {
  const s = b ?? t;
  return {
    status, reason, confirmed: false,
    id: b && t ? pairId(b, t) : b ? 'books:' + sideId(b) : '2b:' + sideId(t),
    gstin: s.gstin, supplier: s.supplier || t?.supplier || '',
    books: pick(b), gstr2b: pick(t),
    taxDiff: b && t ? round2(b.tax - t.tax) : null,
    duplicate: Boolean(b?.duplicate),
  };
}

/** Input tax credit at risk for one row: unreported invoices in full, short-reported tax by the shortfall. */
export function riskOf(r) {
  if (r.status === STATUS.NOT_IN_2B) return Math.max(0, r.books.tax);
  if (r.status === STATUS.MISMATCH) return Math.max(0, round2(r.books.tax - r.gstr2b.tax));
  return 0;
}

/** Totals for a reconciled client. */
export function summarize(rows) {
  const s = { total: rows.length, matched: 0, check: 0, mismatch: 0, not_in_2b: 0, not_in_books: 0, atRisk: 0, underReview: 0, booksTax: 0, gstr2bTax: 0, duplicates: 0 };
  for (const r of rows) {
    s[r.status]++;
    s.atRisk += r.atRisk;
    if (r.status === STATUS.CHECK) s.underReview += r.books.tax;
    if (r.books) s.booksTax += r.books.tax;
    if (r.gstr2b) s.gstr2bTax += r.gstr2b.tax;
    if (r.duplicate) s.duplicates++;
  }
  for (const k of ['atRisk', 'underReview', 'booksTax', 'gstr2bTax']) s[k] = round2(s[k]);
  s.matchedPct = s.total ? Math.round((s.matched / s.total) * 100) : 0;
  return s;
}

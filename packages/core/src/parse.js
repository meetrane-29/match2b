// SPDX-License-Identifier: AGPL-3.0-only
// Readers for the files CA firms actually have: CSV exports, Excel grids
// (purchase registers, Tally exports, the GSTR-2B Excel from the portal)
// and the GSTR-2B JSON from the portal.

import { GSTIN_SHAPE, cleanGstin, parseAmount, parseDate, round2 } from './normalize.js';

/** RFC 4180 CSV parser. Handles quotes, escaped quotes, CRLF and a BOM. Returns rows of strings. */
export function parseCsv(text) {
  const t = String(text ?? '').replace(/^﻿/, '');
  const delim = sniffDelimiter(t);
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function sniffDelimiter(t) {
  const head = t.split(/\r?\n/, 1)[0] ?? '';
  const count = (c) => head.split(c).length - 1;
  return [',', ';', '\t', '|'].sort((a, b) => count(b) - count(a))[0];
}

const RX = {
  gstin: /gstin|ctin|gst\s*no|gst\s*number/,
  supplier: /trade|legal name|supplier name|party name|particulars|vendor|^supplier$|^name$|^party$|ledger/,
  invoice: /invoice.*(number|no\b|no\.|num)|inv.*no\b|bill.*no|^invoice$|^inum$|document.*(no|number)|doc\s*no|ref.*no/,
  dateStrict: /invoice.*date|inv.*date|bill.*date|^date$|doc.*date|^dt$/,
  date: /date/,
  dateNot: /filing|irn|return|generat/,
  taxTotal: /^tax$|total tax|^tax[_ ]amount$|^itc$|^total[_ ]gst$|^gst amount$/,
  igst: /integrated|igst/,
  cgst: /central|cgst/,
  sgst: /state\/ut|state tax|sgst|utgst|ut tax/,
  cess: /cess/,
  notTax: /taxable|value|\brate\b|%|availab/,
};

/**
 * Turn a spreadsheet grid (array of rows) into invoice records.
 * Finds the header row that mentions GSTIN, joins two-row headers like the portal's
 * ("Invoice details" over "Invoice number"), then picks columns by name.
 * @returns {{ rows: object[], columns: Record<string,string>, headerRow: number, skipped: number }}
 */
export function parseGrid(grid) {
  const g = (grid ?? []).map((r) => (r ?? []).map((v) => (v == null ? '' : v)));
  const h = g.findIndex((r, i) => i < 30 && r.some((v) => RX.gstin.test(String(v).toLowerCase())));
  if (h < 0) throw new ParseError('No header row with a GSTIN column was found in the first 30 rows.');
  let H = g[h].map((v) => String(v).replace(/\s+/g, ' ').trim());
  let start = h + 1;
  const next = g[h + 1] ?? [];
  if (!next.some((v) => GSTIN_SHAPE.test(cleanGstin(v))) && next.some((v) => /invoice|tax|date|number|value/i.test(String(v)))) {
    let carry = '';
    H = H.map((v, i) => {
      if (v) carry = v;
      const sub = String(next[i] ?? '').replace(/\s+/g, ' ').trim();
      return sub ? `${v || carry} ${sub}`.trim() : v;
    });
    start = h + 2;
  }
  const lo = H.map((v) => v.toLowerCase());
  const find = (re, not) => lo.findIndex((v) => re.test(v) && !(not && not.test(v)));
  const col = {};
  col.gstin = find(RX.gstin);
  col.supplier = lo.findIndex((v, i) => i !== col.gstin && RX.supplier.test(v));
  col.invoice = find(RX.invoice, /date|type|value/);
  col.date = find(RX.dateStrict, RX.dateNot);
  if (col.date < 0) col.date = find(RX.date, RX.dateNot);
  const total = find(RX.taxTotal, RX.notTax);
  const parts = total >= 0 ? [total] : ['igst', 'cgst', 'sgst', 'cess'].map((k) => find(RX[k], RX.notTax)).filter((i) => i >= 0);
  if (col.invoice < 0) throw new ParseError('No invoice number column was found (looked for "Invoice number", "invoice_no", "Bill no" …).');
  if (!parts.length) throw new ParseError('No tax column was found (looked for "Tax", "Total tax", or IGST/CGST/SGST/Cess).');

  const rows = [];
  let skipped = 0;
  for (const r of g.slice(start)) {
    const gstin = cleanGstin(r[col.gstin]);
    const invoice = String(r[col.invoice] ?? '').trim();
    if (!GSTIN_SHAPE.test(gstin) || !invoice) { if (r.some((v) => String(v).trim())) skipped++; continue; }
    rows.push({
      gstin,
      supplier: col.supplier >= 0 ? String(r[col.supplier] ?? '').trim() : '',
      invoice,
      date: col.date >= 0 ? parseDate(r[col.date]) ?? (String(r[col.date] ?? '').trim() || null) : null,
      tax: round2(parts.reduce((a, i) => a + parseAmount(r[i]), 0)),
    });
  }
  const columns = {
    gstin: H[col.gstin],
    supplier: col.supplier >= 0 ? H[col.supplier] : null,
    invoice: H[col.invoice],
    date: col.date >= 0 ? H[col.date] : null,
    tax: parts.map((i) => H[i]).join(' + '),
  };
  return { rows, columns, headerRow: h, skipped };
}

/**
 * Read the GSTR-2B JSON downloaded from the GST portal (or fetched through a GSP).
 * Uses data.docdata.b2b[]: { ctin, trdnm, inv: [{ inum, dt, igst, cgst, sgst, cess }] }.
 * Amendment tables (b2ba) and credit/debit notes are left out: they need their own rules.
 */
export function parseGstr2bJson(input) {
  const j = typeof input === 'string' ? JSON.parse(input) : input;
  const data = j?.data ?? j;
  const b2b = data?.docdata?.b2b ?? data?.b2b;
  if (!Array.isArray(b2b)) throw new ParseError('This JSON has no docdata.b2b section. Is it a GSTR-2B file?');
  const rows = [];
  for (const s of b2b) {
    for (const inv of s.inv ?? []) {
      rows.push({
        gstin: cleanGstin(s.ctin),
        supplier: String(s.trdnm ?? '').trim(),
        invoice: String(inv.inum ?? '').trim(),
        date: parseDate(inv.dt),
        tax: round2(['igst', 'cgst', 'sgst', 'cess'].reduce((a, k) => a + parseAmount(inv[k]), 0)),
      });
    }
  }
  return { rows, gstin: data?.gstin ?? null, period: data?.rtnprd ?? null };
}

/** Choose the sheet to read from a workbook: "B2B" if present, otherwise the first sheet. */
export function pickSheet(names) {
  return names.find((n) => /^b2b$/i.test(n.trim())) ?? names.find((n) => /b2b/i.test(n) && !/b2ba|cdn/i.test(n)) ?? names[0];
}

/** Serialise invoice rows to the canonical CSV format: gstin,supplier,invoice_no,date,tax */
export function toCanonicalCsv(rows) {
  return ['gstin,supplier,invoice_no,date,tax', ...rows.map((r) => [r.gstin, r.supplier, r.invoice, r.date ?? '', r.tax].map(csvCell).join(','))].join('\n');
}

export const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export class ParseError extends Error {
  constructor(msg) { super(msg); this.name = 'ParseError'; }
}

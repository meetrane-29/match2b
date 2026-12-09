// SPDX-License-Identifier: AGPL-3.0-only
// Normalisation helpers: invoice numbers, GSTINs, dates and amounts.

const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Loose shape check: 2-digit state, 10-char PAN, entity code, 'Z', check char. */
export const GSTIN_SHAPE = /^\d{2}[A-Z0-9]{10}[0-9A-Z]Z[0-9A-Z]$/;

/** Checksum character for the first 14 characters of a GSTIN (GSTN's base-36 Luhn variant). */
export function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = B36.indexOf(first14[i]);
    if (v < 0) return null;
    const p = v * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return B36[(36 - (sum % 36)) % 36];
}

/**
 * Validate a GSTIN.
 * @returns {{ valid: boolean, shape: boolean, checksum: boolean, state: string|null, pan: string|null }}
 */
export function validateGstin(input) {
  const g = cleanGstin(input);
  const shape = GSTIN_SHAPE.test(g);
  const checksum = shape && gstinCheckChar(g.slice(0, 14)) === g[14];
  return { valid: shape && checksum, shape, checksum, state: shape ? g.slice(0, 2) : null, pan: shape ? g.slice(2, 12) : null };
}

export const cleanGstin = (v) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
export const panOf = (gstin) => cleanGstin(gstin).slice(2, 12);

/** Exact comparison key: upper case, only letters and digits. "inv/0042 " -> "INV0042" */
export const invoiceKey = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * The "core number" of an invoice: what a human would read as the invoice number.
 * - strips a trailing financial year such as 25-26, 2025-26 or 2025/2026
 * - takes the last run of digits and drops leading zeros
 * INV/0042 -> 42, BS/118/25-26 -> 118, GCC/26-27/1187 -> 1187, SC/2026/0333 -> 333
 * Invoices with no digits fall back to the exact key.
 */
export function coreNumber(v) {
  let t = String(v ?? '').toUpperCase().trim();
  const fy = t.match(/[\/\-\s_](?:20)?(\d{2})[-\/](?:20)?(\d{2})$/);
  if (fy && Number(fy[2]) === (Number(fy[1]) + 1) % 100) t = t.slice(0, fy.index);
  const runs = t.match(/\d+/g);
  if (!runs) return invoiceKey(t);
  const last = runs[runs.length - 1].replace(/^0+(?=\d)/, '');
  return last;
}

/** Parse an amount: numbers pass through; strings lose ₹, commas, spaces; "(12.50)" is negative. */
export function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v ?? '').trim();
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
  s = s.replace(/[₹,\s()]|rs\.?|inr/gi, '').replace(/^-/, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? (neg ? -n : n) : 0;
}

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const pad = (n) => String(n).padStart(2, '0');

/**
 * Parse an invoice date into YYYY-MM-DD, or null.
 * Accepts Excel serial numbers, Date objects, dd-mm-yyyy, dd/mm/yy, yyyy-mm-dd and 1-Nov-2026.
 */
export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Math.round((v - 25569) * 864e5));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
  if (m) return ok(year(m[3]), +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3})[A-Za-z]*[-\s\/,]+(\d{2,4})$/);
  if (m && MON[m[2].toUpperCase()]) return ok(year(m[3]), MON[m[2].toUpperCase()], +m[1]);
  return null;
}
const year = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
function ok(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** Days between two YYYY-MM-DD strings, or Infinity if either is missing. */
export function dayGap(a, b) {
  if (!a || !b) return Infinity;
  return Math.abs(Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5;
}

/** Display a YYYY-MM-DD date the Indian way: 04-11-2026. Anything else is returned as is. */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso ?? '');
}

/** ₹1,23,456.78 */
export function formatINR(n, decimals = 2) {
  const v = Number(n) || 0;
  return (v < 0 ? '−' : '') + '₹' + Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

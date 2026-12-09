import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, reportCsv, reminderGroups, reminderText, reminderTemplateParams, whatsappLink, parseCsv } from '../src/index.js';

const A = '24AAFCB4821K1ZE', B = '24ABJPB7710M1ZQ';
const inv = (gstin, invoice, tax, supplier) => ({ gstin, invoice, tax, date: '2026-11-04', supplier });
const rows = reconcile(
  [inv(A, 'INV/1', 1000, 'Balaji'), inv(A, 'INV/2', 500, 'Balaji'), inv(B, 'B9', 300, 'Bhavani'), inv(B, 'B10', 100, 'Bhavani')],
  [inv(B, 'B9', 200, 'Bhavani'), inv(B, 'B10', 100, 'Bhavani')],
);
const ctx = { client: 'Shreeji Textiles', clientGstin: '24AAKCS4410P1ZX', period: 'November 2026', firm: 'Mehta and Associates' };

test('reminders group by supplier, largest first, only rows with credit at risk', () => {
  const g = reminderGroups(rows);
  assert.deepEqual(g.map((x) => [x.supplier, x.items.length, x.amount]), [['Balaji', 2, 1500], ['Bhavani', 1, 100]]);
});

test('reminder text lists every invoice and the total', () => {
  const t = reminderText(reminderGroups(rows)[0], ctx);
  assert.match(t, /INV\/1 dated 04-11-2026, tax ₹1,000.00: not in GSTR-2B/);
  assert.match(t, /Input tax credit at risk: ₹1,500.00/);
  assert.match(t, /Mehta and Associates$/);
});

test('WhatsApp template params have no new lines and a capped invoice list', () => {
  const many = { gstin: A, supplier: 'Balaji', amount: 99999, items: Array.from({ length: 200 }, (_, i) => ({ status: 'not_in_2b', atRisk: 100, books: { invoice: 'INV/' + i, tax: 100 } })) };
  const p = reminderTemplateParams(many, { ...ctx, firm: 'Line one\nLine two' });
  assert.equal(p.length, 6);
  for (const s of p) assert.doesNotMatch(s, /[\n\t]| {4,}/);
  assert.ok(p[4].length <= 700);
  assert.match(p[4], /and \d+ more$/);
  assert.equal(p[1], 'Line one Line two');
});

test('click-to-chat links add the India prefix to 10-digit numbers', () => {
  assert.equal(whatsappLink('98250 12345', 'hi there'), 'https://wa.me/919825012345?text=hi%20there');
  assert.equal(whatsappLink('', 'x'), 'https://wa.me/?text=x');
  assert.equal(whatsappLink('+91 98250 12345', 'x'), 'https://wa.me/919825012345?text=x');
});

test('CSV report has a header and one line per row', () => {
  const lines = parseCsv(reportCsv(rows));
  assert.equal(lines.length, rows.length + 1);
  assert.equal(lines[0][0], 'Status');
  assert.ok(lines.some((l) => l[0] === 'Tax mismatch' && l[12] === '100'));
});

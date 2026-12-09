import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, summarize, STATUS } from '../src/index.js';

const A = '24AAFCB4821K1ZE';
const A2 = '27AAFCB4821K1ZA'; // same PAN, other state
const B = '24ABJPB7710M1ZQ';
const inv = (gstin, invoice, tax, date = '2026-11-04', supplier = 'Supplier') => ({ gstin, invoice, tax, date, supplier });
const only = (rows, s) => rows.filter((r) => r.status === s);

test('identical invoice numbers match exactly', () => {
  const rows = reconcile([inv(A, 'INV/0042', 1000)], [inv(A, 'inv-0042', 1000)]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, STATUS.MATCHED);
  assert.equal(rows[0].reason, 'exact');
});

test('fuzzy number match needs a decision, then follows the tax', () => {
  const books = [inv(A, '42', 1000)], b2b = [inv(A, 'INV/0042', 1000)];
  const [r] = reconcile(books, b2b);
  assert.equal(r.status, STATUS.CHECK);
  assert.equal(r.reason, 'number');
  assert.equal(r.atRisk, 0);
  const [c] = reconcile(books, b2b, { decisions: { [r.id]: 'confirm' } });
  assert.equal(c.status, STATUS.MATCHED);
  assert.equal(c.confirmed, true);
});

test('rejecting a fuzzy match splits it into not-in-2B and not-in-books', () => {
  const books = [inv(A, '118', 500)], b2b = [inv(A, 'BS/118/26-27', 500, '2026-11-20')];
  const [r] = reconcile(books, b2b);
  const rows = reconcile(books, b2b, { decisions: { [r.id]: 'reject' } });
  assert.equal(only(rows, STATUS.NOT_IN_2B).length, 1);
  assert.equal(only(rows, STATUS.NOT_IN_BOOKS).length, 1);
  assert.equal(summarize(rows).atRisk, 500);
});

test('a rupee of tax difference is tolerated, more is a mismatch with the shortfall at risk', () => {
  const rows = reconcile([inv(A, 'X1', 1000), inv(A, 'X2', 1000), inv(A, 'X3', 1000)], [inv(A, 'X1', 999.4), inv(A, 'X2', 999), inv(A, 'X3', 750)]);
  assert.deepEqual(rows.map((r) => r.status), [STATUS.MATCHED, STATUS.MATCHED, STATUS.MISMATCH]);
  assert.equal(rows[2].atRisk, 250);
  assert.equal(rows[2].taxDiff, 250);
});

test('tolerance is configurable', () => {
  const [r] = reconcile([inv(A, 'X1', 1000)], [inv(A, 'X1', 995)], { tolerance: 10 });
  assert.equal(r.status, STATUS.MATCHED);
});

test('extra 2B tax is a mismatch but not credit at risk', () => {
  const [r] = reconcile([inv(A, 'X1', 1000)], [inv(A, 'X1', 1200)]);
  assert.equal(r.status, STATUS.MISMATCH);
  assert.equal(r.atRisk, 0);
});

test('matching never crosses suppliers', () => {
  const rows = reconcile([inv(A, '42', 100)], [inv(B, '42', 100)]);
  assert.equal(only(rows, STATUS.NOT_IN_2B).length, 1);
  assert.equal(only(rows, STATUS.NOT_IN_BOOKS).length, 1);
});

test('same tax and date with a typo in the number is offered as a check', () => {
  const [r] = reconcile([inv(A, 'GCC/1178', 4321.5, '2026-11-10')], [inv(A, 'GCC/26-27/1187', 4321.5, '2026-11-11')]);
  assert.equal(r.status, STATUS.CHECK);
  assert.equal(r.reason, 'amount-date');
});

test('same PAN under another state GSTIN is offered as a check', () => {
  const [r] = reconcile([inv(A, 'INV/77', 900)], [inv(A2, '77', 900, '2026-12-30')]);
  assert.equal(r.status, STATUS.CHECK);
  assert.equal(r.reason, 'gstin');
  assert.equal(r.gstr2b.gstin, A2);
});

test('with two candidates the closest tax wins', () => {
  const rows = reconcile([inv(A, '42', 1000)], [inv(A, 'INV/0042', 300, '2026-11-01'), inv(A, '0042', 1000, '2026-11-01')]);
  const pair = rows.find((r) => r.books);
  assert.equal(pair.gstr2b.tax, 1000);
});

test('each 2B invoice is used once', () => {
  const rows = reconcile([inv(A, '42', 100), inv(A, '42', 100)], [inv(A, '42', 100)]);
  assert.equal(only(rows, STATUS.MATCHED).length, 1);
  assert.equal(only(rows, STATUS.NOT_IN_2B).length, 1);
  assert.equal(rows.filter((r) => r.duplicate).length, 1);
});

test('decision ids survive re-ordering of the files', () => {
  const books = [inv(A, '42', 100), inv(B, '7', 50)], b2b = [inv(B, 'Z/7', 50), inv(A, 'INV/0042', 100)];
  const first = reconcile(books, b2b);
  const decisions = Object.fromEntries(first.map((r) => [r.id, 'confirm']));
  const again = reconcile([...books].reverse(), [...b2b].reverse(), { decisions });
  assert.ok(again.every((r) => r.status === STATUS.MATCHED));
});

test('loosely named and string fields are accepted', () => {
  const [r] = reconcile([{ GSTIN: 'x', gstin: ' 24aafcb4821k1ze ', invoice_no: '42', igst: '₹100', cgst: '', tax: undefined, date: '04/11/2026' }], [inv(A, '42', 100)]);
  assert.equal(r.status, STATUS.MATCHED);
  assert.equal(r.books.date, '2026-11-04');
});

test('summary adds up', () => {
  const rows = reconcile(
    [inv(A, 'X1', 100), inv(A, '2', 200), inv(A, 'X3', 300), inv(A, 'X4', 400)],
    [inv(A, 'X1', 100), inv(A, 'INV/2', 200), inv(A, 'X3', 250), inv(B, 'Y', 50)],
  );
  const s = summarize(rows);
  assert.equal(s.total, 5);
  assert.equal(s.matched, 1);
  assert.equal(s.check, 1);
  assert.equal(s.mismatch, 1);
  assert.equal(s.not_in_2b, 1);
  assert.equal(s.not_in_books, 1);
  assert.equal(s.atRisk, 450);
  assert.equal(s.underReview, 200);
});

test('empty inputs are fine', () => {
  assert.deepEqual(reconcile([], []), []);
  assert.deepEqual(reconcile(undefined, undefined), []);
});

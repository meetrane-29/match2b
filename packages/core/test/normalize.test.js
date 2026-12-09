import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coreNumber, invoiceKey, parseAmount, parseDate, validateGstin, gstinCheckChar, formatINR, dayGap } from '../src/index.js';

test('coreNumber reads invoice numbers the way an accountant does', () => {
  const cases = {
    'INV/0042': '42', '42': '42', '0042': '42',
    'BS/118/25-26': '118', 'BS/118/2025-26': '118', 'BS/118/2025-2026': '118', '118/26-27': '118',
    'GCC/26-27/1187': '1187', 'GCC/1187': '1187',
    'OL2627/0815': '815', 'SC/2026/0333': '333', 'NPM-26-27-512': '512',
    'RE-77': '77', 'RE/26-27/77': '77', 'SK-2291': '2291', 'ABC': 'ABC', '0': '0',
  };
  for (const [input, want] of Object.entries(cases)) assert.equal(coreNumber(input), want, input);
});

test('coreNumber does not strip things that only look like a year', () => {
  assert.equal(coreNumber('INV/24-26'), '26'); // 24 -> 26 is not a financial year
  assert.equal(coreNumber('2026/1234'), '1234');
});

test('invoiceKey ignores case, spaces and punctuation', () => {
  assert.equal(invoiceKey(' inv / 0042 '), 'INV0042');
  assert.equal(invoiceKey('INV-0042'), invoiceKey('inv0042'));
});

test('parseAmount handles rupee strings, commas, brackets and numbers', () => {
  assert.equal(parseAmount('₹1,23,456.50'), 123456.5);
  assert.equal(parseAmount('Rs. 500'), 500);
  assert.equal(parseAmount('(120.25)'), -120.25);
  assert.equal(parseAmount(' -5 '), -5);
  assert.equal(parseAmount(42), 42);
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount('n/a'), 0);
});

test('parseDate understands the date formats CA firms receive', () => {
  assert.equal(parseDate('04-11-2026'), '2026-11-04');
  assert.equal(parseDate('4/11/26'), '2026-11-04');
  assert.equal(parseDate('2026-11-04'), '2026-11-04');
  assert.equal(parseDate('4-Nov-2026'), '2026-11-04');
  assert.equal(parseDate('04 November 2026'), '2026-11-04');
  assert.equal(parseDate(46330), '2026-11-04'); // Excel serial
  assert.equal(parseDate('31-13-2026'), null);
  assert.equal(parseDate(''), null);
});

test('GSTIN checksum matches GSTN published examples', () => {
  assert.equal(gstinCheckChar('27AAPFU0939F1Z'), 'V');
  assert.equal(gstinCheckChar('29AAGCB7383J1Z'), '4');
  assert.deepEqual(validateGstin('27aapfu0939f1zv'), { valid: true, shape: true, checksum: true, state: '27', pan: 'AAPFU0939F' });
  assert.equal(validateGstin('27AAPFU0939F1ZX').checksum, false);
  assert.equal(validateGstin('27AAPFU0939F').shape, false);
});

test('formatINR groups digits the Indian way', () => {
  assert.equal(formatINR(1234567.5), '₹12,34,567.50');
  assert.equal(formatINR(-420, 0), '−₹420');
});

test('dayGap', () => {
  assert.equal(dayGap('2026-11-01', '2026-11-04'), 3);
  assert.equal(dayGap(null, '2026-11-04'), Infinity);
});

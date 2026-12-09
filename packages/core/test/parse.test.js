import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv, parseGrid, parseGstr2bJson, pickSheet, toCanonicalCsv, ParseError, reconcile, summarize } from '../src/index.js';

const fixture = (f) => new URL('../../../examples/' + f, import.meta.url);

test('CSV: quotes, escaped quotes, CRLF, BOM, blank lines', () => {
  const rows = parseCsv('﻿a,b,c\r\n"x, y","he said ""hi""",3\r\n\r\nlast,,\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['x, y', 'he said "hi"', '3'], ['last', '', '']]);
});

test('CSV: semicolon and tab files are detected', () => {
  assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});

test('grid: canonical columns', () => {
  const { rows, columns } = parseGrid(parseCsv('gstin,supplier,invoice_no,date,tax\n24AAFCB4821K1ZE,Balaji,INV/0042,04-11-2026,"1,200.50"\n'));
  assert.deepEqual(rows, [{ gstin: '24AAFCB4821K1ZE', supplier: 'Balaji', invoice: 'INV/0042', date: '2026-11-04', tax: 1200.5 }]);
  assert.equal(columns.tax, 'tax');
});

test('grid: GSTR-2B portal layout with title rows and a two-row header', () => {
  const grid = [
    ['Goods and Services Tax - GSTR-2B'], [''], ['Taxable inward supplies received from registered persons'],
    ['GSTIN of supplier', 'Trade/Legal name', 'Invoice details', '', '', '', 'Place of supply', 'Supply Attract Reverse Charge', 'Taxable Value (₹)', 'Tax Amount', '', '', '', 'GSTR-1/IFF/GSTR-5 Period', 'GSTR-1/IFF/GSTR-5 Filing Date', 'ITC Availability'],
    ['', '', 'Invoice number', 'Invoice type', 'Invoice Date', 'Invoice Value(₹)', '', '', '', 'Integrated Tax(₹)', 'Central Tax(₹)', 'State/UT Tax(₹)', 'Cess(₹)', '', '', ''],
    ['24AAFCB4821K1ZE', 'BALAJI STEEL TRADERS', 'INV/0042', 'Regular', '04/11/2026', 11800, 'Gujarat', 'No', 10000, 0, 900, 900, 0, 'Nov-2026', '11/12/2026', 'Yes'],
    ['27AACCO5561R1ZK', 'OM LOGISTICS', 'OL2627/0815', 'Regular', '05/11/2026', 5900, 'Gujarat', 'No', 5000, 900, 0, 0, 0, 'Nov-2026', '10/12/2026', 'Yes'],
    ['Total', '', '', '', '', '', '', '', '', 900, 900, 900, 0],
  ];
  const { rows, columns, skipped } = parseGrid(grid);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { gstin: '24AAFCB4821K1ZE', supplier: 'BALAJI STEEL TRADERS', invoice: 'INV/0042', date: '2026-11-04', tax: 1800 });
  assert.equal(rows[1].tax, 900);
  assert.equal(columns.invoice, 'Invoice details Invoice number');
  assert.equal(columns.date, 'Invoice details Invoice Date');
  assert.match(columns.tax, /Integrated.*Central.*State.*Cess/);
  assert.equal(skipped, 1);
});

test('grid: Tally-style purchase register', () => {
  const grid = [
    ['Shreeji Textiles'], ['Purchase Register'], ['1-Nov-2026 to 30-Nov-2026'],
    ['Date', 'Particulars', 'Voucher No.', 'Supplier Invoice No.', 'Party GSTIN/UIN', 'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State Tax Amount', 'Gross Total'],
    ['4-Nov-2026', 'Balaji Steel Traders', '101', '42', '24AAFCB4821K1ZE', 10000, '', 900, 900, 11800],
  ];
  const { rows, columns } = parseGrid(grid);
  assert.deepEqual(rows, [{ gstin: '24AAFCB4821K1ZE', supplier: 'Balaji Steel Traders', invoice: '42', date: '2026-11-04', tax: 1800 }]);
  assert.equal(columns.invoice, 'Supplier Invoice No.');
});

test('grid: helpful errors', () => {
  assert.throws(() => parseGrid([['a', 'b'], [1, 2]]), ParseError);
  assert.throws(() => parseGrid([['gstin', 'tax'], ['24AAFCB4821K1ZE', 1]]), /invoice number/);
  assert.throws(() => parseGrid([['gstin', 'invoice_no'], ['24AAFCB4821K1ZE', 1]]), /tax column/);
});

test('GSTR-2B portal JSON', () => {
  const { rows, gstin, period } = parseGstr2bJson(readFileSync(fixture('gstr2b-portal-sample.json'), 'utf8'));
  assert.equal(gstin, '24AAKCS4410P1ZX');
  assert.equal(period, '112026');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { gstin: '24AAFCB4821K1ZE', supplier: 'BALAJI STEEL TRADERS', invoice: 'INV/0042', date: '2026-11-04', tax: 1800 });
  assert.throws(() => parseGstr2bJson('{"data":{}}'), ParseError);
});

test('example CSVs in the repo reconcile end to end', () => {
  const read = (f) => parseGrid(parseCsv(readFileSync(new URL('../../../examples/' + f, import.meta.url), 'utf8'))).rows;
  const rows = reconcile(read('books.csv'), read('gstr2b.csv'));
  const s = summarize(rows);
  assert.ok(s.total > 20);
  assert.ok(s.matched > 0 && s.check > 0 && s.not_in_2b > 0 && s.atRisk > 0);
});

test('pickSheet prefers B2B', () => {
  assert.equal(pickSheet(['Read me', 'ITC Available', 'B2B', 'B2BA', 'B2B-CDNR']), 'B2B');
  assert.equal(pickSheet(['Sheet1']), 'Sheet1');
});

test('canonical CSV round-trips', () => {
  const rows = [{ gstin: '24AAFCB4821K1ZE', supplier: 'A, "B" & Co', invoice: '42', date: '2026-11-04', tax: 10 }];
  assert.deepEqual(parseGrid(parseCsv(toCanonicalCsv(rows))).rows, rows);
});

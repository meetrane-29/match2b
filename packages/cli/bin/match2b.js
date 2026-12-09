#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// match2b CLI: reconcile a purchase register against GSTR-2B from the terminal.

import { readFile, writeFile } from 'node:fs/promises';
import { extname, basename } from 'node:path';
import { parseArgs } from 'node:util';
import {
  parseCsv, parseGrid, parseGstr2bJson, pickSheet, reconcile, summarize, reportCsv,
  reminderGroups, reminderText, formatINR, formatDate, STATUS_LABEL, REASON_SHORT,
} from '@match2b/core';

const HELP = `match2b — GSTR-2B reconciliation for CA firms

Usage
  match2b reconcile <books> <gstr2b> [options]
  match2b inspect <file>
  match2b demo

Files
  .csv / .txt   any export with a GSTIN, invoice number and tax column
  .xlsx / .xls  purchase registers, Tally exports, the GSTR-2B Excel from the portal
                (needs SheetJS: npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz)
  .json         the GSTR-2B JSON from the portal

Options
  -t, --tolerance <₹>     tax difference treated as a match (default 1)
  -o, --out <file>        write the full report as CSV
  -r, --reminders <file>  write supplier reminder messages as text
      --json              print the result as JSON instead of a summary
      --client <name>     client name for reminders
      --period <text>     return period for reminders, e.g. "November 2026"
      --firm <name>       your firm's name for reminders
      --decisions <file>  JSON of { "<row id>": "confirm" | "reject" }
  -h, --help

Exit code is 0 when nothing is at risk, 2 when credit is at risk, 1 on errors.`;

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const red = c('31'), green = c('32'), yellow = c('33'), bold = c('1'), dim = c('2');

export async function readInvoices(file) {
  const ext = extname(file).toLowerCase();
  if (ext === '.json') {
    const j = JSON.parse(await readFile(file, 'utf8'));
    if (Array.isArray(j)) return { rows: j, info: `${basename(file)}: ${j.length} rows (JSON array)` };
    const { rows } = parseGstr2bJson(j);
    return { rows, info: `${basename(file)}: ${rows.length} B2B invoices (GSTR-2B JSON)` };
  }
  let grid, sheet = '';
  if (ext === '.xlsx' || ext === '.xls' || ext === '.xlsm') {
    let XLSX;
    try { XLSX = await import('xlsx'); } catch {
      throw new Error('Reading Excel needs SheetJS. Install it with:\n  npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nor save the sheet as CSV.');
    }
    const X = XLSX.default ?? XLSX;
    const wb = X.read(await readFile(file), { type: 'buffer' });
    sheet = pickSheet(wb.SheetNames);
    grid = X.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: '' });
  } else {
    grid = parseCsv(await readFile(file, 'utf8'));
  }
  const p = parseGrid(grid);
  const cols = Object.values(p.columns).filter(Boolean).join(', ');
  return { rows: p.rows, info: `${basename(file)}${sheet ? ' › ' + sheet : ''}: ${p.rows.length} rows (${cols})${p.skipped ? `, ${p.skipped} skipped` : ''}` };
}

function table(rows, widths) {
  return rows.map((r) => r.map((v, i) => {
    const s = String(v ?? '');
    const w = widths[i];
    return i === widths.length - 1 ? s.padStart(w) : s.length > w ? s.slice(0, w - 1) + '…' : s.padEnd(w);
  }).join('  ')).join('\n');
}

function printSummary(rows, files) {
  const s = summarize(rows);
  const out = [];
  out.push('', bold('Match2B') + dim('  ' + files.join('  ·  ')), '');
  out.push(`  ${s.atRisk > 0 ? red(bold(formatINR(s.atRisk))) : green(bold(formatINR(0)))}  credit at risk`);
  out.push(`  ${String(s.matched).padStart(5)}  ${green('matched')} (${s.matchedPct}%)`);
  out.push(`  ${String(s.check).padStart(5)}  ${yellow('check match')} — fuzzy, needs a decision (${formatINR(s.underReview)} under review)`);
  out.push(`  ${String(s.mismatch).padStart(5)}  ${red('tax mismatch')}`);
  out.push(`  ${String(s.not_in_2b).padStart(5)}  ${red('not in 2B')}`);
  out.push(`  ${String(s.not_in_books).padStart(5)}  ${dim('not in books')}`);
  if (s.duplicates) out.push(`  ${String(s.duplicates).padStart(5)}  ${yellow('duplicate invoices in books')}`);
  const top = rows.filter((r) => r.atRisk > 0).sort((a, b) => b.atRisk - a.atRisk).slice(0, 10);
  if (top.length) {
    out.push('', bold('  Largest credit at risk'));
    out.push(table([['Status', 'Supplier', 'Invoice', 'Date', 'At risk'], ...top.map((r) => [STATUS_LABEL[r.status], r.supplier || r.gstin, r.books.invoice, formatDate(r.books.date), formatINR(r.atRisk)])], [13, 28, 16, 10, 14]).replace(/^/gm, '  '));
  }
  const checks = rows.filter((r) => r.status === 'check').slice(0, 10);
  if (checks.length) {
    out.push('', bold('  Fuzzy matches to confirm'));
    out.push(table([['Books', '2B', 'Why', 'Tax diff'], ...checks.map((r) => [r.books.invoice, r.gstr2b.invoice, REASON_SHORT[r.reason], formatINR(r.taxDiff)])], [16, 18, 22, 12]).replace(/^/gm, '  '));
  }
  out.push('');
  console.log(out.join('\n'));
}

export async function main(argv) {
  const { values: o, positionals: [cmd, ...files] } = parseArgs({
    args: argv, allowPositionals: true,
    options: {
      tolerance: { type: 'string', short: 't' }, out: { type: 'string', short: 'o' }, reminders: { type: 'string', short: 'r' },
      json: { type: 'boolean' }, client: { type: 'string' }, period: { type: 'string' }, firm: { type: 'string' },
      decisions: { type: 'string' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (o.help || !cmd) { console.log(HELP); return 0; }

  if (cmd === 'inspect') {
    if (!files[0]) throw new Error('inspect needs a file');
    const r = await readInvoices(files[0]);
    console.log(r.info);
    console.log(JSON.stringify(r.rows.slice(0, 5), null, 2));
    return 0;
  }

  if (cmd === 'demo') {
    const ex = (f) => new URL(`../../../examples/${f}`, import.meta.url).pathname;
    return main(['reconcile', ex('books.csv'), ex('gstr2b.csv'), '--client', 'Shreeji Textiles', '--period', 'November 2026', ...argv.slice(1)]);
  }

  if (cmd !== 'reconcile') throw new Error(`Unknown command "${cmd}". Try match2b --help`);
  if (files.length !== 2) throw new Error('reconcile needs two files: <books> <gstr2b>');
  const [b, t] = await Promise.all(files.map(readInvoices));
  const decisions = o.decisions ? JSON.parse(await readFile(o.decisions, 'utf8')) : {};
  const tolerance = o.tolerance != null ? Number(o.tolerance) : undefined;
  if (tolerance != null && !(tolerance >= 0)) throw new Error('--tolerance must be a number of rupees, 0 or more');
  const rows = reconcile(b.rows, t.rows, { tolerance, decisions });

  if (o.out) await writeFile(o.out, reportCsv(rows) + '\n');
  if (o.reminders) {
    const ctx = { client: o.client ?? 'our client', period: o.period ?? 'this return period', firm: o.firm ?? 'Your CA' };
    await writeFile(o.reminders, reminderGroups(rows).map((g) => reminderText(g, ctx)).join('\n\n' + '-'.repeat(40) + '\n\n') + '\n');
  }
  if (o.json) console.log(JSON.stringify({ summary: summarize(rows), rows }, null, 2));
  else {
    printSummary(rows, [b.info, t.info]);
    if (o.out) console.log(dim(`  Report written to ${o.out}`));
    if (o.reminders) console.log(dim(`  Reminders written to ${o.reminders}`));
  }
  return summarize(rows).atRisk > 0 ? 2 : 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('match2b') || process.argv[1]?.endsWith('match2b.js')) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    console.error(red('Error: ') + err.message);
    process.exitCode = 1;
  });
}

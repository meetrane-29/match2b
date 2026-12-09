import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const bin = new URL('../bin/match2b.js', import.meta.url).pathname;
const ex = (f) => new URL('../../../examples/' + f, import.meta.url).pathname;
const run = (args) => new Promise((res) => execFile(process.execPath, [bin, ...args], { env: { ...process.env, NO_COLOR: '1' } }, (err, stdout, stderr) => res({ code: err?.code ?? 0, stdout, stderr })));

test('reconcile prints a summary, writes the report and reminders, exits 2 when credit is at risk', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'm2b-'));
  const out = join(dir, 'r.csv'), rem = join(dir, 'r.txt');
  const r = await run(['reconcile', ex('books.csv'), ex('gstr2b.csv'), '-o', out, '-r', rem, '--client', 'Shreeji Textiles', '--period', 'November 2026', '--firm', 'Test CA']);
  assert.equal(r.code, 2, r.stderr);
  assert.match(r.stdout, /credit at risk/);
  assert.match(r.stdout, /Fuzzy matches to confirm/);
  assert.match(await readFile(out, 'utf8'), /^Status,Match basis/);
  assert.match(await readFile(rem, 'utf8'), /Shreeji Textiles .*November 2026/);
});

test('--json returns rows and a summary', async () => {
  const r = await run(['demo', '--json']);
  const j = JSON.parse(r.stdout);
  assert.ok(j.rows.length > 20);
  assert.equal(typeof j.summary.atRisk, 'number');
});

test('help and errors', async () => {
  assert.match((await run(['--help'])).stdout, /Usage/);
  const e = await run(['reconcile', ex('books.csv')]);
  assert.equal(e.code, 1);
  assert.match(e.stderr, /needs two files/);
});

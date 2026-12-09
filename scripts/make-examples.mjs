// Regenerates examples/*.csv from the deterministic sample data.
// Usage: node scripts/make-examples.mjs
import { writeFileSync } from 'node:fs';
import { sampleClient } from '../examples/sample-data.js';
import { toCanonicalCsv } from '../packages/core/src/index.js';

const c = sampleClient(0);
const out = (f, s) => writeFileSync(new URL('../examples/' + f, import.meta.url), s + '\n');
out('books.csv', toCanonicalCsv(c.books));
out('gstr2b.csv', toCanonicalCsv(c.gstr2b));
console.log(`examples/books.csv (${c.books.length} rows) and examples/gstr2b.csv (${c.gstr2b.length} rows) for ${c.name}`);

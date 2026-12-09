// Builds a static copy of the web app into _site/ for GitHub Pages or any static host.
// Usage: node scripts/build-web.mjs [outDir]
import { cp, mkdir, rm } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const out = new URL((process.argv[2] ?? '_site').replace(/\/?$/, '/'), root);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL('web/', root), out, { recursive: true });
await cp(new URL('packages/core/src/', root), new URL('packages/core/src/', out), { recursive: true });
for (const f of ['sample-data.js', 'books.csv', 'gstr2b.csv', 'gstr2b-portal-sample.json']) {
  await cp(new URL('examples/' + f, root), new URL('examples/' + f, out));
}
await cp(new URL('docs/assets/', root), new URL('docs/assets/', out), { recursive: true }).catch(() => {});
console.log('Static site written to', out.pathname);

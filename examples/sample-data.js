// SPDX-License-Identifier: AGPL-3.0-only
// Deterministic sample data: fictional clients and suppliers with realistic invoice-number habits.
// Every name here is invented. GSTINs are generated with valid checksums so validation passes,
// and do not refer to real businesses.

import { gstinCheckChar } from '../packages/core/src/normalize.js';

const pad = (n, w) => String(n).padStart(w, '0');
const g = (s14) => s14 + gstinCheckChar(s14);

/** t = how the supplier's invoice number appears in GSTR-2B, b = how the accountant typed it in the books */
export const SUPPLIERS = [
  ['Balaji Steel Traders', g('24AAFCB4821K1Z'), (n) => 'INV/' + pad(n, 4), (n) => String(n)],
  ['Bhavani Sales Agency', g('24ABJPB7710M1Z'), (n) => 'BS/' + n + '/26-27', (n) => String(n)],
  ['Shiv Krupa Packaging', g('24AEHFS3392D1Z'), (n) => 'SK-' + (2000 + n)],
  ['Om Logistics', g('27AACCO5561R1Z'), (n) => 'OL2627/' + pad(n, 4), (n) => String(n)],
  ['Gujarat Chemicals Corp', g('24AABCG9012H1Z'), (n) => 'GCC/26-27/' + n, (n) => 'GCC/' + n],
  ['Ambika Printers', g('24ADVPA1184Q1Z'), (n) => 'AP' + pad(n, 4)],
  ['Raj Electricals', g('24AAKFR6620B1Z'), (n) => 'RE/26-27/' + n, (n) => 'RE-' + n],
  ['Mahavir Hardware', g('24AGNPM4473C1Z'), (n) => String(1000 + n)],
  ['Sai Courier Services', g('24AAQCS2209L1Z'), (n) => 'SC/2026/' + pad(n, 4), (n) => String(n)],
  ['Narmada Paper Mills', g('24AABCN7745E1Z'), (n) => 'NPM-26-27-' + n, (n) => String(n)],
  ['Krishna Fuels', g('24ACKPK5530J1Z'), (n) => 'KF/' + (9000 + n)],
  ['Deepak Office Supplies', g('24AAHFD8817N1Z'), (n) => 'DOS/' + pad(n, 4), (n) => 'DOS-' + n],
].map(([name, gstin, t, b]) => ({ name, gstin, t, b }));

export const CLIENTS = [
  ['Shreeji Textiles', g('24AAKCS4410P1Z'), 0.12],
  ['Patel Agro Foods', g('24AAGFP2287K1Z'), 0.06],
  ['Nirmal Pharma Distributors', g('24ABFPN6631G1Z'), 0.18],
  ['Kaveri Auto Components', g('24AADCK1953M1Z'), 0.03],
  ['Sagar Electricals and Lighting', g('24AAMFS8874D1Z'), 0.09],
];

export const SAMPLE_PERIOD = 'November 2026';

/** Build books and GSTR-2B rows for one sample client. */
export function sampleClient(i) {
  const [name, gstin, miss] = CLIENTS[i];
  let seed = 101 + i * 977;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const r2 = (x) => Math.round(x * 100) / 100;
  const books = [], gstr2b = [];
  const sups = [...SUPPLIERS].sort(() => rnd() - 0.5).slice(0, 5 + Math.floor(rnd() * 3));
  for (const s of sups) {
    let n = 20 + Math.floor(rnd() * 600);
    const count = 3 + Math.floor(rnd() * 5);
    for (let j = 0; j < count; j++) {
      n += 1 + Math.floor(rnd() * 6);
      const date = '2026-11-' + pad(1 + Math.floor(rnd() * 28), 2);
      const tax = r2(450 + rnd() * rnd() * 46000);
      const r = rnd();
      const two = s.t(n);
      const bk = s.b && rnd() < 0.75 ? s.b(n) : two;
      const base = { gstin: s.gstin, supplier: s.name, date };
      if (r < miss) { books.push({ ...base, invoice: bk, tax }); continue; }
      if (r < miss + 0.05) { gstr2b.push({ ...base, invoice: two, tax }); continue; }
      let t2 = tax;
      if (r < miss + 0.11) t2 = r2(tax - (40 + rnd() * 900));
      else if (r < miss + 0.16) t2 = r2(tax + (rnd() < 0.5 ? 0.6 : -0.4));
      books.push({ ...base, invoice: bk, tax });
      gstr2b.push({ ...base, invoice: two, tax: t2 });
    }
  }
  return { id: 'sample-' + i, name, gstin, period: SAMPLE_PERIOD, books, gstr2b };
}

export const sampleClients = () => CLIENTS.map((_, i) => sampleClient(i));

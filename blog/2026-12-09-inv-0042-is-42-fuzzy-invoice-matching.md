---
title: "INV/0042 is 42: building a fuzzy invoice matcher that accountants trust"
date: 2026-12-09
author: Meet Rane
tags: [engineering, matching, javascript, gst]
---

# INV/0042 is 42: building a fuzzy invoice matcher that accountants trust

Reconciling a purchase register against India's GSTR-2B looks like a join on `(supplier GSTIN, invoice number)`. In practice an exact join marks a big share of genuinely matching invoices as missing, because the same invoice is written differently on each side. This post walks through how [Match2B](https://github.com/meetrane-29/match2b) handles it in about 150 lines of dependency-free JavaScript, and why "fuzzy" had to mean "explainable".

## The data

Each side is a list of `{ gstin, invoice, date, tax }`. GSTIN is the supplier's 15-character tax ID. `tax` is IGST + CGST + SGST + cess. The books side is typed by a person. The 2B side is whatever the supplier's billing software emitted.

Typical pairs that should match:

```text
42              INV/0042
118             BS/118/26-27
GCC/1187        GCC/26-27/1187
DOS-64          DOS/0064
```

## Two keys per invoice

```js
invoiceKey('inv / 0042')        // 'INV0042'  letters and digits only
coreNumber('BS/118/26-27')      // '118'      what a human reads as "the number"
```

`coreNumber` does three things:

1. Strips a **trailing financial year**, but only if it really is one: `26-27`, `2026-27`, `2026/2027`. The check is that the second year follows the first, so `INV/24-26` keeps its `26`.
2. Takes the **last run of digits**. Prefixes like `GCC/26-27/` usually come before the serial.
3. Drops **leading zeros**.

```js
export function coreNumber(v) {
  let t = String(v ?? '').toUpperCase().trim();
  const fy = t.match(/[\/\-\s_](?:20)?(\d{2})[-\/](?:20)?(\d{2})$/);
  if (fy && Number(fy[2]) === (Number(fy[1]) + 1) % 100) t = t.slice(0, fy.index);
  const runs = t.match(/\d+/g);
  if (!runs) return invoiceKey(t);
  return runs[runs.length - 1].replace(/^0+(?=\d)/, '');
}
```

## Passes, strictest first

Matching always happens inside one supplier GSTIN. Four passes run in order, and each pass finishes for **every** books invoice before the next starts. That ordering matters: if pass 2 ran per invoice straight after pass 1, a loose match for invoice A could steal the 2B row that invoice B would have matched exactly.

| Pass | Condition | Outcome |
|---|---|---|
| exact | same `invoiceKey` | matched / tax mismatch |
| number | same `coreNumber` | check |
| amount-date | tax within ₹1 and dates within 3 days | check |
| gstin | same PAN (chars 3–12), other GSTIN, same key or core | check |

When several 2B rows qualify, the closest tax wins, then the closest date. Each 2B row is consumed once.

The fourth pass exists because a supplier with registrations in two states sometimes bills from one and the client books it under the other. The PAN inside both GSTINs is the same, and that's a strong enough hint to ask, but not to decide.

## Humans decide, and decisions must survive re-uploads

Everything except an exact match becomes **check**: the UI shows the reason and waits for Confirm or Reject. Early versions keyed decisions by row index. That broke the moment someone re-exported the register with one extra row. Now a decision is keyed by content:

```js
const pairId = (b, t) => `${b.gstin}|${b.key}~${t.gstin}|${t.key}`;
```

A rejected pair is simply excluded from the candidate filter, so the books invoice goes back into the passes and may find a better partner on its own.

## The bug the tests caught

The spreadsheet parser picks the tax columns by header name, and it skips anything that looks like *taxable value* or *rate*. The portal's 2B Excel labels IGST as **"Integrated Tax(₹)"**. "Integ**rate**d". The first version silently dropped IGST from every interstate invoice.

A fixture of the portal's two-row header caught it before release. The fix was a word boundary, `\brate\b`. The lesson: for financial parsers, write the test from a real header row, not from what you think the header says.

## Credit at risk

The number that ranks clients is simple, and that's on purpose:

- not in 2B → the full tax
- tax mismatch where 2B is lower → the shortfall
- anything still waiting for a decision → shown separately as "under review"

A CA can explain each rupee of it to a client.

## Why no dependencies

The same module runs in a browser tab (where client files must not leave the machine), in a CLI and on a server. No dependencies means no supply-chain surprises in software that reads tax data, no build step, and it works offline. Excel parsing is the one exception, and it loads only when an Excel file is opened.

The code, 49 tests and the docs are at [github.com/meetrane-29/match2b](https://github.com/meetrane-29/match2b). If you know a numbering pattern it misses, there's an [issue template](https://github.com/meetrane-29/match2b/issues/new?template=invoice-pattern.yml) for exactly that.

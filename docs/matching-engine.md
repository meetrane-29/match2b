# How the matching engine works

The engine lives in [`packages/core/src/match.js`](../packages/core/src/match.js). It is about 150 lines, has no dependencies and is the same code in the browser, the CLI and the server.

## Inputs

Two lists of invoices, one from the client's books and one from GSTR-2B (B2B section):

```js
{ gstin: '24AAFCB4821K1ZS', supplier: 'Balaji Steel Traders', invoice: 'INV/0042', date: '2026-11-04', tax: 1800 }
```

`tax` is the total of IGST, CGST, SGST/UTGST and cess. Loosely named fields (`invoice_no`, `ctin`, `inum`, separate `igst`/`cgst`/`sgst`/`cess`) are accepted and normalised by `toInvoice()`.

## Normalising invoice numbers

Two keys are computed for every invoice:

| Key | How | `BS/118/26-27` | `INV/0042` | `GCC/26-27/1187` |
|---|---|---|---|---|
| **Exact key** | upper case, letters and digits only | `BS1182627` | `INV0042` | `GCC26271187` |
| **Core number** | drop a trailing financial year, take the last run of digits, drop leading zeros | `118` | `42` | `1187` |

A trailing financial year is only removed when the second year really follows the first (`25-26`, `2025-26`, `2025/2026`). `INV/24-26` keeps its `26`, because 24 → 26 is not a financial year.

Invoices with no digits at all fall back to the exact key for their core number.

## The four passes

All passes compare invoices **within one supplier GSTIN** (pass 4 widens this to one PAN). Each pass runs over every unmatched books invoice before the next pass starts, so a strict match is never stolen by a loose one. Each 2B invoice is used at most once.

1. **Exact.** Same exact key. Becomes *matched* if the tax difference is within tolerance, otherwise *tax mismatch*.
2. **Same number.** Same core number. Becomes *check match*.
3. **Same tax and date.** Tax within tolerance and dates within `dateWindowDays` (default 3). Catches typos such as `1178` for `1187`. Becomes *check match*.
4. **Same PAN, other GSTIN.** Characters 3 to 12 of a GSTIN are the PAN. If the client booked the invoice under the supplier's Gujarat GSTIN but the supplier filed it from Maharashtra, the PAN still matches. Same exact key or core number required. Becomes *check match*.

When a pass finds several candidates, the one with the **closest tax** wins, then the **closest date**.

## Decisions

A *check match* is never counted as matched until someone confirms it. Decisions are stored against a stable id:

```
<books gstin>|<books exact key>~<2B gstin>|<2B exact key>
```

The id doesn't depend on row order, so decisions survive re-uploading the same files, or a corrected file with extra rows.

- **Confirm** turns the pair into *matched* or *tax mismatch*, depending on the tax.
- **Reject** removes that pair from consideration. The books invoice goes back into the passes and may find a different partner. If none fits, it becomes *not in 2B*, and the 2B invoice becomes *not in books*.

## Tolerance

`tolerance` (default ₹1) is applied to the **total** tax of an invoice. Rounding differences of a few paise per tax head are common, and ₹1 absorbs them without hiding real errors. Firms that want stricter or looser rules can change it in Settings, with `--tolerance` in the CLI, or `reconcile(books, gstr2b, { tolerance })`.

## Credit at risk

| Status | At risk |
|---|---|
| Not in 2B | the full books tax |
| Tax mismatch, 2B lower than books | the shortfall |
| Tax mismatch, 2B higher than books | nothing (fix your books) |
| Check match | nothing yet, shown separately as *under review* |
| Matched, not in books | nothing |

## Duplicates

If the same supplier GSTIN and exact key appear twice in the books, the second one is flagged `duplicate: true`. Only one of them can match a 2B invoice, so the duplicate usually shows up as *not in 2B*, with a warning that it's a duplicate rather than a missing filing.

## What the engine deliberately doesn't do

- **It doesn't guess across suppliers.** `42` from two different suppliers is never one invoice.
- **It doesn't auto-confirm.** Fuzzy means *a human decides*. The "Confirm all same-number matches" button exists for speed, but it's still a human pressing it.
- **It doesn't handle credit/debit notes or amendments yet.** See the [roadmap](../README.md#roadmap).

## Adding a pattern

Found a numbering habit the engine misses or wrongly matches? Open an [invoice pattern issue](https://github.com/meetrane-29/match2b/issues/new?template=invoice-pattern.yml), or add a case to [`packages/core/test/normalize.test.js`](../packages/core/test/normalize.test.js) and send a pull request.

---
title: "The monthly GSTR-2B reconciliation checklist for CA firms"
date: 2026-12-09
author: Meet Rane
tags: [gst, gstr-2b, itc, ca-firms, checklist]
---

# The monthly GSTR-2B reconciliation checklist for CA firms

A practical routine for firms that reconcile purchase registers against GSTR-2B for many clients every month. It works with any tool. Where [Match2B](https://github.com/meetrane-29/match2b) saves a step, it's noted. This is a working checklist, not legal advice; confirm the current rules and due dates for each client.

## The calendar

| Day | What happens |
|---|---|
| By the 11th | Monthly suppliers file GSTR-1 |
| 14th | GSTR-2B for the previous month is generated |
| 14th–19th | Your reconciliation window |
| 20th | GSTR-3B due for monthly filers |

Quarterly (QRMP) clients follow a different rhythm, so tag them separately.

## Before the 14th

- [ ] **Collect purchase registers** for every client, closed for the month. A register that's still being edited produces false "not in 2B" alarms.
- [ ] **Standardise the export.** Ask each client for the same format every month. Match2B reads Tally-style registers and any CSV with GSTIN, invoice number and tax columns.
- [ ] **Clean the supplier master.** Wrong or missing supplier GSTINs in the books cause more mismatches than suppliers do.

## On the 14th

- [ ] **Download GSTR-2B** for every client, as Excel or JSON, or pull it through your GSP.
- [ ] **Reconcile all clients at once** and sort them by credit at risk. Start at the top, not at "A".

## Working through a client

Look at the statuses in this order:

1. **Not in 2B.** The supplier hasn't reported the invoice, reported it in a later period, or reported it under another GSTIN. This is where credit is at risk.
2. **Check match.** Probably the same invoice written differently (`42` vs `INV/0042`). Confirm or reject each. In Match2B every one comes with its reason.
3. **Tax mismatch.** Same invoice, different tax. Usually a wrong rate, a wrong place of supply (IGST vs CGST+SGST) or a typo on one side. Work out which side is wrong before chasing anyone.
4. **Not in books.** In 2B but not in the register. Either the client forgot to book it, or it isn't theirs. Ask the client.

### Common causes of "not in 2B"

- The supplier filed GSTR-1 after the cut-off, so the invoice will appear in next month's 2B
- The supplier reported it under the wrong recipient GSTIN, or as B2C
- The invoice number in the books doesn't resemble the one filed (check with the supplier's copy)
- The supplier has not filed at all

## Chasing suppliers

- [ ] **One message per supplier,** listing every affected invoice, date and tax, with the total at stake. Suppliers act on a clear list, not on five separate pings.
- [ ] **Send it where they'll see it.** For most MSME suppliers that's WhatsApp. Match2B writes the message and opens WhatsApp with it, or sends it through the WhatsApp Business API from your server.
- [ ] **Log what was sent and when.** You'll need it next month, and when the client asks.

## Before filing GSTR-3B

- [ ] Claim credit only on invoices in 2B, and follow the current rules for anything else
- [ ] Note which invoices are carried forward, and check them in next month's 2B
- [ ] Export the reconciliation report for the client file

## Every quarter

- [ ] **Score suppliers.** Who is always late? Who always files the wrong amounts? Share that with clients. It's useful for their purchasing decisions.
- [ ] **Review your rules.** Is ₹1 tolerance right for each client? Do any suppliers have numbering patterns that keep needing manual confirmation?

---

Match2B is free and open source. [Try it in your browser](https://meetrane-29.github.io/match2b/) with sample data, or [read the code](https://github.com/meetrane-29/match2b).

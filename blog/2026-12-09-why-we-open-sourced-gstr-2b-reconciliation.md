---
title: "938 startup ideas, one Indian gap: why Match2B is open source"
date: 2026-12-09
author: Meet Rane
tags: [launch, gst, open-source, india]
---

# 938 startup ideas, one Indian gap: why Match2B is open source

I went through [requestforstartups.xyz](https://requestforstartups.xyz), a collection of 938 "please build this" ideas published by venture investors. I was looking for problems in India that money people were asking for and builders were ignoring.

One stood out because so few were asking for it. Only one fund, Blume Ventures, wanted someone to fix the plumbing under Indian small business: **e-invoicing and ledger reconciliation, working capital for MSMEs, and trust in GSTN data.**

That plumbing is not glamorous. It's an article assistant in a CA firm at 11 pm on the 18th, with two spreadsheets open, colouring cells red.

## The job nobody wants

Since January 2022, a business can claim input tax credit only on invoices its suppliers have reported, which show up in its **GSTR-2B**. The statement for a month arrives on the 14th of the next month. For monthly filers, GSTR-3B is due on the 20th.

So every month, for every client, someone has to answer one question: *which of our purchase invoices are missing from 2B, and who do we chase?*

The answer sounds like a VLOOKUP. It isn't, because suppliers and accountants write the same invoice differently:

| Accountant typed | Supplier filed |
|---|---|
| `42` | `INV/0042` |
| `118` | `BS/118/26-27` |
| `GCC/1178` | `GCC/26-27/1187` |

An exact match marks all three as missing. A person then checks each one by hand, finds two of them were fine, and by then the real missing invoices are buried in the noise. Now do it for fifty clients.

## What Match2B does

Match2B reads invoice numbers the way an accountant does. Within each supplier's GSTIN it strips prefixes, leading zeros and financial-year suffixes, and it spots same-tax-same-day typos and invoices filed under the supplier's other state registration. It never quietly decides: every fuzzy match shows its reason and waits for a **Confirm** or **Reject**.

Then it does the two things that actually save the evening:

1. **It ranks your clients by credit at risk,** so you start with the client who stands to lose ₹1.1 lakh, not the one who's alphabetically first.
2. **It writes the supplier reminders,** one per supplier, listing every missing invoice and the total. Open it in WhatsApp and press send, or let your own server send it through the WhatsApp Business API.

## Why give it away?

Three reasons.

**Trust.** A tool that reads every client's purchase data has to earn trust before it earns money. With open source, any firm can read the code, run it on its own machine and check that files never leave the browser.

**Patterns.** The hardest part of reconciliation is the long tail of how thousands of suppliers number their invoices. No single team can collect that. A community of firms reporting "this pattern should match" can, and every pattern added helps every firm.

**The bigger picture.** Once you know which suppliers file on time, which ones file wrong amounts and which ones never file, you know a lot about those suppliers. That's the seed of the trust layer Blume was asking for, the kind of data that could one day support MSME credit. It should start from an open, inspectable base.

It's licensed under the **AGPL-3.0**: free for every firm to use and modify, and anyone who runs a modified version as a service for others has to share their changes.

## Try it

- **In the browser:** [meetrane-29.github.io/match2b](https://meetrane-29.github.io/match2b/). It opens with five sample clients, and you can drop in your own purchase register and the 2B Excel from the portal.
- **In the terminal:** `npx match2b reconcile books.csv gstr2b.json`
- **On your own server:** `docker compose up` adds pulling 2B through a GSP and sending reminders through the WhatsApp Business API.

If you reconcile 2B for a living, I'd love to hear what it gets wrong. [Open an issue](https://github.com/meetrane-29/match2b/issues) with an anonymised example, or star the repo so the next firm finds it.

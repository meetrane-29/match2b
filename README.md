<div align="center">

<img src="docs/assets/logo.svg" alt="Match2B" width="320">

### Find the input tax credit your clients are about to lose.

Open-source GSTR-2B reconciliation for Indian CA firms.
Fuzzy invoice matching per supplier GSTIN · a credit-at-risk dashboard across all clients · WhatsApp reminders to the suppliers who forgot to file.

[![CI](https://github.com/meetrane-29/match2b/actions/workflows/ci.yml/badge.svg)](https://github.com/meetrane-29/match2b/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-e4002b)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/runtime%20dependencies-0-111)](package.json)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-17703a)](CONTRIBUTING.md)

**[Try the live demo →](https://meetrane-29.github.io/match2b/)** &nbsp;·&nbsp; [Quick start](#quick-start) &nbsp;·&nbsp; [How matching works](docs/matching-engine.md) &nbsp;·&nbsp; [FAQ](docs/FAQ.md) &nbsp;·&nbsp; [Blog](blog/)

<img src="docs/assets/demo.gif" alt="Match2B: dashboard sorted by credit at risk, confirming a fuzzy match, and a WhatsApp reminder to a supplier" width="860">

</div>

---

## The ₹0 VLOOKUP problem

Your client's purchase register says **`42`**. The supplier filed it as **`INV/0042`**. GSTR-2B shows **`INV/0042`**.

Excel's VLOOKUP says *not found*. Your article assistant marks it red, someone spends ten minutes checking, and it was fine all along. Multiply that by every supplier who writes `BS/118/26-27` while your client's accountant types `118`, across 50 clients, every month, in the six days between 2B landing on the 14th and GSTR-3B being due on the 20th (for monthly filers).

Meanwhile the invoices that **really are missing** from 2B sit in the same red pile. Under [Section 16(2)(aa)](docs/FAQ.md#why-does-gstr-2b-decide-itc) of the CGST Act, credit on those invoices can't be claimed until the supplier reports them. That's real money, and the supplier is the only one who can fix it.

**Match2B separates the two.** It reads invoice numbers the way an accountant does, shows you only what needs a human, ranks your clients by how much credit is at stake, and drafts the WhatsApp to each supplier who needs a nudge.

| Books | GSTR-2B | VLOOKUP | Match2B |
|---|---|---|---|
| `42` | `INV/0042` | ❌ not found | ✅ same invoice, confirm with one tap |
| `118` | `BS/118/26-27` | ❌ not found | ✅ financial year suffix ignored |
| `GCC/1178` | `GCC/26-27/1187` (same tax, same day) | ❌ | 🟡 probably a typo, check |
| `INV/77` under `24AAFCB…` | `77` under `27AAFCB…` | ❌ | 🟡 same PAN, other state GSTIN, check |
| `1150` | — | ❌ | 🔴 **not in 2B, ₹1,025 at risk, remind supplier** |

## What you get

- **Client dashboard sorted by credit at risk.** Open the month, see which client needs you first.
- **Five clear statuses.** Matched · Check match (fuzzy, needs your yes or no) · Tax mismatch · Not in 2B (credit at risk) · Not in books.
- **A matching engine that explains itself.** Every fuzzy match says *why*: same number, same tax and date, or same PAN under another GSTIN. ₹1 tax tolerance, configurable.
- **Supplier reminders, grouped.** One message per supplier listing every missing invoice and the total. Opens WhatsApp with the text ready, or sends it through the WhatsApp Business API from your own server.
- **Reads the files you already have.** The GSTR-2B Excel or JSON straight from the portal, Tally-style purchase registers, any CSV with a GSTIN, invoice number and tax column.
- **Pull 2B directly from GSTN** through a GSP with the client's OTP (self-hosted server).
- **Private by design.** In the browser, files are read on your machine and never uploaded. The server is yours to run. No telemetry, no accounts.
- **Zero runtime dependencies,** 49 tests, typed API, runs on Node 20+ and every modern browser.

## Screenshots

| Every client, sorted by credit at risk | One client, every invoice explained | One reminder per supplier |
|---|---|---|
| ![Dashboard](docs/assets/dashboard.png) | ![Client](docs/assets/client.png) | ![Reminders](docs/assets/reminders.png) |

## Quick start

### 1. In your browser (10 seconds)

Open **[meetrane-29.github.io/match2b](https://meetrane-29.github.io/match2b/)**. It opens with five sample clients. Go to **Upload files** and drop in a purchase register and the GSTR-2B Excel from the portal.

### 2. In your terminal

```bash
git clone https://github.com/meetrane-29/match2b.git && cd match2b
npm install
npx match2b demo                                   # sample client
npx match2b reconcile books.csv gstr2b.json -o report.csv -r reminders.txt \
  --client "Shah Traders" --period "November 2026" --firm "Mehta & Associates"
```

```text
Match2B  books.csv: 30 rows  ·  gstr2b.csv: 27 rows

  ₹52,342.20  credit at risk
     14  matched (45%)
      8  check match — fuzzy, needs a decision
      4  tax mismatch
      4  not in 2B
      1  not in books
```

Exit code is `2` when credit is at risk, so it slots into scripts and scheduled jobs.

### 3. Self-hosted, with GSTN pull and WhatsApp sending

```bash
cp .env.example .env        # set MATCH2B_API_KEY, GSP_*, WA_*
docker compose up -d        # http://localhost:8080
```

Without Docker: `npm start`. The same web app is served, and it switches on **Pull 2B from GSTN** and **Send via WhatsApp API** automatically. See [self-hosting](docs/self-hosting.md), [GSP integration](docs/gsp-integration.md) and [WhatsApp setup](docs/whatsapp.md).

### 4. As a library

```js
import { reconcile, summarize, reminderGroups, reminderText } from '@match2b/core';

const rows = reconcile(books, gstr2b, { tolerance: 1 });
summarize(rows).atRisk;                       // 52342.2
reminderGroups(rows).map((g) => reminderText(g, { client, period, firm }));
```

## How the matching works

Every comparison happens **inside one supplier GSTIN**, so `42` from one supplier never matches `42` from another. Then four passes run, strictest first, and each 2B invoice is used once:

| Pass | Rule | Example | Result |
|---|---|---|---|
| 1. Exact | Same letters and digits, ignoring case and punctuation | `inv-0042` ↔ `INV/0042` | Matched or tax mismatch |
| 2. Same number | Strip the financial year (`25-26`, `2025-26`), take the last run of digits, drop leading zeros | `BS/118/26-27` ↔ `118` | Check match |
| 3. Same tax and date | Tax within tolerance, dates within 3 days | `GCC/1178` ↔ `GCC/26-27/1187` | Check match |
| 4. Same PAN | Same invoice under another GSTIN of the same PAN | `24AAFCB…` ↔ `27AAFCB…` | Check match |

Anything fuzzy waits for your **Confirm** or **Reject**, and decisions are remembered by invoice, not by row position, so they survive re-uploads. When several candidates fit, the closest tax wins. Full write-up with edge cases: **[docs/matching-engine.md](docs/matching-engine.md)**.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Web app] --> C[core: parse · match · report]
  end
  subgraph CLI
    T[match2b CLI] --> C
  end
  subgraph Self-hosted server
    S[node:http server] --> C
    S --> G[GSP adapter] --> GSTN[(GSTN)]
    S --> WA[WhatsApp Cloud API]
    WA -. delivery webhooks .-> S
    S --> D[(JSON store)]
  end
  W -. optional .-> S
```

One engine, three front doors. `packages/core` is plain ES modules with no dependencies, so the browser, the CLI and the server run exactly the same matching code. Details: [docs/architecture.md](docs/architecture.md).

```text
packages/core     the engine: normalise, parse, match, report (+ tests)
packages/cli      the match2b command
server            self-hosted API: GSP pull, WhatsApp send + webhooks, serves the web app
web               the web app (static, no build step)
examples          sample files and fictional data
docs · blog       documentation, FAQ and articles
```

## Privacy and security

GST data is confidential client data. Match2B is built so you never have to trust a third party with it:

- The web app parses files **in the browser**. Nothing is uploaded unless you run your own server.
- Saved work lives in the browser's local storage on your machine. **Settings → Delete all saved data** clears it.
- The server has no telemetry, binds to `127.0.0.1` by default, supports an API key, verifies WhatsApp webhook signatures, and blocks path traversal.
- Found a problem? Please report it privately: [SECURITY.md](SECURITY.md).

## Roadmap

- [x] Fuzzy matching engine with explanations · portal Excel and JSON · Tally-style registers
- [x] Multi-client dashboard · reminder queue · CSV report · CLI · Docker
- [x] GSP adapter interface with sandbox · WhatsApp Cloud API sending with delivery status
- [ ] Credit and debit notes (CDNR) and amendments (B2BA)
- [ ] IMS actions: accept, reject or keep pending from the same screen
- [ ] Supplier filing-behaviour score across months
- [ ] Shared team workspace with roles, on Postgres
- [ ] Hindi and Gujarati reminder templates

Have a pattern the matcher misses? **[Teach it](https://github.com/meetrane-29/match2b/issues/new?template=invoice-pattern.yml)** with anonymised examples. That's the most valuable contribution there is.

## FAQ

**Is it free?** Yes. AGPL-3.0: use it in your firm for free, forever. If you offer a modified version to others as a hosted service, you must publish your changes. [Why AGPL?](docs/FAQ.md#why-agpl)

**Will it file returns or claim ITC for me?** No. It tells you what's matched, what needs a look and what's at risk. The professional judgement and the filing stay with you.

**Does it replace my GST software?** No. It does one job (2B reconciliation across many clients) and does it fast. Keep your filing software.

**Can I trust a fuzzy match?** You don't have to. Fuzzy matches are never counted as matched until you confirm them, and each one shows its reason.

**More:** [docs/FAQ.md](docs/FAQ.md)

## Contributing

Bug reports, new file formats and invoice patterns are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Please never post real client data. Anonymised examples that keep the shape are perfect.

```bash
npm install && npm test     # 49 tests, about a second
npm run dev                 # server with reload on http://127.0.0.1:8080
```

## License

[AGPL-3.0-only](LICENSE) © 2026 Meet Rane. The sample clients, suppliers and GSTINs in this repository are fictional.

<div align="center"><sub>Built in India for the people who close India's books every month. If Match2B saves your firm an evening, ⭐ the repo so another firm finds it.</sub></div>

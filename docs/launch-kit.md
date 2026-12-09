# Launch kit

Copy-ready posts for launching Match2B. Swap in a fresh screenshot or the demo GIF from `docs/assets/`. Post on a weekday morning IST, around the 10th–14th of the month, when 2B reconciliation is on every CA's mind.

## One-liners

- **Tagline:** Find the input tax credit your clients are about to lose.
- **Short:** Open-source GSTR-2B reconciliation for CA firms. INV/0042 matches 42.
- **For developers:** A zero-dependency fuzzy invoice matcher for India's GST, in the browser, CLI and server.

## LinkedIn

> Your client's books say **42**. The supplier filed **INV/0042**. VLOOKUP says "not found".
>
> Multiply that by every supplier, 50 clients, and the six days between GSTR-2B on the 14th and GSTR-3B on the 20th.
>
> I built **Match2B**, a free, open-source GSTR-2B reconciliation tool for CA firms:
>
> ✅ Reads invoice numbers like an accountant: INV/0042 = 42, BS/118/26-27 = 118
> ✅ Ranks all your clients by credit at risk
> ✅ Explains every fuzzy match and waits for your confirm
> ✅ Writes one WhatsApp reminder per supplier, listing every missing invoice
> ✅ Runs in your browser. Client files never leave your computer.
>
> Try it with sample data: https://meetrane-29.github.io/match2b/
> Code (AGPL-3.0): https://github.com/meetrane-29/match2b
>
> If you reconcile 2B for a living, tell me what it gets wrong. 🙏
>
> #GST #CharteredAccountants #GSTR2B #ITC #OpenSource #MSME

## X / Twitter thread

1. Your client's books say `42`. The supplier filed `INV/0042`. VLOOKUP says not found. Every CA firm in India fights this every month. I built a free, open-source fix: Match2B 🧵
2. GSTR-2B lands on the 14th. GSTR-3B is due on the 20th. In between, someone matches every purchase invoice of every client against 2B. Exact matching flags invoices that are fine and buries the ones that aren't.
3. Match2B reads numbers like a human: strips prefixes, zeros and FY suffixes (`BS/118/26-27` → 118), catches same-tax-same-day typos and invoices filed under the supplier's other state GSTIN. Every fuzzy match shows *why* and waits for you.
4. Then it ranks clients by credit at risk and writes one WhatsApp per supplier listing every missing invoice. Click, send, done.
5. Runs in the browser (files never leave your machine), as a CLI, or self-hosted with GSTN pull via GSP and the WhatsApp Business API. Zero dependencies, 49 tests, AGPL. https://github.com/meetrane-29/match2b

## Hacker News (Show HN)

**Title:** Show HN: Match2B – open-source GSTR-2B reconciliation for Indian accountants

**First comment:**
> Hi HN. In India, a business can claim input tax credit only on purchase invoices that its suppliers have reported, which show up in a monthly statement called GSTR-2B. Accounting firms reconcile every client's purchase register against it each month. The hard part is that the same invoice is written differently on each side (`42` vs `INV/0042` vs `INV/42/26-27`), so exact joins produce mostly false alarms.
>
> Match2B is a ~150-line, dependency-free matcher with four passes (exact, normalised number, same tax and date, same PAN under another GSTIN), stable decision ids so human confirmations survive re-uploads, and a parser that copes with the portal's two-row Excel headers. It runs in the browser so client files never leave the machine, plus a CLI and an optional self-hosted server for GSP pulls and WhatsApp Business messages.
>
> The write-up on the matcher, including a fun bug where "Integ**rate**d Tax" was filtered out as a rate column: https://github.com/meetrane-29/match2b/blob/main/blog/2026-12-09-inv-0042-is-42-fuzzy-invoice-matching.md
>
> Happy to answer anything about GST data, the matching heuristics or the design.

## Reddit

- **r/developersIndia:** "I open-sourced a zero-dependency fuzzy invoice matcher for GSTR-2B reconciliation (browser + CLI + server)". Lead with the engineering post.
- **r/IndiaTax, r/CharteredAccountants:** "Free tool: reconcile GSTR-2B for all your clients, ranked by ITC at risk". Lead with the checklist post. Check each subreddit's self-promotion rules first.

## WhatsApp forward for CA groups

> 🔴 2B reconciliation tip: Match2B is a free, open-source tool that matches INV/0042 with 42 automatically, ranks clients by ITC at risk and drafts supplier WhatsApp reminders. Runs in your browser; files are not uploaded. Try it with sample data: https://meetrane-29.github.io/match2b/

## Product Hunt

- **Name:** Match2B
- **Tagline:** Find the GST credit your clients are about to lose
- **Topics:** Fintech, Open Source, Productivity, Accounting
- **First comment:** the story from the [launch blog post](../blog/2026-12-09-why-we-open-sourced-gstr-2b-reconciliation.md), in under 150 words.

## Checklist before posting

- [ ] Pages demo is live and loads on a phone
- [ ] README GIF and screenshots are current
- [ ] Repo description, website and topics are set (see below)
- [ ] Discussions are enabled for questions
- [ ] Pin a "Tell us your invoice patterns" issue

### Repository settings

- **Description:** Open-source GSTR-2B reconciliation for Indian CA firms: fuzzy invoice matching, credit-at-risk dashboard, WhatsApp supplier reminders.
- **Website:** https://meetrane-29.github.io/match2b/
- **Topics:** `gst` `gstr-2b` `gst-reconciliation` `india` `input-tax-credit` `chartered-accountant` `accounting` `fintech` `whatsapp-api` `invoice-matching` `fuzzy-matching` `msme` `open-source` `javascript` `nodejs`
- **Social preview:** upload `docs/assets/social-preview.png` (Settings → General → Social preview)

# Architecture

## Principles

1. **One engine.** Matching rules exist once, in `packages/core`, and every surface calls them. A fix in the engine fixes the browser, the CLI and the server together.
2. **Data stays with the firm.** The default is browser-only. The server is optional and self-hosted.
3. **No dependencies at runtime.** Fewer things to audit, nothing to break on install, works offline. Excel parsing (SheetJS) is loaded only when an Excel file is opened.
4. **Explain, don't decide.** Every fuzzy match carries a reason. Humans confirm.

## Layout

```text
packages/core/src
  normalize.js   invoice keys, core numbers, GSTIN checksum, dates, amounts
  parse.js       CSV parser, header detection for spreadsheets, GSTR-2B JSON reader
  match.js       the four-pass reconciliation, decisions, summary
  report.js      CSV report, reminder grouping, message text, WhatsApp template parameters
  index.d.ts     types
packages/cli     `match2b` command (reconcile, inspect, demo)
server/src
  server.js      node:http routes, static files, auth, security headers
  config.js      environment variables
  store.js       JSON file store for the reminder log
  providers/gsp.js       GSP interface, sandbox and HTTP adapters
  providers/whatsapp.js  Cloud API sender, webhook verification and parsing
web              index.html, styles.css, app.js (ES modules, no build)
examples         fictional sample data and files
```

## Data flow

```mermaid
flowchart TD
  F1[Purchase register<br>CSV / Excel] --> P[parse]
  F2[GSTR-2B<br>Excel / JSON / GSP] --> P
  P --> R[reconcile<br>4 passes per supplier GSTIN]
  D[(decisions<br>confirm / reject)] --> R
  R --> S[summary<br>credit at risk]
  R --> G[reminder groups<br>per supplier]
  G --> T1[text: click-to-chat, copy]
  G --> T2[template params: Cloud API]
  R --> CSV[CSV report]
```

## Web app state

The web app keeps everything in `localStorage` under `match2b:v2`: settings, uploaded clients, decisions, supplier numbers and sent marks. Results are recomputed from the files and decisions on demand and cached until something changes. Nothing derived is stored, so a fix to the engine applies to old uploads as soon as the page reloads.

## Server mode detection

On load, the web app calls `api/health`. If a Match2B server answers, it turns on **Pull 2B from GSTN** and, when WhatsApp is configured, **Send via WhatsApp API**. On static hosting such as GitHub Pages, the call fails quietly and the app stays browser-only.

## Testing

`npm test` runs Node's built-in test runner over:

- `packages/core/test`: normalisation, matching passes, decisions, tolerance, parsers (portal layout, Tally layout, JSON), reports
- `packages/cli/test`: the CLI end to end on the example files
- `server/test`: every route, API key, sandbox GSP, WhatsApp payload, webhook signature and status updates, static files and path traversal

CI runs the suite on Node 22, 24 and 26, builds the static site and boots the Docker image.

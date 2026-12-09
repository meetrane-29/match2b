# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org).

## [0.2.0] — 2026-12-09

First open-source release.

### Added
- `@match2b/core`: four-pass matching engine (exact, same number, same tax and date, same PAN under another GSTIN) with reasons, stable decision ids, configurable tolerance and date window, duplicate detection
- Parsers for the GSTR-2B Excel and JSON from the GST portal, Tally-style purchase registers and any CSV, with automatic header detection and two-row headers
- GSTIN shape and checksum validation
- Reports: CSV, supplier reminder groups, reminder text, WhatsApp template parameters, click-to-chat links
- `match2b` CLI: `reconcile`, `inspect`, `demo`, with exit code 2 when credit is at risk
- Self-hosted server with no dependencies: reconcile API, GSP adapter interface (sandbox and HTTP), WhatsApp Cloud API sending, signed delivery webhooks, reminder log, API key, Docker image
- Web app: dashboard sorted by credit at risk, filters and search, confirm/reject with undo, bulk confirm, reminder queue, Excel/CSV/JSON upload, CSV download, settings, browser-only storage, server mode
- 49 tests, CI on Node 20/22/24, GitHub Pages deployment of the demo

### Fixed
- IGST columns were ignored when reading the portal's GSTR-2B Excel, because "Integrated" contains the letters "rate" and was filtered out as a tax-rate column

## [0.1.0] — 2026-12-08

- Single-page interactive demo

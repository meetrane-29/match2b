# Security policy

Match2B handles confidential tax data, so security reports are taken seriously.

## Reporting a vulnerability

Please **do not open a public issue.** Report privately through [GitHub's security advisories](https://github.com/meetrane-29/match2b/security/advisories/new). Include what you found, how to reproduce it, and the impact you expect.

You'll get an acknowledgement within 3 working days. Fixes for confirmed issues are released as soon as practical, and reporters are credited unless they prefer not to be.

## Supported versions

Only the latest release on `main` receives security fixes.

## What's in scope

- The web app (`web/`), including how it stores data in the browser
- The server (`server/`): authentication, the API, webhooks, static file serving
- The core engine's parsers when given hostile input (CSV, Excel grids, JSON)

## Deployment guidance

- Run the server on `127.0.0.1` (the default), or set `MATCH2B_API_KEY` before exposing it on any network.
- Terminate HTTPS in a reverse proxy. Don't send API keys or OTPs over plain HTTP.
- Keep `.env` out of version control. It holds GSP credentials and the WhatsApp token.
- Set `WA_APP_SECRET` so webhook calls are verified. Without it, every webhook call is rejected.
- On shared computers, use **Settings → Delete all saved data** in the web app when you finish.

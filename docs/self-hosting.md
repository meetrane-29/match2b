# Self-hosting

The server is one Node process with no dependencies. It serves the web app and adds the GSP pull and WhatsApp sending.

## Run it

```bash
# Docker
cp .env.example .env    # edit it
docker compose up -d    # http://localhost:8080

# or Node 20+
npm install
npm start               # http://127.0.0.1:8080
```

On start it prints which GSP adapter is active, whether WhatsApp is configured and whether an API key is required.

## Configuration

Everything is set with environment variables; see [`.env.example`](../.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | |
| `HOST` | `127.0.0.1` | `0.0.0.0` to listen on all interfaces (Docker sets this) |
| `MATCH2B_API_KEY` | none | Required on every `/api/*` call except health and webhooks. **Set it on anything reachable from a network.** |
| `DATA_DIR` | `./data` | Where the reminder log is kept |
| `MAX_BODY_MB` | `20` | Request size limit |
| `GSP_*` | sandbox | [GSP integration](gsp-integration.md) |
| `WA_*` | off | [WhatsApp](whatsapp.md) |

In the web app, enter the API key under **Settings → Server**.

## Put it behind HTTPS

Run a reverse proxy in front. With [Caddy](https://caddyserver.com):

```caddyfile
match2b.yourfirm.in {
  reverse_proxy 127.0.0.1:8080
}
```

## API

All bodies are JSON. Send `Authorization: Bearer <MATCH2B_API_KEY>` when a key is set.

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/health` | | `{ ok, version, gsp, whatsapp, auth }` |
| `POST /api/reconcile` | `{ books, gstr2b, options? }` | `{ summary, rows }` |
| `POST /api/gsp/otp` | `{ gstin, username }` | `{ requestId, message }` |
| `POST /api/gsp/gstr2b` | `{ gstin, username, period, otp, requestId }` | `{ rows, gstin, period, source }` |
| `POST /api/whatsapp/send` | `{ to, group, context, ref? }` | the reminder log entry |
| `GET /api/reminders` | | `{ items }` |
| `GET/POST /api/whatsapp/webhook` | Meta's payloads | |

## Data

- Client files and reconciliations are **not** stored on the server. The browser keeps them.
- The reminder log (`DATA_DIR/reminders.json`) keeps who was messaged, for which client, which invoices and the delivery status. Back it up if you need an audit trail.
- To outgrow the JSON file, implement the four methods in [`server/src/store.js`](../server/src/store.js) on Postgres or SQLite.

## Updating

```bash
git pull && docker compose up -d --build
```

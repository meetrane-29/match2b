# Pulling GSTR-2B through a GSP

GSTN doesn't offer its APIs to individual apps directly. Apps (ASPs) reach them through a licensed **GST Suvidha Provider (GSP)**, and each taxpayer must give consent with an OTP. On the GST portal, taxpayers can see and revoke the GSP/ASP access they have granted.

```mermaid
sequenceDiagram
  participant U as CA (Match2B web app)
  participant S as Match2B server
  participant G as GSP
  participant N as GSTN
  U->>S: POST /api/gsp/otp { gstin, username }
  S->>G: request OTP
  G->>N: request OTP
  N-->>U: OTP to the client's registered mobile/email
  U->>S: POST /api/gsp/gstr2b { gstin, period, otp, requestId }
  S->>G: authenticate with OTP, then get GSTR-2B
  G->>N: taxpayer API
  N-->>S: GSTR-2B JSON
  S-->>U: invoice rows, reconciled in the browser
```

## Before you start

1. **Sign up with a GSP** for API access as an application. They give you a sandbox, client credentials and their API documentation.
2. **The client enables API access** on the GST portal, chooses your GSP/ASP pair and a duration.
3. **Configure Match2B** with the GSP's endpoints (below).

## Adapter interface

[`server/src/providers/gsp.js`](../server/src/providers/gsp.js) defines what Match2B needs from any GSP:

```js
requestOtp({ gstin, username })                            // -> { requestId, message }
fetchGstr2b({ gstin, username, period, otp, requestId })   // -> GSTR-2B JSON in the portal's format
```

`period` is `MMYYYY`, for example `112026`.

## Built-in adapters

### `sandbox` (default)
Accepts any GSTIN and any 6-digit OTP and returns the fictional [`examples/gstr2b-portal-sample.json`](../examples/gstr2b-portal-sample.json). Use it for demos and development.

### `http`
For GSPs that offer JSON APIs and handle GSTN's encryption themselves. Configure it in `.env`:

```ini
GSP_PROVIDER=http
GSP_BASE_URL=https://api.your-gsp.example/v1
GSP_CLIENT_ID=…
GSP_CLIENT_SECRET=…
GSP_OTP_PATH=/authenticate/otp
GSP_AUTH_PATH=/authenticate/token
GSP_GSTR2B_PATH=/returns/gstr2b?gstin={gstin}&rtnprd={period}
```

The adapter sends `client-id` and `client-secret` headers, posts `{ gstin, username }` to request the OTP, posts `{ gstin, username, otp, txn }` to authenticate, reads the token from `authToken`, `auth_token`, `token` or `access_token`, and fetches 2B with that token. **Every GSP names these things a little differently.** Treat this adapter as a starting point: compare it with your GSP's documentation and adjust the paths, headers or field names.

## Writing your own adapter

If your GSP's flow is different, write a small module with the two functions above and return it from `createGsp()`. Keep secrets in environment variables, never in the repository. A pull request adding a well-tested adapter for a specific GSP is very welcome.

## Notes

- GSTR-2B for a month is generated on the 14th of the next month. Pulling earlier returns nothing or the previous statement.
- An auth token is valid for a limited time. Match2B asks for a fresh OTP for each pull, which is the safest default.
- Pulled data is not stored on the server. It goes straight back to the browser that asked for it.

# WhatsApp reminders

Match2B offers two ways to send reminders.

| | Click-to-chat | WhatsApp Business Platform (Cloud API) |
|---|---|---|
| Works in | Browser-only and server mode | Server mode |
| How | Opens WhatsApp with the message typed; you press send | The server sends an approved template |
| Cost | Free | Meta charges per delivered template message |
| Setup | None | Meta business account, phone number, approved template |
| Delivery status | You mark it sent | Sent → delivered → read, via webhook |

## Click-to-chat

Add the supplier's mobile number on the reminder card (10-digit Indian numbers get `91` added) and press **Open in WhatsApp**. Leave the number blank to pick the contact inside WhatsApp. Press **Mark as sent** afterwards.

## WhatsApp Business Platform

### 1. Set up the Cloud API
In Meta's developer dashboard, create an app with WhatsApp, add a business phone number and create a permanent access token for a system user. Note the **phone number ID**.

### 2. Submit the template
Create a template named `gstr2b_missing_invoices`, category **Utility**, language **English**, with this body:

```text
Hello {{1}}, this is {{2}} writing on behalf of our client {{3}} about GSTR-2B for {{4}}. These invoices from you are not reflected in GSTR-2B or show less tax: {{5}}. Input tax credit at risk: {{6}}. Please report or amend them in your GSTR-1/IFF before your next filing date and share the acknowledgement. Thank you.
```

Meta doesn't accept a template that starts or ends with a variable, which is why the body opens with "Hello" and closes with "Thank you." Sample values for review:

| Variable | Sample |
|---|---|
| `{{1}}` | Balaji Steel Traders |
| `{{2}}` | Mehta and Associates |
| `{{3}}` | Shreeji Textiles (24AAKCS4410P1Z3) |
| `{{4}}` | November 2026 |
| `{{5}}` | INV/0610 (₹17,979); 614 (₹23,344) |
| `{{6}}` | ₹41,322.85 |

Template variables can't contain line breaks, so the invoice list is joined with `; ` and capped at 700 characters, with "and N more" at the end. The order of parameters is fixed in [`reminderTemplateParams()`](../packages/core/src/report.js). If you change the template's wording, keep the six variables in this order or change that function too.

### 3. Configure Match2B

```ini
WA_TOKEN=EAAG…                 # system user access token
WA_PHONE_NUMBER_ID=1234567890
WA_TEMPLATE=gstr2b_missing_invoices
WA_TEMPLATE_LANG=en
WA_API_VERSION=v23.0           # update as Meta releases new Graph API versions
WA_APP_SECRET=…                # for webhook signatures
WA_VERIFY_TOKEN=any-long-random-string
```

Restart the server. Reminder cards now show **Send via WhatsApp API**.

### 4. Delivery webhooks (optional, recommended)
In the app's WhatsApp configuration, set the callback URL to `https://your-server/api/whatsapp/webhook`, the verify token to your `WA_VERIFY_TOKEN`, and subscribe to **messages**. Match2B verifies the `X-Hub-Signature-256` header with `WA_APP_SECRET` and updates each reminder to *delivered*, *read* or *failed*. The status shows under **Sent** in the reminder queue.

## Good practice

- Send only to suppliers who have agreed to receive messages from your firm.
- Keep it to one reminder per supplier per period; the queue is grouped that way on purpose.
- Pricing, categories and limits are set by Meta and change from time to time. Check Meta's current pricing page before you send at volume.

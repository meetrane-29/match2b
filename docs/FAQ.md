# Frequently asked questions

**Contents:** [Basics](#basics) · [Matching](#matching) · [Files](#files) · [Privacy](#privacy-and-security) · [Server, GSP and WhatsApp](#server-gsp-and-whatsapp) · [License and business](#license-and-business)

## Basics

### What is Match2B?
A free, open-source tool that reconciles a client's purchase register against their GSTR-2B, for many clients at once. It shows which invoices match, which need a human decision, which have a tax difference and which are missing from 2B. Then it writes the reminder to each supplier who needs to fix their filing.

### Who is it for?
CA firms, tax consultants and in-house accounts teams who reconcile 2B every month, especially for many GSTINs.

### Why does GSTR-2B decide ITC?
Since 1 January 2022, Section 16(2)(aa) of the CGST Act allows input tax credit only on invoices the supplier has reported, which reach the recipient through GSTR-2B. GSTR-2B for a month is generated on the 14th of the following month. An invoice missing from 2B usually means the supplier hasn't reported it in GSTR-1/IFF yet, so the credit on it can't be claimed until they do. This FAQ isn't legal advice; check the current rules for your client's situation.

### Does it file returns, claim ITC or talk to GSTN for me?
It doesn't file anything. It can *read* GSTR-2B from GSTN through a GSP if you run the self-hosted server and the client gives OTP consent. Filing and the final call on ITC stay with you.

### How is this different from the reconciliation in my GST software?
Most tools match exact invoice numbers, so `42` vs `INV/0042` shows up as two problems. Match2B reads numbers the way an accountant does, explains every fuzzy match, ranks *clients* by credit at risk, and turns the result into supplier reminders. It's also free, open and runs without sending your data anywhere.

## Matching

### What does "Check match" mean?
The engine found a likely pair but isn't certain: the numbers only match after normalising, or only the tax and date match, or the supplier filed under another GSTIN of the same PAN. You press **Confirm** or **Reject**. Nothing fuzzy counts as matched until you do.

### Why ₹1 tolerance?
Rounding differences of a few paise per tax head are common between invoicing software and the portal. ₹1 on the total tax absorbs them without hiding real errors. You can change it in Settings.

### Can `42` from one supplier match `42` from another?
No. Matching never crosses supplier GSTINs. The only cross-GSTIN check is the same-PAN pass, and it always asks you first.

### What happens when I reject a match?
Both invoices go back into the pool. The books invoice may find a better partner. If it doesn't, it shows as *not in 2B* and the 2B invoice as *not in books*.

### Are decisions saved if I upload the files again?
Yes. Decisions are keyed by supplier GSTIN and invoice number, not by row position.

### Credit notes, debit notes, amendments, imports?
Not yet. B2B invoices only for now. CDNR, B2BA and IMP are on the roadmap.

### What about IMS?
The Invoice Management System lets recipients accept, reject or keep invoices pending before 2B is generated. Match2B currently reconciles the generated 2B. Showing IMS actions alongside the match is on the roadmap.

## Files

### Which files does it read?
- The **GSTR-2B Excel** from the portal (it reads the B2B sheet and adds IGST, CGST, SGST and cess)
- The **GSTR-2B JSON** from the portal
- **Purchase registers** from Tally-style exports and most accounting software
- **Any CSV** with a GSTIN, an invoice number and a tax column

See [file-formats.md](file-formats.md) for the exact column names.

### My file isn't recognised.
Open a [file format issue](https://github.com/meetrane-29/match2b/issues/new?template=file-format.yml) with the column names and two **made-up** rows. Never attach a real client file.

### Excel doesn't load in the browser.
The Excel reader (SheetJS) loads from a CDN the first time you use it. If your network blocks it, save the sheet as CSV, or use the CLI or server.

## Privacy and security

### Are my client files uploaded anywhere?
Not in the web app. Files are read by JavaScript in your browser. If you run the server, data goes only to your server.

### Where is my work saved?
In your browser's local storage, on your computer. It isn't synced anywhere. Settings → **Delete all saved data** removes it. On a shared computer, clear it when you're done.

### Is the server safe to put on the internet?
Set `MATCH2B_API_KEY`, run it behind HTTPS (a reverse proxy such as Caddy or Nginx), and keep it updated. See [self-hosting.md](self-hosting.md).

## Server, GSP and WhatsApp

### Why do GSTN pull and WhatsApp sending need a server?
Both need secret credentials (GSP client keys, a WhatsApp access token), and neither can be safely called from a public web page. The server keeps the secrets and makes the calls.

### Which GSP works?
Any GSP whose API you have access to. Match2B ships a sandbox adapter and a configurable HTTP adapter. Map your GSP's endpoints in `.env`, or write a small adapter. See [gsp-integration.md](gsp-integration.md).

### Does WhatsApp sending cost money?
The free path is **Open in WhatsApp**, which opens a chat with the message typed out, and you press send. Sending through the WhatsApp Business Platform is charged by Meta per delivered template message, by category and country. Reminders fit the *utility* category. Check Meta's current rate card.

### Why does the WhatsApp API need a template?
Businesses can only start a conversation with an approved template message. [whatsapp.md](whatsapp.md) has the exact template to submit.

## License and business

### Why AGPL?
So the tool stays free for every firm. You can use, modify and self-host it at no cost. If you offer a modified version to other people as a network service, the AGPL requires you to share your changes under the same license. That stops someone from taking the work, closing it and reselling it.

### Can my firm use it commercially?
Yes. Using Match2B inside your practice, even for paying clients, is fine.

### Can I build a paid product on it?
Yes, if you comply with the AGPL. If you want different terms, open a discussion.

### Who maintains it?
[Meet Rane](https://github.com/meetrane-29), with contributions from anyone who sends a pull request.

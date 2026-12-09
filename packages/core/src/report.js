// SPDX-License-Identifier: AGPL-3.0-only
// Outputs: CSV report and supplier reminders (plain text and WhatsApp template parameters).

import { STATUS, STATUS_LABEL, REASON_LABEL } from './match.js';
import { csvCell } from './parse.js';
import { formatDate, formatINR, round2 } from './normalize.js';

/** Full reconciliation report as CSV, one line per row, ready for Excel. */
export function reportCsv(rows) {
  const head = ['Status', 'Match basis', 'Supplier GSTIN', 'Supplier', 'Books invoice', 'Books date', 'Books tax', '2B GSTIN', '2B invoice', '2B date', '2B tax', 'Difference', 'Credit at risk', 'Duplicate in books'];
  const lines = rows.map((r) => [
    STATUS_LABEL[r.status], r.reason ? REASON_LABEL[r.reason] + (r.confirmed ? ' (confirmed)' : '') : '',
    r.gstin, r.supplier,
    r.books?.invoice ?? '', formatDate(r.books?.date), r.books?.tax ?? '',
    r.gstr2b?.gstin ?? '', r.gstr2b?.invoice ?? '', formatDate(r.gstr2b?.date), r.gstr2b?.tax ?? '',
    r.taxDiff ?? '', r.atRisk, r.duplicate ? 'Yes' : '',
  ]);
  return [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\n');
}

/**
 * Group the rows that put credit at risk by supplier GSTIN: one reminder per supplier.
 * @returns {{ gstin, supplier, items: object[], amount: number }[]} sorted by amount, largest first
 */
export function reminderGroups(rows) {
  const by = new Map();
  for (const r of rows) {
    if (!(r.atRisk > 0)) continue;
    if (!by.has(r.gstin)) by.set(r.gstin, { gstin: r.gstin, supplier: r.supplier, items: [], amount: 0 });
    const g = by.get(r.gstin);
    g.items.push(r);
    g.amount = round2(g.amount + r.atRisk);
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount);
}

const line = (r) => r.status === STATUS.NOT_IN_2B
  ? `${r.books.invoice} dated ${formatDate(r.books.date)}, tax ${formatINR(r.books.tax)}: not in GSTR-2B`
  : `${r.books.invoice} dated ${formatDate(r.books.date)}: tax in 2B ${formatINR(r.gstr2b.tax)}, invoice shows ${formatINR(r.books.tax)}`;

/**
 * The reminder as free text (for WhatsApp click-to-chat, email or copy-paste).
 * @param {{gstin, supplier, items, amount}} group from reminderGroups
 * @param {{ client: string, clientGstin?: string, period: string, firm: string }} ctx
 */
export function reminderText(group, ctx) {
  return [
    `Namaste ${group.supplier || group.gstin} team,`,
    '',
    `We are reconciling GSTR-2B for our client ${ctx.client}${ctx.clientGstin ? ` (GSTIN ${ctx.clientGstin})` : ''} for ${ctx.period}. These invoices from you need attention:`,
    '',
    ...group.items.map((r) => '• ' + line(r)),
    '',
    `Input tax credit at risk: ${formatINR(group.amount)}.`,
    'Please report or amend them in your GSTR-1/IFF before your next filing date and share the acknowledgement.',
    '',
    'Thank you,',
    ctx.firm,
  ].join('\n');
}

/**
 * Parameters for an approved WhatsApp utility template (see docs/whatsapp.md).
 * Template parameters may not contain new lines, tabs or more than four spaces in a row,
 * so the invoice list is joined with "; " and capped in length.
 * Order: {{1}} supplier, {{2}} firm, {{3}} client, {{4}} period, {{5}} invoice list, {{6}} amount at risk
 */
export function reminderTemplateParams(group, ctx, maxListLength = 700) {
  const clean = (s) => String(s ?? '').replace(/[\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim();
  let list = group.items.map((r) => `${r.books.invoice} (${formatINR(r.atRisk, 0)})`).join('; ');
  if (list.length > maxListLength) {
    const shown = [];
    let len = 0;
    for (const r of group.items) {
      const s = `${r.books.invoice} (${formatINR(r.atRisk, 0)})`;
      if (len + s.length + 2 > maxListLength - 20) break;
      shown.push(s); len += s.length + 2;
    }
    list = shown.join('; ') + `; and ${group.items.length - shown.length} more`;
  }
  return [group.supplier || group.gstin, ctx.firm, ctx.client + (ctx.clientGstin ? ` (${ctx.clientGstin})` : ''), ctx.period, list, formatINR(group.amount)].map(clean);
}

/** WhatsApp click-to-chat link. 10-digit Indian mobiles get the 91 prefix; blank opens the contact picker. */
export function whatsappLink(phone, text) {
  const d = String(phone ?? '').replace(/\D/g, '');
  const n = d.length === 10 ? '91' + d : d;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

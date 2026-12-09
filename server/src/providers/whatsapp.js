// SPDX-License-Identifier: AGPL-3.0-only
// WhatsApp Business Platform (Cloud API): send an approved utility template, verify and read webhooks.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

import { createHmac, timingSafeEqual } from 'node:crypto';

export class WhatsAppError extends Error {
  constructor(message, status = 502) { super(message); this.name = 'WhatsAppError'; this.status = status; }
}

/** Normalise an Indian mobile to E.164 digits without '+'. 10 digits get 91 in front. */
export function toWaNumber(phone) {
  const d = String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) return '91' + d;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}

export function createWhatsApp(cfg, fetchImpl = fetch) {
  const configured = Boolean(cfg.token && cfg.phoneNumberId);
  return {
    configured,
    /** Send the reminder template. params are the template's body variables, in order. */
    async sendTemplate({ to, params }) {
      if (!configured) throw new WhatsAppError('WhatsApp is not configured on this server. Set WA_TOKEN and WA_PHONE_NUMBER_ID.', 501);
      const number = toWaNumber(to);
      if (!number) throw new WhatsAppError('Enter a valid mobile number.', 400);
      const res = await fetchImpl(`${cfg.apiBase}/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${cfg.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: number,
          type: 'template',
          template: {
            name: cfg.template,
            language: { code: cfg.language },
            components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new WhatsAppError(json?.error?.message ?? `WhatsApp returned ${res.status}`, res.status >= 500 ? 502 : 400);
      return { messageId: json?.messages?.[0]?.id ?? null, to: number };
    },

    /** GET webhook verification: echo hub.challenge when the verify token matches. */
    verifySubscription(query) {
      if (query.get('hub.mode') === 'subscribe' && cfg.verifyToken && query.get('hub.verify_token') === cfg.verifyToken) return query.get('hub.challenge');
      return null;
    },

    /** Check X-Hub-Signature-256 against the raw body. Without WA_APP_SECRET, all signatures fail. */
    verifySignature(rawBody, header) {
      if (!cfg.appSecret || !header?.startsWith('sha256=')) return false;
      const want = Buffer.from('sha256=' + createHmac('sha256', cfg.appSecret).update(rawBody).digest('hex'));
      const got = Buffer.from(header);
      return want.length === got.length && timingSafeEqual(want, got);
    },
  };
}

/** Pull delivery statuses out of a webhook payload: [{ messageId, status, at, error }] */
export function statusesFromWebhook(body) {
  const out = [];
  for (const entry of body?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const s of change.value?.statuses ?? []) {
        out.push({
          messageId: s.id,
          status: s.status, // sent | delivered | read | failed
          at: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString(),
          error: s.errors?.[0]?.title ?? s.errors?.[0]?.message ?? null,
        });
      }
    }
  }
  return out;
}

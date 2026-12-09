// SPDX-License-Identifier: AGPL-3.0-only
// GSP adapters. Pulling GSTR-2B needs a licensed GST Suvidha Provider (GSP) and the
// taxpayer's OTP consent. Every GSP publishes its own API, so this file defines the
// interface Match2B needs and ships two adapters:
//
//   sandbox  returns fictional data, for demos and development
//   http     a config-driven adapter for GSPs that expose JSON "enriched" APIs, where the
//            GSP handles GSTN encryption. Map the three paths in .env to your GSP's spec.
//
// Interface:
//   requestOtp({ gstin, username })              -> { requestId, message }
//   fetchGstr2b({ gstin, username, period, otp, requestId }) -> GSTR-2B JSON (portal format)
//
// period is MMYYYY, e.g. "112026" for November 2026.

import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { validateGstin } from '@match2b/core';

export class GspError extends Error {
  constructor(message, status = 502) { super(message); this.name = 'GspError'; this.status = status; }
}

function checkInput({ gstin, period }) {
  if (!validateGstin(gstin).shape) throw new GspError('That GSTIN does not look right.', 400);
  if (period != null && !/^(0[1-9]|1[0-2])\d{4}$/.test(String(period))) throw new GspError('Period must be MMYYYY, e.g. 112026.', 400);
}

export function sandboxGsp() {
  const pending = new Map();
  return {
    name: 'sandbox',
    async requestOtp({ gstin, username }) {
      checkInput({ gstin });
      const requestId = randomUUID();
      pending.set(requestId, { gstin, username });
      return { requestId, message: 'Sandbox: any 6-digit OTP works.' };
    },
    async fetchGstr2b({ gstin, period, otp, requestId }) {
      checkInput({ gstin, period });
      if (!pending.has(requestId)) throw new GspError('OTP request expired. Request a new OTP.', 401);
      if (!/^\d{6}$/.test(String(otp ?? ''))) throw new GspError('Enter the 6-digit OTP.', 400);
      pending.delete(requestId);
      const json = JSON.parse(await readFile(new URL('../../../examples/gstr2b-portal-sample.json', import.meta.url), 'utf8'));
      json.data.gstin = gstin;
      json.data.rtnprd = period;
      return json;
    },
  };
}

export function httpGsp(cfg, fetchImpl = fetch) {
  if (!cfg.baseUrl) throw new Error('GSP_PROVIDER=http needs GSP_BASE_URL.');
  const sessions = new Map();
  const call = async (path, { method = 'POST', body, headers = {} } = {}) => {
    const res = await fetchImpl(cfg.baseUrl.replace(/\/$/, '') + path, {
      method,
      headers: { 'content-type': 'application/json', 'client-id': cfg.clientId, 'client-secret': cfg.clientSecret, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!res.ok) throw new GspError(json?.error?.message ?? json?.message ?? `GSP returned ${res.status}`, res.status === 401 ? 401 : 502);
    return json;
  };
  const fill = (p, v) => p.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(v[k] ?? ''));
  return {
    name: 'http',
    async requestOtp({ gstin, username }) {
      checkInput({ gstin });
      const r = await call(fill(cfg.otpPath, { gstin, username }), { body: { gstin, username } });
      const requestId = r.requestId ?? r.request_id ?? r.txn ?? randomUUID();
      sessions.set(requestId, { gstin, username, txn: r.txn ?? r.requestId ?? null });
      return { requestId, message: 'OTP sent to the registered mobile and email of the GSTIN.' };
    },
    async fetchGstr2b({ gstin, username, period, otp, requestId }) {
      checkInput({ gstin, period });
      const s = sessions.get(requestId);
      if (!s) throw new GspError('OTP request expired. Request a new OTP.', 401);
      const auth = await call(fill(cfg.authPath, { gstin, username }), { body: { gstin, username: s.username ?? username, otp, txn: s.txn } });
      const token = auth.authToken ?? auth.auth_token ?? auth.token ?? auth.access_token;
      if (!token) throw new GspError('The GSP did not return an auth token.');
      sessions.delete(requestId);
      return call(fill(cfg.gstr2bPath, { gstin, period }), { method: 'GET', headers: { 'auth-token': token, authorization: `Bearer ${token}`, gstin } });
    },
  };
}

export function createGsp(cfg) {
  if (cfg.provider === 'http') return httpGsp(cfg);
  if (cfg.provider === 'sandbox') return sandboxGsp();
  throw new Error(`Unknown GSP_PROVIDER "${cfg.provider}". Use sandbox or http.`);
}

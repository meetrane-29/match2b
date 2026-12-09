// SPDX-License-Identifier: AGPL-3.0-only
// All configuration comes from environment variables. See .env.example.

export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT ?? 8080),
    host: env.HOST ?? '127.0.0.1',
    apiKey: env.MATCH2B_API_KEY || null,
    dataDir: env.DATA_DIR ?? './data',
    maxBodyBytes: Number(env.MAX_BODY_MB ?? 20) * 1024 * 1024,
    gsp: {
      provider: env.GSP_PROVIDER ?? 'sandbox', // sandbox | http
      baseUrl: env.GSP_BASE_URL ?? '',
      clientId: env.GSP_CLIENT_ID ?? '',
      clientSecret: env.GSP_CLIENT_SECRET ?? '',
      otpPath: env.GSP_OTP_PATH ?? '/authenticate/otp',
      authPath: env.GSP_AUTH_PATH ?? '/authenticate/token',
      gstr2bPath: env.GSP_GSTR2B_PATH ?? '/returns/gstr2b?gstin={gstin}&rtnprd={period}',
    },
    whatsapp: {
      token: env.WA_TOKEN || null,
      phoneNumberId: env.WA_PHONE_NUMBER_ID || null,
      template: env.WA_TEMPLATE ?? 'gstr2b_missing_invoices',
      language: env.WA_TEMPLATE_LANG ?? 'en',
      apiVersion: env.WA_API_VERSION ?? 'v23.0',
      apiBase: env.WA_API_BASE ?? 'https://graph.facebook.com',
      appSecret: env.WA_APP_SECRET || null,
      verifyToken: env.WA_VERIFY_TOKEN || null,
    },
  };
}

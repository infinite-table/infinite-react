/*
 * Sends the license to its buyer, through Resend (resend.com), from
 * mail.infinite-table.com. The email is in ./license-email.ts.
 */

import { licenseEmail, type LicenseEmailDetails } from './license-email';

export type EmailEnv = {
  /** a Resend key that can only send, from mail.infinite-table.com */
  RESEND_API_KEY?: string;
  /** vars in wrangler.jsonc */
  LICENSE_EMAIL_FROM?: string;
  LICENSE_EMAIL_REPLY_TO?: string;
  /** for the tests */
  RESEND_ENDPOINT?: string;
};

/** Waits before the 2nd and the 3rd attempt */
const BACKOFF_MS = [500, 2000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends the email, and returns Resend's id for it. Network errors, 429 and
 * 5xx answers are tried again (3 attempts in all), with the same
 * idempotency key, so a retry can't send a second email. Throws when the
 * email wasn't accepted.
 */
export async function sendLicense(
  env: EmailEnv,
  license: LicenseEmailDetails & { email: string },
  /** the same for every attempt to send this email, e.g. Paddle's alert id */
  idempotencyKey: string = crypto.randomUUID(),
) {
  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is not set');
  }
  const { subject, text, html } = licenseEmail(license);
  const request = {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey,
    },
    body: JSON.stringify({
      from:
        env.LICENSE_EMAIL_FROM ||
        'Infinite Table <licenses@mail.infinite-table.com>',
      to: [license.email],
      reply_to: env.LICENSE_EMAIL_REPLY_TO || 'admin@infinite-table.com',
      subject,
      text,
      html,
      tags: [{ name: 'category', value: 'license' }],
    }),
  };
  const url = `${env.RESEND_ENDPOINT || 'https://api.resend.com'}/emails`;

  let lastError: unknown;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, request);
    } catch (error) {
      lastError = error;
      if (attempt < BACKOFF_MS.length) await wait(BACKOFF_MS[attempt]);
      continue;
    }
    if (response.ok) {
      const { id } = (await response.json().catch(() => ({}))) as {
        id?: string;
      };
      return id ?? '';
    }
    const answer = (await response.text().catch(() => '')).slice(0, 300);
    lastError = new Error(`Resend answered ${response.status}: ${answer}`);
    if (response.status !== 429 && response.status < 500) break;
    if (attempt < BACKOFF_MS.length) {
      // Resend says how long to wait when it limits the rate
      const retryAfter = Number(response.headers.get('retry-after')) * 1000;
      await wait(
        Math.min(Math.max(retryAfter || 0, BACKOFF_MS[attempt]), 10_000),
      );
    }
  }
  throw lastError;
}

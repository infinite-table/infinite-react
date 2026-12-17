/*
 * Infinite Table licenses, at the paths the functions had on Netlify:
 *
 * - /.netlify/functions/on-paddle-subscription: Paddle's webhook. A payment
 *   makes a license, saves it and sends it to the buyer.
 * - /.netlify/functions/email-license: a license made by hand, saved and,
 *   with an email address, sent. Needs the shared secret.
 *
 * This Worker has no address of its own: infinite-table.com's Worker passes
 * those two paths on to it (a service binding).
 */

import { sendLicense, type EmailEnv } from './send-license';
import { isSignedByPaddle, type Fields } from './paddle-signature';
import { licenseEndDate, makeLicense, type LicenseEnv } from './license';

interface Env extends EmailEnv, LicenseEnv {
  /** the secret that email-license needs (the name it had on Netlify) */
  NEXT_PUBLIC_SECURITY_CHECK?: string;
  /** Paddle's public key: the PEM, or only its base64 */
  PADDLE_PUBLIC_KEY?: string;
}

const PATH = '/.netlify/functions/';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
};

const text = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' },
  });

/** Paddle sends a form (url-encoded); the fields that are text. */
async function readForm(request: Request) {
  const form = await request.formData();
  const fields: Fields = {};
  for (const [name, value] of form) {
    if (typeof value === 'string') fields[name] = value;
  }
  return fields;
}

async function onPaddleSubscription(request: Request, env: Env) {
  let fields: Fields;
  try {
    fields = await readForm(request);
  } catch {
    return text('Unreadable request', 400);
  }

  // Only Paddle may ask for a license: it signs its webhooks. Without the
  // key, nothing is accepted.
  if (!(await isSignedByPaddle(fields, env.PADDLE_PUBLIC_KEY))) {
    console.warn('refused: not signed by Paddle', fields.alert_name);
    return text('Invalid signature', 403);
  }

  if (fields.alert_name !== 'subscription_payment_succeeded') {
    return text(
      `Not a subscription_payment_succeeded alert: ${fields.alert_name}`,
    );
  }

  // what the site's checkout passed on: the license's owner and size
  let owner: string;
  let count: number;
  try {
    ({ owner, count } = JSON.parse(fields.passthrough));
  } catch {
    console.error('a payment without a readable passthrough', {
      subscription_id: fields.subscription_id,
    });
    return text('Unreadable passthrough', 400);
  }
  const { email, subscription_id, alert_id } = fields;
  console.log('payment', { subscription_id, owner, count });

  // Paddle gets a 200 also when something fails below, as it did from
  // Netlify: it would send the payment again, and make a second license.
  let key: string;
  try {
    key = await makeLicense(
      {
        owner,
        count,
        // also tells apart two payments of the same owner on the same day
        ref: subscription_id ? `paddle-${subscription_id}` : undefined,
        email,
        source: 'Paddle',
      },
      env,
    );
  } catch (error) {
    console.error('no license for', { subscription_id, owner }, error);
    return text(`License generation error: ${error}`);
  }

  let emailId: string;
  try {
    // Paddle sends an alert again when it got no answer: one email per alert
    emailId = await sendLicense(
      env,
      { email, owner, count: Number(count), key, endDate: licenseEndDate(key) },
      alert_id ? `paddle-alert-${alert_id}` : undefined,
    );
  } catch (error) {
    console.error('license not sent', { subscription_id, owner }, error);
    return text(`Email error: ${error}`);
  }

  console.log('license sent', { subscription_id, owner, count, emailId });
  return new Response(JSON.stringify(fields), {
    headers: { ...CORS, 'content-type': 'application/json' },
  });
}

async function emailLicense(request: Request, env: Env) {
  let body: Record<string, any>;
  try {
    body = await request.json();
  } catch {
    return text('Unreadable request', 400);
  }

  if (
    !body?.action ||
    !env.NEXT_PUBLIC_SECURITY_CHECK ||
    body.secret !== env.NEXT_PUBLIC_SECURITY_CHECK
  ) {
    console.warn('email-license: refused');
    return text('not found');
  }

  const { owner, count, email, ref, action, startDate, endDate } = body;

  let key: string;
  try {
    key = await makeLicense(
      { owner, count, ref, email, startDate, endDate, source: 'email-license' },
      env,
    );
  } catch (error) {
    console.error('email-license: no license for', { owner }, error);
    return text(`License generation error: ${error}`);
  }

  if (action === 'save' || !email) {
    console.log('email-license: saved', { owner, count });
    return text('License key was saved!');
  }

  const details = { owner, count, email, ref, date: licenseEndDate(key) };
  let emailId: string;
  try {
    emailId = await sendLicense(env, {
      email,
      owner,
      count: Number(count),
      key,
      endDate: details.date,
    });
  } catch (error) {
    console.error('email-license: not sent', { owner }, error);
    return text(`Email error: ${error}`);
  }
  console.log('email-license: sent', { owner, count, emailId });
  return text(`All good: ${JSON.stringify(details)}`);
}

const FUNCTIONS: Record<
  string,
  (request: Request, env: Env) => Promise<Response>
> = {
  'on-paddle-subscription': onPaddleSubscription,
  'email-license': emailLicense,
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const name = url.pathname.startsWith(PATH)
      ? url.pathname.slice(PATH.length).replace(/\/$/, '')
      : '';
    const run = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;

    if (!run) {
      return text('Not found', 404);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS });
    }
    if (request.method !== 'POST') {
      return text('Method not allowed', 405);
    }
    return run(request, env);
  },
} satisfies ExportedHandler<Env>;

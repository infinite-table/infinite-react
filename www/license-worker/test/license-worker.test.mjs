// The Worker on `wrangler dev --local`, with a server that stands in for
// Airtable and Resend. Needs the private license package (npm ci).

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { phpSerialize } from '../src/paddle-signature.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const SECRET = 'the-shared-secret';

let folder;
let services;
let worker;
let base;
/** What Airtable and Resend got */
let calls = [];
/** What they answer: a status per service */
let answers = {};

const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server.address().port)),
  );

async function freePort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

before(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'license-worker-'));
  services = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const service = request.url.startsWith('/v0/') ? 'airtable' : 'resend';
    calls.push({
      service,
      url: request.url,
      authorization: request.headers.authorization,
      idempotencyKey: request.headers['idempotency-key'],
      body: JSON.parse(Buffer.concat(chunks).toString()),
    });
    const status = answers[service] ?? 200;
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify(
        status !== 200
          ? { statusCode: status, name: 'error', message: 'refused' }
          : service === 'airtable'
            ? { records: [{ id: 'rec1' }] }
            : { id: `email-${calls.length}` },
      ),
    );
  });
  const servicesUrl = `http://127.0.0.1:${await listen(services)}`;

  const port = await freePort();
  base = `http://127.0.0.1:${port}/.netlify/functions`;
  const vars = {
    AIRTABLE_API_KEY: 'test-airtable-key',
    AIRTABLE_ENDPOINT: servicesUrl,
    RESEND_API_KEY: 'test-resend-key',
    RESEND_ENDPOINT: servicesUrl,
    NEXT_PUBLIC_SECURITY_CHECK: SECRET,
    PADDLE_PUBLIC_KEY: publicKey
      .replace(/-----[A-Z ]+-----/g, '')
      .replace(/\s/g, ''),
  };
  worker = spawn(
    path.join(root, 'node_modules/.bin/wrangler'),
    [
      ...['dev', '--local', '--ip', '127.0.0.1', '--port', String(port)],
      ...['--persist-to', path.join(folder, 'state')],
      ...Object.entries(vars).flatMap(([name, value]) => [
        '--var',
        `${name}:${value}`,
      ]),
    ],
    { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  worker.stdout.on('data', (data) => (output += data));
  worker.stderr.on('data', (data) => (output += data));

  for (const end = Date.now() + 60_000; ;) {
    const up = await fetch(`${base}/none`).then(
      (response) => response.status === 404,
      () => false,
    );
    if (up) break;
    if (Date.now() > end) throw new Error(`wrangler didn't start:\n${output}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
});

after(() => {
  try {
    process.kill(-worker.pid);
  } catch {
    // it has exited already
  }
  services?.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

beforeEach(() => {
  calls = [];
  answers = {};
});

/** Paddle's webhook: a signed form. */
function paddle(fields, { sign = true } = {}) {
  const signed = sign
    ? {
        ...fields,
        p_signature: crypto
          .createSign('sha1')
          .update(phpSerialize(fields))
          .sign(privateKey, 'base64'),
      }
    : fields;
  return fetch(`${base}/on-paddle-subscription`, {
    method: 'POST',
    body: new URLSearchParams(signed),
  });
}

const PAYMENT = {
  alert_id: '987654',
  alert_name: 'subscription_payment_succeeded',
  email: 'buyer@example.com',
  passthrough: JSON.stringify({ owner: 'Zoë & Co', count: 3 }),
  quantity: '3',
  subscription_id: '1234567',
};

/** The license package's own check of a key: its fields, or a throw. */
function decode(key) {
  const output = execFileSync(
    process.execPath,
    [
      path.join(
        root,
        'node_modules/@adaptabletools/infinite-license/bin/decode-cli.js',
      ),
      '-k',
      key,
    ],
    { encoding: 'utf8' },
  );
  assert.doesNotMatch(output, /invalid/i);
  return output;
}

test('a payment: a license, saved and sent', async () => {
  const response = await paddle(PAYMENT);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal((await response.json()).subscription_id, '1234567');

  const [airtable, resend] = calls;
  assert.equal(calls.length, 2);

  assert.equal(airtable.service, 'airtable');
  assert.equal(airtable.authorization, 'Bearer test-airtable-key');
  assert.match(airtable.url, /^\/v0\/app\w+\/Infinite%20License%20Keys$/);
  const { fields } = airtable.body.records[0];
  assert.equal(fields.Owner, 'Zoë & Co');
  assert.equal(fields['Dev count'], 3);
  // a year from today
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(fields['Start Date'], today);
  assert.equal(
    fields['End Date'],
    `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`,
  );
  assert.match(decode(fields.LicenseKey), /owner: 'Zoë & Co'/);

  assert.equal(resend.service, 'resend');
  assert.equal(resend.url, '/emails');
  assert.equal(resend.authorization, 'Bearer test-resend-key');
  // Paddle sends an alert again when it got no answer: one email per alert
  assert.equal(resend.idempotencyKey, 'paddle-alert-987654');
  const email = resend.body;
  assert.deepEqual(email.to, ['buyer@example.com']);
  assert.equal(email.from, 'Infinite Table <licenses@mail.infinite-table.com>');
  assert.equal(email.reply_to, 'admin@infinite-table.com');
  assert.equal(email.subject, 'Your Infinite Table license key');
  const escaped = fields.LicenseKey.replace(/&/g, '&amp;');
  for (const [body, key] of [
    [email.text, fields.LicenseKey],
    [email.html, escaped],
  ]) {
    assert.ok(body.includes(key), 'the key');
    assert.match(body, /3 developers/);
    assert.ok(body.includes(longDate(fields['End Date'])), 'the end date');
  }
  assert.match(email.text, /for Zoë & Co,/);
  // the owner is escaped in the HTML
  assert.match(email.html, /<strong>Zoë &amp; Co<\/strong>/);
});

/** 2027-12-09 → 9 December 2027, as the email writes it */
const longDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

test('only what Paddle signed makes a license', async () => {
  const unsigned = await paddle(PAYMENT, { sign: false });
  assert.equal(unsigned.status, 403);

  const forged = await paddle({ ...PAYMENT, p_signature: 'bm9wZQ==' }, {
    sign: false,
  });
  assert.equal(forged.status, 403);

  const multipart = new FormData();
  for (const [name, value] of Object.entries(PAYMENT)) {
    multipart.append(name, value);
  }
  const unsignedMultipart = await fetch(`${base}/on-paddle-subscription`, {
    method: 'POST',
    body: multipart,
  });
  assert.equal(unsignedMultipart.status, 403);

  const garbage = await fetch(`${base}/on-paddle-subscription`, {
    method: 'POST',
    headers: { 'content-type': 'multipart/form-data; boundary=x' },
    body: 'not a form',
  });
  assert.equal(garbage.status, 400);

  assert.deepEqual(calls, []);
});

test('other alerts are answered, and make nothing', async () => {
  const response = await paddle({
    alert_name: 'subscription_created',
    email: 'buyer@example.com',
  });
  assert.equal(response.status, 200);
  assert.equal(
    await response.text(),
    'Not a subscription_payment_succeeded alert: subscription_created',
  );
  assert.deepEqual(calls, []);
});

test('nothing is sent when Airtable refuses the license', async () => {
  answers.airtable = 401;
  const response = await paddle(PAYMENT);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /^License generation error: /);
  assert.deepEqual(
    calls.map((call) => call.service),
    ['airtable'],
  );
});

test('Resend is tried 3 times when it fails, with one idempotency key', async () => {
  answers.resend = 500;
  const response = await paddle(PAYMENT);
  assert.match(await response.text(), /^Email error: .*500/);
  const sends = calls.filter((call) => call.service === 'resend');
  assert.equal(sends.length, 3);
  assert.deepEqual(
    [...new Set(sends.map((call) => call.idempotencyKey))],
    ['paddle-alert-987654'],
  );
});

test('an email that Resend refuses is not tried again', async () => {
  answers.resend = 422;
  const response = await paddle(PAYMENT);
  assert.match(await response.text(), /^Email error: .*422/);
  assert.equal(calls.filter((call) => call.service === 'resend').length, 1);
});

test('a payment without a readable passthrough', async () => {
  const response = await paddle({ ...PAYMENT, passthrough: 'not json' });
  assert.equal(response.status, 400);
  assert.deepEqual(calls, []);
});

const emailLicense = (body) =>
  fetch(`${base}/email-license`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

test('email-license needs the secret', async () => {
  for (const secret of [undefined, '', 'wrong']) {
    const response = await emailLicense({
      action: 'send',
      secret,
      owner: 'X',
      count: 1,
    });
    assert.equal(await response.text(), 'not found');
  }
  assert.deepEqual(calls, []);
});

test('email-license saves a license, and sends it when there is an email', async () => {
  const license = {
    secret: SECRET,
    owner: 'Some Company',
    count: 5,
    ref: 'invoice 42',
    startDate: '2026-01-01',
    endDate: '2027-01-01',
  };
  const saved = await emailLicense({ ...license, action: 'save' });
  assert.equal(await saved.text(), 'License key was saved to airtable!');
  assert.deepEqual(
    calls.map((call) => call.service),
    ['airtable'],
  );
  const { fields } = calls[0].body.records[0];
  assert.equal(fields.Ref, 'invoice 42');
  assert.equal(fields['Start Date'], '2026-01-01');
  assert.equal(fields['End Date'], '2027-01-01');
  assert.equal(fields['Dev count'], 5);

  calls = [];
  const sent = await emailLicense({
    ...license,
    action: 'send',
    email: 'someone@example.com',
  });
  assert.equal(
    await sent.text(),
    `All good: ${JSON.stringify({
      owner: 'Some Company',
      count: 5,
      email: 'someone@example.com',
      ref: 'invoice 42',
      date: '2027-01-01',
    })}`,
  );
  assert.deepEqual(
    calls.map((call) => call.service),
    ['airtable', 'resend'],
  );
  const email = calls[1].body;
  assert.deepEqual(email.to, ['someone@example.com']);
  assert.match(email.text, /for Some Company, for 5 developers, valid until 1 January 2027:/);
  assert.ok(email.text.includes(calls[0].body.records[0].fields.LicenseKey));
});

test('email-license refuses what would make a broken license', async () => {
  for (const wrong of [
    { owner: '' },
    { count: 0 },
    { count: 'many' },
    { endDate: 'next year' },
    { startDate: '2026-02-30' },
    { startDate: '2027-01-01', endDate: '2026-01-01' },
    { endDate: '2020-01-01' },
  ]) {
    const response = await emailLicense({
      action: 'save',
      secret: SECRET,
      owner: 'X',
      count: 1,
      ...wrong,
    });
    assert.match(await response.text(), /^License generation error: /);
  }
  assert.deepEqual(calls, []);
});

test('CORS, methods and other paths', async () => {
  const options = await fetch(`${base}/email-license`, { method: 'OPTIONS' });
  assert.equal(options.status, 200);
  assert.equal(options.headers.get('access-control-allow-origin'), '*');
  assert.equal(options.headers.get('access-control-allow-headers'), '*');

  assert.equal((await fetch(`${base}/email-license`)).status, 405);
  assert.equal((await fetch(`${base}/json-server`)).status, 404);
  assert.equal((await fetch(`${base}/../other`)).status, 404);
});

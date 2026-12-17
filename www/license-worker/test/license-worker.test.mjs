// The Worker on `wrangler dev --local`, with a server that stands in for
// Resend, and a Worker in place of the license store. The keys it makes are checked with the grid's own code.
// Needs wrangler (npm ci).

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

import { aYearAfter, makeLicense } from '../src/license.ts';
import { phpSerialize } from '../src/paddle-signature.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const SECRET = 'the-shared-secret';

/** An Ed25519 key pair, as the settings have it: 32 bytes each, base64url */
function signingKeys() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const { d, x } = pair.privateKey.export({ format: 'jwk' });
  return { private: d, public: x };
}
const signing = signingKeys();

/** The grid's license check (useLicense/decode.ts) */
let grid;

let folder;
let services;
let worker;
let base;
/** What the license store and Resend got */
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
  const outfile = path.join(folder, 'grid-license.mjs');
  await build({
    entryPoints: [
      path.join(
        root,
        '../../source/src/components/InfiniteTable/hooks/useLicense/decode.ts',
      ),
    ],
    bundle: true,
    format: 'esm',
    outfile,
  });
  grid = await import(outfile);

  services = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const service = request.url === '/store' ? 'store' : 'resend';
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
          : { id: `email-${calls.length}` },
      ),
    );
  });
  const servicesUrl = `http://127.0.0.1:${await listen(services)}`;

  // in place of the license store: it passes on what it gets
  const store = path.join(folder, 'store');
  fs.mkdirSync(store);
  fs.writeFileSync(
    path.join(store, 'index.js'),
    `import { WorkerEntrypoint } from 'cloudflare:workers';
    export default class extends WorkerEntrypoint {
      async save(license) {
        const response = await fetch('${servicesUrl}/store', {
          method: 'POST',
          body: JSON.stringify(license),
        });
        if (!response.ok) throw new Error('not saved');
      }
    }`,
  );
  const storeConfig = path.join(store, 'wrangler.json');
  fs.writeFileSync(
    storeConfig,
    JSON.stringify({
      name: 'license-store',
      main: 'index.js',
      compatibility_date: '2026-11-27',
    }),
  );

  const port = await freePort();
  base = `http://127.0.0.1:${port}/.netlify/functions`;
  const vars = {
    RESEND_API_KEY: 'test-resend-key',
    RESEND_ENDPOINT: servicesUrl,
    NEXT_PUBLIC_SECURITY_CHECK: SECRET,
    SIGNING_KEY_INFINITE: signing.private,
    LICENSE_PUBLIC_KEY: signing.public,
    PADDLE_PUBLIC_KEY: publicKey
      .replace(/-----[A-Z ]+-----/g, '')
      .replace(/\s/g, ''),
  };
  worker = spawn(
    path.join(root, 'node_modules/.bin/wrangler'),
    [
      ...['dev', '--local', '--ip', '127.0.0.1', '--port', String(port)],
      ...['--config', path.join(root, 'wrangler.jsonc')],
      ...['--config', storeConfig],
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

  for (const end = Date.now() + 60_000; ; ) {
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

/** What the grid reads in a key; throws when it doesn't accept it. */
const decode = (key) => grid.decode(key, signing.public);

test('a payment: a license, saved and sent', async () => {
  const response = await paddle(PAYMENT);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal((await response.json()).subscription_id, '1234567');

  const [store, resend] = calls;
  assert.equal(calls.length, 2);

  assert.equal(store.service, 'store');
  const { licenseKey, email: savedEmail, source } = store.body;
  assert.equal(savedEmail, 'buyer@example.com');
  assert.equal(source, 'Paddle');
  // a year from today
  const today = new Date().toISOString().slice(0, 10);
  const endDate = aYearAfter(today);
  const license = decode(licenseKey);
  assert.equal(license.owner, 'Zoë & Co');
  assert.equal(license.count, 3);
  assert.equal(license.type, 'universal');
  assert.equal(license.start.toISOString().slice(0, 10), today);
  assert.equal(license.end.toISOString().slice(0, 10), endDate);
  assert.equal(license.ref, 'paddle-1234567');
  // who it is for and until when can be read in the key itself
  assert.ok(licenseKey.includes(`|EndDate=${endDate}|`));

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
  const escaped = licenseKey.replace(/&/g, '&amp;');
  for (const [body, key] of [
    [email.text, licenseKey],
    [email.html, escaped],
  ]) {
    assert.ok(body.includes(key), 'the key');
    assert.match(body, /3 developers/);
    assert.ok(body.includes(longDate(endDate)), 'the end date');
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

  const forged = await paddle(
    { ...PAYMENT, p_signature: 'bm9wZQ==' },
    {
      sign: false,
    },
  );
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

test('a license that is not saved is not sent', async () => {
  answers.store = 500;
  const response = await paddle(PAYMENT);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /^License generation error: /);
  assert.deepEqual(
    calls.map((call) => call.service),
    ['store'],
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
  assert.equal(await saved.text(), 'License key was saved!');
  assert.deepEqual(
    calls.map((call) => call.service),
    ['store'],
  );
  assert.equal(calls[0].body.source, 'email-license');
  const made = decode(calls[0].body.licenseKey);
  assert.equal(made.ref, 'invoice 42');
  assert.equal(made.start.toISOString().slice(0, 10), '2026-01-01');
  assert.equal(made.end.toISOString().slice(0, 10), '2027-01-01');
  assert.equal(made.count, 5);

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
    ['store', 'resend'],
  );
  const email = calls[1].body;
  assert.deepEqual(email.to, ['someone@example.com']);
  assert.match(
    email.text,
    /for Some Company, for 5 developers, valid until 1 January 2027:/,
  );
  assert.ok(email.text.includes(calls[0].body.licenseKey));
});

test('"=" and "|" in the owner and the ref stay part of them', async () => {
  const owner = 'A|EndDate=2099-01-01 = B';
  await emailLicense({
    action: 'save',
    secret: SECRET,
    owner,
    count: 2,
    ref: 'x=1|S=y',
    startDate: '2027-01-01',
  });
  const license = decode(calls[0].body.licenseKey);
  assert.equal(license.owner, owner);
  assert.equal(license.ref, 'x=1|S=y');
  // a year after the start date
  assert.equal(license.end.toISOString().slice(0, 10), '2028-01-01');
});

test('a year after', () => {
  assert.equal(aYearAfter('2026-12-17'), '2027-12-17');
  assert.equal(aYearAfter('2028-02-29'), '2029-02-28');
});

test('no license without the right signing key', async () => {
  const request = { owner: 'X', count: 1, source: 'test' };
  const env = {
    LICENSE_STORE: {
      save: () => assert.fail('a wrong key was saved'),
    },
    SIGNING_KEY_INFINITE: signing.private,
    LICENSE_PUBLIC_KEY: signing.public,
  };
  for (const [wrong, error] of [
    [{ SIGNING_KEY_INFINITE: undefined }, /SIGNING_KEY_INFINITE is not set/],
    [{ SIGNING_KEY_INFINITE: 'c2hvcnQ' }, /is not a key of 32 bytes/],
    [{ SIGNING_KEY_INFINITE: '<not a key>' }, /is not a key of 32 bytes/],
    [{ SIGNING_KEY_INFINITE: signingKeys().private }, /doesn't match/],
  ]) {
    await assert.rejects(makeLicense(request, { ...env, ...wrong }), error);
  }
});

test("the deployed public key is the grid's", () => {
  const config = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
  const [, configured] = /"LICENSE_PUBLIC_KEY": "([^"]+)"/.exec(config);
  assert.equal(configured, grid.INFINITE_PUBLIC_KEY);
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

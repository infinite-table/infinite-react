// node --test www/license-worker/test/paddle-signature.test.mjs
// Needs no install: Node runs the TypeScript file as it is.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';

import {
  isSignedByPaddle,
  keyBytes,
  phpSerialize,
} from '../src/paddle-signature.ts';

// Paddle's key is a 4096-bit one
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 4096,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

/** Signs the way Paddle does. */
function sign(fields, key = privateKey) {
  return crypto
    .createSign('sha1')
    .update(phpSerialize(fields))
    .sign(key, 'base64');
}

const ALERT = {
  alert_name: 'subscription_payment_succeeded',
  email: 'buyer@example.com',
  passthrough: JSON.stringify({ owner: 'Zoë & Co', count: 3, discount: 20 }),
  quantity: '3',
  subscription_id: '1234567',
};

test('serializes like PHP: sorted by name, lengths in bytes', () => {
  assert.equal(
    phpSerialize({ b: 'x', a: 'é', n: 5 }),
    'a:3:{s:1:"a";s:2:"é";s:1:"b";s:1:"x";s:1:"n";s:1:"5";}',
  );
});

test('accepts what Paddle signed', async () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  assert.equal(await isSignedByPaddle(fields, publicKey), true);
});

test('refuses a webhook without a signature, or with a made-up one', async () => {
  assert.equal(await isSignedByPaddle(ALERT, publicKey), false);
  for (const p_signature of ['', 'not-a-signature', 'bm90IGEgc2lnbmF0dXJl']) {
    assert.equal(
      await isSignedByPaddle({ ...ALERT, p_signature }, publicKey),
      false,
      p_signature,
    );
  }
  assert.equal(await isSignedByPaddle(undefined, publicKey), false);
});

test('refuses fields that were changed, added or removed', async () => {
  const p_signature = sign(ALERT);
  const changed = { ...ALERT, email: 'someone@else.example', p_signature };
  const added = { ...ALERT, extra: '1', p_signature };
  const { quantity, ...removed } = { ...ALERT, p_signature };

  assert.equal(await isSignedByPaddle(changed, publicKey), false);
  assert.equal(await isSignedByPaddle(added, publicKey), false);
  assert.equal(await isSignedByPaddle(removed, publicKey), false);
});

test('refuses a signature made with another key', async () => {
  const other = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const fields = { ...ALERT, p_signature: sign(ALERT, other.privateKey) };
  assert.equal(await isSignedByPaddle(fields, publicKey), false);
});

test('refuses everything when the key is missing or unreadable', async () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  for (const key of [undefined, '', '   ', 'not a key', 'bm90IGEga2V5']) {
    assert.equal(await isSignedByPaddle(fields, key), false, String(key));
  }
});

test('reads the key in the forms a setting gives it', async () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  const base64 = publicKey
    .replace(/-----[A-Z ]+-----/g, '')
    .replace(/\s/g, '');
  const der = crypto.createPublicKey(publicKey).export({
    type: 'spki',
    format: 'der',
  });

  for (const key of [
    publicKey,
    publicKey.replace(/\n/g, '\\n'),
    publicKey.replace(/\n/g, ' '),
    publicKey.replace(/\n/g, '\r\n'),
    base64,
  ]) {
    assert.deepEqual(Buffer.from(keyBytes(key)), der);
    assert.equal(await isSignedByPaddle(fields, key), true);
  }
});

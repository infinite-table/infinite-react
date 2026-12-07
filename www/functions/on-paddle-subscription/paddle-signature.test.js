// node --test www/functions/on-paddle-subscription

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');

const { isSignedByPaddle, phpSerialize, toPem } = require('./paddle-signature');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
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

test('accepts what Paddle signed', () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  assert.equal(isSignedByPaddle(fields, publicKey), true);
});

test('refuses a webhook without a signature, or with a made-up one', () => {
  assert.equal(isSignedByPaddle(ALERT, publicKey), false);
  assert.equal(
    isSignedByPaddle({ ...ALERT, p_signature: '' }, publicKey),
    false,
  );
  assert.equal(
    isSignedByPaddle({ ...ALERT, p_signature: 'not-a-signature' }, publicKey),
    false,
  );
  assert.equal(isSignedByPaddle(undefined, publicKey), false);
});

test('refuses fields that were changed, added or removed', () => {
  const p_signature = sign(ALERT);
  const changed = { ...ALERT, email: 'someone@else.example', p_signature };
  const added = { ...ALERT, extra: '1', p_signature };
  const { quantity, ...removed } = { ...ALERT, p_signature };

  assert.equal(isSignedByPaddle(changed, publicKey), false);
  assert.equal(isSignedByPaddle(added, publicKey), false);
  assert.equal(isSignedByPaddle(removed, publicKey), false);
});

test('refuses a signature made with another key', () => {
  const other = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const fields = { ...ALERT, p_signature: sign(ALERT, other.privateKey) };
  assert.equal(isSignedByPaddle(fields, publicKey), false);
});

test('refuses everything when the key is missing or unreadable', () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  for (const key of [undefined, '', '   ', 'not a key']) {
    assert.equal(isSignedByPaddle(fields, key), false);
  }
});

test('reads the key in the forms an environment variable gives it', () => {
  const fields = { ...ALERT, p_signature: sign(ALERT) };
  const base64 = publicKey.replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, '');

  for (const key of [
    publicKey,
    publicKey.replace(/\n/g, '\\n'),
    publicKey.replace(/\n/g, ' '),
    publicKey.replace(/\n/g, '\r\n'),
    base64,
  ]) {
    assert.equal(toPem(key), publicKey);
    assert.equal(isSignedByPaddle(fields, key), true);
  }
});

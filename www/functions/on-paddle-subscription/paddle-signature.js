/*
 * Checks that a webhook really comes from Paddle (Paddle Classic).
 *
 * Paddle signs every webhook: `p_signature` is the base64 RSA-SHA1 signature,
 * made with the account's private key, of the other fields, sorted by name
 * and written the way PHP's serialize() writes an array of strings. The public
 * key is in the Paddle dashboard (Developer Tools > Public Key).
 */

const crypto = require('crypto');

/** PHP's serialize() of an array with string keys and string values. */
function phpSerialize(fields) {
  const string = (value) => `s:${Buffer.byteLength(value, 'utf8')}:"${value}";`;
  const keys = Object.keys(fields).sort();

  return `a:${keys.length}:{${keys
    .map((key) => string(key) + string(String(fields[key])))
    .join('')}}`;
}

/**
 * The key as PEM, from what an environment variable may hold: the PEM itself,
 * with its line breaks kept, escaped ("\n") or turned into spaces, or only
 * the base64 between the BEGIN and END lines.
 */
function toPem(publicKey) {
  const base64 = String(publicKey || '')
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!base64) {
    return null;
  }
  return [
    '-----BEGIN PUBLIC KEY-----',
    ...base64.match(/.{1,64}/g),
    '-----END PUBLIC KEY-----',
    '',
  ].join('\n');
}

/** Whether `fields` (all the fields of the webhook) were signed by Paddle. */
function isSignedByPaddle(fields, publicKey) {
  const pem = toPem(publicKey);
  const { p_signature: signature, ...signed } = fields || {};
  if (!pem || typeof signature !== 'string' || !signature) {
    return false;
  }
  try {
    return crypto
      .createVerify('sha1')
      .update(phpSerialize(signed))
      .verify(pem, signature, 'base64');
  } catch (error) {
    // a key or a signature that can't be read
    return false;
  }
}

module.exports = { isSignedByPaddle, phpSerialize, toPem };

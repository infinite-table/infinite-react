/*
 * Checks that a webhook really comes from Paddle (Paddle Classic).
 *
 * Paddle signs every webhook: `p_signature` is the base64 RSA-SHA1 signature,
 * made with the account's private key, of the other fields, sorted by name
 * and written the way PHP's serialize() writes an array of strings. The public
 * key is in the Paddle dashboard (Developer Tools > Public Key).
 *
 * Only Web Crypto, so the tests run in Node as they are.
 */

export type Fields = Record<string, string>;

const utf8 = new TextEncoder();

/** PHP's serialize() of an array with string keys and string values. */
export function phpSerialize(fields: Record<string, unknown>) {
  const string = (value: string) =>
    `s:${utf8.encode(value).length}:"${value}";`;
  const keys = Object.keys(fields).sort();

  return `a:${keys.length}:{${keys
    .map((key) => string(key) + string(String(fields[key])))
    .join('')}}`;
}

/**
 * The bytes of the key, from what a setting may hold: the PEM, with its line
 * breaks kept, escaped ("\n") or turned into spaces, or only the base64
 * between the BEGIN and END lines.
 */
export function keyBytes(publicKey: string | undefined) {
  const base64 = String(publicKey || '')
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  return base64 ? fromBase64(base64) : null;
}

function fromBase64(base64: string) {
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Whether `fields` (all the fields of the webhook) were signed by Paddle. */
export async function isSignedByPaddle(
  fields: Fields | null | undefined,
  publicKey: string | undefined,
) {
  const { p_signature: signature, ...signed } = fields || {};
  if (typeof signature !== 'string' || !signature) {
    return false;
  }
  try {
    const bytes = keyBytes(publicKey);
    if (!bytes) {
      return false;
    }
    const key = await crypto.subtle.importKey(
      'spki',
      bytes,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      fromBase64(signature),
      utf8.encode(phpSerialize(signed)),
    );
  } catch {
    // a key or a signature that can't be read
    return false;
  }
}

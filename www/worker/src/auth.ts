/*
 * Who is calling: the Clerk session token the site sends as a Bearer header
 * (`useAuth().getToken()` in the browser).
 *
 * It is verified with CLERK_JWT_KEY (the instance's public key: no network
 * call) when set, otherwise with the JWKS that CLERK_SECRET_KEY fetches from
 * Clerk (cached by @clerk/backend).
 */

import { verifyToken } from '@clerk/backend';
import { decodeJwt, verifyJwt } from '@clerk/backend/jwt';

import type { Env } from './env';
import { HttpError } from './http';
import { isAllowedOrigin, type Origins } from './origins';

/**
 * Whether the text is the modulus of a 2048, 3072 or 4096-bit RSA key. Other
 * values (a PEM without its BEGIN / END lines, a whole JWK, another key) would
 * also pass for a number, and then refuse every sign-in as expired.
 */
function isModulus(base64url: string) {
  if (!/^[\w-]+$/.test(base64url)) return false;
  const bytes = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return (
    [256, 384, 512].includes(bytes.length) && (bytes.charCodeAt(0) & 0x80) !== 0
  );
}

/**
 * CLERK_JWT_KEY as a JWK. The key is read here, not by @clerk/backend: its
 * `jwtKey` option takes the PEM apart as text and only fits 2048-bit keys,
 * while Clerk production instances can sign with 3072 bits. With such a key
 * every token failed as "invalid signature".
 *
 * Accepted: a PEM public key ("-----BEGIN PUBLIC KEY-----", real or escaped
 * line breaks), or the key's modulus alone (the `n` of the instance's JWKS,
 * `https://<frontend api>/.well-known/jwks.json`).
 */
async function readJwtKey(value: string): Promise<JsonWebKey> {
  const text = value.trim().replace(/\\n/g, '\n');
  if (!text.includes('-----BEGIN')) {
    const n = text.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    if (!isModulus(n)) throw new Error('Neither a PEM nor an RSA modulus.');
    return { kty: 'RSA', alg: 'RS256', e: 'AQAB', n };
  }
  const base64 = text.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'spki',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    true,
    ['verify'],
  );
  const { n, e } = (await crypto.subtle.exportKey('jwk', key)) as JsonWebKey;
  return { kty: 'RSA', alg: 'RS256', n, e };
}

let jwtKey: { value: string; key: Promise<JsonWebKey> } | null = null;

/** read once per value: the Worker keeps it between requests */
function jwtKeyOf(value: string) {
  if (jwtKey?.value !== value) {
    const key = readJwtKey(value);
    // a key that can't be read is tried again on the next request
    key.catch(() => {
      if (jwtKey?.key === key) jwtKey = null;
    });
    jwtKey = { value, key };
  }
  return jwtKey.key;
}

/** the category (`cat`) in the header of Clerk's session tokens */
const SESSION_TOKEN = 'cl_B7d4PD111AAA';

/**
 * What @clerk/backend's `verifyToken` does, with a key of any size: the
 * signature and the dates (verifyJwt), and first that this is a session
 * token. The instance signs other tokens with the same key: an OIDC id_token,
 * which an OAuth client gets, also names the user and has no category.
 */
async function verifySessionToken(token: string, key: JsonWebKey) {
  const { header } = decodeJwt(token);
  if ((header as { cat?: string }).cat !== SESSION_TOKEN) {
    throw new Error('Not a session token.');
  }
  return verifyJwt(token, { key });
}

/** the Clerk user id of the caller, or null when the request has no token */
export async function userOf(
  request: Request,
  env: Env,
  origins: Origins,
): Promise<string | null> {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  if (!token) {
    throw new HttpError(401, 'The Authorization header is not a Bearer token.');
  }
  if (!env.CLERK_JWT_KEY && !env.CLERK_SECRET_KEY) {
    throw new Error('Set CLERK_JWT_KEY or CLERK_SECRET_KEY for the Worker.');
  }

  let key: JsonWebKey | null = null;
  if (env.CLERK_JWT_KEY) {
    try {
      key = await jwtKeyOf(env.CLERK_JWT_KEY);
    } catch {
      // a setup mistake, not the visitor's: a 500 that names it
      throw new Error('CLERK_JWT_KEY is not a public key the Worker can read.');
    }
  }

  let payload: Awaited<ReturnType<typeof verifyToken>>;
  try {
    payload = key
      ? await verifySessionToken(token, key)
      : await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY });
  } catch {
    throw new HttpError(401, 'The session has expired. Sign in again.');
  }
  // a person's session, not another kind of token the instance signs
  if (typeof payload.sub !== 'string' || !payload.sub.startsWith('user_')) {
    throw new HttpError(401, 'The session has expired. Sign in again.');
  }
  // a session with sign-up steps left to do is not signed in yet
  if (payload.sts === 'pending') {
    throw new HttpError(401, 'Finish signing up first.');
  }
  // the token was issued to one of our pages
  const azp = typeof payload.azp === 'string' ? payload.azp : null;
  if (azp && !isAllowedOrigin(azp, origins)) {
    throw new HttpError(401, 'The session belongs to another site.');
  }
  return payload.sub;
}

export async function requireUser(
  request: Request,
  env: Env,
  origins: Origins,
) {
  const user = await userOf(request, env, origins);
  if (!user) throw new HttpError(401, 'Sign in to save grids.');
  return user;
}

/*
 * Who is calling: the Clerk session token the site sends as a Bearer header
 * (`useAuth().getToken()` in the browser).
 *
 * It is verified with CLERK_JWT_KEY (the instance's PEM public key: no
 * network call) when set, otherwise with the JWKS that CLERK_SECRET_KEY
 * fetches from Clerk (cached by @clerk/backend).
 */

import { verifyToken } from '@clerk/backend';

import type { Env } from './env';
import { HttpError } from './http';
import { isAllowedOrigin, type Origins } from './origins';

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

  let payload: Awaited<ReturnType<typeof verifyToken>>;
  try {
    payload = await verifyToken(token, {
      jwtKey: env.CLERK_JWT_KEY,
      secretKey: env.CLERK_SECRET_KEY,
    });
  } catch {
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

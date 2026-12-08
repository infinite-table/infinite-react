/*
 * The infinite-table.com API, a Cloudflare Worker: for now the saved Studio
 * grids of signed-in visitors (grids.ts). Pages on ALLOWED_ORIGINS call it
 * with the visitor's Clerk session token (auth.ts).
 */

import { requireUser, userOf } from './auth';
import type { Env } from './env';
import {
  createGrid,
  deleteGrid,
  getGrid,
  ID_PATTERN,
  listGrids,
  updateGrid,
} from './grids';
import { HttpError, json } from './http';
import {
  isAllowedOrigin,
  parseOrigins,
  withCors,
  type Origins,
} from './origins';

async function route(request: Request, env: Env, origins: Origins) {
  const { pathname } = new URL(request.url);
  const { method } = request;

  if (pathname === '/health' && method === 'GET') return json({ ok: true });

  if (pathname === '/grids') {
    if (method === 'GET') {
      return listGrids(env, await requireUser(request, env, origins));
    }
    if (method === 'POST') {
      return createGrid(request, env, await requireUser(request, env, origins));
    }
    throw new HttpError(405, `${method} is not supported here.`);
  }

  const id = /^\/grids\/([^/]+)$/.exec(pathname)?.[1];
  if (id !== undefined) {
    if (!ID_PATTERN.test(id)) {
      throw new HttpError(404, 'There is no saved grid at this link.');
    }
    if (method === 'GET') {
      return getGrid(env, id, await userOf(request, env, origins));
    }
    if (method === 'PUT') {
      return updateGrid(
        request,
        env,
        id,
        await requireUser(request, env, origins),
      );
    }
    if (method === 'DELETE') {
      return deleteGrid(env, id, await requireUser(request, env, origins));
    }
    throw new HttpError(405, `${method} is not supported here.`);
  }

  throw new HttpError(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    const origins = parseOrigins(env.ALLOWED_ORIGINS);
    const origin = request.headers.get('origin');
    const allowed = origin && isAllowedOrigin(origin, origins) ? origin : null;

    let response: Response;
    if (request.method === 'OPTIONS') {
      response = new Response(null, { status: 204 });
    } else {
      try {
        response = await route(request, env, origins);
      } catch (error) {
        if (error instanceof HttpError) {
          response = json({ error: error.message }, error.status);
        } else {
          console.error(error);
          response = json({ error: 'Something went wrong on our side.' }, 500);
        }
      }
    }
    return withCors(response, allowed);
  },
} satisfies ExportedHandler<Env>;

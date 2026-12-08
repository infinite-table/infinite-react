/*
 * Saved Studio grids (migrations/0001_grids.sql).
 *
 *   GET    /grids      the caller's grids, newest first (no specs)
 *   POST   /grids      save a new grid: { name, spec }
 *   GET    /grids/:id  one grid, with its spec: anyone with the id can read it
 *   PUT    /grids/:id  change the caller's grid: { name?, spec? }
 *   DELETE /grids/:id  delete the caller's grid
 *
 * The API checks the shape of a spec only roughly (a GridSpec of version 1);
 * Studio normalises what it loads.
 */

import type { Env } from './env';
import { HttpError, json, readJson } from './http';

/** the most a saved grid's JSON can weigh (pasted rows are saved with it) */
export const MAX_SPEC_BYTES = 1_000_000;
const MAX_NAME_LENGTH = 120;
const DEFAULT_MAX_GRIDS = 100;
const FRAMEWORKS = ['react', 'vue', 'angular'];

const ID_LENGTH = 12;
const ID_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const ID_PATTERN = /^[0-9A-Za-z]{12}$/;

/** 12 random base-62 characters: about 71 bits, so ids can't be guessed */
function newId() {
  let id = '';
  while (id.length < ID_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(ID_LENGTH))) {
      // 248 = 4 × 62: higher bytes would favour the first characters
      if (byte < 248 && id.length < ID_LENGTH) id += ID_ALPHABET[byte % 62];
    }
  }
  return id;
}

type GridRow = {
  id: string;
  user_id: string;
  name: string;
  framework: string;
  spec: string;
  created_at: number;
  updated_at: number;
};

function summary(row: Omit<GridRow, 'spec' | 'user_id'>) {
  return {
    id: row.id,
    name: row.name,
    framework: row.framework,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) throw new HttpError(400, 'A saved grid needs a name.');
  if (name.length > MAX_NAME_LENGTH) {
    throw new HttpError(
      400,
      `A grid name can be at most ${MAX_NAME_LENGTH} characters.`,
    );
  }
  return name;
}

/** a GridSpec of version 1, as JSON */
function readSpec(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'The spec is not a GridSpec object.');
  }
  const spec = value as Record<string, unknown>;
  if (spec.v !== 1) {
    throw new HttpError(400, 'Only version 1 GridSpecs can be saved.');
  }
  if (
    typeof spec.framework !== 'string' ||
    !FRAMEWORKS.includes(spec.framework)
  ) {
    throw new HttpError(400, 'The spec has no known framework.');
  }
  if (!Array.isArray(spec.columns)) {
    throw new HttpError(400, 'The spec has no columns.');
  }
  return { framework: spec.framework, json: JSON.stringify(spec) };
}

export async function listGrids(env: Env, user: string) {
  const { results } = await env.DB.prepare(
    `SELECT id, name, framework, created_at, updated_at FROM grids
     WHERE user_id = ? ORDER BY updated_at DESC`,
  )
    .bind(user)
    .all<Omit<GridRow, 'spec' | 'user_id'>>();
  return json({ grids: results.map(summary) });
}

export async function createGrid(request: Request, env: Env, user: string) {
  const body = (await readJson(request, MAX_SPEC_BYTES + 10_000)) as Record<
    string,
    unknown
  > | null;
  const name = readName(body?.name);
  const spec = readSpec(body?.spec);
  const max = Number(env.MAX_GRIDS_PER_USER ?? DEFAULT_MAX_GRIDS);
  const now = Date.now();
  const id = newId();
  // one statement, so two saves at once can't both pass the limit
  const result = await env.DB.prepare(
    `INSERT INTO grids (id, user_id, name, framework, spec, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM grids WHERE user_id = ?) < ?`,
  )
    .bind(id, user, name, spec.framework, spec.json, now, now, user, max)
    .run();
  if (!result.meta.changes) {
    throw new HttpError(
      409,
      `An account can save ${max} grids. Delete one to save another.`,
    );
  }
  return json(
    {
      grid: summary({
        id,
        name,
        framework: spec.framework,
        created_at: now,
        updated_at: now,
      }),
    },
    201,
  );
}

export async function getGrid(env: Env, id: string, user: string | null) {
  const row = await env.DB.prepare(`SELECT * FROM grids WHERE id = ?`)
    .bind(id)
    .first<GridRow>();
  if (!row) throw new HttpError(404, 'There is no saved grid at this link.');
  return json({
    grid: {
      ...summary(row),
      spec: JSON.parse(row.spec),
      owned: user === row.user_id,
    },
  });
}

export async function updateGrid(
  request: Request,
  env: Env,
  id: string,
  user: string,
) {
  const body = (await readJson(request, MAX_SPEC_BYTES + 10_000)) as Record<
    string,
    unknown
  > | null;
  const name = body?.name === undefined ? null : readName(body.name);
  const spec = body?.spec === undefined ? null : readSpec(body.spec);
  if (!name && !spec) {
    throw new HttpError(400, 'Send a new name, a new spec or both.');
  }
  const row = await env.DB.prepare(
    `UPDATE grids SET
       name = COALESCE(?, name),
       framework = COALESCE(?, framework),
       spec = COALESCE(?, spec),
       updated_at = ?
     WHERE id = ? AND user_id = ?
     RETURNING id, name, framework, created_at, updated_at`,
  )
    .bind(
      name,
      spec?.framework ?? null,
      spec?.json ?? null,
      Date.now(),
      id,
      user,
    )
    .first<Omit<GridRow, 'spec' | 'user_id'>>();
  // another account's grid answers like a missing one
  if (!row) throw new HttpError(404, 'You have no saved grid with this id.');
  return json({ grid: summary(row) });
}

export async function deleteGrid(env: Env, id: string, user: string) {
  const result = await env.DB.prepare(
    `DELETE FROM grids WHERE id = ? AND user_id = ?`,
  )
    .bind(id, user)
    .run();
  if (!result.meta.changes) {
    throw new HttpError(404, 'You have no saved grid with this id.');
  }
  return new Response(null, { status: 204 });
}

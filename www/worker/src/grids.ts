/*
 * Saved Studio grids (migrations/).
 *
 *   GET    /grids      the caller's grids, newest first: no specs, but a
 *                      `preview` of each one, to draw it in the list
 *   POST   /grids      save a new grid: { name, spec }. It starts private
 *   GET    /grids/:id  one grid, with its spec: for its owner, and for anyone
 *                      with the id once the owner shares it
 *   PUT    /grids/:id  change the caller's grid: { name?, spec?, shared? }
 *   DELETE /grids/:id  delete the caller's grid
 *
 * A private grid answers everyone but its owner like a grid that doesn't
 * exist, so an id tells nothing about the grids of others.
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

/** the answer for a grid that is missing, and for someone else's private one */
export const NO_GRID = 'There is no saved grid at this link, or it is private.';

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
  /** 1: anyone with the id can open it; 0: only its owner */
  shared: number;
  created_at: number;
  updated_at: number;
};

/** a grid without its spec, and the parts of the spec its preview needs */
type SummaryRow = Omit<GridRow, 'spec' | 'user_id'> & {
  preview_parts: string;
};

/**
 * The parts of a spec that previewOf() reads, as a JSON array. SQLite takes
 * them out, so the pasted rows of a grid never leave the database for a list.
 */
const PREVIEW_PARTS = `json_extract(spec, '$.theme', '$.columns', '$.features.grouping') AS preview_parts`;
const SUMMARY_COLUMNS = `id, name, framework, shared, created_at, updated_at, ${PREVIEW_PARTS}`;

const PREVIEW_COLUMNS = 5;
const PREVIEW_VARS = 60;

function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.slice(0, 80) : fallback;
}

/**
 * What a small drawing of the grid needs: its theme, its first columns and
 * whether it is grouped. The spec is the visitor's, so nothing is taken from
 * it unchecked.
 */
function previewOf(parts: string) {
  const [themePart, columnsPart, groupingPart] = JSON.parse(parts) as unknown[];
  const theme = record(themePart);
  const grouping = record(groupingPart);
  const groupBy = Array.isArray(grouping.groupBy) ? grouping.groupBy : [];
  const columns = (Array.isArray(columnsPart) ? columnsPart : [])
    .map(record)
    .filter(
      (column) =>
        column.visible !== false &&
        !(grouping.hideGroupedColumns && groupBy.includes(column.field)),
    );
  return {
    theme: {
      name: text(theme.name, 'default'),
      mode: theme.mode === 'light' ? 'light' : 'dark',
      vars: Object.fromEntries(
        Object.entries(record(theme.vars))
          .filter(
            ([name, value]) =>
              name.startsWith('--infinite-') &&
              typeof value === 'string' &&
              value.trim() !== '' &&
              value.length <= 200,
          )
          .slice(0, PREVIEW_VARS),
      ),
    },
    columns: columns.slice(0, PREVIEW_COLUMNS).map((column) => ({
      header: text(column.header, text(column.field)),
      type: text(column.type, 'string'),
      align: text(column.align, 'start'),
    })),
    grouped: groupBy.length > 0,
    collapsed: groupBy.length > 0 && grouping.collapsed === true,
  };
}

function summary(row: SummaryRow) {
  return {
    id: row.id,
    name: row.name,
    framework: row.framework,
    shared: row.shared === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    preview: previewOf(row.preview_parts),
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

function readShared(value: unknown) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, '`shared` is true or false.');
  }
  return value;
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
    `SELECT ${SUMMARY_COLUMNS} FROM grids
     WHERE user_id = ? ORDER BY updated_at DESC`,
  )
    .bind(user)
    .all<SummaryRow>();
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
  const row = await env.DB.prepare(
    `INSERT INTO grids (id, user_id, name, framework, spec, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM grids WHERE user_id = ?) < ?
     RETURNING ${SUMMARY_COLUMNS}`,
  )
    .bind(id, user, name, spec.framework, spec.json, now, now, user, max)
    .first<SummaryRow>();
  if (!row) {
    throw new HttpError(
      409,
      `An account can save ${max} grids. Delete one to save another.`,
    );
  }
  return json({ grid: summary(row) }, 201);
}

export async function getGrid(env: Env, id: string, user: string | null) {
  // someone else's private grid is not read at all: it answers like a
  // missing one
  const row = await env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS}, user_id, spec FROM grids
     WHERE id = ? AND (shared = 1 OR user_id = ?)`,
  )
    .bind(id, user)
    .first<SummaryRow & Pick<GridRow, 'user_id' | 'spec'>>();
  if (!row) throw new HttpError(404, NO_GRID);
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
  const shared = body?.shared === undefined ? null : readShared(body.shared);
  if (!name && !spec && shared === null) {
    throw new HttpError(
      400,
      'Send a new name, a new spec or whether the grid is shared.',
    );
  }
  // sharing or not sharing a grid doesn't change it: its date and its place
  // in the list stay
  const changed = !!name || !!spec;
  const row = await env.DB.prepare(
    `UPDATE grids SET
       name = COALESCE(?, name),
       framework = COALESCE(?, framework),
       spec = COALESCE(?, spec),
       shared = COALESCE(?, shared),
       updated_at = CASE WHEN ? THEN ? ELSE updated_at END
     WHERE id = ? AND user_id = ?
     RETURNING ${SUMMARY_COLUMNS}`,
  )
    .bind(
      name,
      spec?.framework ?? null,
      spec?.json ?? null,
      shared === null ? null : shared ? 1 : 0,
      changed ? 1 : 0,
      Date.now(),
      id,
      user,
    )
    .first<SummaryRow>();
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

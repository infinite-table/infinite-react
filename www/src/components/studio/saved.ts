/*
 * Saved grids: the site API (www/worker) keeps a signed-in visitor's grids.
 * A saved grid opens at /studio?g=<id>: for its owner, and for anyone with
 * the link once the owner shares it. Only its owner can change it.
 *
 * Saving needs accounts (Clerk) and NEXT_PUBLIC_SITE_API_URL; without them
 * Studio works as before, with share links only.
 */

import type { Account } from '@www/components/auth/account';

import { type GridSpec, normalizeSpec, validateSpec } from './spec';

const API_URL = process.env.NEXT_PUBLIC_SITE_API_URL?.replace(/\/+$/, '');

export const SAVING_AVAILABLE = !!API_URL;

/** the longest name the API takes (www/worker/src/grids.ts) */
export const MAX_NAME_LENGTH = 120;

/** what the API tells about a grid's looks, to draw it without its spec */
export type GridPreview = {
  theme: {
    name: string;
    mode: 'light' | 'dark';
    vars: Record<string, string>;
  };
  /** the first visible columns */
  columns: { header: string; type: string; align: string }[];
  grouped: boolean;
  /** its groups start collapsed */
  collapsed: boolean;
};

export type SavedGridSummary = {
  id: string;
  name: string;
  framework: string;
  /** anyone with the link can open it; otherwise only its owner */
  shared: boolean;
  createdAt: number;
  updatedAt: number;
  preview?: GridPreview;
};

export type SavedGrid = SavedGridSummary & {
  /** the spec, with the saved name as its title */
  spec: GridSpec;
  /** the title the spec was last saved with: it differs after a rename */
  storedTitle: string;
  /** whether the visitor saved it (and can change it) */
  owned: boolean;
};

/** an answer of the API that is not a success */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/**
 * The API answers a grid that doesn't exist and someone else's private grid
 * the same way: this is all a visitor can know about the grid at a link.
 */
export function isMissingOrPrivate(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}

async function call<T>(
  path: string,
  account: Account | null,
  init: RequestInit = {},
): Promise<T> {
  if (!API_URL) throw new Error('Saving grids is not available here.');
  const token = account?.isSignedIn ? await account.getToken() : null;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : null),
        ...(token ? { authorization: `Bearer ${token}` } : null),
      },
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection.");
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error ?? `The server answered ${response.status}.`,
    );
  }
  return body as T;
}

export async function listGrids(account: Account) {
  const { grids } = await call<{ grids: SavedGridSummary[] }>(
    '/grids',
    account,
  );
  return grids;
}

export async function getGrid(
  id: string,
  account: Account | null,
): Promise<SavedGrid> {
  const { grid } = await call<{ grid: Omit<SavedGrid, 'storedTitle'> }>(
    `/grids/${encodeURIComponent(id)}`,
    account,
  );
  const problems = validateSpec(grid.spec);
  if (problems.length) {
    throw new Error(`This saved grid is invalid: ${problems.join(', ')}.`);
  }
  // the saved name is the grid's title: a rename from the list of grids
  // changes only the name
  return {
    ...grid,
    storedTitle: grid.spec.title,
    spec: normalizeSpec({ ...grid.spec, title: grid.name }),
  };
}

export async function createGrid(
  account: Account,
  name: string,
  spec: GridSpec,
) {
  const { grid } = await call<{ grid: SavedGridSummary }>('/grids', account, {
    method: 'POST',
    body: JSON.stringify({ name, spec }),
  });
  return grid;
}

export async function updateGrid(
  account: Account,
  id: string,
  patch: { name?: string; spec?: GridSpec; shared?: boolean },
) {
  const { grid } = await call<{ grid: SavedGridSummary }>(
    `/grids/${encodeURIComponent(id)}`,
    account,
    { method: 'PUT', body: JSON.stringify(patch) },
  );
  return grid;
}

/** a new name; the grid itself is not touched */
export function renameGrid(account: Account, id: string, name: string) {
  return updateGrid(account, id, { name });
}

/** shares the grid's link, or makes the grid private again */
export function setGridShared(account: Account, id: string, shared: boolean) {
  return updateGrid(account, id, { shared });
}

export function deleteGrid(account: Account, id: string) {
  return call<void>(`/grids/${encodeURIComponent(id)}`, account, {
    method: 'DELETE',
  });
}

/** the name of a duplicate: "Trades (copy)", then "Trades (copy 2)", … */
export function copyName(name: string, taken: string[]) {
  const suffix = / \(copy(?: \d+)?\)$/;
  let base = name;
  while (suffix.test(base)) base = base.replace(suffix, '');
  for (let count = 1; ; count++) {
    const end = count === 1 ? ' (copy)' : ` (copy ${count})`;
    const copy = `${base.slice(0, MAX_NAME_LENGTH - end.length)}${end}`;
    if (!taken.includes(copy)) return copy;
  }
}

/** the short link of a saved grid */
export function savedGridUrl(id: string) {
  return `${window.location.origin}${window.location.pathname}?g=${id}`;
}

/** whether the spec differs from the saved one */
export function isChanged(spec: GridSpec, saved: GridSpec) {
  return JSON.stringify(spec) !== JSON.stringify(saved);
}

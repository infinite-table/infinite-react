/*
 * TDGP (THE DataGrid Protocol) data sources: the catalog of a server, a
 * dataset's columns from its catalog entry, and its rows.
 *
 * Only the parts of the protocol Studio reads are typed here; the full
 * contract is the @thedatagrid/protocol package.
 */

import { defaultFormat } from './infer';
import { type ColumnSpec, type ColumnType, humanize } from './spec';

export type TdgpFieldType = 'string' | 'number' | 'boolean' | 'date';

export type TdgpField = {
  name: string;
  type: TdgpFieldType;
  title?: string;
  filter?: { operators?: string[]; enumerable?: boolean };
};

export type TdgpDataset = {
  name: string;
  version: number;
  versions?: number[];
  title?: string;
  description?: string;
  primaryKey: string;
  fields: TdgpField[];
};

/** "https://data.example.com/" → "https://data.example.com" */
export function normalizeServerUrl(url: string) {
  return url.trim().replace(/\/+$/, '');
}

async function getJson(url: string, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new Error(
      `Couldn't reach ${url}. Check the address, and that the server allows requests from this site (CORS).`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `${url} answered ${response.status} ${response.statusText}.`,
    );
  }
  return response.json();
}

/** the datasets a TDGP server serves (the latest version of each) */
export async function fetchCatalog(serverUrl: string): Promise<TdgpDataset[]> {
  const base = normalizeServerUrl(serverUrl);
  const discovery = await getJson(`${base}/.well-known/tdgp`).catch(() => null);
  if (
    discovery &&
    typeof discovery.protocol === 'string' &&
    !discovery.protocol.startsWith('tdgp/')
  ) {
    throw new Error(`${base} speaks ${discovery.protocol}, not TDGP.`);
  }
  const catalog = await getJson(`${base}/datasets`);
  if (!catalog || !Array.isArray(catalog.datasets)) {
    throw new Error(`${base}/datasets is not a TDGP catalog.`);
  }
  return catalog.datasets as TdgpDataset[];
}

/** `orders` at version 2 → `orders@2`, so a grid keeps the shape it was built for */
export function datasetRef(dataset: TdgpDataset) {
  return `${dataset.name}@${dataset.version}`;
}

const TYPE_MAP: Record<TdgpFieldType, ColumnType> = {
  string: 'string',
  number: 'number',
  boolean: 'boolean',
  date: 'date',
};

/** a dataset's columns, from its catalog entry */
export function columnsFromDataset(dataset: TdgpDataset): ColumnSpec[] {
  return dataset.fields.map((field) => {
    const type = TYPE_MAP[field.type] ?? 'string';
    return {
      field: field.name,
      header: field.title ?? humanize(field.name),
      type,
      visible: true,
      align: type === 'number' ? 'end' : undefined,
      format: defaultFormat(type, field.name),
    };
  });
}

/** the TDGP query that loads a dataset's first `limit` rows */
export function queryUrl(serverUrl: string, dataset: string) {
  return `${normalizeServerUrl(serverUrl)}/${dataset}/query`;
}

export async function fetchRows(
  serverUrl: string,
  dataset: string,
  limit: number,
): Promise<Record<string, unknown>[]> {
  const response = await getJson(queryUrl(serverUrl, dataset), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ limit }),
  });
  if (!response || !Array.isArray(response.data)) {
    throw new Error(`${dataset} returned no rows.`);
  }
  return response.data;
}

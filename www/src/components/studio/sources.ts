'use client';

/*
 * Starting a spec from a data source, and the TDGP catalog hook of the Data
 * panel and the start screen.
 */

import * as React from 'react';

import { prepareRows } from './infer';
import {
  DEFAULT_TDGP_LIMIT,
  type Framework,
  type GridSpec,
  type ThemeSpec,
  defaultFeatures,
  defaultTheme,
  emptySpec,
  humanize,
} from './spec';
import {
  type TdgpDataset,
  columnsFromDataset,
  datasetRef,
  fetchCatalog,
  normalizeServerUrl,
} from './tdgp';

/** a new grid on a TDGP dataset; the framework and theme carry over */
export function specFromDataset(options: {
  framework: Framework;
  serverUrl: string;
  dataset: TdgpDataset;
  theme?: ThemeSpec;
  limit?: number;
}): GridSpec {
  const { dataset } = options;
  const title = dataset.title ?? humanize(dataset.name);
  return {
    ...emptySpec(options.framework),
    title,
    data: {
      kind: 'tdgp',
      url: normalizeServerUrl(options.serverUrl),
      dataset: datasetRef(dataset),
      title,
      limit: options.limit ?? DEFAULT_TDGP_LIMIT,
    },
    primaryKey: dataset.primaryKey,
    columns: columnsFromDataset(dataset),
    features: defaultFeatures(),
    theme: options.theme ?? defaultTheme(),
  };
}

/** a new grid on pasted or dropped rows */
export function specFromRows(options: {
  framework: Framework;
  name: string;
  rows: Record<string, unknown>[];
  theme?: ThemeSpec;
}): { spec: GridSpec; addedRowId: string | null } {
  const prepared = prepareRows(options.rows);
  const base = options.name.replace(/\.(csv|json|tsv|txt)$/i, '');
  return {
    addedRowId: prepared.addedRowId,
    spec: {
      ...emptySpec(options.framework),
      title: humanize(base) || 'My grid',
      data: { kind: 'inline', name: options.name, rows: prepared.rows },
      primaryKey: prepared.primaryKey,
      columns: prepared.columns,
      features: defaultFeatures(),
      theme: options.theme ?? defaultTheme(),
    },
  };
}

type CatalogState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; datasets: TdgpDataset[] };

const catalogs = new Map<string, Promise<TdgpDataset[]>>();

export function loadCatalog(url: string) {
  const key = normalizeServerUrl(url);
  let request = catalogs.get(key);
  if (!request) {
    request = fetchCatalog(key);
    catalogs.set(key, request);
    request.catch(() => catalogs.delete(key));
  }
  return request;
}

/** the datasets of a TDGP server; `null` loads nothing */
export function useCatalog(url: string | null): CatalogState {
  const [state, setState] = React.useState<CatalogState>({ status: 'idle' });
  React.useEffect(() => {
    if (!url) {
      setState({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    loadCatalog(url).then(
      (datasets) => !cancelled && setState({ status: 'ready', datasets }),
      (error: Error) =>
        !cancelled && setState({ status: 'error', message: error.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return state;
}

/** the datasets of the public server shown first, in this order */
export const FEATURED_DATASETS = [
  'orders',
  'trades',
  'developers-1k',
  'hr',
  'inventory',
  'quotes',
];

export function featuredFirst(datasets: TdgpDataset[]) {
  const rank = (name: string) => {
    const index = FEATURED_DATASETS.indexOf(name);
    return index === -1 ? FEATURED_DATASETS.length : index;
  };
  return [...datasets].sort((a, b) => rank(a.name) - rank(b.name));
}

/** reads a dropped or picked file as text */
export function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () =>
      reject(reader.error ?? new Error(`Couldn't read ${file.name}.`));
    reader.readAsText(file);
  });
}

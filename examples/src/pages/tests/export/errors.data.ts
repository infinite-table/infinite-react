import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

export type Item = {
  id: number;
  name: string;
  value: number;
};

const items: Item[] = [
  { id: 1, name: 'one', value: 10 },
  { id: 2, name: 'two', value: 20 },
  { id: 3, name: 'three', value: 30 },
];

/**
 * The page's data. When the spec sets `window.__HOLD_DATA__` before the page
 * loads, the data source stays loading until it calls
 * `window.__releaseData()`.
 */
export function loadItems(): Item[] | Promise<Item[]> {
  const w = typeof window !== 'undefined' ? (window as any) : null;
  if (w && w.__HOLD_DATA__) {
    return new Promise<Item[]>((resolve) => {
      w.__releaseData = () => resolve(items.map((item) => ({ ...item })));
    });
  }
  return items.map((item) => ({ ...item }));
}

export const itemColumns: Record<string, InfiniteTableColumn<Item>> = {
  id: { field: 'id', header: 'Id', type: 'number' },
  name: { field: 'name', header: 'Name' },
  value: { field: 'value', header: 'Value', type: 'number' },
};

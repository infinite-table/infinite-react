import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

export type Employee = {
  id: number;
  name: string;
  city: string;
  salary: number;
  age: number;
};

export const employees: Employee[] = [
  { id: 1, name: 'Ana', city: 'Cluj', salary: 1000, age: 30 },
  { id: 2, name: 'Bob', city: 'Leeds', salary: 2000, age: 40 },
  { id: 3, name: 'Cid', city: 'Lyon', salary: 3000, age: 50 },
  { id: 4, name: 'Dan', city: 'Iasi', salary: 4000, age: 60 },
  { id: 5, name: 'Eve', city: 'Oslo', salary: 5000, age: 70 },
];

export const employeeColumns: Record<string, InfiniteTableColumn<Employee>> = {
  id: { field: 'id', header: 'Id', type: 'number' },
  name: { field: 'name', header: 'Name' },
  city: { field: 'city', header: 'City' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
  age: { field: 'age', header: 'Age', type: 'number' },
};

export const selectionDomProps = {
  style: { height: '300px', width: '800px', position: 'relative' as const },
};

/**
 * The page has two grids: their apis are `window.__GRID_APIS__.cells` (cell
 * selection) and `window.__GRID_APIS__.rows` (row selection).
 */
export function exposeGridApi(name: 'cells' | 'rows', api: unknown) {
  if (typeof window === 'undefined') {
    return;
  }
  const w = window as any;
  w.__GRID_APIS__ = w.__GRID_APIS__ || {};
  w.__GRID_APIS__[name] = api;
}

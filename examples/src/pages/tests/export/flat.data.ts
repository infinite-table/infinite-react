import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

export type FlatRow = {
  id: number;
  name: string;
  salary: number;
  startDate: string;
  active: boolean;
  status: 'a' | 'b';
};

export const flatRows: FlatRow[] = [
  {
    id: 1,
    name: 'Ana',
    salary: 1500.5,
    startDate: '2024-03-15',
    active: true,
    status: 'a',
  },
  {
    id: 2,
    name: 'Bob',
    salary: -20,
    startDate: '2023-12-01',
    active: false,
    status: 'b',
  },
  {
    id: 3,
    name: '00123',
    salary: 0,
    startDate: '2025-01-31',
    active: true,
    status: 'a',
  },
];

export const flatColumns: Record<string, InfiniteTableColumn<FlatRow>> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 70 },
  name: { field: 'name', header: 'Name', defaultWidth: 140 },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    defaultWidth: 120,
    // a formatter on a number column only changes what the grid shows
    valueFormatter: ({ value }) => `$${value}`,
  },
  startDate: {
    field: 'startDate',
    header: 'Start date',
    type: 'date',
    defaultWidth: 130,
  },
  active: { field: 'active', header: 'Active', defaultWidth: 90 },
  status: {
    field: 'status',
    header: 'Status',
    defaultWidth: 110,
    // a formatter that returns text for a string is exported
    valueFormatter: ({ value }) => (value === 'a' ? 'Active' : 'Blocked'),
  },
};

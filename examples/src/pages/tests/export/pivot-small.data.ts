import type {
  DataSourceGroupBy,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupRowsStateObject,
  InfiniteTableColumn,
} from '@infinite-table/infinite-react';

export type Developer = {
  id: number;
  firstName: string;
  stack: string;
  country: string;
  preferredLanguage: string;
  salary: number;
};

// a dozen developers, in an order that isn't alphabetical: the grid orders
// its groups and pivot columns by first appearance
export const developers: Developer[] = [
  {
    id: 1,
    firstName: 'Ana',
    stack: 'frontend',
    country: 'Canada',
    preferredLanguage: 'TypeScript',
    salary: 120,
  },
  {
    id: 2,
    firstName: 'Bob',
    stack: 'backend',
    country: 'USA',
    preferredLanguage: 'Go',
    salary: 100,
  },
  {
    id: 3,
    firstName: 'Cid',
    stack: 'frontend',
    country: 'Canada',
    preferredLanguage: 'Rust',
    salary: 90,
  },
  {
    id: 4,
    firstName: 'Dan',
    stack: 'backend',
    country: 'Mexico',
    preferredLanguage: 'Go',
    salary: 80,
  },
  {
    id: 5,
    firstName: 'Eve',
    stack: 'full-stack',
    country: 'USA',
    preferredLanguage: 'TypeScript',
    salary: 70.5,
  },
  {
    id: 6,
    firstName: 'Fay',
    stack: 'frontend',
    country: 'Mexico',
    preferredLanguage: 'TypeScript',
    salary: 60,
  },
  {
    id: 7,
    firstName: 'Gus',
    stack: 'backend',
    country: 'USA',
    preferredLanguage: 'Rust',
    salary: 50,
  },
  {
    id: 8,
    firstName: 'Hal',
    stack: 'full-stack',
    country: 'Canada',
    preferredLanguage: 'Go',
    salary: 40,
  },
  {
    id: 9,
    firstName: 'Ivy',
    stack: 'frontend',
    country: 'Canada',
    preferredLanguage: 'TypeScript',
    salary: 110,
  },
  {
    id: 10,
    firstName: 'Jon',
    stack: 'backend',
    country: 'Mexico',
    preferredLanguage: 'TypeScript',
    salary: 95,
  },
  {
    id: 11,
    firstName: 'Kim',
    stack: 'full-stack',
    country: 'USA',
    preferredLanguage: 'Rust',
    salary: 85,
  },
  {
    id: 12,
    firstName: 'Leo',
    stack: 'frontend',
    country: 'USA',
    preferredLanguage: 'Go',
    salary: 75,
  },
];

export const smallColumns: Record<string, InfiniteTableColumn<Developer>> = {
  firstName: { field: 'firstName', header: 'First name' },
  stack: { field: 'stack', header: 'Stack' },
  country: { field: 'country', header: 'Country' },
  preferredLanguage: { field: 'preferredLanguage', header: 'Language' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// two group levels: only the first can be collapsed, since a pivot shows no
// rows under the last one
export const smallGroupBy: DataSourceGroupBy<Developer>[] = [
  { field: 'stack' },
  { field: 'country' },
];

export const smallPivotBy: DataSourcePivotBy<Developer>[] = [
  { field: 'preferredLanguage' },
];

export const smallReducers: DataSourcePropAggregationReducers<Developer> = {
  salary: {
    field: 'salary',
    name: 'Payroll',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
};

/**
 * The stacks are frontend, backend and full-stack, in that order. The middle
 * one starts collapsed, so an expanded group is followed by a collapsed one
 * and a collapsed one by an expanded one.
 */
export const smallGroupRowsState: DataSourcePropGroupRowsStateObject<string> = {
  expandedRows: true,
  collapsedRows: [['backend']],
};

export const smallGroupColumn = { defaultWidth: 200 };

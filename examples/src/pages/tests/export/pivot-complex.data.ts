import type {
  DataSourceData,
  DataSourceGroupBy,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupRowsStateObject,
  InfiniteTableColumn,
} from '@infinite-table/infinite-react';

/**
 * A row of the 10k developers dataset (the data server's `developers10k`,
 * which is www/dataserver/data/developers.json), with the fields this page
 * uses.
 */
export type Developer = {
  id: number;
  stack: string;
  country: string;
  city: string;
  canDesign: 'yes' | 'no';
  preferredLanguage: string;
  salary: number;
  reposCount: number;
  age: number;
};

/**
 * Loads the rows from the data server and keeps them on
 * `window.__PIVOT_COMPLEX_ROWS__`: the spec computes what the file should
 * hold from the same rows.
 */
export const loadDevelopers: DataSourceData<Developer> = () =>
  fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers10k')
    .then((response) => response.json() as Promise<Developer[]>)
    .then((rows) => {
      (window as any).__PIVOT_COMPLEX_ROWS__ = rows;
      return rows;
    });

export const complexColumns: Record<string, InfiniteTableColumn<Developer>> = {
  id: { field: 'id', header: 'Id' },
  stack: { field: 'stack', header: 'Stack' },
  country: { field: 'country', header: 'Country' },
  city: { field: 'city', header: 'City' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
  reposCount: { field: 'reposCount', header: 'Repos', type: 'number' },
  age: { field: 'age', header: 'Age', type: 'number' },
};

export const complexGroupBy: DataSourceGroupBy<Developer>[] = [
  { field: 'stack' },
  { field: 'country' },
  { field: 'city' },
];

export const complexPivotBy: DataSourcePivotBy<Developer>[] = [
  { field: 'canDesign' },
  { field: 'preferredLanguage' },
];

export const complexReducers: DataSourcePropAggregationReducers<Developer> = {
  salary: {
    field: 'salary',
    name: 'Payroll',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
  // the same name as the column's header
  reposCount: {
    field: 'reposCount',
    name: 'Repos',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
  age: {
    field: 'age',
    name: 'Avg age',
    initialValue: { sum: 0, count: 0 },
    reducer: (acc: { sum: number; count: number }, value: number) => ({
      sum: acc.sum + value,
      count: acc.count + 1,
    }),
    done: (acc: { sum: number; count: number }) =>
      acc.count ? acc.sum / acc.count : null,
  },
};

/**
 * A collapsed stack, a collapsed country inside it (collapsed and hidden),
 * and a collapsed country inside an expanded stack.
 */
export const complexGroupRowsState: DataSourcePropGroupRowsStateObject<string> =
  {
    expandedRows: true,
    collapsedRows: [
      ['full-stack'],
      ['full-stack', 'Sweden'],
      ['frontend', 'Mexico'],
    ],
  };

// wide enough for the longest city at the third group level, which is
// indented
export const complexGroupColumn = { defaultWidth: 300 };

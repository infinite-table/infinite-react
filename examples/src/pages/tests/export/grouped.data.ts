import type {
  DataSourceGroupBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupRowsStateObject,
  InfiniteTableColumn,
} from '@infinite-table/infinite-react';

export type Sale = {
  id: number;
  continent: string;
  country: string;
  name: string;
  amount: number;
};

export const sales: Sale[] = [
  { id: 1, continent: 'Europe', country: 'Romania', name: 'Ana', amount: 100 },
  { id: 2, continent: 'Europe', country: 'Romania', name: 'Dan', amount: 50.5 },
  { id: 3, continent: 'Europe', country: 'UK', name: 'Eve', amount: 70 },
  { id: 4, continent: 'Asia', country: 'Japan', name: 'Ken', amount: 30 },
  { id: 5, continent: 'Asia', country: 'Japan', name: 'Yui', amount: 20 },
  { id: 6, continent: 'Asia', country: 'India', name: 'Raj', amount: 10.25 },
];

export const salesColumns: Record<string, InfiniteTableColumn<Sale>> = {
  name: { field: 'name', header: 'Name', defaultWidth: 120 },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    defaultWidth: 120,
  },
};

export const salesGroupBy: DataSourceGroupBy<Sale>[] = [
  { field: 'continent' },
  { field: 'country' },
];

export const salesReducers: DataSourcePropAggregationReducers<Sale> = {
  amount: {
    field: 'amount',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
};

// `Asia` collapsed: its groups and rows aren't on screen
export const salesGroupRowsState: DataSourcePropGroupRowsStateObject<string> = {
  expandedRows: true,
  collapsedRows: [['Asia']],
};

import type {
  DataSourceGroupBy,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  InfiniteTableColumn,
} from '@infinite-table/infinite-react';

export type Order = {
  id: number;
  region: string;
  year: number;
  amount: number;
  units: number;
};

export const orders: Order[] = [
  { id: 1, region: 'North', year: 2023, amount: 100, units: 1 },
  { id: 2, region: 'North', year: 2024, amount: 40, units: 2 },
  { id: 3, region: 'North', year: 2024, amount: 60.5, units: 3 },
  { id: 4, region: 'South', year: 2023, amount: 25, units: 4 },
  { id: 5, region: 'South', year: 2023, amount: 5, units: 5 },
  { id: 6, region: 'South', year: 2024, amount: 300, units: 6 },
];

export const orderColumns: Record<string, InfiniteTableColumn<Order>> = {
  id: { field: 'id', header: 'Id' },
  region: { field: 'region', header: 'Region' },
  year: { field: 'year', header: 'Year' },
  amount: { field: 'amount', header: 'Amount', type: 'number' },
  units: { field: 'units', header: 'Units', type: 'number' },
};

export const orderGroupBy: DataSourceGroupBy<Order>[] = [{ field: 'region' }];

export const orderPivotBy: DataSourcePivotBy<Order>[] = [{ field: 'year' }];

const sum = {
  initialValue: 0,
  reducer: (acc: number, value: number) => acc + value,
};

export const orderReducers: DataSourcePropAggregationReducers<Order> = {
  amount: { ...sum, field: 'amount', name: 'Amount' },
  units: { ...sum, field: 'units', name: 'Units' },
};

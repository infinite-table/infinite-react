import type {
  DataSourceGroupBy,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  InfiniteTableColumn,
  InfiniteTablePropColumnTypes,
} from '@infinite-table/infinite-react';

// The valueFormat of a column, as data (Intl options) and as a function, on
// columns and on a column type, with the locale of the grid.

export type Order = {
  id: number;
  country: string;
  status: 'paid' | 'sent';
  product: string;
  amount: number;
  share: number;
  units: number;
  weight: number;
  // an ISO date string
  placed: string;
  shipped: Date;
  rating: number | string | null;
};

const order = (
  id: number,
  country: string,
  status: 'paid' | 'sent',
  product: string,
  amount: number,
  share: number,
  units: number,
  placed: string,
  shipped: Date,
  rating: number | string | null,
): Order => ({
  id,
  country,
  status,
  product,
  amount,
  share,
  units,
  weight: units * 1.5,
  placed,
  shipped,
  rating,
});

export const orders: Order[] = [
  order(
    1,
    'Italy',
    'paid',
    'Laptop',
    1200.5,
    0.25,
    1200,
    '2024-01-05',
    new Date(2024, 0, 9),
    4.5,
  ),
  order(
    2,
    'Italy',
    'sent',
    'Mouse',
    25,
    0.5,
    10,
    '2023-11-20',
    new Date(2023, 10, 23),
    'n/a',
  ),
  order(
    3,
    'USA',
    'paid',
    'Monitor',
    -430,
    0.25,
    3,
    '2022-06-30T10:30:00',
    new Date(2022, 6, 4),
    null,
  ),
  order(
    4,
    'USA',
    'sent',
    'Dock',
    150,
    0.125,
    4000,
    'soon',
    new Date(2024, 11, 31),
    NaN,
  ),
];

export const orderColumnTypes: InfiniteTablePropColumnTypes<Order> = {
  // every column of this type shows its numbers as dollars
  money: {
    valueFormat: {
      number: { style: 'currency', currency: 'USD' },
      locale: 'en-US',
    },
  },
};

export const orderColumns: Record<string, InfiniteTableColumn<Order>> = {
  product: { field: 'product' },
  // the format of its type
  amount: { field: 'amount', type: 'money' },
  // its own format
  share: {
    field: 'share',
    valueFormat: {
      number: { style: 'percent', maximumFractionDigits: 1 },
      locale: 'en-US',
    },
  },
  // its own format wins over the one of its type; no locale: the grid's
  units: {
    field: 'units',
    type: 'money',
    valueFormat: { number: { maximumFractionDigits: 0 }, suffix: ' pcs' },
  },
  // opts out of the format of its type
  weight: { field: 'weight', type: 'money', valueFormat: undefined },
  // a date column: its date strings are read as dates
  placed: {
    field: 'placed',
    type: 'date',
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
  // Date values with no format: the date, in the locale of the grid
  shipped: { field: 'shipped', type: 'date' },
  // values that are not numbers are shown as they are
  rating: {
    field: 'rating',
    valueFormat: {
      number: { minimumFractionDigits: 2 },
      locale: 'en-US',
      prefix: '★ ',
    },
  },
  // the function form
  status: {
    field: 'status',
    valueFormat: ({ value }) => (value === 'paid' ? 'Paid' : 'Sent'),
  },
};

export const orderColumnIds = Object.keys(orderColumns);

// ---- grouped: the label of a group follows the format of the grouped column

export const groupedGroupBy: DataSourceGroupBy<Order>[] = [{ field: 'share' }];

export const groupedReducers: DataSourcePropAggregationReducers<Order> = {
  amount: {
    field: 'amount',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
};

// ---- pivot: pivot columns take the format of the column of their field

export const pivotGroupBy: DataSourceGroupBy<Order>[] = [{ field: 'country' }];
export const pivotPivotBy: DataSourcePivotBy<Order>[] = [{ field: 'status' }];

export const pivotReducers: DataSourcePropAggregationReducers<Order> = {
  total: {
    field: 'amount',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
  // a count of the same field is not an amount: it drops the format
  count: {
    field: 'amount',
    initialValue: 0,
    reducer: (acc: number) => acc + 1,
    pivotColumn: { valueFormat: undefined },
  },
};

export const valueFormatDomProps = {
  style: {
    margin: '5px',
    height: '60vh',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};

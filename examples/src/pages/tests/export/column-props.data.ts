import type {
  DataSourceGroupBy,
  DataSourcePropAggregationReducers,
  InfiniteTableColumn,
  InfiniteTablePropColumnTypes,
} from '@infinite-table/infinite-react';

// The export props of a column: exportNumberFormat, exportValueFormat and
// exportStyle, on the columns and on a column type, next to its valueFormat.

export type Order = {
  id: number;
  country: string;
  product: string;
  amount: number;
  units: number;
  discount: number;
  status: 'p' | 's';
  site: string;
};

const order = (
  id: number,
  country: string,
  product: string,
  amount: number,
  units: number,
  discount: number,
  status: 'p' | 's',
): Order => ({
  id,
  country,
  product,
  amount,
  units,
  discount,
  status,
  site: `https://example.com/orders/${id}`,
});

export const orders: Order[] = [
  order(1, 'Italy', 'Laptop', 1200.5, 2, 0.1, 'p'),
  order(2, 'Italy', 'Mouse', 25, 10, 0, 's'),
  order(3, 'Italy', 'Refund', -300, 1, 0, 'p'),
  order(4, 'USA', 'Monitor', 430, 3, 0.25, 's'),
  order(5, 'USA', 'Cable', 9.99, 1200, 0.05, 'p'),
  order(6, 'USA', 'Dock', 150, 4, 0, 's'),
];

const statusLabel = ({ value }: { value: unknown }) =>
  value === 'p' ? 'Paid' : value === 's' ? 'Sent' : null;

export const orderColumnTypes: InfiniteTablePropColumnTypes<Order> = {
  // every column of this type gets the format and the style in a file
  quantity: {
    dataType: 'number',
    exportNumberFormat: '#,##0 "pcs"',
    exportStyle: { fontStyle: 'italic' },
  },
};

export const orderColumns: Record<string, InfiniteTableColumn<Order>> = {
  product: { field: 'product', header: 'Product', defaultWidth: 120 },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    defaultWidth: 120,
    // what the grid shows: whole dollars
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
      locale: 'en-US',
    },
    // a file shows the cents: this wins over the valueFormat
    exportNumberFormat: '$#,##0.00',
    // after the value is final: negative amounts in red
    exportStyle: ({ cell }) =>
      typeof cell.value === 'number' && cell.value < 0
        ? { color: '#C00000' }
        : undefined,
  },
  units: { field: 'units', header: 'Units', type: 'quantity' },
  discount: {
    field: 'discount',
    header: 'Discount',
    type: 'number',
    // given as data: the grid formats with it, and Excel takes it as the
    // number format of the column, with no exportNumberFormat
    valueFormat: { number: { style: 'percent' }, locale: 'en-US' },
    // a number with a format in Excel, the text in CSV
    exportValueFormat: ({ rawValue, format }) =>
      format === 'csv' && typeof rawValue === 'number'
        ? `${Math.round(rawValue * 100)}%`
        : undefined,
  },
  // the default: the label of the valueFormat function is exported
  state: { field: 'status', header: 'State', valueFormat: statusLabel },
  // false: the raw code, never the label
  status: {
    field: 'status',
    header: 'Status',
    valueFormat: statusLabel,
    exportValueFormat: false,
  },
  site: {
    field: 'site',
    header: 'Site',
    defaultWidth: 220,
    // a whole cell, in Excel only: a link with its own text
    exportValueFormat: ({ rawValue, cell, format }) =>
      format === 'excel' && typeof rawValue === 'string'
        ? { ...cell, value: 'Open', link: rawValue }
        : undefined,
  },
};

export const orderGroupBy: DataSourceGroupBy<Order>[] = [{ field: 'country' }];

export const orderReducers: DataSourcePropAggregationReducers<Order> = {
  amount: {
    field: 'amount',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
};

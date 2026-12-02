import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  ExcelIntlFormat,
  InfiniteTableApi,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders } from './orders-data';
import type { Order } from './orders-data';

// the same options format the grid and the file
const euro: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
const euroFormat = new Intl.NumberFormat(undefined, euro);
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent',
  minimumFractionDigits: 1,
});

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: {
    field: 'unitPrice',
    header: 'Unit Price',
    type: 'number',
    valueFormatter: ({ value }) => euroFormat.format(value),
  },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: {
    field: 'discount',
    header: 'Discount',
    type: 'number',
    valueFormatter: ({ value }) => percentFormat.format(value),
  },
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) =>
      Math.round(data.unitPrice * data.quantity * (1 - data.discount) * 100) /
      100,
    valueFormatter: ({ value }) => euroFormat.format(value),
  },
  orderDate: {
    field: 'orderDate',
    header: 'Order Date',
    type: 'date',
    // yyyy-mm-dd, in local time
    valueFormatter: ({ value }) => value.toLocaleDateString('en-CA'),
  },
};

// one format per column, for its number and date cells
function numberFormat(
  column: InfiniteTableComputedColumn<Order>,
): string | ExcelIntlFormat | undefined {
  switch (column.id) {
    case 'unitPrice':
    case 'total':
      // Intl options, translated into an Excel format code
      return { number: euro };
    case 'discount':
      // an Excel format code
      return '0.0%';
    case 'orderDate':
      return 'yyyy-mm-dd';
  }
  return undefined;
}

const toolbarStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  padding: 10,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

const buttonStyle: React.CSSProperties = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  borderRadius: 4,
  color: 'inherit',
  background: 'transparent',
};

export default function ExcelNumberFormatExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Order> | null>(null);
  const [status, setStatus] = React.useState('');

  const exportOrders = () => {
    exportToExcel(api!, { numberFormat, fileName: 'orders' }).then(
      (blob) => setStatus(`Exported orders.xlsx (${blob.size} bytes)`),
      (error) => setStatus(`The export failed: ${error.message}`),
    );
  };

  return (
    <>
      <div style={toolbarStyle}>
        <button style={buttonStyle} disabled={!api} onClick={exportOrders}>
          Export to Excel
        </button>
        <span>{status}</span>
      </div>
      <DataSource<Order> primaryKey="id" data={orders}>
        <InfiniteTable<Order>
          debugId="excel-export-number-format-example"
          columns={columns}
          columnDefaultWidth={120}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  InfiniteTableApi,
  InfiniteTableColumnValueFormat,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders } from './orders-data';
import type { Order } from './orders-data';

// Intl options: the grid formats the numbers with them, and so does the file
const euro: InfiniteTableColumnValueFormat = {
  number: { style: 'currency', currency: 'EUR' },
};

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: {
    field: 'unitPrice',
    header: 'Unit Price',
    type: 'number',
    valueFormat: euro,
  },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: {
    field: 'discount',
    header: 'Discount',
    type: 'number',
    valueFormat: { number: { style: 'percent', minimumFractionDigits: 1 } },
  },
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) =>
      Math.round(data.unitPrice * data.quantity * (1 - data.discount) * 100) /
      100,
    valueFormat: euro,
  },
  orderDate: {
    field: 'orderDate',
    header: 'Order Date',
    type: 'date',
    valueFormat: { date: { dateStyle: 'medium' } },
    // another format in the file only: an Excel format code
    exportNumberFormat: 'yyyy-mm-dd',
  },
};

// a format for this export only: the quantities, with a thousands separator
function numberFormat(
  column: InfiniteTableComputedColumn<Order>,
): string | undefined {
  return column.id === 'quantity' ? '#,##0' : undefined;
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

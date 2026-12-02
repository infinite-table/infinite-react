import { Component, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  ExcelIntlFormat,
  InfiniteTableApi,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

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

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <div
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; align-items: center; gap: 8px"
    >
      <button
        [style]="buttonStyle"
        [disabled]="!api()"
        (click)="exportOrders()"
      >
        Export to Excel
      </button>
      <span>{{ status() }}</span>
    </div>
    <infinite-data-source primaryKey="id" [data]="orders">
      <infinite-table
        debugId="excel-export-number-format-example"
        [columns]="columns"
        [columnDefaultWidth]="120"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly orders = orders;
  protected readonly columns = columns;
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Order> | null>(null);
  protected readonly status = signal('');

  protected onReady(value: {
    api: InfiniteTableApi<Order>;
    dataSourceApi: DataSourceApi<Order>;
  }) {
    this.api.set(value.api);
  }

  protected exportOrders() {
    exportToExcel(this.api()!, { numberFormat, fileName: 'orders' }).then(
      (blob) => this.status.set(`Exported orders.xlsx (${blob.size} bytes)`),
      (error) => this.status.set(`The export failed: ${error.message}`),
    );
  }
}

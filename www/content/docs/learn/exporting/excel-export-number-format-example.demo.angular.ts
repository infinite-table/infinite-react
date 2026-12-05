import { Component, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  InfiniteTableApi,
  InfiniteTableColumnValueFormat,
  InfiniteTableComputedColumn,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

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

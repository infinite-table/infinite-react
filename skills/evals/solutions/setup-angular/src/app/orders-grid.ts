import { Component, input } from '@angular/core';
import {
  DataSource,
  InfiniteTable,
  injectColumnCell,
  renderComponent,
} from '@infinite-table/infinite-angular';
import type {
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

import { orders, type Order } from '../orders';

@Component({
  selector: 'app-status-cell',
  template: `
    @if (cell().data?.status; as status) {
    <span class="status status-{{ status.toLowerCase() }}">{{ status }}</span>
    }
  `,
})
class StatusCell {
  protected readonly cell = injectColumnCell<Order>();
}

const columns: InfiniteTablePropColumns<Order> = {
  id: {
    field: 'id',
    header: 'ID',
    type: 'number',
    defaultWidth: 110,
    renderSelectionCheckBox: true,
    defaultFilterable: false,
  },
  customer: { field: 'customer', header: 'Customer', defaultFlex: 1 },
  country: { field: 'country', header: 'Country', defaultFlex: 1 },
  status: {
    field: 'status',
    header: 'Status',
    defaultFilterable: false,
    renderValue: () => renderComponent(StatusCell),
  },
  product: { field: 'product', header: 'Product', defaultFilterable: false },
  quantity: {
    field: 'quantity',
    header: 'Quantity',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    defaultEditable: true,
    // the editor is a text input: without these two, the order would get '7'
    getValueToPersist: ({ value }) => Number(value),
    shouldAcceptEdit: ({ value }) =>
      Number.isInteger(Number(value)) && Number(value) > 0,
  },
  amount: {
    field: 'amount',
    header: 'Amount',
    type: 'number',
    align: 'end',
    defaultFilterable: false,
    valueFormat: {
      number: { style: 'currency', currency: 'USD' },
      locale: 'en-US',
    },
  },
  orderedAt: {
    field: 'orderedAt',
    header: 'Ordered',
    // '2026-03-04' strings: read as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
};

@Component({
  selector: 'app-orders-grid',
  imports: [DataSource, InfiniteTable],
  host: { style: 'display: contents' },
  template: `
    <infinite-data-source
      [data]="orders"
      primaryKey="id"
      selectionMode="multi-row"
      [defaultFilterValue]="noFilters"
    >
      <!-- the grid is 100px high unless it gets a height of its own -->
      <infinite-table
        style="height: 100%"
        [class]="'infinite-theme-mode--' + theme()"
        [columns]="columns"
        [columnDefaultWidth]="130"
      />
    </infinite-data-source>
  `,
})
export class OrdersGrid {
  readonly theme = input.required<'light' | 'dark'>();

  protected readonly orders = orders;
  protected readonly columns = columns;
  protected readonly noFilters: DataSourcePropFilterValue<Order> = [];
}

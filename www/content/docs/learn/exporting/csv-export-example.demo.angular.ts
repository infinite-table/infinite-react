import { Component, computed, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-angular';
import type {
  CsvExportOptions,
  CsvFormatOptions,
  DataSourceApi,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

import { orders } from './orders-data';
import type { Order } from './orders-data';

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: { field: 'unitPrice', header: 'Unit Price', type: 'number' },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: { field: 'discount', header: 'Discount', type: 'number' },
  orderDate: { field: 'orderDate', header: 'Order Date', type: 'date' },
  note: { field: 'note', header: 'Note', defaultWidth: 220 },
};

type FormatName = 'locale' | 'fixed' | 'semicolon';

const formats: Record<FormatName, CsvFormatOptions> = {
  // the defaults follow the browser's locale
  locale: {},
  // the same file in every browser, for programs that read it
  fixed: { separator: ',', decimalSeparator: '.' },
  // what Excel reads in locales with a decimal comma
  semicolon: { separator: ';', decimalSeparator: ',' },
};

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
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px"
    >
      <select
        [value]="format()"
        (change)="format.set($any($event.target).value)"
      >
        <option value="locale">The browser's locale</option>
        <option value="fixed">Comma separated, decimal point</option>
        <option value="semicolon">Semicolon separated, decimal comma</option>
      </select>
      <label>
        <input
          type="checkbox"
          [checked]="escapeFormulas()"
          (change)="escapeFormulas.set($any($event.target).checked)"
        />Escape formulas
      </label>
      <button [style]="buttonStyle" [disabled]="!api()" (click)="download()">
        Download CSV
      </button>
      <button [style]="buttonStyle" [disabled]="!api()" (click)="show()">
        Show the CSV
      </button>
    </div>
    @if (text()) {
      <pre
        style="color: var(--infinite-cell-color); margin: 0 10px 10px; padding: 8px; max-height: 150px; overflow: auto; font-size: 12px; border: 1px solid currentColor"
      >{{ text() }}</pre>
    }
    <infinite-data-source primaryKey="id" [data]="orders">
      <infinite-table
        debugId="csv-export-example"
        [columns]="columns"
        [columnDefaultWidth]="110"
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
  protected readonly format = signal<FormatName>('locale');
  protected readonly escapeFormulas = signal(true);
  protected readonly text = signal('');

  private readonly options = computed<CsvExportOptions<Order>>(() => ({
    ...formats[this.format()],
    escapeFormulas: this.escapeFormulas(),
  }));

  protected onReady(value: {
    api: InfiniteTableApi<Order>;
    dataSourceApi: DataSourceApi<Order>;
  }) {
    this.api.set(value.api);
  }

  protected download() {
    exportToCsv(this.api()!, { ...this.options(), fileName: 'orders' }).catch(
      console.error,
    );
  }

  protected show() {
    exportToCsv(this.api()!, { ...this.options(), download: false })
      .then((blob) => blob.text())
      .then((value) => this.text.set(value), console.error);
  }
}

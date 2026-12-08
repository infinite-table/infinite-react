import { Component, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

import { generateSales, months, totalUnits, unitsSold } from './sales-data';
import type { Sale } from './sales-data';

const ROW_COUNT = 200_000;
const sales = generateSales(ROW_COUNT);

const columns: InfiniteTablePropColumns<Sale> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 90 },
  product: { field: 'product', header: 'Product', defaultWidth: 150 },
  region: { field: 'region', header: 'Region' },
  // a column per month, computed from the row
  ...Object.fromEntries(
    months.map((month, index) => [
      `month${index}`,
      {
        header: month,
        type: 'number',
        valueGetter: ({ data }: { data: Sale }) => unitsSold(data, index),
      },
    ]),
  ),
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) => totalUnits(data),
  },
};

type Progress = { done: number; total: number };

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
      <button
        [style]="buttonStyle"
        [disabled]="!api() || !!progress()"
        (click)="exportFile()"
      >
        Export {{ count(rowCount) }} rows
      </button>
      <button
        [style]="buttonStyle"
        [disabled]="!progress()"
        (click)="cancel()"
      >
        Cancel
      </button>
      @if (progress(); as current) {
        <progress [max]="current.total" [value]="current.done"></progress>
        <span>{{ count(current.done) }} of {{ count(current.total) }} rows</span>
      } @else {
        <span>{{ status() }}</span>
      }
    </div>
    <infinite-data-source primaryKey="id" [data]="sales">
      <infinite-table
        debugId="excel-export-progress-example"
        [columns]="columns"
        [columnDefaultWidth]="90"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly sales = sales;
  protected readonly columns = columns;
  protected readonly buttonStyle = buttonStyle;
  protected readonly rowCount = ROW_COUNT;

  protected readonly api = signal<InfiniteTableApi<Sale> | null>(null);
  protected readonly progress = signal<Progress | null>(null);
  protected readonly status = signal('');
  private controller: AbortController | null = null;

  protected onReady(value: {
    api: InfiniteTableApi<Sale>;
    dataSourceApi: DataSourceApi<Sale>;
  }) {
    this.api.set(value.api);
  }

  protected exportFile() {
    const controller = new AbortController();
    this.controller = controller;
    this.status.set('');
    this.progress.set({ done: 0, total: ROW_COUNT });

    exportToExcel(this.api()!, {
      fileName: 'sales',
      signal: controller.signal,
      // at the start, at most every 100 ms, and at the end. The object is
      // reused: copy what you keep
      onProgress: ({ done, total }) =>
        this.progress.set({ done, total: total ?? 0 }),
    })
      .then(
        (blob) =>
          this.status.set(
            `Exported sales.xlsx (${(blob.size / 1e6).toFixed(1)} MB)`,
          ),
        (error) =>
          this.status.set(
            error.name === 'AbortError'
              ? 'Cancelled: nothing was downloaded'
              : `The export failed: ${error.message}`,
          ),
      )
      .finally(() => {
        this.controller = null;
        this.progress.set(null);
      });
  }

  protected cancel() {
    this.controller?.abort();
  }

  protected count(n: number) {
    return n.toLocaleString('en-US');
  }
}

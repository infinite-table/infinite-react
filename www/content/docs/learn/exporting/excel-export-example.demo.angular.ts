import { Component, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  DataSourceData,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  canDesign: 'yes' | 'no';
  age: number;
  salary: number;
  // '1980-01-01'
  birthDate: string;
  // milliseconds since the epoch
  hireDate: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: {
    field: 'firstName',
    header: 'First Name',
    renderSelectionCheckBox: true,
    defaultWidth: 160,
  },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  stack: { field: 'stack', header: 'Stack' },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a function that returns text: the file gets the label, not 'yes' / 'no'
    valueFormat: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    // Intl options: the grid formats the numbers with them, and the file
    // gets the numbers, shown the same way
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
      locale: 'en-US',
    },
  },
  birthDate: {
    field: 'birthDate',
    header: 'Birth Date',
    // date strings: exported as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
  },
  hireDate: {
    field: 'hireDate',
    header: 'Hire Date',
    type: 'date',
    defaultFilterable: false,
    // timestamps in a date column: shown, and exported, as dates
    valueFormat: { date: { dateStyle: 'medium' } },
  },
};

const defaultSortInfo = [{ field: 'salary' as const, dir: -1 as const }];

const buttonStyle = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  'border-radius': '4px',
  color: 'inherit',
  background: 'transparent',
};

const describe = (fileName: string, blob: Blob) =>
  `Exported ${fileName} (${(blob.size / 1024).toFixed(1)} KB)`;

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <div
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px"
    >
      <button [style]="buttonStyle" [disabled]="!api()" (click)="exportAll()">
        Export to Excel
      </button>
      <button
        [style]="buttonStyle"
        [disabled]="!api()"
        (click)="exportSelected()"
      >
        Export selected rows
      </button>
      <button [style]="buttonStyle" [disabled]="!api()" (click)="exportCsv()">
        Export to CSV
      </button>
      <span>{{ status() }}</span>
    </div>
    <infinite-data-source
      primaryKey="id"
      [data]="dataSource"
      selectionMode="multi-row"
      [defaultSortInfo]="defaultSortInfo"
      [defaultFilterValue]="defaultFilterValue"
    >
      <infinite-table
        debugId="excel-export-example"
        [columns]="columns"
        [columnDefaultWidth]="130"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly columns = columns;
  protected readonly defaultSortInfo = defaultSortInfo;
  protected readonly defaultFilterValue: [] = [];
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);
  protected readonly status = signal('');

  protected onReady(value: {
    api: InfiniteTableApi<Developer>;
    dataSourceApi: DataSourceApi<Developer>;
  }) {
    this.api.set(value.api);
  }

  private run(fileName: string, promise: Promise<Blob>) {
    promise.then(
      (blob) => this.status.set(describe(fileName, blob)),
      (error) => this.status.set(`The export failed: ${error.message}`),
    );
  }

  protected exportAll() {
    this.run(
      'developers.xlsx',
      exportToExcel(this.api()!, { fileName: 'developers' }),
    );
  }

  protected exportSelected() {
    this.run(
      'selected-developers.xlsx',
      exportToExcel(this.api()!, {
        rows: 'selected',
        fileName: 'selected-developers',
      }),
    );
  }

  protected exportCsv() {
    this.run(
      'developers.csv',
      exportToCsv(this.api()!, { fileName: 'developers' }),
    );
  }
}

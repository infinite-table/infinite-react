import { Component, computed, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-angular';
import type {
  CsvExportOptions,
  DataSourceApi,
  DataSourceData,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'country' },
  { field: 'stack' },
];

const reducers: DataSourcePropAggregationReducers<Developer> = {
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (sum, value) => sum + value,
  },
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// a group row's label is its own key: write the whole path instead
const writeGroupPath: CsvExportOptions<Developer>['cell'] = ({
  cell,
  column,
  rowInfo,
}) =>
  rowInfo?.isGroupRow && column.groupByForColumn
    ? { ...cell, value: rowInfo.groupKeys.join(' / ') }
    : undefined;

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
      <label>
        <input
          type="checkbox"
          [checked]="path()"
          (change)="path.set($any($event.target).checked)"
        />Write the group path
      </label>
      <label>
        <input
          type="checkbox"
          [checked]="leavesOnly()"
          (change)="leavesOnly.set($any($event.target).checked)"
        />Leave out the group rows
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
    <infinite-data-source
      primaryKey="id"
      [data]="dataSource"
      [groupBy]="groupBy"
      [aggregationReducers]="reducers"
    >
      <infinite-table
        debugId="csv-export-group-path-example"
        [columns]="columns"
        groupRenderStrategy="single-column"
        [columnDefaultWidth]="130"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly groupBy = groupBy;
  protected readonly reducers = reducers;
  protected readonly columns = columns;
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);
  protected readonly path = signal(true);
  protected readonly leavesOnly = signal(false);
  protected readonly text = signal('');

  private readonly options = computed<CsvExportOptions<Developer>>(() => ({
    cell: this.path() ? writeGroupPath : undefined,
    rows: this.leavesOnly() ? (rowInfo) => !rowInfo.isGroupRow : 'visible',
  }));

  protected onReady(value: {
    api: InfiniteTableApi<Developer>;
    dataSourceApi: DataSourceApi<Developer>;
  }) {
    this.api.set(value.api);
  }

  protected download() {
    exportToCsv(this.api()!, {
      ...this.options(),
      fileName: 'developers',
    }).catch(console.error);
  }

  protected show() {
    exportToCsv(this.api()!, { ...this.options(), download: false })
      .then((blob) => blob.text())
      .then((value) => this.text.set(value), console.error);
  }
}

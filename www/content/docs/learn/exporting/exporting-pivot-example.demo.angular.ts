import { Component, computed, effect, signal } from '@angular/core';

import {
  DataSource,
  GroupRowsState,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  DataSourceData,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  ExcelExportOptions,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  stack: string;
  preferredLanguage: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'stack' },
  { field: 'preferredLanguage' },
];

// the frontend group starts collapsed - in the grid and in the file
const groupRowsState = new GroupRowsState({
  expandedRows: true,
  collapsedRows: [['frontend']],
});

const salary: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'salary',
  name: 'Salary',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
};
const averageAge: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'age',
  name: 'Average age',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
  done: (sum: number, items: Developer[]) =>
    items.length ? sum / items.length : 0,
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  stack: { field: 'stack', header: 'Stack' },
  preferredLanguage: { field: 'preferredLanguage', header: 'Language' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

const groupColumn = { defaultWidth: 190 };

const exportOptions: ExcelExportOptions<Developer> = {
  fileName: 'salaries-pivot',
  labels: {
    // the header of the group column
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
  },
  // the pivot columns: a format for each aggregation
  numberFormat: (column) =>
    column.pivotAggregator?.id === 'age'
      ? '0.0'
      : column.pivotAggregator
      ? '#,##0'
      : undefined,
};

// the same pivot as a native PivotTable, with its rows on a second sheet
const pivotTableOptions: ExcelExportOptions<Developer> = {
  pivotTable: true,
  fileName: 'salaries-pivot-table',
  labels: {
    // the captions of the table
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
    // the sheet with the rows
    dataSheet: 'Developers',
  },
  // a value field takes the format of the column it reads
  numberFormat: (column) =>
    column.id === 'salary' ? '#,##0' : column.id === 'age' ? '0.0' : undefined,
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
      <button [style]="buttonStyle" [disabled]="!api()" (click)="exportFile()">
        Export to Excel
      </button>
      <button
        [style]="buttonStyle"
        [disabled]="!api()"
        (click)="exportPivotTable()"
      >
        Export as a PivotTable
      </button>
      <button [style]="buttonStyle" [disabled]="!api()" (click)="showHeader()">
        Show the exported header
      </button>
      <label>
        <input
          type="checkbox"
          [checked]="byHobby()"
          (change)="byHobby.set($any($event.target).checked)"
        />Pivot by hobby too
      </label>
      <label>
        <input
          type="checkbox"
          [checked]="withAge()"
          (change)="withAge.set($any($event.target).checked)"
        />Add the average age
      </label>
    </div>
    @if (headerRows().length) {
      <table
        style="color: var(--infinite-cell-color); border-collapse: collapse; margin: 0 10px 10px; font-size: 12px"
      >
        <tbody>
          @for (row of headerRows(); track $index) {
            <tr>
              @for (cell of row; track $index) {
                @if (cell) {
                  <td
                    [attr.colspan]="cell.colSpan ?? 1"
                    style="border: 1px solid currentColor; padding: 2px 6px; text-align: center"
                  >
                    {{ text(cell) }}
                  </td>
                }
              }
            </tr>
          }
        </tbody>
      </table>
    }
    <infinite-data-source
      #ds="infiniteDataSource"
      primaryKey="id"
      [data]="dataSource"
      [groupBy]="groupBy"
      [pivotBy]="pivotBy()"
      [aggregationReducers]="reducers()"
      [defaultGroupRowsState]="groupRowsState"
    >
      <infinite-table
        debugId="exporting-pivot-example"
        [columns]="columns"
        [pivotColumns]="ds.pivotColumns()"
        [pivotColumnGroups]="ds.pivotColumnGroups()"
        groupRenderStrategy="single-column"
        [groupColumn]="groupColumn"
        pivotTotalColumnPosition="end"
        pivotGrandTotalColumnPosition="end"
        [columnDefaultWidth]="120"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly groupBy = groupBy;
  protected readonly groupRowsState = groupRowsState;
  protected readonly columns = columns;
  protected readonly groupColumn = groupColumn;
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);
  protected readonly byHobby = signal(false);
  protected readonly withAge = signal(false);
  protected readonly headerRows = signal<ExportHeaderCell[][]>([]);

  protected readonly pivotBy = computed<DataSourcePivotBy<Developer>[]>(() =>
    this.byHobby()
      ? [{ field: 'canDesign' }, { field: 'hobby' }]
      : [{ field: 'canDesign' }],
  );
  protected readonly reducers = computed(() => {
    const result: DataSourcePropAggregationReducers<Developer> = { salary };
    if (this.withAge()) {
      result.age = averageAge;
    }
    return result;
  });

  constructor() {
    effect(() => {
      // a new pivot shape: the shown header is out of date
      this.byHobby();
      this.withAge();
      this.headerRows.set([]);
    });
  }

  protected onReady(value: {
    api: InfiniteTableApi<Developer>;
    dataSourceApi: DataSourceApi<Developer>;
  }) {
    this.api.set(value.api);
  }

  protected exportFile() {
    exportToExcel(this.api()!, exportOptions).catch(console.error);
  }

  protected exportPivotTable() {
    exportToExcel(this.api()!, pivotTableOptions).catch(console.error);
  }

  protected showHeader() {
    this.headerRows.set(getExportData(this.api()!).headerRows);
  }

  protected text(cell: ExportHeaderCell) {
    return cell && cell.value != null ? String(cell.value) : '';
  }
}

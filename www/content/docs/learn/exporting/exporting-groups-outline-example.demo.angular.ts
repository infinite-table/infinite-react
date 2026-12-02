import { Component, signal } from '@angular/core';

import {
  DataSource,
  GroupRowsState,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  DataSourceData,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  ExcelExportOptions,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  preferredLanguage: string;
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

const reducers: DataSourcePropAggregationReducers<Developer> = {
  // a sum: written as SUBTOTAL(9, …)
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (sum: number, value: number) => sum + value,
  },
  // an average: written as SUBTOTAL(1, …)
  age: {
    field: 'age',
    name: 'Average age',
    initialValue: 0,
    reducer: (sum: number, value: number) => sum + value,
    done: (sum: number, items: Developer[]) =>
      items.length ? sum / items.length : 0,
  },
  // how many countries: no Excel function counts distinct values, so the
  // file gets the grid's numbers, and a reducer-fixed warning
  country: {
    field: 'country',
    name: 'Countries',
    initialValue: 0,
    reducer: (count: number) => count,
    done: (_count: number, items: Developer[]) =>
      new Set(items.map((item) => item.country)).size,
  },
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  age: {
    field: 'age',
    header: 'Age',
    type: 'number',
    // one decimal for the group averages, on screen
    valueFormatter: ({ value, isGroupRow }) =>
      isGroupRow && typeof value === 'number' ? value.toFixed(1) : value,
  },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

const groupColumn = { defaultWidth: 190 };

type OutlineChoice = 'grid' | 'top' | 'none';

function getExportOptions(
  outlineChoice: OutlineChoice,
  grandTotal: boolean,
): ExcelExportOptions<Developer> {
  return {
    fileName: 'developers-by-stack',
    outline:
      outlineChoice === 'none'
        ? // plain rows: no levels, no formulas, no Grand Total row
          false
        : outlineChoice === 'top'
        ? // the top groups open, the groups inside them closed
          (row) =>
            row.isGroupRow && row.groupNesting > 1 ? 'collapsed' : 'expanded'
        : // collapsed where the grid has them collapsed
          true,
    grandTotal,
    numberFormat: (column) => (column.id === 'salary' ? '#,##0' : undefined),
    // one decimal for the averages: on a SUBTOTAL cell the format
    // applies and the formula stays
    cell: ({ cell, column, isGroupRow, isGrandTotal }) =>
      column.id === 'age' && (isGroupRow || isGrandTotal)
        ? { ...cell, numberFormat: '0.0' }
        : undefined,
  };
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
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px"
    >
      <button [style]="buttonStyle" [disabled]="!api()" (click)="exportFile()">
        Export to Excel
      </button>
      <label
        >Groups in the file:
        <select
          [value]="outlineChoice()"
          (change)="outlineChoice.set($any($event.target).value)"
        >
          <option value="grid">collapsed as in the grid</option>
          <option value="top">top groups open, the others closed</option>
          <option value="none">plain rows (outline: false)</option>
        </select></label
      >
      <label>
        <input
          type="checkbox"
          [checked]="grandTotal()"
          (change)="grandTotal.set($any($event.target).checked)"
        />Grand Total row
      </label>
    </div>
    @if (messages().length) {
      <ul
        style="color: var(--infinite-cell-color); margin: 0 10px 10px; font-size: 13px"
      >
        @for (message of messages(); track $index) {
          <li>{{ message }}</li>
        }
      </ul>
    }
    <infinite-data-source
      primaryKey="id"
      [data]="dataSource"
      [groupBy]="groupBy"
      [aggregationReducers]="reducers"
      [defaultGroupRowsState]="groupRowsState"
    >
      <infinite-table
        debugId="exporting-groups-outline-example"
        [columns]="columns"
        groupRenderStrategy="single-column"
        [groupColumn]="groupColumn"
        [columnDefaultWidth]="130"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly groupBy = groupBy;
  protected readonly groupRowsState = groupRowsState;
  protected readonly reducers = reducers;
  protected readonly columns = columns;
  protected readonly groupColumn = groupColumn;
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);
  protected readonly outlineChoice = signal<OutlineChoice>('grid');
  protected readonly grandTotal = signal(true);
  protected readonly messages = signal<string[]>([]);

  protected onReady(value: {
    api: InfiniteTableApi<Developer>;
    dataSourceApi: DataSourceApi<Developer>;
  }) {
    this.api.set(value.api);
  }

  protected exportFile() {
    const warnings: string[] = [];
    exportToExcel(this.api()!, {
      ...getExportOptions(this.outlineChoice(), this.grandTotal()),
      onWarnings: (list) => list.forEach((w) => warnings.push(w.message)),
    }).then(
      () =>
        this.messages.set(['Exported developers-by-stack.xlsx', ...warnings]),
      (error) => this.messages.set([`The export failed: ${error.message}`]),
    );
  }
}

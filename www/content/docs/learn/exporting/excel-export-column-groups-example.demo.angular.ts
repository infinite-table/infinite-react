import { Component, computed, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-angular';
import type {
  DataSourceApi,
  DataSourceData,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumnGroups,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  location: { header: 'Location' },
  work: { header: 'Work' },
  skills: { header: 'Skills', columnGroup: 'work' },
};

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 80 },
  firstName: {
    field: 'firstName',
    header: 'First Name',
    columnGroup: 'person',
  },
  lastName: { field: 'lastName', header: 'Last Name', columnGroup: 'person' },
  country: { field: 'country', header: 'Country', columnGroup: 'location' },
  city: { field: 'city', header: 'City', columnGroup: 'location' },
  stack: { field: 'stack', header: 'Stack', columnGroup: 'skills' },
  preferredLanguage: {
    field: 'preferredLanguage',
    header: 'Language',
    columnGroup: 'skills',
  },
  canDesign: { field: 'canDesign', header: 'Can Design', columnGroup: 'work' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// the id column is frozen in the file too
const pinning = { id: 'start' } as const;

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
      <button [style]="buttonStyle" [disabled]="!api()" (click)="showHeader()">
        Show the exported header
      </button>
      <label>
        <input
          type="checkbox"
          [checked]="leafOnly()"
          (change)="leafOnly.set($any($event.target).checked)"
        />Leaf header row only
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
    <infinite-data-source primaryKey="id" [data]="dataSource">
      <infinite-table
        debugId="excel-export-column-groups-example"
        [columns]="columns"
        [columnGroups]="columnGroups"
        [defaultColumnPinning]="pinning"
        [columnDefaultWidth]="120"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly columns = columns;
  protected readonly columnGroups = columnGroups;
  protected readonly pinning = pinning;
  protected readonly buttonStyle = buttonStyle;

  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);
  protected readonly leafOnly = signal(false);
  protected readonly headerRows = signal<ExportHeaderCell[][]>([]);

  private readonly headers = computed(() =>
    this.leafOnly() ? ('leaf' as const) : true,
  );

  protected onReady(value: {
    api: InfiniteTableApi<Developer>;
    dataSourceApi: DataSourceApi<Developer>;
  }) {
    this.api.set(value.api);
  }

  protected exportFile() {
    exportToExcel(this.api()!, {
      headers: this.headers(),
      fileName: 'column-groups',
    }).catch(console.error);
  }

  protected showHeader() {
    this.headerRows.set(
      getExportData(this.api()!, { headers: this.headers() }).headerRows,
    );
  }

  protected text(cell: ExportHeaderCell) {
    return cell && cell.value != null ? String(cell.value) : '';
  }
}

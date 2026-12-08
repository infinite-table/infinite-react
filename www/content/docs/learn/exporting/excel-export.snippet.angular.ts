// Code shown on the Angular version of the "Excel Export" page: the sibling of
// excel-export.snippet.tsx, for the region that is not the same code in
// Angular (the fences marked `neutral` in the page are shown from the .tsx
// file). Type-checked, templates included, by `npm run tsc:angular`.

//#region getting-the-api
import { Component, signal } from '@angular/core';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-angular';
import type { InfiniteTableApi } from '@infinite-table/infinite-angular';

@Component({
  selector: 'developers-grid',
  imports: [DataSource, InfiniteTable],
  template: `
    <button [disabled]="!api()" (click)="exportFile()">Export to Excel</button>
    <infinite-data-source [data]="data" primaryKey="id">
      <infinite-table [columns]="columns" (ready)="api.set($event.api)" />
    </infinite-data-source>
  `,
})
export class DevelopersGrid {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly api = signal<InfiniteTableApi<Developer> | null>(null);

  protected exportFile() {
    exportToExcel(this.api()!);
  }
}
//#endregion

import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
};

declare const data: Developer[];
declare const columns: InfiniteTablePropColumns<Developer>;

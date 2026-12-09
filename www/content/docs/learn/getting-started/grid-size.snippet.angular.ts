// Code shown on the Angular version of the "Getting Started" page: the
// sibling of grid-size.snippet.tsx, with the same `#region` name.
// Type-checked, templates included, by `npm run tsc:angular`.
import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Person = { id: number; firstName: string };

declare const data: Person[];
declare const columns: InfiniteTablePropColumns<Person>;

//#region grid-size
@Component({
  selector: 'app-people',
  imports: [DataSource, InfiniteTable],
  template: `
    <div style="height: 80vh">
      <infinite-data-source [data]="data" primaryKey="id">
        <infinite-table [columns]="columns" style="height: 100%" />
      </infinite-data-source>
    </div>
  `,
})
export class People {
  protected readonly data = data;
  protected readonly columns = columns;
}
//#endregion

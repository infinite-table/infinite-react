// Code shown on the Angular version of devtools.page.md: the sibling of
// devtools.snippet.tsx, with the same `#region` names. Type-checked,
// templates included, by `npm run tsc:angular`.
import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  age: number;
};

declare const developers: Developer[];
declare const someColumns: InfiniteTablePropColumns<Developer>;

@Component({
  selector: 'debug-id-snippet',
  imports: [InfiniteTable],
  template: `
    <!-- #region debug-id -->
    <infinite-table debugId="unique id for devtools" [columns]="columns" /> <!-- #highlight -->
    <!-- #endregion -->
  `,
})
export class DebugIdSnippet {
  protected readonly columns = someColumns;
}

//#region debug-id-app
@Component({
  selector: 'app-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source primaryKey="id" [data]="data">
      <infinite-table debugId="simple" [columns]="columns" /> <!-- #highlight -->
    </infinite-data-source>
  `,
})
export class App {
  protected readonly data = developers;
  protected readonly columns: InfiniteTablePropColumns<Developer> = {
    name: {
      field: 'firstName',
    },
    lastName: {
      field: 'lastName',
    },
    age: {
      field: 'age',
    },
  };
}
//#endregion

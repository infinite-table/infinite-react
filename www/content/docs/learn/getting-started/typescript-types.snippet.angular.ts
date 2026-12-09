// Code shown in the "TypeScript Types" section of the Angular "Getting
// Started" page: the sibling of typescript-types.snippet.tsx, with the same
// `#region` names. Type-checked, templates included, by `npm run tsc:angular`.
import { Component } from '@angular/core';
import { InfiniteTable, DataSource } from '@infinite-table/infinite-angular';
import type {
  InfiniteTablePropColumns,
  InfiniteTableProps,
  DataSourceProps,
} from '@infinite-table/infinite-angular';

//#region generic-components
type Developer = {
  id: number;

  firstName: string;
  lastName: string;

  currency: string;
  salary: number;
};

@Component({
  selector: 'developers-grid',
  imports: [DataSource, InfiniteTable],
  template: `
    <!-- the data type of both components is inferred from the bound inputs -->
    <infinite-data-source [data]="data" primaryKey="id">
      <infinite-table [columns]="columns" />
    </infinite-data-source>
  `,
})
export class DevelopersGrid {
  protected readonly data: Developer[] = [];

  // the type of the `columns` input, bound to the type of the data
  protected readonly columns: InfiniteTablePropColumns<Developer> = {
    firstName: { field: 'firstName' },
    salary: { field: 'salary', type: 'number' },
  };
}
//#endregion

//#region props-by-name
type ColumnSizing = InfiniteTableProps<Developer>['columnSizing'];
type Data = DataSourceProps<Developer>['data'];
//#endregion

export type Types = [ColumnSizing, Data];

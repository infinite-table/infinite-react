// Code shown on the Angular version of the "Error Codes" page: the sibling of
// error-codes.snippet.tsx, with the same `#region` names. Type-checked,
// templates included, by `npm run tsc:angular`.
import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type {
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

//#region css-import
// in angular.json, add the file to the `styles` of the build options
//   "styles": ["@infinite-table/infinite-angular/index.css", "src/styles.css"]
// or import it at the top of src/styles.css
//   @import '@infinite-table/infinite-angular/index.css';
//#endregion

type Developer = {
  id: number;
  firstName: string;
  country: string;
  salary: number;
};

type Order = { country: string; orderNumber: number };

declare const developers: Developer[];
declare const orders: Order[];
declare const columns: InfiniteTablePropColumns<Developer>;

@Component({
  selector: 'error-codes-snippets',
  imports: [DataSource, InfiniteTable],
  template: `
    <!-- #region dont-dont-use-a-new-reference-of-the-data-prop -->
    <!-- getData() returns a new function every time the template is checked -->
    <infinite-data-source primaryKey="id" [data]="getData()" />
    <!-- #endregion -->

    <infinite-data-source primaryKey="id" [data]="data" />

    <!-- #region grid-with-a-height -->
    <infinite-data-source primaryKey="id" [data]="developers">
      <infinite-table [columns]="columns" style="height: 500px" />
    </infinite-data-source>
    <!-- #endregion -->

    <!-- #region grid-that-fills-its-parent -->
    <div style="height: 80vh; display: flex; flex-direction: column">
      <infinite-data-source primaryKey="id" [data]="developers">
        <infinite-table [columns]="columns" style="flex: 1" />
      </infinite-data-source>
    </div>
    <!-- #endregion -->

    <infinite-data-source [primaryKey]="getOrderKey" [data]="orders" />

    <!-- #region removed-props -->
    <!-- removed in version 10, so it is ignored -->
    <infinite-data-source primaryKey="id" [data]="data" sortMode="remote" />
    <!-- #endregion -->

    <!-- #region should-reload-data -->
    <infinite-data-source
      primaryKey="id"
      [data]="data"
      [shouldReloadData]="{ sortInfo: true }"
    />
    <!-- #endregion -->

    <infinite-data-source
      primaryKey="id"
      [data]="developers"
      [defaultFilterValue]="filterValue"
    />
    <infinite-data-source
      primaryKey="id"
      [data]="developers"
      [defaultFilterValue]="goodFilterValue"
    />

    <!-- #region props-in-the-right-place -->
    <infinite-data-source
      primaryKey="id"
      [data]="developers"
      [defaultSortInfo]="{ field: 'salary', dir: -1 }"
      [defaultGroupBy]="[{ field: 'country' }]"
    >
      <infinite-table [columns]="columns" [rowHeight]="40" />
    </infinite-data-source>
    <!-- #endregion -->
  `,
})
export class ErrorCodesSnippets {
  protected readonly developers = developers;
  protected readonly orders = orders;
  protected readonly columns = columns;

  // called by the template above, on every change detection
  protected getData() {
    return () => Promise.resolve([] as Developer[]);
  }

  //#region do-use-the-same-reference-of-the-data
  // the same function every time the template is checked
  protected readonly data = () => {
    return Promise.resolve([] as Developer[]);
  };

  // <infinite-data-source primaryKey="id" [data]="data" />
  //#endregion

  //#region unknown-filter-operator
  protected readonly filterValue: DataSourcePropFilterValue<Developer> = [
    {
      field: 'firstName',
      // "string" has no "contains" operator: the filter is ignored
      filter: { type: 'string', operator: 'contains', value: 'Jo' },
    },
  ];
  //#endregion

  //#region known-filter-operator
  protected readonly goodFilterValue: DataSourcePropFilterValue<Developer> = [
    {
      field: 'firstName',
      filter: { type: 'string', operator: 'includes', value: 'Jo' },
    },
    {
      field: 'salary',
      filter: { type: 'number', operator: 'gt', value: 50000 },
    },
  ];
  //#endregion

  //#region composite-primary-key
  // an order number is only unique in its country
  protected readonly getOrderKey = (order: Order) =>
    `${order.country}-${order.orderNumber}`;

  // <infinite-data-source [primaryKey]="getOrderKey" [data]="orders" />
  //#endregion
}

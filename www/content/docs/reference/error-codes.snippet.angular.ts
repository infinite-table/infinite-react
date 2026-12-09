// Code shown on the Angular version of the "Error Codes" page: the sibling of
// error-codes.snippet.tsx, with the same `#region` names. Type-checked,
// templates included, by `npm run tsc:angular`.
import { Component } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  debug,
} from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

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

  //#region composite-primary-key
  // an order number is only unique in its country
  protected readonly getOrderKey = (order: Order) =>
    `${order.country}-${order.orderNumber}`;

  // <infinite-data-source [primaryKey]="getOrderKey" [data]="orders" />
  //#endregion
}

declare const myLogger: { warn: (message: string) => void };

export function muteWarnings() {
  //#region mute-a-warning
  // keep LAYOUT001 out of the console, for all the grids
  debug.onLogIntent('IT:*:DevWarning:LAYOUT001', (intent) => {
    intent.preventDefault();
  });
  //#endregion

  //#region send-the-warnings-elsewhere
  // all the warnings go to your logger, and none to the console
  const stopListening = debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    intent.preventDefault();
    myLogger.warn(intent.args[0]);
  });
  //#endregion

  //#region collect-the-warnings-in-a-test
  const warnings: string[] = [];
  debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    warnings.push(intent.args[0]);
  });

  // render the grid, then
  // expect(warnings).toEqual([]);
  //#endregion

  return { stopListening, warnings };
}

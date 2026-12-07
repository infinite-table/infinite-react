import { Component, signal } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
} from './value-format.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button data-name="locale" (click)="toggleLocale()">
      locale: {{ locale() }}
    </button>
    <infinite-data-source primaryKey="id" [data]="rows">
      <infinite-table
        [columns]="columns"
        [columnTypes]="columnTypes"
        [locale]="locale()"
        [columnDefaultWidth]="130"
        [domProps]="domProps"
      />
    </infinite-data-source>
  `,
})
export default class ColumnValueFormatPage {
  protected readonly rows = orders;
  protected readonly columns = orderColumns;
  protected readonly columnTypes = orderColumnTypes;
  protected readonly domProps = valueFormatDomProps;

  protected readonly locale = signal('en-GB');

  protected toggleLocale() {
    this.locale.update((current) => (current === 'en-GB' ? 'de-DE' : 'en-GB'));
  }
}

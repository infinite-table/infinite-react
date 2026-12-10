import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import { columns, domProps, shipments } from './sorting-date-strings.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source [data]="shipments" primaryKey="id">
      <infinite-table [domProps]="domProps" [columns]="columns" />
    </infinite-data-source>
  `,
})
export default class SortingDateStringsPage {
  protected readonly shipments = shipments;
  protected readonly columns = columns;
  protected readonly domProps = domProps;
}

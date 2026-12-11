import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import {
  insertData as data,
  insertDataColumns as columns,
  height100DomProps,
} from './common';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source [data]="data" primaryKey="id">
      <infinite-table
        [domProps]="domProps"
        [columnDefaultWidth]="100"
        [columns]="columns"
      />
    </infinite-data-source>
  `,
})
export default class ChangesInOneBatchOrderPage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = height100DomProps;
}

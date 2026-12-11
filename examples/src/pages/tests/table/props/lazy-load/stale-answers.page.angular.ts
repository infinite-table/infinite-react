import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import { columns, data, domProps, lazyLoad } from './stale-answers.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source [data]="data" primaryKey="id" [lazyLoad]="lazyLoad">
      <infinite-table [domProps]="domProps" [columns]="columns" />
    </infinite-data-source>
  `,
})
export default class LazyStaleAnswersPage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = domProps;
  protected readonly lazyLoad = lazyLoad;
}

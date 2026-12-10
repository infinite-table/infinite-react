import { Component, signal } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import {
  columns,
  data,
  domProps,
  makeData,
  shouldReloadData,
} from './stale-answers.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source
      [data]="dataFn()"
      primaryKey="id"
      [shouldReloadData]="shouldReloadData"
    >
      <infinite-table [domProps]="domProps" [columns]="columns" />
    </infinite-data-source>
  `,
})
export default class StaleAnswersPage {
  protected readonly dataFn = signal(data);
  protected readonly columns = columns;
  protected readonly domProps = domProps;
  protected readonly shouldReloadData = shouldReloadData;

  constructor() {
    (globalThis as any).newDataFunction = () => {
      this.dataFn.set(makeData());
    };
  }
}

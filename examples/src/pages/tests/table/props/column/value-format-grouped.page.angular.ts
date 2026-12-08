import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import {
  groupedGroupBy,
  groupedReducers,
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
} from './value-format.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source
      primaryKey="id"
      [data]="rows"
      [groupBy]="groupBy"
      [aggregationReducers]="reducers"
    >
      <infinite-table
        [columns]="columns"
        [columnTypes]="columnTypes"
        groupRenderStrategy="single-column"
        [columnDefaultWidth]="130"
        [domProps]="domProps"
      />
    </infinite-data-source>
  `,
})
export default class ColumnValueFormatGroupedPage {
  protected readonly rows = orders;
  protected readonly columns = orderColumns;
  protected readonly columnTypes = orderColumnTypes;
  protected readonly groupBy = groupedGroupBy;
  protected readonly reducers = groupedReducers;
  protected readonly domProps = valueFormatDomProps;
}

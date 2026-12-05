import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  pivotGroupBy,
  pivotPivotBy,
  pivotReducers,
  valueFormatDomProps,
} from './value-format.data';

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source
      #ds="infiniteDataSource"
      primaryKey="id"
      [data]="rows"
      [groupBy]="groupBy"
      [pivotBy]="pivotBy"
      [aggregationReducers]="reducers"
    >
      <infinite-table
        [columns]="columns"
        [columnTypes]="columnTypes"
        [pivotColumns]="ds.pivotColumns()"
        [pivotColumnGroups]="ds.pivotColumnGroups()"
        groupRenderStrategy="single-column"
        [columnDefaultWidth]="130"
        [domProps]="domProps"
      />
    </infinite-data-source>
  `,
})
export default class ColumnValueFormatPivotPage {
  protected readonly rows = orders;
  protected readonly columns = orderColumns;
  protected readonly columnTypes = orderColumnTypes;
  protected readonly groupBy = pivotGroupBy;
  protected readonly pivotBy = pivotPivotBy;
  protected readonly reducers = pivotReducers;
  protected readonly domProps = valueFormatDomProps;
}

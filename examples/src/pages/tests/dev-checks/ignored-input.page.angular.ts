import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type {
  DataSourceData,
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

type Row = { id: number; name: string };

const rows: Row[] = Array.from({ length: 100 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

@Component({
  imports: [DataSource, InfiniteTable],
  // what the grids ignore: see the spec. A static attribute that isn't an
  // input compiles: sortMode and groupMode, PROP004
  template: `
    <infinite-data-source
      debugId="filtered"
      primaryKey="id"
      [data]="rows"
      [defaultFilterValue]="filterValue"
      sortMode="remote"
    >
      <infinite-table
        [columns]="columns"
        style="height: 300px"
        groupMode="remote"
      />
    </infinite-data-source>
    <infinite-data-source
      debugId="lazy"
      primaryKey="id"
      [data]="lazyData"
      [lazyLoad]="{ batchSize: 20 }"
    >
      <infinite-table [columns]="columns" style="height: 300px" />
    </infinite-data-source>
  `,
})
export default class IgnoredInputPage {
  protected readonly rows = rows;
  protected readonly columns: InfiniteTablePropColumns<Row> = {
    id: { field: 'id' },
    name: { field: 'name' },
  };

  // FILTER001: "string" has no "contains" operator
  protected readonly filterValue: DataSourcePropFilterValue<Row> = [
    {
      field: 'name',
      filter: { type: 'string', operator: 'contains', value: 'Row 1' },
    },
  ];

  // DS003: a batch without totalCount. API005: the spec changes its data
  protected readonly lazyData: DataSourceData<Row> = ({
    lazyLoadStartIndex = 0,
    lazyLoadBatchSize = 20,
  }) =>
    Promise.resolve({
      data: rows.slice(
        lazyLoadStartIndex,
        lazyLoadStartIndex + lazyLoadBatchSize,
      ),
    });
}

import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Row = { id: number; name: string };

const rows: Row[] = Array.from({ length: 100 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};

// PROP004: removed in version 10. Spread, as TypeScript reports them otherwise
const removedProps = { sortMode: 'remote' } as {};
const removedTableProps = { groupMode: 'remote' } as {};

// FILTER001: "string" has no "contains" operator
const filterValue: DataSourcePropFilterValue<Row> = [
  {
    field: 'name',
    filter: { type: 'string', operator: 'contains', value: 'Row 1' },
  },
];

// DS003: a batch without totalCount. API005: the spec changes its data
const lazyData: DataSourceData<Row> = ({
  lazyLoadStartIndex = 0,
  lazyLoadBatchSize = 20,
}) =>
  Promise.resolve({
    data: rows.slice(
      lazyLoadStartIndex,
      lazyLoadStartIndex + lazyLoadBatchSize,
    ),
  });

const domProps = { style: { height: 300 } };

// what the grids ignore: see the spec
export default function IgnoredInputPage() {
  return (
    <>
      <DataSource<Row>
        debugId="filtered"
        primaryKey="id"
        data={rows}
        defaultFilterValue={filterValue}
        {...removedProps}
      >
        <InfiniteTable<Row>
          columns={columns}
          domProps={domProps}
          {...removedTableProps}
        />
      </DataSource>
      <DataSource<Row>
        debugId="lazy"
        primaryKey="id"
        data={lazyData}
        lazyLoad={{ batchSize: 20 }}
      >
        <InfiniteTable<Row> columns={columns} domProps={domProps} />
      </DataSource>
    </>
  );
}

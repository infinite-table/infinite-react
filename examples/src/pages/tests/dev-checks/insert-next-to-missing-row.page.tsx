import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-react';

type Row = { id: number; name: string };

const data: Row[] = [1, 2, 3].map((id) => ({ id, name: `Row ${id}` }));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};

const domProps = { style: { height: 400 } };

// the spec inserts rows with the DataSource api
export default function InsertNextToMissingRowPage() {
  return (
    <DataSource<Row> primaryKey="id" data={data}>
      <InfiniteTable<Row> columns={columns} domProps={domProps} />
    </DataSource>
  );
}

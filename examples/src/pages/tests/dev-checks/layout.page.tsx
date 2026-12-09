import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-react';

type Row = { id: number; name: string };

const data: Row[] = Array.from({ length: 50 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

const columns: InfiniteTablePropColumns<Row> = {
  id: { field: 'id' },
  name: { field: 'name' },
};

const domProps = { style: { height: '100%' } };

// the container has no height, so the grid has none either: see the spec.
// The debugId is for the devtools test.
export default function LayoutPage() {
  return (
    <div id="container">
      <DataSource<Row> primaryKey="id" data={data}>
        <InfiniteTable<Row>
          debugId="dev-checks"
          columns={columns}
          domProps={domProps}
        />
      </DataSource>
    </div>
  );
}

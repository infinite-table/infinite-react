import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Row = { id: number; name: string };

const data: Row[] = Array.from({ length: 50 }, (_, id) => ({
  id,
  name: `Row ${id}`,
}));

@Component({
  imports: [DataSource, InfiniteTable],
  // the container has no height, so the grid has none either: see the spec
  template: `
    <div id="container">
      <infinite-data-source primaryKey="id" [data]="data">
        <infinite-table
          debugId="dev-checks"
          [columns]="columns"
          style="height: 100%"
        />
      </infinite-data-source>
    </div>
  `,
})
export default class LayoutPage {
  protected readonly data = data;
  protected readonly columns: InfiniteTablePropColumns<Row> = {
    id: { field: 'id' },
    name: { field: 'name' },
  };
}

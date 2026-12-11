import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Row = { id: number; name: string };

const data: Row[] = [1, 2, 3].map((id) => ({ id, name: `Row ${id}` }));

@Component({
  imports: [DataSource, InfiniteTable],
  // the spec inserts rows with the DataSource api
  template: `
    <infinite-data-source primaryKey="id" [data]="data">
      <infinite-table [columns]="columns" style="height: 400px" />
    </infinite-data-source>
  `,
})
export default class InsertNextToMissingRowPage {
  protected readonly data = data;
  protected readonly columns: InfiniteTablePropColumns<Row> = {
    id: { field: 'id' },
    name: { field: 'name' },
  };
}

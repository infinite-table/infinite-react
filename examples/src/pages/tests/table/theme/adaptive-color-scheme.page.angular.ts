import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  country: string;
  age: number;
};

const data: Developer[] = [
  { id: 1, firstName: 'Ana', country: 'Italy', age: 30 },
  { id: 2, firstName: 'Bob', country: 'Italy', age: 40 },
  { id: 3, firstName: 'Cid', country: 'France', age: 35 },
];

const columns: Record<string, any> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName' },
  country: { field: 'country' },
  age: { field: 'age', type: 'number' },
};

const domProps = {
  style: {
    height: '100%',
  },
};

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px">
      <div data-name="default" style="height: 220px">
        <infinite-data-source primaryKey="id" [data]="data">
          <infinite-table
            licenseKey=""
            [domProps]="domProps"
            [columns]="columns"
            [columnDefaultWidth]="120"
          />
        </infinite-data-source>
      </div>
      <div
        data-name="ocean"
        class="infinite-theme-name--ocean"
        style="height: 220px"
      >
        <infinite-data-source primaryKey="id" [data]="data">
          <infinite-table
            [domProps]="domProps"
            [columns]="columns"
            [columnDefaultWidth]="120"
          />
        </infinite-data-source>
      </div>
      <div data-name="scoped-dark" style="height: 220px; color-scheme: dark">
        <infinite-data-source primaryKey="id" [data]="data">
          <infinite-table
            [domProps]="domProps"
            [columns]="columns"
            [columnDefaultWidth]="120"
          />
        </infinite-data-source>
      </div>
    </div>
  `,
})
export default class AdaptiveColorSchemePage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = domProps;
}

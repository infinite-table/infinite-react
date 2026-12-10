import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Person = {
  id: number;
  firstName: string;
  age: number;
};

const data: Person[] = Array.from({ length: 5 }, (_, index) => ({
  id: index,
  firstName: `Person ${index}`,
  age: 20 + index,
}));

const columns: InfiniteTablePropColumns<Person> = {
  id: { field: 'id', type: 'number' },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
};

const domProps = {
  style: { height: '250px' },
};

/**
 * Two grids without a mode className on a parent (the spec sets one, or the
 * color scheme of the OS decides): one without a license key (the
 * "Powered by" footer) and one with an invalid key.
 */
@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <div data-name="mode-root">
      <infinite-data-source [data]="data" primaryKey="id">
        <infinite-table
          licenseKey=""
          [columns]="columns"
          [columnDefaultWidth]="150"
          [domProps]="domProps"
        />
      </infinite-data-source>
      <infinite-data-source [data]="data" primaryKey="id">
        <infinite-table
          licenseKey="<INVALID>"
          [columns]="columns"
          [columnDefaultWidth]="150"
          [domProps]="domProps"
        />
      </infinite-data-source>
    </div>
  `,
})
export default class FooterFollowsModePage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = domProps;
}

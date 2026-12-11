import { Component, signal } from '@angular/core';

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
 * A grid without a license key (the "Powered by" footer), with buttons that
 * give it a valid key and that unmount it. Both from a timer, as a key
 * loaded later would come.
 */
@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <div>
      <button (click)="setValidKey()">Set a valid key</button>
      <button (click)="unmount()">Unmount the grid</button>
      @if (mounted()) {
        <infinite-data-source [data]="data" primaryKey="id">
          <infinite-table
            [licenseKey]="validKey() ? validLicenseKey : ''"
            [columns]="columns"
            [columnDefaultWidth]="150"
            [domProps]="domProps"
          />
        </infinite-data-source>
      }
    </div>
  `,
})
export default class FooterRemovedPage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = domProps;
  protected readonly validLicenseKey =
    process.env.NEXT_PUBLIC_INFINITE_LICENSE_KEY;
  protected readonly validKey = signal(false);
  protected readonly mounted = signal(true);

  protected setValidKey() {
    setTimeout(() => this.validKey.set(true));
  }
  protected unmount() {
    setTimeout(() => this.mounted.set(false));
  }
}

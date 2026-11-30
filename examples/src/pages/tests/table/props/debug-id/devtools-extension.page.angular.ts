import { Component, signal } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
};

const data: Developer[] = Array.from({ length: 5 }, (_, index) => ({
  id: index,
  firstName: `Dev ${index}`,
  salary: 1000 + index * 10,
}));

const columns: Record<string, any> = {
  id: { field: 'id' },
  firstName: { field: 'firstName' },
  salary: { field: 'salary', type: 'number' },
};

// With a `debugId`, the grid shows up in the DevTools extension (the spec
// plays the extension's part). Only the grid has one: the DataSource gets it
// from the grid.
@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <button (click)="visible.set(false)">remove</button>
    @if (visible()) {
      <infinite-data-source [data]="data" primaryKey="id">
        <infinite-table
          debugId="extension"
          [domProps]="domProps"
          [columns]="columns"
          [columnDefaultWidth]="150"
        />
      </infinite-data-source>
    }
  `,
})
export default class DevToolsExtensionPage {
  protected readonly data = data;
  protected readonly columns = columns;
  protected readonly domProps = {
    style: {
      height: '80vh',
    },
  };
  protected readonly visible = signal(true);
}

import { Component } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

import { data, height100DomProps } from './common';

const columns: Record<string, any> = {
  id: { field: 'id', defaultEditable: false },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
  stack: { field: 'stack' },
};

@Component({
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source [data]="data" primaryKey="id">
      <infinite-table
        [domProps]="domProps"
        [columnDefaultEditable]="true"
        [columnDefaultWidth]="150"
        [columns]="columns"
      />
    </infinite-data-source>
  `,
})
export default class NumberColumnEditPage {
  protected readonly data = data;
  protected readonly domProps = height100DomProps;
  protected readonly columns = columns;
}

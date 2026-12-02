import { Component, signal } from '@angular/core';

import { InfiniteTable, DataSource } from '@infinite-table/infinite-angular';
import type {
  DataSourceData,
  InfiniteTablePropColumns,
  InfiniteTablePropColumnGroups,
} from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  salary: number;
  age: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + `/developers1k-sql?`)
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  location: { header: 'Location' },
  work: { header: 'Work' },
  skills: { header: 'Skills', columnGroup: 'work' },
};

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName', columnGroup: 'person' },
  lastName: { field: 'lastName', columnGroup: 'person' },
  country: { field: 'country', columnGroup: 'location' },
  city: { field: 'city', columnGroup: 'location' },
  stack: { field: 'stack', columnGroup: 'skills' },
  preferredLanguage: { field: 'preferredLanguage', columnGroup: 'skills' },
  canDesign: { field: 'canDesign', columnGroup: 'work' },
  age: { field: 'age', type: 'number' },
  salary: { field: 'salary', type: 'number' },
};

const pinning = { id: 'start' } as const;

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <div style="color: var(--infinite-cell-color); padding: 10px">
      <label>
        <input
          type="checkbox"
          [checked]="showFilters()"
          (change)="showFilters.set($any($event.target).checked)"
        />Show column filters
      </label>
      <!-- the element right before the grid - Tab goes from it to the header -->
      <button style="margin-left: 4px">Click here, then press Tab</button>
    </div>
    <infinite-data-source
      primaryKey="id"
      [data]="dataSource"
      [defaultFilterValue]="defaultFilterValue"
    >
      <infinite-table
        debugId="navigating-the-header-example"
        [columns]="columns"
        [columnGroups]="columnGroups"
        [defaultColumnPinning]="pinning"
        [showColumnFilters]="showFilters()"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly columns = columns;
  protected readonly columnGroups = columnGroups;
  protected readonly pinning = pinning;
  protected readonly defaultFilterValue: [] = [];
  protected readonly showFilters = signal(true);
}

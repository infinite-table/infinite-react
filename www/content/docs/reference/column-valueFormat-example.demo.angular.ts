import { Component, signal } from '@angular/core';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  currency: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  salary: number;
  age: number;
};

const dataSource = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers1k')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName' },
  salary: {
    field: 'salary',
    type: 'number',
    // the options of Intl.NumberFormat
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
    },
  },
  age: {
    field: 'age',
    type: 'number',
    valueFormat: {
      number: { style: 'unit', unit: 'year', unitDisplay: 'long' },
    },
  },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a function, for what Intl options can't say
    valueFormat: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
};

const locales = ['en-US', 'de-DE', 'fr-FR', 'ja-JP'];

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <label
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; align-items: center; gap: 8px"
    >
      Locale
      <select [value]="locale()" (change)="onLocaleChange($event)">
        @for (name of locales; track name) {
          <option [value]="name">{{ name }}</option>
        }
      </select>
    </label>
    <infinite-data-source primaryKey="id" [data]="dataSource">
      <infinite-table
        debugId="column-valueFormat-example"
        [columns]="columns"
        [locale]="locale()"
        [columnDefaultWidth]="200"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly dataSource = dataSource;
  protected readonly columns = columns;
  protected readonly locales = locales;

  protected readonly locale = signal(locales[0]);

  protected onLocaleChange(event: Event) {
    this.locale.set((event.target as HTMLSelectElement).value);
  }
}

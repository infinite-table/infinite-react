# Infinite Table in Angular

```bash
npm i @infinite-table/infinite-angular
```

The CSS is a global style. Import it at the top of `src/styles.css`, or add it to `styles` in `angular.json`:

```css
@import '@infinite-table/infinite-angular/index.css';
```

A complete grid: currency and date formats, a custom cell, filters on one column, checkboxes, an editable number, and the app's own dark mode.

```ts
import { Component, input } from '@angular/core';
import {
  DataSource,
  InfiniteTable,
  injectColumnCell,
  renderComponent,
} from '@infinite-table/infinite-angular';
import type {
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-angular';

export type Product = {
  sku: string;
  name: string;
  stock: number;
  price: number;
  addedOn: string; // '2026-03-04'
};

@Component({
  selector: 'app-name-cell',
  template: `<strong>{{ cell().data?.name }}</strong>`,
})
class NameCell {
  protected readonly cell = injectColumnCell<Product>();
}

const columns: InfiniteTablePropColumns<Product> = {
  sku: { field: 'sku', header: 'SKU', renderSelectionCheckBox: true },
  name: {
    field: 'name',
    header: 'Name',
    defaultFlex: 1,
    defaultFilterable: true,
    renderValue: () => renderComponent(NameCell),
  },
  stock: {
    field: 'stock',
    header: 'Stock',
    type: 'number',
    align: 'end',
    defaultEditable: true,
    // up to 12.1.0 the editor saves text: fixed in the release after it
    getValueToPersist: ({ value }) => Number(value),
    shouldAcceptEdit: ({ value }) => /^\d+$/.test(String(value).trim()),
  },
  price: {
    field: 'price',
    header: 'Price',
    type: 'number',
    align: 'end',
    valueFormat: {
      number: { style: 'currency', currency: 'EUR' },
      locale: 'en-US',
    },
  },
  addedOn: {
    field: 'addedOn',
    header: 'Added',
    // an ISO string: read as a date, sorted as text. Needed up to 12.1.0:
    // in the release after it, type: 'date' sorts ISO strings too
    dataType: 'date',
    sortType: 'string',
    valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
  },
};

@Component({
  selector: 'app-products-grid',
  imports: [DataSource, InfiniteTable],
  template: `
    <div [class]="'infinite-theme-mode--' + theme()" style="height: 70vh">
      <infinite-data-source
        [data]="products()"
        primaryKey="sku"
        selectionMode="multi-row"
        [defaultFilterValue]="noFilters"
      >
        <infinite-table
          [columns]="columns"
          [columnDefaultWidth]="140"
          [columnDefaultFilterable]="false"
          style="height: 100%"
        />
      </infinite-data-source>
    </div>
  `,
})
export class ProductsGrid {
  readonly products = input.required<Product[]>();
  readonly theme = input.required<'light' | 'dark'>();

  protected readonly columns = columns;
  // an empty filter value shows the filters in the headers
  protected readonly noFilters: DataSourcePropFilterValue<Product> = [];
}
```

## Angular specifics

- The elements are `<infinite-data-source>` and `<infinite-table>`. Add the classes `DataSource` and `InfiniteTable` to the `imports` of your component.
- Don't set `display` on them. `<infinite-data-source>` is `display: contents`, and `<infinite-table>` has to stay `display: flex`: as `block`, it shows no rows.
- Your own component around the grid is an inline element without a height. If the grid should fill the space that component is in, give it `host: { style: 'display: block; height: 100%' }`.
- State that people change is a model. Bind it to a signal: `[(sortInfo)]="sortInfo"`, `[(rowSelection)]="selection"`. The docs list every prop with its Angular name.
- Callbacks are outputs without the `on`: `(cellClick)`, `(sortInfoChange)`.
- Render functions return text, a template or a component, never an HTML string. `renderComponent(NameCell)` renders a component, which reads its cell with `injectColumnCell()`, a signal. A template of your own component goes in as `renderValue: () => this.nameTemplate()`, with `nameTemplate = viewChild.required<TemplateRef<unknown>>('name')`.
- `#grid="infiniteTable"` on the element gives the component, and `grid.api()` its API.
- The license key of every grid: `provideInfiniteTable({ licenseKey })` in the providers of `app.config.ts`, read from an environment variable when you build (the code is below). Never write the key itself in the code.
- `ng build` warns when the first load is over 500 kB, and fails over 1 MB. The grid adds about 680 kB, or 150 kB compressed. If the build fails on the budget, load the page with the grid lazily or raise the limits in `angular.json`, and tell the user which one you did.

The license key:

```ts
// app.config.ts
import type { ApplicationConfig } from '@angular/core';
import { provideInfiniteTable } from '@infinite-table/infinite-angular';

// from an environment variable when you build, not from the code. The value
// of a define is used as code, so the key goes in quotes:
//   ng build --define "INFINITE_LICENSE_KEY='$INFINITE_LICENSE_KEY'"
// ng serve takes the same --define. Without it, the grid shows the
// "Powered by Infinite Table" footer.
declare const INFINITE_LICENSE_KEY: string;
const licenseKey =
  typeof INFINITE_LICENSE_KEY === 'string' ? INFINITE_LICENSE_KEY : undefined;

export const appConfig: ApplicationConfig = {
  providers: [
    // the license key, for every grid of the application
    provideInfiniteTable({ licenseKey }),
  ],
};
```

## The smallest grid

What every grid needs: the CSS in the global styles (above), a `columns` object, a unique `primaryKey` and a height. The README of the package has it too, in its "Coding agents" section.

<!-- readme:minimal-grid:start -->
```ts
import { Component } from '@angular/core';
import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

type Product = { sku: string; name: string; price: number };

@Component({
  selector: 'app-products-grid',
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source [data]="products" primaryKey="sku">
      <infinite-table [columns]="columns" style="height: 400px" />
    </infinite-data-source>
  `,
})
export class ProductsGrid {
  protected readonly products: Product[] = [
    { sku: 'A-1', name: 'Lamp', price: 39.5 },
    { sku: 'A-2', name: 'Chair', price: 1249 },
  ];
  // keyed by column id
  protected readonly columns: InfiniteTablePropColumns<Product> = {
    name: { field: 'name', header: 'Name', defaultFlex: 1 },
    price: { field: 'price', header: 'Price', type: 'number' },
  };
}
```
<!-- readme:minimal-grid:end -->

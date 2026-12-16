import {
  InfiniteTable,
  DataSource,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import * as React from 'react';

import { removeInfiniteDarkModeFromBody } from './shadcnVars';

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

const columns: InfiniteTablePropColumns<Developer> = {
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

/**
 * Grids with no `infinite-theme-mode--*` className: they follow the effective
 * `color-scheme` (OS `prefers-color-scheme`, a host site's `color-scheme`,
 * common host dark/light selectors, or a scoped `color-scheme` container).
 */
export default function App() {
  const [ready, setReady] = React.useState(false);

  React.useLayoutEffect(() => {
    const restore = removeInfiniteDarkModeFromBody();
    setReady(true);

    return restore;
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
      <div data-name="default" style={{ height: 220 }}>
        <DataSource<Developer> primaryKey="id" data={data}>
          <InfiniteTable<Developer>
            licenseKey=""
            domProps={domProps}
            columns={columns}
            columnDefaultWidth={120}
          />
        </DataSource>
      </div>
      <div
        data-name="ocean"
        className="infinite-theme-name--ocean"
        style={{ height: 220 }}
      >
        <DataSource<Developer> primaryKey="id" data={data}>
          <InfiniteTable<Developer>
            domProps={domProps}
            columns={columns}
            columnDefaultWidth={120}
          />
        </DataSource>
      </div>
      <div
        data-name="scoped-dark"
        style={{ height: 220, colorScheme: 'dark' }}
      >
        <DataSource<Developer> primaryKey="id" data={data}>
          <InfiniteTable<Developer>
            domProps={domProps}
            columns={columns}
            columnDefaultWidth={120}
          />
        </DataSource>
      </div>
    </div>
  );
}

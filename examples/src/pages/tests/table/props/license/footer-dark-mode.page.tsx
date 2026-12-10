import * as React from 'react';

import {
  InfiniteTable,
  DataSource,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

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
 * Two grids in dark mode, from the mode className of a parent: one without
 * a license key (the "Powered by" footer) and one with an invalid key.
 */
export default function FooterDarkModeExample() {
  return (
    <div className="infinite-theme-mode--dark">
      <DataSource<Person> data={data} primaryKey="id">
        <InfiniteTable<Person>
          licenseKey=""
          columns={columns}
          columnDefaultWidth={150}
          domProps={domProps}
        />
      </DataSource>
      <DataSource<Person> data={data} primaryKey="id">
        <InfiniteTable<Person>
          licenseKey="<INVALID>"
          columns={columns}
          columnDefaultWidth={150}
          domProps={domProps}
        />
      </DataSource>
    </div>
  );
}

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

/**
 * A grid without a license key, in light mode: the spec adds the app styles
 * that would hide the text of the footer.
 */
export default function FooterCssTricksExample() {
  return (
    <DataSource<Person> data={data} primaryKey="id">
      <InfiniteTable<Person>
        // an empty string means no license key - the global
        // InfiniteTable.licenseKey (set in _app) is not used
        licenseKey=""
        columns={columns}
        columnDefaultWidth={150}
        domProps={{
          // light: the footer follows the mode of the grid (the <body> of
          // the React examples app has the dark mode className)
          className: 'infinite-theme-mode--light',
          style: { height: '250px' },
        }}
      />
    </DataSource>
  );
}

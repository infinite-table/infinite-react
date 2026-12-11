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
 * A grid without a license key (the "Powered by" footer), with buttons that
 * give it a valid key and that unmount it. Both from a timer, as a key
 * loaded later would come.
 */
export default function FooterRemovedExample() {
  const [validKey, setValidKey] = React.useState(false);
  const [mounted, setMounted] = React.useState(true);

  return (
    <div>
      <button onClick={() => setTimeout(() => setValidKey(true))}>
        Set a valid key
      </button>
      <button onClick={() => setTimeout(() => setMounted(false))}>
        Unmount the grid
      </button>
      {mounted ? (
        <DataSource<Person> data={data} primaryKey="id">
          <InfiniteTable<Person>
            licenseKey={
              validKey ? process.env.NEXT_PUBLIC_INFINITE_LICENSE_KEY : ''
            }
            columns={columns}
            columnDefaultWidth={150}
            domProps={domProps}
          />
        </DataSource>
      ) : null}
    </div>
  );
}

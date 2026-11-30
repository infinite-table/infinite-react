import * as React from 'react';

import {
  InfiniteTable,
  DataSource,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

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

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id' },
  firstName: { field: 'firstName' },
  salary: { field: 'salary', type: 'number' },
};

const domProps = {
  style: {
    height: '80vh',
  },
};

// With a `debugId`, the grid shows up in the DevTools extension (the spec
// plays the extension's part). Only the grid has one: the DataSource gets it
// from the grid.
export default function App() {
  const [visible, setVisible] = React.useState(true);
  return (
    <>
      <button onClick={() => setVisible(false)}>remove</button>
      {visible ? (
        <DataSource<Developer> data={data} primaryKey="id">
          <InfiniteTable<Developer>
            debugId="extension"
            domProps={domProps}
            columns={columns}
            columnDefaultWidth={150}
          />
        </DataSource>
      ) : null}
    </>
  );
}

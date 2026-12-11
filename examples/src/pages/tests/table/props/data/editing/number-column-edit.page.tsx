import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { type Developer, data, height100DomProps } from './common';

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id', defaultEditable: false },
  firstName: { field: 'firstName' },
  age: { field: 'age', type: 'number' },
  stack: { field: 'stack' },
};

export default () => {
  return (
    <DataSource<Developer> data={data} primaryKey="id">
      <InfiniteTable<Developer>
        domProps={height100DomProps}
        columnDefaultEditable
        columnDefaultWidth={150}
        columns={columns}
      />
    </DataSource>
  );
};

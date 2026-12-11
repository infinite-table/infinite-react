import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  type Developer,
  insertData as data,
  insertDataColumns as columns,
  height100DomProps,
} from './common';

export default function ChangesInOneBatchOrderPage() {
  return (
    <DataSource<Developer> data={data} primaryKey="id">
      <InfiniteTable<Developer>
        domProps={height100DomProps}
        columnDefaultWidth={100}
        columns={columns}
      />
    </DataSource>
  );
}

import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  type Row,
  columns,
  data,
  domProps,
  shouldReloadData,
} from './stale-answers.data';

export default function StaleAnswersPage() {
  return (
    <DataSource<Row>
      data={data}
      primaryKey="id"
      shouldReloadData={shouldReloadData}
    >
      <InfiniteTable<Row> domProps={domProps} columns={columns} />
    </DataSource>
  );
}

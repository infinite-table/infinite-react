import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  type Row,
  columns,
  data,
  domProps,
  lazyLoad,
} from './stale-answers.data';

export default function LazyStaleAnswersPage() {
  return (
    <DataSource<Row> data={data} primaryKey="id" lazyLoad={lazyLoad}>
      <InfiniteTable<Row> domProps={domProps} columns={columns} />
    </DataSource>
  );
}

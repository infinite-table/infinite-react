import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  type Row,
  columns,
  data,
  domProps,
  makeData,
  shouldReloadData,
} from './stale-answers.data';

export default function StaleAnswersPage() {
  const [dataFn, setDataFn] = React.useState(() => data);

  React.useEffect(() => {
    (globalThis as any).newDataFunction = () => setDataFn(() => makeData());
  }, []);

  return (
    <DataSource<Row>
      data={dataFn}
      primaryKey="id"
      shouldReloadData={shouldReloadData}
    >
      <InfiniteTable<Row> domProps={domProps} columns={columns} />
    </DataSource>
  );
}

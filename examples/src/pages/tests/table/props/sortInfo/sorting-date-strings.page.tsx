import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  type Shipment,
  columns,
  domProps,
  shipments,
} from './sorting-date-strings.data';

export default function SortingDateStringsPage() {
  return (
    <DataSource<Shipment> data={shipments} primaryKey="id">
      <InfiniteTable<Shipment> domProps={domProps} columns={columns} />
    </DataSource>
  );
}

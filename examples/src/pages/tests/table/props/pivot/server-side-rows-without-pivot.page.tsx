import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  type DataSourceData,
  type DataSourceGroupBy,
  type DataSourcePivotBy,
  type DataSourcePropAggregationReducers,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

// A server-side pivot where the rows come without `pivot`.
//
// A group row carries the values of its pivot columns in `pivot`. The server
// here only sends `pivot` when it is asked to pivot by a field, so with
// `pivotBy={[]}` (aggregations, no pivot columns) the rows have none.
//
// The button turns the pivot by status on and off.

type Order = {
  id: number;
  country: string;
  status: 'paid' | 'sent';
  amount: number;
};

const orders: Order[] = [
  { id: 1, country: 'Italy', status: 'paid', amount: 1200 },
  { id: 2, country: 'Italy', status: 'sent', amount: 25 },
  { id: 3, country: 'USA', status: 'paid', amount: 430 },
  { id: 4, country: 'USA', status: 'sent', amount: 150 },
  { id: 5, country: 'USA', status: 'sent', amount: 50 },
];

const sum = (rows: Order[]) => rows.reduce((acc, row) => acc + row.amount, 0);

// plays the server: groups by country and, only when asked, pivots by status
const dataSource: DataSourceData<Order> = ({ pivotBy, groupKeys = [] }) => {
  if (groupKeys.length) {
    const data = orders.filter((order) => order.country === groupKeys[0]);
    return Promise.resolve({ data, totalCount: data.length });
  }

  const pivotByStatus = !!pivotBy?.length;
  const countries = [...new Set(orders.map((order) => order.country))];

  const data = countries.map((country) => {
    const rows = orders.filter((order) => order.country === country);
    const row = {
      data: { country },
      keys: [country],
      aggregations: { total: sum(rows) },
    };
    if (!pivotByStatus) {
      return row;
    }

    const values: Record<string, { totals: { total: number } }> = {};
    for (const status of ['paid', 'sent'] as const) {
      values[status] = {
        totals: { total: sum(rows.filter((r) => r.status === status)) },
      };
    }
    return { ...row, pivot: { totals: { total: sum(rows) }, values } };
  });

  return Promise.resolve({ data, totalCount: data.length });
};

const groupBy: DataSourceGroupBy<Order>[] = [{ field: 'country' }];
const noPivot: DataSourcePivotBy<Order>[] = [];
const byStatus: DataSourcePivotBy<Order>[] = [{ field: 'status' }];

const aggregationReducers: DataSourcePropAggregationReducers<Order> = {
  total: { field: 'amount', reducer: 'sum' },
};

const columns: InfiniteTablePropColumns<Order> = {
  country: { field: 'country' },
  status: { field: 'status' },
  amount: { field: 'amount', type: 'number' },
};

const domProps = {
  style: {
    margin: '5px',
    height: '60vh',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};

export default function ServerSideRowsWithoutPivotPage() {
  const [pivotByStatus, setPivotByStatus] = React.useState(false);

  return (
    <>
      <button
        data-name="toggle-pivot"
        onClick={() => setPivotByStatus((value) => !value)}
      >
        {pivotByStatus ? 'remove the pivot by status' : 'pivot by status'}
      </button>
      <DataSource<Order>
        primaryKey="id"
        data={dataSource}
        lazyLoad
        groupBy={groupBy}
        pivotBy={pivotByStatus ? byStatus : noPivot}
        aggregationReducers={aggregationReducers}
        defaultGroupRowsState={{ expandedRows: [], collapsedRows: true }}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Order>
            domProps={domProps}
            columns={columns}
            columnDefaultWidth={200}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
          />
        )}
      </DataSource>
    </>
  );
}

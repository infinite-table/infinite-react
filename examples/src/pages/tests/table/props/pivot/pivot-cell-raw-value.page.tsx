import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  type DataSourceGroupBy,
  type DataSourcePivotBy,
  type DataSourcePropAggregationReducers,
  type InfiniteTableProps,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

// What a pivot cell gets as `value` and as `rawValue`.
//
// Both are the cell's own value: the aggregation for the column's pivot
// keys. `value` is that after the column's valueFormat. The result of a
// reducer for the whole row is in rowInfo.reducerResults.
//
// The checkboxes change three things that must not change the raw value: a
// column bound to the reducer's field, a second reducer on that field, and
// a format function on pivotColumn.

type Order = {
  id: number;
  country: string;
  status: 'paid' | 'sent';
  amount: number;
};

const orders: Order[] = [
  { id: 1, country: 'Italy', status: 'paid', amount: 1200.5 },
  { id: 2, country: 'Italy', status: 'sent', amount: 25 },
  { id: 3, country: 'USA', status: 'paid', amount: -430 },
  { id: 4, country: 'USA', status: 'sent', amount: 150 },
  { id: 5, country: 'USA', status: 'sent', amount: 50 },
];

const groupBy: DataSourceGroupBy<Order>[] = [{ field: 'country' }];
const pivotBy: DataSourcePivotBy<Order>[] = [{ field: 'status' }];

const total = {
  field: 'amount' as const,
  initialValue: 0,
  reducer: (acc: number, value: number) => acc + value,
};
const count = {
  field: 'amount' as const,
  initialValue: 0,
  reducer: (acc: number) => acc + 1,
};

const show = (value: unknown) =>
  value === undefined ? 'undefined' : JSON.stringify(value);

const domProps = {
  style: {
    margin: '5px',
    height: '40vh',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};

export default function PivotCellRawValuePage() {
  const [amountColumn, setAmountColumn] = React.useState(true);
  const [countReducer, setCountReducer] = React.useState(false);
  const [formatFn, setFormatFn] = React.useState(false);

  const columns = React.useMemo<InfiniteTablePropColumns<Order>>(
    () => ({
      country: { field: 'country' },
      status: { field: 'status' },
      ...(amountColumn ? { amount: { field: 'amount' } } : null),
    }),
    [amountColumn],
  );

  const reducers = React.useMemo(() => {
    const result: DataSourcePropAggregationReducers<Order> = { total };
    if (countReducer) {
      result.count = count;
    }
    return result;
  }, [countReducer]);

  const pivotColumn = React.useMemo<InfiniteTableProps<Order>['pivotColumn']>(
    () => ({
      defaultWidth: 330,
      // optional: a format function of our own. It receives the cell's
      // value
      ...(formatFn
        ? { valueFormat: ({ value }) => `fn(${show(value)})` }
        : null),
      renderValue: ({ value, rawValue, rowInfo }) => {
        const rowTotal = rowInfo.isGroupRow
          ? rowInfo.reducerResults?.total
          : undefined;
        return (
          <span data-name="pivot-cell">
            value: {show(value)} | rawValue: {show(rawValue)} | row total:{' '}
            {show(rowTotal)}
          </span>
        );
      },
    }),
    [formatFn],
  );

  return (
    <>
      <div style={{ padding: 10, color: 'var(--infinite-cell-color)' }}>
        <p>
          Each pivot cell shows the <code>value</code> and the{' '}
          <code>rawValue</code> its <code>renderValue</code> receives, and the
          row total read from <code>rowInfo.reducerResults.total</code>.
        </p>
        <label style={{ display: 'block' }}>
          <input
            type="checkbox"
            data-name="amount-column"
            checked={amountColumn}
            onChange={(event) => setAmountColumn(event.target.checked)}
          />{' '}
          the grid has a column bound to <code>amount</code> (the pivot columns
          inherit its <code>field</code>)
        </label>
        <label style={{ display: 'block' }}>
          <input
            type="checkbox"
            data-name="count-reducer"
            checked={countReducer}
            onChange={(event) => setCountReducer(event.target.checked)}
          />{' '}
          a second reducer on the same field: <code>count</code>, after{' '}
          <code>total</code>
        </label>
        <label style={{ display: 'block' }}>
          <input
            type="checkbox"
            data-name="format-fn"
            checked={formatFn}
            onChange={(event) => setFormatFn(event.target.checked)}
          />{' '}
          <code>
            pivotColumn.valueFormat = ({'{ value }'}) =&gt; `fn($
            {'{value}'})`
          </code>
        </label>
      </div>
      <DataSource<Order>
        primaryKey="id"
        data={orders}
        groupBy={groupBy}
        pivotBy={pivotBy}
        aggregationReducers={reducers}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Order>
            columns={columns}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
            pivotColumn={pivotColumn}
            groupRenderStrategy="single-column"
            domProps={domProps}
          />
        )}
      </DataSource>
    </>
  );
}

import * as React from 'react';

import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';

import {
  orderColumns,
  orderColumnTypes,
  orders,
  valueFormatDomProps,
  type Order,
} from './value-format.data';

export default function ColumnValueFormatPage() {
  const [locale, setLocale] = React.useState('en-GB');
  return (
    <>
      <button
        data-name="locale"
        onClick={() => {
          setLocale((current) => (current === 'en-GB' ? 'de-DE' : 'en-GB'));
        }}
      >
        locale: {locale}
      </button>
      <DataSource<Order> primaryKey="id" data={orders}>
        <InfiniteTable<Order>
          columns={orderColumns}
          columnTypes={orderColumnTypes}
          locale={locale}
          columnDefaultWidth={130}
          domProps={valueFormatDomProps}
        />
      </DataSource>
    </>
  );
}

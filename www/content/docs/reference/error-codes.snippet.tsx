// Snippets shown on error-codes.page.md, one `#region` per code block.
// Type-checked against the library source (`npm run tsc:content`).
import * as React from 'react';
import { useState } from 'react';
import { DataSource, InfiniteTable } from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  DataSourcePropFilterValue,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

//#region css-import
import '@infinite-table/infinite-react/index.css';
//#endregion

type Developer = {
  id: number;
  firstName: string;
  country: string;
  salary: number;
};

type Order = { country: string; orderNumber: number };

declare const data: Developer[];
declare const orders: Order[];
declare const columns: InfiniteTablePropColumns<Developer>;
declare const loadDevelopers: () => Promise<Developer[]>;
declare function fetchDevelopers(params: {
  start: number;
  count: number;
}): Promise<{ rows: Developer[]; total: number }>;

export function Height() {
  return (
    //#region grid-with-a-height
    <DataSource<Developer> primaryKey="id" data={data}>
      <InfiniteTable<Developer>
        columns={columns}
        domProps={{ style: { height: 500 } }}
      />
    </DataSource>
    //#endregion
  );
}

export function FillParent() {
  return (
    //#region grid-that-fills-its-parent
    <div style={{ height: '80vh', display: 'flex', flexDirection: 'column' }}>
      <DataSource<Developer> primaryKey="id" data={data}>
        <InfiniteTable<Developer>
          columns={columns}
          domProps={{ style: { flex: 1 } }}
        />
      </DataSource>
    </div>
    //#endregion
  );
}

export function CompositeKey() {
  return (
    //#region composite-primary-key
    <DataSource<Order>
      // an order number is only unique in its country
      primaryKey={(order) => `${order.country}-${order.orderNumber}`}
      data={orders}
    />
    //#endregion
  );
}

export function PropsInPlace() {
  return (
    //#region props-in-the-right-place
    <DataSource<Developer>
      primaryKey="id"
      data={data}
      defaultSortInfo={{ field: 'salary', dir: -1 }}
      defaultGroupBy={[{ field: 'country' }]}
    >
      <InfiniteTable<Developer> columns={columns} rowHeight={40} />
    </DataSource>
    //#endregion
  );
}

export function RemovedProps() {
  return (
    //#region removed-props
    <DataSource<Developer>
      primaryKey="id"
      data={loadDevelopers}
      // @ts-expect-error removed in version 10, so it is ignored
      sortMode="remote"
    />
    //#endregion
  );
}

export function ShouldReloadData() {
  return (
    //#region should-reload-data
    <DataSource<Developer>
      primaryKey="id"
      data={loadDevelopers}
      shouldReloadData={{ sortInfo: true }}
    />
    //#endregion
  );
}

export const lazyLoadWithoutTotalCount: DataSourceData<Developer> =
  //#region lazy-load-without-total-count
  // the DataSource has lazyLoad: { batchSize: 50 }
  async ({ lazyLoadStartIndex = 0, lazyLoadBatchSize = 50 }) => {
    const { rows } = await fetchDevelopers({
      start: lazyLoadStartIndex,
      count: lazyLoadBatchSize,
    });
    // the grid takes these 50 rows for all the rows there are
    return { data: rows };
  };
//#endregion

export const lazyLoadWithTotalCount: DataSourceData<Developer> =
  //#region lazy-load-with-total-count
  // the DataSource has lazyLoad: { batchSize: 50 }
  async ({ lazyLoadStartIndex = 0, lazyLoadBatchSize = 50 }) => {
    const { rows, total } = await fetchDevelopers({
      start: lazyLoadStartIndex,
      count: lazyLoadBatchSize,
    });
    return { data: rows, totalCount: total };
  };
//#endregion

export function UnknownFilterOperator() {
  //#region unknown-filter-operator
  const filterValue: DataSourcePropFilterValue<Developer> = [
    {
      field: 'firstName',
      // "string" has no "contains" operator: the filter is ignored
      filter: { type: 'string', operator: 'contains', value: 'Jo' },
    },
  ];
  //#endregion
  return (
    <DataSource<Developer>
      primaryKey="id"
      data={data}
      defaultFilterValue={filterValue}
    />
  );
}

export function KnownFilterOperator() {
  //#region known-filter-operator
  const filterValue: DataSourcePropFilterValue<Developer> = [
    {
      field: 'firstName',
      filter: { type: 'string', operator: 'includes', value: 'Jo' },
    },
    {
      field: 'salary',
      filter: { type: 'number', operator: 'gt', value: 50000 },
    },
  ];
  //#endregion
  return (
    <DataSource<Developer>
      primaryKey="id"
      data={data}
      defaultFilterValue={filterValue}
    />
  );
}

export function dont() {
  //#region dont-dont-use-a-new-reference-of-the-data-prop
  function App() {
    // this is a new reference on every render
    function data() {
      return Promise.resolve([]);
    }
    return <DataSource primaryKey="id" data={data}></DataSource>;
  }
  //#endregion
  return App;
}

export function doThis() {
  //#region do-use-the-same-reference-of-the-data
  // this is the same reference on every render
  function data() {
    return Promise.resolve([]);
  }
  function App() {
    const [dataFn, setDataFn] = useState(data);
    return (
      <DataSource
        primaryKey="id"
        data={dataFn} // or data={data}
        onSortInfoChange={() => {
          // you can update it if you want
          // but dont do it on every render
          setDataFn(data.bind(null));
        }}
      />
    );
  }
  //#endregion
  return App;
}

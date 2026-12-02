import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import { itemColumns, loadItems, type Item } from './errors.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportErrorsPage() {
  const apiRef = React.useRef<InfiniteTableApi<Item> | null>(null);
  const [mounted, setMounted] = React.useState(true);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'items' });
        }}
      >
        Export
      </button>
      <button data-name="toggle-grid" onClick={() => setMounted((m) => !m)}>
        Mount / unmount the grid
      </button>
      {mounted ? (
        <DataSource<Item> primaryKey="id" data={loadItems}>
          <InfiniteTable<Item>
            columns={itemColumns}
            domProps={exportDomProps}
            onReady={({ api }) => {
              apiRef.current = api;
            }}
          />
        </DataSource>
      ) : null}
    </>
  );
}

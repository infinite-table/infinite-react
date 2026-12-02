import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import { csvColumns, csvRows, type CsvRow } from './csv.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportCsvPage() {
  const apiRef = React.useRef<InfiniteTableApi<CsvRow> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToCsv(apiRef.current, { fileName: 'data' });
        }}
      >
        Export CSV
      </button>
      <DataSource<CsvRow> primaryKey="id" data={csvRows}>
        <InfiniteTable<CsvRow>
          columns={csvColumns}
          domProps={exportDomProps}
          onReady={({ api }) => {
            apiRef.current = api;
          }}
        />
      </DataSource>
    </>
  );
}

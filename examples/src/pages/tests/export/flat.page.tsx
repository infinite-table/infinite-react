import * as React from 'react';

import {
  DataSource,
  ExportCellValue,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import { flatColumns, flatRows, type FlatRow } from './flat.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportFlatPage() {
  const apiRef = React.useRef<InfiniteTableApi<FlatRow> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'flat-export' });
        }}
      >
        Export
      </button>
      <button
        data-name="export-raw"
        onClick={() => {
          exportToExcel(apiRef.current, {
            fileName: 'flat-export',
            cell(options) {
              return {
                ...options.cell,
                value: options.rawValue as ExportCellValue,
              };
            },
          });
        }}
      >
        Export raw
      </button>
      <DataSource<FlatRow> primaryKey="id" data={flatRows}>
        <InfiniteTable<FlatRow>
          columns={flatColumns}
          domProps={exportDomProps}
          onReady={({ api }) => {
            apiRef.current = api;
          }}
        />
      </DataSource>
    </>
  );
}

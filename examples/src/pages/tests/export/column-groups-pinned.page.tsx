import * as React from 'react';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import {
  columnPinning,
  people,
  pinnedColumnGroups,
  pinnedGroupColumns,
  type Person,
} from './column-groups-pinned.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportColumnGroupsPinnedPage() {
  const apiRef = React.useRef<InfiniteTableApi<Person> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'pinned-groups' });
        }}
      >
        Export
      </button>
      <DataSource<Person> primaryKey="id" data={people}>
        <InfiniteTable<Person>
          columns={pinnedGroupColumns}
          columnGroups={pinnedColumnGroups}
          defaultColumnPinning={columnPinning}
          columnDefaultWidth={100}
          domProps={exportDomProps}
          onReady={({ api }) => {
            apiRef.current = api;
          }}
        />
      </DataSource>
    </>
  );
}

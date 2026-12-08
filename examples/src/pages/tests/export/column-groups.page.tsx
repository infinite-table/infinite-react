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
  columnGroups,
  groupColumns,
  people,
  type Person,
} from './column-groups.data';
import { exportDomProps, exposeExportFunctions } from './exportPage';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportColumnGroupsPage() {
  const apiRef = React.useRef<InfiniteTableApi<Person> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'column-groups' });
        }}
      >
        Export
      </button>
      <DataSource<Person> primaryKey="id" data={people}>
        <InfiniteTable<Person>
          columns={groupColumns}
          columnGroups={columnGroups}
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

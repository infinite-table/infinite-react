import * as React from 'react';

import {
  TreeDataSource,
  TreeGrid,
  exportToCsv,
  exportToExcel,
  getExportData,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

import { exportDomProps, exposeExportFunctions } from './exportPage';
import {
  fileColumns,
  fileNodes,
  fileTreeExpandState,
  type FileNode,
} from './tree.data';

exposeExportFunctions({ exportToExcel, exportToCsv, getExportData });

export default function ExportTreePage() {
  const apiRef = React.useRef<InfiniteTableApi<FileNode> | null>(null);
  return (
    <>
      <button
        data-name="export"
        onClick={() => {
          exportToExcel(apiRef.current, { fileName: 'tree' });
        }}
      >
        Export
      </button>
      <TreeDataSource<FileNode>
        primaryKey="id"
        nodesKey="children"
        data={fileNodes}
        defaultTreeExpandState={fileTreeExpandState}
      >
        <TreeGrid<FileNode>
          columns={fileColumns}
          domProps={exportDomProps}
          onReady={({ api }) => {
            apiRef.current = api;
          }}
        />
      </TreeDataSource>
    </>
  );
}

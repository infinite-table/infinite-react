import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { generateSales, months, totalUnits, unitsSold } from './sales-data';
import type { Sale } from './sales-data';

const ROW_COUNT = 200_000;
const sales = generateSales(ROW_COUNT);

const columns: InfiniteTablePropColumns<Sale> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 90 },
  product: { field: 'product', header: 'Product', defaultWidth: 150 },
  region: { field: 'region', header: 'Region' },
  // a column per month, computed from the row
  ...Object.fromEntries(
    months.map((month, index) => [
      `month${index}`,
      {
        header: month,
        type: 'number',
        valueGetter: ({ data }: { data: Sale }) => unitsSold(data, index),
      },
    ]),
  ),
  total: {
    header: 'Total',
    type: 'number',
    valueGetter: ({ data }) => totalUnits(data),
  },
};

type Progress = { done: number; total: number };

const toolbarStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  padding: 10,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
};

const buttonStyle: React.CSSProperties = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  borderRadius: 4,
  color: 'inherit',
  background: 'transparent',
};

export default function ExcelExportProgressExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Sale> | null>(null);
  const [progress, setProgress] = React.useState<Progress | null>(null);
  const [status, setStatus] = React.useState('');
  const controllerRef = React.useRef<AbortController | null>(null);

  const exportFile = () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('');
    setProgress({ done: 0, total: ROW_COUNT });

    exportToExcel(api!, {
      fileName: 'sales',
      signal: controller.signal,
      // at the start, at most every 100 ms, and at the end. The object is
      // reused: copy what you keep
      onProgress: ({ done, total }) => setProgress({ done, total: total ?? 0 }),
    })
      .then(
        (blob) =>
          setStatus(`Exported sales.xlsx (${(blob.size / 1e6).toFixed(1)} MB)`),
        (error) =>
          setStatus(
            error.name === 'AbortError'
              ? 'Cancelled: nothing was downloaded'
              : `The export failed: ${error.message}`,
          ),
      )
      .finally(() => {
        controllerRef.current = null;
        setProgress(null);
      });
  };

  return (
    <>
      <div style={toolbarStyle}>
        <button
          style={buttonStyle}
          disabled={!api || !!progress}
          onClick={exportFile}
        >
          Export {ROW_COUNT.toLocaleString('en-US')} rows
        </button>
        <button
          style={buttonStyle}
          disabled={!progress}
          onClick={() => controllerRef.current?.abort()}
        >
          Cancel
        </button>
        {progress ? (
          <>
            <progress max={progress.total} value={progress.done} />
            <span>
              {progress.done.toLocaleString('en-US')} of{' '}
              {progress.total.toLocaleString('en-US')} rows
            </span>
          </>
        ) : (
          <span>{status}</span>
        )}
      </div>
      <DataSource<Sale> primaryKey="id" data={sales}>
        <InfiniteTable<Sale>
          debugId="excel-export-progress-example"
          columns={columns}
          columnDefaultWidth={90}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

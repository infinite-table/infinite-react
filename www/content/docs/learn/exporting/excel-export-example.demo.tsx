import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  canDesign: 'yes' | 'no';
  age: number;
  salary: number;
  // '1980-01-01'
  birthDate: string;
  // milliseconds since the epoch
  hireDate: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: {
    field: 'firstName',
    header: 'First Name',
    renderSelectionCheckBox: true,
    defaultWidth: 160,
  },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  stack: { field: 'stack', header: 'Stack' },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a function that returns text: the file gets the label, not 'yes' / 'no'
    valueFormat: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    // Intl options: the grid formats the numbers with them, and the file
    // gets the numbers, shown the same way
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
      locale: 'en-US',
    },
  },
  birthDate: {
    field: 'birthDate',
    header: 'Birth Date',
    // date strings: exported as dates, sorted as text
    dataType: 'date',
    sortType: 'string',
    defaultFilterable: false,
  },
  hireDate: {
    field: 'hireDate',
    header: 'Hire Date',
    type: 'date',
    defaultFilterable: false,
    // timestamps in a date column: shown, and exported, as dates
    valueFormat: { date: { dateStyle: 'medium' } },
  },
};

const defaultSortInfo = [{ field: 'salary' as const, dir: -1 as const }];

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

const describe = (fileName: string, blob: Blob) =>
  `Exported ${fileName} (${(blob.size / 1024).toFixed(1)} KB)`;

export default function ExcelExportExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [status, setStatus] = React.useState('');

  const run = (fileName: string, promise: Promise<Blob>) => {
    promise.then(
      (blob) => setStatus(describe(fileName, blob)),
      (error) => setStatus(`The export failed: ${error.message}`),
    );
  };

  return (
    <>
      <div style={toolbarStyle}>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() =>
            run(
              'developers.xlsx',
              exportToExcel(api!, { fileName: 'developers' }),
            )
          }
        >
          Export to Excel
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() =>
            run(
              'selected-developers.xlsx',
              exportToExcel(api!, {
                rows: 'selected',
                fileName: 'selected-developers',
              }),
            )
          }
        >
          Export selected rows
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() =>
            run('developers.csv', exportToCsv(api!, { fileName: 'developers' }))
          }
        >
          Export to CSV
        </button>
        <span>{status}</span>
      </div>
      <DataSource<Developer>
        primaryKey="id"
        data={dataSource}
        selectionMode="multi-row"
        defaultSortInfo={defaultSortInfo}
        defaultFilterValue={[]}
      >
        <InfiniteTable<Developer>
          debugId="excel-export-example"
          columns={columns}
          columnDefaultWidth={130}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

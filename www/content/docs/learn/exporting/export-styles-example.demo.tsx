import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  InfiniteTableApi,
  InfiniteTableColumn,
  InfiniteTablePropColumns,
  InfiniteTablePropRowStyle,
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
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  // a style object
  stack: { field: 'stack', header: 'Stack', style: { fontStyle: 'italic' } },
  // alignment
  canDesign: { field: 'canDesign', header: 'Can Design', align: 'center' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: {
    field: 'salary',
    header: 'Salary',
    type: 'number',
    // a header style object
    headerStyle: { color: '#1e9e64' },
    // a style function
    style: ({ value }) =>
      value >= 100_000 ? { color: '#1e9e64', fontWeight: 'bold' } : undefined,
  },
};

// the developers who can design are tinted: text and fill, so the
// colours read the same on any background
const rowStyle: InfiniteTablePropRowStyle<Developer> = ({ data }) =>
  data?.canDesign === 'yes'
    ? { backgroundColor: '#fff4d6', color: '#5c4400' }
    : undefined;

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

export default function ExportStylesExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [styles, setStyles] = React.useState(true);
  const [theme, setTheme] = React.useState(false);
  const [search, setSearch] = React.useState('');

  // the cells that match the search are highlighted on screen only
  const cellStyle = React.useMemo<InfiniteTableColumn<Developer>['style']>(
    () =>
      ({ value, inExport }) =>
        !inExport &&
        search &&
        String(value ?? '')
          .toLowerCase()
          .includes(search.toLowerCase())
          ? { backgroundColor: '#ffe066', color: '#000000' }
          : undefined,
    [search],
  );

  return (
    <>
      <div style={toolbarStyle}>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToExcel(api!, {
              styles,
              theme,
              fileName: 'styled-developers',
            }).catch(console.error);
          }}
        >
          Export to Excel
        </button>
        <label>
          <input
            type="checkbox"
            checked={styles}
            onChange={(event) => setStyles(event.target.checked)}
          />
          The grid's styles
        </label>
        <label>
          <input
            type="checkbox"
            checked={theme}
            onChange={(event) => setTheme(event.target.checked)}
          />
          The theme's look
        </label>
        <label>
          Highlight (on screen only):{' '}
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>
      <DataSource<Developer> primaryKey="id" data={dataSource}>
        <InfiniteTable<Developer>
          debugId="export-styles-example"
          columns={columns}
          rowStyle={rowStyle}
          cellStyle={cellStyle}
          columnDefaultWidth={120}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

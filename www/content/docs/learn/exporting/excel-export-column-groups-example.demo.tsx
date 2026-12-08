import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumnGroups,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  location: { header: 'Location' },
  work: { header: 'Work' },
  skills: { header: 'Skills', columnGroup: 'work' },
};

const columns: InfiniteTablePropColumns<Developer> = {
  id: { field: 'id', header: 'Id', type: 'number', defaultWidth: 80 },
  firstName: {
    field: 'firstName',
    header: 'First Name',
    columnGroup: 'person',
  },
  lastName: { field: 'lastName', header: 'Last Name', columnGroup: 'person' },
  country: { field: 'country', header: 'Country', columnGroup: 'location' },
  city: { field: 'city', header: 'City', columnGroup: 'location' },
  stack: { field: 'stack', header: 'Stack', columnGroup: 'skills' },
  preferredLanguage: {
    field: 'preferredLanguage',
    header: 'Language',
    columnGroup: 'skills',
  },
  canDesign: { field: 'canDesign', header: 'Can Design', columnGroup: 'work' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// the id column is frozen in the file too
const pinning = { id: 'start' } as const;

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

const previewCellStyle: React.CSSProperties = {
  border: '1px solid currentColor',
  padding: '2px 6px',
  textAlign: 'center',
};

const text = (cell: ExportHeaderCell) =>
  cell && cell.value != null ? String(cell.value) : '';

export default function ExcelExportColumnGroupsExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [leafOnly, setLeafOnly] = React.useState(false);
  const [headerRows, setHeaderRows] = React.useState<ExportHeaderCell[][]>([]);

  const headers = leafOnly ? 'leaf' : true;

  return (
    <>
      <div style={toolbarStyle}>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToExcel(api!, { headers, fileName: 'column-groups' }).catch(
              console.error,
            );
          }}
        >
          Export to Excel
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() =>
            setHeaderRows(getExportData(api!, { headers }).headerRows)
          }
        >
          Show the exported header
        </button>
        <label>
          <input
            type="checkbox"
            checked={leafOnly}
            onChange={(event) => setLeafOnly(event.target.checked)}
          />
          Leaf header row only
        </label>
      </div>
      {headerRows.length ? (
        <table
          style={{
            color: 'var(--infinite-cell-color)',
            borderCollapse: 'collapse',
            margin: '0 10px 10px',
            fontSize: 12,
          }}
        >
          <tbody>
            {headerRows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, columnIndex) =>
                  cell ? (
                    <td
                      key={columnIndex}
                      colSpan={cell.colSpan ?? 1}
                      style={previewCellStyle}
                    >
                      {text(cell)}
                    </td>
                  ) : null,
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <DataSource<Developer> primaryKey="id" data={dataSource}>
        <InfiniteTable<Developer>
          debugId="excel-export-column-groups-example"
          columns={columns}
          columnGroups={columnGroups}
          defaultColumnPinning={pinning}
          columnDefaultWidth={120}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

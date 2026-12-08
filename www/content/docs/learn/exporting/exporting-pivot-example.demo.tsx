import * as React from 'react';
import {
  DataSource,
  GroupRowsState,
  InfiniteTable,
  exportToExcel,
  getExportData,
} from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  ExcelExportOptions,
  ExportHeaderCell,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  stack: string;
  preferredLanguage: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'stack' },
  { field: 'preferredLanguage' },
];

// the frontend group starts collapsed - in the grid and in the file
const groupRowsState = new GroupRowsState({
  expandedRows: true,
  collapsedRows: [['frontend']],
});

const salary: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'salary',
  name: 'Salary',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
};
const averageAge: DataSourcePropAggregationReducers<Developer>[string] = {
  field: 'age',
  name: 'Average age',
  initialValue: 0,
  reducer: (sum: number, value: number) => sum + value,
  done: (sum: number, items: Developer[]) =>
    items.length ? sum / items.length : 0,
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  stack: { field: 'stack', header: 'Stack' },
  preferredLanguage: { field: 'preferredLanguage', header: 'Language' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

const groupColumn = { defaultWidth: 190 };

const exportOptions: ExcelExportOptions<Developer> = {
  fileName: 'salaries-pivot',
  labels: {
    // the header of the group column
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
  },
  // the pivot columns: a format for each aggregation
  numberFormat: (column) =>
    column.pivotAggregator?.id === 'age'
      ? '0.0'
      : column.pivotAggregator
      ? '#,##0'
      : undefined,
};

// the same pivot as a native PivotTable, with its rows on a second sheet
const pivotTableOptions: ExcelExportOptions<Developer> = {
  pivotTable: true,
  fileName: 'salaries-pivot-table',
  labels: {
    // the captions of the table
    rowLabels: 'Stack / Language',
    grandTotal: 'All developers',
    // the sheet with the rows
    dataSheet: 'Developers',
  },
  // a value field takes the format of the column it reads
  numberFormat: (column) =>
    column.id === 'salary' ? '#,##0' : column.id === 'age' ? '0.0' : undefined,
};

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

export default function ExportingPivotExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [byHobby, setByHobby] = React.useState(false);
  const [withAge, setWithAge] = React.useState(false);
  const [headerRows, setHeaderRows] = React.useState<ExportHeaderCell[][]>([]);

  const pivotBy = React.useMemo<DataSourcePivotBy<Developer>[]>(
    () =>
      byHobby
        ? [{ field: 'canDesign' }, { field: 'hobby' }]
        : [{ field: 'canDesign' }],
    [byHobby],
  );
  const reducers = React.useMemo(() => {
    const result: DataSourcePropAggregationReducers<Developer> = { salary };
    if (withAge) {
      result.age = averageAge;
    }
    return result;
  }, [withAge]);

  React.useEffect(() => setHeaderRows([]), [byHobby, withAge]);

  return (
    <>
      <div style={toolbarStyle}>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToExcel(api!, exportOptions).catch(console.error);
          }}
        >
          Export to Excel
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToExcel(api!, pivotTableOptions).catch(console.error);
          }}
        >
          Export as a PivotTable
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => setHeaderRows(getExportData(api!).headerRows)}
        >
          Show the exported header
        </button>
        <label>
          <input
            type="checkbox"
            checked={byHobby}
            onChange={(event) => setByHobby(event.target.checked)}
          />
          Pivot by hobby too
        </label>
        <label>
          <input
            type="checkbox"
            checked={withAge}
            onChange={(event) => setWithAge(event.target.checked)}
          />
          Add the average age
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
      <DataSource<Developer>
        primaryKey="id"
        data={dataSource}
        groupBy={groupBy}
        pivotBy={pivotBy}
        aggregationReducers={reducers}
        defaultGroupRowsState={groupRowsState}
      >
        {({ pivotColumns, pivotColumnGroups }) => (
          <InfiniteTable<Developer>
            debugId="exporting-pivot-example"
            columns={columns}
            pivotColumns={pivotColumns}
            pivotColumnGroups={pivotColumnGroups}
            groupRenderStrategy="single-column"
            groupColumn={groupColumn}
            pivotTotalColumnPosition="end"
            pivotGrandTotalColumnPosition="end"
            columnDefaultWidth={120}
            onReady={({ api }) => setApi(api)}
          />
        )}
      </DataSource>
    </>
  );
}

import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-react';
import type {
  CsvExportOptions,
  DataSourceData,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  age: number;
  salary: number;
};

const dataSource: DataSourceData<Developer> = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers100')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const groupBy: DataSourcePropGroupBy<Developer> = [
  { field: 'country' },
  { field: 'stack' },
];

const reducers: DataSourcePropAggregationReducers<Developer> = {
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (sum, value) => sum + value,
  },
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  age: { field: 'age', header: 'Age', type: 'number' },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

// a group row's label is its own key: write the whole path instead
const writeGroupPath: CsvExportOptions<Developer>['cell'] = ({
  cell,
  column,
  rowInfo,
}) =>
  rowInfo?.isGroupRow && column.groupByForColumn
    ? { ...cell, value: rowInfo.groupKeys.join(' / ') }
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

const preStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  margin: '0 10px 10px',
  padding: 8,
  maxHeight: 150,
  overflow: 'auto',
  fontSize: 12,
  border: '1px solid currentColor',
};

export default function CsvExportGroupPathExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [path, setPath] = React.useState(true);
  const [leavesOnly, setLeavesOnly] = React.useState(false);
  const [text, setText] = React.useState('');

  const options: CsvExportOptions<Developer> = {
    cell: path ? writeGroupPath : undefined,
    rows: leavesOnly ? (rowInfo) => !rowInfo.isGroupRow : 'visible',
  };

  return (
    <>
      <div style={toolbarStyle}>
        <label>
          <input
            type="checkbox"
            checked={path}
            onChange={(event) => setPath(event.target.checked)}
          />
          Write the group path
        </label>
        <label>
          <input
            type="checkbox"
            checked={leavesOnly}
            onChange={(event) => setLeavesOnly(event.target.checked)}
          />
          Leave out the group rows
        </label>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToCsv(api!, { ...options, fileName: 'developers' }).catch(
              console.error,
            );
          }}
        >
          Download CSV
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToCsv(api!, { ...options, download: false })
              .then((blob) => blob.text())
              .then(setText, console.error);
          }}
        >
          Show the CSV
        </button>
      </div>
      {text ? <pre style={preStyle}>{text}</pre> : null}
      <DataSource<Developer>
        primaryKey="id"
        data={dataSource}
        groupBy={groupBy}
        aggregationReducers={reducers}
      >
        <InfiniteTable<Developer>
          debugId="csv-export-group-path-example"
          columns={columns}
          groupRenderStrategy="single-column"
          columnDefaultWidth={130}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

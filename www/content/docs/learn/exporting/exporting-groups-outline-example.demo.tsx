import * as React from 'react';
import {
  DataSource,
  GroupRowsState,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type {
  DataSourceData,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupBy,
  ExcelExportOptions,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  stack: string;
  preferredLanguage: string;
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

const reducers: DataSourcePropAggregationReducers<Developer> = {
  // a sum: written as SUBTOTAL(9, …)
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (sum: number, value: number) => sum + value,
  },
  // an average: written as SUBTOTAL(1, …)
  age: {
    field: 'age',
    name: 'Average age',
    initialValue: 0,
    reducer: (sum: number, value: number) => sum + value,
    done: (sum: number, items: Developer[]) =>
      items.length ? sum / items.length : 0,
  },
  // how many countries: no Excel function counts distinct values, so the
  // file gets the grid's numbers, and a reducer-fixed warning
  country: {
    field: 'country',
    name: 'Countries',
    initialValue: 0,
    reducer: (count: number) => count,
    done: (_count: number, items: Developer[]) =>
      new Set(items.map((item) => item.country)).size,
  },
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  lastName: { field: 'lastName', header: 'Last Name' },
  country: { field: 'country', header: 'Country' },
  age: {
    field: 'age',
    header: 'Age',
    type: 'number',
    // one decimal for the group averages, on screen
    valueFormatter: ({ value, isGroupRow }) =>
      isGroupRow && typeof value === 'number' ? value.toFixed(1) : value,
  },
  salary: { field: 'salary', header: 'Salary', type: 'number' },
};

const groupColumn = { defaultWidth: 190 };

type OutlineChoice = 'grid' | 'top' | 'none';

function getExportOptions(
  outlineChoice: OutlineChoice,
  grandTotal: boolean,
): ExcelExportOptions<Developer> {
  return {
    fileName: 'developers-by-stack',
    outline:
      outlineChoice === 'none'
        ? // plain rows: no levels, no formulas, no Grand Total row
          false
        : outlineChoice === 'top'
        ? // the top groups open, the groups inside them closed
          (row) =>
            row.isGroupRow && row.groupNesting > 1 ? 'collapsed' : 'expanded'
        : // collapsed where the grid has them collapsed
          true,
    grandTotal,
    numberFormat: (column) => (column.id === 'salary' ? '#,##0' : undefined),
    // one decimal for the averages: on a SUBTOTAL cell the format
    // applies and the formula stays
    cell: ({ cell, column, isGroupRow, isGrandTotal }) =>
      column.id === 'age' && (isGroupRow || isGrandTotal)
        ? { ...cell, numberFormat: '0.0' }
        : undefined,
  };
}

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

const messagesStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  margin: '0 10px 10px',
  fontSize: 13,
};

export default function ExportingGroupsOutlineExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );
  const [outlineChoice, setOutlineChoice] =
    React.useState<OutlineChoice>('grid');
  const [grandTotal, setGrandTotal] = React.useState(true);
  const [messages, setMessages] = React.useState<string[]>([]);

  const exportFile = () => {
    const warnings: string[] = [];
    exportToExcel(api!, {
      ...getExportOptions(outlineChoice, grandTotal),
      onWarnings: (list) => list.forEach((w) => warnings.push(w.message)),
    }).then(
      () => setMessages(['Exported developers-by-stack.xlsx', ...warnings]),
      (error) => setMessages([`The export failed: ${error.message}`]),
    );
  };

  return (
    <>
      <div style={toolbarStyle}>
        <button style={buttonStyle} disabled={!api} onClick={exportFile}>
          Export to Excel
        </button>
        <label>
          Groups in the file:{' '}
          <select
            value={outlineChoice}
            onChange={(event) =>
              setOutlineChoice(event.target.value as OutlineChoice)
            }
          >
            <option value="grid">collapsed as in the grid</option>
            <option value="top">top groups open, the others closed</option>
            <option value="none">plain rows (outline: false)</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={grandTotal}
            onChange={(event) => setGrandTotal(event.target.checked)}
          />
          Grand Total row
        </label>
      </div>
      {messages.length ? (
        <ul style={messagesStyle}>
          {messages.map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      ) : null}
      <DataSource<Developer>
        primaryKey="id"
        data={dataSource}
        groupBy={groupBy}
        aggregationReducers={reducers}
        defaultGroupRowsState={groupRowsState}
      >
        <InfiniteTable<Developer>
          debugId="exporting-groups-outline-example"
          columns={columns}
          groupRenderStrategy="single-column"
          groupColumn={groupColumn}
          columnDefaultWidth={130}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

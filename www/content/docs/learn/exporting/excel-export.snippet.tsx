// Snippets shown on excel-export.page.md (and the export reference page), one
// `#region` per code block. Type-checked against the library source
// (`npm run tsc:content`). Only `getting-the-api` has Vue and Angular
// siblings: the other regions are the same code in every framework.

//#region getting-the-api
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
import type { InfiniteTableApi } from '@infinite-table/infinite-react';

function App() {
  const [api, setApi] = React.useState<InfiniteTableApi<Developer> | null>(
    null,
  );

  return (
    <>
      <button disabled={!api} onClick={() => exportToExcel(api!)}>
        Export to Excel
      </button>
      <DataSource<Developer> data={data} primaryKey="id">
        <InfiniteTable<Developer>
          columns={columns}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}
//#endregion

import * as React from 'react';
import {
  exportToCsv,
  getExportData,
  type DataSourceApi,
  type DataSourceDataParams,
  type ExcelIntlFormat,
  type ExcelSheet,
  type ExportError,
  type InfiniteTablePropColumns,
  type InfiniteTablePropColumnTypes,
  type InfiniteTablePropGetCellContextMenuItems,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  stack: string;
  salary: number;
  currency: string;
  hireDate: Date;
};

declare const data: Developer[];
declare const columns: InfiniteTablePropColumns<Developer>;
declare const api: InfiniteTableApi<Developer>;
// onReady gives it next to the grid api
declare const dataSourceApi: DataSourceApi<Developer>;
declare const fetchedRows: Developer[];
declare const ordersApi: InfiniteTableApi<Developer>;
declare const customersApi: InfiniteTableApi<Developer>;
declare function fetchAllRows(query: {
  sortInfo: DataSourceDataParams<Developer>['sortInfo'];
  filterValue: DataSourceDataParams<Developer>['filterValue'];
}): Promise<Developer[]>;
declare function uploadReport(blob: Blob): Promise<void>;
declare function showMessage(text: string): void;
declare function showProgress(done: number, total: number | undefined): void;
declare const stackLabels: Record<string, string>;

export { App };

export async function basicCalls() {
  //#region basic-calls
  await exportToExcel(api); // downloads export.xlsx
  const blob = await exportToExcel(api, { download: false }); // only the Blob
  await exportToCsv(api, { fileName: 'developers' }); // downloads developers.csv
  const exportData = getExportData(api); // header rows and typed cells, no file
  //#endregion
  return [blob, exportData];
}

export function rowsOption() {
  //#region rows-option
  // every row the data source holds, ignoring the filter
  exportToExcel(api, { rows: 'all' });
  // the selected rows that pass the filter
  exportToExcel(api, { rows: 'selected' });
  // leaf rows only: no group row is written
  exportToExcel(api, { rows: (rowInfo) => !rowInfo.isGroupRow });
  // your own rows (fetched from the server, for example), with the grid's columns
  exportToExcel(api, { rows: fetchedRows });
  //#endregion
}

export function everySelectedRow() {
  //#region every-selected-row
  // every selected row, also the ones the filter hides
  exportToExcel(api, {
    rows: dataSourceApi
      .getOriginalDataArray()
      .filter((developer) => api.rowSelectionApi.isRowSelected(developer.id)),
  });
  //#endregion
}

export function onlyWhatTheGridShows() {
  //#region only-what-the-grid-shows
  // only the rows on screen: nothing inside a collapsed group
  exportToExcel(api, {
    rows: (rowInfo) =>
      !rowInfo.dataSourceHasGrouping ||
      (rowInfo.isGroupRow
        ? !rowInfo.parents.some((parent) => parent.collapsed)
        : !rowInfo.collapsed),
  });
  //#endregion
}

export function columnsOption() {
  //#region columns-option
  // hidden columns too
  exportToExcel(api, { columns: 'all' });
  // these columns, in this order
  exportToExcel(api, { columns: ['firstName', 'lastName', 'salary'] });
  // and a column the grid doesn't have, defined for the export
  exportToExcel(api, {
    columns: [
      'firstName',
      'lastName',
      {
        id: 'fullName',
        header: 'Full name',
        valueGetter: ({ data }) => `${data.firstName} ${data.lastName}`,
      },
    ],
  });
  // the default columns, without one of them
  exportToExcel(api, {
    columns: (column, { exportedByDefault }) =>
      exportedByDefault && column.id !== 'email',
  });
  //#endregion
}

export function cellsOption() {
  //#region cells-option
  // the rows and columns that hold a selected cell
  exportToExcel(api, { cells: 'selected' });
  // every cell, but the salaries of the frontend developers only
  exportToExcel(api, {
    cells: (rowInfo, column) =>
      column.id !== 'salary' || rowInfo.data?.stack === 'frontend',
  });
  //#endregion
}

export function headersOption() {
  //#region headers-option
  // one header row, without the column groups
  exportToExcel(api, { headers: 'leaf' });
  // no header row at all
  exportToExcel(api, { headers: false });
  //#endregion
}

export function headerCallback() {
  //#region header-callback
  exportToExcel(api, {
    header: ({ cell, column, columnGroup }) => {
      if (column?.id === 'salary') {
        return { ...cell, value: 'Salary (USD)' };
      }
      if (columnGroup) {
        return { ...cell, value: String(cell.value ?? '').toUpperCase() };
      }
      // the default header cell
      return undefined;
    },
  });
  //#endregion
}

export function cellCallback() {
  //#region cell-callback
  exportToExcel(api, {
    cell: ({ cell, column }) => {
      if (column.id === 'email' && typeof cell.value === 'string') {
        // spread the default cell, change what you need
        return { ...cell, value: cell.value.replace(/^[^@]+/, '***') };
      }
      // the default cell (null writes an empty cell)
      return undefined;
    },
  });
  //#endregion
}

export function whatTheGridShows() {
  //#region what-the-grid-shows
  // the text the grid shows, wherever the column's valueFormat gives text
  exportToExcel(api, {
    cell: ({ cell, formattedValue }) =>
      typeof formattedValue === 'string'
        ? { ...cell, value: formattedValue }
        : undefined,
  });
  //#endregion
}

export function rawValues() {
  //#region raw-values
  // the raw value instead of the label of a valueFormat function
  // ('yes', not 'Yes')
  exportToExcel(api, {
    cell: ({ cell, column, rawValue }) =>
      typeof column.valueFormat === 'function' &&
      (typeof rawValue === 'string' || typeof rawValue === 'boolean')
        ? { ...cell, value: rawValue }
        : undefined,
  });
  //#endregion
}

export function forcingAType() {
  //#region forcing-a-type
  exportToExcel(api, {
    cell: ({ cell, column, rawValue }) => {
      if (rawValue == null || rawValue === '') {
        return undefined;
      }
      if (column.id === 'zipCode') {
        // text: keeps the leading zeros
        return { ...cell, value: String(rawValue) };
      }
      if (column.id === 'price') {
        // a number, from a string in the data
        return { ...cell, value: Number(rawValue) };
      }
      if (column.id === 'active') {
        // TRUE / FALSE, from 'Y' / 'N'
        return { ...cell, value: rawValue === 'Y' };
      }
      return undefined;
    },
  });
  //#endregion
}

export function formulasAndLinks() {
  //#region formulas-and-links
  exportToExcel(api, {
    cell: ({ cell, column, getRef }) => {
      if (column.id === 'monthlySalary') {
        // =D2/12 on row 2: getRef gives the address of another column's
        // cell in this row. cell.value stays as the stored result
        return { ...cell, formula: `${getRef('salary')}/12` };
      }
      if (column.id === 'email' && typeof cell.value === 'string') {
        // a hyperlink: the cell keeps its text
        return { ...cell, link: `mailto:${cell.value}` };
      }
      return undefined;
    },
  });
  //#endregion
}

export function internalLink() {
  //#region internal-link
  exportToExcel(
    {
      sheets: [
        {
          name: 'Summary',
          rows: [
            // '#' and a cell address: a link to a place in the workbook
            [{ value: 'See the orders', link: "#'Orders'!A1" }],
          ],
        },
        { ...getExportData(ordersApi), name: 'Orders' },
      ],
    },
    { fileName: 'report' },
  );
  //#endregion
}

export function progressAndCancel() {
  //#region progress
  const controller = new AbortController();
  // a Cancel button calls controller.abort()

  exportToExcel(api, {
    signal: controller.signal,
    // at the start, at most every 100 ms while the rows are written, and at
    // the end. The object is reused: copy what you keep
    onProgress: ({ done, total }) => {
      showProgress(done, total);
    },
  }).catch((error) => {
    if (error.name !== 'AbortError') {
      console.error(error);
    }
  });
  //#endregion
}

export function numberFormatOption() {
  //#region number-format
  const formats: Record<string, string | ExcelIntlFormat> = {
    // Excel format codes
    salary: '"$"#,##0',
    bonusRate: '0.0%',
    hireDate: 'yyyy-mm-dd',
    // the options you pass to Intl.NumberFormat
    price: { number: { style: 'currency', currency: 'EUR' } },
    // the options you pass to Intl.DateTimeFormat
    lastLogin: { date: { dateStyle: 'medium', timeStyle: 'short' } },
  };

  exportToExcel(api, { numberFormat: (column) => formats[column.id] });
  //#endregion
}

export function columnExportProps() {
  //#region column-export-props
  const columns: InfiniteTablePropColumns<Developer> = {
    salary: {
      field: 'salary',
      type: 'number',
      // what the grid shows: whole dollars
      valueFormat: {
        number: {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 0,
        },
      },
      // in the file: still a number, shown with the cents
      exportNumberFormat: '"$"#,##0.00',
      // negative amounts in red
      exportStyle: ({ cell }) =>
        typeof cell.value === 'number' && cell.value < 0
          ? { color: '#C00000' }
          : undefined,
    },
    stack: {
      field: 'stack',
      valueFormat: ({ value }) => stackLabels[value] ?? value,
      // the code in the file, not the label
      exportValueFormat: false,
    },
    email: {
      field: 'email',
      // a link in Excel, the plain address in CSV
      exportValueFormat: ({ cell, rawValue, format }) =>
        format === 'excel' && typeof rawValue === 'string'
          ? { ...cell, link: `mailto:${rawValue}` }
          : undefined,
    },
  };
  //#endregion
  return columns;
}

export function columnTypesExportProps() {
  //#region column-types-export-props
  const columnTypes: InfiniteTablePropColumnTypes<Developer> = {
    // every column of this type is exported as currency, right-aligned
    currency: {
      dataType: 'number',
      exportNumberFormat: { number: { style: 'currency', currency: 'USD' } },
      exportStyle: { textAlign: 'right' },
    },
  };

  const columns: InfiniteTablePropColumns<Developer> = {
    salary: { field: 'salary', type: 'currency' },
  };
  //#endregion
  return { columnTypes, columns };
}

export function numberFormatPerCell() {
  //#region number-format-per-cell
  // a format for some cells of a column
  exportToExcel(api, {
    cell: ({ cell, column, rowInfo }) =>
      column.id === 'salary' && rowInfo?.data?.currency === 'EUR'
        ? {
            ...cell,
            numberFormat: { number: { style: 'currency', currency: 'EUR' } },
          }
        : undefined,
  });
  //#endregion
}

export async function flushFirst() {
  //#region flush
  dataSourceApi.updateData({ id: 3, salary: 120_000 });

  // getExportData is synchronous: wait for the grid to apply the update
  await dataSourceApi.flush();
  const exportData = getExportData(api);
  //#endregion
  return exportData;
}

export function fileNameWithTimestamp() {
  //#region file-name-timestamp
  // local time, yyyyMMdd_HHmmss
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(
    d.getHours(),
  )}${p(d.getMinutes())}${p(d.getSeconds())}`;

  exportToExcel(api, { fileName: `developers_${stamp}` }); // developers_20261201_143000.xlsx
  //#endregion
}

export function sheetNameOption() {
  //#region sheet-name
  exportToExcel(api, { sheetName: 'Developers' });
  //#endregion
}

export async function fetchAllThenExport() {
  // set by onDataParamsChange
  let latestParams = {} as DataSourceDataParams<Developer>;
  //#region fetch-all
  // the latest query the grid sent, kept from onDataParamsChange:
  // (params) => { latestParams = params; }

  // every row of that query: the same sort and filter, no paging or grouping
  const rows = await fetchAllRows({
    sortInfo: latestParams.sortInfo,
    filterValue: latestParams.filterValue,
  });
  // the grid's columns, getters and formats shape the rows
  await exportToExcel(api, { rows, fileName: 'all-developers' });
  //#endregion
}

export function timedExport() {
  //#region timed-export
  // every hour: build the file and deliver it yourself, no download
  setInterval(() => {
    exportToExcel(api, { download: false })
      .then(uploadReport)
      .catch(console.error);
  }, 60 * 60 * 1000);
  //#endregion
}

export async function saveBlobYourself() {
  //#region save-blob
  // what the export does with download: true
  function saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 40_000);
  }

  const blob = await exportToExcel(api, { download: false });
  saveBlob(blob, 'developers.xlsx');
  //#endregion
}

export async function sheetsInput() {
  //#region sheets-input
  // a sheet you build yourself
  const summary: ExcelSheet = {
    name: 'Summary',
    columns: [
      { id: 'metric', header: 'Metric', width: 200 },
      { id: 'value', header: 'Value' },
    ],
    rows: [
      ['Developers', 100],
      ['Average salary', 87_250],
      ['Exported on', new Date()],
    ],
  };

  // two grids and the summary, in one workbook
  await exportToExcel(
    {
      sheets: [
        { ...getExportData(ordersApi), name: 'Orders' },
        { ...getExportData(customersApi), name: 'Customers' },
        summary,
      ],
    },
    { fileName: 'report' },
  );
  //#endregion
}

export function contextMenu() {
  //#region context-menu
  const getCellContextMenuItems: InfiniteTablePropGetCellContextMenuItems<
    Developer
  > = (_cell, { api }) => [
    // ...your own items
    {
      key: 'export-excel',
      label: 'Export to Excel',
      hideMenuOnAction: true,
      onAction: () => {
        exportToExcel(api).catch(console.error);
      },
    },
    {
      key: 'export-csv',
      label: 'Export to CSV',
      hideMenuOnAction: true,
      onAction: () => {
        exportToCsv(api).catch(console.error);
      },
    },
  ];
  //#endregion
  return getCellContextMenuItems;
}

export function csvOnlyMenu() {
  //#region csv-only-menu
  // imports exportToCsv only: the app ships no Excel code
  const getCellContextMenuItems: InfiniteTablePropGetCellContextMenuItems<
    Developer
  > = (_cell, { api }) => [
    {
      key: 'export-csv',
      label: 'Export to CSV',
      hideMenuOnAction: true,
      onAction: () => {
        exportToCsv(api).catch(console.error);
      },
    },
  ];
  //#endregion
  return getCellContextMenuItems;
}

export function clipboard() {
  //#region clipboard
  // in a click handler: the promise goes into the ClipboardItem, so the
  // click still counts as the user gesture the clipboard needs
  navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': exportToCsv(api, {
        cells: 'selected',
        separator: '\t',
        headers: false,
        // pasted text is data, not a file: keep it as it is
        escapeFormulas: false,
        download: false,
      }).then(
        // text() drops the byte order mark the CSV Blob starts with
        async (blob) => new Blob([await blob.text()], { type: 'text/plain' }),
      ),
    }),
  ]);
  //#endregion
}

export function abortAnExport() {
  //#region abort
  const controller = new AbortController();

  exportToExcel(api, { signal: controller.signal }).catch((error) => {
    if (error.name !== 'AbortError') {
      console.error(error);
    }
  });

  // later, from a Cancel button
  controller.abort();
  //#endregion
}

export function warnings() {
  //#region warnings
  exportToExcel(api, {
    // called once, with every warning, when there is at least one
    onWarnings: (warnings) => {
      for (const warning of warnings) {
        showMessage(warning.message);
      }
    },
  });
  //#endregion
}

export async function errors() {
  //#region errors
  try {
    await exportToExcel(api);
  } catch (error) {
    if ((error as ExportError).code === 'EXPORT001') {
      showMessage('Too many rows for one sheet: filter the grid first.');
    } else {
      throw error;
    }
  }
  //#endregion
}

/**
 * A consumer of the export functions, type-checked against each built package
 * (React, Vue, Angular): `@infinite-table/export-under-test` is mapped to the
 * package's index.d.ts by check-export-types.cjs. It calls the three
 * functions in both forms with the options shipped so far, and holds the docs
 * recipes, so a type change that breaks them fails the build.
 */
import {
  exportToCsv,
  exportToExcel,
  getExportData,
} from '@infinite-table/export-under-test';
import type {
  CsvExportOptions,
  ExcelExportOptions,
  ExcelSheet,
  ExportCell,
  ExportData,
  ExportHeaderParams,
  ExportWarning,
  InfiniteTableApi,
  InfiniteTableComputedColumnGroup,
} from '@infinite-table/export-under-test';

type Person = { id: number; name: string; salary: number; status: string };

declare const api: InfiniteTableApi<Person>;
declare const matches: (p: Person) => boolean;

export async function gridForms() {
  const blob: Blob = await exportToExcel(api);
  await exportToExcel(api, { download: false });
  await exportToExcel<Person>(api, {
    rows: 'visible',
    columns: 'visible',
    headers: 'leaf',
    fileName: 'report',
    sheetName: 'People',
    columnWidth: (column) => (column.id === 'name' ? 200 : undefined),
    numberFormat: (column) =>
      column.id === 'salary'
        ? '#,##0.00'
        : column.computedDataType === 'date'
        ? { date: { year: 'numeric', month: '2-digit', day: '2-digit' } }
        : undefined,
    signal: new AbortController().signal,
    onWarnings: (warnings: ExportWarning[]) => warnings.map((w) => w.code),
    cell: ({ cell, formattedValue, column, ref, getRef, isGrandTotal }) => {
      if (isGrandTotal) {
        return undefined;
      }
      if (column.id === 'status' && typeof formattedValue === 'string') {
        return { ...cell, value: formattedValue };
      }
      return ref && getRef('salary') ? cell : undefined;
    },
    header: ({
      cell,
      column,
      columnGroup,
      depth,
      colSpan,
    }: ExportHeaderParams<Person>) => {
      const group: InfiniteTableComputedColumnGroup | undefined = columnGroup;
      if (group) {
        return {
          value: `${group.id} ${group.columns.length} ${depth} ${colSpan}`,
        };
      }
      return column ? cell : null;
    },
  });

  await exportToCsv(api);
  const text: string = await (
    await exportToCsv(api, { download: false })
  ).text();
  await exportToCsv<Person>(api, {
    separator: ';',
    decimalSeparator: ',',
    escapeFormulas: false,
    rows: [{ id: 1, name: 'a', salary: 1, status: 'x' }],
    columns: ['name', 'salary'],
    cells: 'selected',
  });

  const data: ExportData = getExportData(api, { headers: false });
  const json = JSON.stringify(
    Array.from(data.rows, (row) =>
      Object.fromEntries(
        data.columns.map((c, i) => [c.id, row.cells[i].rawValue]),
      ),
    ),
  );
  return [blob, text, json];
}

export async function sheetForms() {
  const sheet: ExcelSheet = {
    name: 'Report',
    columns: [
      { id: 'a', header: 'A', width: 120, numberFormat: '0.00' },
      { id: 'b', header: 'B' },
    ],
    headerRows: [
      [{ value: 'Group', colSpan: 2 }, null],
      [{ value: 'A' }, { value: 'B' }],
    ],
    rows: [
      [1, 'x'],
      [
        { value: 2, numberFormat: { number: { style: 'percent' } } },
        { value: null },
      ],
      {
        kind: 'row',
        level: 0,
        cells: [{ value: new Date() }, { value: true }],
      },
    ],
    merges: ['A10:B10'],
    freeze: { columns: 1 },
    autoFilter: false,
  };
  await exportToExcel(
    { sheets: [sheet] },
    { fileName: 'book', download: false },
  );
  await exportToExcel({ sheets: [getExportData(api)] });
  await exportToCsv({ sheet }, { separator: '\t', download: false });
  await exportToCsv({ sheet: getExportData(api) });
}

// the recipes of the docs
export const recipes: ExcelExportOptions<Person>[] = [
  { rows: (r) => !r.isGroupRow && r.rowSelected === true && matches(r.data) },
  { rows: (r) => !r.isGroupRow },
  {
    rows: (r) =>
      r.isTreeNode
        ? r.parentNodes.every((p) => p.nodeExpanded)
        : !r.dataSourceHasGrouping ||
          (r.isGroupRow ? !r.parents.some((p) => p.collapsed) : !r.collapsed),
  },
  {
    columns: (c, { exportedByDefault }) =>
      exportedByDefault && c.id !== 'actions',
  },
  { cells: 'selected' },
  { cells: (_rowInfo, _column, { selected }) => selected },
  {
    cell: ({ cell, formattedValue }): ExportCell | undefined =>
      typeof formattedValue === 'string'
        ? { ...cell, value: formattedValue }
        : undefined,
  },
  {
    cell: ({ cell, column, rowInfo }) =>
      rowInfo?.isGroupRow && column.groupByForColumn
        ? { ...cell, value: rowInfo.groupKeys.join(' / ') }
        : undefined,
  },
];

// groups, totals and pivots
export const pivotRecipe: ExcelExportOptions<Person> = {
  outline: (row) => (row.isGroupRow ? 'collapsed' : 'expanded'),
  aggregations: { salary: 'sum', other: false },
  grandTotal: true,
  pivotTable: true,
  labels: {
    grandTotal: 'Total',
    rowLabels: 'Teams',
    columnLabels: 'Countries',
    dataSheet: 'Rows',
  },
  styles: true,
  theme: true,
};

export const csvRecipe: CsvExportOptions<Person> = {
  cells: 'selected',
  separator: '\t',
  headers: false,
  escapeFormulas: false,
  download: false,
};

export function clipboardRecipe() {
  return navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': exportToCsv(api, csvRecipe).then(
        async (blob) => new Blob([await blob.text()], { type: 'text/plain' }),
      ),
    }),
  ]);
}

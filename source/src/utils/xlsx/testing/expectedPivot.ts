// What an app must show for a native PivotTable once it has built it: the
// `pivots` entry of a fixture's expected.json. The LibreOffice and Google
// Sheets checks read it (source/test/xlsx-check).

import type { XlsxPivotFunction, XlsxPivotTable } from '../types';
import { child, children, type ReadWorkbook } from './readXlsx';

export type ExpectedPivotValue = {
  /**
   * The row keys, outermost first. Shorter than the row fields for a
   * subtotal; [] for the Grand Total row.
   */
  rows: (string | number | boolean)[];
  /**
   * The same for the column fields; [] for the Grand Total column.
   */
  columns: (string | number | boolean)[];
  /**
   * The index of the data field.
   */
  data: number;
  value: number;
};

export type ExpectedPivot = {
  /**
   * The sheet the table is on, and the sheet it reads.
   */
  sheet: string;
  source: string;
  rowFields: string[];
  columnFields: string[];
  dataFields: { name: string; field: string; function: XlsxPivotFunction }[];
  layout: 'compact' | 'outline';
  grandTotalRow: boolean;
  grandTotalColumn: boolean;
  columnSubtotals: boolean;
  /**
   * The fields whose items the file lists, by field name: the items in the
   * file's order, and the collapsed ones. Absent when no field has any (the
   * app then builds, orders and expands them all itself).
   */
  items?: Record<
    string,
    { order: (string | number)[]; collapsed: (string | number)[] }
  >;
  /**
   * Every cell the table can show: each prefix of the row keys with each
   * prefix of the column keys, for each data field.
   */
  values: ExpectedPivotValue[];
};

type Stats = {
  sum: number;
  numbers: number;
  nonBlank: number;
  min: number;
  max: number;
};

function evaluate(fn: XlsxPivotFunction, stats: Stats): number {
  switch (fn) {
    case 'sum':
      return stats.sum;
    case 'count':
      return stats.nonBlank;
    case 'countNums':
      return stats.numbers;
    case 'average':
      return stats.sum / stats.numbers;
    case 'min':
      return stats.numbers ? stats.min : 0;
    case 'max':
      return stats.numbers ? stats.max : 0;
  }
}

/**
 * Computes the expected values from the source rows (arrays of cell values,
 * without the header row), on its own, so the spec doesn't trust the writer.
 */
export function expectedPivot(
  pivot: XlsxPivotTable,
  sheetName: string,
  sourceName: string,
  fieldNames: string[],
  rows: unknown[][],
): ExpectedPivot {
  const cells = new Map<
    string,
    { rows: any[]; columns: any[]; stats: Stats[] }
  >();
  for (const row of rows) {
    const rowKeys = pivot.rowFields.map((index) => row[index]);
    const columnKeys = pivot.columnFields.map((index) => row[index]);
    for (let r = 0; r <= rowKeys.length; r++) {
      for (let c = 0; c <= columnKeys.length; c++) {
        const rowPath = rowKeys.slice(0, r);
        const columnPath = columnKeys.slice(0, c);
        const key = JSON.stringify([rowPath, columnPath]);
        let cell = cells.get(key);
        if (!cell) {
          cell = {
            rows: rowPath,
            columns: columnPath,
            stats: pivot.dataFields.map(() => ({
              sum: 0,
              numbers: 0,
              nonBlank: 0,
              min: Infinity,
              max: -Infinity,
            })),
          };
          cells.set(key, cell);
        }
        pivot.dataFields.forEach((field, i) => {
          const value = row[field.field];
          const stats = cell!.stats[i];
          if (value === null || value === undefined || value === '') {
            return;
          }
          stats.nonBlank++;
          if (typeof value === 'number') {
            stats.numbers++;
            stats.sum += value;
            stats.min = Math.min(stats.min, value);
            stats.max = Math.max(stats.max, value);
          }
        });
      }
    }
  }
  const values: ExpectedPivotValue[] = [];
  cells.forEach((cell) => {
    pivot.dataFields.forEach((field, i) => {
      values.push({
        rows: cell.rows,
        columns: cell.columns,
        data: i,
        value: evaluate(field.function, cell.stats[i]),
      });
    });
  });
  return {
    sheet: sheetName,
    source: sourceName,
    rowFields: pivot.rowFields.map((index) => fieldNames[index]),
    columnFields: pivot.columnFields.map((index) => fieldNames[index]),
    dataFields: pivot.dataFields.map((field) => ({
      name: field.name,
      field: fieldNames[field.field],
      function: field.function,
    })),
    layout: pivot.layout,
    grandTotalRow: pivot.grandTotalRow !== false,
    grandTotalColumn: pivot.grandTotalColumn !== false,
    columnSubtotals: pivot.columnSubtotals !== false,
    ...(pivot.fieldItems && pivot.fieldItems.length
      ? {
          items: Object.fromEntries(
            pivot.fieldItems.map((entry) => [
              fieldNames[entry.field],
              {
                order: entry.items.map((item) => item.value),
                collapsed: entry.items
                  .filter((item) => item.collapsed)
                  .map((item) => item.value),
              },
            ]),
          ),
        }
      : null),
    values,
  };
}

/**
 * The PivotTable of a written workbook, read from its parts: everything of
 * ExpectedPivot but the values. Undefined when the workbook has none.
 */
export function describePivot(
  book: ReadWorkbook,
): Omit<ExpectedPivot, 'values'> | undefined {
  const table = book.xml['xl/pivotTables/pivotTable1.xml'];
  const cache = book.xml['xl/pivotCache/pivotCacheDefinition1.xml'];
  if (!table || !cache) {
    return undefined;
  }
  const relsName = Object.keys(book.parts).find(
    (name) =>
      name.startsWith('xl/worksheets/_rels/') &&
      book.parts[name].includes('pivotTables/pivotTable1.xml'),
  );
  const sheetIndex = relsName
    ? Number(/sheet(\d+)\.xml\.rels$/.exec(relsName)![1]) - 1
    : 0;
  const fieldNames = children(child(cache, 'cacheFields'), 'cacheField').map(
    (field) => field.attrs.name,
  );
  const pivotFields = children(child(table, 'pivotFields'), 'pivotField');
  const indexes = (parent: string) =>
    children(child(table, parent), 'field')
      .map((field) => Number(field.attrs.x))
      .filter((index) => index >= 0);
  const columnFields = indexes('colFields');
  // the fields with real items: the cache lists their values, and the
  // table's items point into that list
  const cacheFields = children(child(cache, 'cacheFields'), 'cacheField');
  const items: NonNullable<ExpectedPivot['items']> = {};
  cacheFields.forEach((cacheField, index) => {
    const shared = child(cacheField, 'sharedItems');
    const values = (shared ? shared.children : []).map((node) =>
      node.name === 'n' ? Number(node.attrs.v) : node.attrs.v,
    );
    if (!values.length) {
      return;
    }
    const fieldItems = children(child(pivotFields[index], 'items'), 'item');
    items[fieldNames[index]] = {
      order: fieldItems
        .filter((item) => item.attrs.x !== undefined)
        .map((item) => values[Number(item.attrs.x)]),
      collapsed: fieldItems
        .filter((item) => item.attrs.x !== undefined && item.attrs.sd === '0')
        .map((item) => values[Number(item.attrs.x)]),
    };
  });
  return {
    ...(Object.keys(items).length ? { items } : null),
    sheet: book.sheets[sheetIndex].name,
    source: child(child(cache, 'cacheSource'), 'worksheetSource')!.attrs.sheet,
    rowFields: indexes('rowFields').map((index) => fieldNames[index]),
    columnFields: columnFields.map((index) => fieldNames[index]),
    dataFields: children(child(table, 'dataFields'), 'dataField').map(
      (field) => ({
        name: field.attrs.name,
        field: fieldNames[Number(field.attrs.fld)],
        function: (field.attrs.subtotal || 'sum') as XlsxPivotFunction,
      }),
    ),
    layout: table.attrs.compact === '0' ? 'outline' : 'compact',
    grandTotalRow: table.attrs.rowGrandTotals !== '0',
    grandTotalColumn: table.attrs.colGrandTotals !== '0',
    columnSubtotals: !columnFields.some(
      (index) => pivotFields[index].attrs.defaultSubtotal === '0',
    ),
  };
}

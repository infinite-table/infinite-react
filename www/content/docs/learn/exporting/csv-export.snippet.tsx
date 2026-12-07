// Snippets shown on csv-export.page.md, one `#region` per code block.
// Type-checked against the library source (`npm run tsc:content`). Every
// region is the same code in React, Vue and Angular (the fences are marked
// `neutral` in the page).
import {
  exportToCsv,
  type ExcelSheet,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
  hireDate: Date;
};

declare const api: InfiniteTableApi<Developer>;

export async function basics() {
  //#region basics
  await exportToCsv(api); // downloads export.csv
  await exportToCsv(api, { fileName: 'developers' }); // developers.csv
  const blob = await exportToCsv(api, { download: false }); // only the Blob
  //#endregion
  return blob;
}

export function fixedFormat() {
  //#region fixed-format
  // the same file in every browser, for programs that read it
  exportToCsv(api, { separator: ',', decimalSeparator: '.' });
  //#endregion
}

export function semicolonFormat() {
  //#region semicolon-format
  // the file Excel reads in locales with a decimal comma, from any browser
  exportToCsv(api, { separator: ';', decimalSeparator: ',' });
  //#endregion
}

export async function asText() {
  //#region as-text
  const blob = await exportToCsv(api, { download: false });
  const text = await blob.text(); // the CSV text, without the byte order mark
  //#endregion
  return text;
}

export function noFormulaEscaping() {
  //#region no-formula-escaping
  // text that starts with =, +, - or @ is written as it is
  exportToCsv(api, { escapeFormulas: false });
  //#endregion
}

export function whatTheGridShows() {
  //#region what-the-grid-shows
  // the grid's text in text columns; numbers and dates stay raw
  exportToCsv(api, {
    cell: ({ cell, column, formattedValue }) =>
      column.computedDataType === 'string' && typeof formattedValue === 'string'
        ? { ...cell, value: formattedValue }
        : undefined,
  });
  //#endregion
}

export function groupPath() {
  //#region group-path
  // the group's full path as its label: 'Germany / backend'
  exportToCsv(api, {
    cell: ({ cell, column, rowInfo }) =>
      rowInfo?.isGroupRow && column.groupByForColumn
        ? { ...cell, value: rowInfo.groupKeys.join(' / ') }
        : undefined,
  });
  //#endregion
}

export function leafRowsOnly() {
  //#region leaf-rows-only
  // no group rows: one line per data row
  exportToCsv(api, { rows: (rowInfo) => !rowInfo.isGroupRow });
  //#endregion
}

export function leafHeaders() {
  //#region leaf-headers
  // each column's own header text, never a group path
  exportToCsv(api, { headers: 'leaf' });
  //#endregion
}

export function readingDates() {
  //#region reading-dates
  // a date read back from the file
  const text = '2026-01-15';

  new Date(text); // midnight UTC: January 14 in the Americas

  const [year, month, day] = text.split('-').map(Number);
  new Date(year, month - 1, day); // midnight local time: January 15
  //#endregion
}

export async function sheetInput() {
  //#region sheet-input
  const sheet: ExcelSheet = {
    columns: [
      { id: 'name', header: 'Name' },
      { id: 'score', header: 'Score' },
    ],
    rows: [
      ['Ada', 9.5],
      ['Linus', 8.25],
    ],
  };

  await exportToCsv({ sheet }, { fileName: 'scores' });
  //#endregion
}

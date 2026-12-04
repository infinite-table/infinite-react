// Spec-side helpers of the export tests (they run in Node, not in the page):
// reading downloads and Blobs from the page, and parsing .xlsx files with the
// test-only reader of the library.
import * as fs from 'fs';
import * as path from 'path';

import { test, type Page } from '@playwright/test';

import {
  checkInvariants,
  readXlsx,
  type ReadSheet,
  type ReadWorkbook,
} from '@src/utils/xlsx/testing/readXlsx';
import { saveFixture } from '@src/utils/xlsx/testing/saveFixture';

export type { ReadSheet, ReadWorkbook };

/**
 * Parses an .xlsx file and fails on any broken invariant (counts, style and
 * string indexes, row and cell order).
 */
export function readBook(bytes: Uint8Array): ReadWorkbook {
  const book = readXlsx(bytes);
  const problems = checkInvariants(book);
  if (problems.length) {
    throw new Error('Broken xlsx invariants: ' + problems.join('; '));
  }
  return book;
}

/**
 * Saves a file a test exported as a fixture, when EXPORT_FIXTURES_DIR is set
 * (nothing happens otherwise): `<dir>/<fixture>/<fixture>.xlsx`, the
 * `expected.json` the file checks compare it with, and `page.png`, the page
 * as it is at that moment. The fixture is `page-<name>` in the React project
 * and `page-<name>-<project>` in the others. `extra` adds keys to
 * expected.json (`pivots`, for a native PivotTable).
 */
export async function saveExportFixture(
  page: Page,
  name: string,
  bytes: Uint8Array,
  extra?: Record<string, unknown>,
) {
  const dir = process.env.EXPORT_FIXTURES_DIR;
  if (!dir) {
    return;
  }
  const project = test.info().project.name;
  const fixture = `page-${name}${project === 'react' ? '' : `-${project}`}`;
  saveFixture(fixture, bytes, undefined, extra);
  await page.screenshot({ path: path.join(dir, fixture, 'page.png') });
}

/**
 * Runs `trigger` (a click on the page's Export button) and returns the file
 * the browser downloaded.
 */
export async function readDownload(
  page: Page,
  trigger: () => Promise<unknown>,
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    trigger(),
  ]);
  const filePath = await download.path();
  return {
    fileName: download.suggestedFilename(),
    bytes: new Uint8Array(fs.readFileSync(filePath!)),
  };
}

/**
 * `exportToExcel(api, { ...options, download: false })` in the page, with
 * serializable options only.
 */
export async function exportExcel(
  page: Page,
  options: Record<string, unknown> = {},
): Promise<ReadWorkbook> {
  const bytes: number[] = await page.evaluate(async (options) => {
    const x = (window as any).__EXPORT__;
    const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
      ...options,
      download: false,
    });
    return x.bytes(blob);
  }, options);
  return readBook(new Uint8Array(bytes));
}

/**
 * `exportToCsv(api, { ...options, download: false })` in the page: the text
 * from `blob.text()` and the first bytes of the Blob.
 */
export async function exportCsv(
  page: Page,
  options: Record<string, unknown> = {},
): Promise<{ text: string; head: number[] }> {
  return page.evaluate(async (options) => {
    const x = (window as any).__EXPORT__;
    const blob: Blob = await x.exportToCsv((window as any).INFINITE_GRID_API, {
      ...options,
      download: false,
    });
    const bytes: number[] = await x.bytes(blob);
    return { text: await blob.text(), head: bytes.slice(0, 3) };
  }, options);
}

/**
 * `getExportData(api, options)` in the page, rows read out, with every Date
 * written as `{ date: 'YYYY-MM-DD HH:mm' }` in local time, so the result
 * doesn't depend on the time zone.
 */
export async function getExportDataInPage(
  page: Page,
  options: Record<string, unknown> = {},
) {
  return page.evaluate((options) => {
    const x = (window as any).__EXPORT__;
    const data = x.getExportData((window as any).INFINITE_GRID_API, options);
    const pad = (n: number) => String(n).padStart(2, '0');
    const plain = (value: unknown): unknown =>
      value instanceof Date
        ? {
            date: `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(
              value.getDate(),
            )} ${pad(value.getHours())}:${pad(value.getMinutes())}`,
          }
        : value;
    return {
      columns: data.columns,
      headerRows: data.headerRows,
      freeze: data.freeze,
      rows: Array.from(data.rows as Iterable<any>).map((row) => ({
        ...row,
        cells: row.cells.map((cell: any) => ({
          ...cell,
          value: plain(cell.value),
          rawValue: plain(cell.rawValue),
        })),
      })),
    };
  }, options);
}

export type GroupCellRecord = {
  /**
   * `[columnGroup.id, ...columnGroup.columns].join(',')`.
   */
  id: string;
  depth: number;
  colSpan: number;
  text: unknown;
};

/**
 * `exportToExcel(api, { ...options, download: false })` with a `header`
 * callback that records every group cell it is called for (and changes
 * nothing).
 */
export async function exportExcelWithGroupCells(
  page: Page,
  options: Record<string, unknown> = {},
): Promise<{
  book: ReadWorkbook;
  bytes: Uint8Array;
  groupCells: GroupCellRecord[];
}> {
  const { bytes, groupCells } = await page.evaluate(async (options) => {
    const x = (window as any).__EXPORT__;
    const groupCells: any[] = [];
    const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
      ...options,
      download: false,
      header: (params: any) => {
        if (params.columnGroup) {
          groupCells.push({
            id: [params.columnGroup.id, ...params.columnGroup.columns].join(
              ',',
            ),
            depth: params.depth,
            colSpan: params.colSpan,
            text: params.cell.value,
          });
        }
        return undefined;
      },
    });
    return { bytes: await x.bytes(blob), groupCells };
  }, options);
  const fileBytes = new Uint8Array(bytes);
  return { book: readBook(fileBytes), bytes: fileBytes, groupCells };
}

/**
 * The column groups as the grid's header shows them, read from the DOM: the
 * `data-group-id` of every group cell, and the merges the cells stand for,
 * from where they are (the header row from their top, the columns from the
 * header cells under them).
 */
export async function readHeaderGroupsFromDom(page: Page) {
  const { groups, columnIds } = await page.evaluate(() => {
    const shown = (el: Element) =>
      !el.closest('.InfiniteDetachedCell') &&
      el.getBoundingClientRect().width > 0;
    const columns = Array.from(
      document.querySelectorAll('.InfiniteHeaderCell[data-column-id]'),
    )
      .filter(shown)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          id: el.getAttribute('data-column-id')!,
          center: rect.left + rect.width / 2,
        };
      })
      .sort((a, b) => a.center - b.center);
    const groups = Array.from(document.querySelectorAll('[data-group-id]'))
      .filter(shown)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        const covered = columns
          .map((c, index) => ({ ...c, index }))
          .filter((c) => c.center > rect.left && c.center < rect.right)
          .map((c) => c.index);
        return {
          id: el.getAttribute('data-group-id')!,
          top: Math.round(rect.top),
          first: Math.min(...covered),
          last: Math.max(...covered),
        };
      });
    return { groups, columnIds: columns.map((c) => c.id) };
  });
  const tops = Array.from(new Set(groups.map((g) => g.top))).sort(
    (a, b) => a - b,
  );
  const cells = groups.map((g) => ({
    id: g.id,
    row: tops.indexOf(g.top) + 1,
    first: g.first,
    last: g.last,
  }));
  return {
    columnIds,
    ids: cells.map((c) => c.id).sort(),
    groupRowCount: tops.length,
    merges: cells
      .filter((c) => c.last > c.first)
      .map(
        (c) =>
          `${columnLetter(c.first)}${c.row}:${columnLetter(c.last)}${c.row}`,
      )
      .sort(),
  };
}

/**
 * Counts the downloads the export starts in the page, through the object
 * URLs it creates for them (`window.__objectUrls`).
 */
export async function countObjectUrls(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    if (w.__objectUrls !== undefined) {
      return;
    }
    w.__objectUrls = 0;
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      w.__objectUrls++;
      return create(obj);
    };
  });
}

export async function getObjectUrlCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as any).__objectUrls);
}

/**
 * Excel's column width for a width in pixels (Calibri 11, 7 px per digit),
 * truncated to 1/256 of a character.
 */
export function columnWidthFromPixels(px: number) {
  return Math.trunc((px / 7) * 256) / 256;
}

/**
 * The Excel serial number of a local calendar day.
 */
export function excelDateSerial(year: number, month: number, day: number) {
  return (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;
}

/**
 * The column letters of a 0-based index: 0 → A, 26 → AA.
 */
export function columnLetter(index: number) {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * The values of a sheet row, from column A to the last given column.
 */
export function rowValues(sheet: ReadSheet, row: number, columnCount: number) {
  const values: (string | number | boolean | null)[] = [];
  for (let c = 0; c < columnCount; c++) {
    const cell = sheet.cells[columnLetter(c) + row];
    values.push(cell ? cell.value : null);
  }
  return values;
}

/**
 * The number of rows in a sheet's cell map (the highest row number).
 */
export function lastRow(sheet: ReadSheet) {
  return Math.max(0, ...Object.keys(sheet.rows).map(Number));
}

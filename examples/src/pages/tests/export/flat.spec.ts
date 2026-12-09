import { test, expect } from '@testing';

import {
  columnWidthFromPixels,
  countObjectUrls,
  excelDateSerial,
  exportExcel,
  getExportDataInPage,
  getObjectUrlCount,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
  type ReadSheet,
} from './exportSpecUtils';

const COLUMN_IDS = ['id', 'name', 'salary', 'startDate', 'active', 'status'];
const HEADERS = ['Id', 'Name', 'Salary', 'Start date', 'Active', 'Status'];

function checkSheet(sheet: ReadSheet) {
  expect(rowValues(sheet, 1, 6)).toEqual(HEADERS);
  expect(rowValues(sheet, 2, 6)).toEqual([
    1,
    'Ana',
    // the formatter of a number column only changes what the grid shows
    1500.5,
    excelDateSerial(2024, 3, 15),
    true,
    // the formatter's text for a string value
    'Active',
  ]);
  expect(rowValues(sheet, 3, 6)).toEqual([
    2,
    'Bob',
    -20,
    excelDateSerial(2023, 12, 1),
    false,
    'Blocked',
  ]);
  expect(rowValues(sheet, 4, 6)).toEqual([
    3,
    '00123',
    0,
    excelDateSerial(2025, 1, 31),
    true,
    'Active',
  ]);
  expect(sheet.cells.A2.type).toBe('number');
  expect(sheet.cells.B4.type).toBe('text');
  expect(sheet.cells.C3.type).toBe('number');
  expect(['D2', 'D3', 'D4'].map((ref) => sheet.cells[ref].type)).toEqual([
    'date',
    'date',
    'date',
  ]);
  expect(sheet.cells.E2.type).toBe('boolean');
  expect(sheet.cells.F3.type).toBe('text');
  expect(sheet.cells.A1.style.font.bold).toBe(true);

  // filter buttons on the header row, the header row frozen
  expect(sheet.autoFilter).toBe('A1:F4');
  expect(sheet.pane).toMatchObject({ ySplit: '1', state: 'frozen' });
  expect(sheet.pane!.xSplit).toBeUndefined();
}

test.describe('Export: flat grid', () => {
  test('the downloaded file has typed cells, the on-screen widths and an AutoFilter', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('flat-export.xlsx');
    await saveExportFixture(page, 'flat', bytes);

    const book = readBook(bytes);
    expect(book.sheets.map((s) => s.name)).toEqual(['Sheet1']);
    const sheet = book.sheets[0];
    checkSheet(sheet);

    const widths = await page.evaluate((ids) => {
      return ids.map(
        (id) =>
          document
            .querySelector(`.InfiniteHeaderCell[data-column-id="${id}"]`)!
            .getBoundingClientRect().width,
      );
    }, COLUMN_IDS);
    expect(widths).toEqual([70, 140, 120, 130, 90, 110]);
    expect(
      sheet.cols.map((col) => [
        Number(col.min),
        Number(col.max),
        Number(col.width),
      ]),
    ).toEqual(widths.map((px, i) => [i + 1, i + 1, columnWidthFromPixels(px)]));
  });

  test('a cell callback that returns the raw values exports them instead of the formatted ones', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export-raw"]'),
    );
    expect(fileName).toBe('flat-export.xlsx');
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 6)).toEqual(HEADERS);
    // the dates are the strings of the data, and the status its code, not
    // the formatter's text; the other values are the same as without the
    // callback
    expect([2, 3, 4].map((row) => rowValues(sheet, row, 6))).toEqual([
      [1, 'Ana', 1500.5, '2024-03-15', true, 'a'],
      [2, 'Bob', -20, '2023-12-01', false, 'b'],
      [3, '00123', 0, '2025-01-31', true, 'a'],
    ]);
    expect(
      ['A2', 'B4', 'C3', 'D2', 'E2', 'F3'].map((ref) => sheet.cells[ref].type),
    ).toEqual(['number', 'text', 'number', 'text', 'boolean', 'text']);
    // the rest of the file doesn't change
    expect(sheet.autoFilter).toBe('A1:F4');
    expect(sheet.pane).toMatchObject({ ySplit: '1', state: 'frozen' });
  });

  test('with theme.element, the colours of cell styles resolve under that element', async ({
    page,
  }) => {
    await page.waitForInfinite();

    // one variable, red under the grid and blue under a separate element
    const files: number[][] = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      const grid = document.querySelector('.Infinite') as HTMLElement;
      grid.style.setProperty('--export-spec-color', 'rgb(255, 0, 0)');
      const element = document.createElement('div');
      element.style.setProperty('--export-spec-color', 'rgb(0, 0, 255)');
      document.body.appendChild(element);
      const run = async (theme: unknown) =>
        x.bytes(
          await x.exportToExcel(api, {
            download: false,
            columns: ['name'],
            theme,
            cell: (params: any) => ({
              ...params.cell,
              style: { color: 'var(--export-spec-color)' },
            }),
          }),
        );
      try {
        return [await run(undefined), await run(true), await run({ element })];
      } finally {
        element.remove();
        grid.style.removeProperty('--export-spec-color');
      }
    });
    const colors = files.map(
      (bytes) =>
        readBook(new Uint8Array(bytes)).sheets[0].cells.A2.style.font.color,
    );
    expect(colors).toEqual(['FFFF0000', 'FFFF0000', 'FF0000FF']);
  });

  test('a column definition in the columns list adds a column the grid does not have', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const data = await getExportDataInPage(page, {
      columns: [
        'name',
        { id: 'label', field: 'name', header: 'Label', defaultWidth: 150 },
        { id: 'name', field: 'status', header: 'Not used' },
      ],
    });
    expect(data.columns.map((c: any) => [c.id, c.header])).toEqual([
      ['name', 'Name'],
      ['label', 'Label'],
    ]);
    expect(data.columns[1].width).toBe(150);
    expect(data.rows.map((r: any) => r.cells.map((c: any) => c.value))).toEqual(
      [
        ['Ana', 'Ana'],
        ['Bob', 'Bob'],
        ['00123', '00123'],
      ],
    );
  });

  test('download: false returns the same file and downloads nothing', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await countObjectUrls(page);

    let downloads = 0;
    page.on('download', () => downloads++);

    const book = await exportExcel(page);
    checkSheet(book.sheets[0]);
    expect(await getObjectUrlCount(page)).toBe(0);

    // a real download after it: it is the only one the browser saw
    const downloaded = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(await getObjectUrlCount(page)).toBe(1);
    expect(downloads).toBe(1);
    expect(readBook(downloaded.bytes).sheets[0].xml).toBe(book.sheets[0].xml);
  });

  test('getExportData gives typed cells (the same in React, Vue and Angular)', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const data = await getExportDataInPage(page);
    expect(data.columns).toEqual([
      { id: 'id', header: 'Id', width: 70 },
      { id: 'name', header: 'Name', width: 140 },
      { id: 'salary', header: 'Salary', width: 120 },
      { id: 'startDate', header: 'Start date', width: 130 },
      { id: 'active', header: 'Active', width: 90 },
      { id: 'status', header: 'Status', width: 110 },
    ]);
    expect(data.headerRows).toEqual([HEADERS.map((value) => ({ value }))]);
    expect(data.freeze).toEqual({ rows: 1, columns: 0 });

    const cell = (value: unknown, rawValue: unknown = value) => ({
      value,
      rawValue,
    });
    expect(data.rows).toEqual([
      {
        kind: 'row',
        level: 0,
        id: 1,
        cells: [
          cell(1),
          cell('Ana'),
          cell(1500.5),
          cell({ date: '2024-03-15 00:00' }, '2024-03-15'),
          cell(true),
          cell('Active', 'a'),
        ],
      },
      {
        kind: 'row',
        level: 0,
        id: 2,
        cells: [
          cell(2),
          cell('Bob'),
          cell(-20),
          cell({ date: '2023-12-01 00:00' }, '2023-12-01'),
          cell(false),
          cell('Blocked', 'b'),
        ],
      },
      {
        kind: 'row',
        level: 0,
        id: 3,
        cells: [
          cell(3),
          cell('00123'),
          cell(0),
          cell({ date: '2025-01-31 00:00' }, '2025-01-31'),
          cell(true),
          cell('Active', 'a'),
        ],
      },
    ]);
  });
});

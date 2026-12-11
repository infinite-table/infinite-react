import { test, expect } from '@testing';
import { describePivot } from '@src/utils/xlsx/testing/expectedPivot';

import {
  columnLetter,
  exportExcelWithGroupCells,
  getExportDataInPage,
  lastRow,
  readBook,
  readDownload,
  readHeaderGroupsFromDom,
  rowValues,
} from './exportSpecUtils';
import { orders } from './pivot.data';

test.describe('Export: client-side pivot', () => {
  test('the pivot header is merged like the grid header, the values are the grid cells, and a Grand Total row is added', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    const dom = await readHeaderGroupsFromDom(page);
    expect(dom.columnIds).toEqual([
      'group-by-region',
      'amount:2023',
      'units:2023',
      'amount:2024',
      'units:2024',
    ]);

    const { book, groupCells } = await exportExcelWithGroupCells(page);
    const sheet = book.sheets[0];

    // the pivot header: one merged cell per year over its two reducers
    expect([...sheet.merges].sort()).toEqual(dom.merges);
    expect(dom.merges).toEqual(['B1:C1', 'D1:E1']);
    expect(groupCells.map((g) => g.id).sort()).toEqual(dom.ids);
    expect(rowValues(sheet, 1, 5)).toEqual([null, '2023', null, '2024', null]);
    expect(rowValues(sheet, 2, 5)).toEqual([
      'Group by region',
      'Amount',
      'Units',
      'Amount',
      'Units',
    ]);
    expect(sheet.pane).toMatchObject({ ySplit: '2' });

    // the exported columns are the grid's, in the same order
    const data = await getExportDataInPage(page);
    const ids = data.columns.map((c: { id: string }) => c.id);
    expect(ids).toEqual(dom.columnIds);

    // every body cell equals what the grid shows
    const rowCount = 2;
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      for (let c = 0; c < ids.length; c++) {
        const text = await rowModel.getTextForCell({ rowIndex, colId: ids[c] });
        const cell = sheet.cells[columnLetter(c) + (rowIndex + 3)];
        expect(cell.value, `${ids[c]} of row ${rowIndex}`).toBe(
          c === 0 ? text : Number(text),
        );
      }
    }
    expect(rowValues(sheet, 3, 1)).toEqual(['North']);
    expect(rowValues(sheet, 4, 1)).toEqual(['South']);

    // the Grand Total row: the totals of each year, from the data
    const total = (year: number, field: 'amount' | 'units') =>
      orders
        .filter((o) => o.year === year)
        .reduce((acc, o) => acc + o[field], 0);
    expect(rowValues(sheet, 5, 5)).toEqual([
      'Grand Total',
      total(2023, 'amount'),
      total(2023, 'units'),
      total(2024, 'amount'),
      total(2024, 'units'),
    ]);
    expect(sheet.cells.A5.style.font.bold).toBe(true);
    expect(sheet.cells.B5.style.font.bold).toBe(true);
    expect(sheet.rows[6]).toBeUndefined();
  });

  test('pivotTable: true writes a native PivotTable over a Data sheet of the leaf rows', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { bytes, warnings } = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const warnings: { code: string }[] = [];
      const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
        pivotTable: true,
        download: false,
        labels: { dataSheet: 'Orders' },
        onWarnings: (list: { code: string }[]) => warnings.push(...list),
      });
      return { bytes: await x.bytes(blob), warnings };
    });
    expect(warnings).toEqual([]);
    const book = readBook(new Uint8Array(bytes));

    // the table's sheet has no cells; the app that opens the file builds it
    expect(book.sheets.map((sheet) => sheet.name)).toEqual([
      'Sheet1',
      'Orders',
    ]);
    expect(Object.keys(book.sheets[0].cells)).toEqual([]);

    // the Data sheet: the group and pivot keys, then the grid's own columns
    const data = book.sheets[1];
    expect(rowValues(data, 1, 7)).toEqual([
      'Region',
      'Year',
      'Id',
      'Region (2)',
      'Year (2)',
      'Amount',
      'Units',
    ]);
    orders.forEach((order, index) => {
      expect(rowValues(data, index + 2, 7), `order ${order.id}`).toEqual([
        order.region,
        order.year,
        order.id,
        order.region,
        order.year,
        order.amount,
        order.units,
      ]);
    });
    expect(lastRow(data)).toBe(orders.length + 1);

    // groupBy → rows, pivotBy → columns, the two sums → data fields
    expect(describePivot(book)).toEqual({
      sheet: 'Sheet1',
      source: 'Orders',
      rowFields: ['Region'],
      columnFields: ['Year'],
      dataFields: [
        { name: 'Sum of Amount', field: 'Amount', function: 'sum' },
        { name: 'Sum of Units', field: 'Units', function: 'sum' },
      ],
      // the grid's default group strategy is multi-column: a column per
      // row field, which is Excel's outline form
      layout: 'outline',
      grandTotalRow: true,
      grandTotalColumn: false,
      columnSubtotals: true,
    });
    const cache = book.parts['xl/pivotCache/pivotCacheDefinition1.xml'];
    expect(cache).toContain('refreshOnLoad="1"');
    expect(cache).toContain('<worksheetSource ref="A1:G7" sheet="Orders"/>');
  });

  test('pivotTable: true with a rows function writes the fixed layout and says so', async ({
    page,
  }) => {
    await page.waitForInfinite();
    const { bytes, codes } = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const codes: string[] = [];
      const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
        pivotTable: true,
        download: false,
        rows: () => true,
        onWarnings: (list: { code: string }[]) =>
          codes.push(...list.map((warning) => warning.code)),
      });
      return { bytes: await x.bytes(blob), codes };
    });
    expect(codes).toEqual(['pivot-fallback']);
    const book = readBook(new Uint8Array(bytes));
    expect(describePivot(book)).toBeUndefined();
    expect(book.sheets.length).toBe(1);
    expect(rowValues(book.sheets[0], 3, 5)).toEqual([
      'North',
      100,
      1,
      100.5,
      5,
    ]);
  });

  test('the Export button downloads the pivot', async ({ page }) => {
    await page.waitForInfinite();
    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('pivot.xlsx');
    const sheet = readBook(bytes).sheets[0];
    expect([...sheet.merges].sort()).toEqual(['B1:C1', 'D1:E1']);
    expect(rowValues(sheet, 3, 5)).toEqual(['North', 100, 1, 100.5, 5]);
    expect(rowValues(sheet, 4, 5)).toEqual(['South', 30, 9, 300, 6]);
    expect(rowValues(sheet, 5, 5)).toEqual(['Grand Total', 130, 10, 400.5, 11]);
  });
});

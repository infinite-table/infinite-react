import { test, expect } from '@testing';

import {
  columnLetter,
  exportExcelWithGroupCells,
  getExportDataInPage,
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

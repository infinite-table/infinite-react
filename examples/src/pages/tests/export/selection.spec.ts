import { test, expect, type Page } from '@testing';

import { readBook, readDownload, rowValues } from './exportSpecUtils';

async function waitForBothGrids(page: Page) {
  await page.waitForFunction(() => {
    const apis = (window as any).__GRID_APIS__;
    return !!(apis && apis.cells && apis.rows);
  });
}

const cellIn = (page: Page, grid: string, rowIndex: number, colId: string) =>
  page.locator(
    `[data-name="${grid}"] .InfiniteColumnCell[data-row-index="${rowIndex}"][data-column-id="${colId}"]`,
  );

const isCellSelected = (page: Page, rowId: number, colId: string) =>
  page.evaluate(
    ({ rowId, colId }) =>
      (window as any).__GRID_APIS__.cells.cellSelectionApi.isCellSelected({
        rowId,
        colId,
      }),
    { rowId, colId },
  );

test.describe('Export: selection', () => {
  test("cells: 'selected' keeps only the rows and columns of two separately selected cells", async ({
    page,
  }) => {
    await page.waitForInfinite();
    await waitForBothGrids(page);

    // Bob's name, then Dan's salary with the multi-select modifier
    await cellIn(page, 'cell-grid', 1, 'name').click();
    await cellIn(page, 'cell-grid', 3, 'salary').click({
      modifiers: ['ControlOrMeta'],
    });
    await expect.poll(() => isCellSelected(page, 2, 'name')).toBe(true);
    await expect.poll(() => isCellSelected(page, 4, 'salary')).toBe(true);
    expect(await isCellSelected(page, 2, 'salary')).toBe(false);
    expect(await isCellSelected(page, 4, 'name')).toBe(false);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('selected-cells.xlsx');
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 3)).toEqual(['Name', 'Salary', null]);
    // the cells of the kept rows and columns that aren't selected are empty
    expect(rowValues(sheet, 2, 3)).toEqual(['Bob', null, null]);
    expect(rowValues(sheet, 3, 3)).toEqual([null, 4000, null]);
    expect(sheet.rows[4]).toBeUndefined();
    // two columns (of the same width: one <col> run)
    expect(sheet.cols.map((c) => [c.min, c.max])).toEqual([['1', '2']]);

    // getExportData: the same rows, with no starting value for the cells
    // left out
    const data = await page.evaluate(() => {
      const x = (window as any).__EXPORT__;
      const result = x.getExportData((window as any).__GRID_APIS__.cells, {
        cells: 'selected',
      });
      return {
        columns: result.columns.map((c: any) => c.id),
        rows: Array.from(result.rows as Iterable<any>).map((row) => ({
          id: row.id,
          cells: row.cells.map((cell: any) => [
            cell.value,
            cell.rawValue === undefined ? 'undefined' : cell.rawValue,
          ]),
        })),
      };
    });
    expect(data).toEqual({
      columns: ['name', 'salary'],
      rows: [
        {
          id: 2,
          cells: [
            ['Bob', 'Bob'],
            [null, 'undefined'],
          ],
        },
        {
          id: 4,
          cells: [
            [null, 'undefined'],
            [4000, 4000],
          ],
        },
      ],
    });
  });

  test("rows: 'selected' exports the selected rows of a row-selection grid", async ({
    page,
  }) => {
    await page.waitForInfinite();
    await waitForBothGrids(page);

    const selectedRows = () =>
      page.evaluate(() => {
        const api = (window as any).__GRID_APIS__.rows;
        return [1, 2, 3, 4, 5].filter((id) =>
          api.rowSelectionApi.isRowSelected(id),
        );
      });
    const selectRow = (id: number) =>
      page.evaluate((id) => {
        (window as any).__GRID_APIS__.rows.rowSelectionApi.selectRow(id);
      }, id);

    // one at a time: each call reads the selection the grid has committed
    await selectRow(3);
    await expect.poll(selectedRows).toEqual([3]);
    await selectRow(5);
    await expect.poll(selectedRows).toEqual([3, 5]);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export-rows"]'),
    );
    expect(fileName).toBe('selected-rows.xlsx');
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 5)).toEqual([
      'Id',
      'Name',
      'City',
      'Salary',
      'Age',
    ]);
    expect(rowValues(sheet, 2, 5)).toEqual([3, 'Cid', 'Lyon', 3000, 50]);
    expect(rowValues(sheet, 3, 5)).toEqual([5, 'Eve', 'Oslo', 5000, 70]);
    expect(sheet.rows[4]).toBeUndefined();
    expect(sheet.autoFilter).toBe('A1:E3');
  });
});

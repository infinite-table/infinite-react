import { test, expect } from '@testing';

import {
  exportExcel,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
  type ReadSheet,
} from './exportSpecUtils';

const level = (sheet: ReadSheet, row: number) =>
  Number(sheet.rows[row]?.outlineLevel ?? 0);

/**
 * What SUBTOTAL(9, C<first>:C<last>) gives in Excel: the sum of the cells in
 * the range that aren't SUBTOTAL formulas themselves.
 */
function evaluateSubtotal(sheet: ReadSheet, formula: string) {
  const match = /^SUBTOTAL\(9,([A-Z]+)(\d+):\1(\d+)\)$/.exec(formula);
  expect(match, formula).not.toBeNull();
  const [, column, first, last] = match!;
  let sum = 0;
  for (let r = Number(first); r <= Number(last); r++) {
    const cell = sheet.cells[column + r];
    if (
      cell &&
      !(cell.f || '').startsWith('SUBTOTAL') &&
      cell.type === 'number'
    ) {
      sum += cell.value as number;
    }
  }
  return { first: Number(first), last: Number(last), sum };
}

test.describe('Export: grouped grid', () => {
  test('group rows become an outline with SUBTOTAL formulas and a Grand Total row', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('grouped.xlsx');
    await saveExportFixture(page, 'grouped', bytes);
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 3)).toEqual(['Group', 'Name', 'Amount']);
    expect(
      Array.from({ length: 13 }, (_, i) => rowValues(sheet, i + 2, 2)),
    ).toEqual([
      ['Europe', null],
      ['Romania', null],
      [null, 'Ana'],
      [null, 'Dan'],
      ['UK', null],
      [null, 'Eve'],
      ['Asia', null],
      ['Japan', null],
      [null, 'Ken'],
      [null, 'Yui'],
      ['India', null],
      [null, 'Raj'],
      ['Grand Total', null],
    ]);

    // outline levels, and `Asia` collapsed with everything under it hidden
    expect(Array.from({ length: 14 }, (_, i) => level(sheet, i + 1))).toEqual([
      0, 0, 1, 2, 2, 1, 2, 0, 1, 2, 2, 1, 2, 0,
    ]);
    // a collapsed group is its hidden rows: no row carries a "collapsed"
    // marker (apps disagree on which group it belongs to)
    const collapsedRows = Object.values(sheet.rows)
      .filter((row) => row.collapsed === '1')
      .map((row) => Number(row.r));
    expect(collapsedRows).toEqual([]);
    const hiddenRows = Object.values(sheet.rows)
      .filter((row) => row.hidden === '1')
      .map((row) => Number(row.r));
    expect(hiddenRows).toEqual([9, 10, 11, 12, 13]);
    expect(sheet.outlinePr).toMatchObject({ summaryBelow: '0' });
    expect(sheet.sheetFormatPr.outlineLevelRow).toBe('2');
    // an outline: no AutoFilter
    expect(sheet.autoFilter).toBeNull();

    // every group row: a SUBTOTAL over exactly its descendants, whose cached
    // value is what Excel computes
    const groupRows = [2, 3, 6, 8, 9, 12];
    for (const r of groupRows) {
      const cell = sheet.cells['C' + r];
      const { first, last, sum } = evaluateSubtotal(sheet, cell.f!);
      expect(first).toBe(r + 1);
      let end = r + 1;
      while (end + 1 <= 13 && level(sheet, end + 1) > level(sheet, r)) {
        end++;
      }
      expect(last).toBe(end);
      expect(cell.value).toBeCloseTo(sum, 9);
      expect(cell.style.font.bold).toBe(true);
      expect(sheet.cells['A' + r].style.font.bold).toBe(true);
    }
    // leaf rows: plain values, not bold
    for (const r of [4, 5, 7, 10, 11, 13]) {
      expect(sheet.cells['C' + r].f).toBeUndefined();
      expect(sheet.cells['C' + r].style.font.bold).toBe(false);
    }

    // the cached values are the grid's: the group rows on screen...
    const onScreen: [number, number][] = [
      [0, 2],
      [1, 3],
      [4, 6],
      [6, 8],
    ];
    for (const [rowIndex, sheetRow] of onScreen) {
      const text = await rowModel.getTextForCell({ rowIndex, colId: 'amount' });
      expect(sheet.cells['C' + sheetRow].value).toBe(Number(text));
    }
    // ...and the groups inside the collapsed one, once it is expanded
    await rowModel.toggleGroupRow(6);
    await expect
      .poll(() => rowModel.getTextForCell({ rowIndex: 7, colId: 'group-by' }))
      .toBe('Japan');
    expect(
      Number(await rowModel.getTextForCell({ rowIndex: 7, colId: 'amount' })),
    ).toBe(sheet.cells.C9.value);
    expect(
      Number(await rowModel.getTextForCell({ rowIndex: 10, colId: 'amount' })),
    ).toBe(sheet.cells.C12.value);

    // the Grand Total row: a SUBTOTAL over all the rows, bold
    expect(sheet.cells.A14.style.font.bold).toBe(true);
    expect(sheet.cells.C14.f).toBe('SUBTOTAL(9,C2:C13)');
    expect(sheet.cells.C14.value).toBe(280.75);
    expect(sheet.cells.C14.style.font.bold).toBe(true);

    // the group labels are indented by their nesting
    expect(sheet.cells.A2.style.alignment.indent).toBeUndefined();
    expect(sheet.cells.A3.style.alignment.indent).toBe('1');
    expect(sheet.cells.A12.style.alignment.indent).toBe('1');
  });

  test('once the collapsed group is expanded, nothing is hidden', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    await rowModel.toggleGroupRow(6);
    await expect
      .poll(() => rowModel.getTextForCell({ rowIndex: 7, colId: 'group-by' }))
      .toBe('Japan');

    const sheet = (await exportExcel(page)).sheets[0];
    expect(
      Object.values(sheet.rows).filter(
        (row) => row.hidden === '1' || row.collapsed === '1',
      ),
    ).toEqual([]);
    expect(level(sheet, 9)).toBe(1);
  });

  test('outline: false writes plain rows: no levels, no formulas, no Grand Total', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const sheet = (await exportExcel(page, { outline: false })).sheets[0];

    expect(
      Array.from({ length: 13 }, (_, i) => rowValues(sheet, i + 2, 3)),
    ).toEqual([
      ['Europe', null, 220.5],
      ['Romania', null, 150.5],
      [null, 'Ana', 100],
      [null, 'Dan', 50.5],
      ['UK', null, 70],
      [null, 'Eve', 70],
      ['Asia', null, 60.25],
      ['Japan', null, 50],
      [null, 'Ken', 30],
      [null, 'Yui', 20],
      ['India', null, 10.25],
      [null, 'Raj', 10.25],
      [null, null, null],
    ]);
    expect(sheet.rows[14]).toBeUndefined();
    for (const row of Object.values(sheet.rows)) {
      expect(row.outlineLevel).toBeUndefined();
      expect(row.hidden).toBeUndefined();
      expect(row.collapsed).toBeUndefined();
    }
    expect(Object.values(sheet.cells).filter((c) => c.f)).toEqual([]);
    expect(sheet.cells.A2.style.font.bold).toBe(false);
    expect(sheet.outlinePr).toBeNull();
  });
});

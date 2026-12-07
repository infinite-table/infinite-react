import { test, expect } from '@testing';

// What a pivot cell gets as `value` and as `rawValue`. The rows are Italy
// (paid 1200.5, sent 25: 1225.5 in all) and USA (paid -430, sent 200: -230
// in all).
//
// Both are the cell's own value, whatever else the grid has. The result of
// a reducer for the whole row is in rowInfo.reducerResults.

const cell = (value: unknown, rawValue: unknown, rowTotal: number) =>
  `value: ${JSON.stringify(value)} | rawValue: ${JSON.stringify(
    rawValue,
  )} | row total: ${rowTotal}`;

export default test.describe('What a pivot cell gets as value and rawValue', () => {
  test('both are the value of the cell, and the row total is in reducerResults', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    expect(await column('total:paid')).toEqual([
      cell(1200.5, 1200.5, 1225.5),
      cell(-430, -430, -230),
    ]);
    expect(await column('total:sent')).toEqual([
      cell(25, 25, 1225.5),
      cell(200, 200, -230),
    ]);
  });

  test('a second reducer on the same field does not change them', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="count-reducer"]');

    await expect
      .poll(() => column('count:paid'))
      .toEqual([cell(1, 1, 1225.5), cell(1, 1, -230)]);
    expect(await column('total:paid')).toEqual([
      cell(1200.5, 1200.5, 1225.5),
      cell(-430, -430, -230),
    ]);
    expect(await column('total:sent')).toEqual([
      cell(25, 25, 1225.5),
      cell(200, 200, -230),
    ]);
    expect(await column('count:sent')).toEqual([
      cell(1, 1, 1225.5),
      cell(2, 2, -230),
    ]);
  });

  test('they are the same with no column bound to the field', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="amount-column"]');
    // the grid has other columns now: wait for it to settle on them
    await page.waitForTimeout(200);

    await expect
      .poll(() => column('total:paid'))
      .toEqual([cell(1200.5, 1200.5, 1225.5), cell(-430, -430, -230)]);
    expect(await column('total:sent')).toEqual([
      cell(25, 25, 1225.5),
      cell(200, 200, -230),
    ]);
  });

  test('a format function on pivotColumn receives the value of its cell', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="format-fn"]');

    await expect
      .poll(() => column('total:paid'))
      .toEqual([
        cell('fn(1200.5)', 1200.5, 1225.5),
        cell('fn(-430)', -430, -230),
      ]);
    expect(await column('total:sent')).toEqual([
      cell('fn(25)', 25, 1225.5),
      cell('fn(200)', 200, -230),
    ]);
  });
});

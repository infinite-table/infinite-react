import { test, expect } from '@testing';

// What a pivot cell gets today as `value` and as `rawValue`. The rows are
// Italy (paid 1200.5, sent 25: 1225.5 in all) and USA (paid -430, sent 200:
// -230 in all).
//
// `value` is the cell's own value. `rawValue` is not: it is the row's result
// for the field of the reducer, across all the pivot columns.

const cell = (value: unknown, rawValue: unknown, rowTotal: number) =>
  `value: ${JSON.stringify(value)} | rawValue: ${JSON.stringify(
    rawValue,
  )} | row total: ${rowTotal}`;

export default test.describe('What a pivot cell gets as value and rawValue', () => {
  test('value is the cell, rawValue is the row total of the field', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    expect(await column('total:paid')).toEqual([
      cell(1200.5, 1225.5, 1225.5),
      cell(-430, -230, -230),
    ]);
    expect(await column('total:sent')).toEqual([
      cell(25, 1225.5, 1225.5),
      cell(200, -230, -230),
    ]);
  });

  test('with two reducers on the field, rawValue is the result of the last one', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="count-reducer"]');

    // the count of the row (2 orders in Italy, 3 in the USA), also in the
    // columns of the total
    await expect
      .poll(() => column('total:paid'))
      .toEqual([cell(1200.5, 2, 1225.5), cell(-430, 3, -230)]);
    expect(await column('count:paid')).toEqual([
      cell(1, 2, 1225.5),
      cell(1, 3, -230),
    ]);
    expect(await column('total:sent')).toEqual([
      cell(25, 2, 1225.5),
      cell(200, 3, -230),
    ]);
    expect(await column('count:sent')).toEqual([
      cell(1, 2, 1225.5),
      cell(2, 3, -230),
    ]);
  });

  test('with no column bound to the field, rawValue is null', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="amount-column"]');

    await expect
      .poll(() => column('total:paid'))
      .toEqual([cell(1200.5, null, 1225.5), cell(-430, null, -230)]);
    expect(await column('total:sent')).toEqual([
      cell(25, null, 1225.5),
      cell(200, null, -230),
    ]);
  });

  test('a format function on pivotColumn receives the row total, not the cell', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="format-fn"]');

    // the same text in both columns of a row: the function never sees the
    // value of its cell
    await expect
      .poll(() => column('total:paid'))
      .toEqual([
        cell('fn(1225.5)', 1225.5, 1225.5),
        cell('fn(-230)', -230, -230),
      ]);
    expect(await column('total:sent')).toEqual([
      cell('fn(1225.5)', 1225.5, 1225.5),
      cell('fn(-230)', -230, -230),
    ]);
  });
});

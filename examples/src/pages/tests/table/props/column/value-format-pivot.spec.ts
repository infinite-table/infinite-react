import { test, expect } from '@testing';

export default test.describe('Column valueFormat with pivoting', () => {
  test('pivot columns take the format of the column of their field', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    expect(await column('group-by')).toEqual(['Italy', 'USA']);

    // the sum of the amounts, shown like the amounts
    expect(await column('total:paid')).toEqual(['$1,200.50', '-$430.00']);
    expect(await column('total:sent')).toEqual(['$25.00', '$150.00']);

    // the count dropped the format with valueFormat: undefined
    expect(await column('count:paid')).toEqual(['1', '1']);
    expect(await column('count:sent')).toEqual(['1', '1']);
  });

  test('getCellValues gives the formatted and the raw value of a pivot cell', async ({
    page,
    apiModel,
  }) => {
    await page.waitForInfinite();

    const values = await apiModel.evaluate((api) =>
      api.getCellValues({ rowIndex: 0, columnId: 'total:paid' }),
    );
    expect(values?.value).toBe('$1,200.50');
    expect(values?.formattedValue).toBe('$1,200.50');
    // the raw value is the value of the cell (Italy, paid), not the total
    // of the row (1225.5)
    expect(values?.rawValue).toBe(1200.5);

    // the count dropped the format: its value is its raw value
    expect(
      await apiModel.evaluate((api) =>
        api.getCellValues({ rowIndex: 1, columnId: 'count:sent' }),
      ),
    ).toEqual({ value: 1, formattedValue: 1, rawValue: 1 });
  });
});

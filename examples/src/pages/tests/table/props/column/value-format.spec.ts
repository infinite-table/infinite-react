import { test, expect } from '@testing';

export default test.describe('Column valueFormat', () => {
  test('formats numbers and dates with Intl options, from the column and from its type', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    // the format of the column type
    expect(await column('amount')).toEqual([
      '$1,200.50',
      '$25.00',
      '-$430.00',
      '$150.00',
    ]);
    // the format of the column
    expect(await column('share')).toEqual(['25%', '50%', '25%', '12.5%']);
    // the column wins over its type; no locale in the format: the grid's
    expect(await column('units')).toEqual([
      '1,200 pcs',
      '10 pcs',
      '3 pcs',
      '4,000 pcs',
    ]);
    // valueFormat: undefined opts out of the format of the type
    expect(await column('weight')).toEqual(['1800', '15', '4.5', '6000']);
    // a date column reads date strings; what isn't a date is shown as it is
    expect(await column('placed')).toEqual([
      'Jan 5, 2024',
      'Nov 20, 2023',
      'Jun 30, 2022',
      'soon',
    ]);
    // Date values with no format: the date in the locale of the grid
    expect(await column('shipped')).toEqual([
      '09/01/2024',
      '23/11/2023',
      '04/07/2022',
      '31/12/2024',
    ]);
    // text is shown as it is; null and NaN show nothing
    expect(await column('rating')).toEqual(['★ 4.50', 'n/a', '', '']);
    // the function form
    expect(await column('status')).toEqual(['Paid', 'Sent', 'Paid', 'Sent']);
  });

  test('follows the locale of the grid when it changes', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    await page.click('[data-name="locale"]');

    await expect
      .poll(() => column('units'))
      .toEqual(['1.200 pcs', '10 pcs', '3 pcs', '4.000 pcs']);
    expect(await column('shipped')).toEqual([
      '9.1.2024',
      '23.11.2023',
      '4.7.2022',
      '31.12.2024',
    ]);
    // a format that names its locale keeps it
    expect(await column('amount')).toEqual([
      '$1,200.50',
      '$25.00',
      '-$430.00',
      '$150.00',
    ]);

    await page.click('[data-name="locale"]');
    await expect
      .poll(() => column('units'))
      .toEqual(['1,200 pcs', '10 pcs', '3 pcs', '4,000 pcs']);
  });

  test('getCellValues gives the raw and the formatted value', async ({
    page,
    apiModel,
  }) => {
    await page.waitForInfinite();

    expect(
      await apiModel.evaluate((api) =>
        api.getCellValues({ rowIndex: 0, columnId: 'amount' }),
      ),
    ).toEqual({
      value: '$1,200.50',
      formattedValue: '$1,200.50',
      rawValue: 1200.5,
    });
  });
});

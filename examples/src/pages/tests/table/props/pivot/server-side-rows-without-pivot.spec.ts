import { test, expect } from '@testing';

// The server of the page sends `pivot` on a row only when it is asked to
// pivot by a field. Italy has 1200 paid and 25 sent, USA 430 paid and 200
// sent.

export default test.describe('Server-side pivot, rows without pivot data', () => {
  test('shows the aggregations when there are no pivot columns', async ({
    page,
    columnModel,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await columnModel.getVisibleColumnIds()).toEqual([
      'group-by-country',
      'total:total',
    ]);
    expect(
      await rowModel.getTextForColumnCells({ colId: 'group-by-country' }),
    ).toEqual(['Italy', 'USA']);
    expect(
      await rowModel.getTextForColumnCells({ colId: 'total:total' }),
    ).toEqual(['1225', '630']);
  });

  test('goes to a pivot by a field and back', async ({
    page,
    columnModel,
    rowModel,
  }) => {
    await page.waitForInfinite();

    await page.click('[data-name="toggle-pivot"]');
    await expect
      .poll(() => columnModel.getVisibleColumnIds())
      .toEqual(['group-by-country', 'total:paid', 'total:sent']);

    expect(
      await rowModel.getTextForColumnCells({ colId: 'total:paid' }),
    ).toEqual(['1200', '430']);
    expect(
      await rowModel.getTextForColumnCells({ colId: 'total:sent' }),
    ).toEqual(['25', '200']);

    await page.click('[data-name="toggle-pivot"]');
    await expect
      .poll(() => columnModel.getVisibleColumnIds())
      .toEqual(['group-by-country', 'total:total']);

    expect(
      await rowModel.getTextForColumnCells({ colId: 'total:total' }),
    ).toEqual(['1225', '630']);
  });
});

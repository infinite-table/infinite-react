import { test, expect } from '@testing';

export default test.describe.parallel('Sorting ISO date strings', () => {
  test('a date column sorts its ISO strings as dates', async ({
    page,
    tableModel,
  }) => {
    await page.waitForInfinite();

    const dateCol = tableModel.withColumn('shipDate');
    const ids = () => tableModel.withColumn('id').getValues();

    expect(await ids()).toEqual(['1', '2', '3', '4', '5', '6']);

    // the row without a date first, then the dates in order
    await dateCol.clickToSort();
    expect(await ids()).toEqual(['3', '2', '5', '6', '4', '1']);

    await dateCol.clickToSort();
    expect(await ids()).toEqual(['1', '4', '6', '5', '2', '3']);
  });
});

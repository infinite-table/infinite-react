import { test, expect } from '@testing';

export default test.describe.parallel('Mutations in one batch', () => {
  test('an update of a row added in the same batch is applied', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(3);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.addDataArray([
        {
          id: 6,
          firstName: 'Mark',
          lastName: 'Berg',
          age: 39,
          canDesign: 'no',
          currency: 'USD',
          preferredLanguage: 'Go',
          stack: 'frontend',
        },
      ]);
      // before the batch is committed
      api.updateData({ id: 6, firstName: 'Marcus', age: 40 });
      await api.updateData({ id: 1, firstName: 'Johnny' });
    });

    await expect.poll(() => rowModel.getRenderedRowCount()).toBe(4);
    expect(
      await rowModel.getTextForCell({ rowIndex: 3, colId: 'firstName' }),
    ).toBe('Marcus');
    expect(await rowModel.getTextForCell({ rowIndex: 3, colId: 'age' })).toBe(
      '40',
    );
    expect(
      await rowModel.getTextForCell({ rowIndex: 0, colId: 'firstName' }),
    ).toBe('Johnny');
  });
});

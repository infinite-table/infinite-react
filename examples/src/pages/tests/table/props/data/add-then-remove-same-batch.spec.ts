import { test, expect } from '@testing';

export default test.describe.parallel('Mutations in one batch', () => {
  test('a removal of a row added in the same batch is applied', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(3);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      const developer = (id: number, firstName: string) => ({
        id,
        firstName,
        lastName: 'Berg',
        age: 39,
        canDesign: 'no',
        currency: 'USD',
        preferredLanguage: 'Go',
        stack: 'frontend',
      });
      api.addDataArray([developer(6, 'Mark'), developer(7, 'Nina')]);
      // before the batch is committed
      api.insertData(developer(8, 'Ola'), { position: 'after', primaryKey: 6 });
      api.updateData({ id: 6, firstName: 'Marcus' });
      api.removeDataByPrimaryKey(6);
      await api.removeDataByPrimaryKey(1);
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['Hapson', 'Matthew', 'Ola', 'Nina']);
  });

  test('the rows inserted after a removed row take its place', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(3);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      const developer = (id: number, firstName: string) => ({
        id,
        firstName,
        lastName: 'Berg',
        age: 39,
        canDesign: 'no',
        currency: 'USD',
        preferredLanguage: 'Go',
        stack: 'frontend',
      });
      api.insertData(developer(6, 'Mark'), { position: 'start' });
      api.insertData(developer(7, 'Nina'), {
        position: 'after',
        primaryKey: 6,
      });
      api.insertData(developer(8, 'Ola'), { position: 'after', primaryKey: 6 });
      await api.removeDataByPrimaryKey(6);
    });

    // as when each call is committed on its own
    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['Ola', 'Nina', 'John', 'Hapson', 'Matthew']);
  });
});

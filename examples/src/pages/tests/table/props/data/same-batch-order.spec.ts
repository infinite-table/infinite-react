import { test, expect } from '@testing';

// the rows of the page: John (id 1), Hapson (id 4), Matthew (id 5). Each test
// makes its calls in one batch and expects the rows shown when each call is
// committed on its own.
export default test.describe
  .parallel('Order of the changes in one batch', () => {
  test('rows added keep the order of the calls', async ({ page, rowModel }) => {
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
      api.addData(developer(6, 'Mark'));
      api.addData(developer(7, 'Nina'));
      await api.insertData(developer(8, 'Ola'), { position: 'end' });
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['John', 'Hapson', 'Matthew', 'Mark', 'Nina', 'Ola']);
  });

  test('rows inserted before the same row, or at the start, keep the order of the calls', async ({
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
      api.insertData(developer(6, 'Mark'), {
        position: 'before',
        primaryKey: 4,
      });
      api.insertData(developer(7, 'Nina'), {
        position: 'before',
        primaryKey: 4,
      });
      api.insertData(developer(8, 'Ola'), { position: 'start' });
      await api.insertData(developer(9, 'Pia'), { position: 'start' });
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['Pia', 'Ola', 'John', 'Mark', 'Nina', 'Hapson', 'Matthew']);
  });

  test('rows inserted before the first row keep the order of the calls', async ({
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
      api.insertData(developer(6, 'Mark'), {
        position: 'before',
        primaryKey: 1,
      });
      await api.insertData(developer(7, 'Nina'), {
        position: 'before',
        primaryKey: 1,
      });
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['Mark', 'Nina', 'John', 'Hapson', 'Matthew']);
  });

  test('a row inserted before a row, which is updated or removed, changes that row', async ({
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
      api.insertData(developer(6, 'Mark'), {
        position: 'before',
        primaryKey: 4,
      });
      api.updateData({ id: 4, firstName: 'HAPSON' });
      api.insertData(developer(7, 'Nina'), {
        position: 'before',
        primaryKey: 5,
      });
      await api.removeDataByPrimaryKey(5);
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'firstName' }))
      .toEqual(['John', 'Mark', 'HAPSON', 'Nina']);
  });
});

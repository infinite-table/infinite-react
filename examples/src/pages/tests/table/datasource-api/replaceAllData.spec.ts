import { test, expect } from '@testing';

export default test.describe.parallel('api.replaceAllData', () => {
  test('works', async ({ page, apiModel, rowModel }) => {
    await page.waitForInfinite();

    let rowCount = await rowModel.getRenderedRowCount();

    expect(rowCount).toBe(3);

    await page.click('button');
    await page.evaluate(() => new Promise(requestAnimationFrame));

    rowCount = await rowModel.getRenderedRowCount();

    expect(rowCount).toBe(1);

    await apiModel.evaluateDataSource((api) => {
      return api.replaceAllData([
        { id: 10, name: 'Porsche', price: 60000 },
        {
          id: 11,
          name: 'Mclaren',
          price: 200000,
        },
      ]);
    });

    await page.evaluate(() => new Promise(requestAnimationFrame));
    rowCount = await rowModel.getRenderedRowCount();
    expect(rowCount).toBe(2);

    await apiModel.evaluateDataSource((api) => {
      api.addData([{ id: 12, name: 'Porsche', price: 60000 }]);
      api.addData([{ id: 13, name: 'Porsche', price: 60000 }]);
      api.addData([{ id: 14, name: 'Porsche', price: 60000 }]);
      api.clearAllData();

      api.addData([{ id: 15, name: 'Porsche', price: 60000 }]);
    });

    await page.evaluate(() => new Promise(requestAnimationFrame));
    rowCount = await rowModel.getRenderedRowCount();
    expect(rowCount).toBe(1);
  });

  test('keeps the order of the rows when they include the last row', async ({
    page,
    apiModel,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(3);

    // BMW (id 2) is the last row: the rows used to show Audi, Porsche,
    // Volvo, BMW
    await apiModel.evaluateDataSource((api) => {
      return api.replaceAllData([
        { id: 0, name: 'Audi', price: 40000 },
        { id: 1, name: 'Volvo', price: 30000 },
        { id: 2, name: 'BMW', price: 25000 },
        { id: 10, name: 'Porsche', price: 60000 },
      ]);
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(['Audi', 'Volvo', 'BMW', 'Porsche']);
  });
});

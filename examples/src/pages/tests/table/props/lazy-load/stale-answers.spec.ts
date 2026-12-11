import { test, expect, Page } from '@testing';

const sortById = (page: Page, dir: 1 | -1) =>
  page.evaluate((dir) => {
    (window as any).DATA_SOURCE_API.setSortInfo([
      { field: 'id', id: 'id', dir },
    ]);
  }, dir);

const waitingCalls = (page: Page, dir: 1 | -1) =>
  page.evaluate(
    (dir) =>
      (window as any).dataCalls.filter(
        (call: any) => !call.done && call.dir === dir,
      ).length,
    dir,
  );

const answer = (page: Page, dir: 1 | -1) =>
  page.evaluate((dir) => (window as any).resolveCalls(dir), dir);

const isLoading = (page: Page) =>
  page.evaluate(() => !!(window as any).getDataSourceState().loading);

const firstIds = (page: Page) =>
  page.evaluate(() =>
    (window as any)
      .getDataSourceState()
      .dataArray.slice(0, 3)
      .map((rowInfo: any) => rowInfo.data?.id ?? null),
  );

export default test.describe
  .parallel('Lazy load: late answers of the data function', () => {
  test('batches for an older sort do not replace the rows of the newer one', async ({
    page,
  }) => {
    await page.waitForInfinite();

    expect(await firstIds(page)).toEqual([1, 38, 75]);

    await sortById(page, 1);
    await expect.poll(() => waitingCalls(page, 1)).toBeGreaterThan(0);
    await sortById(page, -1);
    await expect.poll(() => waitingCalls(page, -1)).toBeGreaterThan(0);

    // the batches of the newest sort come first (they are asked one by one)
    await expect
      .poll(async () => {
        await answer(page, -1);
        return firstIds(page);
      })
      .toEqual([100, 99, 98]);
    await expect.poll(() => isLoading(page)).toBe(false);

    // then the answers for the ascending sort
    await answer(page, 1);
    await page.waitForTimeout(150);
    await answer(page, 1);
    await page.waitForTimeout(150);

    expect(await firstIds(page)).toEqual([100, 99, 98]);
    expect(await isLoading(page)).toBe(false);
  });

  test('after a late answer, updateData changes the row the grid shows, and the late answer leaves no index entries', async ({
    page,
    apiModel,
    rowModel,
  }) => {
    await page.waitForInfinite();

    await sortById(page, 1);
    await expect.poll(() => waitingCalls(page, 1)).toBeGreaterThan(0);
    await sortById(page, -1);
    await expect.poll(() => waitingCalls(page, -1)).toBeGreaterThan(0);
    await expect
      .poll(async () => {
        await answer(page, -1);
        return firstIds(page);
      })
      .toEqual([100, 99, 98]);

    // the batches for the ascending sort arrive late, and are dropped
    await answer(page, 1);
    await page.waitForTimeout(150);
    await answer(page, 1);
    await page.waitForTimeout(150);
    expect(await firstIds(page)).toEqual([100, 99, 98]);

    // one index entry for each row loaded now, none for the dropped rows.
    // Read before any lookup, which would drop an entry that is out of date
    const { indexSize, loadedRows } = await page.evaluate(() => {
      const state = (window as any).getDataSourceState();
      return {
        indexSize: state.lazyRowIndex.size,
        loadedRows: state.dataArray.filter((rowInfo: any) => rowInfo.data)
          .length,
      };
    });
    expect(loadedRows).toBeGreaterThan(0);
    expect(indexSize).toBe(loadedRows);

    await apiModel.evaluateDataSource((api) =>
      api.updateDataArray([
        // at index 1 now
        { id: 99, name: 'Changed' },
        // at index 1 in the dropped answers; at 98 now, not loaded
        { id: 2, name: 'Not loaded' },
      ]),
    );
    await expect
      .poll(() => rowModel.getTextForCell({ colId: 'name', rowIndex: 1 }))
      .toBe('Changed');
    expect(
      await rowModel.getTextForCell({ colId: 'name', rowIndex: 0 }),
    ).toBe('Row 100');
    expect(
      await rowModel.getTextForCell({ colId: 'name', rowIndex: 2 }),
    ).toBe('Row 98');
    expect(
      await apiModel.evaluateDataSource((api) => api.getDataByPrimaryKey(2)),
    ).toBe(null);
    expect(
      await page.evaluate(() =>
        (window as any)
          .getDataSourceState()
          .dataArray.some(
            (rowInfo: any) => rowInfo.data?.name === 'Not loaded',
          ),
      ),
    ).toBe(false);
  });
});

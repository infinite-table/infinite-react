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
});

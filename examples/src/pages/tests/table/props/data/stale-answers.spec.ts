import { test, expect, Page } from '@testing';

const sortByAge = (page: Page, dir: 1 | -1) =>
  page.evaluate((dir) => {
    (window as any).DATA_SOURCE_API.setSortInfo([
      { field: 'age', id: 'age', dir },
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

const answerFirst = (page: Page, dir: 1 | -1) =>
  page.evaluate((dir) => (window as any).resolveFirstCall(dir), dir);

const newDataFunction = (page: Page) =>
  page.evaluate(() => (window as any).newDataFunction());

const isLoading = (page: Page) =>
  page.evaluate(() => !!(window as any).getDataSourceState().loading);

const UNSORTED = ['30', '10', '50', '20', '40'];
const ASC = ['10', '20', '30', '40', '50'];
const DESC = ['50', '40', '30', '20', '10'];

export default test.describe
  .parallel('Late answers of the data function', () => {
  test('an answer for an older sort does not replace the rows of the newer one', async ({
    page,
    tableModel,
  }) => {
    await page.waitForInfinite();
    const ages = () => tableModel.withColumn('age').getValues();

    expect(await ages()).toEqual(UNSORTED);

    await sortByAge(page, 1);
    await expect.poll(() => waitingCalls(page, 1)).toBe(1);
    await sortByAge(page, -1);
    await expect.poll(() => waitingCalls(page, -1)).toBe(1);

    await answer(page, -1);
    await expect.poll(ages).toEqual(DESC);
    await expect.poll(() => isLoading(page)).toBe(false);

    // the answer for the ascending sort arrives last
    await answer(page, 1);
    await page.waitForTimeout(100);

    expect(await ages()).toEqual(DESC);
    expect(await isLoading(page)).toBe(false);
  });

  test('the grid loads until the answer for the newest sort arrives', async ({
    page,
    tableModel,
  }) => {
    await page.waitForInfinite();
    const ages = () => tableModel.withColumn('age').getValues();

    await sortByAge(page, 1);
    await expect.poll(() => waitingCalls(page, 1)).toBe(1);
    await sortByAge(page, -1);
    await expect.poll(() => waitingCalls(page, -1)).toBe(1);

    // the older answer comes first, and is not used
    await answer(page, 1);
    await page.waitForTimeout(100);
    expect(await ages()).toEqual(UNSORTED);
    expect(await isLoading(page)).toBe(true);

    await answer(page, -1);
    await expect.poll(ages).toEqual(DESC);
    await expect.poll(() => isLoading(page)).toBe(false);
  });

  test('with a new data function and the same params, the answers are shown as they arrive', async ({
    page,
    tableModel,
  }) => {
    await page.waitForInfinite();
    const ages = () => tableModel.withColumn('age').getValues();

    await sortByAge(page, 1);
    await expect.poll(() => waitingCalls(page, 1)).toBe(1);

    // eg an inline data function, in a parent that renders again
    await newDataFunction(page);
    await expect.poll(() => waitingCalls(page, 1)).toBe(2);

    // the answer of the first function comes first: same sort, so it's used
    await answerFirst(page, 1);
    await expect.poll(ages).toEqual(ASC);
    await expect.poll(() => isLoading(page)).toBe(false);

    await answerFirst(page, 1);
    await page.waitForTimeout(100);
    expect(await ages()).toEqual(ASC);
    expect(await isLoading(page)).toBe(false);
  });
});

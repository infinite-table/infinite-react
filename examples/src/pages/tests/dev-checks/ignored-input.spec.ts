import type { Page } from '@playwright/test';

import { test, expect } from '@testing';

// Development warnings about what the grid ignores: a prop removed in version
// 10 (on the DataSource and on the table), a filter with an unknown operator,
// a lazy batch without totalCount, a row removed from a lazy DataSource. In
// Angular the removed props are static attributes, which compile. The others
// have unit tests in source/src/devChecks.

function collectWarnings(page: Page) {
  const codes: string[] = [];
  const messages: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    const match = /^\[Infinite Table\] (\w+):/.exec(text);
    if (match) {
      codes.push(match[1]);
      messages.push(text);
    }
  });
  return { codes, messages };
}

const rowCount = (page: Page, debugId: string) =>
  page.evaluate(
    (debugId) =>
      (globalThis as any).dataSources?.[debugId]?.getState().dataArray.length,
    debugId,
  );

export default test.describe
  .parallel('Development checks: ignored input', () => {
  test('PROP004 for each prop, FILTER001 and DS003 once', async ({ page }) => {
    const { codes, messages } = collectWarnings(page);
    await page.load();

    const expected = ['DS003', 'FILTER001', 'PROP004', 'PROP004'];
    await expect.poll(() => [...codes].sort()).toEqual(expected);

    // sortMode on the DataSource, groupMode on the table
    const removed = messages.filter((message) => message.includes('PROP004'));
    expect(removed.join('\n')).toMatch(
      /"sortMode" was removed in version 10, so <(DataSource|infinite-data-source)/,
    );
    expect(removed.join('\n')).toMatch(
      /"groupMode" was removed in version 10, so <(InfiniteTable|infinite-table)/,
    );

    // what the messages say: the filter is ignored, and the lazy grid has
    // the rows of one batch
    await expect.poll(() => rowCount(page, 'filtered')).toBe(100);
    await expect.poll(() => rowCount(page, 'lazy')).toBe(20);

    await page.waitForTimeout(500);
    expect([...codes].sort()).toEqual(expected);
  });

  test('API005 once, for the removal of a row of the lazy DataSource, which changes no row; updateData changes the row', async ({
    page,
  }) => {
    const { codes, messages } = collectWarnings(page);
    await page.load();
    await expect.poll(() => rowCount(page, 'lazy')).toBe(20);

    const firstRows = () =>
      page.evaluate(() =>
        (globalThis as any).dataSources.lazy
          .getState()
          .dataArray.slice(0, 2)
          .map((rowInfo: any) => rowInfo.data?.name),
      );

    await page.evaluate(async () => {
      const api = (globalThis as any).dataSources.lazy.api;
      await api.updateData({ id: 0, name: 'Changed' });
    });
    await expect.poll(firstRows).toEqual(['Changed', 'Row 1']);

    await page.evaluate(async () => {
      const api = (globalThis as any).dataSources.lazy.api;
      await api.removeDataByPrimaryKey(1);
      await api.insertData(
        { id: 200, name: 'Inserted' },
        { position: 'before', primaryKey: 0 },
      );
    });

    await expect
      .poll(() => codes.filter((code) => code === 'API005').length)
      .toBe(1);
    const message = messages.find((message) => message.includes('API005'));
    expect(message).toContain(
      '"removeDataByPrimaryKey" was called for a lazy-loaded DataSource, so no row changed',
    );
    expect(message).toContain('give "refetchKey" a new value');

    // what the message says: no row was removed or inserted
    await page.waitForTimeout(300);
    expect(await firstRows()).toEqual(['Changed', 'Row 1']);
    expect(await rowCount(page, 'lazy')).toBe(20);
    expect(codes.filter((code) => code === 'API005')).toHaveLength(1);
  });
});

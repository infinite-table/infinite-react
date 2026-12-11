import type { Page } from '@playwright/test';

import { test, expect } from '@testing';

// API006: an insert next to a row that isn't there, so the row isn't added.
// Checked when the batch is applied. More cases in the jest specs of
// source/src/devChecks.

function collectWarnings(page: Page) {
  const warnings: { code: string; text: string }[] = [];
  page.on('console', (message) => {
    const text = message.text();
    const match = /^\[Infinite Table\] (\w+):/.exec(text);
    if (match) {
      warnings.push({ code: match[1], text });
    }
  });
  return warnings;
}

export default test.describe.parallel('Development checks: API006', () => {
  test('an insert next to a row that is not there is reported, once', async ({
    page,
    rowModel,
  }) => {
    const warnings = collectWarnings(page);
    await page.waitForInfinite();

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      await api.insertData(
        { id: 10, name: 'Row 10' },
        { position: 'before', primaryKey: 99 },
      );
      // in a batch
      api.addData({ id: 11, name: 'Row 11' });
      await api.insertDataArray(
        [
          { id: 12, name: 'Row 12' },
          { id: 13, name: 'Row 13' },
        ],
        { position: 'after', primaryKey: 98 },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(['Row 1', 'Row 2', 'Row 3', 'Row 11']);
    await expect.poll(() => warnings.map((w) => w.code)).toEqual(['API006']);
    expect(warnings[0].text).toContain(
      '"insertData" was called with { position: "before", primaryKey: 99 }, but no row has that primary key, so the row was not added.',
    );
    expect(warnings[0].text).toContain('/docs/reference/error-codes#API006');
  });

  test('not for a row added or removed earlier in the same batch', async ({
    page,
    rowModel,
  }) => {
    const warnings = collectWarnings(page);
    await page.waitForInfinite();

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.removeDataByPrimaryKey(2);
      // takes the place of the row removed
      api.insertData(
        { id: 10, name: 'Row 10' },
        { position: 'before', primaryKey: 2 },
      );
      api.addData({ id: 11, name: 'Row 11' });
      await api.insertData(
        { id: 12, name: 'Row 12' },
        { position: 'before', primaryKey: 11 },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(['Row 1', 'Row 10', 'Row 3', 'Row 12', 'Row 11']);
    // a warning would be written as the rows are, give the console a moment
    await page.waitForTimeout(300);
    expect(warnings).toEqual([]);
  });
});

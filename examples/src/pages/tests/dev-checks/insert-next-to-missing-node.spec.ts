import type { Page } from '@playwright/test';

import { test, expect } from '@testing';

// API006 in tree data: an insert next to a node that isn't there, so the node
// isn't added. Checked when the batch is applied. More cases in the jest specs
// of source/src/devChecks.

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

// the nodes of the page
const NODES = ['Documents', 'Private', 'Public', 'readme.md'];

export default test.describe
  .parallel('Development checks: API006 in a tree', () => {
  test('an insert next to a node path that is not there is reported, once', async ({
    page,
    rowModel,
  }) => {
    const warnings = collectWarnings(page);
    await page.waitForInfinite();

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      await api.insertDataArray(
        [
          { id: '3', name: 'a.txt' },
          { id: '4', name: 'b.txt' },
        ],
        { position: 'after', nodePath: ['1', '99'], waitForNode: false },
      );
      await api.insertData(
        { id: '5', name: 'c.txt' },
        { position: 'before', primaryKey: '98' },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(NODES);
    await expect.poll(() => warnings.map((w) => w.code)).toEqual(['API006']);
    expect(warnings[0].text).toContain(
      '"insertDataArray" was called with { position: "after", nodePath: ["1", "99"] }, but there is no node at that path, so the 2 nodes were not added.',
    );
    expect(warnings[0].text).toContain('/docs/reference/error-codes#API006');
  });

  test('not for a node added or removed earlier in the same batch', async ({
    page,
    rowModel,
  }) => {
    const warnings = collectWarnings(page);
    await page.waitForInfinite();

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.removeDataByNodePath(['1', '10']);
      // takes the place of the node removed
      api.insertData(
        { id: '3', name: 'a.txt' },
        { position: 'before', nodePath: ['1', '10'] },
      );
      api.addData({ id: '4', name: 'b.txt' });
      await api.insertData(
        { id: '5', name: 'c.txt' },
        { position: 'before', nodePath: ['4'], waitForNode: false },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(['Documents', 'a.txt', 'Public', 'readme.md', 'c.txt', 'b.txt']);
    // a warning would be written as the rows are, give the console a moment
    await page.waitForTimeout(300);
    expect(warnings).toEqual([]);
  });
});

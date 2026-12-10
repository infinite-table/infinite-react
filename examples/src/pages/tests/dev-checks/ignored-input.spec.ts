import type { Page } from '@playwright/test';

import { test, expect } from '@testing';

// Development warnings about what the grid ignores: a prop removed in version
// 10, a filter with an unknown operator, a lazy batch without totalCount. In
// Angular the removed prop is a static attribute, which compiles. The others
// have unit tests in source/src/devChecks.

function collectWarnings(page: Page) {
  const codes: string[] = [];
  page.on('console', (message) => {
    const match = /^\[Infinite Table\] (\w+):/.exec(message.text());
    if (match) {
      codes.push(match[1]);
    }
  });
  return codes;
}

const rowCount = (page: Page, debugId: string) =>
  page.evaluate(
    (debugId) =>
      (globalThis as any).dataSources?.[debugId]?.getState().dataArray.length,
    debugId,
  );

export default test.describe
  .parallel('Development checks: ignored input', () => {
  test('PROP004, FILTER001 and DS003, once each', async ({ page }) => {
    const codes = collectWarnings(page);
    await page.load();

    await expect
      .poll(() => [...codes].sort())
      .toEqual(['DS003', 'FILTER001', 'PROP004']);

    // what the messages say: the filter is ignored, and the lazy grid has
    // the rows of one batch
    await expect.poll(() => rowCount(page, 'filtered')).toBe(100);
    await expect.poll(() => rowCount(page, 'lazy')).toBe(20);

    await page.waitForTimeout(500);
    expect([...codes].sort()).toEqual(['DS003', 'FILTER001', 'PROP004']);
  });
});

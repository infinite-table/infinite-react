import { test, expect, Page } from '@testing';

const DEBUG_ID = 'extension';

type PageMessage = {
  type: 'update' | 'unmount' | 'log';
  payload: {
    debugId?: string;
    visibleColumnIds?: string[];
    sortInfo?: { field: string; dir: 1 | -1 }[];
    devToolsDetected?: boolean;
  };
};

/**
 * Records the messages the page posts to the extension (the content script
 * would forward them to the devtools panel).
 */
async function recordPageMessages(page: Page) {
  await page.addInitScript(() => {
    (window as any).__pageMessages = [];
    window.addEventListener('message', (event) => {
      if (event.data?.source === 'infinite-table-page') {
        (window as any).__pageMessages.push(event.data);
      }
    });
  });
}

/**
 * The last message the page posted for the grid (type update or unmount).
 */
async function getLastMessage(page: Page) {
  return await page.evaluate((debugId) => {
    const messages = ((window as any).__pageMessages ?? []) as PageMessage[];
    return (
      messages
        .filter(
          (message) =>
            message.type !== 'log' && message.payload.debugId === debugId,
        )
        .pop() ?? null
    );
  }, DEBUG_ID);
}

/**
 * Sends a message as the extension's content script does - the first one
 * makes the page set up the devtools hook.
 */
async function sendFromExtension(
  page: Page,
  type: string,
  payload: Record<string, unknown> = {},
) {
  await page.evaluate(
    ({ type, payload }) => {
      window.postMessage({
        source: 'infinite-table-devtools-contentscript',
        target: 'infinite-table-page',
        type,
        payload,
      });
    },
    { type, payload },
  );
}

export default test.describe('debugId - the DevTools extension', () => {
  test.beforeEach(async ({ page }) => {
    await recordPageMessages(page);
  });

  test('sees the grid and can change it', async ({ page, columnModel }) => {
    await page.waitForInfinite();

    expect(await getLastMessage(page)).toBeNull();

    // the extension shows up: the grid connects
    await sendFromExtension(page, 'hello');

    await expect
      .poll(async () => (await getLastMessage(page))?.payload)
      .toMatchObject({
        debugId: DEBUG_ID,
        devToolsDetected: true,
        visibleColumnIds: ['id', 'firstName', 'salary'],
      });

    // the extension hides a column
    await sendFromExtension(page, 'setColumnVisibility', {
      debugId: DEBUG_ID,
      columnVisibility: { salary: false },
    });

    await expect
      .poll(() => columnModel.getVisibleColumnIds())
      .toEqual(['id', 'firstName']);
    await expect
      .poll(async () => (await getLastMessage(page))?.payload.visibleColumnIds)
      .toEqual(['id', 'firstName']);

    // and sorts the DataSource (which got the grid's debugId)
    await sendFromExtension(page, 'setSortInfo', {
      debugId: DEBUG_ID,
      sortInfo: [{ field: 'salary', dir: -1 }],
    });

    await expect
      .poll(async () => (await getLastMessage(page))?.payload.sortInfo)
      .toMatchObject([{ field: 'salary', dir: -1 }]);

    // then reverts everything
    await sendFromExtension(page, 'revertAll', { debugId: DEBUG_ID });

    await expect
      .poll(() => columnModel.getVisibleColumnIds())
      .toEqual(['id', 'firstName', 'salary']);
    await expect
      .poll(async () => (await getLastMessage(page))?.payload.sortInfo)
      .toEqual([]);
  });

  test('is told when the grid is gone', async ({ page }) => {
    await page.waitForInfinite();

    await sendFromExtension(page, 'hello');
    await expect
      .poll(async () => (await getLastMessage(page))?.type)
      .toBe('update');

    await page.click('button');

    await expect
      .poll(async () => (await getLastMessage(page))?.type)
      .toBe('unmount');
  });
});

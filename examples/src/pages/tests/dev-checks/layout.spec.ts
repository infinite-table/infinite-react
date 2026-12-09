import type { Page } from '@playwright/test';

import { test, expect } from '@testing';

// The development-only warnings that need a layout (source/src/devChecks).
// The others have unit tests there.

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

/** adds a style for the container before the app renders */
async function styleContainer(page: Page, css: string) {
  await page.addInitScript((text) => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.id = 'container-style';
      style.textContent = `#container { ${text} }`;
      document.head.append(style);
    });
  }, css);
}

// longer than the first check of the layout, 1 second after the mount
const AFTER_THE_CHECK = 1500;

export default test.describe.parallel('Development checks', () => {
  test('LAYOUT001: a grid with no height is reported, once', async ({
    page,
  }) => {
    const codes = collectWarnings(page);
    await page.load();

    await expect.poll(() => codes).toEqual(['LAYOUT001']);
    await page.waitForTimeout(AFTER_THE_CHECK);
    expect(codes).toEqual(['LAYOUT001']);
  });

  test('a grid in a container with a height is not reported', async ({
    page,
  }) => {
    const codes = collectWarnings(page);
    await styleContainer(page, 'height: 400px');
    await page.load();
    await page.waitForTimeout(AFTER_THE_CHECK);

    expect(codes).toEqual([]);
  });

  test('a hidden grid is not reported until it shows', async ({ page }) => {
    // the second check is 2 seconds after the first
    test.setTimeout(15000);
    const codes = collectWarnings(page);
    await styleContainer(page, 'display: none');
    await page.load();
    await page.waitForTimeout(AFTER_THE_CHECK);
    expect(codes).toEqual([]);

    await page.evaluate(() => {
      document.getElementById('container-style')!.remove();
    });
    await expect.poll(() => codes).toEqual(['LAYOUT001']);
  });

  test('CSS001: the CSS file is not loaded', async ({ page }) => {
    const codes = collectWarnings(page);
    await page.route('**/*.css', (route) =>
      route.fulfill({ contentType: 'text/css', body: '' }),
    );
    // the Angular build also has the critical styles in the page itself
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document') {
        return route.fallback();
      }
      const response = await route.fetch();
      const html = await response.text();
      return route.fulfill({
        response,
        body: html.replace(/<style[\s\S]*?<\/style>/g, ''),
      });
    });
    await page.load();

    await expect.poll(() => codes).toEqual(['CSS001']);
  });

  test('the devtools extension gets the warning of a grid with a debugId', async ({
    page,
  }) => {
    test.setTimeout(15000);
    // what the content script of the extension does: say it's there, and
    // read what the page sends it
    await page.addInitScript(() => {
      const messages: any[] = ((window as any).messagesForDevTools = []);
      window.addEventListener('message', (event) => {
        if (event.data?.source === 'infinite-table-page') {
          messages.push(event.data);
        }
      });
      // until the library is there to hear it, like the extension does
      const register = () => {
        if (!(window as any).__INFINITE_TABLE_DEVTOOLS_HOOK__) {
          window.postMessage({
            source: 'infinite-table-devtools-contentscript',
            target: 'infinite-table-page',
            type: 'register',
          });
          setTimeout(register, 100);
        }
      };
      register();
    });
    await page.load();

    const getMessages = () =>
      page.evaluate(() =>
        ((window as any).messagesForDevTools as any[]).map((message) => ({
          type: message.type,
          channel: message.payload.channel,
          text: message.payload.args?.[0],
          warning: message.payload.debugWarnings?.LAYOUT001?.status,
        })),
      );

    // for the Logs list: the extension takes the grid from the start of the channel
    await expect
      .poll(async () =>
        (await getMessages()).filter((message) => message.type === 'log'),
      )
      .toContainEqual({
        type: 'log',
        channel: 'DebugID=dev-checks:IT:DevWarning:LAYOUT001',
        text: expect.stringContaining('[Infinite Table] LAYOUT001:'),
        warning: undefined,
      });
    // for the Warnings section of the grid
    await expect
      .poll(async () =>
        (
          await getMessages()
        ).some(
          (message) => message.type === 'update' && message.warning === 'new',
        ),
      )
      .toBe(true);
  });
});

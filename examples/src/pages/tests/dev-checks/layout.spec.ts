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
});

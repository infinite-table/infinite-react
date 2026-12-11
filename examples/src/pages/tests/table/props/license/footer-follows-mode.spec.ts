import { test, expect, Page } from '@testing';

import {
  FOOTER_COLORS,
  FREE_FOOTER,
  INVALID_FOOTER,
  getFooterColors,
  removePageModeClassName,
} from './licenseFooterTesting';

/**
 * The footers have the colours of a mode within ~1.5 s: the license check
 * works out the mode of the grid every second (checked every 100 ms here).
 */
async function expectFooterMode(page: Page, mode: 'light' | 'dark') {
  await expect
    .poll(() => getFooterColors(page.locator(FREE_FOOTER)), {
      timeout: 1500,
      intervals: [100],
      message: `the free footer in ${mode} mode`,
    })
    .toEqual(FOOTER_COLORS.free[mode]);
  await expect
    .poll(() => getFooterColors(page.locator(INVALID_FOOTER)), {
      timeout: 1500,
      intervals: [100],
      message: `the invalid license footer in ${mode} mode`,
    })
    .toEqual(FOOTER_COLORS.invalid[mode]);
}

async function setModeClassName(page: Page, className: string) {
  await page.evaluate((className) => {
    document.querySelector('[data-name="mode-root"]')!.className = className;
  }, className);
}

export default test.describe.parallel('License footer follows the mode', () => {
  // each mode change waits for a check of the footer (every second), up to
  // three times in a test: more than the 5 s local timeout on a busy machine
  test.describe.configure({ timeout: 15_000 });

  test('of the OS, without a mode className', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForInfinite();
    await removePageModeClassName(page);

    await expectFooterMode(page, 'dark');

    await page.emulateMedia({ colorScheme: 'light' });
    await expectFooterMode(page, 'light');

    await page.emulateMedia({ colorScheme: 'dark' });
    await expectFooterMode(page, 'dark');
  });

  test('of the mode className of a parent, when it changes', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();
    await removePageModeClassName(page);

    await expectFooterMode(page, 'light');

    await setModeClassName(page, 'infinite-theme-mode--dark');
    await expectFooterMode(page, 'dark');

    // the className wins over the color scheme of the OS
    await page.emulateMedia({ colorScheme: 'dark' });
    await setModeClassName(page, 'infinite-theme-mode--light');
    await expectFooterMode(page, 'light');
  });
});

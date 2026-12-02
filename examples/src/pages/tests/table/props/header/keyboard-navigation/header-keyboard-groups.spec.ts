import { test, expect } from '@testing';
import type { Page } from '@playwright/test';

/** The focused header cell: `header:<column id>` or `group:<group id>` */
function focused(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) {
      return 'document';
    }
    if (el.classList.contains('InfiniteHeaderCell')) {
      return `header:${el.dataset.columnId}`;
    }
    if (el.classList.contains('InfiniteHeaderGroup')) {
      return `group:${(el.dataset.groupId || '').split(',')[0]}`;
    }
    if (el.classList.contains('InfiniteVirtualScrollContainer')) {
      return 'body';
    }
    return el.tagName;
  });
}

async function press(page: Page, key: string) {
  await page.keyboard.press(key);
  await page.waitForTimeout(100);
}

async function expectPath(page: Page, steps: [string, string][]) {
  for (const [key, expected] of steps) {
    await press(page, key);
    expect(await focused(page), `after ${key}`).toBe(expected);
  }
}

export default test.describe.parallel('Header keyboard navigation with column groups', () => {
  test('arrows move between the group rows and along them', async ({ page }) => {
    await page.waitForInfinite();
    await page.getByRole('button', { name: 'Before the grid' }).focus();
    // the "show column filters" checkbox comes before the grid
    await press(page, 'Tab');

    await expectPath(page, [
      ['Tab', 'header:id'],
      ['ArrowUp', 'header:id'], // id is not in a group
      ['ArrowRight', 'header:firstName'],
      ['ArrowUp', 'group:person'],
      ['ArrowUp', 'group:person'], // top row
      ['ArrowRight', 'group:work'],
      ['ArrowDown', 'group:org'],
      ['ArrowRight', 'group:stats'],
      ['ArrowDown', 'header:age'],
      ['ArrowRight', 'header:startYear'],
      // from a column header, ArrowRight goes to the next column header -
      // not to the group above it
      ['ArrowRight', 'header:country'],
      ['ArrowUp', 'group:location'],
      ['ArrowUp', 'group:address'],
      ['ArrowRight', 'group:contact'],
      ['ArrowDown', 'header:email'],
      ['End', 'header:salary'],
      ['Home', 'header:id'],
    ]);
  });

  test('a focused column group gets the --focused className', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await page.getByRole('button', { name: 'Before the grid' }).focus();
    await press(page, 'Tab');
    await expectPath(page, [
      ['Tab', 'header:id'],
      ['ArrowRight', 'header:firstName'],
      ['ArrowUp', 'group:person'],
    ]);
    await expect(page.locator('.InfiniteHeaderGroup--focused')).toHaveCount(1);
    await expect(page.locator('.InfiniteHeaderCell--focused')).toHaveCount(0);

    // a group is not a Tab stop: Tab goes on from its first column
    await press(page, 'Tab');
    expect(await focused(page)).toBe('header:firstName');
    await expect(page.locator('.InfiniteHeaderGroup--focused')).toHaveCount(0);
  });

  test('Enter sorts column headers and does nothing on groups', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await page.getByRole('button', { name: 'Before the grid' }).focus();
    await press(page, 'Tab');
    await press(page, 'Tab');
    await expectPath(page, [
      ['ArrowRight', 'header:firstName'],
      ['ArrowUp', 'group:person'],
      ['Enter', 'group:person'],
      ['ArrowDown', 'header:firstName'],
    ]);

    const sortOf = () =>
      page
        .locator('.InfiniteHeaderCell[data-column-id="firstName"]')
        .getAttribute('data-sort');

    expect(await sortOf()).toBe('none');
    await press(page, 'Enter');
    expect(await sortOf()).toBe('asc');
  });

  test('without column filters, Tab goes header to header, ArrowDown to the body', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await page.getByRole('checkbox').uncheck();
    await page.getByRole('button', { name: 'Before the grid' }).focus();
    await press(page, 'Tab');
    await expectPath(page, [
      ['Tab', 'header:id'],
      // no filters: Tab goes from column header to column header
      ['Tab', 'header:firstName'],
      ['Tab', 'header:lastName'],
      ['Shift+Tab', 'header:firstName'],
      // and from the last one to the body
      ['End', 'header:salary'],
      ['Tab', 'body'],
      ['Shift+Tab', 'header:salary'],
      ['Home', 'header:id'],
      ['ArrowRight', 'header:firstName'],
      // no filter to go to: ArrowDown goes to the body
      ['ArrowDown', 'body'],
      ['ArrowUp', 'header:firstName'],
    ]);
  });
});

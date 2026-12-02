import { test, expect } from '@testing';
import type { Page, TestPage } from '@testing';

/** What has focus: a header cell, a filter editor (by column), the body... */
function focused(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) {
      return 'document';
    }
    if (el.classList.contains('InfiniteHeaderCell')) {
      return `header:${el.dataset.columnId}`;
    }
    const headerCell = el.closest('.InfiniteHeaderCell') as HTMLElement | null;
    if (el.tagName === 'INPUT' && headerCell) {
      return `filter:${headerCell.dataset.columnId}`;
    }
    if (el.classList.contains('InfiniteVirtualScrollContainer')) {
      return 'body';
    }
    if (el.tagName === 'BUTTON') {
      return `button:${el.textContent}`;
    }
    return el.tagName;
  });
}

async function press(page: Page, key: string) {
  await page.keyboard.press(key);
  // header moves can wait a frame or two for a scrolled-in column to render
  await page.waitForTimeout(100);
}

function sortOf(page: Page, columnId: string) {
  return page
    .locator(`.InfiniteHeaderCell[data-column-id="${columnId}"]`)
    .getAttribute('data-sort');
}

async function tabIntoHeader(page: TestPage) {
  await page.waitForInfinite();
  await page.getByRole('button', { name: 'Before the grid' }).focus();
  await press(page, 'Tab');
}

export default test.describe.parallel('Header keyboard navigation', () => {
  test('Tab reaches the header, arrows and Home / End move along it', async ({
    page,
  }) => {
    await tabIntoHeader(page);
    expect(await focused(page)).toBe('header:id');

    await press(page, 'ArrowRight');
    expect(await focused(page)).toBe('header:firstName');
    await press(page, 'ArrowRight');
    expect(await focused(page)).toBe('header:lastName');
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('header:firstName');

    // salary is pinned at the end, startYear is the last unpinned column
    await press(page, 'End');
    expect(await focused(page)).toBe('header:salary');
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('header:startYear');

    await press(page, 'Home');
    expect(await focused(page)).toBe('header:id');
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('header:id');
  });

  test('Enter toggles the sort of the focused column', async ({ page }) => {
    await tabIntoHeader(page);
    await press(page, 'ArrowRight');
    await press(page, 'ArrowRight');

    expect(await sortOf(page, 'lastName')).toBe('none');
    await press(page, 'Enter');
    expect(await sortOf(page, 'lastName')).toBe('asc');
    await press(page, 'Enter');
    expect(await sortOf(page, 'lastName')).toBe('desc');

    // the body did not get the key - nothing else changed
    expect(await focused(page)).toBe('header:lastName');
  });

  test('Alt+ArrowDown opens the column menu, Escape brings focus back', async ({
    page,
  }) => {
    await tabIntoHeader(page);
    await press(page, 'ArrowRight');

    await press(page, 'Alt+ArrowDown');
    await expect(page.locator('.InfiniteMenu').first()).toBeVisible();

    await press(page, 'Escape');
    await expect(page.locator('.InfiniteMenu')).toHaveCount(0);
    await expect.poll(() => focused(page)).toBe('header:firstName');
  });

  test('Tab goes header, filter, header, filter... in the visual column order, Shift+Tab back', async ({
    page,
  }) => {
    // 50+ key presses
    test.setTimeout(30_000);
    await tabIntoHeader(page);

    const columnOrder = [
      'id',
      'firstName',
      'lastName',
      'department',
      'team',
      'country',
      'city',
      'street',
      'email',
      'phone',
      'age',
      'startYear',
      // pinned at the end
      'salary',
    ];
    const tabOrder = columnOrder.flatMap((col) => [
      `header:${col}`,
      `filter:${col}`,
    ]);

    const forward = [await focused(page)];
    for (let i = 1; i < tabOrder.length; i++) {
      await press(page, 'Tab');
      forward.push(await focused(page));
    }
    expect(forward).toEqual(tabOrder);

    await press(page, 'Tab');
    expect(await focused(page)).toBe('body');

    const backward: string[] = [];
    for (let i = 0; i < tabOrder.length; i++) {
      await press(page, 'Shift+Tab');
      backward.push(await focused(page));
    }
    expect(backward).toEqual([...tabOrder].reverse());

    await press(page, 'Shift+Tab');
    expect(await focused(page)).toBe('button:Before the grid');
  });

  test('ArrowDown: header, filter, body - ArrowUp back; ArrowLeft / ArrowRight stay with the filter input', async ({
    page,
  }) => {
    await tabIntoHeader(page);
    await press(page, 'ArrowRight');

    await press(page, 'ArrowDown');
    expect(await focused(page)).toBe('filter:firstName');

    await page.keyboard.type('ab');
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('filter:firstName');
    expect(
      await page.evaluate(
        () => (document.activeElement as HTMLInputElement).selectionStart,
      ),
    ).toBe(1);
    await press(page, 'ArrowRight');
    expect(await focused(page)).toBe('filter:firstName');

    await press(page, 'Backspace');
    await press(page, 'Backspace');
    // "ab" filtered out every row - wait for them to be back (the filter is
    // debounced)
    await expect(
      page.locator(
        '.InfiniteColumnCell[data-row-index="0"][data-column-id="firstName"]',
      ),
    ).toBeVisible();

    await press(page, 'ArrowDown');
    expect(await focused(page)).toBe('body');
    await expect(
      page.locator(
        '.InfiniteColumnCell[data-row-index="0"][data-column-id="firstName"]',
      ),
    ).toBeVisible();

    await press(page, 'ArrowUp');
    expect(await focused(page)).toBe('filter:firstName');

    await press(page, 'ArrowUp');
    expect(await focused(page)).toBe('header:firstName');

    // Shift+Tab from the filter: its own column header
    await press(page, 'ArrowDown');
    await press(page, 'Shift+Tab');
    expect(await focused(page)).toBe('header:firstName');
  });

  test('a filter editor that handles ArrowUp / ArrowDown itself (preventDefault) keeps them', async ({
    page,
  }) => {
    await tabIntoHeader(page);
    await press(page, 'ArrowRight');
    await press(page, 'ArrowDown');
    expect(await focused(page)).toBe('filter:firstName');

    // what a custom filter editor does with keys it uses
    await page.evaluate(() => {
      document.activeElement!.addEventListener('keydown', (event) => {
        if ((event as KeyboardEvent).key.startsWith('Arrow')) {
          event.preventDefault();
        }
      });
    });

    await press(page, 'ArrowDown');
    expect(await focused(page)).toBe('filter:firstName');
    await press(page, 'ArrowUp');
    expect(await focused(page)).toBe('filter:firstName');

    // Tab is not prevented by it
    await press(page, 'Tab');
    expect(await focused(page)).toBe('header:lastName');
  });

  test('Tab-ing to a filter editor out of view keeps the header aligned with the body', async ({
    page,
  }) => {
    await tabIntoHeader(page);
    await press(page, 'End');
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('header:startYear');
    await press(page, 'Tab');
    expect(await focused(page)).toBe('filter:startYear');

    const nativeScroll = await page
      .locator('.InfiniteHeaderWrapper')
      .evaluate((el) => el.scrollLeft);
    expect(nativeScroll).toBe(0);

    const [headerX, cellX] = await Promise.all([
      page
        .locator('.InfiniteHeaderCell[data-column-id="startYear"]')
        .evaluate((el) => Math.round(el.getBoundingClientRect().left)),
      page
        .locator('.InfiniteColumnCell[data-column-id="startYear"]')
        .first()
        .evaluate((el) => Math.round(el.getBoundingClientRect().left)),
    ]);
    expect(headerX).toBe(cellX);
  });

  test('ArrowUp on the first row of the body goes to the filter of the column', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await page
      .locator('.InfiniteColumnCell[data-row-index="1"][data-column-id="team"]')
      .click();

    await press(page, 'ArrowUp');
    expect(await focused(page)).toBe('body');

    await press(page, 'ArrowUp');
    expect(await focused(page)).toBe('filter:team');
  });

  test('the focused header cell has the --focused className', async ({
    page,
  }) => {
    const focusedCells = () =>
      page
        .locator('.InfiniteHeaderCell--focused')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-column-id')));

    await tabIntoHeader(page);
    expect(await focusedCells()).toEqual(['id']);

    await press(page, 'ArrowRight');
    expect(await focusedCells()).toEqual(['firstName']);

    // focus in the filter editor - not on the header cell itself
    await press(page, 'Tab');
    expect(await focusedCells()).toEqual([]);

    await press(page, 'Shift+Tab');
    expect(await focusedCells()).toEqual(['firstName']);

    await page.getByRole('button', { name: 'After the grid' }).focus();
    await expect.poll(focusedCells).toEqual([]);
  });

  test('a focused header cell keeps focus when dragged to a new position', async ({
    page,
    columnModel,
  }) => {
    const focusedCells = () =>
      page
        .locator('.InfiniteHeaderCell--focused')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-column-id')));

    await tabIntoHeader(page);
    await press(page, 'ArrowRight');
    expect(await focused(page)).toBe('header:firstName');

    // drag by the label - the middle of the cell is the filter editor
    const box = (await page
      .locator('.InfiniteHeaderCell[data-column-id="firstName"]')
      .boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    // past the middle of lastName (140px wide)
    await page.mouse.move(box.x + box.width / 2 + 150, box.y + 10, {
      steps: 5,
    });
    await page.mouse.up();
    await page.waitForTimeout(100);
    expect((await columnModel.getVisibleColumnIds()).slice(0, 3)).toEqual([
      'id',
      'lastName',
      'firstName',
    ]);

    await expect.poll(() => focused(page)).toBe('header:firstName');
    expect(await focusedCells()).toEqual(['firstName']);

    // and keyboard navigation goes on from the new position
    await press(page, 'ArrowLeft');
    expect(await focused(page)).toBe('header:lastName');
    await press(page, 'ArrowRight');
    await press(page, 'ArrowRight');
    expect(await focused(page)).toBe('header:department');
  });

  test('Shift+Tab from after the grid lands in the body', async ({ page }) => {
    await page.waitForInfinite();
    await page.getByRole('button', { name: 'After the grid' }).focus();
    await press(page, 'Shift+Tab');
    await expect.poll(() => focused(page)).toBe('body');
  });
});

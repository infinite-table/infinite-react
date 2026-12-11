import { test, expect, Page } from '@testing';

import { FREE_FOOTER } from './licenseFooterTesting';

/**
 * Keeps a list of the MutationObservers of the page and what they observe,
 * as `window.observersOf(target)`.
 */
function recordMutationObservers() {
  const observed = new Map<MutationObserver, Set<Node>>();
  const { observe, disconnect } = MutationObserver.prototype;

  MutationObserver.prototype.observe = function (target, options) {
    if (!observed.has(this)) {
      observed.set(this, new Set());
    }
    observed.get(this)!.add(target);
    return observe.call(this, target, options);
  };
  MutationObserver.prototype.disconnect = function () {
    observed.delete(this);
    return disconnect.call(this);
  };
  (window as any).observersOf = (target: Node) =>
    Array.from(observed)
      .filter(([, targets]) => targets.has(target))
      .map(([observer]) => observer);
}

/** The footer and where it is, kept on `window` for the next steps */
async function keepFooter(page: Page) {
  await page.evaluate((selector) => {
    const footer = document.querySelector(selector)!;
    Object.assign(window, {
      footer,
      footerParent: footer.parentNode,
      footerNext: footer.nextSibling,
    });
  }, FREE_FOOTER);
}

/** The kept footer is in its place, and is the only footer of the page */
function isFooterInPlace(page: Page) {
  return page.evaluate(() => {
    const { footer, footerParent, footerNext } = window as any;
    return (
      footer.parentNode === footerParent &&
      footer.nextSibling === footerNext &&
      document.querySelectorAll('.Infinite-Footer').length === 1
    );
  });
}

export default test.describe.parallel('License footer removed', () => {
  // the tests wait for a check of the footer (every second): more than the
  // 5 s local timeout on a busy machine
  test.describe.configure({ timeout: 15_000 });

  test('is put back at once, the same element in the same place', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await keepFooter(page);

    const { outOfPage, backAtOnce } = await page.evaluate(async () => {
      const { footer } = window as any;
      footer.remove();
      const outOfPage = !footer.isConnected;
      // the MutationObserver's callback was queued by the removal, before
      // this: it has run. No task has run, so no check of the footer either
      await Promise.resolve();
      return { outOfPage, backAtOnce: footer.isConnected };
    });
    expect(outOfPage).toBe(true);
    expect(backAtOnce).toBe(true);
    expect(await isFooterInPlace(page)).toBe(true);
    await expect(page.locator(FREE_FOOTER)).toBeVisible();
    await expect(page.locator(FREE_FOOTER)).toHaveText(
      'Powered by Infinite Table',
    );
  });

  test('is put back by the check every second, without its observer', async ({
    page,
  }) => {
    await page.addInitScript(recordMutationObservers);
    await page.waitForInfinite();
    await keepFooter(page);

    const backAtOnce = await page.evaluate(async () => {
      const { footer, footerParent, observersOf } = window as any;
      for (const observer of observersOf(footerParent)) {
        observer.disconnect();
      }
      footer.remove();
      await Promise.resolve();
      return footer.isConnected;
    });
    expect(backAtOnce).toBe(false);

    await expect
      .poll(() => isFooterInPlace(page), { timeout: 1500, intervals: [100] })
      .toBe(true);
  });

  test('is put back at once when moved elsewhere in the page', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await keepFooter(page);

    const backAtOnce = await page.evaluate(async () => {
      const { footer } = window as any;
      const hidden = document.createElement('div');
      hidden.style.display = 'none';
      document.body.appendChild(hidden);

      const back: Record<string, boolean> = {};
      for (const [name, place] of [
        ['head', document.head],
        ['hidden element', hidden],
      ] as const) {
        place.appendChild(footer);
        // its observer saw it leave the grid: it has run, no task has
        await Promise.resolve();
        back[name] = footer.parentNode !== place && footer.isConnected;
      }
      hidden.remove();
      return back;
    });
    expect(backAtOnce).toEqual({ head: true, 'hidden element': true });
    expect(await isFooterInPlace(page)).toBe(true);
    await expect(page.locator(FREE_FOOTER)).toBeVisible();

    // and the grid can still take it out
    await page.getByRole('button', { name: 'Set a valid key' }).click();
    await expect(page.locator('.Infinite-Footer')).toHaveCount(0);
    await expect(page.locator('.InfiniteColumnCell').first()).toBeVisible();
    expect(page.getConsoleErrors()).toEqual([]);
  });

  test('is put back at once each time it is taken out, in tasks of their own', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await keepFooter(page);

    const notBack = await page.evaluate(async () => {
      const { footer } = window as any;
      let notBack = 0;
      // more times than it is put back at once in one task
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve));
        footer.remove();
        await Promise.resolve();
        if (!footer.isConnected) {
          notBack++;
        }
      }
      return notBack;
    });
    expect(notBack).toBe(0);
    expect(await isFooterInPlace(page)).toBe(true);
  });

  test('a valid key set later removes it, and it stays removed', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await keepFooter(page);

    // taken out and put back first: the grid still owns the element
    await page.evaluate(() => (window as any).footer.remove());
    await expect.poll(() => isFooterInPlace(page)).toBe(true);

    await page.getByRole('button', { name: 'Set a valid key' }).click();
    await expect(page.locator('.Infinite-Footer')).toHaveCount(0);

    // after more than one check
    await page.waitForTimeout(1500);
    await expect(page.locator('.Infinite-Footer')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).footer.isConnected)).toBe(
      false,
    );
    expect(page.getConsoleErrors()).toEqual([]);
  });

  test('an unmounted grid leaves no footer, and nothing that checks it', async ({
    page,
  }) => {
    await page.addInitScript(recordMutationObservers);
    await page.waitForInfinite();
    await keepFooter(page);

    expect(
      await page.evaluate(() => {
        const { footerParent, observersOf } = window as any;
        return observersOf(footerParent).length;
      }),
    ).toBe(1);

    await page.getByRole('button', { name: 'Unmount the grid' }).click();
    await expect(page.locator('.InfiniteColumnCell')).toHaveCount(0);
    await expect(page.locator('.Infinite-Footer')).toHaveCount(0);

    // no observer left on the element the footer was in
    expect(
      await page.evaluate(() => {
        const { footerParent, observersOf } = window as any;
        return observersOf(footerParent).length;
      }),
    ).toBe(0);

    // and no check: with that element back in the page, nothing restyles
    // the old footer or puts it back
    await page.evaluate(() => {
      const { footer, footerParent } = window as any;
      document.body.appendChild(footerParent);
      if (footer.parentNode !== footerParent) {
        footerParent.appendChild(footer);
      }
      footer.style.setProperty('background', 'red', 'important');
      footer.remove();
    });
    await page.waitForTimeout(1500);
    expect(
      await page.evaluate(() => {
        const { footer } = window as any;
        return {
          connected: footer.isConnected,
          background: footer.style.getPropertyValue('background'),
        };
      }),
    ).toEqual({ connected: false, background: 'red' });
    await page.evaluate(() => (window as any).footerParent.remove());
  });
});

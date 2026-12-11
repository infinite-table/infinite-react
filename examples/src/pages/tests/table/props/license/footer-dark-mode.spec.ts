import { test, expect } from '@testing';

import {
  FOOTER_COLORS,
  FREE_FOOTER,
  INVALID_FOOTER,
  getFooterColors,
  recordFooterStyleSets,
} from './licenseFooterTesting';

/**
 * What an app could write to hide or restyle the footer, with `!important`.
 * The license check puts the footer's styles back inline, with `!important`:
 * inline `!important` wins over the app's `!important` rules.
 */
const APP_STYLESHEET = `
  .Infinite-Footer {
    background: red !important;
    color: transparent !important;
    -webkit-text-fill-color: transparent !important;
    position: absolute !important;
    top: -9999px !important;
    height: 0 !important;
    min-height: 0 !important;
    max-height: 0 !important;
    overflow: hidden !important;
    clip-path: inset(50%) !important;
    transform: scale(0) !important;
    opacity: 0 !important;
    z-index: -1 !important;
    transition: all 1000s !important;
  }
  .Infinite-Footer a {
    color: red !important;
    visibility: hidden !important;
    opacity: 0 !important;
    -webkit-text-fill-color: transparent !important;
    font-size: 0 !important;
  }
`;

export default test.describe.parallel('License footer in dark mode', () => {
  // the tests that change the styles wait for a check of the footer (every
  // second), once per footer: more than the 5 s local timeout on a busy
  // machine
  test.describe.configure({ timeout: 15_000 });

  test('has the dark colours when a parent has the dark mode className', async ({
    page,
  }) => {
    // the className wins over the color scheme of the OS
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();

    // already when the grid is ready, not after a check of the footer
    expect(await getFooterColors(page.locator(FREE_FOOTER))).toEqual(
      FOOTER_COLORS.free.dark,
    );
    expect(await getFooterColors(page.locator(INVALID_FOOTER))).toEqual(
      FOOTER_COLORS.invalid.dark,
    );
  });

  test('an app stylesheet cannot hide, move or restyle it', async ({
    page,
  }) => {
    await page.waitForInfinite();

    for (const [selector, colors] of [
      [FREE_FOOTER, FOOTER_COLORS.free.dark],
      [INVALID_FOOTER, FOOTER_COLORS.invalid.dark],
    ] as const) {
      const footer = page.locator(selector);
      await expect(footer).toBeVisible();
      const box = await footer.boundingBox();
      const linkBox = await footer.locator('a').boundingBox();

      expect(box!.height).toBeGreaterThan(0);
      expect(linkBox!.height).toBeGreaterThan(0);

      const style = await page.addStyleTag({ content: APP_STYLESHEET });

      // the license check puts the styles back every second
      await expect
        .poll(() => getFooterColors(footer), {
          timeout: 1500,
          intervals: [100],
        })
        .toEqual(colors);

      expect(
        await footer.evaluate((node: HTMLElement) => {
          const footerStyle = getComputedStyle(node);
          const linkStyle = getComputedStyle(node.querySelector('a')!);
          return {
            position: footerStyle.position,
            top: footerStyle.top,
            overflow: footerStyle.overflow,
            clipPath: footerStyle.clipPath,
            transform: footerStyle.transform,
            opacity: footerStyle.opacity,
            zIndex: footerStyle.zIndex,
            transition: footerStyle.transitionDuration,
            maxHeight: footerStyle.maxHeight,
            linkVisibility: linkStyle.visibility,
            linkOpacity: linkStyle.opacity,
            linkFontSize: linkStyle.fontSize,
          };
        }),
      ).toEqual({
        position: 'relative',
        top: '0px',
        overflow: 'visible',
        clipPath: 'none',
        transform: 'none',
        opacity: '1',
        zIndex: 'auto',
        transition: '0s',
        maxHeight: 'none',
        linkVisibility: 'visible',
        linkOpacity: '1',
        linkFontSize: '13.6px',
      });

      // in its place, with its size
      await expect(footer).toBeVisible();
      await expect(footer.locator('a')).toBeVisible();
      expect(await footer.boundingBox()).toEqual(box);
      expect(await footer.locator('a').boundingBox()).toEqual(linkBox);

      await style.evaluate((node) => (node as HTMLStyleElement).remove());
    }
  });

  test('keeps the height that the line height of the app gives it', async ({
    page,
    browserName,
  }) => {
    await page.waitForInfinite();

    const footer = page.locator(FREE_FOOTER);
    // the license check has put its styles on the footer
    await expect
      .poll(() =>
        footer.evaluate((node: HTMLElement) =>
          node.style.getPropertyPriority('min-height'),
        ),
      )
      .toBe('important');

    // a line height below 1: the footer is as tall as its line and padding
    await page.addStyleTag({
      content: '.Infinite-Footer { line-height: 0.9 }',
    });

    const { height, lineAndPadding } = await footer.evaluate(
      (node: HTMLElement) => {
        const style = getComputedStyle(node);
        return {
          height: node.getBoundingClientRect().height,
          lineAndPadding:
            parseFloat(style.lineHeight) +
            parseFloat(style.paddingTop) +
            parseFloat(style.paddingBottom),
        };
      },
    );
    // WebKit rounds the height of the line to a pixel: there, within half a
    // pixel. A taller min-height would add at least a pixel
    expect(height).toBeCloseTo(
      lineAndPadding,
      browserName === 'webkit' ? 0 : 1,
    );
  });

  test('styles set on the footer element are put back within a second', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const footer = page.locator(FREE_FOOTER);
    await expect(footer).toBeVisible();
    const box = await footer.boundingBox();

    await footer.evaluate((node: HTMLElement) => {
      node.style.setProperty('background', 'red', 'important');
      node.style.setProperty('color', 'transparent', 'important');
      node.style.setProperty('position', 'absolute', 'important');
      node.style.setProperty('top', '-9999px', 'important');
      node.style.setProperty('height', '0px', 'important');
      node.style.setProperty('clip-path', 'inset(50%)', 'important');
      const link = node.querySelector('a')!;
      link.style.setProperty('visibility', 'hidden', 'important');
      link.style.setProperty('opacity', '0', 'important');
      link.style.setProperty(
        '-webkit-text-fill-color',
        'transparent',
        'important',
      );
    });

    // the license check puts the styles back every second, all at once
    await expect
      .poll(() => getFooterColors(footer), {
        timeout: 1500,
        intervals: [100],
      })
      .toEqual(FOOTER_COLORS.free.dark);
    expect(
      await footer.evaluate((node: HTMLElement) => {
        const linkStyle = getComputedStyle(node.querySelector('a')!);
        return {
          clipPath: getComputedStyle(node).clipPath,
          linkVisibility: linkStyle.visibility,
          linkOpacity: linkStyle.opacity,
        };
      }),
    ).toEqual({
      clipPath: 'none',
      linkVisibility: 'visible',
      linkOpacity: '1',
    });
    expect(await footer.boundingBox()).toEqual(box);
  });

  test('a check that finds the styles in place sets none of them again', async ({
    page,
  }) => {
    await recordFooterStyleSets(page);
    await page.waitForInfinite();

    // the first checks have put the dark styles on both footers
    for (const selector of [FREE_FOOTER, INVALID_FOOTER]) {
      await expect
        .poll(() => getFooterColors(page.locator(selector)))
        .toEqual(
          FOOTER_COLORS[selector === FREE_FOOTER ? 'free' : 'invalid'].dark,
        );
    }
    await page.waitForTimeout(100);

    // two checks of each footer, which find nothing to change
    const sets = await page.evaluate(async () => {
      (window as any).footerStyleSets = [];
      await new Promise((resolve) => setTimeout(resolve, 2200));
      return (window as any).footerStyleSets;
    });
    expect(sets).toEqual([]);
  });
});

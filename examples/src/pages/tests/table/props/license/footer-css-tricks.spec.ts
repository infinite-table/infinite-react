import { test, expect, Locator } from '@testing';

import { FREE_FOOTER } from './licenseFooterTesting';

/** An empty image: as `content`, it replaces what an element shows */
const EMPTY_IMAGE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E")`;

type Trick = {
  /** the app stylesheet, with `!important` */
  css: string;
  /** computed styles of the footer and the link once the check has run */
  footer?: Record<string, string>;
  link?: Record<string, string>;
  /**
   * false when the footer can look different afterwards: the outline of the
   * link stays (it shows the keyboard focus)
   */
  looksTheSame?: boolean;
};

/**
 * CSS that would hide the text of the footer or of its link. The license
 * check puts its own values back inline, with `!important`, and inline
 * `!important` wins over the app's `!important` rules.
 */
const TRICKS: Record<string, Trick> = {
  'letter-spacing': {
    css: `.Infinite-Footer, .Infinite-Footer a { letter-spacing: -1em !important; }`,
    footer: { letterSpacing: 'normal' },
    link: { letterSpacing: 'normal' },
  },
  'word-spacing': {
    css: `.Infinite-Footer, .Infinite-Footer a { word-spacing: -100px !important; }`,
    footer: { wordSpacing: '0px' },
    link: { wordSpacing: '0px' },
  },
  'font-size-adjust': {
    css: `.Infinite-Footer, .Infinite-Footer a { font-size-adjust: 0.01 !important; }`,
    footer: { fontSizeAdjust: 'none' },
    link: { fontSizeAdjust: 'none' },
  },
  '-webkit-text-stroke': {
    css: `.Infinite-Footer, .Infinite-Footer a { -webkit-text-stroke: 4px white !important; }`,
    footer: { webkitTextStrokeWidth: '0px' },
    link: { webkitTextStrokeWidth: '0px' },
  },
  'text-shadow': {
    // the shadow of the link, in the footer's background, over "Powered by"
    css: `.Infinite-Footer, .Infinite-Footer a { text-shadow: -60px 0 0 white, -30px 0 0 white !important; }`,
    footer: { textShadow: 'none' },
    link: { textShadow: 'none' },
  },
  content: {
    css: `.Infinite-Footer, .Infinite-Footer a { content: ${EMPTY_IMAGE} !important; }`,
    footer: { content: 'normal' },
    link: { content: 'normal' },
  },
  'outline on the footer': {
    // an outline is drawn over the content
    css: `.Infinite-Footer { outline: 100px solid white !important; outline-offset: -100px !important; }`,
    footer: { outlineStyle: 'none' },
  },
  'outline over the text of the link': {
    css: `.Infinite-Footer a { outline: 20px solid white !important; outline-offset: -20px !important; }`,
    // drawn around the link, not over its text; it stays, as the focus ring
    link: { outlineOffset: '0px', outlineStyle: 'solid' },
    looksTheSame: false,
  },
};

function getStyles(element: Locator, names: string[]) {
  return element.evaluate((node, names) => {
    const style = getComputedStyle(node) as any;
    return Object.fromEntries(names.map((name) => [name, style[name]]));
  }, names);
}

export default test.describe.parallel('License footer CSS tricks', () => {
  // each test waits for a check of the footer (every second): more than the
  // 5 s local timeout on a busy machine
  test.describe.configure({ timeout: 15_000 });

  for (const [name, trick] of Object.entries(TRICKS)) {
    test(`${name} is undone`, async ({ page }) => {
      await page.waitForInfinite();

      const footer = page.locator(FREE_FOOTER);
      const link = footer.locator('a');
      await expect(link).toBeVisible();
      const box = await footer.boundingBox();
      const linkBox = await link.boundingBox();
      const before = await footer.screenshot();

      await page.addStyleTag({ content: trick.css });

      for (const [element, expected] of [
        [footer, trick.footer],
        [link, trick.link],
      ] as const) {
        if (expected) {
          await expect
            .poll(() => getStyles(element, Object.keys(expected)), {
              timeout: 1500,
              intervals: [100],
            })
            .toEqual(expected);
        }
      }

      await expect(link).toBeVisible();
      await expect(footer).toHaveText('Powered by Infinite Table');
      expect(await footer.boundingBox()).toEqual(box);
      expect(await link.boundingBox()).toEqual(linkBox);
      if (trick.looksTheSame !== false) {
        expect((await footer.screenshot()).equals(before)).toBe(true);
      }
    });
  }

  test('the link keeps the focus ring of the browser', async ({ page }) => {
    await page.waitForInfinite();

    const focusRing = () =>
      page.evaluate(() => {
        const read = (link: HTMLElement) => {
          link.focus({ focusVisible: true } as FocusOptions);
          const style = getComputedStyle(link);
          return [
            style.outlineStyle,
            style.outlineWidth,
            style.outlineColor,
            style.outlineOffset,
          ].join(' ');
        };
        // a link the license check doesn't know about
        const other = document.createElement('a');
        other.href = '#';
        other.textContent = 'Other link';
        document.body.appendChild(other);
        const expected = read(other);
        other.remove();
        return {
          expected,
          footerLink: read(document.querySelector('.Infinite-Footer a')!),
        };
      });

    const { expected, footerLink } = await focusRing();
    expect(expected).not.toMatch(/^none /);
    expect(footerLink).toBe(expected);

    // after a check, with the link focused
    await page.waitForTimeout(1200);
    expect(
      await page.evaluate(() => {
        const style = getComputedStyle(
          document.querySelector('.Infinite-Footer a')!,
        );
        return [
          style.outlineStyle,
          style.outlineWidth,
          style.outlineColor,
          style.outlineOffset,
        ].join(' ');
      }),
    ).toBe(expected);
  });
});

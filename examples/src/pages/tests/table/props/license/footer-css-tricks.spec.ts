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
   * app styles in place before the footer is measured: what the trick
   * should leave it as (`direction` stays the app's)
   */
  baseCss?: string;
  /** false when the footer can look different afterwards */
  looksTheSame?: boolean;
  /** false when the footer and the link can have other boxes afterwards */
  sameBoxes?: boolean;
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
  'outline of the link without the focus': {
    // over its text, or around it, over "Powered by"
    css: `.Infinite-Footer a { outline: 2000px solid white !important; outline-offset: -20px !important; }`,
    link: { outlineStyle: 'none' },
  },
  'box shadow of the link without the focus': {
    css: `.Infinite-Footer a { box-shadow: 0 0 0 2000px white !important; }`,
    link: { boxShadow: 'none' },
  },
  'box shadow of the footer': {
    // inset, in the colour of the text: black on black
    css: `.Infinite-Footer { box-shadow: inset 0 0 0 200px black !important; }`,
    footer: { boxShadow: 'none' },
  },
  'text-decoration of the footer': {
    css: `.Infinite-Footer { text-decoration: line-through 30px white !important; }`,
    footer: { textDecorationLine: 'none' },
  },
  'border-image': {
    // fills the footer, or the link, in the colour of the text
    css: `.Infinite-Footer, .Infinite-Footer a { border-image: linear-gradient(black, black) 0 fill !important; }`,
    footer: { borderImageSource: 'none' },
    link: { borderImageSource: 'none' },
  },
  '-webkit-mask-box-image': {
    css: `.Infinite-Footer, .Infinite-Footer a { -webkit-mask-box-image: linear-gradient(transparent, transparent) !important; }`,
    footer: { webkitMaskBoxImageSource: 'none' },
    link: { webkitMaskBoxImageSource: 'none' },
  },
  contain: {
    // a box without the text, which is cut to it
    css: `.Infinite-Footer, .Infinite-Footer a { contain: size paint !important; }`,
    footer: { contain: 'none' },
    link: { contain: 'none' },
  },
  'container-type': {
    css: `.Infinite-Footer, .Infinite-Footer a { container-type: size !important; }`,
    footer: { containerType: 'normal' },
    link: { containerType: 'normal' },
  },
  columns: {
    css: `.Infinite-Footer, .Infinite-Footer a { columns: 200 !important; column-gap: 0 !important; }`,
    footer: { columnCount: 'auto', columnWidth: 'auto' },
    link: { columnCount: 'auto', columnWidth: 'auto' },
  },
  '-webkit-text-security': {
    css: `.Infinite-Footer, .Infinite-Footer a { -webkit-text-security: disc !important; }`,
    footer: { webkitTextSecurity: 'none' },
    link: { webkitTextSecurity: 'none' },
  },
  'unicode-bidi of the footer': {
    // the letters backwards. The footer keeps `direction: rtl`, as in a
    // right-to-left page
    baseCss: `.Infinite-Footer { direction: rtl !important; }`,
    css: `.Infinite-Footer { unicode-bidi: bidi-override !important; }`,
    footer: { unicodeBidi: 'isolate' },
  },
  'unicode-bidi of the link': {
    css: `.Infinite-Footer a { unicode-bidi: bidi-override !important; direction: rtl !important; }`,
    link: { unicodeBidi: 'normal' },
  },
  'writing-mode': {
    css: `.Infinite-Footer, .Infinite-Footer a { writing-mode: vertical-rl !important; }`,
    footer: { writingMode: 'horizontal-tb' },
    link: { writingMode: 'horizontal-tb' },
  },
  '-webkit-box-reflect': {
    // a mirror image of the link over "Powered by"
    css: `.Infinite-Footer a { -webkit-box-reflect: left 0 !important; }`,
    link: { webkitBoxReflect: 'none' },
  },
  'font size of the page': {
    // rem: the footer is 0.85rem, and not below 8px
    css: `html { font-size: 1px !important; }`,
    footer: { fontSize: '8px' },
    looksTheSame: false,
    sameBoxes: false,
  },
};

/**
 * Styles a browser doesn't have: the trick does nothing there, and the spec
 * only checks that the footer looks the same. Every other style named above
 * must be there, so a misspelled name fails in every browser
 */
const STYLES_THE_BROWSER_LACKS: Record<string, string[]> = {
  firefox: ['webkitMaskBoxImageSource', 'webkitBoxReflect'],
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
    test(`${name} is undone`, async ({ page, browserName }) => {
      await page.waitForInfinite();
      if (trick.baseCss) {
        await page.addStyleTag({ content: trick.baseCss });
      }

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
          const lacks = STYLES_THE_BROWSER_LACKS[browserName] ?? [];
          const names = Object.keys(expected).filter(
            (name) => !lacks.includes(name),
          );
          await expect
            .poll(() => getStyles(element, names), {
              timeout: 1500,
              intervals: [100],
            })
            .toEqual(
              Object.fromEntries(names.map((name) => [name, expected[name]])),
            );
        }
      }

      await expect(link).toBeVisible();
      await expect(footer).toHaveText('Powered by Infinite Table');
      if (trick.sameBoxes !== false) {
        expect(await footer.boundingBox()).toEqual(box);
        expect(await link.boundingBox()).toEqual(linkBox);
      }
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
        // a link the license check doesn't know about, in the colour of the
        // footer link: Firefox draws the ring in the colour of the text
        const other = document.createElement('a');
        other.href = '#';
        other.textContent = 'Other link';
        other.style.color = getComputedStyle(
          document.querySelector('.Infinite-Footer a')!,
        ).color;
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

  test('the link keeps the focus ring of the app, and has none without the focus', async ({
    page,
  }) => {
    await page.waitForInfinite();
    // a focus ring drawn inside the link, and a shadow around it
    await page.addStyleTag({
      content: `a:focus-visible { outline: 3px solid rgb(37, 99, 235) !important; outline-offset: -3px !important; box-shadow: rgb(147, 197, 253) 0px 0px 0px 4px !important; }`,
    });
    await page.waitForTimeout(1200);

    const ring = (selector: string) =>
      page.evaluate((selector) => {
        const style = getComputedStyle(document.querySelector(selector)!);
        return [
          style.outlineStyle,
          style.outlineWidth,
          style.outlineColor,
          style.outlineOffset,
          style.boxShadow,
        ].join(' ');
      }, selector);
    const focus = (selector: string) =>
      page.evaluate((selector) => {
        (document.querySelector(selector) as HTMLElement).focus({
          focusVisible: true,
        } as FocusOptions);
      }, selector);

    // a link the license check doesn't know about
    await page.evaluate(() => {
      const other = document.createElement('a');
      other.href = '#';
      other.id = 'other-link';
      other.textContent = 'Other link';
      document.body.appendChild(other);
    });
    await focus('#other-link');
    const expected = await ring('#other-link');
    expect(expected).toBe(
      'solid 3px rgb(37, 99, 235) -3px rgb(147, 197, 253) 0px 0px 0px 4px',
    );

    // at once, as it gets the focus
    await focus('.Infinite-Footer a');
    expect(await ring('.Infinite-Footer a')).toBe(expected);

    // after a check, with the focus
    await page.waitForTimeout(1200);
    expect(await ring('.Infinite-Footer a')).toBe(expected);

    // and none at once without the focus
    await focus('#other-link');
    expect(await ring('.Infinite-Footer a')).toMatch(/^none .* none$/);
  });
});

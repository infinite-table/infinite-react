import type { Locator, Page } from '@testing';

type FooterColors = {
  background: string;
  color: string;
  link: string;
};

/**
 * The colours of the license footer (`LICENSE_FOOTER_COLORS` in
 * licenseFooterShared.ts), as the browser computes them.
 */
export const FOOTER_COLORS: Record<
  'free' | 'invalid',
  Record<'light' | 'dark', FooterColors>
> = {
  free: {
    light: {
      background: 'rgb(255, 255, 255)',
      color: 'rgb(0, 0, 0)',
      link: 'rgb(0, 0, 0)',
    },
    dark: {
      background: 'rgb(24, 24, 27)',
      color: 'rgb(244, 244, 245)',
      link: 'rgb(255, 255, 255)',
    },
  },
  invalid: {
    light: {
      background: 'rgb(254, 226, 226)',
      color: 'rgb(153, 27, 27)',
      link: 'rgb(153, 27, 27)',
    },
    dark: {
      background: 'rgb(69, 10, 10)',
      color: 'rgb(254, 202, 202)',
      link: 'rgb(254, 226, 226)',
    },
  },
};

/** The "Powered by" footer, without a license key */
export const FREE_FOOTER = '.Infinite-Footer:not(.Infinite-Footer--invalid)';
/** The footer of a grid with an invalid license key */
export const INVALID_FOOTER = '.Infinite-Footer--invalid';

/**
 * The colours the footer and its link are painted with: the text with
 * `-webkit-text-fill-color`, which is `color` unless something changes it.
 */
export function getFooterColors(footer: Locator): Promise<FooterColors> {
  return footer.evaluate((node: HTMLElement) => {
    const style = getComputedStyle(node);
    const link = getComputedStyle(node.querySelector('a')!);
    const painted = (color: string, fill: string) =>
      color === fill ? color : `${color} (painted ${fill})`;
    return {
      background: style.backgroundColor,
      color: painted(style.color, style.webkitTextFillColor),
      link: painted(link.color, link.webkitTextFillColor),
    };
  });
}

/**
 * Takes the mode className off <html> and <body>: the <body> of the React
 * examples app has `infinite-theme-mode--dark`. Then the grids follow the
 * color scheme of the OS, unless a parent of theirs has a mode className.
 */
export async function removePageModeClassName(page: Page) {
  await page.evaluate(() => {
    for (const element of [document.documentElement, document.body]) {
      element.classList.remove(
        'infinite-theme-mode--dark',
        'infinite-theme-mode--light',
      );
    }
  });
}

/**
 * Records what the page sets with `style.setProperty` on the footers and
 * their links, in `window.footerStyleSets`. An init script: call it before
 * the page loads.
 */
export function recordFooterStyleSets(page: Page) {
  return page.addInitScript(() => {
    const { setProperty } = CSSStyleDeclaration.prototype;
    (window as any).footerStyleSets = [];
    CSSStyleDeclaration.prototype.setProperty = function (
      name: string,
      value: string | null,
      priority?: string,
    ) {
      const element = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.Infinite-Footer, .Infinite-Footer a',
        ),
      ).find((element) => element.style === this);
      if (element) {
        (window as any).footerStyleSets.push(
          `${element.tagName.toLowerCase()} ${name}: ${value}`,
        );
      }
      return setProperty.call(this, name, value, priority);
    };
  });
}

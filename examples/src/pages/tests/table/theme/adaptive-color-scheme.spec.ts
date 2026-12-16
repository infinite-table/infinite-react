import { test, expect, Page } from '@testing';

const DEFAULT_LIGHT_BG = 'rgb(255, 255, 255)'; // white
const DEFAULT_DARK_BG = 'rgb(16, 20, 25)'; // #101419
const OCEAN_LIGHT_BG = 'rgb(209, 232, 252)'; // #d1e8fc
const OCEAN_DARK_BG = 'rgb(3, 44, 79)'; // #032c4f
const FOOTER_LIGHT_BG = 'rgb(255, 255, 255)';
const FOOTER_DARK_BG = 'rgb(24, 24, 27)';

async function readSection(
  page: Page,
  section: 'default' | 'ocean' | 'scoped-dark',
) {
  return await page.evaluate((section) => {
    const grid = document.querySelector(`[data-name="${section}"] .Infinite`)!;
    const style = getComputedStyle(grid);
    return {
      background: style.backgroundColor,
      colorScheme: style.colorScheme,
      themeMode: style.getPropertyValue('--infinite-theme-mode').trim(),
    };
  }, section);
}

async function expectDefaultFooterBg(page: Page, expected: string) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const footer = document.querySelector(
            '[data-name="default"] [role="note"]',
          )!;
          return getComputedStyle(footer).backgroundColor;
        }),
      { timeout: 2000, intervals: [100] },
    )
    .toBe(expected);
}

export default test.describe('Adaptive color-scheme theming', () => {
  test.describe.configure({ timeout: 15_000 });

  test('follows OS prefers-color-scheme and scoped color-scheme containers', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();

    expect(await readSection(page, 'default')).toEqual({
      background: DEFAULT_LIGHT_BG,
      colorScheme: 'light dark',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'ocean')).toEqual({
      background: OCEAN_LIGHT_BG,
      colorScheme: 'light dark',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'scoped-dark')).toEqual({
      background: DEFAULT_DARK_BG,
      colorScheme: 'dark',
      themeMode: 'auto',
    });

    await page.emulateMedia({ colorScheme: 'dark' });

    expect((await readSection(page, 'default')).background).toBe(
      DEFAULT_DARK_BG,
    );
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_DARK_BG);
    expect((await readSection(page, 'scoped-dark')).background).toBe(
      DEFAULT_DARK_BG,
    );
  });

  test('follows a host site color-scheme without Infinite mode classes', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();

    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent =
        '.my-host-dark { color-scheme: dark; } .my-host-light { color-scheme: light; }';
      document.head.appendChild(style);
      document.documentElement.classList.add('my-host-dark');
    });

    expect(await readSection(page, 'default')).toEqual({
      background: DEFAULT_DARK_BG,
      colorScheme: 'dark',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'ocean')).toEqual({
      background: OCEAN_DARK_BG,
      colorScheme: 'dark',
      themeMode: 'auto',
    });
    await expectDefaultFooterBg(page, FOOTER_DARK_BG);

    // Even under OS dark mode, a host `color-scheme: light` keeps grids light.
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => {
      document.documentElement.classList.replace(
        'my-host-dark',
        'my-host-light',
      );
    });

    expect(await readSection(page, 'default')).toEqual({
      background: DEFAULT_LIGHT_BG,
      colorScheme: 'light',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'ocean')).toEqual({
      background: OCEAN_LIGHT_BG,
      colorScheme: 'light',
      themeMode: 'auto',
    });
    await expectDefaultFooterBg(page, FOOTER_LIGHT_BG);
  });

  test('follows common host dark/light selectors as fallback without color-scheme', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();

    await page.evaluate(() => document.documentElement.classList.add('dark'));
    expect((await readSection(page, 'default')).background).toBe(
      DEFAULT_DARK_BG,
    );
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_DARK_BG);
    await expectDefaultFooterBg(page, FOOTER_DARK_BG);

    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    expect((await readSection(page, 'default')).background).toBe(
      DEFAULT_DARK_BG,
    );
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_DARK_BG);

    // Under dark OS with bare `html { color-scheme: dark }` boilerplate,
    // `data-theme="light"` still keeps grids light.
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent =
        '@media (prefers-color-scheme: dark) { html { color-scheme: dark; } }';
      document.head.appendChild(style);
      document.documentElement.setAttribute('data-theme', 'light');
    });
    expect((await readSection(page, 'default')).background).toBe(
      DEFAULT_LIGHT_BG,
    );
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_LIGHT_BG);
    await expectDefaultFooterBg(page, FOOTER_LIGHT_BG);
  });

  test('explicit infinite-theme-mode--* classes beat host color-scheme and selectors', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForInfinite();

    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = 'html.dark { color-scheme: dark; }';
      document.head.appendChild(style);
      document.documentElement.classList.add('dark');
    });
    expect((await readSection(page, 'default')).background).toBe(
      DEFAULT_DARK_BG,
    );
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_DARK_BG);

    // Explicit `infinite-theme-mode--light` on a container overrides host dark.
    await page.evaluate(() => {
      document
        .querySelector('[data-name="default"]')!
        .classList.add('infinite-theme-mode--light');
    });
    expect(await readSection(page, 'default')).toEqual({
      background: DEFAULT_LIGHT_BG,
      colorScheme: 'light',
      themeMode: 'auto',
    });
    expect((await readSection(page, 'ocean')).background).toBe(OCEAN_DARK_BG);

    // Explicit `infinite-theme-mode--light` on `<html>` overrides `html.dark`,
    // while a scoped `color-scheme: dark` container still renders dark.
    await page.evaluate(() => {
      document
        .querySelector('[data-name="default"]')!
        .classList.remove('infinite-theme-mode--light');
      document.documentElement.classList.add('infinite-theme-mode--light');
    });
    expect(await readSection(page, 'default')).toEqual({
      background: DEFAULT_LIGHT_BG,
      colorScheme: 'light',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'ocean')).toEqual({
      background: OCEAN_LIGHT_BG,
      colorScheme: 'light',
      themeMode: 'auto',
    });
    expect(await readSection(page, 'scoped-dark')).toEqual({
      background: DEFAULT_DARK_BG,
      colorScheme: 'dark',
      themeMode: 'auto',
    });
  });

  test('user :root light-dark() overrides work inside explicit infinite-theme-mode--dark', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForInfinite();

    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent =
        ':root { --infinite-background: light-dark(rgb(250, 250, 250), rgb(17, 19, 23)); }';
      document.head.appendChild(style);
      document
        .querySelector('[data-name="default"]')!
        .classList.add('infinite-theme-mode--dark');
    });

    expect((await readSection(page, 'default')).background).toBe(
      'rgb(17, 19, 23)',
    );
  });
});

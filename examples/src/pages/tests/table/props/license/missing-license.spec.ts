import { test, expect } from '@testing';

const WHITE = 'rgb(255, 255, 255)';
const BLACK = 'rgb(0, 0, 0)';

export default test.describe.parallel('Missing license', () => {
  test('shows the "Powered by" footer, not the invalid license one', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const footer = page.locator('.Infinite-Footer');

    await expect(footer).toBeVisible();
    await expect(footer).not.toHaveClass(/Infinite-Footer--invalid/);
    await expect(footer).toHaveText('Powered by Infinite Table');
    await expect(footer).toHaveCSS('background-color', WHITE);
    await expect(footer).toHaveCSS('color', BLACK);

    const link = footer.locator('a');
    await expect(link).toHaveAttribute('href', 'https://infinite-table.com');
    await expect(link).toBeVisible();
  });

  test('warns that there is no valid license, without a console error', async ({
    page,
  }) => {
    const warnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'warning') {
        warnings.push(msg.text());
      }
    });

    await page.waitForInfinite();

    expect(warnings.join('\n')).toContain(
      "You don't have a valid Infinite Table license",
    );
    expect(page.getConsoleErrors().join('\n')).not.toContain(
      'Infinite Table license',
    );
  });
});

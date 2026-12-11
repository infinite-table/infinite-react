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

  test('says that the footer is a license notice', async ({ page }) => {
    await page.waitForInfinite();

    const footer = page.getByRole('note', {
      name: 'Infinite Table license notice',
    });
    await expect(footer).toHaveClass(/Infinite-Footer/);
    await expect(footer).toHaveAttribute(
      'title',
      'License notice: Infinite Table is free to use as long as this footer stays visible and unaltered.',
    );
  });

  test('logs the free usage note as info, without a console warning or error', async ({
    page,
  }) => {
    const messages: { type: string; text: string }[] = [];
    page.on('console', (msg) => {
      messages.push({ type: msg.type(), text: msg.text() });
    });

    await page.waitForInfinite();

    const about = (text: string) =>
      messages.filter((msg) => msg.text.includes(text));

    expect(about('Infinite Table free version').map((m) => m.type)).toEqual(
      ['info'],
    );
    expect(about('valid Infinite Table license')).toEqual([]);
    expect(page.getConsoleErrors().join('\n')).not.toContain('Infinite Table');
  });
});

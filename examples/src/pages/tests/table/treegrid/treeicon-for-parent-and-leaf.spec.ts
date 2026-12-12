import { test, expect, Page } from '@testing';

/** the node paths of the icons that match the selector, sorted */
async function iconPaths(page: Page, selector: string) {
  const paths = await page.$$eval(selector, (icons) =>
    icons.map((icon) => icon.getAttribute('data-path')),
  );
  return paths.sort();
}

export default test.describe('Tree icons for parent and leaf nodes', () => {
  test('renderTreeIconForParentNode and renderTreeIconForLeafNode render their nodes', async ({
    page,
  }) => {
    await page.waitForInfinite();

    expect(await iconPaths(page, '.parent-icon')).toEqual(['1', '1/3']);
    expect(await iconPaths(page, '.leaf-icon')).toEqual([
      '1/2',
      '1/3/5',
      '1/7',
    ]);

    // the parent icon gets toggleCurrentTreeNode
    await page.click('.parent-icon[data-path="1/3"]');

    await expect
      .poll(() => iconPaths(page, '.leaf-icon'))
      .toEqual(['1/2', '1/7']);
    expect(await iconPaths(page, '.parent-icon')).toEqual(['1', '1/3']);
  });

  test('they take precedence over renderTreeIcon, which renders the other nodes', async ({
    page,
  }) => {
    await page.waitForInfinite();

    expect(await iconPaths(page, '.type-parent-icon')).toEqual(['1', '1/3']);
    expect(await iconPaths(page, '.any-node-icon')).toEqual([
      '1/2',
      '1/3/5',
      '1/7',
    ]);
  });
});

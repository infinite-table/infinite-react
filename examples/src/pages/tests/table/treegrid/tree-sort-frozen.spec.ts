import { test, expect } from '@testing';

const DATA_ORDER = [
  '50',
  '30',
  '20',
  '5',
  '40',
  '3',
  '70',
  '9',
  '1',
  '2',
  '10',
  '8',
  '6',
  '7',
];
const ASC = [
  '2',
  '10',
  '6',
  '7',
  '8',
  '50',
  '3',
  '30',
  '5',
  '20',
  '40',
  '70',
  '1',
  '9',
];
const DESC = [
  '50',
  '70',
  '9',
  '1',
  '30',
  '40',
  '20',
  '5',
  '3',
  '10',
  '8',
  '7',
  '6',
  '2',
];

// the ids of every level of the data in the page, by parent id
const getDataLevels = (page: any) =>
  page.evaluate(() => {
    const result: Record<string, string[]> = {};
    const visit = (nodes: any[], parentId: string) => {
      result[parentId] = nodes.map((node) => node.id);
      nodes.forEach((node) => {
        if (node.children) {
          visit(node.children, node.id);
        }
      });
    };
    visit((globalThis as any).treeData, '');
    return result;
  });

export default test.describe('Tree sorting, frozen data', () => {
  test('a header click sorts every level of a frozen tree, and the data stays as given', async ({
    page,
    tableModel,
  }) => {
    await page.waitForInfinite();

    const dataLevels = {
      '': ['1', '10', '11'],
      '1': ['2', '6', '7'],
      '2': ['3', '4', '5'],
      '7': ['8', '9'],
      '11': ['12', '13', '14'],
    };
    expect(await getDataLevels(page)).toEqual(dataLevels);

    const sizeCol = tableModel.withColumn('size');
    expect(await sizeCol.getValues()).toEqual(DATA_ORDER);

    await sizeCol.clickToSort();
    await expect.poll(() => sizeCol.getValues()).toEqual(ASC);

    await sizeCol.clickToSort();
    await expect.poll(() => sizeCol.getValues()).toEqual(DESC);

    await sizeCol.clickToSort();
    await expect.poll(() => sizeCol.getValues()).toEqual(DATA_ORDER);

    expect(await getDataLevels(page)).toEqual(dataLevels);
    expect(page.getConsoleErrors()).toEqual([]);
  });
});

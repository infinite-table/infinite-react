import { test, expect } from '@testing';

import {
  exportExcelWithGroupCells,
  readBook,
  readDownload,
  readHeaderGroupsFromDom,
  rowValues,
} from './exportSpecUtils';

test.describe('Export: column groups with pinned columns', () => {
  test('groups are split at the start and end pinned boundaries, and the pinned start columns are frozen', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const dom = await readHeaderGroupsFromDom(page);
    expect(dom.columnIds).toEqual([
      'id',
      'firstName',
      'lastName',
      'age',
      'city',
      'streetName',
      'country',
    ]);
    // `all` is cut in three by the two pinned boundaries
    expect(dom.ids.filter((id) => id.startsWith('all,'))).toEqual([
      'all,country',
      'all,id,firstName',
      'all,lastName,age,city,streetName',
    ]);
    expect(dom.merges).toEqual(['A1:B1', 'A2:B2', 'C1:F1', 'E2:F2']);

    const { book, groupCells } = await exportExcelWithGroupCells(page);
    const sheet = book.sheets[0];

    expect([...sheet.merges].sort()).toEqual(dom.merges);
    expect(groupCells.map((g) => g.id).sort()).toEqual(dom.ids);

    expect(rowValues(sheet, 1, 7)).toEqual([
      'All',
      null,
      'All',
      null,
      null,
      null,
      'All',
    ]);
    expect(rowValues(sheet, 2, 7)).toEqual([
      'Person',
      null,
      'Person',
      null,
      'Place',
      null,
      'Place',
    ]);
    expect(rowValues(sheet, 3, 7)).toEqual([
      'Id',
      'First name',
      'Last name',
      'Age',
      'City',
      'Street name',
      'Country',
    ]);

    // the header rows and the two start-pinned columns are frozen
    expect(sheet.pane).toMatchObject({
      xSplit: '2',
      ySplit: '3',
      topLeftCell: 'C4',
      state: 'frozen',
    });
  });

  test('the Export button downloads the same layout', async ({ page }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('pinned-groups.xlsx');
    const sheet = readBook(bytes).sheets[0];
    expect([...sheet.merges].sort()).toEqual([
      'A1:B1',
      'A2:B2',
      'C1:F1',
      'E2:F2',
    ]);
    expect(sheet.pane).toMatchObject({ xSplit: '2', ySplit: '3' });
    expect(rowValues(sheet, 4, 7)).toEqual([
      1,
      'Ana',
      'Popescu',
      31,
      'Cluj',
      'Main St',
      'Romania',
    ]);
  });
});

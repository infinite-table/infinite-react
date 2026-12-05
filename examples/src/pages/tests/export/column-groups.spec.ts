import { test, expect } from '@testing';

import {
  exportExcelWithGroupCells,
  readHeaderGroupsFromDom,
  rowValues,
  saveExportFixture,
} from './exportSpecUtils';

const LEAVES = [
  'First name',
  'Id',
  'Last name',
  'Age',
  'No',
  'Street name',
  'City',
  'Country',
];

test.describe('Export: column groups', () => {
  test('uneven depth and a split group: the merges and group cells follow the header', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const dom = await readHeaderGroupsFromDom(page);
    expect(dom.columnIds).toEqual([
      'firstName',
      'id',
      'lastName',
      'age',
      'streetNo',
      'streetName',
      'city',
      'country',
    ]);
    // the layout the page is built for: `personal` and `names` split by `id`
    expect(dom.merges).toEqual(['C1:D1', 'E1:H1', 'E2:F2', 'E3:F3']);

    const { book, bytes, groupCells } = await exportExcelWithGroupCells(page);
    await saveExportFixture(page, 'column-groups', bytes);
    const sheet = book.sheets[0];

    expect([...sheet.merges].sort()).toEqual(dom.merges);
    expect(groupCells.map((g) => g.id).sort()).toEqual(dom.ids);
    expect(groupCells.length).toBe(dom.ids.length);

    expect(rowValues(sheet, 1, 8)).toEqual([
      'Personal',
      null,
      'Personal',
      null,
      'Address',
      null,
      null,
      null,
    ]);
    expect(rowValues(sheet, 2, 8)).toEqual([
      'Names',
      null,
      'Names',
      null,
      'Street',
      null,
      null,
      null,
    ]);
    expect(rowValues(sheet, 3, 8)).toEqual([
      null,
      null,
      null,
      null,
      'Street detail',
      null,
      null,
      null,
    ]);
    expect(rowValues(sheet, 4, 8)).toEqual(LEAVES);
    expect(rowValues(sheet, 5, 8)).toEqual([
      'Ana',
      1,
      'Popescu',
      31,
      12,
      'Main St',
      'Cluj',
      'Romania',
    ]);
    expect(sheet.pane).toMatchObject({ ySplit: '4', state: 'frozen' });
    // the AutoFilter is on the leaf header row
    expect(sheet.autoFilter).toBe('A4:H6');
  });

  test('a group level hidden with setVisibilityForColumnGroup is left out', async ({
    page,
  }) => {
    await page.waitForInfinite();

    await page.evaluate(() => {
      (window as any).INFINITE_GRID_API.setVisibilityForColumnGroup(
        'street',
        false,
      );
    });
    await expect(page.locator('[data-group-id^="street,"]')).toHaveCount(0);
    await expect
      .poll(async () => (await readHeaderGroupsFromDom(page)).groupRowCount)
      .toBe(2);

    const dom = await readHeaderGroupsFromDom(page);
    expect(dom.merges).toEqual(['C1:D1', 'E1:H1', 'E2:F2']);

    const { book, groupCells } = await exportExcelWithGroupCells(page);
    const sheet = book.sheets[0];

    expect([...sheet.merges].sort()).toEqual(dom.merges);
    expect(groupCells.map((g) => g.id).sort()).toEqual(dom.ids);
    expect(groupCells.some((g) => g.id.startsWith('street,'))).toBe(false);

    expect(rowValues(sheet, 1, 8)).toEqual([
      'Personal',
      null,
      'Personal',
      null,
      'Address',
      null,
      null,
      null,
    ]);
    expect(rowValues(sheet, 2, 8)).toEqual([
      'Names',
      null,
      'Names',
      null,
      'Street detail',
      null,
      null,
      null,
    ]);
    expect(rowValues(sheet, 3, 8)).toEqual(LEAVES);
    expect(sheet.pane).toMatchObject({ ySplit: '3' });
  });

  test('a columns list: the groups are merged over the listed columns, in the listed order', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { book, groupCells } = await exportExcelWithGroupCells(page, {
      columns: ['lastName', 'firstName', 'streetName', 'city'],
    });
    const sheet = book.sheets[0];

    expect([...sheet.merges].sort()).toEqual(['A1:B1', 'A2:B2', 'C1:D1']);
    expect(groupCells.map((g) => g.id).sort()).toEqual([
      'address,streetName,city',
      'names,lastName,firstName',
      'personal,lastName,firstName',
      'street,streetName',
      'streetDetail,streetName',
    ]);
    expect(rowValues(sheet, 1, 4)).toEqual(['Personal', null, 'Address', null]);
    expect(rowValues(sheet, 2, 4)).toEqual(['Names', null, 'Street', null]);
    expect(rowValues(sheet, 3, 4)).toEqual([null, null, 'Street detail', null]);
    expect(rowValues(sheet, 4, 4)).toEqual([
      'Last name',
      'First name',
      'Street name',
      'City',
    ]);
    expect(rowValues(sheet, 5, 4)).toEqual([
      'Popescu',
      'Ana',
      'Main St',
      'Cluj',
    ]);
  });
});

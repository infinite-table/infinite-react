import { test, expect } from '@testing';

import {
  getExportDataInPage,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
} from './exportSpecUtils';

test.describe('Export: tree grid', () => {
  test('the tree becomes an outline: the rows under the collapsed node are there, hidden, and the tree column is indented', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    // on screen: `pictures` collapsed
    expect(await rowModel.getTextForColumnCells({ colId: 'name' })).toEqual([
      'Documents',
      'report.doc',
      'pictures',
      'last.txt',
      'Music',
      'song.mp3',
    ]);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('tree.xlsx');
    await saveExportFixture(page, 'tree', bytes);
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 3)).toEqual(['Name', 'Type', 'Size (KB)']);
    const body = Array.from({ length: 9 }, (_, i) =>
      rowValues(sheet, i + 2, 3),
    );
    expect(body).toEqual([
      ['Documents', 'folder', null],
      ['report.doc', 'file', 100],
      ['pictures', 'folder', null],
      ['mountain.jpg', 'file', 302],
      ['raw', 'folder', null],
      ['beach.raw', 'file', 2048],
      ['last.txt', 'file', 1],
      ['Music', 'folder', null],
      ['song.mp3', 'file', 5000],
    ]);
    expect(sheet.rows[11]).toBeUndefined();

    const attrs = Array.from({ length: 9 }, (_, i) => {
      const row = sheet.rows[i + 2];
      return [
        Number(row.outlineLevel ?? 0),
        row.collapsed === '1',
        row.hidden === '1',
      ];
    });
    expect(attrs).toEqual([
      [0, false, false],
      [1, false, false],
      // the collapsed node: its rows are hidden, and it carries no marker
      [1, false, false],
      [2, false, true],
      [2, false, true],
      [3, false, true],
      [1, false, false],
      [0, false, false],
      [1, false, false],
    ]);
    expect(sheet.outlinePr).toMatchObject({ summaryBelow: '0' });
    expect(sheet.sheetFormatPr.outlineLevelRow).toBe('3');

    // the tree column is indented by the nesting, the other columns aren't
    const indents = Array.from(
      { length: 9 },
      (_, i) => sheet.cells['A' + (i + 2)].style.alignment.indent ?? '0',
    );
    expect(indents).toEqual(['0', '1', '1', '2', '2', '3', '1', '0', '1']);
    expect(sheet.cells.B7.style.alignment.indent).toBeUndefined();

    // a tree has no SUBTOTAL formulas and no AutoFilter
    expect(Object.values(sheet.cells).filter((c) => c.f)).toEqual([]);
    expect(sheet.autoFilter).toBeNull();
  });

  test('getExportData: levels, and collapsed on the parent nodes', async ({
    page,
  }) => {
    await page.waitForInfinite();
    const data = await getExportDataInPage(page);
    expect(
      data.rows.map((row: any) => [
        row.id,
        row.level,
        row.collapsed,
        row.cells[0].value,
      ]),
    ).toEqual([
      ['1', 0, false, 'Documents'],
      ['2', 1, undefined, 'report.doc'],
      ['3', 1, true, 'pictures'],
      ['5', 2, undefined, 'mountain.jpg'],
      ['6', 2, false, 'raw'],
      ['9', 3, undefined, 'beach.raw'],
      ['4', 1, undefined, 'last.txt'],
      ['7', 0, false, 'Music'],
      ['8', 1, undefined, 'song.mp3'],
    ]);
  });
});

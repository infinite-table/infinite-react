import { test, expect } from '@testing';
import { describePivot } from '@src/utils/xlsx/testing/expectedPivot';

import {
  exportExcel,
  lastRow,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
  type ReadSheet,
} from './exportSpecUtils';
import { developers } from './pivot-small.data';

// What the file should hold is computed here from the data.

function firstAppearance<V>(values: V[]): V[] {
  return Array.from(new Set(values));
}

const LANGUAGES = firstAppearance(developers.map((d) => d.preferredLanguage));
const STACKS = firstAppearance(developers.map((d) => d.stack));
const countriesOf = (stack: string) =>
  firstAppearance(
    developers.filter((d) => d.stack === stack).map((d) => d.country),
  );

/** the payroll of a group under a language (all languages when omitted) */
function payroll(path: string[], language?: string): number | null {
  const rows = developers.filter(
    (d) =>
      (path.length < 1 || d.stack === path[0]) &&
      (path.length < 2 || d.country === path[1]) &&
      (language === undefined || d.preferredLanguage === language),
  );
  return rows.length ? rows.reduce((sum, d) => sum + d.salary, 0) : null;
}

/** the group rows of the grid, in order: each stack, then its countries */
function groupPaths(): string[][] {
  return STACKS.flatMap((stack) => [
    [stack],
    ...countriesOf(stack).map((country) => [stack, country]),
  ]);
}

function rowState(sheet: ReadSheet, row: number) {
  const attrs = sheet.rows[row] ?? {};
  // a collapsed group is its hidden rows: no row is marked as collapsed
  expect(attrs.collapsed, `row ${row}`).toBeUndefined();
  return {
    level: Number(attrs.outlineLevel ?? 0),
    hidden: attrs.hidden === '1',
  };
}

/**
 * Every group row: its label, its values, its outline level, and whether it
 * is hidden (its stack is collapsed).
 */
function expectRows(sheet: ReadSheet, collapsedStacks: string[]) {
  const paths = groupPaths();
  paths.forEach((path, i) => {
    const row = i + 2;
    const where = `${path.join(' / ')} (row ${row})`;
    expect(rowValues(sheet, row, 1 + LANGUAGES.length), where).toEqual([
      path[path.length - 1],
      ...LANGUAGES.map((language) => payroll(path, language)),
    ]);
    expect(rowState(sheet, row), where).toEqual({
      level: path.length - 1,
      hidden: path.length === 2 && collapsedStacks.includes(path[0]),
    });
  });
  const totalRow = paths.length + 2;
  expect(rowValues(sheet, totalRow, 1 + LANGUAGES.length)).toEqual([
    'Grand Total',
    ...LANGUAGES.map((language) => payroll([], language)),
  ]);
  expect(rowState(sheet, totalRow)).toEqual({ level: 0, hidden: false });
  expect(lastRow(sheet)).toBe(totalRow);
}

test.describe('Export: a small pivot (two group levels, one pivot field, one reducer)', () => {
  test('the fixed layout: the rows of the collapsed stack are in the file, hidden', async ({
    page,
  }) => {
    await page.waitForInfinite();
    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('pivot-small.xlsx');
    await saveExportFixture(page, 'pivot-small', bytes);
    const sheet = readBook(bytes).sheets[0];

    expect(rowValues(sheet, 1, 1 + LANGUAGES.length)).toEqual([
      'Group',
      ...LANGUAGES,
    ]);
    // backend starts collapsed; frontend before it and full-stack after it
    // are expanded
    expectRows(sheet, ['backend']);
    expect(sheet.outlinePr).toMatchObject({ summaryBelow: '0' });
  });

  test('expanding and collapsing stacks in the grid changes which rows are hidden', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    // expand backend (row 4): its two countries show
    await rowModel.toggleGroupRow(4);
    await expect
      .poll(() => rowModel.getTextForCell({ rowIndex: 5, colId: 'group-by' }))
      .toContain(countriesOf('backend')[0]);
    expectRows((await exportExcel(page)).sheets[0], []);

    // collapse frontend (row 0): backend moves up to row 1
    await rowModel.toggleGroupRow(0);
    await expect
      .poll(() => rowModel.getTextForCell({ rowIndex: 1, colId: 'group-by' }))
      .toContain('backend');
    expectRows((await exportExcel(page)).sheets[0], ['frontend']);

    // collapse full-stack too (now row 4)
    await rowModel.toggleGroupRow(4);
    await expect
      .poll(async () => {
        const sheet = (await exportExcel(page)).sheets[0];
        return rowState(sheet, lastRow(sheet) - 1).hidden;
      })
      .toBe(true);
    expectRows((await exportExcel(page)).sheets[0], ['frontend', 'full-stack']);
  });

  test('pivotTable: true writes a PivotTable over the twelve rows, with the collapsed stack as a collapsed item', async ({
    page,
  }) => {
    await page.waitForInfinite();
    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export-pivot-table"]'),
    );
    expect(fileName).toBe('pivot-small-native.xlsx');
    const book = readBook(bytes);

    // every group at both levels, under each language and in total
    const values: {
      rows: string[];
      columns: string[];
      data: number;
      value: number;
    }[] = [];
    for (const rows of [[] as string[], ...groupPaths()]) {
      for (const columns of [[] as string[], ...LANGUAGES.map((l) => [l])]) {
        const value = payroll(rows, columns[0]);
        if (value !== null) {
          values.push({ rows, columns, data: 0, value });
        }
      }
    }
    await saveExportFixture(page, 'pivot-small-pivot-table', bytes, {
      pivots: [{ ...describePivot(book), values }],
    });

    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
    const data = book.sheets[1];
    // the keys are named by the headers of their columns
    const header = [
      'Stack',
      'Country',
      'Language',
      'First name',
      'Stack (2)',
      'Country (2)',
      'Language (2)',
      'Salary',
    ];
    expect(rowValues(data, 1, header.length)).toEqual(header);
    developers.forEach((d, index) => {
      expect(rowValues(data, index + 2, header.length), d.firstName).toEqual([
        d.stack,
        d.country,
        d.preferredLanguage,
        d.firstName,
        d.stack,
        d.country,
        d.preferredLanguage,
        d.salary,
      ]);
    });
    expect(describePivot(book)).toEqual({
      sheet: 'Sheet1',
      source: 'Data',
      rowFields: ['Stack', 'Country'],
      columnFields: ['Language'],
      dataFields: [{ name: 'Payroll', field: 'Salary', function: 'sum' }],
      layout: 'compact',
      grandTotalRow: true,
      grandTotalColumn: false,
      columnSubtotals: true,
      // the stacks in the grid's order, backend collapsed as in the grid
      items: { Stack: { order: STACKS, collapsed: ['backend'] } },
    });
  });
});

import type { Page } from '@playwright/test';
import { test, expect } from '@testing';
import { describePivot } from '@src/utils/xlsx/testing/expectedPivot';

import {
  columnLetter,
  exportExcel,
  getExportDataInPage,
  lastRow,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
  type ReadSheet,
} from './exportSpecUtils';
import { complexGroupRowsState, type Developer } from './pivot-complex.data';

// Everything the file should hold is computed here from the data, not read
// from the export, so a mistake in the export can't confirm itself.

const GROUP_FIELDS = ['stack', 'country', 'city'] as const;
const PIVOT_FIELDS = ['canDesign', 'preferredLanguage'] as const;

const REDUCERS = [
  { id: 'salary', name: 'Payroll' },
  { id: 'reposCount', name: 'Repos' },
  { id: 'age', name: 'Avg age' },
] as const;
type ReducerId = (typeof REDUCERS)[number]['id'];

/** distinct values in order of first appearance */
function firstAppearance<V>(values: V[]): V[] {
  return Array.from(new Set(values));
}

/** the group rows of the grid, depth first, in order of first appearance */
function groupPaths(developers: Developer[]): string[][] {
  const paths: string[][] = [];
  const visit = (prefix: string[], rows: Developer[]) => {
    const field = GROUP_FIELDS[prefix.length];
    if (!field) {
      return;
    }
    for (const key of firstAppearance(rows.map((row) => row[field]))) {
      const path = [...prefix, key];
      paths.push(path);
      visit(
        path,
        rows.filter((row) => row[field] === key),
      );
    }
  };
  visit([], developers);
  return paths;
}

/** the pivot keys: the canDesign values, then the languages of each one */
function pivotKeys(developers: Developer[]) {
  return firstAppearance(developers.map((row) => row.canDesign)).map(
    (canDesign) => ({
      canDesign,
      languages: firstAppearance(
        developers
          .filter((row) => row.canDesign === canDesign)
          .map((row) => row.preferredLanguage),
      ),
    }),
  );
}

/** the generated pivot column ids, in the grid's order (totals at the end) */
function columnIds(keys: ReturnType<typeof pivotKeys>) {
  const ids = ['group-by'];
  for (const { canDesign, languages } of keys) {
    for (const language of languages) {
      REDUCERS.forEach((r) => ids.push(`${r.id}:${canDesign}/${language}`));
    }
    REDUCERS.forEach((r) => ids.push(`total:${r.id}:${canDesign}`));
  }
  REDUCERS.forEach((r) => ids.push(`total:${r.id}`));
  return ids;
}

/**
 * The sum and the count of each reducer's field, for every group path
 * (the empty one is every row) and every prefix of the pivot keys: one
 * pass over the rows.
 */
function aggregates(developers: Developer[]) {
  const map = new Map<
    string,
    { count: number; sums: Record<ReducerId, number> }
  >();
  for (const row of developers) {
    const groupKeys = GROUP_FIELDS.map((field) => row[field]);
    const pivotKeys = PIVOT_FIELDS.map((field) => row[field]);
    for (let g = 0; g <= groupKeys.length; g++) {
      for (let p = 0; p <= pivotKeys.length; p++) {
        const key = JSON.stringify([
          groupKeys.slice(0, g),
          pivotKeys.slice(0, p),
        ]);
        let entry = map.get(key);
        if (!entry) {
          entry = { count: 0, sums: { salary: 0, reposCount: 0, age: 0 } };
          map.set(key, entry);
        }
        entry.count++;
        REDUCERS.forEach(({ id }) => (entry!.sums[id] += row[id]));
      }
    }
  }
  return map;
}

// what the page loaded, and what the file should hold, computed from it
let developers: Developer[] = [];
let GROUP_PATHS: string[][] = [];
let PIVOT_KEYS: ReturnType<typeof pivotKeys> = [];
let COLUMN_IDS: string[] = [];
let AGGREGATES: ReturnType<typeof aggregates> = new Map();

/**
 * Reads the rows the page loaded from the data server (the 10k developers):
 * call it after page.waitForInfinite(). The same rows in every test, so they
 * are computed from once per worker.
 */
async function loadRows(page: Page) {
  if (developers.length) {
    return;
  }
  const rows: Developer[] = await page.evaluate(
    () => (window as any).__PIVOT_COMPLEX_ROWS__,
  );
  expect(rows.length).toBe(10_000);
  developers = rows;
  GROUP_PATHS = groupPaths(rows);
  PIVOT_KEYS = pivotKeys(rows);
  COLUMN_IDS = columnIds(PIVOT_KEYS);
  AGGREGATES = aggregates(rows);
}

/** what the grid shows in a pivot column for a group: null when no row */
function expectedValue(columnId: string, path: string[]): number | null {
  const parts = columnId.split(':');
  const total = parts[0] === 'total';
  const reducer = (total ? parts[1] : parts[0]) as ReducerId;
  const keys = (total ? parts[2] : parts[1])?.split('/') ?? [];
  const entry = AGGREGATES.get(JSON.stringify([path, keys]));
  if (!entry) {
    return null;
  }
  const sum = entry.sums[reducer];
  return reducer === 'age' ? sum / entry.count : sum;
}

/**
 * Every value a native PivotTable of this grid shows: each group path
 * (the Grand Total row is the empty one) with each prefix of the pivot keys,
 * per reducer. The `pivots[].values` of the fixture's expected.json.
 */
function expectedPivotValues() {
  const columnPaths: string[][] = [[]];
  for (const { canDesign, languages } of PIVOT_KEYS) {
    columnPaths.push([canDesign]);
    languages.forEach((language) => columnPaths.push([canDesign, language]));
  }
  const values: {
    rows: string[];
    columns: string[];
    data: number;
    value: number;
  }[] = [];
  for (const rows of [[] as string[], ...GROUP_PATHS]) {
    for (const columns of columnPaths) {
      REDUCERS.forEach((reducer, data) => {
        const id =
          columns.length === 2
            ? `${reducer.id}:${columns.join('/')}`
            : columns.length === 1
            ? `total:${reducer.id}:${columns[0]}`
            : `total:${reducer.id}`;
        const value = expectedValue(id, rows);
        if (value !== null) {
          values.push({ rows, columns, data, value });
        }
      });
    }
  }
  return values;
}

const sameKeys = (a: unknown[], b: unknown[]) =>
  JSON.stringify(a) === JSON.stringify(b);

/** the sheet row of a group (the header takes the first three) */
const groupRow = (path: string[]) =>
  GROUP_PATHS.findIndex((p) => sameKeys(p, path)) + 4;

/**
 * The outline flags of each group row, from the collapsed groups: a group is
 * hidden when one of its ancestors is collapsed.
 */
function outlineState(collapsedRows: string[][]) {
  const collapsed = (path: string[]) =>
    collapsedRows.some((keys) => sameKeys(keys, path));
  return GROUP_PATHS.map((path) => ({
    path,
    level: path.length - 1,
    collapsed: collapsed(path),
    hidden: path.some(
      (_key, i) => i < path.length - 1 && collapsed(path.slice(0, i + 1)),
    ),
  }));
}

/**
 * The outline state the file has for a row. A collapsed group is its hidden
 * rows: the file never marks a row as collapsed.
 */
function rowFlags(sheet: ReadSheet, row: number) {
  const attrs = sheet.rows[row] ?? {};
  expect(attrs.collapsed, `row ${row}`).toBeUndefined();
  return {
    level: Number(attrs.outlineLevel ?? 0),
    hidden: attrs.hidden === '1',
  };
}

/**
 * What is wrong with the pivot cells of a row of the sheet, against the
 * values of a group (`path`; the empty one for the Grand Total row): there
 * are tens of thousands of cells, so they are compared here and the test
 * asserts the list is empty.
 */
function pivotCellProblems(sheet: ReadSheet, row: number, path: string[]) {
  const problems: string[] = [];
  const where = `${path.join(' / ') || 'Grand Total'} (row ${row})`;
  COLUMN_IDS.forEach((id, c) => {
    if (c === 0) {
      return;
    }
    const want = expectedValue(id, path);
    const cell = sheet.cells[columnLetter(c) + row];
    if (want === null) {
      if ((cell?.value ?? null) !== null) {
        problems.push(`${where} ${id}: ${cell.value}, expected empty`);
      }
      return;
    }
    if (cell?.type !== 'number') {
      problems.push(`${where} ${id}: a ${cell?.type} cell, expected a number`);
    } else if (Math.abs((cell.value as number) - want) >= 5e-10) {
      problems.push(`${where} ${id}: ${cell.value}, expected ${want}`);
    } else if (cell.f !== undefined) {
      // the fixed layout writes values, not formulas
      problems.push(`${where} ${id}: a formula, expected a value`);
    }
  });
  return problems;
}

/** checks the label, the outline flags and every value of each group row */
function expectGroupRows(sheet: ReadSheet, collapsedRows: string[][]) {
  const state = outlineState(collapsedRows);
  const labels: (string | null)[] = [];
  const flags: ReturnType<typeof rowFlags>[] = [];
  const problems: string[] = [];
  state.forEach(({ path }, i) => {
    const row = i + 4;
    labels.push((sheet.cells['A' + row]?.value as string) ?? null);
    flags.push(rowFlags(sheet, row));
    problems.push(...pivotCellProblems(sheet, row, path));
  });
  expect(labels).toEqual(state.map(({ path }) => path[path.length - 1]));
  expect(flags).toEqual(state.map(({ level, hidden }) => ({ level, hidden })));
  expect(problems.slice(0, 20)).toEqual([]);
  return state.length;
}

/**
 * The merged header cells: on the first row, each canDesign value over its
 * languages and its total group over its reducers; on the second, each
 * language over its reducers.
 */
function expectedMerges() {
  const merges: string[] = [];
  const merge = (row: number, from: number, count: number) =>
    merges.push(
      `${columnLetter(from)}${row}:${columnLetter(from + count - 1)}${row}`,
    );
  let c = 1;
  for (const { languages } of PIVOT_KEYS) {
    merge(1, c, languages.length * REDUCERS.length);
    languages.forEach(() => {
      merge(2, c, REDUCERS.length);
      c += REDUCERS.length;
    });
    merge(1, c, REDUCERS.length);
    c += REDUCERS.length;
  }
  return merges.sort();
}

test.describe('Export: a pivot of the 10k developers with three group levels, two pivot levels and three reducers', () => {
  // 10k rows to load, aggregate and export, and checks of every cell
  test.describe.configure({ timeout: 60_000 });

  test('the fixed layout: header, every group row and its outline state, and the Grand Total row', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    await loadRows(page);

    // the exported columns are the grid's, in its order
    const data = await getExportDataInPage(page);
    const ids = COLUMN_IDS;
    expect(data.columns.map((c: { id: string }) => c.id)).toEqual(ids);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('pivot-complex.xlsx');
    await saveExportFixture(page, 'pivot-complex', bytes);
    const sheet = readBook(bytes).sheets[0];

    // three header rows: the canDesign values (and their total groups), the
    // languages, the reducers
    const last = columnLetter(ids.length - 1);
    expect([...sheet.merges].sort()).toEqual(expectedMerges());
    const [first, second] = PIVOT_KEYS;
    const secondColumn = 1 + (first.languages.length + 1) * REDUCERS.length;
    expect(sheet.cells.B1.value).toBe(first.canDesign);
    expect(sheet.cells[columnLetter(secondColumn - 3) + '1'].value).toBe(
      `${first.canDesign} total`,
    );
    expect(sheet.cells[columnLetter(secondColumn) + '1'].value).toBe(
      second.canDesign,
    );
    expect(rowValues(sheet, 2, 8)).toEqual([
      null,
      first.languages[0],
      null,
      null,
      first.languages[1],
      null,
      null,
      first.languages[2],
    ]);
    expect(rowValues(sheet, 3, ids.length)).toEqual(
      ids.map((id, c) => {
        if (c === 0) {
          return 'Group';
        }
        const parts = id.split(':');
        const reducer = REDUCERS.find(
          (r) => r.id === (parts[0] === 'total' ? parts[1] : parts[0]),
        )!;
        return parts[0] === 'total' ? `${reducer.name} total` : reducer.name;
      }),
    );
    expect(sheet.cells[last + '3'].value).toBe('Avg age total');
    expect(sheet.pane).toMatchObject({ ySplit: '3' });

    // every group row, with the collapsed groups of the grid's state
    const groupCount = expectGroupRows(
      sheet,
      complexGroupRowsState.collapsedRows as string[][],
    );
    expect(sheet.outlinePr).toMatchObject({ summaryBelow: '0' });
    expect(sheet.sheetFormatPr.outlineLevelRow).toBe('2');

    // the Grand Total row: every pivot column over all the rows
    const totalRow = groupCount + 4;
    expect(sheet.cells['A' + totalRow].value).toBe('Grand Total');
    expect(pivotCellProblems(sheet, totalRow, [])).toEqual([]);
    for (let c = 1; c < ids.length; c++) {
      expect(sheet.cells[columnLetter(c) + totalRow].style.font.bold).toBe(
        true,
      );
    }
    expect(rowFlags(sheet, totalRow)).toEqual({ level: 0, hidden: false });
    expect(lastRow(sheet)).toBe(totalRow);

    // and the numbers are the ones on screen: the first rows the grid
    // renders (the groups inside a collapsed one aren't), in the first
    // columns
    const visible = outlineState(
      complexGroupRowsState.collapsedRows as string[][],
    )
      .map((state, i) => ({ ...state, row: i + 4 }))
      .filter((state) => !state.hidden)
      .slice(0, 10);
    for (let rowIndex = 0; rowIndex < visible.length; rowIndex++) {
      const { row, path } = visible[rowIndex];
      expect(
        await rowModel.getTextForCell({ rowIndex, colId: 'group-by' }),
      ).toContain(path[path.length - 1]);
      for (const c of [1, 2, 3, 4]) {
        const text = await rowModel.getTextForCell({ rowIndex, colId: ids[c] });
        const cell = sheet.cells[columnLetter(c) + row];
        expect(cell?.value ?? null, `${path.join(' / ')} ${ids[c]}`).toBe(
          text === '' ? null : Number(text),
        );
      }
    }
  });

  test('groups collapsed and expanded in the grid are collapsed and expanded in the file', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await loadRows(page);

    // expand full-stack (Sweden inside it stays collapsed), then collapse
    // backend. One at a time: two calls in the same task lose the first
    // (each one starts from the state the grid had before both).
    await page.evaluate(() =>
      (window as any).INFINITE_GRID_API.expandGroupRow(['full-stack']),
    );
    // full-stack's first country shows once the stack is expanded
    await expect
      .poll(async () =>
        rowFlags(
          (
            await exportExcel(page)
          ).sheets[0],
          groupRow(['full-stack']) + 1,
        ),
      )
      .toMatchObject({ hidden: false });
    await page.evaluate(() =>
      (window as any).INFINITE_GRID_API.collapseGroupRow(['backend']),
    );
    // backend's first country is hidden once the stack is collapsed
    await expect
      .poll(async () =>
        rowFlags(
          (
            await exportExcel(page)
          ).sheets[0],
          groupRow(['backend']) + 1,
        ),
      )
      .toMatchObject({ hidden: true });
    const collapsedRows = [
      ['backend'],
      ['full-stack', 'Sweden'],
      ['frontend', 'Mexico'],
    ];

    const sheet = (await exportExcel(page)).sheets[0];
    expectGroupRows(sheet, collapsedRows);
    // backend's countries and cities are hidden; Sweden is shown, and its
    // cities are hidden
    expect(groupRow(['backend'])).toBe(4);
    expect(rowFlags(sheet, 5)).toEqual({ level: 1, hidden: true });
    const sweden = groupRow(['full-stack', 'Sweden']);
    expect(rowFlags(sheet, sweden)).toEqual({ level: 1, hidden: false });
    expect(rowFlags(sheet, sweden + 1)).toEqual({ level: 2, hidden: true });
  });

  test('outline: a function decides the collapsed groups instead of the grid', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await loadRows(page);
    const bytes: number[] = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
        download: false,
        // every country collapsed, everything else expanded
        outline: (row: { groupKeys: string[] }) =>
          row.groupKeys.length === 2 ? 'collapsed' : 'expanded',
      });
      return x.bytes(blob);
    });
    const sheet = readBook(new Uint8Array(bytes)).sheets[0];
    expectGroupRows(
      sheet,
      GROUP_PATHS.filter((path) => path.length === 2),
    );
  });

  test('pivotTable: true writes a PivotTable over every leaf row, with the collapsed stack as a collapsed item', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await loadRows(page);

    const codes: string[] = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const codes: string[] = [];
      await x.exportToExcel((window as any).INFINITE_GRID_API, {
        pivotTable: true,
        download: false,
        onWarnings: (list: { code: string }[]) =>
          codes.push(...list.map((warning) => warning.code)),
      });
      return codes;
    });
    expect(codes).toEqual([]);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export-pivot-table"]'),
    );
    expect(fileName).toBe('pivot-complex-native.xlsx');
    const book = readBook(bytes);
    // with what an app must show once it has built the table: the grid's
    // value for every group, at every level, under every pivot key
    await saveExportFixture(page, 'pivot-complex-pivot-table', bytes, {
      pivots: [{ ...describePivot(book), values: expectedPivotValues() }],
    });
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
    expect(Object.keys(book.sheets[0].cells)).toEqual([]);

    // the Data sheet: the keys, then the grid's own columns, then the rows
    // in the grid's order
    const data = book.sheets[1];
    // the keys are named by the headers of their columns, or by their field
    const header = [
      'Stack',
      'Country',
      'City',
      'canDesign',
      'preferredLanguage',
      'Id',
      'Stack (2)',
      'Country (2)',
      'City (2)',
      'Salary',
      'Repos',
      'Age',
    ];
    expect(rowValues(data, 1, header.length)).toEqual(header);
    const wrongRows: string[] = [];
    developers.forEach((developer, index) => {
      const want = [
        developer.stack,
        developer.country,
        developer.city,
        developer.canDesign,
        developer.preferredLanguage,
        developer.id,
        developer.stack,
        developer.country,
        developer.city,
        developer.salary,
        developer.reposCount,
        developer.age,
      ];
      const got = rowValues(data, index + 2, header.length);
      if (!sameKeys(got, want)) {
        wrongRows.push(
          `developer ${developer.id}: ${JSON.stringify(
            got,
          )}, expected ${JSON.stringify(want)}`,
        );
      }
    });
    expect(wrongRows.slice(0, 20)).toEqual([]);
    expect(lastRow(data)).toBe(developers.length + 1);
    // no outline on the Data sheet: the collapsed groups don't apply to it
    expect(
      Object.entries(data.rows)
        .filter(
          ([, row]) =>
            row.hidden !== undefined || row.outlineLevel !== undefined,
        )
        .map(([index]) => index),
    ).toEqual([]);

    expect(describePivot(book)).toEqual({
      sheet: 'Sheet1',
      source: 'Data',
      rowFields: ['Stack', 'Country', 'City'],
      columnFields: ['canDesign', 'preferredLanguage'],
      dataFields: [
        { name: 'Payroll', field: 'Salary', function: 'sum' },
        // "Repos" is a header of the Data sheet: Excel's own form is used
        { name: 'Sum of Repos', field: 'Repos', function: 'sum' },
        { name: 'Avg age', field: 'Age', function: 'average' },
      ],
      layout: 'compact',
      grandTotalRow: true,
      grandTotalColumn: true,
      columnSubtotals: true,
      // The stacks and countries are listed, in the order the grid meets
      // them. full-stack is collapsed. Sweden and Mexico are each collapsed
      // under one stack only, and a PivotTable collapses an item everywhere:
      // they stay expanded. The cities, the last level, aren't listed.
      items: {
        Stack: {
          order: firstAppearance(developers.map((d) => d.stack)),
          collapsed: ['full-stack'],
        },
        Country: {
          order: firstAppearance(developers.map((d) => d.country)),
          collapsed: [],
        },
      },
    });
    expect(book.parts['xl/pivotCache/pivotCacheDefinition1.xml']).toContain(
      `<worksheetSource ref="A1:L${developers.length + 1}" sheet="Data"/>`,
    );
  });
});

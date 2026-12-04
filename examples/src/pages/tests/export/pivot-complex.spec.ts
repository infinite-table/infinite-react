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
import {
  complexGroupRowsState,
  complexSales,
  type Sale,
} from './pivot-complex.data';

// Everything the file should hold is computed here from the data, not read
// from the export, so a mistake in the export can't confirm itself.

const REDUCERS = [
  { id: 'amount', name: 'Revenue' },
  { id: 'units', name: 'Units' },
  { id: 'price', name: 'Avg price' },
] as const;
type ReducerId = (typeof REDUCERS)[number]['id'];

/** distinct values in order of first appearance */
function firstAppearance<V>(values: V[]): V[] {
  return Array.from(new Set(values));
}

/** the group rows of the grid, depth first, in order of first appearance */
function groupPaths(): string[][] {
  const paths: string[][] = [];
  const visit = (prefix: string[], rows: Sale[]) => {
    const field = (['region', 'country', 'city'] as const)[prefix.length];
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
  visit([], complexSales);
  return paths;
}

/** the pivot keys: years, then the channels of each year */
function pivotKeys() {
  return firstAppearance(complexSales.map((row) => row.year)).map((year) => ({
    year,
    channels: firstAppearance(
      complexSales.filter((row) => row.year === year).map((row) => row.channel),
    ),
  }));
}

/** the generated pivot column ids, in the grid's order (totals at the end) */
function expectedColumnIds() {
  const ids = ['group-by'];
  for (const { year, channels } of pivotKeys()) {
    for (const channel of channels) {
      REDUCERS.forEach((r) => ids.push(`${r.id}:${year}/${channel}`));
    }
    REDUCERS.forEach((r) => ids.push(`total:${r.id}:${year}`));
  }
  REDUCERS.forEach((r) => ids.push(`total:${r.id}`));
  return ids;
}

/** the rows a pivot column aggregates for a group (`path`) */
function rowsFor(columnId: string, path: string[]) {
  const parts = columnId.split(':');
  const total = parts[0] === 'total';
  const reducer = (total ? parts[1] : parts[0]) as ReducerId;
  const keys = (total ? parts[2] : parts[1])?.split('/') ?? [];
  const rows = complexSales.filter(
    (row) =>
      (path.length < 1 || row.region === path[0]) &&
      (path.length < 2 || row.country === path[1]) &&
      (path.length < 3 || row.city === path[2]) &&
      (keys.length < 1 || row.year === Number(keys[0])) &&
      (keys.length < 2 || row.channel === keys[1]),
  );
  return { reducer, rows };
}

/** what the grid shows in a pivot column for a group: null when no row */
function expectedValue(columnId: string, path: string[]): number | null {
  const { reducer, rows } = rowsFor(columnId, path);
  if (!rows.length) {
    return null;
  }
  const sum = rows.reduce((acc, row) => acc + row[reducer], 0);
  return reducer === 'price' ? sum / rows.length : sum;
}

/**
 * Every value a native PivotTable of this grid shows: each group path
 * (the Grand Total row is the empty one) with each prefix of the pivot keys,
 * per reducer. The `pivots[].values` of the fixture's expected.json.
 */
function expectedPivotValues() {
  const columnPaths: (string | number)[][] = [[]];
  for (const { year, channels } of pivotKeys()) {
    columnPaths.push([year]);
    channels.forEach((channel) => columnPaths.push([year, channel]));
  }
  const values: {
    rows: string[];
    columns: (string | number)[];
    data: number;
    value: number;
  }[] = [];
  for (const rows of [[] as string[], ...groupPaths()]) {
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

/**
 * The outline flags of each group row, from the collapsed groups: a group is
 * hidden when one of its ancestors is collapsed.
 */
function outlineState(collapsedRows: string[][]) {
  const collapsed = (path: string[]) =>
    collapsedRows.some((keys) => sameKeys(keys, path));
  return groupPaths().map((path) => ({
    path,
    level: path.length - 1,
    collapsed: collapsed(path),
    hidden: path.some(
      (_key, i) => i < path.length - 1 && collapsed(path.slice(0, i + 1)),
    ),
  }));
}

/** the outline flags the file has for a row */
function rowFlags(sheet: ReadSheet, row: number) {
  const attrs = sheet.rows[row] ?? {};
  return {
    level: Number(attrs.outlineLevel ?? 0),
    collapsed: attrs.collapsed === '1',
    hidden: attrs.hidden === '1',
  };
}

/** checks the label, the outline flags and every value of each group row */
function expectGroupRows(sheet: ReadSheet, collapsedRows: string[][]) {
  const ids = expectedColumnIds();
  const state = outlineState(collapsedRows);
  state.forEach(({ path, level, collapsed, hidden }, i) => {
    const row = i + 4;
    const where = `${path.join(' / ')} (row ${row})`;
    expect(sheet.cells['A' + row]?.value, where).toBe(path[path.length - 1]);
    expect(rowFlags(sheet, row), where).toEqual({ level, collapsed, hidden });
    ids.forEach((id, c) => {
      if (c === 0) {
        return;
      }
      const want = expectedValue(id, path);
      const cell = sheet.cells[columnLetter(c) + row];
      if (want === null) {
        expect(cell?.value ?? null, `${where} ${id}`).toBeNull();
      } else {
        expect(cell?.type, `${where} ${id}`).toBe('number');
        expect(cell.value as number, `${where} ${id}`).toBeCloseTo(want, 9);
        // the fixed layout writes values, not formulas
        expect(cell.f, `${where} ${id}`).toBeUndefined();
      }
    });
  });
  return state.length;
}

test.describe('Export: a pivot with three group levels, two pivot levels and three reducers', () => {
  test('the fixed layout: header, every group row and its outline state, and the Grand Total row', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    // the exported columns are the grid's, in its order
    const data = await getExportDataInPage(page);
    const ids = expectedColumnIds();
    expect(data.columns.map((c: { id: string }) => c.id)).toEqual(ids);

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('pivot-complex.xlsx');
    await saveExportFixture(page, 'pivot-complex', bytes);
    const sheet = readBook(bytes).sheets[0];

    // three header rows: the years (and their total groups), the channels,
    // the reducers
    const last = columnLetter(ids.length - 1);
    expect([...sheet.merges].sort()).toEqual(
      [
        'B1:G1',
        'H1:J1',
        'K1:P1',
        'Q1:S1',
        'B2:D2',
        'E2:G2',
        'K2:M2',
        'N2:P2',
      ].sort(),
    );
    expect(sheet.cells.B1.value).toBe('2023');
    expect(sheet.cells.H1.value).toBe('2023 total');
    expect(sheet.cells.K1.value).toBe('2024');
    expect(sheet.cells.Q1.value).toBe('2024 total');
    expect(rowValues(sheet, 2, 8)).toEqual([
      null,
      'Online',
      null,
      null,
      'Store',
      null,
      null,
      null,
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
    expect(sheet.cells[last + '3'].value).toBe('Avg price total');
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
    ids.forEach((id, c) => {
      if (c === 0) {
        return;
      }
      const cell = sheet.cells[columnLetter(c) + totalRow];
      expect(cell.value as number, `Grand Total ${id}`).toBeCloseTo(
        expectedValue(id, [])!,
        9,
      );
      expect(cell.style.font.bold).toBe(true);
    });
    expect(rowFlags(sheet, totalRow)).toEqual({
      level: 0,
      collapsed: false,
      hidden: false,
    });
    expect(lastRow(sheet)).toBe(totalRow);

    // and the numbers are the ones on screen: the rows the grid renders
    // (the groups inside a collapsed one aren't), in the first columns
    const visible = outlineState(
      complexGroupRowsState.collapsedRows as string[][],
    )
      .map((state, i) => ({ ...state, row: i + 4 }))
      .filter((state) => !state.hidden);
    for (let rowIndex = 0; rowIndex < visible.length; rowIndex++) {
      const { row, path } = visible[rowIndex];
      expect(
        await rowModel.getTextForCell({ rowIndex, colId: 'group-by' }),
      ).toContain(path[path.length - 1]);
      for (const c of [1, 2, 4]) {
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

    // expand Asia (Japan inside it stays collapsed), then collapse Europe.
    // One at a time: two calls in the same task lose the first (each one
    // starts from the state the grid had before both).
    await page.evaluate(() =>
      (window as any).INFINITE_GRID_API.expandGroupRow(['Asia']),
    );
    await expect
      .poll(async () => rowFlags((await exportExcel(page)).sheets[0], 16))
      .toMatchObject({ collapsed: false });
    await page.evaluate(() =>
      (window as any).INFINITE_GRID_API.collapseGroupRow(['Europe']),
    );
    await expect
      .poll(async () => rowFlags((await exportExcel(page)).sheets[0], 4))
      .toMatchObject({ collapsed: true });
    const collapsedRows = [['Europe'], ['Asia', 'Japan'], ['Americas', 'USA']];

    const sheet = (await exportExcel(page)).sheets[0];
    expectGroupRows(sheet, collapsedRows);
    // Europe's countries and cities are hidden; Japan is shown, collapsed
    expect(rowFlags(sheet, 5)).toEqual({
      level: 1,
      collapsed: false,
      hidden: true,
    });
    const japan =
      groupPaths().findIndex((path) => sameKeys(path, ['Asia', 'Japan'])) + 4;
    expect(rowFlags(sheet, japan)).toEqual({
      level: 1,
      collapsed: true,
      hidden: false,
    });
  });

  test('outline: a function decides the collapsed groups instead of the grid', async ({
    page,
  }) => {
    await page.waitForInfinite();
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
      groupPaths().filter((path) => path.length === 2),
    );
  });

  test('pivotTable: true writes a PivotTable over every leaf row; the collapsed groups are not carried over', async ({
    page,
  }) => {
    await page.waitForInfinite();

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
    const header = [
      'region',
      'country',
      'city',
      'year',
      'channel',
      'Id',
      'Region (2)',
      'Country (2)',
      'City (2)',
      'Amount',
      'Units',
      'Price',
    ];
    expect(rowValues(data, 1, header.length)).toEqual(header);
    complexSales.forEach((sale, index) => {
      expect(
        rowValues(data, index + 2, header.length),
        `sale ${sale.id}`,
      ).toEqual([
        sale.region,
        sale.country,
        sale.city,
        sale.year,
        sale.channel,
        sale.id,
        sale.region,
        sale.country,
        sale.city,
        sale.amount,
        sale.units,
        sale.price,
      ]);
    });
    expect(lastRow(data)).toBe(complexSales.length + 1);
    // no outline on the Data sheet: the collapsed groups don't apply to it
    for (const row of Object.values(data.rows)) {
      expect(row.hidden).toBeUndefined();
      expect(row.outlineLevel).toBeUndefined();
    }

    expect(describePivot(book)).toEqual({
      sheet: 'Sheet1',
      source: 'Data',
      rowFields: ['region', 'country', 'city'],
      columnFields: ['year', 'channel'],
      dataFields: [
        { name: 'Revenue', field: 'Amount', function: 'sum' },
        // "Units" is a header of the Data sheet: Excel's own form is used
        { name: 'Sum of Units', field: 'Units', function: 'sum' },
        { name: 'Avg price', field: 'Price', function: 'average' },
      ],
      layout: 'compact',
      grandTotalRow: true,
      grandTotalColumn: true,
      columnSubtotals: true,
    });
    expect(book.parts['xl/pivotCache/pivotCacheDefinition1.xml']).toContain(
      `<worksheetSource ref="A1:L${complexSales.length + 1}" sheet="Data"/>`,
    );
  });
});

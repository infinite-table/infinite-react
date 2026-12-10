import { group } from '../../../utils/groupAndPivot';
import {
  describePivot,
  type ExpectedPivotValue,
} from '../../../utils/xlsx/testing/expectedPivot';
import {
  checkInvariants,
  child,
  children,
  readXlsxBlob,
  type ReadSheet,
  type ReadWorkbook,
} from '../../../utils/xlsx/testing/readXlsx';
import { saveFixture } from '../../../utils/xlsx/testing/saveFixture';
import { snapshotToXlsx } from './exportToExcel';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type { ExportSnapshot } from './snapshot';
import type { ExcelExportOptions, ExportWarning } from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  team: string;
  country: string;
  year: number;
  salary: number;
  age: number | null;
  remote: boolean;
};

// in an order that isn't alphabetical, so an app's item order shows
const people: Person[] = [
  {
    id: 1,
    name: 'Ana',
    team: 'Blue',
    country: 'USA',
    year: 2021,
    salary: 120,
    age: 31,
    remote: true,
  },
  {
    id: 2,
    name: 'Bob',
    team: 'Red',
    country: 'Canada',
    year: 2020,
    salary: 100,
    age: 45,
    remote: false,
  },
  {
    id: 3,
    name: 'Cid',
    team: 'Blue',
    country: 'Canada',
    year: 2021,
    salary: 90,
    age: null,
    remote: true,
  },
  {
    id: 4,
    name: 'Dan',
    team: 'Red',
    country: 'USA',
    year: 2020,
    salary: 80,
    age: 39,
    remote: false,
  },
  {
    id: 5,
    name: 'Eve',
    team: 'Green',
    country: 'USA',
    year: 2021,
    salary: 70.5,
    age: 52,
    remote: true,
  },
  {
    id: 6,
    name: 'Fay',
    team: 'Blue',
    country: 'USA',
    year: 2020,
    salary: 60,
    age: 24,
    remote: false,
  },
  {
    id: 7,
    name: 'Gus',
    team: 'Red',
    country: 'Canada',
    year: 2021,
    salary: 50,
    age: 36,
    remote: true,
  },
  {
    id: 8,
    name: 'Hal',
    team: 'Green',
    country: 'Canada',
    year: 2020,
    salary: 40,
    age: 41,
    remote: false,
  },
];

const columns: MakeSnapshotParams<Person>['columns'] = [
  { id: 'name', field: 'name', header: 'Name' },
  { id: 'team', field: 'team', header: 'Team' },
  { id: 'country', field: 'country', header: 'Country' },
  { id: 'year', field: 'year', header: 'Year', computedDataType: 'number' },
  {
    id: 'salary',
    field: 'salary',
    header: 'Salary',
    computedDataType: 'number',
  },
  { id: 'age', field: 'age', header: 'Age', computedDataType: 'number' },
];

const sum = (field: keyof Person) =>
  ({
    field,
    initialValue: 0,
    reducer: (a: number, v: number) => a + v,
  } as any);

const avg = (field: keyof Person) =>
  ({
    field,
    initialValue: { sum: 0, count: 0 },
    reducer: (a: any, v: any) =>
      typeof v === 'number' ? { sum: a.sum + v, count: a.count + 1 } : a,
    done: (a: any) => (a.count ? a.sum / a.count : null),
  } as any);

const rowCount = { initialValue: 0, reducer: (a: number) => a + 1 } as any;

function pivot(overrides: Partial<MakeSnapshotParams<Person>> = {}) {
  return makeSnapshot<Person>({
    data: people,
    primaryKey: 'id',
    columns,
    groupBy: [{ field: 'team' }],
    pivotBy: [{ field: 'country' }],
    reducers: { salary: sum('salary') },
    ...overrides,
  });
}

/**
 * The grid's own values: every group at every level with every pivot key,
 * and the grand totals, per reducer.
 */
function gridValues(
  snapshot: ExportSnapshot<Person>,
  reducerKeys: string[],
): ExpectedPivotValue[] {
  const values: ExpectedPivotValue[] = [];
  const push = (rows: any[], columns: any[], results: any) => {
    reducerKeys.forEach((key, data) => {
      if (results && typeof results[key] === 'number') {
        values.push({
          rows: [...rows],
          columns: [...columns],
          data,
          value: results[key],
        });
      }
    });
  };
  const visit = (value: any, rows: any[]) => {
    push(rows, [], value.reducerResults);
    value.pivotDeepMap?.visitDepthFirst(
      (pivotValue: any, keys: any[], _i: number, next?: () => void) => {
        push(rows, keys, pivotValue.reducerResults);
        next?.();
      },
    );
  };
  const totals = group<Person>(
    {
      groupBy: [],
      pivot: snapshot.pivotBy as any,
      reducers: snapshot.reducers as any,
    },
    snapshot.postSortDataArray!,
  );
  visit(totals.deepMap.get([]), []);
  if (snapshot.groupBy.length) {
    snapshot.groupDeepMap!.visitDepthFirst((value, keys, _i, next) => {
      visit(value, keys);
      next?.();
    });
  }
  return values;
}

async function run(
  fixture: string,
  snapshot: ExportSnapshot<Person>,
  options: ExcelExportOptions<Person> = {},
  // the reducer of each data field, in order
  dataFieldReducers: string[] = ['salary'],
) {
  const collector = new WarningCollector();
  const blob = await snapshotToXlsx(
    snapshot,
    { pivotTable: true, ...options },
    collector,
  );
  const book = await readXlsxBlob(blob);
  expect(checkInvariants(book)).toEqual([]);
  const described = describePivot(book);
  saveFixture(
    fixture,
    new Uint8Array(await blob.arrayBuffer()),
    book,
    described
      ? {
          pivots: [
            { ...described, values: gridValues(snapshot, dataFieldReducers) },
          ],
        }
      : undefined,
  );
  const warnings: ExportWarning[] = collector.toList();
  return {
    book,
    warnings,
    codes: warnings.map((warning) => warning.code),
    pivot: described,
    table: book.xml['xl/pivotTables/pivotTable1.xml'],
    cache: book.xml['xl/pivotCache/pivotCacheDefinition1.xml'],
    main: book.sheets[0],
    data: book.sheets[1] as ReadSheet | undefined,
  };
}

function rowValues(sheet: ReadSheet, row: number, count: number) {
  const values = [];
  for (let c = 0; c < count; c++) {
    const ref = String.fromCharCode(65 + c) + row;
    values.push(sheet.cells[ref]?.value ?? null);
  }
  return values;
}

function hasPivot(book: ReadWorkbook) {
  return Object.keys(book.parts).some((name) => name.includes('pivot'));
}

describe('a native PivotTable: the two sheets', () => {
  test('the main sheet holds the table and no cells; the Data sheet the leaf rows', async () => {
    const {
      book,
      codes,
      pivot: described,
      main,
      data,
      cache,
    } = await run('native-pivot-basic', pivot());
    expect(codes).toEqual([]);
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
    expect(Object.keys(main.cells)).toEqual([]);

    // key columns first (named by the header of the field's column), then the user's columns
    expect(rowValues(data!, 1, 8)).toEqual([
      'Team',
      'Country',
      'Name',
      'Team (2)',
      'Country (2)',
      'Year',
      'Salary',
      'Age',
    ]);
    // the leaf rows, in the grid's order
    expect(rowValues(data!, 2, 8)).toEqual([
      'Blue',
      'USA',
      'Ana',
      'Blue',
      'USA',
      2021,
      120,
      31,
    ]);
    expect(rowValues(data!, 4, 8)).toEqual([
      'Blue',
      'Canada',
      'Cid',
      'Blue',
      'Canada',
      2021,
      90,
      null,
    ]);
    expect(rowValues(data!, 9, 8)).toEqual([
      'Green',
      'Canada',
      'Hal',
      'Green',
      'Canada',
      2020,
      40,
      41,
    ]);
    expect(data!.cells.A10).toBeUndefined();
    // one header row, frozen; no AutoFilter, no merges
    expect(data!.pane).toMatchObject({ ySplit: '1' });
    expect(data!.autoFilter).toBeFalsy();
    expect(data!.merges).toEqual([]);

    expect(
      child(child(cache, 'cacheSource'), 'worksheetSource')!.attrs,
    ).toEqual({ ref: 'A1:H9', sheet: 'Data' });
    expect(described).toMatchObject({
      sheet: 'Sheet1',
      source: 'Data',
      rowFields: ['Team'],
      columnFields: ['Country'],
      // "salary" is taken by the Salary column: Excel's own form is used
      dataFields: [{ name: 'Sum of salary', field: 'Salary', function: 'sum' }],
      layout: 'compact',
      grandTotalRow: true,
      // the grid shows no grand-total column by default
      grandTotalColumn: false,
      columnSubtotals: true,
    });
  });

  test('sheetName and labels: the sheet names and the captions', async () => {
    const { book, table } = await run('native-pivot-labels', pivot(), {
      sheetName: 'Report',
      labels: {
        dataSheet: 'Rows',
        grandTotal: 'Total',
        rowLabels: 'Teams',
        columnLabels: 'Countries',
      },
    });
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Report', 'Rows']);
    expect(table.attrs).toMatchObject({
      grandTotalCaption: 'Total',
      rowHeaderCaption: 'Teams',
      colHeaderCaption: 'Countries',
    });
  });

  test('without labels the captions are left to the app', async () => {
    const { table } = await run('native-pivot-no-labels', pivot());
    expect(table.attrs.grandTotalCaption).toBeUndefined();
    expect(table.attrs.rowHeaderCaption).toBeUndefined();
    expect(table.attrs.colHeaderCaption).toBeUndefined();
  });

  test('columns picks the user columns; the fields the table needs are always written', async () => {
    const {
      data,
      pivot: described,
      codes,
    } = await run('native-pivot-columns', pivot(), {
      columns: ['name', 'nope'],
    });
    // salary isn't a selected column: its values are written as a field column
    expect(rowValues(data!, 1, 5)).toEqual([
      'Team',
      'Country',
      'Name',
      'salary',
      null,
    ]);
    expect(rowValues(data!, 2, 4)).toEqual(['Blue', 'USA', 'Ana', 120]);
    expect(described!.dataFields).toEqual([
      { name: 'Sum of salary', field: 'salary', function: 'sum' },
    ]);
    expect(codes).toEqual(['columns-unknown']);
  });

  test('no user column at all: the key and value columns only, and no warning', async () => {
    const { data, codes } = await run('native-pivot-no-columns', pivot(), {
      columns: [],
    });
    expect(rowValues(data!, 1, 4)).toEqual(['Team', 'Country', 'salary', null]);
    expect(codes).toEqual([]);
  });

  test('columnWidth applies to the user columns of the Data sheet only', async () => {
    const { data } = await run('native-pivot-widths', pivot(), {
      columnWidth: 140,
    });
    // no <col> for the two key columns
    expect(data!.cols.map((col) => [col.min, col.max])).toEqual([['3', '8']]);
  });

  test('onProgress counts the rows of the Data sheet', async () => {
    const seen: [number, number | undefined][] = [];
    await run('native-pivot-progress', pivot(), {
      onProgress: (p) => seen.push([p.done, p.total]),
    });
    expect(seen[0]).toEqual([0, 8]);
    expect(seen[seen.length - 1]).toEqual([8, 8]);
  });
});

describe('a native PivotTable: fields, layout and totals', () => {
  test('several group and pivot fields, multi-column strategy: outline form', async () => {
    const {
      pivot: described,
      table,
      codes,
    } = await run(
      'native-pivot-outline',
      pivot({
        groupBy: [{ field: 'team' }, { field: 'remote' }],
        pivotBy: [{ field: 'country' }, { field: 'year' }],
        groupRenderStrategy: 'multi-column',
        pivotGrandTotalColumnPosition: 'end',
      }),
    );
    expect(codes).toEqual([]);
    expect(described).toMatchObject({
      rowFields: ['Team', 'remote'],
      columnFields: ['Country', 'Year'],
      layout: 'outline',
      grandTotalColumn: true,
    });
    expect(child(table, 'location')!.attrs).toMatchObject({
      firstDataRow: '3',
      firstDataCol: '2',
    });
  });

  test('typed keys: numbers and booleans stay typed on the Data sheet', async () => {
    const { data } = await run(
      'native-pivot-typed-keys',
      pivot({
        groupBy: [{ field: 'remote' }],
        pivotBy: [{ field: 'year' }],
      }),
    );
    expect(rowValues(data!, 1, 2)).toEqual(['remote', 'Year']);
    expect(data!.cells.A2).toMatchObject({ type: 'boolean', value: true });
    expect(data!.cells.B2).toMatchObject({ type: 'number', value: 2021 });
  });

  test('a pivot with no groupBy: column fields only', async () => {
    const { pivot: described, codes } = await run(
      'native-pivot-no-groups',
      pivot({ groupBy: [] }),
    );
    expect(codes).toEqual([]);
    expect(described).toMatchObject({
      rowFields: [],
      columnFields: ['Country'],
    });
  });

  test('grandTotal: false leaves the bottom row out', async () => {
    const { pivot: described } = await run(
      'native-pivot-no-grand-total',
      pivot(),
      { grandTotal: false },
    );
    expect(described).toMatchObject({
      grandTotalRow: false,
      grandTotalColumn: false,
    });
  });

  test('pivotTotalColumnPosition: false turns the column subtotals off', async () => {
    const { pivot: described } = await run(
      'native-pivot-no-subtotals',
      pivot({
        pivotBy: [{ field: 'country' }, { field: 'year' }],
        pivotTotalColumnPosition: false,
      }),
    );
    expect(described!.columnSubtotals).toBe(false);
  });

  test('toKey and valueGetter keys are written as the grid groups them', async () => {
    const {
      data,
      pivot: described,
      codes,
    } = await run(
      'native-pivot-computed-keys',
      pivot({
        groupBy: [
          {
            field: 'salary',
            toKey: (value: number) => (value >= 80 ? 'high' : 'low'),
          } as any,
        ],
        pivotBy: [
          {
            field: 'year',
            valueGetter: ({ data }: any) => 'Y' + data.year,
          } as any,
        ],
      }),
    );
    expect(codes).toEqual([]);
    expect(rowValues(data!, 1, 2)).toEqual(['Salary', 'Year']);
    expect(rowValues(data!, 2, 2)).toEqual(['high', 'Y2021']);
    expect(rowValues(data!, 6, 2)).toEqual(['low', 'Y2021']);
    // the user's Salary column keeps the numbers the data field sums
    expect(described!.dataFields).toEqual([
      { name: 'Sum of salary', field: 'Salary (2)', function: 'sum' },
    ]);
  });

  test('a key column is named by the header of the column for its field or groupField, else by the field', async () => {
    const decade = ({ data }: any) => Math.floor(data.year / 10) * 10;
    const { data, codes } = await run(
      'native-pivot-key-names',
      pivot({
        columns: [
          ...columns.filter((column) => column.id !== 'country'),
          // a header the file can't hold as text
          { id: 'country', field: 'country', header: (() => 'Land') as any },
          // a computed column: found by its id, the entry's groupField
          { id: 'decade', header: 'Decade', valueGetter: decade },
        ],
        groupBy: [
          { groupField: 'decade', valueGetter: decade } as any,
          // no column for this one
          {
            groupField: 'band',
            valueGetter: ({ data }: any) =>
              data.salary >= 80 ? 'high' : 'low',
          } as any,
        ],
        pivotBy: [{ field: 'country' }],
      }),
    );
    expect(codes).not.toContain('pivot-fallback');
    expect(rowValues(data!, 1, 3)).toEqual(['Decade', 'band', 'country']);
    expect(rowValues(data!, 2, 3)).toEqual([2020, 'high', 'USA']);
  });
});

describe('a native PivotTable: the aggregations', () => {
  const reducers = {
    total: { ...sum('salary'), name: 'Total pay' },
    mean: avg('age'),
    people: rowCount,
    oldest: {
      field: 'age',
      initialValue: -Infinity,
      reducer: (a: number, v: number | null) =>
        typeof v === 'number' && v > a ? v : a,
    } as any,
    // nothing Excel has: the sum of squares
    squares: {
      field: 'salary',
      initialValue: 0,
      reducer: (a: number, v: number) => a + v * v,
    } as any,
  };

  // Cid is the only Blue person in Canada and has no age: a PivotTable has
  // an empty cell there, where the reducers below keep their start values
  // (0, null, -Infinity). That still counts as the same result.
  test('each one is written with the function that reproduces the grid; the others are left out', async () => {
    const {
      pivot: described,
      warnings,
      data,
    } = await run('native-pivot-reducers', pivot({ reducers }), {}, [
      'total',
      'mean',
      'people',
      'oldest',
    ]);
    expect(described!.dataFields).toEqual([
      { name: 'Total pay', field: 'Salary', function: 'sum' },
      { name: 'mean', field: 'Age', function: 'average' },
      // a reducer that reads no value counts a helper column of 1s
      { name: 'Count of people', field: 'people', function: 'count' },
      { name: 'oldest', field: 'Age', function: 'max' },
    ]);
    expect(rowValues(data!, 1, 9)[8]).toBe('people');
    expect(rowValues(data!, 2, 9)[8]).toBe(1);
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'pivot-reducer-dropped',
        reducerKeys: ['squares'],
      }),
    ]);
  });

  test('several data fields add the Values field to the columns', async () => {
    const { table } = await run(
      'native-pivot-two-values',
      pivot({ reducers: { total: sum('salary'), mean: avg('age') } }),
      {},
      ['total', 'mean'],
    );
    expect(
      children(child(table, 'colFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['1', '-2']);
  });

  test('a getter reducer gets a column of its values, named by its key', async () => {
    const {
      data,
      pivot: described,
      codes,
    } = await run(
      'native-pivot-getter',
      pivot({
        reducers: {
          bonus: {
            getter: (person: Person) => person.salary / 10,
            initialValue: 0,
            reducer: (a: number, v: number) => a + v,
          } as any,
        },
      }),
      {},
      ['bonus'],
    );
    expect(codes).toEqual([]);
    expect(rowValues(data!, 1, 9)[8]).toBe('bonus');
    expect(rowValues(data!, 2, 9)[8]).toBe(12);
    expect(described!.dataFields).toEqual([
      { name: 'Sum of bonus', field: 'bonus', function: 'sum' },
    ]);
  });

  test('a getter reducer reads the column its pivot columns inherit from, when its cells give the grid values', async () => {
    const withBonus = [
      ...columns,
      {
        id: 'bonus',
        header: 'Bonus',
        computedDataType: 'number',
        valueGetter: ({ data }: any) => data.salary / 10,
      },
    ] as typeof columns;
    const bonus = (inheritFromColumn: string) =>
      ({
        getter: (person: Person) => person.salary / 10,
        initialValue: 0,
        reducer: (a: number, v: number) => a + v,
        pivotColumn: { inheritFromColumn },
      } as any);

    const {
      data,
      pivot: described,
      codes,
      table,
      book,
    } = await run(
      'native-pivot-getter-column',
      pivot({ columns: withBonus, reducers: { bonus: bonus('bonus') } }),
      {
        numberFormat: (column) =>
          column.id === 'bonus' ? '#,##0.0' : undefined,
      },
      ['bonus'],
    );
    expect(codes).toEqual([]);
    // no column of its own: the Bonus column is the source, with its format
    expect(rowValues(data!, 1, 10)).toEqual([
      'Team',
      'Country',
      'Name',
      'Team (2)',
      'Country (2)',
      'Year',
      'Salary',
      'Age',
      'Bonus',
      null,
    ]);
    expect(described!.dataFields).toEqual([
      { name: 'Sum of bonus', field: 'Bonus', function: 'sum' },
    ]);
    const field = children(child(table, 'dataFields'), 'dataField')[0];
    const format = children(
      child(book.xml['xl/styles.xml'], 'numFmts'),
      'numFmt',
    ).find((fmt) => fmt.attrs.formatCode === '#,##0.0');
    expect(field.attrs.numFmtId).toBe(format!.attrs.numFmtId);

    // the Salary column doesn't give the bonus sums: the getter's column
    const other = await run(
      'native-pivot-getter-other-column',
      pivot({ columns: withBonus, reducers: { bonus: bonus('salary') } }),
      {},
      ['bonus'],
    );
    expect(other.codes).toEqual([]);
    expect(rowValues(other.data!, 1, 10)[9]).toBe('bonus');
    expect(other.pivot!.dataFields).toEqual([
      { name: 'Sum of bonus', field: 'bonus', function: 'sum' },
    ]);
  });

  test("a field reducer whose column doesn't give the grid values reads the field", async () => {
    const {
      data,
      pivot: described,
      codes,
    } = await run('native-pivot-field-fallback', pivot(), {
      // the Salary column as text, which Excel doesn't sum
      cell: ({ column, cell }) =>
        column.id === 'salary'
          ? { ...cell, value: '$' + String(cell.value) }
          : undefined,
    });
    expect(codes).toEqual([]);
    expect(rowValues(data!, 1, 9)).toEqual([
      'Team',
      'Country',
      'Name',
      'Team (2)',
      'Country (2)',
      'Year',
      'Salary (2)',
      'Age',
      'salary',
    ]);
    expect(rowValues(data!, 2, 9).slice(6)).toEqual(['$120', 31, 120]);
    expect(described!.dataFields).toEqual([
      { name: 'Sum of salary', field: 'salary', function: 'sum' },
    ]);
  });

  test('aggregations names the function to check; false leaves the reducer out', async () => {
    const both = { a: sum('salary'), b: sum('age') };
    const { pivot: described, warnings } = await run(
      'native-pivot-aggregations',
      pivot({ reducers: both }),
      { aggregations: { a: 'sum', b: false } },
      ['a'],
    );
    expect(described!.dataFields).toEqual([
      { name: 'a', field: 'Salary', function: 'sum' },
    ]);
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'pivot-reducer-dropped',
        reducerKeys: ['b'],
      }),
    ]);

    // a function that doesn't reproduce the grid's values fails the check
    const wrong = await run(
      'native-pivot-aggregations-wrong',
      pivot({ reducers: both }),
      { aggregations: { a: 'max' } },
      ['b'],
    );
    expect(wrong.pivot!.dataFields).toEqual([
      { name: 'b', field: 'Age', function: 'sum' },
    ]);
    expect(wrong.warnings[0]).toMatchObject({
      code: 'pivot-reducer-dropped',
      reducerKeys: ['a'],
    });
  });

  test('count and countA map to Count Numbers and Count', async () => {
    const counts = {
      numbers: {
        field: 'age',
        initialValue: 0,
        reducer: (a: number, v: unknown) => (typeof v === 'number' ? a + 1 : a),
      } as any,
    };
    const { pivot: described } = await run(
      'native-pivot-count',
      pivot({ reducers: counts }),
      { aggregations: { numbers: 'count' } },
      ['numbers'],
    );
    expect(described!.dataFields).toEqual([
      { name: 'numbers', field: 'Age', function: 'countNums' },
    ]);
  });

  test('numberFormat of the source column goes to the data field', async () => {
    const { table, book } = await run('native-pivot-format', pivot(), {
      numberFormat: (column) =>
        column.id === 'salary' ? '#,##0.00' : undefined,
    });
    const field = children(child(table, 'dataFields'), 'dataField')[0];
    const format = children(
      child(book.xml['xl/styles.xml'], 'numFmts'),
      'numFmt',
    ).find((fmt) => fmt.attrs.formatCode === '#,##0.00');
    expect(field.attrs.numFmtId).toBe(format!.attrs.numFmtId);
  });
});

describe('a native PivotTable: the column export props', () => {
  test("exportNumberFormat goes to the data field; exportValueFormat and exportStyle aren't used", async () => {
    let calls = 0;
    const withProps = columns.map((column) =>
      column.id === 'salary'
        ? {
            ...column,
            exportNumberFormat: '#,##0.000',
            exportStyle: () => {
              calls++;
              return { color: 'red' };
            },
            exportValueFormat: () => {
              calls++;
              return 'never';
            },
          }
        : column,
    ) as typeof columns;
    const {
      table,
      book,
      codes,
      pivot: described,
    } = await run('native-pivot-column-props', pivot({ columns: withProps }));
    // still a PivotTable, with the grid's values (checked by the fixture)
    expect(described).toBeDefined();
    expect(codes).toEqual([]);
    expect(calls).toBe(0);
    const field = children(child(table, 'dataFields'), 'dataField')[0];
    const format = children(
      child(book.xml['xl/styles.xml'], 'numFmts'),
      'numFmt',
    ).find((fmt) => fmt.attrs.formatCode === '#,##0.000');
    expect(field.attrs.numFmtId).toBe(format!.attrs.numFmtId);
  });
});

describe('a native PivotTable: the cell callback', () => {
  // the salaries as text, as some data sources hand numbers over
  const textPivot = () =>
    pivot({
      data: people.map((person) => ({
        ...person,
        salary: String(person.salary) as any,
      })),
      reducers: {
        salary: {
          field: 'salary',
          initialValue: 0,
          reducer: (a: number, v: string) => a + Number(v),
        } as any,
      },
    });

  test("without it: text Excel doesn't sum, so the fixed layout", async () => {
    const { codes, book } = await run('native-pivot-text-numbers', textPivot());
    expect(codes).toContain('pivot-fallback');
    expect(hasPivot(book)).toBe(false);
  });

  test('the Data sheet has the values it returns, and the table is checked against them', async () => {
    let first: unknown[] | undefined;
    const {
      data,
      pivot: described,
      codes,
    } = await run('native-pivot-cell', textPivot(), {
      cell: (params) => {
        if (params.column.id !== 'salary') {
          return undefined;
        }
        first = first ?? [
          params.format,
          params.ref,
          params.getRef('name'),
          params.isGroupRow,
          params.isGrandTotal,
        ];
        return { ...params.cell, value: Number(params.rawValue) };
      },
    });
    expect(codes).toEqual([]);
    expect(described!.dataFields).toEqual([
      { name: 'Sum of salary', field: 'Salary', function: 'sum' },
    ]);
    expect(data!.cells.G2).toMatchObject({ type: 'number', value: 120 });
    // ref and getRef: the cells of the Data sheet, after the two key columns
    expect(first).toEqual(['excel', 'G2', 'C2', false, false]);
  });

  test('a value it returns as null is a blank cell; a number format it returns is kept', async () => {
    const {
      data,
      pivot: described,
      codes,
    } = await run('native-pivot-cell-format', pivot(), {
      cell: ({ column, cell }) =>
        column.id === 'salary'
          ? { ...cell, numberFormat: '0.0' }
          : column.id === 'name'
          ? null
          : undefined,
    });
    expect(codes).toEqual([]);
    expect(described).toBeDefined();
    expect(data!.cells.C2).toBeUndefined();
    expect(data!.cells.G2).toMatchObject({
      value: 120,
      style: { numFmt: '0.0' },
    });
  });
});

describe('a native PivotTable: the fixed layout instead', () => {
  const expectFixed = async (
    fixture: string,
    snapshot: ExportSnapshot<Person>,
    options: ExcelExportOptions<Person> = {},
    codes: string[] = ['pivot-fallback'],
  ) => {
    const result = await run(fixture, snapshot, options);
    expect(hasPivot(result.book)).toBe(false);
    expect(result.book.sheets.length).toBe(1);
    expect(result.codes).toEqual(codes);
    return result;
  };

  test('a rows function or rows: selected', async () => {
    await expectFixed('native-pivot-fallback-rows-fn', pivot(), {
      rows: () => true,
    });
    await expectFixed('native-pivot-fallback-selected', pivot(), {
      rows: 'selected',
    });
  });

  test('a server-side pivot', async () => {
    await expectFixed('native-pivot-fallback-lazy', {
      ...pivot(),
      isLazy: true,
    });
  });

  test('no reducers, or none that Excel reproduces', async () => {
    await expectFixed(
      'native-pivot-fallback-no-reducers',
      pivot({ reducers: {} }),
    );
    const { main } = await expectFixed(
      'native-pivot-fallback-unverified',
      pivot({
        reducers: {
          squares: {
            field: 'salary',
            initialValue: 0,
            reducer: (a: number, v: number) => a + v * v,
          } as any,
        },
      }),
    );
    // the fixed cells hold the grid's own values
    expect(main.cells.A2.value).toBe('Blue');
  });

  test('keys Excel would merge: the same text in another case, two blank keys', async () => {
    const mixedCase = people.map((person, i) =>
      i === 3 ? { ...person, country: 'usa' } : person,
    );
    await expectFixed('native-pivot-fallback-case', pivot({ data: mixedCase }));
    const blanks = people.map((person, i) =>
      i === 0
        ? { ...person, country: '' }
        : i === 1
        ? { ...person, country: null as any }
        : person,
    );
    await expectFixed('native-pivot-fallback-blanks', pivot({ data: blanks }));
  });

  test('one blank key is fine', async () => {
    const oneBlank = people.map((person, i) =>
      i === 0 ? { ...person, country: null as any } : person,
    );
    const { codes, book } = await run(
      'native-pivot-one-blank',
      pivot({ data: oneBlank }),
    );
    expect(codes).toEqual([]);
    expect(hasPivot(book)).toBe(true);
  });

  test('no effect and no warning: a grid that is not pivoted, rows: all, own rows, cells', async () => {
    const grouped = pivot({ pivotBy: undefined });
    await expectFixed('native-pivot-not-pivoted', grouped, {}, []);
    const all = await run('native-pivot-rows-all', pivot(), { rows: 'all' });
    expect(hasPivot(all.book)).toBe(false);
    expect(all.codes).toEqual([]);
    const own = await run('native-pivot-own-rows', pivot(), {
      rows: people.slice(0, 2),
    });
    expect(hasPivot(own.book)).toBe(false);
    expect(own.codes).toEqual([]);
    const cells = await run('native-pivot-cells', pivot(), {
      cells: () => true,
    });
    expect(hasPivot(cells.book)).toBe(false);
    expect(cells.codes).toEqual([]);
  });

  test('pivotTable off: the fixed layout, as before', async () => {
    const { book, codes } = await run('native-pivot-off', pivot(), {
      pivotTable: false,
    });
    expect(hasPivot(book)).toBe(false);
    expect(codes).toEqual([]);
  });
});

describe('a native PivotTable: what it reports', () => {
  test('outline: false or a function is ignored and reported', async () => {
    const off = await run('native-pivot-outline-false', pivot(), {
      outline: false,
    });
    expect(off.codes).toEqual(['outline-ignored']);
    expect(hasPivot(off.book)).toBe(true);
    const fn = await run('native-pivot-outline-fn', pivot(), {
      outline: () => 'collapsed',
    });
    expect(fn.codes).toEqual(['outline-ignored']);
    const on = await run('native-pivot-outline-true', pivot(), {
      outline: true,
    });
    expect(on.codes).toEqual([]);
  });

  test('a changed pivot header and a hidden pivot group', async () => {
    const changed = await run(
      'native-pivot-header-changed',
      pivot({
        pivotBy: [{ field: 'country' }, { field: 'year' }],
        pivotColumns: { 'salary:Canada/2020': { header: 'CA 20' } },
        pivotColumnGroups: { USA: { header: 'United States' } },
        columnGroupVisibility: { Canada: false },
      }),
    );
    expect(changed.warnings).toEqual([
      expect.objectContaining({
        code: 'pivot-header-dropped',
        columnIds: ['salary:Canada/2020'],
        columnGroupIds: expect.arrayContaining(['Canada', 'USA']),
      }),
    ]);
    expect(hasPivot(changed.book)).toBe(true);
  });

  test('warnings of the user columns are reported once', async () => {
    const withObject = people.map((person, i) =>
      i === 0 ? { ...person, name: { first: 'Ana' } as any } : person,
    );
    const { warnings } = await run(
      'native-pivot-value-dropped',
      pivot({ data: withObject }),
    );
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'value-dropped',
        count: 1,
        columnIds: ['name'],
      }),
    ]);
  });

  test('a fallback reports nothing of the Data sheet it gave up on', async () => {
    const withObject = people.map((person, i) =>
      i === 0 ? { ...person, name: { first: 'Ana' } as any } : person,
    );
    const { codes } = await run(
      'native-pivot-fallback-quiet',
      pivot({ data: withObject, reducers: {} }),
      { columns: ['name', 'nope'] },
    );
    expect(codes).toContain('pivot-fallback');
    expect(codes).not.toContain('value-dropped');
  });
});

describe('a native PivotTable: Data-sheet names', () => {
  test('unique ignoring case; a repeated user name gets its group path, then a suffix', async () => {
    const { data } = await run(
      'native-pivot-names',
      pivot({
        columns: [
          { id: 'a', field: 'name', header: 'Info', columnGroup: 'person' },
          { id: 'b', field: 'age', header: 'info', columnGroup: 'numbers' },
          {
            id: 'c',
            field: 'salary',
            header: 'TEAM',
            computedDataType: 'number',
          },
          { id: 'd', field: 'year', header: '  ' },
          { id: 'e', field: 'year', header: 'Team (2)' },
        ],
        columnGroups: {
          person: { header: 'Person' },
          numbers: { header: 'Numbers' },
        },
      }),
    );
    expect(rowValues(data!, 1, 7)).toEqual([
      'team',
      'country',
      'Person / Info',
      'Numbers / info',
      // "Team (2)" belongs to a column still to come
      'TEAM (3)',
      'd',
      'Team (2)',
    ]);
  });
});

describe('a native PivotTable: the check against the grid', () => {
  test('an infinite grid value is not within tolerance of a finite one', async () => {
    // max with a -Infinity start over text: the grid shows -Infinity, Excel 0
    const data = people.map((person) => ({ ...person, age: 'n/a' as any }));
    const { codes, book } = await run(
      'native-pivot-infinity',
      pivot({
        data,
        reducers: {
          oldest: {
            field: 'age',
            initialValue: -Infinity,
            reducer: (a: number, v: unknown) =>
              typeof v === 'number' && v > a ? v : a,
          } as any,
        },
      }),
      {},
      ['oldest'],
    );
    // (the fixed layout then reports the -Infinity cells it can't write)
    expect(codes).toContain('pivot-fallback');
    expect(hasPivot(book)).toBe(false);
  });
});

describe('a native PivotTable: deep groups and pivots', () => {
  test('three group levels, two pivot levels, three reducers; the collapsed groups are carried over', async () => {
    const {
      pivot: described,
      codes,
      data,
    } = await run(
      'native-pivot-deep',
      pivot({
        groupBy: [{ field: 'team' }, { field: 'country' }, { field: 'name' }],
        pivotBy: [{ field: 'year' }, { field: 'remote' }],
        reducers: {
          total: { ...sum('salary'), name: 'Total pay' },
          mean: avg('age'),
          people: rowCount,
        },
        collapsedGroups: [['Blue'], ['Red', 'Canada']],
        pivotGrandTotalColumnPosition: 'end',
      }),
      {},
      ['total', 'mean', 'people'],
    );
    expect(codes).toEqual([]);
    // The fields that can be collapsed list their items, in the grid's order.
    // Blue is collapsed. Canada is collapsed under Red only, and a PivotTable
    // collapses an item everywhere, so it stays expanded. The last field has
    // nothing under it: no list.
    expect(described!.items).toEqual({
      Team: { order: ['Blue', 'Red', 'Green'], collapsed: ['Blue'] },
      Country: { order: ['USA', 'Canada'], collapsed: [] },
    });
    expect(described).toMatchObject({
      rowFields: ['Team', 'Country', 'Name'],
      columnFields: ['Year', 'remote'],
      dataFields: [
        { name: 'Total pay', field: 'Salary', function: 'sum' },
        { name: 'mean', field: 'Age', function: 'average' },
        { name: 'Count of people', field: 'people', function: 'count' },
      ],
      grandTotalColumn: true,
      columnSubtotals: true,
    });
    expect(rowValues(data!, 1, 5)).toEqual([
      'Team',
      'Country',
      'Name',
      'Year',
      'remote',
    ]);
    // the Data sheet has every leaf row, whatever the collapsed groups
    expect(data!.cells.A9.value).toBe('Green');
    expect(data!.cells.A10).toBeUndefined();
  });
});

describe('a native PivotTable: collapsed groups', () => {
  const twoLevels = (overrides: Partial<MakeSnapshotParams<Person>> = {}) =>
    pivot({
      groupBy: [{ field: 'team' }, { field: 'country' }],
      ...overrides,
    });

  test('a collapsed top-level group is a collapsed item; the items keep the grid order', async () => {
    const {
      pivot: described,
      table,
      cache,
    } = await run(
      'native-pivot-collapsed',
      twoLevels({ collapsedGroups: [['Red']] }),
    );
    expect(described!.items).toEqual({
      Team: { order: ['Blue', 'Red', 'Green'], collapsed: ['Red'] },
    });
    // the items point into the cache's list of values
    const shared = child(
      children(child(cache, 'cacheFields'), 'cacheField')[0],
      'sharedItems',
    )!;
    expect(shared.children.map((node) => node.attrs.v)).toEqual([
      'Blue',
      'Red',
      'Green',
    ]);
    const fields = children(child(table, 'pivotFields'), 'pivotField');
    expect(
      children(child(fields[0], 'items'), 'item').map((item) => item.attrs),
    ).toEqual([{ x: '0' }, { x: '1', sd: '0' }, { x: '2' }, { t: 'default' }]);
    // the last row field keeps its placeholder
    expect(
      children(child(fields[1], 'items'), 'item').map((item) => item.attrs),
    ).toEqual([{ t: 'default' }]);
  });

  test('nothing collapsed: the items are listed, none with sd', async () => {
    const { pivot: described } = await run(
      'native-pivot-expanded',
      twoLevels(),
    );
    expect(described!.items).toEqual({
      Team: { order: ['Blue', 'Red', 'Green'], collapsed: [] },
    });
  });

  test('one group level: nothing can be collapsed, so no items are listed', async () => {
    const { pivot: described } = await run(
      'native-pivot-one-level',
      pivot({ collapsedGroups: [['Red']] }),
    );
    expect(described!.items).toBeUndefined();
  });

  test('an inner item is collapsed only when it is collapsed under every parent', async () => {
    const threeLevels = (collapsedGroups: any[][]) =>
      pivot({
        groupBy: [{ field: 'team' }, { field: 'country' }, { field: 'name' }],
        collapsedGroups,
      });
    const everywhere = await run(
      'native-pivot-collapsed-everywhere',
      threeLevels([
        ['Blue', 'Canada'],
        ['Red', 'Canada'],
        ['Green', 'Canada'],
      ]),
    );
    expect(everywhere.pivot!.items).toEqual({
      Team: { order: ['Blue', 'Red', 'Green'], collapsed: [] },
      Country: { order: ['USA', 'Canada'], collapsed: ['Canada'] },
    });
    const somewhere = await run(
      'native-pivot-collapsed-somewhere',
      threeLevels([
        ['Blue', 'Canada'],
        ['Red', 'Canada'],
      ]),
    );
    expect(somewhere.pivot!.items!.Country.collapsed).toEqual([]);
  });

  test('number keys are listed as numbers', async () => {
    const { pivot: described, cache } = await run(
      'native-pivot-collapsed-numbers',
      pivot({
        groupBy: [{ field: 'year' }, { field: 'team' }],
        collapsedGroups: [[2020]],
      }),
    );
    expect(described!.items).toEqual({
      Year: { order: [2021, 2020], collapsed: [2020] },
    });
    const shared = child(
      children(child(cache, 'cacheFields'), 'cacheField')[0],
      'sharedItems',
    )!;
    expect(shared.attrs).toMatchObject({
      containsNumber: '1',
      containsInteger: '1',
      minValue: '2020',
      maxValue: '2021',
    });
  });

  test('boolean or blank keys: the field keeps its placeholder, and the table opens expanded there', async () => {
    const booleans = await run(
      'native-pivot-collapsed-booleans',
      pivot({
        groupBy: [{ field: 'remote' }, { field: 'team' }],
        collapsedGroups: [[true]],
      }),
    );
    expect(booleans.pivot!.items).toBeUndefined();
    const withBlank = people.map((person, i) =>
      i === 0 ? { ...person, team: null as any } : person,
    );
    const blank = await run(
      'native-pivot-collapsed-blank',
      twoLevels({ data: withBlank, collapsedGroups: [['Red']] }),
    );
    expect(blank.pivot!.items).toBeUndefined();
  });
});

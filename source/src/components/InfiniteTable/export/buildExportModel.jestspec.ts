import { CellSelectionState } from '../../DataSource/CellSelectionState';
import { buildExportModel, type ExportFormat } from './buildExportModel';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type { ExportCell, ExportOptions } from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  age: number;
  country: string;
  city: string;
  salary: number;
  birthDate?: any;
  status?: string;
  tags?: any;
};

const people: Person[] = [
  {
    id: 1,
    name: 'Ana',
    age: 30,
    country: 'Italy',
    city: 'Rome',
    salary: 100,
    status: 'a',
  },
  {
    id: 2,
    name: 'Bob',
    age: 40,
    country: 'Italy',
    city: 'Rome',
    salary: 200,
    status: 'b',
  },
  {
    id: 3,
    name: 'Cid',
    age: 50,
    country: 'Italy',
    city: 'Milan',
    salary: 300,
    status: 'a',
  },
  {
    id: 4,
    name: 'Dan',
    age: 20,
    country: 'USA',
    city: 'LA',
    salary: 400,
    status: 'b',
  },
];

const baseColumns: MakeSnapshotParams<Person>['columns'] = [
  { id: 'name', field: 'name', header: 'Name' },
  { id: 'age', field: 'age', header: 'Age', computedDataType: 'number' },
  {
    id: 'salary',
    field: 'salary',
    header: 'Salary',
    computedDataType: 'number',
  },
];

function run(
  params: Partial<MakeSnapshotParams<Person>>,
  options: ExportOptions<Person> & Record<string, any> = {},
  format: ExportFormat = 'excel',
) {
  const snapshot = makeSnapshot<Person>({
    data: people,
    primaryKey: 'id',
    columns: baseColumns,
    ...params,
  });
  const warnings = new WarningCollector();
  const model = buildExportModel(snapshot, options, format, warnings);
  const rows = Array.from(model.rows(), (row) => ({
    kind: row.kind,
    level: row.level,
    collapsed: row.collapsed,
    id: row.rowInfo?.id,
    values: row.cells.map((c) => c.cell.value),
    cells: row.cells.map((c) => ({ ...c.cell })),
    raw: row.cells.map((c) => c.rawValue),
  }));
  return { model, rows, warnings: warnings.toList() };
}

describe('buildExportModel: flat grids', () => {
  it('exports the visible columns in order, with typed values and header names', () => {
    const { model, rows } = run({});
    expect(model.columns.map((c) => c.id)).toEqual(['name', 'age', 'salary']);
    expect(model.names).toEqual(['Name', 'Age', 'Salary']);
    expect(model.headerRows).toHaveLength(1);
    expect(model.flat).toBe(true);
    expect(rows.map((r) => r.values)).toEqual([
      ['Ana', 30, 100],
      ['Bob', 40, 200],
      ['Cid', 50, 300],
      ['Dan', 20, 400],
    ]);
  });

  it('skips render-only and hidden columns by default, keeps them when listed', () => {
    const columns = [
      ...baseColumns,
      { id: 'actions', header: 'Actions' },
      { id: 'city', field: 'city' as const, computedVisible: false },
    ];
    expect(run({ columns }).model.columns.map((c) => c.id)).toEqual([
      'name',
      'age',
      'salary',
    ]);
    expect(
      run({ columns }, { columns: 'all' }).model.columns.map((c) => c.id),
    ).toEqual(['name', 'age', 'salary', 'city']);
    expect(
      run(
        { columns },
        { columns: ['actions', 'name', 'nope'] },
      ).model.columns.map((c) => c.id),
    ).toEqual(['actions', 'name']);
  });

  it('reports unknown column ids and an empty column list', () => {
    const { warnings } = run({}, { columns: ['nope'] });
    expect(warnings.map((w) => w.code)).toEqual([
      'columns-unknown',
      'no-columns',
    ]);
    expect(warnings[0].columnIds).toEqual(['nope']);
  });

  it('passes exportedByDefault to a columns function', () => {
    const columns = [
      ...baseColumns,
      { id: 'city', field: 'city' as const, computedVisible: false },
    ];
    const seen: [string, boolean][] = [];
    run(
      { columns },
      {
        columns: (c, info) => {
          seen.push([c.id, info.exportedByDefault]);
          return info.exportedByDefault && c.id !== 'age';
        },
      },
    );
    expect(seen).toEqual([
      ['name', true],
      ['age', true],
      ['salary', true],
      ['city', false],
    ]);
  });

  it('uses the column width, the columnWidth option and the default width', () => {
    const columns = [
      { id: 'name', field: 'name' as const, computedWidth: 150 },
      { id: 'age', field: 'age' as const, computedWidth: 0 },
    ];
    expect(run({ columns }).model.columns.map((c) => c.width)).toEqual([
      150, 200,
    ]);
    expect(
      run(
        { columns },
        { columnWidth: (c: any) => (c.id === 'age' ? 80 : undefined) },
      ).model.columns.map((c) => c.width),
    ).toEqual([150, 80]);
  });

  it('types values by their JavaScript type, never by their text', () => {
    const data: any[] = [
      { id: 1, name: '00123', age: '1e5', salary: ' 12 ' },
      { id: 2, name: true, age: null, salary: undefined },
      { id: 3, name: ['a', 1, null], age: { x: 1 }, salary: 5 },
    ];
    const { rows, warnings } = run({ data });
    expect(rows.map((r) => r.values)).toEqual([
      ['00123', '1e5', ' 12 '],
      [true, null, null],
      ['a, 1, ', null, 5],
    ]);
    expect(warnings.find((w) => w.code === 'value-dropped')).toMatchObject({
      count: 1,
      columnIds: ['age'],
    });
  });

  it('reads dates in date columns from Dates, epoch numbers and ISO strings', () => {
    const data: any[] = [
      { id: 1, birthDate: '2024-01-15' },
      { id: 2, birthDate: '2024-01-15T10:30:00' },
      { id: 3, birthDate: '2024-01-15T10:30:00Z' },
      { id: 4, birthDate: new Date(2020, 5, 1) },
      { id: 5, birthDate: new Date(2020, 5, 1).getTime() },
      { id: 6, birthDate: '15/01/2024' },
      { id: 7, birthDate: '2024-02-30' },
    ];
    const columns = [
      {
        id: 'birthDate',
        field: 'birthDate' as const,
        computedDataType: 'date',
      },
    ];
    const values = run({ data, columns }).rows.map((r) => r.values[0]);
    const parts = (d: any) =>
      d instanceof Date
        ? [
            d.getFullYear(),
            d.getMonth() + 1,
            d.getDate(),
            d.getHours(),
            d.getMinutes(),
          ]
        : d;
    expect(parts(values[0])).toEqual([2024, 1, 15, 0, 0]);
    expect(parts(values[1])).toEqual([2024, 1, 15, 10, 30]);
    const utc = new Date(Date.UTC(2024, 0, 15, 10, 30));
    expect(parts(values[2])).toEqual(parts(utc));
    expect(parts(values[3])).toEqual([2020, 6, 1, 0, 0]);
    expect(parts(values[4])).toEqual([2020, 6, 1, 0, 0]);
    expect(values[5]).toBe('15/01/2024');
    expect(values[6]).toBe('2024-02-30');
  });

  it('uses formatted text only where the raw value is not a number or date', () => {
    const columns = [
      {
        id: 'status',
        field: 'status' as const,
        valueFormatter: ({ value }: any) =>
          value === 'a' ? 'Active' : 'Blocked',
      },
      {
        id: 'age',
        field: 'age' as const,
        valueFormatter: ({ value }: any) => `${value} years`,
      },
    ];
    const { rows } = run({ columns });
    expect(rows.map((r) => r.values)).toEqual([
      ['Active', 30],
      ['Blocked', 40],
      ['Active', 50],
      ['Blocked', 20],
    ]);
  });

  it('writes raw values in CSV', () => {
    const columns = [
      {
        id: 'status',
        field: 'status' as const,
        valueFormatter: ({ value }: any) =>
          value === 'a' ? 'Active' : 'Blocked',
      },
      { id: 'tags', field: 'tags' as const },
    ];
    const data: any[] = [
      { id: 1, status: 'a', tags: ['x', 'y'] },
      { id: 2, status: 'b', tags: { a: 1 } },
    ];
    const { rows } = run({ data, columns }, {}, 'csv');
    expect(rows.map((r) => r.values)).toEqual([
      ['a', 'x, y'],
      ['b', '{"a":1}'],
    ]);
  });

  it('applies the numberFormat option to number and date cells only', () => {
    const { rows } = run(
      {},
      {
        numberFormat: (c: any) =>
          c.id === 'salary' || c.id === 'name' ? '#,##0.00' : undefined,
      },
    );
    expect(rows[0].cells[0]).toEqual({ value: 'Ana' });
    expect(rows[0].cells[2]).toEqual({ value: 100, numberFormat: '#,##0.00' });
  });
});

describe('buildExportModel: rows', () => {
  it("rows: 'selected' and a rows function", () => {
    const selected = run(
      { isRowSelected: (d) => d.id % 2 === 0 },
      { rows: 'selected' },
    );
    expect(selected.rows.map((r) => r.id)).toEqual([2, 4]);
    const fn = run(
      {},
      { rows: (r) => !r.isGroupRow && (r.data as Person).age > 30 },
    );
    expect(fn.rows.map((r) => r.id)).toEqual([2, 3]);
  });

  it('rows: T[] keeps the given order and gets a synthetic rowInfo', () => {
    const seen: any[] = [];
    const { rows } = run(
      {},
      {
        rows: [people[3], people[0]],
        cell: ({ rowInfo, isGrandTotal }) => {
          if (!isGrandTotal) {
            seen.push([rowInfo.id, rowInfo.indexInAll, rowInfo.isGroupRow]);
          }
          return undefined;
        },
      },
    );
    expect(rows.map((r) => r.id)).toEqual([4, 1]);
    expect(seen.slice(0, 1)).toEqual([[4, 0, false]]);
  });

  it("rows: 'all' sorts a copy with the grid's sort", () => {
    const snapshot = makeSnapshot<Person>({
      data: people,
      primaryKey: 'id',
      columns: baseColumns,
    });
    snapshot.sortInfo = [{ field: 'age', dir: -1 } as any];
    const model = buildExportModel(
      snapshot,
      { rows: 'all' },
      'excel',
      new WarningCollector(),
    );
    expect(Array.from(model.rows(), (r) => r.rowInfo.id)).toEqual([3, 2, 1, 4]);
    expect(snapshot.originalDataArray.map((p) => p.id)).toEqual([1, 2, 3, 4]);
  });
});

describe('buildExportModel: cells', () => {
  it("cells: 'selected' keeps the rows and columns with a selected cell", () => {
    const cellSelection = new CellSelectionState();
    cellSelection.selectCell(2, 'age');
    cellSelection.selectCell(4, 'salary');
    const { model, rows } = run({ cellSelection }, { cells: 'selected' });
    expect(model.columns.map((c) => c.id)).toEqual(['age', 'salary']);
    expect(rows.map((r) => r.values)).toEqual([
      [40, undefined],
      [undefined, 400],
    ]);
    // the grid's lookup cache was not used
    expect((cellSelection as any).cache.size ?? 0).toBe(0);
  });

  it("cells: 'selected' with nothing selected writes only the header", () => {
    const { model, rows, warnings } = run(
      { cellSelection: new CellSelectionState() },
      { cells: 'selected' },
    );
    expect(rows).toEqual([]);
    expect(model.columns.map((c) => c.id)).toEqual(['name', 'age', 'salary']);
    expect(warnings.map((w) => w.code)).toEqual(['no-selected-cells']);
  });

  it('a cells function blanks cells and skips rows with none left', () => {
    const { rows } = run(
      {},
      {
        cells: (rowInfo, column) =>
          column.id === 'name' && (rowInfo.data as Person).age >= 40,
      },
    );
    expect(rows.map((r) => r.values)).toEqual([
      ['Bob', undefined, undefined],
      ['Cid', undefined, undefined],
    ]);
  });
});

describe('buildExportModel: grouped grids', () => {
  const grouped: Partial<MakeSnapshotParams<Person>> = {
    groupBy: [{ field: 'country' }],
    groupColumn: true,
    reducers: {
      salary: {
        field: 'salary',
        initialValue: 0,
        reducer: (a: number, v: number) => a + v,
      } as any,
    },
  };

  it('writes group rows as plain rows, with levels and the reducer values', () => {
    const { model, rows } = run(grouped, { outline: false });
    expect(model.outline).toBe(false);
    expect(model.hasGrandTotal).toBe(false);
    expect(model.flat).toBe(false);
    expect(rows.map((r) => [r.kind, r.level, r.values])).toEqual([
      ['group', 0, ['Italy', null, null, 600]],
      ['row', 1, [null, 'Ana', 30, 100]],
      ['row', 1, [null, 'Bob', 40, 200]],
      ['row', 1, [null, 'Cid', 50, 300]],
      ['group', 0, ['USA', null, null, 400]],
      ['row', 1, [null, 'Dan', 20, 400]],
    ]);
  });

  it('includes the rows inside collapsed groups, with the group collapsed', () => {
    const { rows } = run(
      { ...grouped, collapsedGroups: [['Italy']] },
      { outline: false },
    );
    expect(
      rows.map((r) => [r.kind, r.collapsed, r.values[0] ?? r.values[1]]),
    ).toEqual([
      ['group', true, 'Italy'],
      ['row', false, 'Ana'],
      ['row', false, 'Bob'],
      ['row', false, 'Cid'],
      ['group', false, 'USA'],
      ['row', false, 'Dan'],
    ]);
  });

  it('moves rows up a level when their group row is rejected', () => {
    const { rows, model } = run(grouped, { rows: (r) => !r.isGroupRow });
    expect(rows.map((r) => r.level)).toEqual([0, 0, 0, 0]);
    // a flat sheet from a grouped grid drops the generated group column
    expect(model.flat).toBe(true);
    expect(model.columns.map((c) => c.id)).toEqual(['name', 'age', 'salary']);
  });
});

describe('buildExportModel: the cell callback', () => {
  it('keeps, empties or replaces cells, with a lazy formattedValue', () => {
    let formatterCalls = 0;
    const columns = [
      ...baseColumns,
      {
        id: 'status',
        field: 'status' as const,
        valueFormatter: ({ value }: any) => {
          formatterCalls++;
          return value === 'a' ? 'Active' : 'Blocked';
        },
      },
    ];
    formatterCalls = 0;
    const { rows } = run(
      { columns },
      {
        cell: ({
          column,
          cell,
          formattedValue,
          ref,
          getRef,
        }): ExportCell | null | undefined => {
          if (column.id === 'name') {
            return null;
          }
          if (column.id === 'age') {
            return {
              ...cell,
              value: `${ref}|${getRef('salary')}|${getRef('nope')}`,
            };
          }
          if (column.id === 'status') {
            return { value: String(formattedValue).toUpperCase() };
          }
          return undefined;
        },
      },
    );
    expect(rows[0].values).toEqual([null, 'B2|C2|', 100, 'ACTIVE']);
    expect(rows[1].values).toEqual([null, 'B3|C3|', 200, 'BLOCKED']);
    // the formatter ran once per status cell for the default value, and once
    // more per read of formattedValue
    expect(formatterCalls).toBe(8);
  });

  it('gives empty refs outside Excel', () => {
    const refs: string[] = [];
    run(
      {},
      {
        cell: ({ ref, getRef }) => {
          refs.push(ref + getRef('age'));
          return undefined;
        },
      },
      'csv',
    );
    expect(refs.every((r) => r === '')).toBe(true);
  });
});

describe('buildExportModel: outline and aggregations', () => {
  const sum = (key: string, field: keyof Person, extra: any = {}) => ({
    [key]: {
      field,
      initialValue: 0,
      reducer: (a: number, v: number) => a + v,
      ...extra,
    } as any,
  });
  const grouped = (
    extra: Partial<MakeSnapshotParams<Person>> = {},
  ): Partial<MakeSnapshotParams<Person>> => ({
    groupBy: [{ field: 'country' }],
    groupColumn: true,
    reducers: sum('salary', 'salary'),
    ...extra,
  });

  it('writes SUBTOTAL formulas with the grid value cached, and a Grand Total row', () => {
    const { model, rows } = run(grouped());
    expect(model.outline).toBe(true);
    expect(model.hasGrandTotal).toBe(true);
    expect(model.maxLevel).toBe(1);
    // header row 1, Italy on row 2, its leaves on 3-5, USA on 6, Dan on 7
    expect(rows[0].cells[3]).toMatchObject({
      value: 600,
      formula: 'SUBTOTAL(9,D3:D5)',
    });
    expect(rows[4].cells[3]).toMatchObject({
      value: 400,
      formula: 'SUBTOTAL(9,D7:D7)',
    });
    const total = rows[rows.length - 1];
    expect(total.kind).toBe('grandTotal');
    expect(total.cells[0]).toEqual({
      value: 'Grand Total',
      style: { fontWeight: 'bold' },
    });
    expect(total.cells[3]).toMatchObject({
      value: 1000,
      formula: 'SUBTOTAL(9,D2:D7)',
    });
  });

  it('marks collapsed groups and hides their rows; the outline function wins', () => {
    const own = run(grouped({ collapsedGroups: [['Italy']] }));
    expect(own.rows.slice(0, 6).map((r) => [r.kind, r.collapsed])).toEqual([
      ['group', true],
      ['row', false],
      ['row', false],
      ['row', false],
      ['group', false],
      ['row', false],
    ]);
    const snapshot = makeSnapshot<Person>({
      data: people,
      primaryKey: 'id',
      columns: baseColumns,
      ...grouped({ collapsedGroups: [['Italy']] }),
    } as MakeSnapshotParams<Person>);
    const model = buildExportModel(
      snapshot,
      { outline: () => 'expanded' },
      'excel',
      new WarningCollector(),
    );
    expect(
      Array.from(model.rows(), (r) => [r.collapsed, r.hidden]).slice(0, 2),
    ).toEqual([
      [false, false],
      [false, false],
    ]);
    const hidden = buildExportModel(
      snapshot,
      {},
      'excel',
      new WarningCollector(),
    );
    expect(Array.from(hidden.rows(), (r) => r.hidden).slice(0, 6)).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it('identifies average, count and min by checking the grid values', () => {
    const reducers = {
      avgAge: {
        field: 'age',
        initialValue: 0,
        reducer: (a: number, v: number) => a + v,
        done: (sum: number, arr: any[]) => sum / arr.length,
      } as any,
      count: {
        initialValue: 0,
        field: 'salary',
        reducer: (a: number) => a + 1,
      } as any,
      lowest: {
        field: 'age',
        initialValue: Infinity,
        reducer: (a: number, v: number) => Math.min(a, v),
      } as any,
    };
    const columns = [
      { id: 'name', field: 'name' as const },
      { id: 'avgAge', field: 'age' as const },
      { id: 'count', field: 'salary' as const },
      { id: 'lowest', field: 'age' as const },
    ];
    const { rows, warnings } = run(grouped({ reducers, columns }));
    expect(rows[0].cells[2]).toMatchObject({
      value: 40,
      formula: 'SUBTOTAL(1,C3:C5)',
    });
    expect(rows[0].cells[3]).toMatchObject({
      value: 3,
      formula: 'SUBTOTAL(2,D3:D5)',
    });
    expect(rows[0].cells[4]).toMatchObject({
      value: 30,
      formula: 'SUBTOTAL(5,E3:E5)',
    });
    expect(warnings.filter((w) => w.code !== 'header-fallback')).toEqual([]);
  });

  it('writes fixed values for a reducer Excel can not express', () => {
    const reducers = {
      salary: {
        field: 'salary',
        initialValue: 0,
        reducer: (a: number, v: number) => a + v * 2,
      } as any,
    };
    const { rows, warnings } = run(grouped({ reducers }));
    expect(rows[0].cells[3]).toMatchObject({ value: 1200 });
    expect(
      warnings.map((w) => w.code).filter((c) => c !== 'header-fallback'),
    ).toEqual(['reducer-fixed']);
    // aggregations: false writes fixed values without a warning
    const off = run(grouped({ reducers }), { aggregations: { salary: false } });
    expect(off.warnings.filter((w) => w.code !== 'header-fallback')).toEqual(
      [],
    );
  });

  it('caches its own result for a group with leaves left out', () => {
    // with one-row groups left complete, several functions agree: the
    // aggregations option names the one to write (the key, "salary", names
    // none, and the reducer's name is a label, not read)
    const { rows } = run(
      grouped({ reducers: sum('salary', 'salary', { name: 'Salary sum' }) }),
      {
        rows: (r) => r.isGroupRow || (r.data as Person).id !== 2,
        aggregations: { salary: 'sum' },
      },
    );
    expect(rows[0].cells[3]).toMatchObject({
      value: 400,
      formula: 'SUBTOTAL(9,D3:D4)',
    });
    const total = rows[rows.length - 1];
    expect(total.cells[3]).toMatchObject({
      value: 800,
      formula: 'SUBTOTAL(9,D2:D6)',
    });
  });

  it('keeps the numberFormat and style the cell callback returns on SUBTOTAL cells', () => {
    const { rows } = run(grouped(), {
      cell: ({ cell, column, isGroupRow }) =>
        column.id === 'salary' && isGroupRow
          ? { value: 'ignored', numberFormat: '0.0' }
          : cell,
    });
    expect(rows[0].cells[3]).toMatchObject({
      value: 600,
      formula: 'SUBTOTAL(9,D3:D5)',
      numberFormat: '0.0',
    });
  });

  it('writes no Grand Total row with grandTotal: false, and one for an ungrouped grid with aggregations', () => {
    expect(run(grouped(), { grandTotal: false }).model.hasGrandTotal).toBe(
      false,
    );
    const flat = run(
      { reducers: sum('salary', 'salary') },
      { aggregations: { salary: 'sum' } },
    );
    expect(flat.model.hasGrandTotal).toBe(true);
    const total = flat.rows[flat.rows.length - 1];
    expect(total.cells[0]).toEqual({
      value: 'Grand Total',
      style: { fontWeight: 'bold' },
    });
    expect(total.cells[2]).toMatchObject({
      value: 1000,
      formula: 'SUBTOTAL(9,C2:C5)',
    });
    expect(run({ reducers: sum('salary', 'salary') }).model.hasGrandTotal).toBe(
      false,
    );
  });

  it('runs the cell callback for the Grand Total row with rowInfo null', () => {
    const seen: any[] = [];
    run(grouped(), {
      cell: (params) => {
        if (params.isGrandTotal) {
          seen.push([params.column.id, params.rowInfo]);
        }
        return undefined;
      },
    });
    expect(seen).toEqual([
      ['group-by', null],
      ['name', null],
      ['age', null],
      ['salary', null],
    ]);
  });
});

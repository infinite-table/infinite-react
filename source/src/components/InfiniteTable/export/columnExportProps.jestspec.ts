import { buildExportModel, type ExportFormat } from './buildExportModel';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type { ExportCellParams, ExportOptions } from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  age: number;
  country: string;
  salary: number;
  status?: string;
  tags?: any;
};

const people: Person[] = [
  { id: 1, name: 'Ana', age: 30, country: 'Italy', salary: 100, status: 'a' },
  { id: 2, name: 'Bob', age: 40, country: 'Italy', salary: 200, status: 'b' },
  { id: 3, name: 'Cid', age: 50, country: 'Italy', salary: 300, status: 'a' },
  { id: 4, name: 'Dan', age: 20, country: 'USA', salary: 400, status: 'b' },
];

type Columns = MakeSnapshotParams<Person>['columns'];

const name = { id: 'name', field: 'name' as const, header: 'Name' };
const salary = {
  id: 'salary',
  field: 'salary' as const,
  header: 'Salary',
  computedDataType: 'number',
};
const status = {
  id: 'status',
  field: 'status' as const,
  header: 'Status',
  valueFormatter: ({ value }: any) => (value === 'a' ? 'Active' : 'Blocked'),
};

function run(
  params: Partial<MakeSnapshotParams<Person>>,
  options: ExportOptions<Person> & Record<string, any> = {},
  format: ExportFormat = 'excel',
) {
  const snapshot = makeSnapshot<Person>({
    data: people,
    primaryKey: 'id',
    columns: [name, salary] as Columns,
    ...params,
  });
  const warnings = new WarningCollector();
  const model = buildExportModel(snapshot, options, format, warnings);
  const rows = Array.from(model.rows(), (row) => ({
    kind: row.kind,
    values: row.cells.map((c) => c.cell.value),
    cells: row.cells.map((c) => ({ ...c.cell })),
  }));
  return { model, rows, warnings: warnings.toList() };
}

const sumOfSalary = {
  salary: {
    field: 'salary',
    initialValue: 0,
    reducer: (a: number, v: number) => a + v,
  } as any,
};
const grouped: Partial<MakeSnapshotParams<Person>> = {
  groupBy: [{ field: 'country' }],
  groupColumn: true,
  reducers: sumOfSalary,
};

describe('column.exportNumberFormat', () => {
  it('is the format of the number cells of its column, in Excel and in the data', () => {
    const columns = [
      { ...name, exportNumberFormat: '0.00' },
      { ...salary, exportNumberFormat: '$#,##0' },
    ] as Columns;
    for (const format of ['excel', 'data'] as const) {
      const { rows } = run({ columns }, {}, format);
      // a text cell takes no number format
      expect(rows[0].cells).toEqual([
        { value: 'Ana' },
        { value: 100, numberFormat: '$#,##0' },
      ]);
    }
    expect(run({ columns }, {}, 'csv').rows[0].cells).toEqual([
      { value: 'Ana' },
      { value: 100 },
    ]);
  });

  it("gives way to the call's numberFormat option, where that returns a format", () => {
    const columns = [
      name,
      { ...salary, exportNumberFormat: '$#,##0' },
      {
        id: 'age',
        field: 'age' as const,
        computedDataType: 'number',
        exportNumberFormat: '0 "years"',
      },
    ] as Columns;
    const { rows } = run(
      { columns },
      { numberFormat: (c: any) => (c.id === 'salary' ? '0.0' : undefined) },
    );
    expect(rows[0].cells.map((c) => c.numberFormat)).toEqual([
      undefined,
      '0.0',
      '0 "years"',
    ]);
  });

  it('takes Intl options, as the numberFormat option does', () => {
    const intl = { number: { style: 'percent' as const } };
    const columns = [name, { ...salary, exportNumberFormat: intl }] as Columns;
    expect(run({ columns }).rows[0].cells[1]).toEqual({
      value: 100,
      numberFormat: intl,
    });
  });

  it('reaches the SUBTOTAL cells of group rows and the Grand Total', () => {
    const columns = [name, { ...salary, exportNumberFormat: '$#,##0' }];
    const { rows } = run({ ...grouped, columns: columns as Columns });
    expect(rows[0].cells[2]).toMatchObject({
      value: 600,
      formula: 'SUBTOTAL(9,C3:C5)',
      numberFormat: '$#,##0',
    });
    expect(rows[rows.length - 1].cells[2]).toMatchObject({
      value: 1000,
      numberFormat: '$#,##0',
    });
  });

  it("a group row's label follows the grouped column's format", () => {
    const columns = [
      name,
      {
        id: 'age',
        field: 'age' as const,
        computedDataType: 'number',
        exportNumberFormat: '0 "years"',
      },
    ] as Columns;
    const { rows } = run(
      { groupBy: [{ field: 'age' }], groupColumn: true, columns },
      { outline: false },
    );
    const label = rows.find((r) => r.kind === 'group')!.cells[0];
    expect(typeof label.value).toBe('number');
    expect(label.numberFormat).toBe('0 "years"');
  });
});

describe('column.exportValueFormat', () => {
  it('returns the value of the cell, of any type; the style and the format stay', () => {
    const results: any[] = [
      'text',
      7,
      new Date(2026, 0, 5),
      true,
      null,
      undefined,
    ];
    const columns = [
      name,
      {
        ...salary,
        exportNumberFormat: '0.0',
        exportStyle: { color: 'green' },
        exportValueFormat: ({ rowInfo }: ExportCellParams<Person>) =>
          results[(rowInfo!.data as Person).id - 1],
      },
    ] as Columns;
    const data: any[] = [1, 2, 3, 4, 5, 6].map((id) => ({
      id,
      name: 'n',
      salary: 100,
    }));
    const { rows, warnings } = run({ columns, data });
    const style = { color: 'green' };
    expect(rows.map((r) => r.cells[1])).toEqual([
      // text takes no number format
      { value: 'text', style },
      { value: 7, numberFormat: '0.0', style },
      { value: results[2], numberFormat: '0.0', style },
      { value: true, style },
      // null empties the cell
      { value: null, style },
      // undefined keeps the default cell
      { value: 100, numberFormat: '0.0', style },
    ]);
    expect(warnings).toEqual([]);
  });

  it('an ExportCell it returns is the cell', () => {
    const columns = [
      name,
      {
        ...salary,
        exportNumberFormat: '0.0',
        exportStyle: { color: 'green' },
        exportValueFormat: ({ cell, rawValue }: ExportCellParams<Person>) =>
          rawValue === 100
            ? { value: 1, link: 'https://example.com' }
            : rawValue === 200
            ? { ...cell, numberFormat: '0%', style: { color: 'red' } }
            : { ...cell, value: 'x' },
      },
    ] as Columns;
    const { rows } = run({ columns });
    expect(rows.map((r) => r.cells[1]).slice(0, 3)).toEqual([
      // not spread: nothing of the default cell is left, then exportStyle
      { value: 1, link: 'https://example.com', style: { color: 'green' } },
      // the style it returns wins over exportStyle
      { value: 200, numberFormat: '0%', style: { color: 'red' } },
      { value: 'x', numberFormat: '0.0', style: { color: 'green' } },
    ]);
  });

  it('keeps the default and reports value-dropped for what is not a value', () => {
    const columns = [
      name,
      {
        ...salary,
        exportValueFormat: ({ rawValue }: ExportCellParams<Person>) =>
          rawValue === 100
            ? (['a', 'b'] as any)
            : rawValue === 200
            ? ({ $$typeof: Symbol.for('react.element'), props: {} } as any)
            : undefined,
      },
    ] as Columns;
    const { rows, warnings } = run({ columns });
    expect(rows.map((r) => r.values[1])).toEqual([100, 200, 300, 400]);
    expect(warnings).toEqual([
      expect.objectContaining({ code: 'value-dropped', count: 2 }),
    ]);
  });

  it("replaces the valueFormatter's text, which runs only when formattedValue is read", () => {
    let formatterRuns = 0;
    const counted = {
      ...status,
      valueFormatter: (params: any) => {
        formatterRuns++;
        return status.valueFormatter(params);
      },
    };
    const raw = run({
      columns: [{ ...counted, exportValueFormat: () => undefined }] as Columns,
    });
    expect(raw.rows.map((r) => r.values[0])).toEqual(['a', 'b', 'a', 'b']);
    expect(formatterRuns).toBe(0);

    const upper = run({
      columns: [
        {
          ...counted,
          exportValueFormat: ({ formattedValue }: ExportCellParams<Person>) =>
            String(formattedValue).toUpperCase(),
        },
      ] as Columns,
    });
    expect(upper.rows.map((r) => r.values[0])).toEqual([
      'ACTIVE',
      'BLOCKED',
      'ACTIVE',
      'BLOCKED',
    ]);
    expect(formatterRuns).toBe(4);
  });

  it("false exports the raw values, never the valueFormatter's text", () => {
    expect(
      run({ columns: [status] as Columns }).rows.map((r) => r.values[0]),
    ).toEqual(['Active', 'Blocked', 'Active', 'Blocked']);
    expect(
      run({
        columns: [{ ...status, exportValueFormat: false }] as Columns,
      }).rows.map((r) => r.values[0]),
    ).toEqual(['a', 'b', 'a', 'b']);
  });

  it('runs for Excel, CSV and the data, and is told which', () => {
    const columns = [
      {
        ...status,
        exportValueFormat: ({
          format,
          formattedValue,
          rawValue,
          ref,
        }: ExportCellParams<Person>) =>
          format === 'csv'
            ? `${formattedValue}`
            : format === 'data'
            ? `${rawValue}!`
            : `${rawValue}@${ref}`,
      },
    ] as Columns;
    const first = (format: ExportFormat) =>
      run({ columns }, {}, format).rows[0].values[0];
    expect(first('excel')).toBe('a@A2');
    expect(first('csv')).toBe('Active');
    expect(first('data')).toBe('a!');
  });

  it('reports no dropped value for an object it turns into a value', () => {
    const data: any[] = [
      { id: 1, name: 'Ana', tags: { a: 1 } },
      { id: 2, name: 'Bob', tags: { a: 2 } },
    ];
    const tags = { id: 'tags', field: 'tags' as const };
    expect(run({ data, columns: [tags] as Columns }).warnings).toEqual([
      expect.objectContaining({ code: 'value-dropped', count: 2 }),
    ]);
    const { rows, warnings } = run({
      data,
      columns: [
        {
          ...tags,
          exportValueFormat: ({ rawValue }: ExportCellParams<Person>) =>
            (rawValue as any).a === 1 ? 'one' : undefined,
        },
      ] as Columns,
    });
    expect(rows.map((r) => r.values[0])).toEqual(['one', null]);
    expect(warnings).toEqual([
      expect.objectContaining({ code: 'value-dropped', count: 1 }),
    ]);
  });

  it("gives way to the call's cell option, which sees its result", () => {
    const columns = [
      name,
      {
        ...salary,
        exportValueFormat: ({ rawValue }: ExportCellParams<Person>) =>
          (rawValue as number) / 100,
      },
    ] as Columns;
    const seen: unknown[] = [];
    const { rows } = run(
      { columns },
      {
        cell: ({ cell, column }) => {
          if (column.id !== 'salary') {
            return undefined;
          }
          seen.push(cell.value);
          return { ...cell, value: (cell.value as number) + 0.5 };
        },
      },
    );
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(rows.map((r) => r.values[1])).toEqual([1.5, 2.5, 3.5, 4.5]);
  });
});

describe('column.exportValueFormat on group rows and the Grand Total', () => {
  it('runs on group rows, with isGroupRow; a label and an empty cell included', () => {
    const calls: string[] = [];
    const columns = [
      {
        ...name,
        exportValueFormat: ({ isGroupRow, cell }: ExportCellParams<Person>) => {
          calls.push(`${isGroupRow ? 'group' : 'row'}:${cell.value}`);
          return isGroupRow ? '-' : undefined;
        },
      },
      salary,
    ] as Columns;
    const { rows } = run({ ...grouped, columns }, { outline: false });
    expect(rows.map((r) => r.values)).toEqual([
      ['Italy', '-', 600],
      [null, 'Ana', 100],
      [null, 'Bob', 200],
      [null, 'Cid', 300],
      ['USA', '-', 400],
      [null, 'Dan', 400],
    ]);
    expect(calls[0]).toBe('group:null');
  });

  it('on a SUBTOTAL cell changes the format and the style, never the value', () => {
    const columns = [
      name,
      {
        ...salary,
        exportValueFormat: ({ isGroupRow, cell }: ExportCellParams<Person>) =>
          isGroupRow
            ? { ...cell, numberFormat: '0.0', style: { color: 'red' } }
            : undefined,
      },
    ] as Columns;
    const { rows, warnings } = run({ ...grouped, columns });
    expect(rows[0].cells[2]).toEqual({
      value: 600,
      formula: 'SUBTOTAL(9,C3:C5)',
      numberFormat: '0.0',
      style: { color: 'red' },
    });
    expect(warnings).toEqual([]);

    // a plain value is ignored there: the value is the formula's result
    const plain = run({
      ...grouped,
      columns: [
        name,
        {
          ...salary,
          exportValueFormat: ({ isGroupRow }: ExportCellParams<Person>) =>
            isGroupRow ? 1 : undefined,
        },
      ] as Columns,
    });
    expect(plain.rows[0].cells[2]).toMatchObject({
      value: 600,
      formula: 'SUBTOTAL(9,C3:C5)',
    });

    // null empties it, its own formula replaces it
    const own = run({
      ...grouped,
      columns: [
        name,
        {
          ...salary,
          exportValueFormat: ({
            isGroupRow,
            isGrandTotal,
            rawValue,
          }: ExportCellParams<Person>) =>
            isGrandTotal
              ? { value: 0, formula: 'SUM(C2:C7)/2' }
              : isGroupRow
              ? rawValue === 600
                ? null
                : undefined
              : undefined,
        },
      ] as Columns,
    });
    expect(own.rows[0].cells[2]).toEqual({
      value: null,
      style: { fontWeight: 'bold' },
    });
    expect(own.rows[own.rows.length - 1].cells[2]).toEqual({
      value: 0,
      formula: 'SUM(C2:C7)/2',
    });
  });

  it('when it changes the leaf numbers, the totals are fixed values that pass through it too', () => {
    const columns = [
      name,
      {
        ...salary,
        exportValueFormat: ({ rawValue }: ExportCellParams<Person>) =>
          typeof rawValue === 'number' ? rawValue / 100 : undefined,
      },
    ] as Columns;
    const { rows, warnings } = run({ ...grouped, columns });
    expect(rows.map((r) => r.cells[2])).toEqual([
      expect.objectContaining({ value: 6 }),
      { value: 1 },
      { value: 2 },
      { value: 3 },
      expect.objectContaining({ value: 4 }),
      { value: 4 },
      expect.objectContaining({ value: 10 }),
    ]);
    expect(rows[0].cells[2].formula).toBe(undefined);
    expect(warnings.map((w) => w.code)).toContain('reducer-fixed');
  });

  it('runs on the totals of the Grand Total row, not on its label and empty cells', () => {
    const calls: string[] = [];
    const record =
      (id: string) =>
      ({ isGrandTotal, rowInfo }: ExportCellParams<Person>) => {
        if (isGrandTotal) {
          calls.push(`${id}:${rowInfo}`);
        }
        return undefined;
      };
    const columns = [
      { ...name, exportValueFormat: record('name') },
      { ...salary, exportValueFormat: record('salary') },
    ] as Columns;
    const { rows } = run({ ...grouped, columns });
    expect(calls).toEqual(['salary:null']);
    expect(rows[rows.length - 1].values).toEqual(['Grand Total', null, 1000]);
  });
});

describe('column.exportStyle', () => {
  it('styles the cells of its column, with or without the styles option, over the bold of group rows', () => {
    const columns = [
      name,
      { ...salary, exportStyle: { color: 'green', fontWeight: 'normal' } },
    ] as Columns;
    const { rows } = run({ ...grouped, columns });
    const style = { color: 'green', fontWeight: 'normal' };
    // the group row, a data row, the Grand Total row
    expect(rows[0].cells[2].style).toEqual(style);
    expect(rows[1].cells[2].style).toEqual(style);
    expect(rows[rows.length - 1].cells[2].style).toEqual(style);
    // the other columns keep theirs
    expect(rows[0].cells[0].style).toEqual({ fontWeight: 'bold' });
    expect(rows[1].cells[1].style).toBe(undefined);
  });

  it('as a function runs after exportValueFormat and sees the final value', () => {
    const columns = [
      name,
      {
        ...salary,
        exportValueFormat: ({ rawValue }: ExportCellParams<Person>) =>
          250 - (rawValue as number),
        exportStyle: ({ cell }: ExportCellParams<Person>) =>
          (cell.value as number) < 0 ? { color: 'red' } : undefined,
      },
    ] as Columns;
    const { rows } = run({ columns });
    expect(rows.map((r) => [r.values[1], r.cells[1].style])).toEqual([
      [150, undefined],
      [50, undefined],
      [-50, { color: 'red' }],
      [-150, { color: 'red' }],
    ]);
  });

  it('reaches every cell of its column in the Grand Total row, with isGrandTotal', () => {
    const seen: any[] = [];
    const columns = [
      {
        ...name,
        exportStyle: ({ isGrandTotal, rowInfo }: ExportCellParams<Person>) => {
          if (isGrandTotal) {
            seen.push(rowInfo);
          }
          return { backgroundColor: 'yellow' };
        },
      },
      salary,
    ] as Columns;
    const { rows } = run({ ...grouped, columns });
    expect(seen).toEqual([null]);
    expect(rows[rows.length - 1].cells[1]).toEqual({
      value: null,
      style: { fontWeight: 'bold', backgroundColor: 'yellow' },
    });
  });

  it('is in the data, and not in CSV', () => {
    const columns = [
      name,
      { ...salary, exportStyle: { color: 'green' } },
    ] as Columns;
    expect(run({ columns }, {}, 'data').rows[0].cells[1]).toEqual({
      value: 100,
      style: { color: 'green' },
    });
    expect(run({ columns }, {}, 'csv').rows[0].cells[1]).toEqual({
      value: 100,
    });
  });

  it("gives way to the call's cell option", () => {
    const columns = [
      name,
      { ...salary, exportStyle: { color: 'green' } },
    ] as Columns;
    const { rows } = run(
      { columns },
      {
        cell: ({ cell, column }) =>
          column.id === 'salary'
            ? { ...cell, style: { ...cell.style, fontStyle: 'italic' } }
            : undefined,
      },
    );
    expect(rows[0].cells[1].style).toEqual({
      color: 'green',
      fontStyle: 'italic',
    });
  });
});

describe('the column export props on pivot columns', () => {
  it('reach the pivot cells of the fixed layout and its Grand Total row', () => {
    const grandTotals: unknown[] = [];
    const { rows } = run({
      columns: [],
      groupBy: [{ field: 'country' }],
      pivotBy: [{ field: 'status' }],
      reducers: {
        salary: {
          ...sumOfSalary.salary,
          pivotColumn: {
            exportNumberFormat: '$#,##0',
            exportStyle: { color: 'green' },
            exportValueFormat: ({
              rawValue,
              isGrandTotal,
            }: ExportCellParams<Person>) => {
              if (isGrandTotal) {
                grandTotals.push(rawValue);
              }
              return typeof rawValue === 'number' ? rawValue / 100 : undefined;
            },
          },
        },
      },
    });
    // the group column, then status a and status b
    expect(rows.map((r) => r.values)).toEqual([
      ['Italy', 4, 2],
      ['USA', null, 4],
      ['Grand Total', 4, 6],
    ]);
    // the group rows of the fixed layout are bold
    expect(rows[0].cells[1]).toEqual({
      value: 4,
      numberFormat: '$#,##0',
      style: { fontWeight: 'bold', color: 'green' },
    });
    // an empty pivot cell: the function returned undefined, the style is there
    expect(rows[1].cells[1]).toEqual({
      value: null,
      style: { fontWeight: 'bold', color: 'green' },
    });
    expect(rows[2].cells[2]).toEqual({
      value: 6,
      numberFormat: '$#,##0',
      style: { fontWeight: 'bold', color: 'green' },
    });
    // the label of the Grand Total row isn't a pivot cell
    expect(grandTotals).toEqual([400, 600]);
  });
});

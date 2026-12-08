import { buildExportModel, type ExportFormat } from './buildExportModel';
import { isRenderOnlyColumn } from './exportColumns';
import { createNumberFormatResolver } from './numberFormats';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type { ExportOptions } from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  country: string;
  salary: number;
  hired: string;
  status?: string;
};

const person = (
  id: number,
  name: string,
  country: string,
  salary: number,
  hired: string,
  status: string,
): Person => ({ id, name, country, salary, hired, status });

const people: Person[] = [
  person(1, 'Ana', 'Italy', 1000, '2024-01-05', 'a'),
  person(2, 'Bob', 'Italy', 2000, '2023-11-20', 'b'),
  person(3, 'Dan', 'USA', 4000.5, '2022-06-30', 'b'),
];

type Columns = MakeSnapshotParams<Person>['columns'];

const usd = {
  number: { style: 'currency', currency: 'USD' },
  locale: 'en-US',
} as const;
const mediumDate = { date: { dateStyle: 'medium' }, locale: 'en-US' } as const;

const name = { id: 'name', field: 'name' as const, header: 'Name' };
const salary = {
  id: 'salary',
  field: 'salary' as const,
  header: 'Salary',
  computedDataType: 'number',
  valueFormat: usd,
};
const hired = {
  id: 'hired',
  field: 'hired' as const,
  header: 'Hired',
  computedDataType: 'date',
  valueFormat: mediumDate,
};

const sumOfSalary = {
  field: 'salary',
  initialValue: 0,
  reducer: (a: number, v: number) => a + v,
} as any;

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

describe('a column valueFormat given as data, in a file', () => {
  it('is the number format of the number cells: the values stay numbers', () => {
    for (const format of ['excel', 'data'] as const) {
      const { rows, warnings } = run({}, {}, format);
      expect(rows.map((r) => r.cells[1])).toEqual([
        { value: 1000, numberFormat: usd },
        { value: 2000, numberFormat: usd },
        { value: 4000.5, numberFormat: usd },
      ]);
      // text cells take none
      expect(rows[0].cells[0]).toEqual({ value: 'Ana' });
      expect(warnings).toEqual([]);
    }
  });

  it('is the number format of the dates of a date column', () => {
    const { rows } = run({ columns: [name, hired] as Columns });
    expect(rows[0].cells[1].value).toEqual(new Date(2024, 0, 5));
    expect(rows[0].cells[1].numberFormat).toBe(mediumDate);
  });

  it('comes after the numberFormat of the call and the exportNumberFormat of the column', () => {
    const withExportFormat = { ...salary, exportNumberFormat: '0.0' };
    expect(
      run({ columns: [name, withExportFormat] as Columns }).rows[0].cells[1]
        .numberFormat,
    ).toBe('0.0');
    expect(
      run(
        { columns: [name, withExportFormat] as Columns },
        {
          numberFormat: (column: { id: string }) =>
            column.id === 'salary' ? '#,##0' : undefined,
        },
      ).rows[0].cells[1].numberFormat,
    ).toBe('#,##0');
    // the call returned nothing for the column: the column decides
    expect(
      run({}, { numberFormat: () => undefined }).rows[0].cells[1].numberFormat,
    ).toBe(usd);
  });

  it("is left out with exportNumberFormat: 'General'", () => {
    const { rows } = run({
      columns: [name, { ...salary, exportNumberFormat: 'General' }] as Columns,
    });
    expect(rows[0].cells[1].numberFormat).toBe('General');
  });

  it('is not written in CSV, which holds the raw values', () => {
    const { rows } = run({}, {}, 'csv');
    expect(rows.map((r) => r.cells[1])).toEqual([
      { value: 1000 },
      { value: 2000 },
      { value: 4000.5 },
    ]);
  });

  it('reaches the group totals and the Grand Total of its column', () => {
    const { rows } = run(
      {
        groupBy: [{ field: 'country' }],
        groupColumn: true,
        reducers: { salary: sumOfSalary },
      },
      { grandTotal: true },
    );
    const totals = rows.filter((r) => r.kind !== 'row');
    expect(totals.length).toBe(3);
    expect(totals.map((r) => r.cells[2].numberFormat)).toEqual([usd, usd, usd]);
  });

  it('is the format of the label of a group made of its values', () => {
    const { rows } = run({
      groupBy: [{ field: 'salary' }],
      groupColumn: true,
    });
    const groups = rows.filter((r) => r.kind === 'group');
    expect(groups.map((r) => r.cells[0])).toEqual([
      expect.objectContaining({ value: 1000, numberFormat: usd }),
      expect.objectContaining({ value: 2000, numberFormat: usd }),
      expect.objectContaining({ value: 4000.5, numberFormat: usd }),
    ]);
  });

  it('gives the cell callback the text the grid shows as formattedValue', () => {
    const seen: unknown[] = [];
    run(
      {
        columns: [
          name,
          {
            ...salary,
            valueFormat: { number: { minimumFractionDigits: 2 } },
          },
          hired,
        ] as Columns,
        locale: 'de-DE',
      },
      {
        cell: ({ column, formattedValue }) => {
          if (column.id !== 'name') {
            seen.push(formattedValue);
          }
          return undefined;
        },
      },
    );
    expect(seen.slice(0, 2)).toEqual(['1.000,00', 'Jan 5, 2024']);
  });

  it('applies to pivot columns', () => {
    const { rows } = run({
      columns: [],
      groupBy: [{ field: 'country' }],
      pivotBy: [{ field: 'status' }],
      reducers: {
        salary: { ...sumOfSalary, pivotColumn: { valueFormat: usd } },
      },
    });
    expect(rows[0].values).toEqual(['Italy', 1000, 2000]);
    expect(rows[0].cells[1].numberFormat).toBe(usd);
    expect(rows[2].cells[2].numberFormat).toBe(usd);
  });
});

describe('a column valueFormat given as a function, in a file', () => {
  const statusLabel = ({ value }: any) =>
    value === 'a' ? 'Active' : 'Blocked';
  const status = (extra: Record<string, unknown>) => ({
    id: 'status',
    field: 'status' as const,
    header: 'Status',
    ...extra,
  });

  it('gives the text of the cells that are not numbers, like valueFormatter', () => {
    for (const prop of ['valueFormat', 'valueFormatter']) {
      const { rows } = run({
        columns: [name, status({ [prop]: statusLabel })] as Columns,
      });
      expect(rows.map((r) => r.values[1])).toEqual([
        'Active',
        'Blocked',
        'Blocked',
      ]);
      expect(rows[0].cells[1].numberFormat).toBe(undefined);
    }
  });

  it('is not the number format of anything', () => {
    const { rows } = run({
      columns: [
        name,
        { ...salary, valueFormat: ({ value }: any) => `$${value}` },
      ] as Columns,
    });
    expect(rows[0].cells[1]).toEqual({ value: 1000 });
  });

  it('is left out with exportValueFormat: false', () => {
    const { rows } = run({
      columns: [
        name,
        status({ valueFormat: statusLabel, exportValueFormat: false }),
      ] as Columns,
    });
    expect(rows.map((r) => r.values[1])).toEqual(['a', 'b', 'b']);
  });
});

describe('a column with only a format', () => {
  it('is exported when the format is a function, not when it is data', () => {
    expect(isRenderOnlyColumn({ valueFormat: () => 'x' } as any)).toBe(false);
    expect(isRenderOnlyColumn({ valueFormatter: () => 'x' } as any)).toBe(
      false,
    );
    expect(isRenderOnlyColumn({ valueFormat: usd } as any)).toBe(true);
    expect(isRenderOnlyColumn({} as any)).toBe(true);
  });
});

describe('the locale of the grid in the Excel format codes', () => {
  const euro = { number: { style: 'currency', currency: 'EUR' } } as const;

  it('is used by the Intl options that name no locale', () => {
    const warnings = new WarningCollector();
    const english = createNumberFormatResolver(warnings, 'en-US')(euro, 'a');
    const german = createNumberFormatResolver(warnings, 'de-DE')(euro, 'a');
    expect(english).toBeTruthy();
    expect(german).toBeTruthy();
    // the symbol leads in English and trails in German
    expect(english!.indexOf('€')).toBeLessThan(english!.indexOf('0'));
    expect(german!.indexOf('€')).toBeGreaterThan(german!.lastIndexOf('0'));
  });

  it('gives way to the locale of the format', () => {
    const warnings = new WarningCollector();
    const resolve = createNumberFormatResolver(warnings, 'de-DE');
    expect(resolve({ ...euro, locale: 'en-US' }, 'a')).toBe(
      createNumberFormatResolver(warnings, 'en-US')(euro, 'a'),
    );
  });
});

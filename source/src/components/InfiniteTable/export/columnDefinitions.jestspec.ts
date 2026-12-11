// Column definitions in the `columns` list: columns the grid doesn't have,
// defined for the export only.
import { readXlsxBlob } from '../../../utils/xlsx/testing/readXlsx';
import { CellSelectionState } from '../../DataSource/CellSelectionState';
import { buildExportModel, type ExportFormat } from './buildExportModel';
import { snapshotToXlsx } from './exportToExcel';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type {
  ExcelExportOptions,
  ExportColumnDef,
  ExportOptions,
} from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  team: string;
  country: string;
  salary: number;
  bonus: number;
};

const people: Person[] = [
  { id: 1, name: 'Ana', team: 'Blue', country: 'USA', salary: 100, bonus: 10 },
  {
    id: 2,
    name: 'Bob',
    team: 'Red',
    country: 'Canada',
    salary: 200,
    bonus: 20,
  },
  {
    id: 3,
    name: 'Cid',
    team: 'Blue',
    country: 'Canada',
    salary: 300,
    bonus: 0,
  },
  { id: 4, name: 'Dan', team: 'Red', country: 'USA', salary: 400, bonus: 40 },
];

const gridColumns: MakeSnapshotParams<Person>['columns'] = [
  { id: 'name', field: 'name', header: 'Name' },
  { id: 'team', field: 'team', header: 'Team' },
  {
    id: 'salary',
    field: 'salary',
    header: 'Salary',
    computedDataType: 'number',
  },
];

const total: ExportColumnDef<Person> = {
  id: 'total',
  header: 'Total',
  dataType: 'number',
  valueGetter: ({ data }) => data.salary + data.bonus,
};

const bonus: ExportColumnDef<Person> = {
  id: 'bonus',
  field: 'bonus',
  header: 'Bonus',
  dataType: 'number',
  defaultWidth: 80,
};

const sum = (field: keyof Person) =>
  ({
    field,
    initialValue: 0,
    reducer: (a: number, v: number) => a + v,
  } as any);

function run(
  params: Partial<MakeSnapshotParams<Person>>,
  options: ExportOptions<Person> & Record<string, any>,
  format: ExportFormat = 'excel',
) {
  const snapshot = makeSnapshot<Person>({
    data: people,
    primaryKey: 'id',
    columns: gridColumns,
    ...params,
  });
  const warnings = new WarningCollector();
  const model = buildExportModel(snapshot, options, format, warnings);
  const rows = Array.from(model.rows(), (row) => ({
    kind: row.kind,
    values: row.cells.map((c) => c.cell.value),
  }));
  return { model, rows, warnings: warnings.toList() };
}

describe('column definitions in the columns list', () => {
  it('adds a column the grid does not have, in the list order', () => {
    const { model, rows, warnings } = run(
      {},
      { columns: ['name', total, 'salary', bonus] },
    );
    expect(model.columns.map((c) => c.id)).toEqual([
      'name',
      'total',
      'salary',
      'bonus',
    ]);
    expect(model.names).toEqual(['Name', 'Total', 'Salary', 'Bonus']);
    expect(rows.map((r) => r.values)).toEqual([
      ['Ana', 110, 100, 10],
      ['Bob', 220, 200, 20],
      ['Cid', 300, 300, 0],
      ['Dan', 440, 400, 40],
    ]);
    expect(warnings).toEqual([]);
  });

  it('takes its width from the columnWidth option, its defaultWidth or columnDefaultWidth', () => {
    const widths = (options: ExcelExportOptions<Person>) =>
      run({}, options).model.columns.map((c) => c.width);
    // makeSnapshot's grid columns are 100px wide, columnDefaultWidth is 200
    expect(widths({ columns: ['name', total, bonus] })).toEqual([100, 200, 80]);
    expect(
      widths({
        columns: ['name', total, bonus],
        columnWidth: (column) => (column.id === 'total' ? 150 : undefined),
      }),
    ).toEqual([100, 150, 80]);
  });

  it('uses the grid column when the id is one the grid has', () => {
    const { model, rows, warnings } = run(
      {},
      {
        columns: [{ id: 'name', field: 'country', header: 'Other' }, 'team'],
      },
    );
    expect(model.names).toEqual(['Name', 'Team']);
    expect(rows[0].values).toEqual(['Ana', 'Blue']);
    expect(warnings).toEqual([]);
  });

  it('keeps the first entry of an id, and reports entries with no column', () => {
    const { model, warnings } = run(
      {},
      {
        columns: [
          total,
          { ...total, header: 'Again' },
          'total',
          'nope',
          { header: 'No id' } as any,
        ],
      },
    );
    expect(model.columns.map((c) => c.id)).toEqual(['total']);
    expect(model.names).toEqual(['Total']);
    expect(warnings.map((w) => [w.code, w.columnIds])).toEqual([
      ['columns-unknown', ['nope', 'undefined']],
    ]);
  });

  it('is not in the visible, all or function forms', () => {
    const ids = (columns: ExportOptions<Person>['columns']) =>
      run({}, { columns }).model.columns.map((c) => c.id);
    expect(ids('visible')).toEqual(['name', 'team', 'salary']);
    expect(ids('all')).toEqual(['name', 'team', 'salary']);
    expect(ids(() => true)).toEqual(['name', 'team', 'salary']);
  });

  it('passes the definition to the cell callback as the column', () => {
    const seen: string[] = [];
    run(
      {},
      {
        columns: ['name', total],
        cell: ({ column, cell }) => {
          if (column.id === 'total') {
            seen.push(`${column.header}:${cell.value}`);
          }
          return cell;
        },
      },
    );
    expect(seen).toEqual(['Total:110', 'Total:220', 'Total:300', 'Total:440']);
  });

  it('is written to CSV', () => {
    const { rows } = run({}, { columns: ['name', total] }, 'csv');
    expect(rows[0].values).toEqual(['Ana', 110]);
  });

  it('never holds a selected cell', () => {
    const cellSelection = new CellSelectionState();
    // every cell selected: the grid would answer yes for any column id
    cellSelection.selectAll();
    const { model } = run(
      { cellSelection },
      { columns: ['name', total], cells: 'selected' },
    );
    expect(model.columns.map((c) => c.id)).toEqual(['name']);

    const selected = new Map<string, boolean>();
    run(
      { cellSelection },
      {
        columns: ['name', total],
        cells: (_rowInfo, column, info) => {
          selected.set(column.id, info.selected);
          return true;
        },
      },
    );
    expect(Object.fromEntries(selected)).toEqual({
      name: true,
      total: false,
    });
  });
});

describe('column definitions in grouped and pivoted grids', () => {
  const grouped: Partial<MakeSnapshotParams<Person>> = {
    groupBy: [{ field: 'team' }],
    groupColumn: true,
    reducers: { salary: sum('salary'), bonus: sum('bonus') },
  };

  it('on group rows, a definition shows the reducer of its field', () => {
    const { rows } = run(grouped, {
      columns: ['group-by', 'name', bonus, total],
      outline: false,
    });
    expect(rows.map((r) => [r.kind, r.values])).toEqual([
      ['group', ['Blue', null, 10, null]],
      ['row', [null, 'Ana', 10, 110]],
      ['row', [null, 'Cid', 0, 300]],
      ['group', ['Red', null, 60, null]],
      ['row', [null, 'Bob', 20, 220]],
      ['row', [null, 'Dan', 40, 440]],
    ]);
  });

  it("is in the flat sheet of rows: 'all'", () => {
    const { model, rows, warnings } = run(grouped, {
      rows: 'all',
      columns: ['name', total],
    });
    expect(model.names).toEqual(['Name', 'Total']);
    expect(rows.map((r) => r.values)).toEqual([
      ['Ana', 110],
      ['Bob', 220],
      ['Cid', 300],
      ['Dan', 440],
    ]);
    expect(warnings).toEqual([]);
  });

  const pivoted: Partial<MakeSnapshotParams<Person>> = {
    groupBy: [{ field: 'team' }],
    pivotBy: [{ field: 'country' }],
    reducers: { salary: sum('salary') },
  };

  it("is skipped in a pivot's fixed layout", () => {
    const { model, warnings } = run(pivoted, {
      columns: (column) => !!column.pivotColumn || !!column.groupByForColumn,
    });
    const ids = model.columns.map((c) => c.id);

    const listed = run(pivoted, { columns: [...ids, total] });
    expect(listed.model.columns.map((c) => c.id)).toEqual(ids);
    expect(warnings).toEqual([]);
    expect(listed.warnings.map((w) => [w.code, w.columnIds])).toEqual([
      ['columns-unknown', ['total']],
    ]);
  });

  it("is a column of a native PivotTable's Data sheet", async () => {
    const snapshot = makeSnapshot<Person>({
      data: people,
      primaryKey: 'id',
      columns: gridColumns,
      ...pivoted,
    });
    const warnings = new WarningCollector();
    const blob = await snapshotToXlsx(
      snapshot,
      { pivotTable: true, columns: ['salary', total] },
      warnings,
    );
    const book = await readXlsxBlob(blob);
    expect(warnings.toList()).toEqual([]);
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
    const data = book.sheets[1];
    const row = (r: number) =>
      ['A', 'B', 'C', 'D'].map((c) => data.cells[c + r]?.value ?? null);
    // the key columns, then the listed columns
    expect(row(1)).toEqual(['Team', 'country', 'Salary', 'Total']);
    expect(row(2)).toEqual(['Blue', 'USA', 100, 110]);
    expect(row(5)).toEqual(['Red', 'USA', 400, 440]);
  });
});

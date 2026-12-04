import {
  checkInvariants,
  readXlsxBlob,
} from '../../../utils/xlsx/testing/readXlsx';
import { saveFixture } from '../../../utils/xlsx/testing/saveFixture';
import { writeCsv } from './csv';
import { exportToCsv, snapshotToCsvSource } from './exportToCsv';
import { exportToExcel, snapshotToXlsx } from './exportToExcel';
import { snapshotToExportData } from './getExportData';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type { ExcelExportOptions } from './types';
import { WarningCollector } from './warnings';

type Person = {
  id: number;
  name: string;
  age: number;
  country: string;
  salary: number;
  birthDate: string;
};

const people: Person[] = [
  {
    id: 1,
    name: 'Ana',
    age: 30,
    country: 'Italy',
    salary: 100.5,
    birthDate: '1990-05-01',
  },
  {
    id: 2,
    name: 'Bob',
    age: 40,
    country: 'Italy',
    salary: 200,
    birthDate: '1980-01-15',
  },
  {
    id: 3,
    name: 'Cid',
    age: 50,
    country: 'USA',
    salary: 300,
    birthDate: '1970-12-31',
  },
];

const columns: MakeSnapshotParams<Person>['columns'] = [
  { id: 'name', field: 'name', header: 'Name', computedPinned: 'start' },
  {
    id: 'age',
    field: 'age',
    header: 'Age',
    computedDataType: 'number',
    columnGroup: 'info',
  },
  {
    id: 'salary',
    field: 'salary',
    header: 'Salary',
    computedDataType: 'number',
    columnGroup: 'info',
  },
  {
    id: 'birthDate',
    field: 'birthDate',
    header: 'Born',
    computedDataType: 'date',
  },
];

function snapshot(extra: Partial<MakeSnapshotParams<Person>> = {}) {
  return makeSnapshot<Person>({
    data: people,
    primaryKey: 'id',
    columns,
    columnGroups: { info: { header: 'Info' } },
    columnPinning: { name: 'start' },
    ...extra,
  });
}

async function xlsx(options: ExcelExportOptions<Person> = {}, extra = {}) {
  const warnings = new WarningCollector();
  const blob = await snapshotToXlsx(snapshot(extra), options, warnings);
  const book = await readXlsxBlob(blob);
  return { blob, book, sheet: book.sheets[0], warnings: warnings.toList() };
}

describe('the grid-driven export, end to end', () => {
  it('writes a flat sheet with group header rows, a frozen pane and AutoFilter', async () => {
    const { blob, book, sheet } = await xlsx();
    expect(checkInvariants(book)).toEqual([]);
    expect(sheet.name).toBe('Sheet1');
    const value = (ref: string) => sheet.cells[ref]?.value ?? null;
    // row 1: the group row; row 2: the leaf header row
    expect([value('A1'), value('B1'), value('C1'), value('D1')]).toEqual([
      null,
      'Info',
      null,
      null,
    ]);
    expect([value('A2'), value('B2'), value('C2'), value('D2')]).toEqual([
      'Name',
      'Age',
      'Salary',
      'Born',
    ]);
    expect(sheet.merges).toEqual(['B1:C1']);
    expect(sheet.autoFilter).toBe('A2:D5');
    expect(sheet.pane).toMatchObject({
      xSplit: '1',
      ySplit: '2',
      topLeftCell: 'B3',
      state: 'frozen',
    });
    // typed body cells
    expect(sheet.cells.A3.type).toBe('text');
    expect(sheet.cells.B3).toMatchObject({ type: 'number', value: 30 });
    expect(sheet.cells.C3).toMatchObject({ type: 'number', value: 100.5 });
    expect(sheet.cells.D3.type).toBe('date');
    // 1990-05-01 is serial 32994
    expect(sheet.cells.D3.value).toBe(32994);
    saveFixture(
      'pipeline-flat-column-groups',
      new Uint8Array(await blob.arrayBuffer()),
      book,
    );
  });

  it('writes the header rows only for headers: "leaf", and none for false', async () => {
    const leaf = await xlsx({ headers: 'leaf' });
    expect(leaf.sheet.cells.A1.value).toBe('Name');
    expect(leaf.sheet.merges).toEqual([]);
    expect(leaf.sheet.autoFilter).toBe('A1:D4');
    const none = await xlsx({ headers: false });
    expect(none.sheet.cells.A1.value).toBe('Ana');
    expect(none.sheet.autoFilter).toBeNull();
  });

  it('applies sheetName, numberFormat and the cell callback', async () => {
    const { sheet } = await xlsx({
      sheetName: 'People',
      numberFormat: (c) => (c.id === 'salary' ? '#,##0.00' : undefined),
      cell: ({ cell, column }) =>
        column.id === 'age' ? { ...cell, numberFormat: '0" yrs"' } : undefined,
    });
    expect(sheet.name).toBe('People');
    expect(sheet.cells.C3.style.numFmt).toBe('#,##0.00');
    expect(sheet.cells.B3.style.numFmt).toBe('0" yrs"');
  });

  it('round-trips getExportData through the sheet input', async () => {
    const data = snapshotToExportData(snapshot(), {}, new WarningCollector());
    const direct = await xlsx();
    const blob = await exportToExcel({ sheets: [data] }, { download: false });
    const book = await readXlsxBlob(blob);
    const a = direct.sheet;
    const b = book.sheets[0];
    expect(b.merges).toEqual(a.merges);
    expect(b.pane).toEqual(a.pane);
    expect(b.autoFilter).toEqual(a.autoFilter);
    for (const ref of Object.keys(a.cells)) {
      expect([ref, b.cells[ref]?.value, b.cells[ref]?.type]).toEqual([
        ref,
        a.cells[ref].value,
        a.cells[ref].type,
      ]);
      expect([ref, b.cells[ref]?.s]).toEqual([ref, a.cells[ref].s]);
    }
  });

  it('gives the same CSV through the sheet input as from the grid', async () => {
    const settings = {
      separator: ',',
      decimalSeparator: '.',
      escapeFormulas: true,
    } as const;
    const fromGrid = await (
      await writeCsv(
        snapshotToCsvSource(
          snapshot(),
          { headers: 'leaf' },
          new WarningCollector(),
        ),
        settings,
        new WarningCollector(),
        undefined,
      )
    ).text();
    const data = snapshotToExportData(
      snapshot(),
      { headers: 'leaf' },
      new WarningCollector(),
    );
    const fromSheet = await (
      await exportToCsv({ sheet: data }, { download: false, ...settings })
    ).text();
    expect(fromSheet).toBe(fromGrid);
    expect(fromGrid.split('\r\n')[0]).toBe('Name,Age,Salary,Born');
  });
});

describe('the outline export, end to end', () => {
  const grouped = (collapsedGroups: any[][] = []) =>
    makeSnapshot<Person>({
      data: people,
      primaryKey: 'id',
      columns: [
        { id: 'name', field: 'name', header: 'Name' },
        {
          id: 'salary',
          field: 'salary',
          header: 'Salary',
          computedDataType: 'number',
        },
      ],
      groupBy: [{ field: 'country' }],
      groupColumn: true,
      collapsedGroups,
      reducers: {
        salary: {
          field: 'salary',
          initialValue: 0,
          reducer: (a: number, v: number) => a + v,
        } as any,
      },
    });

  it('writes levels, the hidden rows of collapsed groups, SUBTOTALs and a bold Grand Total row', async () => {
    const warnings = new WarningCollector();
    const blob = await snapshotToXlsx(grouped([['Italy']]), {}, warnings);
    const book = await readXlsxBlob(blob);
    expect(checkInvariants(book)).toEqual([]);
    const sheet = book.sheets[0];
    expect(sheet.outlinePr).toMatchObject({ summaryBelow: '0' });
    expect(sheet.sheetFormatPr.outlineLevelRow).toBe('1');
    // row 1 header; Italy on 2 (collapsed), its rows 3-4 hidden; USA on 5, Cid on 6; total on 7
    // the collapsed group's own row carries no marker
    expect(sheet.rows[2].collapsed).toBeUndefined();
    expect(sheet.rows[3]).toMatchObject({ outlineLevel: '1', hidden: '1' });
    expect(sheet.rows[4]).toMatchObject({ outlineLevel: '1', hidden: '1' });
    expect(sheet.rows[6]).toMatchObject({ outlineLevel: '1' });
    expect(sheet.rows[6].hidden).toBeUndefined();
    expect(sheet.cells.C2).toMatchObject({
      f: 'SUBTOTAL(9,C3:C4)',
      value: 300.5,
    });
    expect(sheet.cells.C2.style.font.bold).toBe(true);
    expect(sheet.cells.A7).toMatchObject({ value: 'Grand Total' });
    expect(sheet.cells.C7).toMatchObject({
      f: 'SUBTOTAL(9,C2:C6)',
      value: 600.5,
    });
    expect(sheet.cells.C7.style.font.bold).toBe(true);
    // an outline sheet has no AutoFilter
    expect(sheet.autoFilter).toBeNull();
    saveFixture(
      'pipeline-outline',
      new Uint8Array(await blob.arrayBuffer()),
      book,
    );
  });

  it('writes plain rows and no total with outline: false', async () => {
    const blob = await snapshotToXlsx(
      grouped(),
      { outline: false },
      new WarningCollector(),
    );
    const sheet = (await readXlsxBlob(blob)).sheets[0];
    expect(sheet.outlinePr).toBeNull();
    expect(sheet.cells.C2.f).toBeUndefined();
    expect(sheet.cells.C2.value).toBe(300.5);
    expect(sheet.cells.C2.style.font.bold).toBeFalsy();
    expect(Object.keys(sheet.rows).length).toBe(6);
  });
});

describe('the pivot fixed layout, end to end', () => {
  const pivot = () =>
    makeSnapshot<Person>({
      data: people,
      primaryKey: 'id',
      columns: [],
      groupBy: [{ field: 'country' }],
      pivotBy: [{ field: 'age' }],
      pivotGrandTotalColumnPosition: 'end',
      reducers: {
        salary: {
          field: 'salary',
          initialValue: 0,
          reducer: (a: number, v: number) => a + v,
        } as any,
      },
    });

  it('writes the group rows with the pivot values, the pivot headers and a Grand Total row', async () => {
    const warnings = new WarningCollector();
    const blob = await snapshotToXlsx(pivot(), {}, warnings);
    const book = await readXlsxBlob(blob);
    expect(checkInvariants(book)).toEqual([]);
    const sheet = book.sheets[0];
    // one pivot field, one reducer: one header row with the keys
    const header = ['A1', 'B1', 'C1', 'D1', 'E1'].map(
      (r) => sheet.cells[r]?.value ?? null,
    );
    expect(header[1]).toBe('30');
    expect(header[2]).toBe('40');
    expect(header[3]).toBe('50');
    // Italy: 30 → 100.5, 40 → 200; USA: 50 → 300
    expect(sheet.cells.A2.value).toBe('Italy');
    expect(sheet.cells.B2.value).toBe(100.5);
    expect(sheet.cells.C2.value).toBe(200);
    expect(sheet.cells.D2?.value ?? null).toBeNull();
    expect(sheet.cells.A3.value).toBe('USA');
    expect(sheet.cells.D3.value).toBe(300);
    // no formulas in the fixed layout
    expect(sheet.cells.B2.f).toBeUndefined();
    // the Grand Total row comes from a grouping pass with no groupBy
    expect(sheet.cells.A4.value).toBe('Grand Total');
    expect([
      sheet.cells.B4.value,
      sheet.cells.C4.value,
      sheet.cells.D4.value,
    ]).toEqual([100.5, 200, 300]);
    expect(sheet.cells.E4.value).toBe(600.5);
    expect(sheet.cells.B4.style.font.bold).toBe(true);
  });

  it('gives every CSV column its path in a pivoted grid', async () => {
    const csv = snapshotToCsvSource(pivot(), {}, new WarningCollector());
    expect(csv.header).toEqual(['Group', '30', '40', '50', 'salary total']);
  });
});

describe('formulas and links from the cell callback', () => {
  it('writes a formula with its cached value and a hyperlink', async () => {
    const blob = await snapshotToXlsx(
      snapshot(),
      {
        headers: 'leaf',
        cell: ({ cell, column, getRef }) => {
          if (column.id === 'age') {
            return { value: 60, formula: `${getRef('age')}*2` };
          }
          if (column.id === 'name') {
            return {
              ...cell,
              link: `https://example.com/people/${cell.value}`,
            };
          }
          return undefined;
        },
      },
      new WarningCollector(),
    );
    const book = await readXlsxBlob(blob);
    expect(checkInvariants(book)).toEqual([]);
    const sheet = book.sheets[0];
    expect(sheet.cells.B2).toMatchObject({ f: 'B2*2', value: 60 });
    expect(sheet.hyperlinks).toContainEqual(
      expect.objectContaining({
        ref: 'A2',
        target: 'https://example.com/people/Ana',
      }),
    );
  });
});

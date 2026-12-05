// Property specs: random grid configurations go through the Excel export and
// through getExportData. Each file must pass the structural invariants, and
// the cells read back from it must equal the getExportData cells.
//
// - "the fixed sample" checks a seeded sample of configurations and saves
//   each file as a fixture (EXPORT_FIXTURES_DIR), so the other readers and
//   the Open XML validator see the random shapes too. EXPORT_PROPERTY_SAMPLES
//   changes the sample size (default 200).
// - "random configurations" runs fast-check with shrinking. The seed is
//   random unless EXPORT_PROPERTY_SEED is set; a failure prints the seed and
//   the shrunk configuration.

import fc from 'fast-check';

import { CellSelectionState } from '../../DataSource/CellSelectionState';
import {
  checkInvariants,
  readXlsx,
  type ReadCell,
  type ReadSheet,
} from '../../../utils/xlsx/testing/readXlsx';
import { saveFixture } from '../../../utils/xlsx/testing/saveFixture';
import { snapshotToXlsx } from './exportToExcel';
import { snapshotToExportData } from './getExportData';
import { makeSnapshot, type MakeSnapshotParams } from './testing/makeSnapshot';
import type {
  ExcelExportOptions,
  ExportCellValue,
  ExportData,
  ExportDataRow,
} from './types';
import { WarningCollector } from './warnings';

const SAMPLE_SEED = 20261202;
const SAMPLES = Number(process.env.EXPORT_PROPERTY_SAMPLES || 200);
const RUNS = Number(process.env.EXPORT_PROPERTY_RUNS || 100);
const SEED = process.env.EXPORT_PROPERTY_SEED
  ? Number(process.env.EXPORT_PROPERTY_SEED)
  : Math.floor(Math.random() * 2 ** 31);

// ---------------------------------------------------------------- generators

type Row = { id: number } & Record<string, unknown>;

type ColumnKind = 'text' | 'number' | 'date' | 'boolean' | 'mixed';

type ColumnSpec = {
  kind: ColumnKind;
  header: string | undefined;
  pinned: 'start' | 'end' | false;
  /**
   * The column group, by index into Structure.groups (ignored when out of range).
   */
  group: number | null;
  visible: boolean;
};

type Structure = {
  columns: ColumnSpec[];
  /**
   * Column groups; a parent index is used only when it names an earlier group.
   */
  groups: {
    header: string | undefined;
    parent: number | null;
    hidden: boolean;
  }[];
  /**
   * How many of the fields g0, g1, g2 the rows are grouped by.
   */
  groupLevels: number;
  groupColumn: boolean;
  /**
   * Which groups are collapsed, by their index in the sorted list of group paths.
   */
  collapse: boolean[];
  reducer: boolean;
  headers: boolean | 'leaf';
  columnsOption:
    | null
    | 'all'
    | 'visible'
    | { picks: number[]; unknown: boolean };
  cellsOption:
    | null
    | { kind: 'selected'; picks: [number, number][] }
    | { kind: 'function'; salt: number };
  outline: boolean;
  grandTotal: boolean;
};

type Config = Structure & { data: Row[] };

/**
 * Dates Excel holds as serials: local 1900-01-01 to 9999-12-31.
 */
const inRangeDate = fc.date({
  min: new Date(1900, 0, 2),
  max: new Date(9999, 11, 30),
  noInvalidDate: true,
});

const pad = (value: number, length = 2) => String(value).padStart(length, '0');
const localDateText = (d: Date) =>
  `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localDateTimeText = (d: Date) =>
  `${localDateText(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(
    d.getSeconds(),
  )}`;

const SPECIAL_TEXT = [
  '',
  ' padded ',
  '00123',
  '1e5',
  'TRUE',
  '=1+2',
  '=SUM(A1:A3)',
  '+A1',
  '-3',
  '@name',
  "'quoted",
  'a & b < c > d "e"',
  '_x0041_',
  '_x005F_',
  'tab\there',
  'line\nbreak',
  'cr\r\nlf',
  'bell\u0007',
  '\u0000nul',
  'esc\u001b',
  '￾',
  '😀 emoji',
  'Ünïcödé',
  ']]>',
];

const textValue = fc.oneof(
  { weight: 4, arbitrary: fc.string({ unit: 'grapheme', maxLength: 12 }) },
  { weight: 3, arbitrary: fc.constantFrom(...SPECIAL_TEXT) },
  { weight: 1, arbitrary: fc.constant(null) },
);

const numberValue = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: -1e6, max: 1e6 }) },
  { weight: 3, arbitrary: fc.double() },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      0,
      -0,
      0.1 + 0.2,
      1e21,
      -1e-7,
      5e-324,
      Number.MAX_SAFE_INTEGER,
      123456789012345,
      NaN,
      Infinity,
      -Infinity,
    ),
  },
  {
    weight: 1,
    arbitrary: fc.bigInt({
      min: BigInt('-100000000000000000000'),
      max: BigInt('100000000000000000000'),
    }),
  },
  { weight: 1, arbitrary: fc.constant(null) },
);

const dateValue = fc.oneof(
  { weight: 3, arbitrary: inRangeDate },
  {
    weight: 2,
    arbitrary: inRangeDate.map(
      (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()),
    ),
  },
  { weight: 2, arbitrary: inRangeDate.map(localDateText) },
  { weight: 1, arbitrary: inRangeDate.map(localDateTimeText) },
  { weight: 1, arbitrary: inRangeDate.map((d) => d.toISOString()) },
  { weight: 1, arbitrary: inRangeDate.map((d) => d.getTime()) },
  {
    weight: 1,
    arbitrary: fc.constantFrom<unknown>(
      new Date(1900, 0, 1),
      new Date(1900, 1, 28),
      new Date(1900, 2, 1),
      new Date(1900, 2, 1, 12, 30),
      new Date(NaN),
      new Date(1850, 5, 1),
      '2026-02-30',
      'not a date',
      null,
    ),
  },
);

const booleanValue = fc.oneof(fc.boolean(), fc.constant(null));

const mixedValue = fc.oneof(
  textValue,
  numberValue,
  inRangeDate,
  booleanValue,
  fc.array(
    fc.oneof(fc.integer({ min: -9, max: 99 }), fc.string({ maxLength: 4 })),
    {
      maxLength: 3,
    },
  ),
  fc.constant({ an: 'object' }),
);

const VALUES: Record<ColumnKind, fc.Arbitrary<unknown>> = {
  text: textValue,
  number: numberValue,
  date: dateValue,
  boolean: booleanValue,
  mixed: mixedValue,
};

const DATA_TYPES: Record<ColumnKind, string> = {
  text: 'string',
  number: 'number',
  date: 'date',
  boolean: 'boolean',
  mixed: 'string',
};

const optionalHeader = fc.option(
  fc.constantFrom(
    'Name',
    'Ünïcödé',
    '=SUM(A1)',
    'a & b',
    'Long header text with spaces',
    '',
  ),
  { nil: undefined },
);

const columnSpec: fc.Arbitrary<ColumnSpec> = fc.record({
  kind: fc.constantFrom<ColumnKind>(
    'text',
    'number',
    'date',
    'boolean',
    'mixed',
  ),
  header: optionalHeader,
  pinned: fc.oneof(
    { weight: 4, arbitrary: fc.constant(false as const) },
    { weight: 1, arbitrary: fc.constant('start' as const) },
    { weight: 1, arbitrary: fc.constant('end' as const) },
  ),
  // mostly the first two groups, so neighbouring columns share a group
  group: fc.option(
    fc.oneof(
      { weight: 3, arbitrary: fc.nat(1) },
      { weight: 1, arbitrary: fc.nat(3) },
    ),
    { freq: 3 },
  ),
  visible: fc.oneof(
    { weight: 5, arbitrary: fc.constant(true) },
    { weight: 1, arbitrary: fc.constant(false) },
  ),
});

const structure: fc.Arbitrary<Structure> = fc.record({
  columns: fc.array(columnSpec, { minLength: 1, maxLength: 7 }),
  groups: fc.array(
    fc.record({
      header: optionalHeader,
      parent: fc.option(fc.nat(3)),
      hidden: fc.oneof(
        { weight: 4, arbitrary: fc.constant(false) },
        { weight: 1, arbitrary: fc.constant(true) },
      ),
    }),
    { maxLength: 4 },
  ),
  groupLevels: fc.oneof(
    { weight: 3, arbitrary: fc.constant(0) },
    { weight: 3, arbitrary: fc.integer({ min: 1, max: 3 }) },
  ),
  groupColumn: fc.oneof(
    { weight: 4, arbitrary: fc.constant(true) },
    { weight: 1, arbitrary: fc.constant(false) },
  ),
  collapse: fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
  reducer: fc.boolean(),
  headers: fc.constantFrom<boolean | 'leaf'>(true, true, 'leaf', false),
  columnsOption: fc.oneof(
    { weight: 4, arbitrary: fc.constant(null) },
    { weight: 1, arbitrary: fc.constant('all' as const) },
    { weight: 1, arbitrary: fc.constant('visible' as const) },
    {
      weight: 2,
      arbitrary: fc.record({
        picks: fc.array(fc.nat(20), { minLength: 1, maxLength: 6 }),
        unknown: fc.boolean(),
      }),
    },
  ),
  cellsOption: fc.oneof(
    { weight: 4, arbitrary: fc.constant(null) },
    {
      weight: 1,
      arbitrary: fc.record({
        kind: fc.constant('selected' as const),
        picks: fc.array(fc.tuple(fc.nat(30), fc.nat(20)), { maxLength: 12 }),
      }),
    },
    {
      weight: 1,
      arbitrary: fc.record({
        kind: fc.constant('function' as const),
        salt: fc.nat(1000),
      }),
    },
  ),
  outline: fc.oneof(
    { weight: 4, arbitrary: fc.constant(true) },
    { weight: 1, arbitrary: fc.constant(false) },
  ),
  grandTotal: fc.boolean(),
});

function rowArbitrary(columns: ColumnSpec[]): fc.Arbitrary<Omit<Row, 'id'>> {
  const fields: Record<string, fc.Arbitrary<unknown>> = {
    g0: fc.constantFrom('Italy', 'USA', 'Japan'),
    g1: fc.constantFrom<unknown>(1, 2, 3, null),
    g2: fc.boolean(),
    amount: fc.integer({ min: -4000, max: 4000 }).map((n) => n / 4),
  };
  columns.forEach((column, i) => {
    fields['c' + i] = VALUES[column.kind];
  });
  return fc.record(fields) as fc.Arbitrary<Omit<Row, 'id'>>;
}

const config: fc.Arbitrary<Config> = structure.chain((s) =>
  fc.array(rowArbitrary(s.columns), { maxLength: 25 }).map((rows) => ({
    ...s,
    data: rows.map((row, id) => ({ ...row, id } as Row)),
  })),
);

// ---------------------------------------------------------------- setup

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

const GROUP_FIELDS = ['g0', 'g1', 'g2'] as const;

function setup(c: Config) {
  const groupIds = c.groups.map((_, i) => 'grp' + i);
  const columnGroups: NonNullable<MakeSnapshotParams<Row>['columnGroups']> = {};
  c.groups.forEach((group, i) => {
    columnGroups[groupIds[i]] = {
      ...(group.header !== undefined ? { header: group.header } : null),
      ...(group.parent !== null && group.parent < i
        ? { columnGroup: groupIds[group.parent] }
        : null),
    };
  });
  const columnGroupVisibility: Record<string, boolean> = {};
  c.groups.forEach((group, i) => {
    if (group.hidden) {
      columnGroupVisibility[groupIds[i]] = false;
    }
  });

  const specs = c.columns.map((spec, i) => ({
    spec,
    id: 'c' + i,
    field: 'c' + i,
  }));
  // the amount column carries the reducer
  specs.push({
    spec: {
      kind: 'number',
      header: 'Amount',
      pinned: false,
      group: null,
      visible: true,
    },
    id: 'amount',
    field: 'amount',
  });
  // the grid's order: start-pinned columns first, end-pinned last
  const rank = (pinned: ColumnSpec['pinned']) =>
    pinned === 'start' ? 0 : pinned === 'end' ? 2 : 1;
  const ordered = specs
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        rank(a.entry.spec.pinned) - rank(b.entry.spec.pinned) ||
        a.index - b.index,
    )
    .map(({ entry }) => entry);

  const columnPinning: Record<string, 'start' | 'end'> = {};
  const columns: MakeSnapshotParams<Row>['columns'] = ordered.map(
    ({ spec, id, field }) => {
      if (spec.pinned) {
        columnPinning[id] = spec.pinned;
      }
      return {
        id,
        field: field as keyof Row,
        ...(spec.header !== undefined ? { header: spec.header } : null),
        computedDataType: DATA_TYPES[spec.kind] as any,
        computedPinned: spec.pinned,
        computedVisible: spec.visible,
        ...(spec.group !== null && spec.group < groupIds.length
          ? { columnGroup: groupIds[spec.group] }
          : null),
      };
    },
  );

  const groupBy = GROUP_FIELDS.slice(0, c.groupLevels).map((field) => ({
    field,
  }));
  const grouped = groupBy.length > 0;

  // collapsed groups: picked from the sorted list of group paths
  const paths = new Map<string, unknown[]>();
  for (const row of c.data) {
    for (let level = 1; level <= groupBy.length; level++) {
      const keys = groupBy.slice(0, level).map((g) => row[g.field]);
      paths.set(JSON.stringify(keys), keys);
    }
  }
  const collapsedGroups = [...paths.keys()]
    .sort()
    .filter((_, i) => c.collapse[i % c.collapse.length])
    .map((key) => paths.get(key)!);

  const allIds = [
    ...(grouped && c.groupColumn ? ['group-by'] : []),
    ...columns.map((col) => col.id),
  ];

  let cellSelection: CellSelectionState | undefined;
  let cells: ExcelExportOptions<Row>['cells'];
  if (c.cellsOption?.kind === 'selected') {
    cellSelection = new CellSelectionState();
    for (const [r, col] of c.cellsOption.picks) {
      if (c.data.length) {
        cellSelection.selectCell(
          c.data[r % c.data.length].id,
          allIds[col % allIds.length],
        );
      }
    }
    cells = 'selected';
  } else if (c.cellsOption?.kind === 'function') {
    const salt = c.cellsOption.salt;
    cells = (rowInfo, column) =>
      hash(`${String(rowInfo.id)}|${column.id}|${salt}`) % 3 !== 0;
  }

  let columnsOption: ExcelExportOptions<Row>['columns'];
  if (c.columnsOption === 'all' || c.columnsOption === 'visible') {
    columnsOption = c.columnsOption;
  } else if (c.columnsOption) {
    columnsOption = c.columnsOption.picks.map((p) => allIds[p % allIds.length]);
    if (c.columnsOption.unknown) {
      columnsOption.push('no-such-column');
    }
  }

  const params: MakeSnapshotParams<Row> = {
    data: c.data,
    primaryKey: 'id',
    columns,
    groupBy: groupBy as MakeSnapshotParams<Row>['groupBy'],
    groupColumn: grouped && c.groupColumn,
    collapsedGroups,
    columnGroups,
    columnGroupVisibility,
    columnPinning,
    cellSelection,
    reducers: c.reducer
      ? {
          amount: {
            field: 'amount',
            initialValue: 0,
            reducer: (a: number, v: number) => a + v,
          } as any,
        }
      : undefined,
  };
  const options: ExcelExportOptions<Row> = {
    headers: c.headers,
    ...(columnsOption !== undefined ? { columns: columnsOption } : null),
    ...(cells !== undefined ? { cells } : null),
    outline: c.outline,
    grandTotal: c.grandTotal,
  };
  return { params, options };
}

// ---------------------------------------------------------------- checks

function columnLetters(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    letters = String.fromCharCode(65 + rest) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * The Excel serial of a date's local wall-clock time: days since 1899-12-30,
 * one less before 1900-03-01 (Excel counts a 1900-02-29 that never was).
 */
function excelSerial(date: Date): number {
  const utc = new Date(0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  utc.setUTCHours(
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
  const serial = (utc.getTime() - Date.UTC(1899, 11, 30)) / 86400000;
  return serial < 61 ? serial - 1 : serial;
}

function show(value: unknown): string {
  if (value instanceof Date) {
    return `Date(${
      isNaN(value.getTime()) ? 'invalid' : localDateTimeText(value)
    })`;
  }
  return JSON.stringify(value) ?? String(value);
}

function compareCell(
  where: string,
  expected: ExportCellValue | undefined,
  cell: ReadCell | undefined,
  problems: string[],
) {
  const got = cell ? `${cell.type} ${show(cell.value)}` : 'no cell';
  const fail = (what: string) =>
    problems.push(`${where}: expected ${what}, got ${got}`);
  if (expected === null || expected === undefined || expected === '') {
    if (cell && cell.type !== 'empty') {
      fail('an empty cell');
    }
    return;
  }
  if (typeof expected === 'string') {
    if (!cell || cell.type !== 'text' || cell.value !== expected) {
      fail(`text ${show(expected)}`);
    }
    return;
  }
  if (typeof expected === 'number') {
    if (!cell || cell.type !== 'number' || cell.value !== expected) {
      fail(`number ${show(expected)}`);
    }
    return;
  }
  if (typeof expected === 'boolean') {
    if (!cell || cell.type !== 'boolean' || cell.value !== expected) {
      fail(`boolean ${expected}`);
    }
    return;
  }
  if (expected instanceof Date) {
    const year = expected.getFullYear();
    if (year < 1900 || year > 9999) {
      // outside the serial range: written as text
      if (!cell || cell.type !== 'text' || !cell.value) {
        fail(`text for ${show(expected)}`);
      }
      return;
    }
    const serial = excelSerial(expected);
    if (
      !cell ||
      cell.type !== 'date' ||
      typeof cell.value !== 'number' ||
      Math.abs(cell.value - serial) > 1e-9
    ) {
      fail(`date ${show(expected)} (serial ${serial})`);
    }
    return;
  }
  problems.push(
    `${where}: getExportData gave a ${typeof expected}: ${show(expected)}`,
  );
}

function sheetRowAttrs(sheet: ReadSheet, r: number) {
  const attrs = sheet.rows[r] || {};
  return {
    level: Number(attrs.outlineLevel || 0),
    hidden: attrs.hidden === '1' || attrs.hidden === 'true',
    collapsed: attrs.collapsed === '1' || attrs.collapsed === 'true',
  };
}

/**
 * The problems found when comparing the file with getExportData (none: []).
 */
function compare(
  data: ExportData,
  rows: ExportDataRow[],
  sheet: ReadSheet,
  c: {
    outline: boolean;
    cells: boolean;
    reducer: boolean;
    grandTotal: boolean;
  },
): string[] {
  const problems: string[] = [];
  const columnCount = data.columns.length;
  const headerCount = data.headerRows.length;
  const lastRow = headerCount + rows.length;
  // a sheet with no group row is flat, even from a grouped grid; an outline
  // needs group rows and is off with a cells option
  const hasGroupRows = rows.some((row) => row.kind === 'group');
  const outline = c.outline && !c.cells && hasGroupRows;

  // header rows
  const merges: string[] = [];
  data.headerRows.forEach((headerRow, r) => {
    if (headerRow.length !== columnCount) {
      problems.push(
        `header row ${r + 1} has ${
          headerRow.length
        } entries for ${columnCount} columns`,
      );
    }
    headerRow.forEach((cell, col) => {
      const ref = columnLetters(col) + (r + 1);
      compareCell(ref, cell ? cell.value : null, sheet.cells[ref], problems);
      if (sheet.cells[ref]?.f !== undefined) {
        problems.push(`${ref}: a header cell has a formula`);
      }
      const colSpan = cell?.colSpan ?? 1;
      const rowSpan = cell?.rowSpan ?? 1;
      if (cell && (colSpan > 1 || rowSpan > 1)) {
        merges.push(`${ref}:${columnLetters(col + colSpan - 1)}${r + rowSpan}`);
      }
    });
  });
  if ([...sheet.merges].sort().join() !== merges.sort().join()) {
    problems.push(`merges ${show(sheet.merges)}, expected ${show(merges)}`);
  }

  // body rows
  const open: { level: number; collapsed: boolean }[] = [];
  let maxLevel = 0;
  rows.forEach((row, i) => {
    const r = headerCount + i + 1;
    if (row.cells.length !== columnCount) {
      problems.push(
        `body row ${r} has ${row.cells.length} cells for ${columnCount} columns`,
      );
    }
    row.cells.forEach((cell, col) => {
      const ref = columnLetters(col) + r;
      const read = sheet.cells[ref];
      compareCell(ref, cell.value, read, problems);
      if (read?.f !== undefined && row.kind !== 'group') {
        problems.push(`${ref}: a leaf row cell has the formula ${read.f}`);
      }
    });

    // outline: a row is hidden when a group above it is collapsed
    while (open.length && open[open.length - 1].level >= row.level) {
      open.pop();
    }
    const attrs = sheetRowAttrs(sheet, r);
    if (outline) {
      const level = Math.min(row.level, 7);
      maxLevel = Math.max(maxLevel, level);
      const hidden = open.some((g) => g.collapsed);
      // the file never marks a row as collapsed: a collapsed group is its
      // hidden rows
      const collapsed = false;
      if (
        attrs.level !== level ||
        attrs.hidden !== hidden ||
        attrs.collapsed !== collapsed
      ) {
        problems.push(
          `row ${r}: outline ${show(attrs)}, expected ${show({
            level,
            hidden,
            collapsed,
          })}`,
        );
      }
    } else if (attrs.level || attrs.hidden || attrs.collapsed) {
      problems.push(
        `row ${r}: outline ${show(attrs)} in a sheet without an outline`,
      );
    }
    if (row.kind === 'group') {
      open.push({ level: row.level, collapsed: !!row.collapsed });
    }
  });
  const outlineLevelRow = Number(sheet.sheetFormatPr.outlineLevelRow || 0);
  if (outlineLevelRow !== maxLevel) {
    problems.push(`outlineLevelRow ${outlineLevelRow}, expected ${maxLevel}`);
  }

  // nothing below the body but an optional Grand Total row
  const extraRows = new Set<number>();
  for (const ref of Object.keys(sheet.cells)) {
    const cell = sheet.cells[ref];
    const match = /^([A-Z]+)(\d+)$/.exec(ref)!;
    const r = Number(match[2]);
    let col = 0;
    for (const char of match[1]) {
      col = col * 26 + char.charCodeAt(0) - 64;
    }
    if (cell.type === 'empty' && cell.f === undefined) {
      continue;
    }
    if (col > columnCount) {
      problems.push(`${ref}: a value right of the last exported column`);
    } else if (r > lastRow) {
      extraRows.add(r);
    }
  }
  const rowNumbers = [...extraRows].sort((a, b) => a - b);
  const totalAllowed = c.reducer && c.grandTotal;
  if (
    rowNumbers.length > (totalAllowed ? 1 : 0) ||
    (rowNumbers.length && rowNumbers[0] !== lastRow + 1)
  ) {
    problems.push(
      `values in rows ${rowNumbers.join(
        ', ',
      )} below the last body row ${lastRow}`,
    );
  }

  // frozen pane
  const freeze = data.freeze;
  if (freeze.rows > 0 || freeze.columns > 0) {
    const pane = sheet.pane;
    const topLeftCell = columnLetters(freeze.columns) + (freeze.rows + 1);
    if (
      !pane ||
      Number(pane.xSplit || 0) !== freeze.columns ||
      Number(pane.ySplit || 0) !== freeze.rows ||
      pane.state !== 'frozen' ||
      pane.topLeftCell !== topLeftCell
    ) {
      problems.push(
        `pane ${show(pane)}, expected ${show(freeze)} at ${topLeftCell}`,
      );
    }
  } else if (sheet.pane) {
    problems.push(`pane ${show(sheet.pane)} with nothing frozen`);
  }

  // AutoFilter: a flat sheet with a header and a body, over the last header
  // row and the body (not the Grand Total row)
  const filtered =
    !hasGroupRows && headerCount > 0 && rows.length > 0 && columnCount > 0;
  const range = filtered
    ? `A${headerCount}:${columnLetters(columnCount - 1)}${lastRow}`
    : null;
  if (sheet.autoFilter !== range) {
    problems.push(
      `autoFilter ${show(sheet.autoFilter)}, expected ${show(range)}`,
    );
  }

  // one <col> per exported column
  const widths = new Set<number>();
  for (const col of sheet.cols) {
    for (let n = Number(col.min); n <= Number(col.max); n++) {
      if (!(Number(col.width) > 0)) {
        problems.push(`column ${n} has width ${col.width}`);
      }
      widths.add(n);
    }
  }
  if (
    widths.size !== columnCount ||
    [...widths].some((n) => n < 1 || n > columnCount)
  ) {
    problems.push(
      `<col> covers ${[...widths].join(',')} for ${columnCount} columns`,
    );
  }
  return problems;
}

type CaseResult = {
  problems: string[];
  bytes: Uint8Array;
  book: ReturnType<typeof readXlsx>;
};

async function runCase(c: Config): Promise<CaseResult> {
  const { params, options } = setup(c);
  const data = snapshotToExportData(
    makeSnapshot(params),
    options,
    new WarningCollector(),
  );
  const rows = Array.from(data.rows);
  const blob = await snapshotToXlsx(
    makeSnapshot(params),
    options,
    new WarningCollector(),
  );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const book = readXlsx(bytes);
  const problems = checkInvariants(book).map((p) => 'invariant: ' + p);
  if (book.sheets.length !== 1) {
    problems.push(`${book.sheets.length} sheets`);
  } else {
    problems.push(
      ...compare(data, rows, book.sheets[0], {
        outline: c.outline,
        cells: c.cellsOption !== null,
        reducer: c.reducer,
        grandTotal: c.grandTotal,
      }),
    );
  }
  return { problems, bytes, book };
}

function describeConfig(c: Config): string {
  return fc.stringify(c);
}

// ---------------------------------------------------------------- specs

describe('export properties', () => {
  it(`the fixed sample (seed ${SAMPLE_SEED}, ${SAMPLES} cases) reads back as getExportData`, async () => {
    const sample = fc.sample(config, { seed: SAMPLE_SEED, numRuns: SAMPLES });
    const failures: string[] = [];
    for (let i = 0; i < sample.length; i++) {
      const name = `property-${String(i).padStart(3, '0')}`;
      const { problems, bytes, book } = await runCase(sample[i]);
      saveFixture(name, bytes, book);
      if (problems.length) {
        failures.push(
          `${name} (sample seed ${SAMPLE_SEED}, index ${i}):\n  ${problems
            .slice(0, 10)
            .join('\n  ')}\n  config: ${describeConfig(sample[i])}`,
        );
      }
    }
    if (failures.length) {
      throw new Error(
        `${failures.length} of ${sample.length} cases failed\n` +
          failures.slice(0, 5).join('\n'),
      );
    }
  }, 60_000);

  it(`random configurations read back as getExportData (seed ${SEED})`, async () => {
    try {
      await fc.assert(
        fc.asyncProperty(config, async (c) => {
          const { problems } = await runCase(c);
          if (problems.length) {
            throw new Error(problems.slice(0, 10).join('\n'));
          }
        }),
        { seed: SEED, numRuns: RUNS },
      );
    } catch (error) {
      // fast-check's message has the seed, the path and the shrunk case
      throw new Error(
        `EXPORT_PROPERTY_SEED=${SEED} reproduces this run\n` +
          (error as Error).message,
      );
    }
  }, 60_000);
});

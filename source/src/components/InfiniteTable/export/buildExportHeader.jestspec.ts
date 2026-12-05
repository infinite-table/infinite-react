import * as React from 'react';

import { DeepMap } from '../../../utils/DeepMap';
import { getPivotColumnsAndColumnGroups } from '../../../utils/groupAndPivot/getPivotColumnsAndColumnGroups';
import { buildColumnAndGroupTree } from '../components/InfiniteTableHeader/buildColumnAndGroupTree';
import { computeColumnGroupsDepths } from '../state/computeColumnGroupsDepths';
import type { InfiniteTableColumnGroup } from '../types/InfiniteTableProps';
import {
  buildExportHeader,
  BuildExportHeaderParams,
  ExportHeaderColumn,
  ExportHeaderResult,
} from './buildExportHeader';
import type { ExportCell, ExportHeaderCell, ExportHeaderParams } from './types';

type Pinned = 'start' | 'end' | false;
type ColSpec = {
  id: string;
  columnGroup?: string;
  pinned?: Pinned;
  width?: number;
  [key: string]: any;
};
type Groups = Record<string, InfiniteTableColumnGroup & Record<string, any>>;
type Vis = Record<string, boolean>;

type Call = {
  kind: 'group' | 'column';
  id: string;
  depth: number;
  colSpan: number;
  cell: ExportCell;
  columns?: string[];
  params: ExportHeaderParams<any>;
};

type RunOptions = {
  groups?: Groups;
  vis?: Vis;
  headers?: boolean | 'leaf';
  header?: BuildExportHeaderParams<any>['header'];
  noHeader?: boolean;
  labels?: { rowLabels?: string };
  singleReducerPivot?: boolean;
  isPivot?: boolean;
};

type RunResult = ExportHeaderResult & {
  calls: Call[];
  warnings: { code: string; info?: any }[];
  columns: ExportHeaderColumn<any>[];
};

// the minimum a computed column needs here and in the grid's header tree code
function toColumns(specs: ColSpec[]): ExportHeaderColumn<any>[] {
  return specs.map((spec, index) => {
    const { pinned = false, width = 100, ...rest } = spec;
    return {
      column: {
        computedPinned: pinned,
        computedVisibleIndex: index,
        computedWidth: width,
        ...rest,
      } as any,
      pinned,
      width,
    };
  });
}

/**
 * A column whose header is its id, so it never falls back.
 */
function c(
  id: string,
  columnGroup?: string,
  extra?: Partial<ColSpec>,
): ColSpec {
  return { id, header: id, columnGroup, ...extra };
}

function run(specs: ColSpec[], options: RunOptions = {}): RunResult {
  const warnings: { code: string; info?: any }[] = [];
  const calls: Call[] = [];
  const columns = toColumns(specs);
  const userHeader = options.header;

  const result = buildExportHeader<any>({
    columns,
    columnGroups: options.groups,
    columnGroupVisibility: options.vis,
    headers: options.headers ?? true,
    header: options.noHeader
      ? undefined
      : (params) => {
          calls.push({
            kind: params.columnGroup ? 'group' : 'column',
            id: params.columnGroup ? params.columnGroup.id : params.column!.id,
            depth: params.depth,
            colSpan: params.colSpan,
            cell: { ...params.cell },
            columns: params.columnGroup?.columns,
            params,
          });
          return userHeader ? userHeader(params) : undefined;
        },
    labels: options.labels,
    singleReducerPivot: options.singleReducerPivot ?? false,
    isPivot: options.isPivot ?? false,
    warn: {
      add(code, info) {
        warnings.push(info ? { code, info } : { code });
      },
    },
  });
  return { ...result, calls, warnings, columns };
}

function text(value: unknown) {
  if (value instanceof Date) {
    return `Date(${value.toISOString()})`;
  }
  return String(value);
}

/**
 * `<` covered by a span, `·` filler, `∅` an empty cell, `xN` a colSpan.
 */
function picture(rows: ExportHeaderCell[][]) {
  return rows.map((row) =>
    row.map((cell) =>
      cell === null
        ? '<'
        : cell.filler
        ? '·'
        : `${cell.value == null ? '∅' : text(cell.value)}${
            cell.colSpan ? ' x' + cell.colSpan : ''
          }`,
    ),
  );
}

function groupCalls(r: RunResult) {
  return r.calls
    .filter((call) => call.kind === 'group')
    .map((call) => `${call.depth}|${call.id}|${call.columns!.join(',')}`);
}

function fallbackWarnings(r: RunResult) {
  return r.warnings
    .filter((w) => w.code === 'header-fallback')
    .map((w) => w.info);
}

/**
 * Every structural rule of the header grid, checked on any result.
 */
function expectWellFormed(r: RunResult) {
  const count = r.columns.length;
  r.headerRows.forEach((row, depth) => {
    expect(row.length).toBe(count);
    let covered = 0;
    row.forEach((cell) => {
      if (covered > 0) {
        expect(cell).toBeNull();
        covered--;
        return;
      }
      expect(cell).not.toBeNull();
      expect(cell).not.toHaveProperty('rowSpan');
      if (cell!.colSpan !== undefined) {
        expect(cell!.colSpan).toBeGreaterThan(1);
        covered = cell!.colSpan - 1;
      }
      if (cell!.filler) {
        expect(cell!.value).toBeNull();
        expect(cell!.colSpan).toBeUndefined();
        expect(depth).toBeLessThan(r.headerRows.length - 1);
      }
    });
    expect(covered).toBe(0);
  });
  if (r.headerRows.length) {
    const leaf = r.headerRows[r.headerRows.length - 1];
    leaf.forEach((cell) => {
      expect(cell).not.toBeNull();
      expect(cell!.filler).toBeUndefined();
      expect(cell!.colSpan).toBeUndefined();
    });
    // a filler is never directly above a group cell or a covered entry
    for (let i = 0; i < count; i++) {
      let inBox = false;
      for (let d = 0; d < r.headerRows.length - 1; d++) {
        const cell = r.headerRows[d][i];
        if (cell && cell.filler) {
          inBox = true;
        } else {
          expect(inBox).toBe(false);
        }
      }
    }
  }
  expect(r.names.length).toBe(count);
  expect(r.paths.length).toBe(count);
}

// ---------------------------------------------------------------- the grid

/**
 * The distinct visible group items of the grid's own header tree, each as
 * depth | id | its column ids. Read from every entry of pathsToCells, deduped
 * by item: never compared position by position (a hidden group's item can
 * overwrite its visible parent's entry) and never from `tree` (which leaves
 * out a group whose parent id is unknown).
 */
function gridGroupCells(specs: ColSpec[], groups: Groups, vis: Vis) {
  const depths = computeColumnGroupsDepths(groups as any, vis);
  const maxDepth = Math.max(...depths.values(), -1);
  const computed = toColumns(specs).map((c) => c.column);
  const info = buildColumnAndGroupTree<any>(
    computed,
    groups as any,
    depths,
    maxDepth,
  );
  const seen = new Set<unknown>();
  const cells: string[] = [];
  const widths: Record<string, number> = {};
  const columnTops: Record<string, number> = {};

  for (const item of info.pathsToCells.values()) {
    if (seen.has(item)) {
      continue;
    }
    seen.add(item);
    if (item.type === 'column') {
      columnTops[item.id] = item.depth;
      continue;
    }
    if (vis[item.id] === false) {
      continue;
    }
    const key = `${item.depth}|${item.id}|${item.columnItems
      .map((ci) => ci.id)
      .join(',')}`;
    cells.push(key);
    widths[key] = item.computedWidth;
  }
  return { cells: cells.sort(), widths, columnTops, rows: maxDepth + 2 };
}

/**
 * The export's group cells, as the header callback saw them, with the
 * structural checks that tie each call to its entry in headerRows.
 */
function exportGroupCells(r: RunResult) {
  const keys: string[] = [];
  const widths: Record<string, number> = {};
  const ids = r.columns.map((col) => col.column.id);
  for (const call of r.calls) {
    if (call.kind !== 'group') {
      continue;
    }
    const first = ids.indexOf(call.columns![0]);
    expect(call.columns).toEqual(ids.slice(first, first + call.colSpan));
    const entry = r.headerRows[call.depth][first];
    expect(entry).not.toBeNull();
    expect(entry!.filler).toBeUndefined();
    expect(entry!.colSpan ?? 1).toBe(call.colSpan);
    const key = `${call.depth}|${call.id}|${call.columns!.join(',')}`;
    keys.push(key);
    widths[key] = call.params.columnGroup!.computedWidth;
  }
  return { cells: keys.sort(), widths };
}

function hasUnknownGroup(spec: ColSpec, groups: Groups) {
  return (
    !!spec.columnGroup &&
    !Object.prototype.hasOwnProperty.call(groups, spec.columnGroup)
  );
}

/**
 * With the exported columns equal to the visible columns, the export has the
 * same group cells as the grid, each over the same columns.
 */
function expectSameCellsAsGrid(
  specs: ColSpec[],
  groups: Groups,
  vis: Vis = {},
): { same: boolean; detail?: string } {
  const grid = gridGroupCells(specs, groups, vis);
  const r = run(specs, { groups, vis });
  expectWellFormed(r);
  const exported = exportGroupCells(r);

  const problems: string[] = [];
  if (JSON.stringify(grid.cells) !== JSON.stringify(exported.cells)) {
    problems.push(
      `cells: grid ${JSON.stringify(grid.cells)} export ${JSON.stringify(
        exported.cells,
      )}`,
    );
  }
  // the grid leaves a computedWidth of 0 for a group whose parent is unknown
  exported.cells.forEach((key) => {
    if (grid.widths[key] && grid.widths[key] !== exported.widths[key]) {
      problems.push(
        `width of ${key}: ${grid.widths[key]} vs ${exported.widths[key]}`,
      );
    }
  });
  // the top of each column's box is the grid's column depth. The grid puts a
  // column whose own group id is unknown one row down, which the export
  // doesn't copy.
  const H = r.headerRows.length;
  specs.forEach((spec, i) => {
    if (hasUnknownGroup(spec, groups)) {
      return;
    }
    let top = H - 1;
    for (let d = 0; d < H - 1; d++) {
      if (r.headerRows[d][i]?.filler) {
        top = d;
        break;
      }
    }
    if (grid.columnTops[spec.id] !== top) {
      problems.push(
        `top of ${spec.id}: grid ${grid.columnTops[spec.id]} export ${top}`,
      );
    }
  });
  // the grid's header is never shorter than the file's
  if (Object.keys(groups).length && H > grid.rows) {
    problems.push(`rows: grid ${grid.rows} export ${H}`);
  }
  return problems.length
    ? { same: false, detail: problems.join('; ') }
    : { same: true };
}

// ---------------------------------------------------------------- pivot helper

const reducer = (field: string, name?: string, extra?: object) => ({
  field,
  name,
  initialValue: 0,
  reducer: (a: number, b: number) => a + b,
  ...extra,
});

const K2 = [
  ['Canada'],
  ['Canada', 2020],
  ['Canada', 2021],
  ['USA'],
  ['USA', 2020],
  ['USA', 2021],
];
const K3 = [
  ['Canada'],
  ['Canada', 2020],
  ['Canada', 2020, 'Q1'],
  ['Canada', 2020, 'Q2'],
  ['Canada', 2021],
  ['Canada', 2021, 'Q1'],
  ['USA'],
  ['USA', 2020],
  ['USA', 2020, 'Q1'],
];

function pivotLayout(options: {
  keys: any[][];
  fields?: number;
  pivotBy?: any[];
  reducers: Record<string, any>;
  total?: 'start' | 'end' | false;
  grand?: 'start' | 'end' | false;
  showSeparate?: boolean;
  columnExtra?: Partial<ColSpec>;
}) {
  const deepMap = new DeepMap<any, boolean>();
  options.keys.forEach((keys) => deepMap.set(keys, true));
  const pivotBy =
    options.pivotBy ??
    ['country', 'year', 'quarter']
      .slice(0, options.fields ?? 2)
      .map((field) => ({ field }));
  const res = getPivotColumnsAndColumnGroups<any, any>({
    deepMap,
    pivotBy,
    pivotTotalColumnPosition: options.total ?? 'end',
    pivotGrandTotalColumnPosition: options.grand ?? false,
    reducers: options.reducers,
    showSeparatePivotColumnForSingleAggregation: options.showSeparate,
  });
  const cols: ColSpec[] = [
    { id: 'group-by', header: 'Group', groupByForColumn: [{ field: 'team' }] },
    ...Object.keys(res.columns).map((id) => ({
      ...(res.columns[id] as any),
      ...options.columnExtra,
      id,
    })),
  ];
  return {
    cols,
    groups: res.columnGroups as Groups,
    singleReducerPivot:
      !options.showSeparate && Object.keys(options.reducers).length === 1,
  };
}

function runPivot(
  layout: ReturnType<typeof pivotLayout>,
  options: RunOptions = {},
) {
  const r = run(layout.cols, {
    groups: layout.groups,
    singleReducerPivot: layout.singleReducerPivot,
    isPivot: true,
    ...options,
  });
  expectWellFormed(r);
  return r;
}

/**
 * Merges in A1 notation, from headerRows.
 */
function merges(rows: ExportHeaderCell[][]) {
  const letter = (i: number) => String.fromCharCode(65 + i);
  const result: string[] = [];
  rows.forEach((row, d) =>
    row.forEach((cell, i) => {
      if (cell && cell.colSpan) {
        result.push(
          `${letter(i)}${d + 1}:${letter(i + cell.colSpan - 1)}${d + 1}`,
        );
      }
    }),
  );
  return result;
}

/**
 * A total column is never inside its own key's group cell.
 */
function expectTotalsOutsideTheirKeyGroup(r: RunResult) {
  r.columns.forEach(({ column }, i) => {
    if (!column.pivotTotalColumn || !column.pivotGroupKeys?.length) {
      return;
    }
    const ownKeyGroup = column.pivotGroupKeys.join('/');
    for (const call of r.calls) {
      if (call.kind === 'group' && call.columns!.includes(column.id)) {
        expect(call.id).not.toBe(ownKeyGroup);
      }
    }
    expect(i).toBeGreaterThan(0);
  });
}

// ---------------------------------------------------------------- example 1

const EX1_GROUPS: Groups = {
  address: { header: 'Address' },
  street: { header: 'Street', columnGroup: 'address' },
  contact: { header: 'Contact' },
};
const EX1_COLS: ColSpec[] = [
  c('id', undefined, { width: 40 }),
  c('streetName', 'street', { width: 120 }),
  c('streetNo', 'street', { width: 60 }),
  c('city', 'address', { width: 100 }),
  c('email', 'contact', { width: 150 }),
];

describe('buildExportHeader', () => {
  // the grid's depth code warns about unknown parent ids in dev mode
  let warnSpy: jest.SpyInstance;
  beforeAll(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterAll(() => {
    warnSpy.mockRestore();
  });

  describe('no groups', () => {
    it('writes one header row with no spans', () => {
      const r = run([{ id: 'a', header: 'A' }, { id: 'b', name: 'B' }, c('c')]);
      expectWellFormed(r);
      expect(r.headerRows).toStrictEqual([
        [{ value: 'A' }, { value: 'B' }, { value: 'c' }],
      ]);
      expect(r.frozenColumns).toBe(0);
      expect(r.names).toEqual(['A', 'B', 'c']);
      expect(r.paths).toEqual(['A', 'B', 'c']);
      expect(r.csvHeader).toEqual(['A', 'B', 'c']);
      expect(r.calls.map((call) => `${call.id}@${call.depth}`)).toEqual([
        'a@0',
        'b@0',
        'c@0',
      ]);
    });

    it('reads an undefined group map and visibility as empty, and an unknown group as no group', () => {
      const r = run([c('a', 'x'), c('b', 'y', { pinned: 'start' })], {
        groups: undefined,
        vis: undefined,
      });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([['a', 'b']]);
      expect(r.frozenColumns).toBe(0);
    });

    it('handles no columns', () => {
      const r = run([], { groups: EX1_GROUPS });
      expect(r.headerRows).toEqual([[]]);
      expect(r.frozenColumns).toBe(0);
      expect(r.csvHeader).toEqual([]);
    });
  });

  describe('the header grid', () => {
    it('one level and an ungrouped column: a merge and a filler', () => {
      const r = run(
        [c('id'), c('firstName', 'person'), c('lastName', 'person')],
        {
          groups: { person: { header: 'Person' } },
        },
      );
      expectWellFormed(r);
      expect(r.headerRows).toStrictEqual([
        [{ value: null, filler: true }, { value: 'Person', colSpan: 2 }, null],
        [{ value: 'id' }, { value: 'firstName' }, { value: 'lastName' }],
      ]);
    });

    it('example 1: uneven depth, fillers under the shallower group, a one-column group is a plain cell', () => {
      const r = run(EX1_COLS, { groups: EX1_GROUPS });
      expectWellFormed(r);
      expect(r.headerRows).toStrictEqual([
        [
          { value: null, filler: true },
          { value: 'Address', colSpan: 3 },
          null,
          null,
          { value: 'Contact' },
        ],
        [
          { value: null, filler: true },
          { value: 'Street', colSpan: 2 },
          null,
          { value: null, filler: true },
          { value: null, filler: true },
        ],
        [
          { value: 'id' },
          { value: 'streetName' },
          { value: 'streetNo' },
          { value: 'city' },
          { value: 'email' },
        ],
      ]);
      expect(merges(r.headerRows)).toEqual(['B1:D1', 'B2:C2']);
      expect(r.frozenColumns).toBe(0);
      expect(
        r.calls.map((call) => `${call.id} ${call.depth} ${call.colSpan}`),
      ).toEqual([
        'address 0 3',
        'contact 0 1',
        'street 1 2',
        'id 2 1',
        'streetName 2 1',
        'streetNo 2 1',
        'city 2 1',
        'email 2 1',
      ]);
      expect(r.paths).toEqual([
        'id',
        'Address / Street / streetName',
        'Address / Street / streetNo',
        'Address / city',
        'Contact / email',
      ]);
      expect(r.csvHeader.join(',')).toBe('id,streetName,streetNo,city,email');
    });

    it('example 1 with street hidden', () => {
      const r = run(EX1_COLS, { groups: EX1_GROUPS, vis: { street: false } });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Address x3', '<', '<', 'Contact'],
        ['id', 'streetName', 'streetNo', 'city', 'email'],
      ]);
      expect(merges(r.headerRows)).toEqual(['B1:D1']);
    });

    it('example 1 with address hidden', () => {
      const r = run(EX1_COLS, { groups: EX1_GROUPS, vis: { address: false } });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Street x2', '<', '·', 'Contact'],
        ['id', 'streetName', 'streetNo', 'city', 'email'],
      ]);
      expect(merges(r.headerRows)).toEqual(['B1:C1']);
    });

    it('example 1 without the street columns: the level they used has no row', () => {
      const r = run([EX1_COLS[0], EX1_COLS[3], EX1_COLS[4]], {
        groups: EX1_GROUPS,
      });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Address', 'Contact'],
        ['id', 'city', 'email'],
      ]);
      expect(merges(r.headerRows)).toEqual([]);
      // the grid's header keeps 3 rows for the same columns
      expect(
        gridGroupCells([EX1_COLS[0], EX1_COLS[3], EX1_COLS[4]], EX1_GROUPS, {})
          .rows,
      ).toBe(3);
    });

    it('a level no exported column uses gets no row', () => {
      const groups: Groups = {
        a: { header: 'A' },
        b: { header: 'B', columnGroup: 'a' },
        c: { header: 'C', columnGroup: 'b' },
      };
      const r = run([c('x', 'a'), c('y')], { groups });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['A', '·'],
        ['x', 'y'],
      ]);
      expect(gridGroupCells([c('x', 'a'), c('y')], groups, {}).rows).toBe(4);
    });
  });

  describe('split groups', () => {
    it('a group whose columns are not neighbours gets one cell per run, with the same text', () => {
      const r = run([c('phone', 'contact'), c('age'), c('mobile', 'contact')], {
        groups: { contact: { header: 'Contact' } },
      });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['Contact', '·', 'Contact'],
        ['phone', 'age', 'mobile'],
      ]);
      expect(groupCalls(r)).toEqual(['0|contact|phone', '0|contact|mobile']);
    });

    it('a parent stays whole while its child is split', () => {
      const r = run([c('a', 'street'), c('b', 'address'), c('c', 'street')], {
        groups: {
          address: { header: 'Address' },
          street: { header: 'Street', columnGroup: 'address' },
        },
      });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['Address x3', '<', '<'],
        ['Street', '·', 'Street'],
        ['a', 'b', 'c'],
      ]);
      expect(groupCalls(r)).toEqual([
        '0|address|a,b,c',
        '1|street|a',
        '1|street|c',
      ]);
    });

    it('a group split twice, with its child split inside one part', () => {
      const r = run(
        [
          c('streetNo', 'street'),
          c('x'),
          c('streetName', 'street'),
          c('city', 'address'),
          c('streetAlt', 'street'),
          c('y', 'contact'),
          c('zip', 'address'),
        ],
        {
          groups: {
            address: { header: 'Address' },
            street: { header: 'Street', columnGroup: 'address' },
            contact: { header: 'Contact' },
          },
        },
      );
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['Address', '·', 'Address x3', '<', '<', 'Contact', 'Address'],
        ['Street', '·', 'Street', '·', 'Street', '·', '·'],
        ['streetNo', 'x', 'streetName', 'city', 'streetAlt', 'y', 'zip'],
      ]);
      expect(
        r.calls
          .filter((call) => call.id === 'address')
          .map((call) => call.params.columnGroup!.columns),
      ).toEqual([['streetNo'], ['streetName', 'city', 'streetAlt'], ['zip']]);
      expect(
        r.calls
          .filter((call) => call.id === 'address')
          .map((call) => call.params.columnGroup!.uniqueGroupId),
      ).toEqual([
        ['address', 'streetNo'],
        ['address', 'streetName', 'city', 'streetAlt'],
        ['address', 'zip'],
      ]);
    });
  });

  describe('pinned sections', () => {
    const groups: Groups = { contact: { header: 'Contact' } };
    const cols: Record<string, ColSpec> = {
      id: c('id', undefined, { pinned: 'start' }),
      email: c('email', 'contact', { pinned: 'start' }),
      phone: c('phone', 'contact'),
      age: c('age'),
      mobile: c('mobile', 'contact'),
    };
    const pick = (...ids: string[]) => ids.map((id) => cols[id]);

    it('example 2: a group is split at the start boundary, F is the leading run', () => {
      const r = run(pick('id', 'email', 'phone', 'age', 'mobile'), { groups });
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(2);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Contact', 'Contact', '·', 'Contact'],
        ['id', 'email', 'phone', 'age', 'mobile'],
      ]);
      expect(merges(r.headerRows)).toEqual([]);
      expect(
        r.calls
          .filter((call) => call.kind === 'group')
          .map((call) => call.columns),
      ).toEqual([['email'], ['phone'], ['mobile']]);
    });

    it("example 2 with columns ['id', 'email', 'phone', 'mobile', 'age']", () => {
      const r = run(pick('id', 'email', 'phone', 'mobile', 'age'), { groups });
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(2);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Contact', 'Contact x2', '<', '·'],
        ['id', 'email', 'phone', 'mobile', 'age'],
      ]);
      expect(merges(r.headerRows)).toEqual(['C1:D1']);
    });

    it("example 2 with columns ['phone', 'mobile', 'email']: a pinned column outside its run splits nothing", () => {
      const r = run(pick('phone', 'mobile', 'email'), { groups });
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(0);
      expect(picture(r.headerRows)).toEqual([
        ['Contact x3', '<', '<'],
        ['phone', 'mobile', 'email'],
      ]);
      expect(merges(r.headerRows)).toEqual(['A1:C1']);
    });

    it("example 2 with columns ['id', 'email']: every column in the leading run gives F = 0", () => {
      const r = run(pick('id', 'email'), { groups });
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(0);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Contact'],
        ['id', 'email'],
      ]);
    });

    it('a group is split at the end boundary', () => {
      const r = run(
        [
          c('a', 'g'),
          c('b', 'g'),
          c('c', 'g', { pinned: 'end' }),
          c('d', 'g', { pinned: 'end' }),
        ],
        { groups: { g: { header: 'G' } } },
      );
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(0);
      expect(picture(r.headerRows)[0]).toEqual(['G x2', '<', 'G x2', '<']);
    });

    it('an end-pinned column outside the trailing run splits nothing', () => {
      const r = run(
        [c('a', 'g'), c('b', 'g', { pinned: 'end' }), c('c', 'g')],
        {
          groups: { g: { header: 'G' } },
        },
      );
      expectWellFormed(r);
      expect(picture(r.headerRows)[0]).toEqual(['G x3', '<', '<']);
    });

    it('a parent and a child split at both boundaries', () => {
      const r = run(
        [
          c('a', 'street', { pinned: 'start' }),
          c('b', 'street'),
          c('c', 'address'),
          c('d', 'street'),
          c('e', 'street', { pinned: 'end' }),
        ],
        {
          groups: {
            address: { header: 'Address' },
            street: { header: 'Street', columnGroup: 'address' },
          },
        },
      );
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(1);
      expect(picture(r.headerRows)).toEqual([
        ['Address', 'Address x3', '<', '<', 'Address'],
        ['Street', 'Street', '·', 'Street', 'Street'],
        ['a', 'b', 'c', 'd', 'e'],
      ]);
    });

    it("reads the pinned value from the export's column list, not from computedPinned", () => {
      // a hidden column (columns: 'all') has computedPinned false and
      // computedVisibleIndex -1; the caller passes its pinned value from the
      // grid's column pinning
      const r = run(
        [
          c('id', undefined, { pinned: 'start' }),
          c('email', 'contact', {
            pinned: 'start',
            computedPinned: false,
            computedVisibleIndex: -1,
          }),
          c('phone', 'contact'),
        ],
        { groups },
      );
      expectWellFormed(r);
      expect(r.frozenColumns).toBe(2);
      expect(picture(r.headerRows)[0]).toEqual(['·', 'Contact', 'Contact']);
    });
  });

  describe('hidden group levels', () => {
    const groups: Groups = {
      geo: { header: 'Geo' },
      address: { header: 'Address', columnGroup: 'geo' },
      street: { header: 'Street', columnGroup: 'address' },
      contact: { header: 'Contact' },
      phones: { header: 'Phones', columnGroup: 'contact' },
    };
    const cols: ColSpec[] = [
      c('id'),
      c('country', 'geo', { width: 70 }),
      c('city', 'address', { width: 80 }),
      c('streetName', 'street'),
      c('streetNo', 'street'),
      c('zip', 'address'),
      c('email', 'contact'),
      c('mobile', 'phones'),
      c('note'),
    ];

    it('three levels', () => {
      const r = run(cols, { groups });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Geo x5', '<', '<', '<', '<', 'Contact x2', '<', '·'],
        ['·', '·', 'Address x4', '<', '<', '<', '·', 'Phones', '·'],
        ['·', '·', '·', 'Street x2', '<', '·', '·', '·', '·'],
        [
          'id',
          'country',
          'city',
          'streetName',
          'streetNo',
          'zip',
          'email',
          'mobile',
          'note',
        ],
      ]);
    });

    it('a hidden top level: its columns and child groups move up', () => {
      const r = run(cols, { groups, vis: { geo: false } });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', '·', 'Address x4', '<', '<', '<', 'Contact x2', '<', '·'],
        ['·', '·', '·', 'Street x2', '<', '·', '·', 'Phones', '·'],
        [
          'id',
          'country',
          'city',
          'streetName',
          'streetNo',
          'zip',
          'email',
          'mobile',
          'note',
        ],
      ]);
    });

    it('a hidden middle level', () => {
      const r = run(cols, { groups, vis: { address: false } });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Geo x5', '<', '<', '<', '<', 'Contact x2', '<', '·'],
        ['·', '·', '·', 'Street x2', '<', '·', '·', 'Phones', '·'],
        [
          'id',
          'country',
          'city',
          'streetName',
          'streetNo',
          'zip',
          'email',
          'mobile',
          'note',
        ],
      ]);
    });

    it('H drops only when no other chain is as long', () => {
      expect(
        run(cols, { groups, vis: { contact: false } }).headerRows.length,
      ).toBe(4);
      expect(
        run(cols, { groups, vis: { street: false } }).headerRows.length,
      ).toBe(3);
      expect(
        run(cols, {
          groups,
          vis: { street: false, phones: false, contact: false },
        }).headerRows.length,
      ).toBe(3);
    });

    it('everything hidden gives one header row and no group calls', () => {
      const r = run(cols, {
        groups,
        vis: {
          geo: false,
          address: false,
          street: false,
          contact: false,
          phones: false,
        },
      });
      expectWellFormed(r);
      expect(r.headerRows.length).toBe(1);
      expect(groupCalls(r)).toEqual([]);
      expect(r.paths).toEqual(r.names);
    });

    it('hidden groups are not in the path', () => {
      const r = run(cols, { groups, vis: { address: false } });
      expect(r.paths[3]).toBe('Geo / Street / streetName');
    });

    it('computedWidth and groupOffset', () => {
      const r = run(cols, { groups });
      const byId = (id: string) =>
        r.calls.find((call) => call.id === id)!.params.columnGroup!;
      // geo starts at country (after id: 100px), address at city (country: 70px)
      expect(byId('geo').groupOffset).toBe(100);
      expect(byId('geo').computedWidth).toBe(70 + 80 + 100 + 100 + 100);
      expect(byId('address').groupOffset).toBe(70);
      expect(byId('address').computedWidth).toBe(80 + 100 + 100 + 100);
      expect(byId('street').groupOffset).toBe(80);
      expect(byId('street').computedWidth).toBe(200);
      expect(byId('contact').groupOffset).toBe(100 + 70 + 80 + 300);
      expect(byId('phones').groupOffset).toBe(100);
    });
  });

  describe('filtered and reordered columns', () => {
    const groups: Groups = { contact: { header: 'Contact' } };

    it('two parts of a split group are joined when the column between them is not exported', () => {
      const r = run([c('phone', 'contact'), c('mobile', 'contact')], {
        groups,
      });
      expect(picture(r.headerRows)[0]).toEqual(['Contact x2', '<']);
    });

    it('a whole group is split when another column is placed between its columns', () => {
      const r = run([c('phone', 'contact'), c('age'), c('mobile', 'contact')], {
        groups,
      });
      expect(picture(r.headerRows)[0]).toEqual(['Contact', '·', 'Contact']);
    });

    it('a group left with one column is a plain cell, and the callback still gets its columnGroup', () => {
      const r = run([c('phone', 'contact'), c('age')], { groups });
      expect(r.headerRows[0][0]).toStrictEqual({ value: 'Contact' });
      const call = r.calls[0];
      expect(call.params.columnGroup).toMatchObject({
        id: 'contact',
        columns: ['phone'],
        uniqueGroupId: ['contact', 'phone'],
        depth: 0,
        computedWidth: 100,
        groupOffset: 0,
      });
      expect(call.colSpan).toBe(1);
    });

    it('a group left with no column is gone, and so is its row', () => {
      const r = run([c('age')], { groups });
      expect(picture(r.headerRows)).toEqual([['age']]);
    });
  });

  describe('unknown ids and cycles', () => {
    const groups: Groups = {
      orphan: { header: 'Orphan', columnGroup: 'missing' },
      top: { header: 'Top' },
      deep: { header: 'Deep', columnGroup: 'top' },
    };
    const cols: ColSpec[] = [
      c('a', 'nope', { width: 50 }),
      c('b', 'orphan', { width: 70 }),
      c('c', 'deep', { width: 90 }),
    ];

    it('a column with an unknown group is ungrouped and written once', () => {
      const r = run(cols, { groups });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Orphan', 'Top'],
        ['·', '·', 'Deep'],
        ['a', 'b', 'c'],
      ]);
      expect(r.calls.filter((call) => call.id === 'a').length).toBe(1);
    });

    it('a group with an unknown parent is top level, with its own groupOffset and computedWidth', () => {
      const r = run(cols, { groups });
      const byId = (id: string) =>
        r.calls.find((call) => call.id === id)!.params.columnGroup!;
      expect(byId('orphan')).toMatchObject({
        depth: 0,
        groupOffset: 50,
        computedWidth: 70,
      });
      expect(byId('top')).toMatchObject({
        depth: 0,
        groupOffset: 120,
        computedWidth: 90,
      });
      expect(byId('deep')).toMatchObject({
        depth: 1,
        groupOffset: 0,
        computedWidth: 90,
      });
    });

    it('a cyclic chain stops', () => {
      const r = run([c('x', 'a'), c('y', 'b')], {
        groups: {
          a: { header: 'A', columnGroup: 'b' },
          b: { header: 'B', columnGroup: 'a' },
        },
      });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['B', 'A'],
        ['A', 'B'],
        ['x', 'y'],
      ]);
      const self = run([c('x', 'a')], {
        groups: { a: { header: 'A', columnGroup: 'a' } },
      });
      expect(picture(self.headerRows)).toEqual([['A'], ['x']]);
    });

    it('an empty-string parent id means no parent', () => {
      const r = run([c('x', 'a')], {
        groups: {
          a: { header: 'A', columnGroup: '' },
          '': { header: 'never' },
        },
      });
      expect(picture(r.headerRows)).toEqual([['A'], ['x']]);
    });
  });

  describe('group header text', () => {
    const element = React.createElement('b', null, 'X');
    const groupHeaderFn = jest.fn(() => 'F');
    const groups: Groups = {
      s: { header: '  Street  ' },
      n: { header: 2020 },
      m: {},
      nul: { header: null },
      bool: { header: true as any },
      blank: { header: '   ' },
      jsx: { header: element },
      fn: { header: groupHeaderFn },
    };
    const cols = Object.keys(groups).map((id) => c(`col-${id}`, id));

    it('string, number, missing, null, boolean, blank, JSX and function headers', () => {
      const r = run(cols, { groups, noHeader: true });
      expectWellFormed(r);
      expect(r.headerRows[0]).toStrictEqual([
        { value: 'Street' },
        { value: '2020' },
        { value: null },
        { value: null },
        { value: null },
        { value: null },
        { value: 'jsx' },
        { value: 'fn' },
      ]);
      expect(groupHeaderFn).not.toHaveBeenCalled();
      expect(fallbackWarnings(r)).toEqual([
        { columnGroupId: 'jsx' },
        { columnGroupId: 'fn' },
      ]);
    });

    it('a fallback is reported once per group, also when the group is split', () => {
      const r = run([c('a', 'jsx'), c('b'), c('c', 'jsx')], {
        groups: { jsx: { header: element } },
      });
      expect(picture(r.headerRows)[0]).toEqual(['jsx', '·', 'jsx']);
      expect(fallbackWarnings(r)).toEqual([{ columnGroupId: 'jsx' }]);
    });

    it('no warning when the header callback returned a cell, null included', () => {
      const replaced = run(cols, {
        groups,
        header: ({ cell }) => ({ ...cell }),
      });
      expect(fallbackWarnings(replaced)).toEqual([]);
      const emptied = run(cols, { groups, header: () => null });
      expect(fallbackWarnings(emptied)).toEqual([]);
      const kept = run(cols, { groups, header: () => undefined });
      expect(fallbackWarnings(kept)).toEqual([
        { columnGroupId: 'jsx' },
        { columnGroupId: 'fn' },
      ]);
    });
  });

  describe('column header text', () => {
    const element = React.createElement('i', null, 'X');

    it('header, name, id, trimming', () => {
      const headerFn = jest.fn(() => 'never');
      const r = run(
        [
          { id: 'a', header: '  padded ' },
          { id: 'b', header: 5 },
          { id: 'c', header: element, name: 'Name' },
          { id: 'd', header: headerFn, name: element },
          { id: 'e', header: null, name: 7 },
          { id: 'f', header: '   ' },
          { id: 'g' },
        ],
        { noHeader: true },
      );
      expect(r.headerRows[0]).toStrictEqual([
        { value: 'padded' },
        { value: '5' },
        { value: 'Name' },
        { value: 'd' },
        { value: '7' },
        { value: null },
        { value: 'g' },
      ]);
      expect(headerFn).not.toHaveBeenCalled();
      expect(r.names).toEqual(['padded', '5', 'Name', 'd', '7', '', 'g']);
      // 'g' has no header at all: it gets its id, with no warning
      expect(fallbackWarnings(r)).toEqual([{ columnId: 'd' }]);
    });

    it('labels.rowLabels heads the one generated group column of a pivoted grid', () => {
      const cols = [
        {
          id: 'group-by',
          header: 'Group',
          groupByForColumn: [{ field: 'team' }],
        },
        c('x'),
      ];
      const labels = { rowLabels: 'Row Labels' };
      expect(run(cols, { labels, isPivot: true }).names).toEqual([
        'Row Labels',
        'x',
      ]);
      expect(run(cols, { labels, isPivot: false }).names).toEqual([
        'Group',
        'x',
      ]);
      expect(run(cols, { isPivot: true }).names).toEqual(['Group', 'x']);
      // two group columns: each keeps its own text
      const two = [
        { id: 'g1', header: 'By team', groupByForColumn: { field: 'team' } },
        { id: 'g2', header: 'By dept', groupByForColumn: { field: 'dept' } },
      ];
      expect(run(two, { labels, isPivot: true }).names).toEqual([
        'By team',
        'By dept',
      ]);
    });
  });

  describe('the header callback', () => {
    it('is called once per written header cell, top row first, left to right, with its params', () => {
      const r = run(EX1_COLS, { groups: EX1_GROUPS });
      expect(r.calls.length).toBe(8);
      const [address, contact, street, ...columns] = r.calls;

      expect(address.params.column).toBeUndefined();
      expect(address.params).not.toHaveProperty('column');
      expect(address.cell).toStrictEqual({ value: 'Address' });
      expect(address.params.columnGroup).toStrictEqual({
        header: 'Address',
        id: 'address',
        uniqueGroupId: ['address', 'streetName', 'streetNo', 'city'],
        depth: 0,
        columns: ['streetName', 'streetNo', 'city'],
        computedWidth: 280,
        groupOffset: 40,
      });
      expect(address.colSpan).toBe(3);
      expect(contact.params.columnGroup).toMatchObject({
        id: 'contact',
        computedWidth: 150,
        groupOffset: 320,
      });
      expect(street.params.columnGroup).toStrictEqual({
        header: 'Street',
        columnGroup: 'address',
        id: 'street',
        uniqueGroupId: ['street', 'streetName', 'streetNo'],
        depth: 1,
        columns: ['streetName', 'streetNo'],
        computedWidth: 180,
        groupOffset: 0,
      });

      columns.forEach((call, i) => {
        expect(call.params).not.toHaveProperty('columnGroup');
        expect(call.params.column).toBe(r.columns[i].column);
        expect(call.depth).toBe(2);
        expect(call.colSpan).toBe(1);
      });
      expect(columns[1].cell).toStrictEqual({ value: 'streetName' });
    });

    it('null on a group cell keeps its merge and its row', () => {
      const r = run(EX1_COLS, {
        groups: EX1_GROUPS,
        header: ({ columnGroup }) =>
          columnGroup?.id === 'address' ? null : undefined,
      });
      expectWellFormed(r);
      expect(r.headerRows[0]).toStrictEqual([
        { value: null, filler: true },
        { value: null, colSpan: 3 },
        null,
        null,
        { value: 'Contact' },
      ]);
      expect(r.headerRows.length).toBe(3);
      expect(r.paths[1]).toBe('Street / streetName');
    });

    it('null on a column header cell empties it and keeps the row', () => {
      const r = run(EX1_COLS, {
        groups: EX1_GROUPS,
        header: ({ column }) => (column?.id === 'city' ? null : undefined),
      });
      expect(r.headerRows[2][3]).toStrictEqual({ value: null });
      expect(r.names[3]).toBe('');
      expect(r.paths[3]).toBe('Address');
    });

    it('an object replaces value and numberFormat; a missing value is empty', () => {
      const day = new Date(2024, 0, 15);
      const moment = new Date(2024, 0, 15, 9, 5, 7);
      const r = run(EX1_COLS, {
        groups: EX1_GROUPS,
        header: ({ column, columnGroup, cell }) => {
          if (columnGroup?.id === 'contact') {
            return { value: 2020, numberFormat: '0' };
          }
          if (column?.id === 'streetName') {
            return { value: day, numberFormat: 'yyyy-mm-dd' };
          }
          if (column?.id === 'streetNo') {
            return { value: moment };
          }
          if (column?.id === 'city') {
            return { numberFormat: '@' };
          }
          if (column?.id === 'id') {
            return { ...cell, value: true };
          }
          return undefined;
        },
      });
      expect(r.headerRows[0][4]).toStrictEqual({
        value: 2020,
        numberFormat: '0',
      });
      expect(r.headerRows[2][1]).toStrictEqual({
        value: day,
        numberFormat: 'yyyy-mm-dd',
      });
      expect(r.headerRows[2][2]).toStrictEqual({ value: moment });
      expect(r.headerRows[2][3]).toStrictEqual({
        value: null,
        numberFormat: '@',
      });
      expect(r.headerRows[2][0]).toStrictEqual({ value: true });
      expect(r.names).toEqual([
        'true',
        '2024-01-15',
        '2024-01-15T09:05:07',
        '',
        'email',
      ]);
      expect(r.paths[4]).toBe('2020 / email');
    });

    it('callback text is written as given, not trimmed, and used in paths and CSV', () => {
      const r = run([c('first', 'person'), c('second', 'company')], {
        groups: {
          person: { header: 'Person' },
          company: { header: 'Company' },
        },
        header: ({ column, columnGroup }) =>
          columnGroup?.id === 'person'
            ? { value: ' P ' }
            : column
            ? { value: 'Name' }
            : undefined,
      });
      expect(r.headerRows[0][0]).toStrictEqual({ value: ' P ' });
      expect(r.csvHeader).toEqual([' P  / Name', 'Company / Name']);
    });

    it('a returned style is passed through, and the fillers above a column header cell get it too', () => {
      const style = { color: '#ff0000' };
      const r = run(EX1_COLS, {
        groups: EX1_GROUPS,
        header: ({ column, columnGroup, cell }) => {
          if (column?.id === 'email' || columnGroup?.id === 'street') {
            return { ...cell, style };
          }
          if (column?.id === 'id') {
            return { ...cell, style: null };
          }
          return undefined;
        },
      });
      expect(r.headerRows[2][4]).toStrictEqual({ value: 'email', style });
      expect(r.headerRows[1][4]).toStrictEqual({
        value: null,
        filler: true,
        style,
      });
      expect(r.headerRows[1][1]).toStrictEqual({
        value: 'Street',
        colSpan: 2,
        style,
      });
      expect(r.headerRows[0][0]).toStrictEqual({
        value: null,
        filler: true,
        style: null,
      });
      expect(r.headerRows[1][0]).toStrictEqual({
        value: null,
        filler: true,
        style: null,
      });
      expect(r.headerRows[2][0]).toStrictEqual({ value: 'id', style: null });
      // other fillers are untouched
      expect(r.headerRows[1][3]).toStrictEqual({ value: null, filler: true });
    });

    it('the cell in the params is a copy', () => {
      const r = run(EX1_COLS, {
        groups: EX1_GROUPS,
        header: (params) => {
          params.cell.value = 'changed';
          return undefined;
        },
      });
      expect(r.headerRows[0][1]).toStrictEqual({
        value: 'Address',
        colSpan: 3,
      });
      expect(r.names[0]).toBe('id');
    });

    it('a split group is one call per part', () => {
      const r = run(
        [
          c('id', undefined, { pinned: 'start' }),
          c('email', 'contact', { pinned: 'start' }),
          c('phone', 'contact'),
          c('age'),
          c('mobile', 'contact'),
        ],
        { groups: { contact: { header: 'Contact' } } },
      );
      expect(r.calls.length).toBe(3 + 5);
    });
  });

  describe("headers: 'leaf' and false", () => {
    it("'leaf': the leaf header row only, header called for column cells only", () => {
      const r = run(EX1_COLS, { groups: EX1_GROUPS, headers: 'leaf' });
      expectWellFormed(r);
      expect(picture(r.headerRows)).toEqual([
        ['id', 'streetName', 'streetNo', 'city', 'email'],
      ]);
      expect(
        r.calls.map((call) => `${call.kind}:${call.id}@${call.depth}`),
      ).toEqual([
        'column:id@0',
        'column:streetName@0',
        'column:streetNo@0',
        'column:city@0',
        'column:email@0',
      ]);
      expect(r.names).toEqual([
        'id',
        'streetName',
        'streetNo',
        'city',
        'email',
      ]);
      expect(r.csvHeader).toEqual(r.names);
    });

    it("'leaf' writes names only, even when they repeat or the grid is pivoted", () => {
      const cols = [
        c('a', 'person', { header: 'Name' }),
        c('b', 'company', { header: 'Name' }),
      ];
      const groups = {
        person: { header: 'Person' },
        company: { header: 'Company' },
      };
      expect(run(cols, { groups, headers: 'leaf' }).csvHeader).toEqual([
        'Name',
        'Name',
      ]);
      expect(
        run(cols, { groups, headers: 'leaf', isPivot: true }).csvHeader,
      ).toEqual(['Name', 'Name']);
      // paths are still there, from the default group texts
      expect(run(cols, { groups, headers: 'leaf' }).paths).toEqual([
        'Person / Name',
        'Company / Name',
      ]);
    });

    it("'leaf' reports a column fallback but never a group one", () => {
      const r = run([{ id: 'x', columnGroup: 'g', header: () => 'X' }], {
        groups: { g: { header: () => 'G' } },
        headers: 'leaf',
      });
      expect(fallbackWarnings(r)).toEqual([{ columnId: 'x' }]);
    });

    it('false: no header row, no calls, names still filled, F still computed', () => {
      const r = run(
        [
          c('id', undefined, { pinned: 'start' }),
          { id: 'email', columnGroup: 'contact', pinned: 'start' },
          c('phone', 'contact'),
        ],
        { groups: { contact: { header: () => 'C' } }, headers: false },
      );
      expect(r.headerRows).toEqual([]);
      expect(r.calls).toEqual([]);
      expect(r.names).toEqual(['id', 'email', 'phone']);
      expect(r.paths).toEqual(['id', 'contact / email', 'contact / phone']);
      expect(r.csvHeader).toEqual([]);
      expect(r.frozenColumns).toBe(2);
      expect(fallbackWarnings(r)).toEqual([]);
    });
  });

  describe('CSV header', () => {
    it('names, with the path only for names that repeat', () => {
      const r = run(
        [
          c('first', 'person', { header: 'Name' }),
          c('second', 'company', { header: 'Name' }),
          c('age'),
        ],
        {
          groups: {
            person: { header: 'Person' },
            company: { header: 'Company' },
          },
        },
      );
      expect(r.csvHeader).toEqual(['Person / Name', 'Company / Name', 'age']);
    });

    it('nothing more is made unique', () => {
      const r = run([
        { id: 'a', header: 'X' },
        { id: 'b', header: 'X' },
      ]);
      expect(r.csvHeader).toEqual(['X', 'X']);
      const inGroup = run(
        [c('a', 'g', { header: 'X' }), c('b', 'g', { header: 'X' })],
        { groups: { g: { header: 'G' } } },
      );
      expect(inGroup.csvHeader).toEqual(['G / X', 'G / X']);
    });

    it('empty parts leave no dangling separator', () => {
      const r = run(
        [
          c('a', 'noText', { header: 'a' }),
          c('b', 'g', { header: '' }),
          c('c', 'g', { header: '' }),
        ],
        { groups: { noText: {}, g: { header: 'G' } } },
      );
      expect(r.paths).toEqual(['a', 'G', 'G']);
      expect(r.csvHeader).toEqual(['a', 'G', 'G']);
    });

    it('a pivoted grid gets the path for every column; escaping and quoting are left to the CSV writer', () => {
      const layout = pivotLayout({
        keys: [
          ['=1+1'],
          ['=1+1', 'a,b'],
          ['=1+1', 'say "hi"'],
          ['x / y'],
          ['x / y', 'a\tb'],
        ],
        reducers: { salary: reducer('salary') },
        total: false,
      });
      const r = runPivot(layout);
      expect(r.csvHeader).toEqual([
        'Group',
        '=1+1 / a,b',
        '=1+1 / say "hi"',
        'x / y / a\tb',
      ]);
    });
  });

  describe('pivot', () => {
    it('1 field x 1 reducer: no groups', () => {
      const layout = pivotLayout({
        keys: [['Canada'], ['USA']],
        fields: 1,
        reducers: { salary: reducer('salary') },
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([['Group', 'Canada', 'USA']]);
      expect(r.csvHeader).toEqual(['Group', 'Canada', 'USA']);
    });

    it('1 field x 2 reducers: the keys, then the reducer names', () => {
      const layout = pivotLayout({
        keys: [['Canada'], ['USA']],
        fields: 1,
        reducers: { salary: reducer('salary'), age: reducer('age', 'Age sum') },
        grand: 'end',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Canada x2', '<', 'USA x2', '<', '·', '·'],
        [
          'Group',
          'salary',
          'Age sum',
          'salary',
          'Age sum',
          'salary total',
          'Age sum total',
        ],
      ]);
    });

    it('example 3: 2 fields x 2 reducers, totals and grand totals at the end', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary'), age: reducer('age', 'Age sum') },
        total: 'end',
        grand: 'end',
      });
      const r = runPivot(layout);
      expect(r.columns.length).toBe(15);
      expect(picture(r.headerRows)).toEqual([
        [
          '·',
          'Canada x4',
          '<',
          '<',
          '<',
          'Canada total x2',
          '<',
          'USA x4',
          '<',
          '<',
          '<',
          'USA total x2',
          '<',
          '·',
          '·',
        ],
        [
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
          '·',
          '·',
        ],
        [
          'Group',
          'salary',
          'Age sum',
          'salary',
          'Age sum',
          'salary total',
          'Age sum total',
          'salary',
          'Age sum',
          'salary',
          'Age sum',
          'salary total',
          'Age sum total',
          'salary total',
          'Age sum total',
        ],
      ]);
      expect(merges(r.headerRows).sort()).toEqual(
        [
          'B1:E1',
          'B2:C2',
          'D2:E2',
          'F1:G1',
          'H1:K1',
          'H2:I2',
          'J2:K2',
          'L1:M1',
        ].sort(),
      );
      expect(r.calls.filter((call) => call.kind === 'group').length).toBe(8);
      expect(r.calls.length).toBe(8 + 15);
      expect(r.csvHeader.join(',')).toBe(
        'Group,Canada / 2020 / salary,Canada / 2020 / Age sum,Canada / 2021 / salary,Canada / 2021 / Age sum,' +
          'Canada total / salary total,Canada total / Age sum total,USA / 2020 / salary,USA / 2020 / Age sum,' +
          'USA / 2021 / salary,USA / 2021 / Age sum,USA total / salary total,USA total / Age sum total,salary total,Age sum total',
      );
      expectTotalsOutsideTheirKeyGroup(r);

      // the pivot fields of a generated group reach the callback
      const canada2020 = r.calls.find((call) => call.id === 'Canada/2020')!;
      expect(canada2020.params.columnGroup).toMatchObject({
        id: 'Canada/2020',
        columnGroup: 'Canada',
        pivotGroupKeys: ['Canada', 2020],
        pivotGroupKey: 2020,
        pivotIndex: 1,
        pivotByAtIndex: { field: 'year' },
        pivotBy: [{ field: 'country' }, { field: 'year' }],
        depth: 1,
      });
      const totals = r.calls.find((call) => call.id === 'total:Canada')!;
      expect(totals.params.columnGroup!.pivotTotalColumnGroup).toBe(true);
    });

    it('example 3 with one reducer and no grand totals: each total is a column beside its key group', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary') },
        total: 'end',
        grand: false,
      });
      expect(layout.singleReducerPivot).toBe(true);
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Canada x2', '<', '·', 'USA x2', '<', '·'],
        ['Group', '2020', '2021', 'Canada total', '2020', '2021', 'USA total'],
      ]);
      expect(merges(r.headerRows)).toEqual(['B1:C1', 'E1:F1']);
      expect(r.csvHeader.join(',')).toBe(
        'Group,Canada / 2020,Canada / 2021,Canada total,USA / 2020,USA / 2021,USA total',
      );
      expectTotalsOutsideTheirKeyGroup(r);
    });

    it('2 fields x 2 reducers, totals and grand totals at the start', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary'), age: reducer('age', 'Age sum') },
        total: 'start',
        grand: 'start',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        [
          '·',
          '·',
          '·',
          'Canada total x2',
          '<',
          'Canada x4',
          '<',
          '<',
          '<',
          'USA total x2',
          '<',
          'USA x4',
          '<',
          '<',
          '<',
        ],
        [
          '·',
          '·',
          '·',
          '·',
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
        ],
        [
          'Group',
          'salary total',
          'Age sum total',
          'salary total',
          'Age sum total',
          'salary',
          'Age sum',
          'salary',
          'Age sum',
          'salary total',
          'Age sum total',
          'salary',
          'Age sum',
          'salary',
          'Age sum',
        ],
      ]);
      expectTotalsOutsideTheirKeyGroup(r);
    });

    it('3 fields x 2 reducers', () => {
      const layout = pivotLayout({
        keys: K3,
        fields: 3,
        reducers: { salary: reducer('salary'), age: reducer('age') },
        total: 'end',
        grand: 'end',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        [
          '·',
          'Canada x10',
          '<',
          '<',
          '<',
          '<',
          '<',
          '<',
          '<',
          '<',
          '<',
          'Canada total x2',
          '<',
          'USA x4',
          '<',
          '<',
          '<',
          'USA total x2',
          '<',
          '·',
          '·',
        ],
        [
          '·',
          '2020 x4',
          '<',
          '<',
          '<',
          '2020 total x2',
          '<',
          '2021 x2',
          '<',
          '2021 total x2',
          '<',
          '·',
          '·',
          '2020 x2',
          '<',
          '2020 total x2',
          '<',
          '·',
          '·',
          '·',
          '·',
        ],
        [
          '·',
          'Q1 x2',
          '<',
          'Q2 x2',
          '<',
          '·',
          '·',
          'Q1 x2',
          '<',
          '·',
          '·',
          '·',
          '·',
          'Q1 x2',
          '<',
          '·',
          '·',
          '·',
          '·',
          '·',
          '·',
        ],
        [
          'Group',
          'salary',
          'age',
          'salary',
          'age',
          'salary total',
          'age total',
          'salary',
          'age',
          'salary total',
          'age total',
          'salary total',
          'age total',
          'salary',
          'age',
          'salary total',
          'age total',
          'salary total',
          'age total',
          'salary total',
          'age total',
        ],
      ]);
      expect(r.csvHeader.slice(0, 6)).toEqual([
        'Group',
        'Canada / 2020 / Q1 / salary',
        'Canada / 2020 / Q1 / age',
        'Canada / 2020 / Q2 / salary',
        'Canada / 2020 / Q2 / age',
        'Canada / 2020 total / salary total',
      ]);
      expectTotalsOutsideTheirKeyGroup(r);
    });

    it('2 fields with no reducers: the "-" leaf header under every key', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: {},
        total: 'end',
        grand: 'end',
      });
      expect(layout.singleReducerPivot).toBe(false);
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        ['·', 'Canada x2', '<', 'USA x2', '<'],
        ['·', '2020', '2021', '2020', '2021'],
        ['Group', '-', '-', '-', '-'],
      ]);
    });

    it('a hidden pivot group follows the visibility rules', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary'), age: reducer('age') },
        total: 'end',
      });
      const r = runPivot(layout, {
        vis: { Canada: false, 'total:USA': false },
      });
      expect(picture(r.headerRows)).toEqual([
        [
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          'Canada total x2',
          '<',
          'USA x4',
          '<',
          '<',
          '<',
          '·',
          '·',
        ],
        [
          '·',
          '·',
          '·',
          '·',
          '·',
          '·',
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
        ],
        [
          'Group',
          'salary',
          'age',
          'salary',
          'age',
          'salary total',
          'age total',
          'salary',
          'age',
          'salary',
          'age',
          'salary total',
          'age total',
        ],
      ]);
      expect(r.paths[1]).toBe('2020 / salary');
    });

    it("an '' key with 2 reducers: the groups under it become top-level groups", () => {
      const layout = pivotLayout({
        keys: [[null], [null, 2020], ['USA'], ['USA', 2020]],
        reducers: { salary: reducer('salary'), age: reducer('age') },
        total: 'end',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        [
          '·',
          '2020 x2',
          '<',
          'null total x2',
          '<',
          'USA x2',
          '<',
          'USA total x2',
          '<',
        ],
        ['·', '·', '·', '·', '·', '2020 x2', '<', '·', '·'],
        [
          'Group',
          'salary',
          'age',
          'salary total',
          'age total',
          'salary',
          'age',
          'salary total',
          'age total',
        ],
      ]);
    });

    it("an '' key with 1 reducer: its columns are ungrouped", () => {
      const layout = pivotLayout({
        keys: [[null], [null, 2020], ['USA'], ['USA', 2020]],
        reducers: { salary: reducer('salary') },
        total: 'end',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows)).toEqual([
        ['·', '·', '·', 'USA', '·'],
        ['Group', '2020', 'null total', '2020', 'USA total'],
      ]);
    });

    it('a grand total column with an inherited, unknown columnGroup is ungrouped', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary'), age: reducer('age') },
        total: false,
        grand: 'end',
      });
      layout.cols
        .filter((col) => col.id.startsWith('total:'))
        .forEach((col) => (col.columnGroup = 'userGroup'));
      const r = runPivot(layout);
      const last = r.headerRows.map((row) => row[row.length - 1]);
      expect(last).toStrictEqual([
        { value: null, filler: true },
        { value: null, filler: true },
        { value: 'age total' },
      ]);
    });

    it('a JSX header from pivotBy.columnGroup falls back to the generated text, with no warning', () => {
      const layout = pivotLayout({
        keys: K2,
        pivotBy: [
          {
            field: 'country',
            columnGroup: { header: React.createElement('b') },
          },
          { field: 'year', columnGroup: () => ({ header: () => 'never' }) },
        ],
        reducers: { salary: reducer('salary'), age: reducer('age') },
        total: 'end',
      });
      const r = runPivot(layout);
      expect(picture(r.headerRows).slice(0, 2)).toEqual([
        [
          '·',
          'Canada x4',
          '<',
          '<',
          '<',
          'Canada total x2',
          '<',
          'USA x4',
          '<',
          '<',
          '<',
          'USA total x2',
          '<',
        ],
        [
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
          '2020 x2',
          '<',
          '2021 x2',
          '<',
          '·',
          '·',
        ],
      ]);
      expect(fallbackWarnings(r)).toEqual([]);
    });

    it('a JSX header from pivotColumn falls back to the generated text before name, with no warning', () => {
      const pivotColumn = { header: React.createElement('b') };
      const twoReducers = pivotLayout({
        keys: K2,
        reducers: {
          salary: reducer('salary', undefined, { pivotColumn }),
          age: reducer('age', 'Age sum', { pivotColumn }),
        },
        total: 'end',
        grand: 'end',
        columnExtra: { name: 'Inherited name' },
      });
      const r2 = runPivot(twoReducers);
      expect(r2.names).toEqual([
        'Group',
        'salary',
        'Age sum',
        'salary',
        'Age sum',
        'salary total',
        'Age sum total',
        'salary',
        'Age sum',
        'salary',
        'Age sum',
        'salary total',
        'Age sum total',
        'salary total',
        'Age sum total',
      ]);
      expect(fallbackWarnings(r2)).toEqual([]);

      const oneReducer = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary', 'Salary', { pivotColumn }) },
        total: 'end',
        grand: 'end',
        columnExtra: { name: 'Inherited name' },
      });
      const r1 = runPivot(oneReducer);
      expect(r1.names).toEqual([
        'Group',
        '2020',
        '2021',
        'Canada total',
        '2020',
        '2021',
        'USA total',
        'Salary total',
      ]);
      expect(fallbackWarnings(r1)).toEqual([]);
    });

    it('labels.rowLabels on the group column', () => {
      const layout = pivotLayout({
        keys: K2,
        reducers: { salary: reducer('salary') },
      });
      const r = runPivot(layout, { labels: { rowLabels: 'Row Labels' } });
      expect(r.names[0]).toBe('Row Labels');
      expect(r.csvHeader[0]).toBe('Row Labels');
    });
  });

  describe('same cells as the grid', () => {
    const cases: [string, ColSpec[], Groups, Vis?][] = [
      ['example 1', EX1_COLS, EX1_GROUPS],
      ['example 1, street hidden', EX1_COLS, EX1_GROUPS, { street: false }],
      ['example 1, address hidden', EX1_COLS, EX1_GROUPS, { address: false }],
      [
        'example 1, street columns not visible',
        [EX1_COLS[0], EX1_COLS[3], EX1_COLS[4]],
        EX1_GROUPS,
      ],
      [
        'example 2',
        [
          c('id', undefined, { pinned: 'start' }),
          c('email', 'contact', { pinned: 'start' }),
          c('phone', 'contact'),
          c('age'),
          c('mobile', 'contact'),
        ],
        { contact: { header: 'Contact' } },
      ],
      [
        'a group split twice',
        [
          c('streetNo', 'street'),
          c('x'),
          c('streetName', 'street'),
          c('city', 'address'),
          c('streetAlt', 'street'),
          c('y', 'contact'),
          c('zip', 'address'),
        ],
        { address: {}, street: { columnGroup: 'address' }, contact: {} },
      ],
      [
        'split at both boundaries',
        [
          c('a', 'street', { pinned: 'start' }),
          c('b', 'street'),
          c('c', 'address'),
          c('d', 'street'),
          c('e', 'street', { pinned: 'end' }),
        ],
        { address: {}, street: { columnGroup: 'address' } },
      ],
      [
        'a hidden child after a direct column of its visible parent',
        [
          c('city', 'address'),
          c('streetName', 'street'),
          c('streetNo', 'street'),
          c('zip', 'address'),
        ],
        { address: {}, street: { columnGroup: 'address' } },
        { street: false },
      ],
      [
        'two hidden children next to each other under one visible parent',
        [c('a', 'h1'), c('b', 'h2'), c('c', 'p')],
        { p: {}, h1: { columnGroup: 'p' }, h2: { columnGroup: 'p' } },
        { h1: false, h2: false },
      ],
      [
        'a hidden parent: two children split only by it stay separate',
        [c('a', 'c1'), c('b', 'c2'), c('c', 'c1')],
        { p: {}, c1: { columnGroup: 'p' }, c2: { columnGroup: 'p' } },
        { p: false },
      ],
      [
        'unknown ids',
        [c('a', 'nope'), c('b', 'orphan'), c('c', 'deep')],
        {
          orphan: { columnGroup: 'missing' },
          top: {},
          deep: { columnGroup: 'top' },
        },
      ],
    ];

    it.each(
      cases.map(
        ([title, specs, groups, vis]) =>
          [title, specs, groups, vis ?? {}] as const,
      ),
    )('%s', (_title, specs, groups, vis) => {
      const result = expectSameCellsAsGrid(specs, groups, vis);
      expect(result.detail).toBeUndefined();
    });

    it('the column-groups test page: the group cells the header shows', () => {
      const specs = [
        c('id', undefined, { pinned: 'start' }),
        c('streetNo', 'street', { pinned: 'start' }),
        c('city', 'location'),
        c('streetName', 'street'),
        c('firstName'),
        c('country', 'location'),
        c('region', 'location'),
        c('email', 'contact info'),
        c('phone', 'contact info'),
      ];
      const groups: Groups = {
        'contact info': { header: 'Contact info' },
        street: { header: 'street', columnGroup: 'address' },
        location: { header: 'location', columnGroup: 'address' },
        address: { header: 'Address' },
      };
      expect(expectSameCellsAsGrid(specs, groups).detail).toBeUndefined();
      const r = run(specs, { groups });
      const ids = r.calls
        .filter((call) => call.kind === 'group')
        .map((call) => call.params.columnGroup!.uniqueGroupId.join(','));
      expect(ids).toEqual(
        expect.arrayContaining(['address,streetNo', 'address,city,streetName']),
      );
      expect(r.frozenColumns).toBe(2);
    });

    const pivotCases: [string, Parameters<typeof pivotLayout>[0], Vis?][] = [
      [
        '2 x 2, totals and grand totals at the end',
        {
          keys: K2,
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
          grand: 'end',
        },
      ],
      [
        '2 x 1, totals at the end',
        { keys: K2, reducers: { s: reducer('s') }, total: 'end' },
      ],
      [
        '2 x 3, at the start',
        {
          keys: K2,
          reducers: { s: reducer('s'), a: reducer('a'), n: reducer('n') },
          total: 'start',
          grand: 'start',
        },
      ],
      [
        '3 x 2',
        {
          keys: K3,
          fields: 3,
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
          grand: 'end',
        },
      ],
      [
        '3 x 1',
        { keys: K3, fields: 3, reducers: { s: reducer('s') }, total: 'end' },
      ],
      [
        '2 x 2, hidden Canada and total:USA',
        {
          keys: K2,
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
          grand: 'end',
        },
        { Canada: false, 'total:USA': false },
      ],
      [
        '2 x 2, hidden Canada/2020',
        {
          keys: K2,
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
        },
        { 'Canada/2020': false },
      ],
      [
        '1 x 2',
        {
          keys: [['Canada'], ['USA']],
          fields: 1,
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
          grand: 'end',
        },
      ],
      [
        '1 x 1',
        {
          keys: [['Canada'], ['USA']],
          fields: 1,
          reducers: { s: reducer('s') },
        },
      ],
      [
        "'' key, 2 x 2",
        {
          keys: [[null], [null, 2020], ['USA'], ['USA', 2020]],
          reducers: { s: reducer('s'), a: reducer('a') },
          total: 'end',
        },
      ],
      [
        "'' key, 2 x 1",
        {
          keys: [[null], [null, 2020], ['USA'], ['USA', 2020]],
          reducers: { s: reducer('s') },
          total: 'end',
        },
      ],
      ['no reducers', { keys: K2, reducers: {}, total: 'end', grand: 'end' }],
      [
        '2 x 1, totals off',
        { keys: K2, reducers: { s: reducer('s') }, total: false },
      ],
      [
        '1 reducer, separate column',
        {
          keys: K2,
          reducers: { s: reducer('s') },
          total: 'end',
          showSeparate: true,
        },
      ],
    ];

    it.each(
      pivotCases.map(
        ([title, options, vis]) => [title, options, vis ?? {}] as const,
      ),
    )('pivot: %s', (_title, options, vis) => {
      const layout = pivotLayout(options);
      const result = expectSameCellsAsGrid(layout.cols, layout.groups, vis);
      expect(result.detail).toBeUndefined();
    });

    it('seeded random configs', () => {
      let seed = 20261202;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const pick = <V>(list: V[]) => list[Math.floor(rnd() * list.length)];

      const failures: string[] = [];
      const RUNS = 3000;
      let withGroupRows = 0;
      for (let n = 0; n < RUNS; n++) {
        const groupCount = 1 + Math.floor(rnd() * 7);
        const groups: Groups = {};
        const ids: string[] = [];
        for (let i = 0; i < groupCount; i++) {
          const id = `g${i}`;
          // parents are earlier groups only, so the grid's code terminates;
          // now and then a parent id the map doesn't have
          const r = rnd();
          groups[id] = {
            columnGroup:
              r < 0.05
                ? 'missing'
                : ids.length && r < 0.7
                ? pick(ids)
                : undefined,
          };
          ids.push(id);
        }
        const vis: Vis = {};
        ids.forEach((id) => {
          const r = rnd();
          if (r < 0.25) vis[id] = false;
          else if (r < 0.3) vis[id] = true;
        });
        const colCount = 1 + Math.floor(rnd() * 9);
        const starts = Math.floor(rnd() * 3);
        const ends = Math.floor(rnd() * 3);
        const specs: ColSpec[] = [];
        for (let i = 0; i < colCount; i++) {
          const r = rnd();
          specs.push(
            c(`c${i}`, r < 0.03 ? 'nope' : r < 0.8 ? pick(ids) : undefined, {
              pinned:
                i < starts ? 'start' : i >= colCount - ends ? 'end' : false,
              width: 10 + Math.floor(rnd() * 200),
            }),
          );
        }
        const result = expectSameCellsAsGrid(specs, groups, vis);
        if (run(specs, { groups, vis }).headerRows.length > 1) {
          withGroupRows++;
        }
        if (!result.same && failures.length < 3) {
          failures.push(
            `${result.detail} for ${JSON.stringify({ specs, groups, vis })}`,
          );
        }
      }
      expect(failures).toEqual([]);
      // the configs exercise group rows, not just flat headers
      expect(withGroupRows).toBeGreaterThan(RUNS / 2);
    });
  });
});

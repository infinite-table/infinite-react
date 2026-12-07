import type { ExportHeaderCell } from '../../components/InfiniteTable/export/types';
import {
  columnIndex,
  columnName,
  findIntersection,
  layoutHeader,
  parseRangeRef,
  ROLE_BOTTOM,
  ROLE_COVERED,
  ROLE_FULL,
  ROLE_HEADER,
  ROLE_MIDDLE,
  ROLE_TOP,
  validateSheetInput,
} from './header';
import type { XlsxSheet } from './types';

const F = { value: null, filler: true as const };
const cell = (value: string, extra: object = {}) => ({ value, ...extra });

function sheet(
  headerRows: ExportHeaderCell[][],
  merges?: string[],
  columns = 5,
): XlsxSheet {
  return {
    name: 'S',
    columns: Array.from({ length: columns }, (_, i) => ({ id: 'c' + i })),
    headerRows,
    rows: [],
    merges,
    validate: true,
  };
}

function expect008(input: XlsxSheet, message: RegExp) {
  let error: any;
  try {
    validateSheetInput(input, 'S');
  } catch (e) {
    error = e;
  }
  expect(error).toBeDefined();
  expect(error.name).toBe('InfiniteTableExportError');
  expect(error.code).toBe('EXPORT008');
  expect(error.message).toMatch(message);
  expect(error.message).toMatch(
    /https:\/\/infinite-table\.com\/docs\/reference\/error-codes#EXPORT008$/,
  );
}

describe('cell references', () => {
  test('column names', () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702, 16383].map(columnName)).toEqual([
      'A',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
      'XFD',
    ]);
    expect(columnIndex('XFD')).toBe(16383);
  });

  test('ranges', () => {
    expect(parseRangeRef('B2:D3')).toEqual({ r1: 1, c1: 1, r2: 2, c2: 3 });
    expect(parseRangeRef('A1:XFD1048576')).toEqual({
      r1: 0,
      c1: 0,
      r2: 1048575,
      c2: 16383,
    });
    expect(parseRangeRef('C1:A1')).toBe(null);
    expect(parseRangeRef('A2:A1')).toBe(null);
    expect(parseRangeRef('A1:XFE1')).toBe(null);
    expect(parseRangeRef('A1:A1048577')).toBe(null);
    expect(parseRangeRef('a1:b2')).toBe(null);
    expect(parseRangeRef('A0:B2')).toBe(null);
    expect(parseRangeRef('A1')).toBe(null);
  });
});

describe('range intersection', () => {
  const r = (ref: string) => parseRangeRef(ref)!;
  test('finds overlaps without listing cells', () => {
    expect(findIntersection([r('A1:B2'), r('C1:D2'), r('A3:D3')])).toBe(null);
    expect(findIntersection([r('A1:B2'), r('B2:C3')])).toEqual([0, 1]);
    expect(
      findIntersection([r('A1:XFD1048576'), r('Z500000:Z500001')]),
    ).toEqual([0, 1]);
    expect(findIntersection([r('A1:A1048576'), r('B1:XFD1048576')])).toBe(null);
    // a tall range met further down by a later one
    expect(findIntersection([r('C1:C100'), r('A2:B2'), r('A50:D50')])).toEqual([
      0, 2,
    ]);
    // ranges that ended above don't count
    expect(findIntersection([r('A1:D1'), r('A2:D2'), r('B3:B9')])).toBe(null);
  });

  test('matches a brute-force check on random ranges', () => {
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return seed % n;
    };
    for (let round = 0; round < 300; round++) {
      const ranges = Array.from({ length: 2 + random(6) }, () => {
        const r1 = random(10);
        const c1 = random(10);
        return { r1, c1, r2: r1 + random(4), c2: c1 + random(4) };
      });
      let brute = false;
      for (let i = 0; i < ranges.length; i++) {
        for (let j = i + 1; j < ranges.length; j++) {
          const a = ranges[i];
          const b = ranges[j];
          if (a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2) {
            brute = true;
          }
        }
      }
      expect(findIntersection(ranges) !== null).toBe(brute);
    }
  });
});

describe('header layout', () => {
  test('groups of uneven depth: boxes, spans and covered cells', () => {
    const rows: ExportHeaderCell[][] = [
      [F, cell('Address', { colSpan: 3 }), null, null, cell('Contact')],
      [F, cell('Street', { colSpan: 2 }), null, F, F],
      [
        cell('id'),
        cell('streetName'),
        cell('streetNo'),
        cell('city'),
        cell('email'),
      ],
    ];
    const layout = layoutHeader(rows, 5);
    expect(Array.from(layout.roles)).toEqual([
      ROLE_TOP,
      ROLE_FULL,
      ROLE_COVERED,
      ROLE_COVERED,
      ROLE_FULL,
      ROLE_MIDDLE,
      ROLE_FULL,
      ROLE_COVERED,
      ROLE_TOP,
      ROLE_TOP,
      ROLE_BOTTOM,
      ROLE_FULL,
      ROLE_FULL,
      ROLE_BOTTOM,
      ROLE_BOTTOM,
    ]);
    expect(layout.spans).toEqual([
      { r1: 0, c1: 1, r2: 0, c2: 3 },
      { r1: 1, c1: 1, r2: 1, c2: 2 },
    ]);
  });

  test('one header row: no boxes', () => {
    const layout = layoutHeader([[cell('a'), cell('b')]], 2);
    expect(Array.from(layout.roles)).toEqual([ROLE_HEADER, ROLE_HEADER]);
  });

  test('a rowSpan covers the cells below', () => {
    const layout = layoutHeader(
      [
        [cell('a', { rowSpan: 2 }), cell('g')],
        [null, cell('b')],
      ],
      2,
    );
    expect(Array.from(layout.roles)).toEqual([
      ROLE_FULL,
      ROLE_FULL,
      ROLE_COVERED,
      ROLE_FULL,
    ]);
    expect(layout.spans).toEqual([{ r1: 0, c1: 0, r2: 1, c2: 0 }]);
  });
});

describe('EXPORT008', () => {
  const leaf = [cell('a'), cell('b'), cell('c'), cell('d'), cell('e')];
  test('valid input passes', () => {
    expect(() =>
      validateSheetInput(
        sheet(
          [
            [F, cell('G', { colSpan: 3 }), null, null, cell('H')],
            [F, cell('S', { colSpan: 2 }), null, F, F],
            leaf,
          ],
          ['A10:B10', 'C10:C12', 'B2:B2'].slice(0, 2),
        ),
        'S',
      ),
    ).not.toThrow();
    // an uncovered null is an empty header cell
    expect(() =>
      validateSheetInput(sheet([[null, null, null, null, null], leaf]), 'S'),
    ).not.toThrow();
  });

  test('row length', () => {
    expect008(
      sheet([[cell('a')], leaf]),
      /header row 1 has 1 entries, but the sheet has 5 columns/,
    );
  });
  test('spans that are not whole numbers of 1 or more', () => {
    expect008(
      sheet([[cell('a', { colSpan: 0 }), null, null, null, null], leaf]),
      /colSpan 0/,
    );
    expect008(
      sheet([[cell('a', { colSpan: 1.5 }), null, null, null, null], leaf]),
      /colSpan 1.5/,
    );
    expect008(
      sheet([[cell('a', { rowSpan: -1 }), null, null, null, null], leaf]),
      /rowSpan -1/,
    );
    expect008(
      sheet([
        [cell('a', { colSpan: '2' as any }), null, null, null, null],
        leaf,
      ]),
      /colSpan 2, not a whole/,
    );
  });
  test('spans past the edge', () => {
    expect008(
      sheet([[null, null, null, cell('a', { colSpan: 3 }), null], leaf]),
      /past the last column/,
    );
    expect008(
      sheet([[cell('a', { rowSpan: 3 }), null, null, null, null], leaf]),
      /past the last header row/,
    );
  });
  test('a span over a non-null entry or another span', () => {
    expect008(
      sheet([[cell('a', { colSpan: 2 }), cell('b'), null, null, null], leaf]),
      /covers header row 1, column 2 \(B1\), which is not null/,
    );
    expect008(
      sheet([
        [null, cell('v', { rowSpan: 2 }), null, null, null],
        [cell('h', { colSpan: 3 }), null, null, null, null],
        leaf,
      ]),
      /cover the same cell|which is not null/,
    );
  });
  test('misplaced fillers', () => {
    expect008(
      sheet([[{ value: 'x', filler: true }, null, null, null, null], leaf]),
      /filler with a value/,
    );
    expect008(
      sheet([
        [{ value: null, filler: true, colSpan: 2 }, null, null, null, null],
        leaf,
      ]),
      /filler with a span/,
    );
    expect008(
      sheet([leaf.map((item, i) => (i === 0 ? F : item))]),
      /filler on the last header row/,
    );
    expect008(
      sheet([
        [null, F, null, null, null],
        [cell('w', { colSpan: 2 }), null, null, null, null],
        leaf,
      ]),
      /filler above an entry covered by a span/,
    );
  });
  test('bad merges entries', () => {
    expect008(sheet([leaf], ['C1:A1']), /'A1:C2'/);
    expect008(sheet([leaf], ['A2:A1']), /merges entry "A2:A1"/);
    expect008(sheet([leaf], ['A1:XFE2']), /XFE2/);
    expect008(sheet([leaf], ['A1:A1048577']), /A1048577/);
    expect008(sheet([leaf], ['a1:b2']), /a1:b2/);
    expect008(sheet([leaf], [12 as any]), /merges entry 12/);
  });
  test('merges that intersect each other or a header span', () => {
    expect008(
      sheet([leaf], ['A2:B3', 'B3:C4']),
      /'A2:B3' and the merges entry 'B3:C4' share cells/,
    );
    expect008(
      sheet(
        [
          [cell('g', { colSpan: 2 }), null, cell('h'), cell('i'), cell('j')],
          leaf,
        ],
        ['B1:B5'],
      ),
      /the header span A1:B1 and the merges entry 'B1:B5' share cells/,
    );
    // one huge range is checked without listing its cells
    const start = Date.now();
    expect008(
      sheet([leaf], ['A1:XFD1048576', 'XFD1048576:XFD1048576']),
      /share cells/,
    );
    expect(Date.now() - start).toBeLessThan(200);
    expect(() =>
      validateSheetInput(sheet([leaf], ['A2:XFD1048576']), 'S'),
    ).not.toThrow();
  });
});

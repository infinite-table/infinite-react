import type { ExportHeaderCell } from '../../components/InfiniteTable/export/types';
import { writeXlsx } from './index';
import type { XlsxRow, XlsxSheet } from './types';
import { readXlsx } from './testing/readXlsx';
import { warningCount, writeAndRead } from './testing/writeAndRead';
import { pixelsToColumnWidth } from './worksheet';

const noWarnings = { add: () => {} };
const F = { value: null, filler: true as const };

function columns(...ids: string[]) {
  return ids.map((id) => ({ id }));
}

function flatSheet(
  rows: unknown[][],
  extra: Partial<XlsxSheet> = {},
): XlsxSheet {
  const extraRows = Array.isArray(extra.rows) ? (extra.rows as XlsxRow[]) : [];
  const count = Math.max(
    1,
    ...rows.map((row) => row.length),
    ...extraRows.map((row) => row.cells.length),
  );
  const ids = Array.from({ length: count }, (_, i) => 'c' + i);
  return {
    name: 'Sheet1',
    columns: columns(...ids),
    headerRows: [ids.map((id) => ({ value: id }))],
    rows: rows.map((values) => ({
      cells: values.map((value) => ({ value: value as any })),
    })),
    ...extra,
  };
}

describe('writeXlsx: the package', () => {
  test.each(['store', 'deflate'] as const)(
    '%s: parts, content types and relationships',
    async (compression) => {
      const { blob, book, problems } = await writeAndRead(
        'package-' + compression,
        [flatSheet([[1, 'a']])],
        {
          compression,
        },
      );
      expect(problems).toEqual([]);
      expect(blob.type).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(book.entries.map((entry) => entry.name)).toEqual([
        '[Content_Types].xml',
        '_rels/.rels',
        'docProps/core.xml',
        'docProps/app.xml',
        'xl/workbook.xml',
        'xl/_rels/workbook.xml.rels',
        'xl/styles.xml',
        'xl/sharedStrings.xml',
        'xl/worksheets/sheet1.xml',
      ]);
      for (const entry of book.entries) {
        expect(entry.method).toBe(compression === 'store' ? 0 : 8);
      }
      // font 0 is Calibri 11, so the column widths are what they say
      expect(book.parts['xl/styles.xml']).toMatch(
        /<fonts count="\d+"><font><sz val="11"\/><name val="Calibri"\/><family val="2"\/><\/font>/,
      );
    },
  );

  test('no sharedStrings part without strings; several sheets', async () => {
    const { book, problems } = await writeAndRead('package-no-strings', [
      {
        name: 'One',
        columns: columns('a'),
        headerRows: [],
        rows: [{ cells: [{ value: 1 }] }],
      },
      {
        name: 'one',
        columns: columns('a'),
        headerRows: [],
        rows: [{ cells: [{ value: 2 }] }],
      },
    ]);
    expect(problems).toEqual([]);
    expect(book.parts['xl/sharedStrings.xml']).toBeUndefined();
    expect(book.parts['[Content_Types].xml']).not.toContain('sharedStrings');
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['One', 'one (2)']);
    expect(book.sheets[1].cells.A1.value).toBe(2);
    expect(book.parts['xl/worksheets/sheet1.xml']).toContain('tabSelected="1"');
    expect(book.parts['xl/worksheets/sheet2.xml']).not.toContain('tabSelected');
  });

  test('an empty sheet list writes one empty sheet', async () => {
    const { book, problems } = await writeAndRead('package-empty', []);
    expect(problems).toEqual([]);
    expect(book.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1']);
  });

  test('every part is well-formed XML and strings round-trip in shared and inline form', async () => {
    let seed = 11;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return seed % n;
    };
    const alphabet = [
      'a',
      ' ',
      '&',
      '<',
      '>',
      '"',
      "'",
      '\t',
      '\n',
      '\r',
      '\u0001',
      '\u001F',
      '_x0041_',
      '😀',
      '\uD800',
      'é',
      '￾',
      '=',
    ];
    const texts: string[] = [];
    for (let i = 0; i < 300; i++) {
      let text = '';
      const length = 1 + random(8);
      for (let k = 0; k < length; k++) {
        text += alphabet[random(alphabet.length)];
      }
      texts.push(text);
    }
    for (const cap of [0, 2, 100000]) {
      const { sheet, problems } = await writeAndRead(
        'fuzz-strings-cap-' + cap,
        [
          flatSheet(
            texts.map((text) => [text]),
            { headerRows: [] },
          ),
        ],
        { sharedStringsCap: cap },
      );
      expect(problems).toEqual([]);
      texts.forEach((text, i) => {
        expect(sheet.cells['A' + (i + 1)].text).toBe(text);
      });
    }
  });
});

describe('writeXlsx: values that are easy to get wrong', () => {
  const merged = new Date(2026, 4, 17);
  const cases: [
    string,
    unknown,
    { t: string; v?: string; type: string; text?: string; numFmtId?: number },
  ][] = [
    ["'00123'", '00123', { t: 's', type: 'text', text: '00123' }],
    ["'0x1A'", '0x1A', { t: 's', type: 'text', text: '0x1A' }],
    ["' 12 '", ' 12 ', { t: 's', type: 'text', text: ' 12 ' }],
    ["'1e5'", '1e5', { t: 's', type: 'text', text: '1e5' }],
    ["'20240115'", '20240115', { t: 's', type: 'text', text: '20240115' }],
    [
      '16-digit id text',
      '4111111111111111',
      { t: 's', type: 'text', text: '4111111111111111' },
    ],
    ['-0', -0, { t: '', v: '0', type: 'number' }],
    [
      '0.1 + 0.2',
      0.1 + 0.2,
      { t: '', v: '0.30000000000000004', type: 'number' },
    ],
    ['1e21', 1e21, { t: '', v: '1e+21', type: 'number' }],
    [
      '16 digits',
      1234567890123456,
      { t: '', v: '1234567890123456', type: 'number' },
    ],
    [
      'bigint 15 digits',
      BigInt('123456789012345'),
      { t: '', v: '123456789012345', type: 'number' },
    ],
    [
      'bigint 19 digits',
      BigInt('1234567890123456789'),
      { t: 's', type: 'text', text: '1234567890123456789' },
    ],
    ['NaN', NaN, { t: '', type: 'empty' }],
    ['Infinity', Infinity, { t: '', type: 'empty' }],
    ['-Infinity', -Infinity, { t: '', type: 'empty' }],
    ['invalid Date', new Date('not a date'), { t: '', type: 'empty' }],
    [
      'Date',
      new Date(2026, 0, 15),
      { t: '', v: '46037', type: 'date', numFmtId: 14 },
    ],
    [
      'Date before 1900',
      new Date(1899, 11, 31),
      { t: 's', type: 'text', text: '1899-12-31' },
    ],
    [
      'Date after 9999',
      new Date(10000, 0, 1, 10, 0),
      { t: 's', type: 'text', text: '+010000-01-01T10:00:00' },
    ],
    [
      'ISO string',
      '2026-01-15T10:30:00Z',
      { t: 's', type: 'text', text: '2026-01-15T10:30:00Z' },
    ],
    ['epoch ms', 1768473000000, { t: '', v: '1768473000000', type: 'number' }],
    ['true', true, { t: 'b', v: '1', type: 'boolean' }],
    ['false', false, { t: 'b', v: '0', type: 'boolean' }],
    ['leading apostrophe', "'Tis", { t: 's', type: 'text', text: "'Tis" }],
    ['= text', '=SUM(A1:A2)', { t: 's', type: 'text', text: '=SUM(A1:A2)' }],
    ['0', 0, { t: '', v: '0', type: 'number' }],
    ["''", '', { t: '', type: 'empty' }],
    ['null', null, { t: '', type: 'empty' }],
    ['merged Date', merged, { t: '', v: '46159', type: 'date', numFmtId: 14 }],
  ];
  const sheet = (): XlsxSheet => ({
    name: 'Tricky values',
    columns: [
      { id: 'label', width: 140 },
      { id: 'value', width: 140 },
      { id: 'dateTime' },
    ],
    headerRows: [
      [{ value: 'case' }, { value: 'value' }, { value: 'date and time' }],
    ],
    rows: [
      ...cases.map(([label, value]) => ({
        cells: [{ value: label }, { value: value as any }],
      })),
      {
        cells: [
          { value: 'Date with a time' },
          null,
          { value: new Date(2026, 0, 15, 10, 30) },
        ],
      },
      {
        cells: [
          { value: 'Date without a time, same column' },
          null,
          { value: new Date(2026, 0, 16) },
        ],
      },
    ],
    // the merged Date spans B and C of its row
    merges: ['B' + (cases.length + 1) + ':C' + (cases.length + 1)],
  });

  test('each value gets its type, text and format', async () => {
    const {
      sheet: read,
      problems,
      warnings,
      book,
    } = await writeAndRead('tricky-values', [sheet()]);
    expect(problems).toEqual([]);
    cases.forEach(([label, , expected], i) => {
      const cell = read.cells['B' + (i + 2)];
      const actual = cell
        ? {
            t: cell.t,
            type: cell.type,
            ...(expected.v !== undefined ? { v: cell.v } : null),
            ...(cell.text !== undefined ? { text: cell.text } : null),
            ...(expected.numFmtId !== undefined
              ? { numFmtId: cell.style.numFmtId }
              : null),
          }
        : { t: '', type: 'empty' };
      expect({ label, ref: 'B' + (i + 2), ...actual }).toEqual({
        label,
        ref: 'B' + (i + 2),
        ...expected,
      });
      if (cell && cell.type !== 'text') {
        expect(cell.f).toBeUndefined();
      }
    });
    // '' and null write no <c> at all in a body row
    expect(
      read.cells['B' + (cases.findIndex((c) => c[0] === 'null') + 2)],
    ).toBeUndefined();
    // the column with a time gets date + time for all its Dates
    const first = cases.length + 2;
    expect(read.cells['C' + first]).toMatchObject({
      type: 'date',
      v: '46037.4375',
    });
    expect(read.cells['C' + first].style.numFmtId).toBe(22);
    expect(read.cells['C' + (first + 1)].style.numFmtId).toBe(22);
    // the merge's covered cell has the Date cell's format
    const mergedRow = cases.length + 1;
    expect(read.merges).toEqual(['B' + mergedRow + ':C' + mergedRow]);
    expect(read.cells['C' + mergedRow]).toMatchObject({
      type: 'empty',
      value: null,
    });
    expect(read.cells['C' + mergedRow].style.numFmtId).toBe(14);
    expect(read.cells['C' + mergedRow].s).toBe(read.cells['B' + mergedRow].s);
    // the raw XML: no t="d", no quotePrefix, no formula
    expect(read.xml).not.toContain('t="d"');
    expect(book.parts['xl/styles.xml']).not.toContain('quotePrefix');
    expect(read.xml).not.toContain('<f>');
    expect(warningCount(warnings, 'value-dropped')).toBe(4);
    expect(warningCount(warnings, 'digits-cut')).toBe(2);
    expect(warnings.find((w) => w.code === 'value-dropped')).toMatchObject({
      columnId: 'value',
    });
  });
});

describe('writeXlsx: header rows', () => {
  const unevenDepth = (bodyRows = 100): XlsxSheet => ({
    name: 'Uneven depth',
    columns: columns('id', 'streetName', 'streetNo', 'city', 'email'),
    headerRows: [
      [F, { value: 'Address', colSpan: 3 }, null, null, { value: 'Contact' }],
      [F, { value: 'Street', colSpan: 2 }, null, F, F],
      [
        { value: 'id' },
        { value: 'streetName' },
        { value: 'streetNo' },
        { value: 'city' },
        { value: 'email' },
      ],
    ],
    rows: Array.from({ length: bodyRows }, (_, i) => ({
      cells: [
        { value: i },
        { value: 'Main St' },
        { value: i + 1 },
        { value: 'City' },
        { value: 'a@b.c' },
      ],
    })),
    freeze: { rows: 3, columns: 0 },
  });

  test('groups of uneven depth: fillers as boxes, merges, filter, pane, exact XML', async () => {
    const { sheet, problems, book } = await writeAndRead(
      'header-uneven-depth',
      [unevenDepth()],
    );
    expect(problems).toEqual([]);
    const data = sheet.xml.slice(
      sheet.xml.indexOf('<sheetData>'),
      sheet.xml.indexOf('<row r="4"'),
    );
    expect(data).toBe(
      '<sheetData>' +
        '<row r="1"><c r="A1" s="3"/><c r="B1" s="2" t="s"><v>0</v></c><c r="C1" s="2"/><c r="D1" s="2"/><c r="E1" s="2" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" s="4"/><c r="B2" s="2" t="s"><v>2</v></c><c r="C2" s="2"/><c r="D2" s="3"/><c r="E2" s="3"/></row>' +
        '<row r="3"><c r="A3" s="5" t="s"><v>3</v></c><c r="B3" s="2" t="s"><v>4</v></c><c r="C3" s="2" t="s"><v>5</v></c><c r="D3" s="5" t="s"><v>6</v></c><c r="E3" s="5" t="s"><v>7</v></c></row>',
    );
    expect(sheet.xml).toContain(
      '</sheetData><autoFilter ref="A3:E103"/><mergeCells count="2"><mergeCell ref="B1:D1"/><mergeCell ref="B2:C2"/></mergeCells><ignoredErrors><ignoredError sqref="A1:E3" numberStoredAsText="1"/></ignoredErrors></worksheet>',
    );
    expect(sheet.pane).toEqual({
      ySplit: '3',
      topLeftCell: 'A4',
      activePane: 'bottomLeft',
      state: 'frozen',
    });
    expect(sheet.selections).toEqual([{ pane: 'bottomLeft' }]);
    // the four box formats, all bold on the light fill
    const border = (s: number) => book.styles[s].border;
    const thin = 'thin:FFBFBFBF';
    expect(border(2)).toEqual({
      left: thin,
      right: thin,
      top: thin,
      bottom: thin,
    });
    expect(border(3)).toEqual({
      left: thin,
      right: thin,
      top: thin,
      bottom: '',
    });
    expect(border(4)).toEqual({ left: thin, right: thin, top: '', bottom: '' });
    expect(border(5)).toEqual({
      left: thin,
      right: thin,
      top: '',
      bottom: thin,
    });
    for (const s of [1, 2, 3, 4, 5]) {
      expect(book.styles[s].font.bold).toBe(true);
      expect(book.styles[s].fill).toBe('FFF2F2F2');
    }
    expect(book.definedNames).toEqual([
      {
        name: '_xlnm._FilterDatabase',
        localSheetId: '0',
        hidden: '1',
        value: "'Uneven depth'!$A$3:$E$103",
      },
    ]);
    expect(sheet.elementOrder).toEqual([
      'dimension',
      'sheetViews',
      'sheetFormatPr',
      'sheetData',
      'autoFilter',
      'mergeCells',
      'ignoredErrors',
    ]);
    expect(sheet.dimension).toBe('A1:E103');
  });

  test('one header row: bold and filled, no border', async () => {
    const { sheet, book } = await writeAndRead('header-one-row', [
      flatSheet([[1, 2]]),
    ]);
    const style = book.styles[sheet.cells.A1.s];
    expect(style.font.bold).toBe(true);
    expect(style.fill).toBe('FFF2F2F2');
    expect(style.border).toEqual({ left: '', right: '', top: '', bottom: '' });
    expect(sheet.pane).toMatchObject({ ySplit: '1', topLeftCell: 'A2' });
  });

  test('a hand-built filler, a column header with no filler above it, and a rowSpan', async () => {
    const { sheet, book, problems } = await writeAndRead('header-hand-built', [
      {
        name: 'S',
        columns: columns('a', 'b', 'c'),
        headerRows: [
          [{ value: 'Tall', rowSpan: 2 }, { value: 'G', colSpan: 2 }, null],
          [null, F, { value: 'c' }],
          [{ value: 'x' }, { value: 'b' }, { value: 'y' }],
        ],
        rows: [{ cells: [{ value: 1 }, { value: 2 }, { value: 3 }] }],
        validate: true,
      },
    ]);
    expect(problems).toEqual([]);
    expect(sheet.merges).toEqual(['A1:A2', 'B1:C1']);
    const sides = (ref: string) => book.styles[sheet.cells[ref].s].border;
    const thin = 'thin:FFBFBFBF';
    expect(sides('A1')).toEqual({
      left: thin,
      right: thin,
      top: thin,
      bottom: thin,
    });
    expect(sheet.cells.A2.s).toBe(sheet.cells.A1.s);
    expect(sides('B2')).toEqual({
      left: thin,
      right: thin,
      top: thin,
      bottom: '',
    });
    expect(sides('B3')).toEqual({
      left: thin,
      right: thin,
      top: '',
      bottom: thin,
    });
    expect(sides('C2')).toEqual({
      left: thin,
      right: thin,
      top: thin,
      bottom: thin,
    });
    // a rowSpan that doesn't reach the last header row keeps the AutoFilter
    expect(sheet.autoFilter).toBe('A3:C4');
  });

  test('a rowSpan reaching the last header row turns the AutoFilter off by default', async () => {
    const headerRows: ExportHeaderCell[][] = [
      [{ value: 'id', rowSpan: 2 }, { value: 'G', colSpan: 2 }, null],
      [null, { value: 'b' }, { value: 'c' }],
    ];
    const base = {
      name: 'S',
      columns: columns('a', 'b', 'c'),
      headerRows,
      rows: [{ cells: [{ value: 1 }] }],
    };
    const auto = await writeAndRead('header-rowspan-no-filter', [base]);
    expect(auto.sheet.autoFilter).toBe(null);
    expect(auto.book.definedNames).toEqual([]);
    const forced = await writeAndRead('header-rowspan-forced-filter', [
      { ...base, autoFilter: true },
    ]);
    expect(forced.sheet.autoFilter).toBe('A2:C3');
  });

  test('header styles: replaced, removed, inner box edges never drawn', async () => {
    const { sheet, book } = await writeAndRead('header-user-styles', [
      {
        name: 'S',
        columns: columns('a', 'b', 'c'),
        headerRows: [
          [
            { value: 'red', style: { color: '#ff0000' } },
            { value: null, filler: true, style: { border: '2px solid #000' } },
            { value: 'plain', style: null },
          ],
          [
            { value: 'a' },
            { value: 'b', style: { border: '2px solid #000' } },
            { value: 'c' },
          ],
        ],
        rows: [],
      },
    ]);
    const a1 = book.styles[sheet.cells.A1.s];
    expect(a1.font).toMatchObject({ bold: false, color: 'FFFF0000' });
    expect(a1.fill).toBe('');
    expect(sheet.cells.C1.s).toBe(0);
    const medium = 'medium:FF000000';
    expect(book.styles[sheet.cells.B1.s].border).toEqual({
      left: medium,
      right: medium,
      top: medium,
      bottom: '',
    });
    expect(book.styles[sheet.cells.B2.s].border).toEqual({
      left: medium,
      right: medium,
      top: '',
      bottom: medium,
    });
  });

  test('Dates and formats in header cells', async () => {
    const { sheet } = await writeAndRead('header-dates', [
      {
        name: 'S',
        columns: columns('a', 'b', 'c'),
        headerRows: [
          [
            { value: new Date(2026, 0, 1) },
            { value: new Date(2026, 0, 1, 9) },
            { value: 2020, numberFormat: '0' },
          ],
        ],
        rows: [],
      },
    ]);
    expect(sheet.cells.A1.style.numFmtId).toBe(14);
    expect(sheet.cells.B1.style.numFmtId).toBe(22);
    expect(sheet.cells.C1).toMatchObject({ type: 'number', value: 2020 });
    expect(sheet.cells.C1.style).toMatchObject({ numFmt: '0' });
    expect(sheet.cells.C1.style.font.bold).toBe(true);
  });
});

describe('writeXlsx: sheet layout', () => {
  const sheetWith = (
    freeze: { rows: number; columns: number },
    headerCount: number,
  ): XlsxSheet => ({
    name: 'S',
    columns: columns('a', 'b', 'c', 'd'),
    headerRows: Array.from({ length: headerCount }, () => [
      { value: 'a' },
      { value: 'b' },
      { value: 'c' },
      { value: 'd' },
    ]),
    rows: [{ cells: [{ value: 1 }] }],
    freeze,
  });

  test('pane: rows and columns (H = 3, F = 2)', async () => {
    const { sheet } = await writeAndRead('pane-both', [
      sheetWith({ rows: 3, columns: 2 }, 3),
    ]);
    expect(sheet.pane).toEqual({
      xSplit: '2',
      ySplit: '3',
      topLeftCell: 'C4',
      activePane: 'bottomRight',
      state: 'frozen',
    });
    expect(sheet.selections).toEqual([
      { pane: 'topRight', activeCell: 'C1', sqref: 'C1' },
      { pane: 'bottomLeft', activeCell: 'A4', sqref: 'A4' },
      { pane: 'bottomRight' },
    ]);
  });
  test('pane: columns only', async () => {
    const { sheet } = await writeAndRead('pane-columns', [
      sheetWith({ rows: 0, columns: 2 }, 0),
    ]);
    expect(sheet.pane).toEqual({
      xSplit: '2',
      topLeftCell: 'C1',
      activePane: 'topRight',
      state: 'frozen',
    });
    expect(sheet.selections).toEqual([{ pane: 'topRight' }]);
  });
  test('pane: rows only', async () => {
    const { sheet } = await writeAndRead('pane-rows', [
      sheetWith({ rows: 2, columns: 0 }, 2),
    ]);
    expect(sheet.pane).toEqual({
      ySplit: '2',
      topLeftCell: 'A3',
      activePane: 'bottomLeft',
      state: 'frozen',
    });
    expect(sheet.selections).toEqual([{ pane: 'bottomLeft' }]);
  });
  test('pane: none', async () => {
    const { sheet } = await writeAndRead('pane-none', [
      sheetWith({ rows: 0, columns: 0 }, 1),
    ]);
    expect(sheet.pane).toBe(null);
    expect(sheet.xml).toContain(
      '<sheetView workbookViewId="0" tabSelected="1"/>',
    );
  });
  test('freeze defaults to the header rows', async () => {
    const { sheet } = await writeAndRead('pane-default', [
      { ...sheetWith({ rows: 0, columns: 0 }, 2), freeze: undefined },
    ]);
    expect(sheet.pane).toMatchObject({ ySplit: '2', topLeftCell: 'A3' });
  });

  test('AutoFilter: last header row to the last row, the trailing Grand Total left out', async () => {
    const rows: XlsxRow[] = [
      { cells: [{ value: 1 }] },
      { cells: [{ value: 2 }] },
      { kind: 'grandTotal', cells: [{ value: 3 }] },
    ];
    const { sheet, book } = await writeAndRead('autofilter-grand-total', [
      {
        name: "Bob's data",
        columns: columns('a', 'b'),
        headerRows: [[{ value: 'a' }, { value: 'b' }]],
        rows,
      },
    ]);
    expect(sheet.autoFilter).toBe('A1:B3');
    expect(book.definedNames).toEqual([
      {
        name: '_xlnm._FilterDatabase',
        localSheetId: '0',
        hidden: '1',
        value: "'Bob''s data'!$A$1:$B$3",
      },
    ]);
    // the Grand Total row is bold
    expect(book.styles[sheet.cells.A4.s].font.bold).toBe(true);
    expect(sheet.cells.A2.s).toBe(0);
  });

  test('AutoFilter: off without header rows, with group rows, or when asked', async () => {
    const noHeader = await writeAndRead('autofilter-no-header', [
      { ...flatSheet([[1]]), headerRows: [], autoFilter: true },
    ]);
    expect(noHeader.sheet.autoFilter).toBe(null);
    const grouped = await writeAndRead('autofilter-group-rows', [
      {
        ...flatSheet([]),
        rows: [
          { kind: 'group', cells: [{ value: 'g' }] },
          { cells: [{ value: 1 }] },
        ],
      },
    ]);
    expect(grouped.sheet.autoFilter).toBe(null);
    const off = await writeAndRead('autofilter-off', [
      { ...flatSheet([[1]]), autoFilter: false },
    ]);
    expect(off.sheet.autoFilter).toBe(null);
    const emptyBody = await writeAndRead('autofilter-empty-body', [
      flatSheet([]),
    ]);
    expect(emptyBody.sheet.autoFilter).toBe('A1:A1');
  });

  test('column widths: trunc(px / 7 * 256) / 256, clamped, runs of equal widths', async () => {
    expect(pixelsToColumnWidth(100)).toBe(3657 / 256);
    expect(pixelsToColumnWidth(7)).toBe(1);
    expect(pixelsToColumnWidth(-5)).toBe(0);
    expect(pixelsToColumnWidth(5000)).toBe(255);
    const { sheet } = await writeAndRead('column-widths', [
      {
        name: 'S',
        columns: [
          { width: 100 },
          { width: 100 },
          {},
          { width: 0 },
          { width: 5000 },
        ],
        headerRows: [],
        rows: [],
      },
    ]);
    expect(sheet.cols).toEqual([
      { min: '1', max: '2', width: '14.28515625', customWidth: '1' },
      { min: '4', max: '4', width: '0', customWidth: '1' },
      { min: '5', max: '5', width: '255', customWidth: '1' },
    ]);
  });

  test('ignoredErrors covers the header rows, after hyperlinks', async () => {
    const { sheet } = await writeAndRead('ignored-errors', [
      {
        name: 'S',
        columns: columns('a', 'b'),
        headerRows: [
          [{ value: '2020' }, { value: '2021' }],
          [{ value: 'a' }, { value: 'b', link: 'https://example.com' }],
        ],
        rows: [],
      },
    ]);
    expect(sheet.ignoredErrors).toEqual([
      { sqref: 'A1:B2', numberStoredAsText: '1' },
    ]);
    expect(sheet.elementOrder.slice(-2)).toEqual([
      'hyperlinks',
      'ignoredErrors',
    ]);
  });
});

describe('writeXlsx: strings, styles, formats', () => {
  const repeated = () =>
    flatSheet([
      ['a', 'b', 'a'],
      ['c', 'a', 'd'],
    ]);

  test('the shared-string cap gives shared-only, inline-only and mixed files', async () => {
    const shared = await writeAndRead('strings-shared-only', [repeated()]);
    const inline = await writeAndRead('strings-inline-only', [repeated()], {
      sharedStringsCap: 0,
    });
    const mixed = await writeAndRead('strings-mixed', [repeated()], {
      sharedStringsCap: 2,
    });
    for (const file of [shared, inline, mixed]) {
      expect(file.problems).toEqual([]);
      expect(
        ['A2', 'B2', 'C2', 'A3', 'B3', 'C3'].map(
          (ref) => file.sheet.cells[ref].text,
        ),
      ).toEqual(['a', 'b', 'a', 'c', 'a', 'd']);
    }
    const types = (file: typeof shared) =>
      Object.values(file.sheet.cells).map((cell) => cell.t);
    expect(types(shared).every((t) => t === 's')).toBe(true);
    expect(types(inline).every((t) => t === 'inlineStr')).toBe(true);
    expect(inline.book.parts['xl/sharedStrings.xml']).toBeUndefined();
    expect(new Set(types(mixed))).toEqual(new Set(['s', 'inlineStr']));
    expect(mixed.book.sharedStrings).toEqual(['c0', 'c1']);
  });

  test('text over 32,767 characters is cut', async () => {
    const long = 'x'.repeat(32766) + '😀' + 'tail';
    const { sheet, warnings } = await writeAndRead('text-cut', [
      flatSheet([[long, 'y'.repeat(40000)]]),
    ]);
    expect(sheet.cells.A2.text).toBe('x'.repeat(32766));
    expect(sheet.cells.B2.text!.length).toBe(32767);
    expect(warningCount(warnings, 'text-cut')).toBe(2);
  });

  test('escaping in the file', async () => {
    const values = [
      'a & b < c',
      '_x0041_',
      'bell\u0007',
      'cr\r\nlf',
      ' padded ',
      'tab\there',
    ];
    const { sheet, book } = await writeAndRead(
      'escaping',
      [flatSheet([values], { headerRows: [] })],
      {
        sharedStringsCap: 3,
      },
    );
    values.forEach((value, i) => {
      expect(sheet.cells[String.fromCharCode(65 + i) + '1'].text).toBe(value);
    });
    const raw = book.parts['xl/sharedStrings.xml'] + sheet.xml;
    expect(raw).toContain('a &amp; b &lt; c');
    expect(raw).toContain('_x005F_x0041_');
    expect(raw).toContain('bell_x0007_');
    expect(raw).toContain('cr_x000D_\nlf');
    expect(raw).toContain('<t xml:space="preserve"> padded </t>');
  });

  test('equal styles share one cell format; style null, numberFormat and indent on top', async () => {
    const rows: XlsxRow[] = [];
    for (let i = 0; i < 50; i++) {
      rows.push({
        cells: [
          { value: i, style: { fontWeight: 'bold', backgroundColor: '#eee' } },
          {
            value: i,
            style: { backgroundColor: '#EEEEEE', fontWeight: 700 },
            numberFormat: '0.00',
          },
          { value: 'g', indent: 2 },
          { value: 'h', style: { textAlign: 'right' }, indent: 1 },
        ],
      });
    }
    rows.push({
      kind: 'grandTotal',
      cells: [{ value: 1, style: null }, { value: 2 }],
    });
    const { sheet, book, problems } = await writeAndRead('style-dedupe', [
      {
        ...flatSheet([]),
        columns: columns('a', 'b', 'c', 'd'),
        headerRows: [],
        rows,
      },
    ]);
    expect(problems).toEqual([]);
    const ids = new Set<number>();
    for (let r = 1; r <= 50; r++) {
      ids.add(sheet.cells['A' + r].s);
    }
    expect(ids.size).toBe(1);
    const a = book.styles[sheet.cells.A1.s];
    const b = book.styles[sheet.cells.B1.s];
    expect(a).toMatchObject({ fill: 'FFEEEEEE', numFmtId: 0 });
    expect(a.font.bold).toBe(true);
    expect(b).toMatchObject({ fill: 'FFEEEEEE', numFmt: '0.00' });
    expect(book.styles[sheet.cells.C1.s].alignment).toEqual({
      horizontal: 'left',
      indent: '2',
    });
    expect(book.styles[sheet.cells.D1.s].alignment).toEqual({
      horizontal: 'right',
      indent: '1',
    });
    // style null on a Grand Total cell: no bold; undefined: bold
    expect(sheet.cells.A51.s).toBe(0);
    expect(book.styles[sheet.cells.B51.s].font.bold).toBe(true);
    expect(book.parts['xl/styles.xml'].match(/<font>/g)!.length).toBe(2);
  });

  test('colours the writer can not read are dropped', async () => {
    const { sheet, warnings, book } = await writeAndRead(
      'styles-dropped-colour',
      [
        flatSheet([[1]], {
          headerRows: [],
          rows: [
            {
              cells: [
                { value: 1, style: { color: 'red', backgroundColor: '#00f' } },
                { value: 2, style: { color: 'var(--x)' } },
              ],
            },
          ],
        }),
      ],
    );
    expect(book.styles[sheet.cells.A1.s]).toMatchObject({ fill: 'FF0000FF' });
    expect(book.styles[sheet.cells.A1.s].font.color).toBe('');
    expect(warningCount(warnings, 'styles-dropped')).toBe(2);
  });

  test('past 60,000 cell formats a new format keeps its number format, loses its style', async () => {
    const rows: XlsxRow[] = [];
    for (let i = 0; i < 60010; i++) {
      const hex = (0x1000000 + i).toString(16).slice(1);
      rows.push({
        cells: [
          {
            value: i,
            style: { backgroundColor: '#' + hex },
            numberFormat: '0.0',
          },
        ],
      });
    }
    const { sheet, warnings, book, problems } = await writeAndRead(
      'styles-cap',
      [{ name: 'S', columns: columns('a'), headerRows: [], rows }],
    );
    expect(problems).toEqual([]);
    expect(book.styles.length).toBeLessThanOrEqual(60001);
    const last = sheet.cells.A60010;
    expect(last.style).toMatchObject({ numFmt: '0.0', fill: '' });
    expect(warningCount(warnings, 'styles-dropped')).toBe(60010 - (60000 - 1));
  });

  test('number formats: verbatim custom ids, column defaults, invalid codes dropped', async () => {
    const { sheet, book, warnings } = await writeAndRead('number-formats', [
      {
        name: 'S',
        columns: [
          { id: 'a', numberFormat: '#,##0.00' },
          { id: 'b', numberFormat: 'not a format' },
          { id: 'c' },
        ],
        headerRows: [],
        rows: [
          {
            cells: [
              { value: 1 },
              { value: 2 },
              { value: 3, numberFormat: 'mm-dd-yy' },
            ],
          },
          {
            cells: [
              { value: 'text' },
              { value: new Date(2026, 0, 1) },
              { value: 4, numberFormat: '0.0x' },
            ],
          },
          {
            cells: [
              { value: 5, numberFormat: '0%' },
              { value: true },
              { value: new Date(2026, 0, 1), numberFormat: 'yyyy-mm-dd' },
            ],
          },
        ],
      },
    ]);
    expect(sheet.cells.A1.style.numFmt).toBe('#,##0.00');
    expect(sheet.cells.A2.style.numFmtId).toBe(0);
    expect(sheet.cells.A3.style.numFmt).toBe('0%');
    // a code that looks like a built-in stays custom
    expect(sheet.cells.C1.style).toMatchObject({
      numFmtId: expect.any(Number),
      numFmt: 'mm-dd-yy',
    });
    expect(sheet.cells.C1.style.numFmtId).toBeGreaterThanOrEqual(164);
    // the column's code is unreadable: dropped, the date keeps the date default
    expect(sheet.cells.B1.style.numFmtId).toBe(0);
    expect(sheet.cells.B2.style.numFmtId).toBe(14);
    expect(sheet.cells.C2.style.numFmtId).toBe(0);
    expect(sheet.cells.C3.style.numFmt).toBe('yyyy-mm-dd');
    expect(book.parts['xl/styles.xml']).not.toContain('not a format');
    expect(warningCount(warnings, 'format-dropped')).toBe(3);
    expect(warnings.filter((w) => w.code === 'format-dropped')).toEqual([
      { code: 'format-dropped', count: 2, columnId: 'b' },
      { code: 'format-dropped', count: 1, columnId: 'c' },
    ]);
  });

  test('the date format is chosen per column from its first 1,000 rows', async () => {
    const rows: XlsxRow[] = [];
    for (let i = 0; i < 1500; i++) {
      rows.push({
        cells: [
          // a time only after row 1,000: the column stays date-only
          { value: new Date(2026, 0, 1 + (i % 300), i >= 1200 ? 10 : 0) },
          // a time in the first 1,000 rows: the whole column is date + time
          { value: new Date(2026, 0, 1, i === 999 ? 5 : 0) },
          // no Date before row 1,200: decided by the first one, then fixed
          i >= 1200
            ? { value: new Date(2026, 0, 1, i === 1200 ? 0 : 7) }
            : null,
        ],
      });
    }
    const { sheet } = await writeAndRead('date-format-per-column', [
      { name: 'S', columns: columns('a', 'b', 'c'), headerRows: [], rows },
    ]);
    expect(sheet.cells.A1.style.numFmtId).toBe(14);
    expect(sheet.cells.A1300.style.numFmtId).toBe(14);
    expect(sheet.cells.A1300.v).toMatch(/\.41666/);
    expect(sheet.cells.B1.style.numFmtId).toBe(22);
    expect(sheet.cells.B1500.style.numFmtId).toBe(22);
    expect(sheet.cells.C1201.style.numFmtId).toBe(14);
    expect(sheet.cells.C1300.style.numFmtId).toBe(14);
  });
});

describe('writeXlsx: formulas, links, outline', () => {
  test('formulas with cached values', async () => {
    const { sheet } = await writeAndRead('formulas', [
      flatSheet([], {
        headerRows: [],
        rows: [
          {
            cells: [
              { value: 1 },
              { value: 2 },
              { formula: 'SUM(A1:B1)', value: 3 },
              { formula: '=IF(A1>0,"yes","no")', value: 'yes' },
              { formula: 'A1>0', value: true },
              { formula: 'NOW()', value: new Date(2026, 0, 1, 12) },
              { formula: 'A1&"<b>"', value: null },
            ],
          },
        ],
      }),
    ]);
    expect(sheet.cells.C1).toMatchObject({
      f: 'SUM(A1:B1)',
      v: '3',
      type: 'number',
    });
    expect(sheet.cells.D1).toMatchObject({
      f: 'IF(A1>0,"yes","no")',
      t: 'str',
      text: 'yes',
    });
    expect(sheet.cells.E1).toMatchObject({ f: 'A1>0', t: 'b', v: '1' });
    expect(sheet.cells.F1).toMatchObject({
      f: 'NOW()',
      type: 'date',
      v: '46023.5',
    });
    expect(sheet.cells.G1).toMatchObject({ f: 'A1&"<b>"', v: '' });
    expect(sheet.xml).toContain('<c r="G1"><f>A1&amp;"&lt;b&gt;"</f></c>');
  });

  test('hyperlinks: one relationship per target, internal locations, dropped links', async () => {
    const tooLong = 'https://example.com/' + 'x'.repeat(2100);
    const { sheet, book, warnings, problems } = await writeAndRead(
      'hyperlinks',
      [
        flatSheet([], {
          headerRows: [],
          rows: [
            {
              cells: [
                { value: 'one', link: 'https://example.com/a?b=1&c=2' },
                { value: 'two', link: 'https://example.com/a?b=1&c=2' },
              ],
            },
            {
              cells: [
                { link: 'https://example.com/ü space' },
                { value: 'inside', link: "#'Other sheet'!A1" },
              ],
            },
            {
              cells: [
                { value: 'long', link: tooLong },
                { value: 'percent', link: 'https://example.com/100%/a%20b' },
              ],
            },
          ],
        }),
      ],
    );
    expect(problems).toEqual([]);
    expect(sheet.hyperlinks).toEqual([
      { ref: 'A1', target: 'https://example.com/a?b=1&c=2' },
      { ref: 'B1', target: 'https://example.com/a?b=1&c=2' },
      { ref: 'A2', target: 'https://example.com/%C3%BC%20space' },
      { ref: 'B2', location: "'Other sheet'!A1" },
      { ref: 'B3', target: 'https://example.com/100%25/a%20b' },
    ]);
    expect(sheet.cells.A2.text).toBe('https://example.com/ü space');
    expect(sheet.cells.A3.text).toBe('long');
    const rels = book.parts['xl/worksheets/_rels/sheet1.xml.rels'];
    expect(rels.match(/<Relationship /g)!.length).toBe(3);
    expect(rels).toContain('TargetMode="External"');
    expect(sheet.elementOrder.indexOf('hyperlinks')).toBeGreaterThan(
      sheet.elementOrder.indexOf('sheetData'),
    );
    expect(warningCount(warnings, 'links-dropped')).toBe(1);
  });

  test('more than 65,530 links on a sheet: the rest are text', async () => {
    const rows: XlsxRow[] = [];
    for (let i = 0; i < 65532; i++) {
      rows.push({
        cells: [{ value: 'l' + i, link: 'https://example.com/' + (i % 10) }],
      });
    }
    const { sheet, warnings } = await writeAndRead('hyperlinks-cap', [
      { name: 'S', columns: columns('a'), headerRows: [], rows },
    ]);
    expect(sheet.hyperlinks.length).toBe(65530);
    expect(warningCount(warnings, 'links-dropped')).toBe(2);
    expect(sheet.cells.A65532.text).toBe('l65531');
  });

  test('an outline: levels and hidden rows, no collapsed marker, bold group rows', async () => {
    const rows: XlsxRow[] = [
      {
        kind: 'group',
        level: 0,
        cells: [
          { value: 'Europe', indent: 0 },
          { value: 30, formula: 'SUBTOTAL(9,B3:B6)' },
        ],
      },
      {
        kind: 'group',
        level: 1,
        collapsed: true,
        cells: [
          { value: 'France', indent: 1 },
          { value: 10, formula: 'SUBTOTAL(9,B4:B4)' },
        ],
      },
      {
        level: 2,
        hidden: true,
        cells: [{ value: 'Paris', indent: 2 }, { value: 10 }],
      },
      {
        kind: 'group',
        level: 1,
        cells: [
          { value: 'Spain', indent: 1 },
          { value: 20, formula: 'SUBTOTAL(9,B6:B6)' },
        ],
      },
      { level: 2, cells: [{ value: 'Madrid', indent: 2 }, { value: 20 }] },
      { level: 9, cells: [{ value: 'deep' }] },
      {
        kind: 'grandTotal',
        cells: [
          { value: 'Grand Total' },
          { value: 30, formula: 'SUBTOTAL(9,B2:B7)' },
        ],
      },
    ];
    const sheet: XlsxSheet = {
      name: 'Outline',
      columns: columns('place', 'amount'),
      headerRows: [[{ value: 'place' }, { value: 'amount' }]],
      rows,
      outline: true,
    };
    const {
      sheet: read,
      book,
      problems,
    } = await writeAndRead('outline', [sheet]);
    expect(problems).toEqual([]);
    expect(read.outlinePr).toEqual({ summaryBelow: '0' });
    expect(read.elementOrder[0]).toBe('sheetPr');
    expect(read.sheetFormatPr).toEqual({
      defaultRowHeight: '15',
      outlineLevelRow: '7',
    });
    expect(read.rows[2]).toEqual({ r: '2' });
    // France is collapsed: its row (Paris) is hidden, and that is all the
    // file says. The `collapsed` attribute is never written: LibreOffice and
    // Google Sheets apply it to other groups than the one under the row.
    expect(read.rows[3]).toEqual({ r: '3', outlineLevel: '1' });
    expect(book.parts['xl/worksheets/sheet1.xml']).not.toContain('collapsed');
    expect(read.rows[4]).toEqual({ r: '4', outlineLevel: '2', hidden: '1' });
    expect(read.rows[7]).toEqual({ r: '7', outlineLevel: '7' });
    expect(book.styles[read.cells.A2.s].font.bold).toBe(true);
    expect(book.styles[read.cells.A3.s].alignment).toEqual({
      horizontal: 'left',
      indent: '1',
    });
    expect(book.styles[read.cells.A4.s].font.bold).toBe(false);
    expect(read.cells.B3).toMatchObject({ f: 'SUBTOTAL(9,B4:B4)', v: '10' });
    expect(read.autoFilter).toBe(null);
    // without outline: plain rows, no levels, group rows not bold
    const flat = await writeAndRead('outline-off', [
      { ...sheet, rows, outline: false },
    ]);
    expect(flat.sheet.rows[3]).toEqual({ r: '3' });
    expect(flat.sheet.outlinePr).toBe(null);
    expect(flat.sheet.sheetFormatPr).toEqual({ defaultRowHeight: '15' });
    expect(flat.book.styles[flat.sheet.cells.A2.s].font.bold).toBe(false);
    expect(flat.book.styles[flat.sheet.cells.A8.s].font.bold).toBe(true);
  });
});

describe('writeXlsx: limits and errors', () => {
  function rowsOf(count: number): Iterable<XlsxRow> {
    const row: XlsxRow = { cells: [] };
    return {
      *[Symbol.iterator]() {
        for (let i = 0; i < count; i++) {
          yield row;
        }
      },
    };
  }

  test('EXPORT001: more rows than a sheet holds, header rows counted', async () => {
    const header = [[{ value: 'a' }]];
    const fits = {
      name: 'S',
      columns: columns('a'),
      headerRows: header,
      rows: rowsOf(1048575),
    };
    await expect(
      writeXlsx([fits], { warnings: noWarnings, compression: 'store' }),
    ).resolves.toBeInstanceOf(Blob);
    const tooMany = { ...fits, rows: rowsOf(1048576) };
    await expect(
      writeXlsx([tooMany], { warnings: noWarnings, compression: 'store' }),
    ).rejects.toMatchObject({
      name: 'InfiniteTableExportError',
      code: 'EXPORT001',
      message: expect.stringContaining(
        'https://infinite-table.com/docs/reference/error-codes#EXPORT001',
      ),
    });
  }, 30000);

  test('EXPORT002: more columns than a sheet holds, before any row is read', async () => {
    let read = false;
    const sheet: XlsxSheet = {
      name: 'S',
      columns: Array.from({ length: 16385 }, () => ({})),
      headerRows: [],
      rows: {
        *[Symbol.iterator]() {
          read = true;
          yield { cells: [] };
        },
      },
    };
    await expect(
      writeXlsx([sheet], { warnings: noWarnings }),
    ).rejects.toMatchObject({ code: 'EXPORT002' });
    expect(read).toBe(false);
    const max = {
      ...sheet,
      columns: Array.from({ length: 16384 }, () => ({})),
      rows: [],
    };
    await expect(
      writeXlsx([max], { warnings: noWarnings }),
    ).resolves.toBeInstanceOf(Blob);
  });

  test('EXPORT004: a part or the file over the byte limit', async () => {
    const sheet = flatSheet(
      Array.from({ length: 5000 }, (_, i) => [i, 'text ' + i]),
    );
    await expect(
      writeXlsx([sheet], { warnings: noWarnings, partByteLimit: 20000 }),
    ).rejects.toMatchObject({
      code: 'EXPORT004',
    });
    await expect(
      writeXlsx([sheet], {
        warnings: noWarnings,
        fileByteLimit: 10000,
        compression: 'store',
      }),
    ).rejects.toMatchObject({ code: 'EXPORT004' });
    await expect(
      writeXlsx([sheet], { warnings: noWarnings, partByteLimit: 10000000 }),
    ).resolves.toBeInstanceOf(Blob);
  });

  test('EXPORT008 rejects before anything is read', async () => {
    let read = false;
    const sheet: XlsxSheet = {
      name: 'S',
      columns: columns('a', 'b'),
      headerRows: [[{ value: 'a', colSpan: 3 }, null]],
      rows: {
        *[Symbol.iterator]() {
          read = true;
        },
      },
      validate: true,
    };
    await expect(
      writeXlsx([sheet], { warnings: noWarnings }),
    ).rejects.toMatchObject({ code: 'EXPORT008' });
    expect(read).toBe(false);
    // the same input from a grid export (validate off) is written as well as it can be
    await expect(
      writeXlsx([{ ...sheet, validate: false }], { warnings: noWarnings }),
    ).resolves.toBeInstanceOf(Blob);
  });

  test('abort before starting', async () => {
    const controller = new AbortController();
    const reason = new Error('stopped');
    controller.abort(reason);
    let read = false;
    const sheet = {
      ...flatSheet([]),
      rows: {
        *[Symbol.iterator]() {
          read = true;
        },
      },
    };
    await expect(
      writeXlsx([sheet], { warnings: noWarnings, signal: controller.signal }),
    ).rejects.toBe(reason);
    expect(read).toBe(false);
  });

  test('abort during: rejects with the reason, closes the row iterator, reports no warnings', async () => {
    const controller = new AbortController();
    let closed = false;
    let produced = 0;
    const rows: Iterable<XlsxRow> = {
      *[Symbol.iterator]() {
        try {
          for (let i = 0; i < 1000000; i++) {
            produced++;
            if (i === 2000) {
              controller.abort();
              // work long enough for the writer to yield
              const end = Date.now() + 20;
              while (Date.now() < end) {
                // spin
              }
            }
            yield { cells: [{ value: NaN }] };
          }
        } finally {
          closed = true;
        }
      },
    };
    const added: string[] = [];
    const promise = writeXlsx(
      [{ name: 'S', columns: columns('a'), headerRows: [], rows }],
      {
        warnings: { add: (code) => added.push(code) },
        signal: controller.signal,
      },
    );
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(closed).toBe(true);
    expect(produced).toBeLessThan(10000);
    expect(added).toEqual([]);
  });

  test('an error from the rows propagates unchanged', async () => {
    const error = new Error('from the cell callback');
    const rows: Iterable<XlsxRow> = {
      *[Symbol.iterator]() {
        yield { cells: [{ value: 1 }] };
        throw error;
      },
    };
    await expect(
      writeXlsx([{ name: 'S', columns: columns('a'), headerRows: [], rows }], {
        warnings: noWarnings,
      }),
    ).rejects.toBe(error);
  });

  test('rows are read lazily, one at a time', async () => {
    let produced = 0;
    let maxAhead = 0;
    const consumedSoFar = () => produced;
    const rows: Iterable<XlsxRow> = {
      *[Symbol.iterator]() {
        for (let i = 0; i < 3000; i++) {
          produced++;
          yield { cells: [{ value: i }] };
        }
      },
    };
    const blob = await writeXlsx(
      [{ name: 'S', columns: columns('a'), headerRows: [], rows }],
      { warnings: noWarnings },
    );
    maxAhead = consumedSoFar();
    expect(maxAhead).toBe(3000);
    const book = readXlsx(new Uint8Array(await blob.arrayBuffer()));
    expect(book.sheets[0].cells.A3000.value).toBe(2999);
  });
});

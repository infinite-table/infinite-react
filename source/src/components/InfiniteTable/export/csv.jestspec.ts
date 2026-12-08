import {
  getLocaleDecimalSeparator,
  resolveCsvSettings,
  writeCsv,
  type CsvSource,
} from './csv';
import { exportToCsv } from './exportToCsv';
import { WarningCollector } from './warnings';

const OriginalNumberFormat = Intl.NumberFormat;

function withDefaultLocale<R>(locale: string, fn: () => R): R {
  const Stub = function (this: any, l?: any, o?: any) {
    return new OriginalNumberFormat(l ?? locale, o);
  } as any;
  Stub.prototype = OriginalNumberFormat.prototype;
  Stub.supportedLocalesOf = OriginalNumberFormat.supportedLocalesOf;
  (Intl as any).NumberFormat = Stub;
  try {
    return fn();
  } finally {
    (Intl as any).NumberFormat = OriginalNumberFormat;
  }
}

async function bytes(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

function source(rows: any[][], header?: string[]): CsvSource {
  const columnCount = header ? header.length : rows[0]?.length ?? 0;
  return {
    header,
    columnCount,
    columnIds: new Array(columnCount).fill(undefined),
    rows,
  };
}

const fixed = {
  separator: ',',
  decimalSeparator: '.',
  escapeFormulas: true,
} as const;

describe('CSV settings', () => {
  it('follows the browser locale for the decimal mark and the separator', () => {
    const cases: [string, string, string][] = [
      ['en-US', '.', ','],
      ['de-DE', ',', ';'],
      ['fr-FR', ',', ';'],
      ['ar-EG', '.', ','],
    ];
    for (const [locale, decimal, separator] of cases) {
      withDefaultLocale(locale, () => {
        expect(getLocaleDecimalSeparator()).toBe(decimal);
        expect(resolveCsvSettings({})).toEqual({
          separator,
          decimalSeparator: decimal,
          escapeFormulas: true,
        });
      });
    }
  });

  it('lets explicit options win', () => {
    withDefaultLocale('de-DE', () => {
      expect(resolveCsvSettings({ separator: ',' })).toMatchObject({
        separator: ',',
        decimalSeparator: '.',
      });
      expect(resolveCsvSettings({ separator: '\t' })).toMatchObject({
        separator: '\t',
        decimalSeparator: ',',
      });
      expect(resolveCsvSettings({ decimalSeparator: '.' })).toMatchObject({
        separator: ',',
        decimalSeparator: '.',
      });
    });
    withDefaultLocale('en-US', () => {
      expect(resolveCsvSettings({ decimalSeparator: ',' })).toMatchObject({
        separator: ';',
        decimalSeparator: ',',
      });
      expect(resolveCsvSettings({ escapeFormulas: false }).escapeFormulas).toBe(
        false,
      );
    });
  });

  it('rejects options it cannot write with EXPORT009', () => {
    const bad: any[] = [
      { separator: '' },
      { separator: ';;' },
      { separator: '"' },
      { separator: '\n' },
      { separator: '\r' },
      { decimalSeparator: ';' },
      { separator: ',', decimalSeparator: ',' },
    ];
    for (const options of bad) {
      expect(() => resolveCsvSettings(options)).toThrow(
        expect.objectContaining({
          code: 'EXPORT009',
          name: 'InfiniteTableExportError',
        }),
      );
    }
  });
});

describe('writeCsv', () => {
  it('starts with a BOM that text() drops, and has no final line break', async () => {
    const blob = await writeCsv(
      source([['a', 1]], ['x', 'y']),
      fixed,
      new WarningCollector(),
      undefined,
    );
    const b = await bytes(blob);
    expect(Array.from(b.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(await blob.text()).toBe('x,y\r\na,1');
  });

  it('quotes only where needed and doubles quotes', async () => {
    const rows = [['plain', 'a,b', 'say "hi"', 'two\nlines', 'cr\rhere']];
    const text = await (
      await writeCsv(source(rows), fixed, new WarningCollector(), undefined)
    ).text();
    expect(text).toBe('plain,"a,b","say ""hi""","two\nlines","cr\rhere"');
  });

  it('escapes formula starts, the full-width ones included, only in text', async () => {
    const rows = [
      [
        '=1+1',
        '+a',
        '-b',
        '@c',
        '\tt',
        '\rr',
        '\nn',
        '＝x',
        '＋x',
        '－x',
        '＠x',
        -5,
        'ok',
      ],
    ];
    const text = await (
      await writeCsv(source(rows), fixed, new WarningCollector(), undefined)
    ).text();
    expect(text.split(',')).toEqual([
      "'=1+1",
      "'+a",
      "'-b",
      "'@c",
      "'\tt",
      '"\'\rr"',
      '"\'\nn"',
      "'＝x",
      "'＋x",
      "'－x",
      "'＠x",
      '-5',
      'ok',
    ]);
    const off = await (
      await writeCsv(
        source(rows),
        { ...fixed, escapeFormulas: false },
        new WarningCollector(),
        undefined,
      )
    ).text();
    expect(off.startsWith('=1+1,+a,-b')).toBe(true);
  });

  it('writes the value types', async () => {
    const warnings = new WarningCollector();
    const rows = [
      [
        1.5,
        -0,
        1e21,
        1.5e-7,
        NaN,
        Infinity,
        true,
        false,
        null,
        undefined,
        BigInt('12345678901234567890'),
        { a: 1 },
      ],
    ];
    const text = await (
      await writeCsv(source(rows), fixed, warnings, undefined)
    ).text();
    expect(text).toBe(
      '1.5,0,1e+21,1.5e-7,,,true,false,,,12345678901234567890,"{""a"":1}"',
    );
    expect(warnings.toList()).toEqual([
      expect.objectContaining({ code: 'value-dropped', count: 2 }),
    ]);
  });

  it('uses the decimal mark for numbers only', async () => {
    const rows = [[1.5, '1.5', -2.25, 1.5e-7]];
    const text = await (
      await writeCsv(
        source(rows),
        { separator: ';', decimalSeparator: ',', escapeFormulas: true },
        new WarningCollector(),
        undefined,
      )
    ).text();
    expect(text).toBe('1,5;1.5;-2,25;1,5e-7');
  });

  it('writes dates as local ISO text, date-time per column', async () => {
    const rows = [
      [new Date(2024, 0, 15), new Date(2024, 0, 15)],
      [new Date(2024, 0, 16), new Date(2024, 0, 16, 10, 30, 5)],
    ];
    const text = await (
      await writeCsv(source(rows), fixed, new WarningCollector(), undefined)
    ).text();
    expect(text).toBe(
      '2024-01-15,2024-01-15T00:00:00\r\n2024-01-16,2024-01-16T10:30:05',
    );
  });

  it('escapes and quotes the header line like a record', async () => {
    const text = await (
      await writeCsv(
        source([], ['=k', 'a,b', 'x / y']),
        fixed,
        new WarningCollector(),
        undefined,
      )
    ).text();
    expect(text).toBe('\'=k,"a,b",x / y');
  });

  it('rejects with the abort reason', async () => {
    const controller = new AbortController();
    controller.abort(new Error('stop'));
    await expect(
      writeCsv(source([[1]]), fixed, new WarningCollector(), controller.signal),
    ).rejects.toThrow('stop');
  });

  it('streams many rows', async () => {
    const rows = Array.from({ length: 20000 }, (_, i) => [i, `row ${i}`]);
    const text = await (
      await writeCsv(source(rows), fixed, new WarningCollector(), undefined)
    ).text();
    const lines = text.split('\r\n');
    expect(lines).toHaveLength(20000);
    expect(lines[19999]).toBe('19999,row 19999');
  });
});

describe('exportToCsv with sheet input', () => {
  it('writes the header from columns and the cells of each row form', async () => {
    const blob = await exportToCsv(
      {
        sheet: {
          columns: [
            { id: 'a', header: 'A' },
            { id: 'b', header: 'B' },
          ],
          rows: [
            ['x', 1],
            [{ value: 'y' }, { value: 2, numberFormat: '0.00' }],
            { kind: 'row', level: 0, cells: [{ value: 'z' }, { value: null }] },
          ],
        },
      },
      { download: false, separator: ',', decimalSeparator: '.' },
    );
    expect(await blob.text()).toBe('A,B\r\nx,1\r\ny,2\r\nz,');
  });

  it('uses the last header row and writes none for headerRows: []', async () => {
    const two = await exportToCsv(
      {
        sheet: {
          headerRows: [
            [{ value: 'Group', colSpan: 2 }, null],
            [{ value: 'a' }, { value: 'b' }],
          ],
          rows: [[1, 2]],
        },
      },
      { download: false, separator: ',' },
    );
    expect(await two.text()).toBe('a,b\r\n1,2');
    const none = await exportToCsv(
      {
        sheet: {
          headerRows: [],
          columns: [{ id: 'a', header: 'A' }],
          rows: [[1]],
        },
      },
      { download: false },
    );
    expect(await none.text()).toBe('1');
  });

  it('rejects, never throws, for bad options and a missing document', async () => {
    const result = exportToCsv({ sheet: { rows: [] } }, {
      separator: '""',
      download: false,
    } as any);
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toMatchObject({ code: 'EXPORT009' });
    await expect(exportToCsv({ sheet: { rows: [] } })).rejects.toMatchObject({
      code: 'EXPORT006',
    });
  });

  it('rejects a value that is not a grid api with EXPORT007', async () => {
    await expect(
      exportToCsv({ notAnApi: true }, { download: false }),
    ).rejects.toMatchObject({
      code: 'EXPORT007',
    });
  });
});

describe('onProgress', () => {
  it('reports the start, the end and the rows in between', async () => {
    const calls: [number, number | undefined][] = [];
    const rows = Array.from({ length: 30000 }, (_, i) => [i, `row ${i}`]);
    await exportToCsv(
      { sheet: { rows } },
      {
        download: false,
        onProgress: ({ done, total }) => calls.push([done, total]),
      },
    );
    expect(calls[0]).toEqual([0, 30000]);
    expect(calls[calls.length - 1]).toEqual([30000, 30000]);
    for (let i = 1; i < calls.length; i++) {
      expect(calls[i][0]).toBeGreaterThanOrEqual(calls[i - 1][0]);
    }
  });
});

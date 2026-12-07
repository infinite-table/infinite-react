import { isValidFormatCode } from './numfmt';

describe('number format codes', () => {
  const valid = [
    '0',
    '0.00',
    '#,##0',
    '#,##0.00;[Red]-#,##0.00',
    '"$"#,##0.00_);("$"#,##0.00)',
    '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
    '0%',
    '0.0%',
    '0.00E+00',
    '##0.0E+0',
    '# ?/?',
    '# ??/??',
    '# ?/8',
    'yyyy-mm-dd',
    'mm-dd-yy',
    'd/m/yyyy h:mm AM/PM',
    'h:mm a/p',
    'dddd, mmmm d, yyyy',
    '[h]:mm:ss',
    'mm:ss.0',
    '[ss].00',
    'yyyy-mm-dd"T"hh:mm:ss',
    'yyyy-mm-dd\\Thh:mm',
    '@',
    '"Note: "@',
    'General',
    '"Total "General',
    '[$-409]mmmm d, yyyy',
    '[$€-407] #,##0.00',
    '#,##0.00 [$€-407]',
    '#,##0.00\\ "€"',
    '#,##0.00 €',
    '£#,##0',
    '[<=9999999]###-####;(###) ###-####',
    '[>=100]0;[Red]0',
    '[Color10]0',
    '[Blue][<0]0.0',
    ';;;',
    '0;-0;;@',
    '0;0;0;"text"',
    '* #,##0',
    '[DBNum1]0',
    '000000',
    '#,##0,,"M"',
  ];
  const invalid = [
    '',
    '"abc',
    '0;0;0;0;0',
    '[Purple]0',
    '[foo]0',
    'abc',
    '0x',
    '0\\',
    '0_',
    '0*',
    '[<]0',
    '0@',
    'yyyy 0',
    'yyyy-mm-ddThh:mm',
    '0.00E',
    '0.00E+',
    'E+00',
    '0[Red]',
    '* 0* ',
    '0 1',
    '[h',
    'General 0',
    'a',
    '0\u0001',
    'x'.repeat(10) + '0'.repeat(250),
  ];
  test.each(valid)('valid: %s', (code) => {
    expect(isValidFormatCode(code)).toBe(true);
  });
  test.each(invalid)('invalid: %s', (code) => {
    expect(isValidFormatCode(code)).toBe(false);
  });
  test('longer than 255 characters', () => {
    expect(isValidFormatCode('0'.repeat(255))).toBe(true);
    expect(isValidFormatCode('0'.repeat(256))).toBe(false);
  });
});

describe('the custom number format cap', () => {
  it('drops formats past 200 per workbook and reports them', async () => {
    const { writeXlsx } = await import('./index');
    const { readXlsxBlob } = await import('./testing/readXlsx');
    const added: any[] = [];
    const rows = Array.from({ length: 210 }, (_, i) => ({
      cells: [
        { value: i, numberFormat: `0.${'0'.repeat((i % 20) + 1)}"u${i}"` },
      ],
    }));
    const blob = await writeXlsx(
      [{ name: 'S', columns: [{}], headerRows: [], rows }],
      { warnings: { add: (code: any, info: any) => added.push([code, info]) } },
    );
    const sheet = (await readXlsxBlob(blob)).sheets[0];
    expect(sheet.cells.A200.style.numFmt).toBe(
      '0.' + '0'.repeat((199 % 20) + 1) + '"u199"',
    );
    expect(sheet.cells.A201.style.numFmt).toBe('General');
    expect(added.some(([code]) => code === 'format-dropped')).toBe(true);
  });
});

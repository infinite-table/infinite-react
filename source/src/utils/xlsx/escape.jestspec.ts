import {
  cutCellText,
  escapeCellText,
  escapeXmlAttribute,
  escapeXmlText,
  MAX_CELL_TEXT,
  needsSpacePreserve,
  textElement,
} from './escape';
import { decodeExcelEscapes, parseXml } from './testing/readXlsx';

describe('xlsx escaping', () => {
  test('entities in text and attributes', () => {
    expect(escapeXmlText('a & b < c > d "e"')).toBe(
      'a &amp; b &lt; c &gt; d "e"',
    );
    expect(escapeXmlAttribute('a & "b" <c>\tx\ny\rz')).toBe(
      'a &amp; &quot;b&quot; &lt;c&gt;&#9;x&#10;y&#13;z',
    );
    expect(escapeXmlText('plain')).toBe('plain');
  });

  test('a literal _xHHHH_ gets _x005F in front', () => {
    expect(escapeCellText('_x0041_')).toBe('_x005F_x0041_');
    expect(escapeCellText('a_x00e9_b_x1234_')).toBe(
      'a_x005F_x00e9_b_x005F_x1234_',
    );
    // not four hex digits: left alone
    expect(escapeCellText('_x12_ _xGGGG_')).toBe('_x12_ _xGGGG_');
    expect(decodeExcelEscapes(escapeCellText('_x0041_'))).toBe('_x0041_');
  });

  test('control characters become _xHHHH_; tab and LF stay', () => {
    expect(escapeCellText('a\u0001b\u0008c\u000Bd\u000Ce\u001Ff')).toBe(
      'a_x0001_b_x0008_c_x000B_d_x000C_e_x001F_f',
    );
    expect(escapeCellText('a\rb')).toBe('a_x000D_b');
    expect(escapeCellText('a\tb\nc')).toBe('a\tb\nc');
    expect(escapeCellText('￾￿')).toBe('_xFFFE__xFFFF_');
    expect(escapeCellText('\u0000')).toBe('_x0000_');
  });

  test('surrogate pairs are kept, lone surrogates escaped', () => {
    expect(escapeCellText('😀')).toBe('😀');
    expect(escapeCellText('a\uD83Db')).toBe('a_xD83D_b');
    expect(escapeCellText('a\uDE00b')).toBe('a_xDE00_b');
    expect(decodeExcelEscapes(escapeCellText('x\uD83Dy'))).toBe('x\uD83Dy');
  });

  test('every string round-trips through XML and Excel escapes', () => {
    const samples = [
      'plain',
      ' leading',
      'trailing ',
      '\ttab',
      'line\nbreak',
      'cr\rhere',
      '& < > " \'',
      '_x0041_ _x005F_',
      '\u0000\u0001\u001F￾',
      'emoji 😀 and lone \uD800',
      'ünïcödé ✓',
    ];
    for (const text of samples) {
      const xml = '<root>' + textElement(text) + '</root>';
      const node = parseXml(xml);
      expect(decodeExcelEscapes(node.children[0].text)).toBe(text);
    }
  });

  test('xml:space="preserve" only for leading or trailing whitespace', () => {
    expect(needsSpacePreserve(' a')).toBe(true);
    expect(needsSpacePreserve('a ')).toBe(true);
    expect(needsSpacePreserve('\na')).toBe(true);
    expect(needsSpacePreserve('a b')).toBe(false);
    expect(textElement(' a')).toBe('<t xml:space="preserve"> a</t>');
    expect(textElement('a')).toBe('<t>a</t>');
  });

  test('text is cut at 32,767 UTF-16 units, never inside a surrogate pair', () => {
    const long = 'a'.repeat(40000);
    expect(cutCellText(long).length).toBe(MAX_CELL_TEXT);
    const pairAtEdge = 'a'.repeat(MAX_CELL_TEXT - 1) + '😀' + 'b';
    const cut = cutCellText(pairAtEdge);
    expect(cut.length).toBe(MAX_CELL_TEXT - 1);
    expect(cut.endsWith('a')).toBe(true);
    const short = 'a'.repeat(MAX_CELL_TEXT);
    expect(cutCellText(short)).toBe(short);
  });
});

import {
  HEADER_BOX_FULL,
  mapCssStyle,
  parseCssColor,
  StyleRegistry,
  withoutEdges,
} from './styles';

describe('CSS colours', () => {
  test('the forms that are read', () => {
    expect(parseCssColor('#abc')).toEqual([0xaa, 0xbb, 0xcc, 1]);
    expect(parseCssColor('#A0B1C2')).toEqual([0xa0, 0xb1, 0xc2, 1]);
    expect(parseCssColor('rgb(10, 20, 30)')).toEqual([10, 20, 30, 1]);
    expect(parseCssColor('rgba(10,20,30,0.5)')).toEqual([10, 20, 30, 0.5]);
    expect(parseCssColor('rgb(10 20 30 / 50%)')).toEqual([10, 20, 30, 0.5]);
    expect(parseCssColor('rgb(100%, 0%, 50%)')).toEqual([255, 0, 127.5, 1]);
    expect(parseCssColor('transparent')).toEqual([0, 0, 0, 0]);
  });
  test('other forms are not', () => {
    for (const value of [
      'red',
      'var(--x)',
      'color-mix(in srgb, red, blue)',
      '#abcd',
      'hsl(0 0% 0%)',
      '',
      12,
    ]) {
      expect(parseCssColor(value)).toBe(null);
    }
  });
});

describe('CSS → Excel', () => {
  test('fonts', () => {
    expect(mapCssStyle({ fontWeight: 'bold' }).bold).toBe(true);
    expect(mapCssStyle({ fontWeight: 600 }).bold).toBe(true);
    expect(mapCssStyle({ fontWeight: '500' }).bold).toBe(false);
    expect(mapCssStyle({ fontStyle: 'italic' }).italic).toBe(true);
    const decoration = mapCssStyle({
      textDecoration: 'underline line-through',
    });
    expect([decoration.underline, decoration.strike]).toEqual([true, true]);
    expect(mapCssStyle({ fontSize: 16 }).size).toBe(12);
    expect(mapCssStyle({ fontSize: '20px' }).size).toBe(15);
    expect(mapCssStyle({ fontSize: '9pt' }).size).toBe(9);
    expect(mapCssStyle({ fontSize: '1.2em' })).toMatchObject({
      size: 0,
      dropped: 1,
    });
  });

  test('alignment and wrapping', () => {
    expect(mapCssStyle({ textAlign: 'start' }).horizontal).toBe('left');
    expect(mapCssStyle({ textAlign: 'end' }).horizontal).toBe('right');
    expect(mapCssStyle({ textAlign: 'center' }).horizontal).toBe('center');
    expect(mapCssStyle({ verticalAlign: 'middle' }).vertical).toBe('center');
    expect(mapCssStyle({ whiteSpace: 'pre-wrap' }).wrap).toBe(true);
    expect(mapCssStyle({ whiteSpace: 'nowrap' }).wrap).toBe(false);
    expect(mapCssStyle({ textAlign: 'weird' }).dropped).toBe(1);
  });

  test('colours blend: fills over white, text and borders over the fill', () => {
    const style = mapCssStyle({
      backgroundColor: 'rgba(0, 0, 255, 0.5)',
      color: 'rgba(255, 255, 255, 0.5)',
      border: '1px solid rgba(0, 0, 0, 0.5)',
    });
    expect(style.fill).toBe('FF8080FF');
    expect(style.color).toBe('FFC0C0FF');
    expect(style.top).toBe('thin:FF404080');
    expect(mapCssStyle({ backgroundColor: 'transparent' }).fill).toBe('');
    expect(mapCssStyle({ color: 'red' })).toMatchObject({
      color: '',
      dropped: 1,
    });
  });

  test('borders', () => {
    const all = mapCssStyle({ border: '1px solid #ccc' });
    expect([all.top, all.right, all.bottom, all.left]).toEqual(
      Array(4).fill('thin:FFCCCCCC'),
    );
    expect(mapCssStyle({ borderTop: '2px dashed #000' }).top).toBe(
      'mediumDashed:FF000000',
    );
    expect(mapCssStyle({ borderTop: '1px dashed #000' }).top).toBe(
      'dashed:FF000000',
    );
    expect(mapCssStyle({ borderTop: '3px double #000' }).top).toBe(
      'double:FF000000',
    );
    expect(mapCssStyle({ borderTop: '1px dotted #000' }).top).toBe(
      'dotted:FF000000',
    );
    expect(mapCssStyle({ borderTop: '4px solid #000' }).top).toBe(
      'thick:FF000000',
    );
    expect(mapCssStyle({ borderTop: '0.75pt solid #000' }).top).toBe(
      'thin:FF000000',
    );
    // no style: no border (CSS)
    expect(mapCssStyle({ borderTop: '1px #000' }).top).toBe('');
    // no colour: the text colour
    expect(mapCssStyle({ color: '#f00', borderTop: '1px solid' }).top).toBe(
      'thin:FFFF0000',
    );
    // a side overrides the shorthand, a longhand overrides the side
    const mixed = mapCssStyle({
      border: '1px solid #000',
      borderLeft: 'none',
      borderBottomColor: '#fff',
      borderRightWidth: '2px',
    });
    expect(mixed).toMatchObject({
      left: '',
      bottom: 'thin:FFFFFFFF',
      right: 'medium:FF000000',
      top: 'thin:FF000000',
    });
    const box = mapCssStyle({
      borderWidth: '1px 2px',
      borderStyle: 'solid',
      borderColor: '#111 #222 #333 #444',
    });
    expect(box).toMatchObject({
      top: 'thin:FF111111',
      right: 'medium:FF222222',
      bottom: 'thin:FF333333',
      left: 'medium:FF444444',
    });
    expect(mapCssStyle({ border: '1px solid var(--x)' })).toMatchObject({
      top: '',
      dropped: 1,
    });
  });

  test('a box drops its inner edges', () => {
    const full = mapCssStyle(HEADER_BOX_FULL);
    const middle = withoutEdges(full, true, true);
    expect([middle.top, middle.bottom, middle.left]).toEqual([
      '',
      '',
      'thin:FFBFBFBF',
    ]);
    expect(withoutEdges(middle, true, true)).toBe(middle);
  });
});

describe('style registry', () => {
  test('dedupes by value, not object', () => {
    const registry = new StyleRegistry();
    const a = registry.styleFor({ fontWeight: 'bold', color: '#f00' });
    const b = registry.styleFor({ color: '#FF0000', fontWeight: 700 });
    expect(a.id).toBe(b.id);
    expect(registry.xfFor(a.id, 0, 0)).toBe(registry.xfFor(b.id, 0, 0));
    expect(registry.xfFor(0, 0, 0)).toBe(0);
    const xml = registry.toXml();
    expect(xml.match(/<font>/g)!.length).toBe(2);
    expect(xml).toContain('<cellXfs count="2">');
  });

  test('custom number formats from 164, verbatim', () => {
    const registry = new StyleRegistry();
    expect(registry.numFmtFor('mm-dd-yy')).toBe(164);
    expect(registry.numFmtFor('"a&b"0')).toBe(165);
    expect(registry.numFmtFor('mm-dd-yy')).toBe(164);
    const xml = registry.toXml();
    expect(xml).toContain(
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="mm-dd-yy"/>',
    );
    expect(xml).toContain('formatCode="&quot;a&amp;b&quot;0"');
  });

  test('an indent needs left or right alignment', () => {
    const registry = new StyleRegistry();
    registry.xfFor(0, 0, 2);
    const centred = registry.styleFor({ textAlign: 'center' });
    registry.xfFor(centred.id, 0, 3);
    const right = registry.styleFor({ textAlign: 'right' });
    registry.xfFor(right.id, 0, 1);
    const xml = registry.toXml();
    expect(xml).toContain('<alignment horizontal="left" indent="2"/>');
    expect(xml).toContain('<alignment horizontal="center"/>');
    expect(xml).toContain('<alignment horizontal="right" indent="1"/>');
  });
});

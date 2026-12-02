// Cell styles: the CSS → Excel mapper, the default look, and the registry
// that dedupes fonts, fills, borders, number formats and cell formats (xfs)
// and writes styles.xml.
//
// The mapper reads an ExportCellStyle as given, with no DOM:
//  - colours: #rgb, #rrggbb, rgb(), rgba() (and `transparent`). Excel has no
//    alpha: a translucent fill is blended over white, translucent text and
//    borders over the cell's fill. Any other form is dropped (styles-dropped);
//  - sizes: px (a bare number is px) or pt; px → pt × 0.75;
//  - fontWeight 600 or more (or bold / bolder) is bold;
//  - border widths: up to 1px thin, up to 2px medium, else thick; dashed,
//    dotted and double map to Excel's own;
//  - alignment only when set: start → left, end → right.

import type { ExportCellStyle } from '../../components/InfiniteTable/export/types';
import { escapeXmlAttribute } from './escape';

type Rgba = [number, number, number, number];

// ---------------------------------------------------------------- the look

/**
 * The header look with one header row: bold on a light fill.
 */
export const HEADER_LOOK: ExportCellStyle = {
  fontWeight: 'bold',
  backgroundColor: '#F2F2F2',
};
/**
 * With group header rows, every header cell also gets a thin grey border.
 * A cell that is a box of its own: all four sides.
 */
export const HEADER_BOX_FULL: ExportCellStyle = {
  fontWeight: 'bold',
  backgroundColor: '#F2F2F2',
  border: '1px solid #BFBFBF',
};
/**
 * The top filler of a column header box.
 */
export const HEADER_BOX_TOP: ExportCellStyle = {
  fontWeight: 'bold',
  backgroundColor: '#F2F2F2',
  borderTop: '1px solid #BFBFBF',
  borderLeft: '1px solid #BFBFBF',
  borderRight: '1px solid #BFBFBF',
};
/**
 * A filler between the top of a box and its column header cell.
 */
export const HEADER_BOX_MIDDLE: ExportCellStyle = {
  fontWeight: 'bold',
  backgroundColor: '#F2F2F2',
  borderLeft: '1px solid #BFBFBF',
  borderRight: '1px solid #BFBFBF',
};
/**
 * The column header cell under one or more fillers.
 */
export const HEADER_BOX_BOTTOM: ExportCellStyle = {
  fontWeight: 'bold',
  backgroundColor: '#F2F2F2',
  borderLeft: '1px solid #BFBFBF',
  borderRight: '1px solid #BFBFBF',
  borderBottom: '1px solid #BFBFBF',
};
/**
 * Group rows of an outline and the Grand Total row.
 */
export const BOLD_LOOK: ExportCellStyle = { fontWeight: 'bold' };

// ---------------------------------------------------------------- colours

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_COLOR = /^rgba?\(([^)]*)\)$/i;
const SEPARATORS = /\s*[,/]\s*|\s+/;

function clamp(value: number, min: number, max: number) {
  return value < min ? min : value > max ? max : value;
}

function parseChannel(text: string, max: number): number {
  if (!text) {
    return NaN;
  }
  if (text.charAt(text.length - 1) === '%') {
    const percent = Number(text.slice(0, -1));
    return clamp((percent / 100) * max, 0, max);
  }
  const value = Number(text);
  return clamp(value, 0, max);
}

/**
 * Reads `#rgb`, `#rrggbb`, `rgb()`, `rgba()` and `transparent`. Returns null
 * for anything else (keywords, `var()`, `color-mix()`, …).
 */
export function parseCssColor(value: unknown): Rgba | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  if (text.toLowerCase() === 'transparent') {
    return [0, 0, 0, 0];
  }
  const hex = HEX_COLOR.exec(text);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3) {
      digits =
        digits[0] + digits[0] + digits[1] + digits[1] + digits[2] + digits[2];
    }
    const number = parseInt(digits, 16);
    return [(number >> 16) & 0xff, (number >> 8) & 0xff, number & 0xff, 1];
  }
  const rgb = RGB_COLOR.exec(text);
  if (rgb) {
    const parts = rgb[1].trim().split(SEPARATORS);
    if (parts.length !== 3 && parts.length !== 4) {
      return null;
    }
    const r = parseChannel(parts[0], 255);
    const g = parseChannel(parts[1], 255);
    const b = parseChannel(parts[2], 255);
    const a = parts.length === 4 ? parseChannel(parts[3], 1) : 1;
    if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a)) {
      return null;
    }
    return [r, g, b, a];
  }
  return null;
}

const WHITE: Rgba = [255, 255, 255, 1];

function blend(color: Rgba, background: Rgba): Rgba {
  const a = color[3];
  return [
    Math.round(color[0] * a + background[0] * (1 - a)),
    Math.round(color[1] * a + background[1] * (1 - a)),
    Math.round(color[2] * a + background[2] * (1 - a)),
    1,
  ];
}

function hex2(value: number) {
  const text = Math.round(clamp(value, 0, 255)).toString(16).toUpperCase();
  return text.length === 1 ? '0' + text : text;
}

function toArgb(color: Rgba): string {
  return 'FF' + hex2(color[0]) + hex2(color[1]) + hex2(color[2]);
}

// ---------------------------------------------------------------- lengths

const LENGTH = /^(-?\d*\.?\d+)(px|pt)?$/i;

/**
 * A CSS length in px: a number is px; strings in px or pt. null for other
 * units.
 */
function parseLengthPx(value: unknown): number | null {
  if (typeof value === 'number') {
    return isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const match = LENGTH.exec(value.trim());
  if (!match) {
    return null;
  }
  const number = Number(match[1]);
  const unit = (match[2] || '').toLowerCase();
  if (!unit && number !== 0) {
    // unitless lengths other than 0 aren't CSS
    return null;
  }
  return unit === 'pt' ? (number * 4) / 3 : number;
}

// ---------------------------------------------------------------- borders

type BorderSideInput = {
  width: number | undefined;
  style: string | undefined;
  color: Rgba | undefined;
};

const BORDER_STYLES = [
  'none',
  'hidden',
  'solid',
  'dashed',
  'dotted',
  'double',
  'groove',
  'ridge',
  'inset',
  'outset',
];
const BORDER_WIDTHS: Record<string, number> = { thin: 1, medium: 3, thick: 5 };
const SIDE_NAMES = ['Top', 'Right', 'Bottom', 'Left'];

/**
 * Splits a CSS value on whitespace outside parentheses.
 */
function tokens(value: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '(') {
      depth++;
    } else if (char === ')') {
      depth--;
    }
    if (depth === 0 && (char === ' ' || char === '\t' || char === '\n')) {
      if (current) {
        result.push(current);
      }
      current = '';
    } else {
      current += char;
    }
  }
  if (current) {
    result.push(current);
  }
  return result;
}

function parseBorderWidth(token: string | number): number | null {
  if (typeof token === 'string') {
    const keyword = BORDER_WIDTHS[token.toLowerCase()];
    if (keyword !== undefined) {
      return keyword;
    }
  }
  const px = parseLengthPx(token);
  return px === null || px < 0 ? null : px;
}

/**
 * The parts of a `border` / `borderTop` shorthand; null when a part can't be
 * read (the whole declaration is then ignored, as CSS does).
 */
function parseBorderShorthand(value: string | number): BorderSideInput | null {
  const side: BorderSideInput = {
    width: undefined,
    style: undefined,
    color: undefined,
  };
  const parts = typeof value === 'number' ? [value] : tokens(value.trim());
  for (const part of parts) {
    if (
      typeof part === 'string' &&
      BORDER_STYLES.indexOf(part.toLowerCase()) !== -1
    ) {
      if (side.style !== undefined) {
        return null;
      }
      side.style = part.toLowerCase();
      continue;
    }
    const width = parseBorderWidth(part);
    if (width !== null) {
      if (side.width !== undefined) {
        return null;
      }
      side.width = width;
      continue;
    }
    const color = parseCssColor(part);
    if (color && side.color === undefined) {
      side.color = color;
      continue;
    }
    return null;
  }
  return side;
}

/**
 * 1 to 4 values in CSS box order (top, right, bottom, left).
 */
function boxValues(value: string | number): (string | number)[] | null {
  const parts = typeof value === 'number' ? [value] : tokens(value.trim());
  if (!parts.length || parts.length > 4) {
    return null;
  }
  const [top, right = top, bottom = top, left = right] = parts;
  return [top, right, bottom, left];
}

function excelBorderStyle(side: BorderSideInput): string {
  const style = side.style;
  if (!style || style === 'none' || style === 'hidden') {
    return '';
  }
  // CSS: a border with a style and no width is `medium` (3px)
  const width = side.width === undefined ? 3 : side.width;
  if (width <= 0) {
    return '';
  }
  switch (style) {
    case 'dashed':
      return width <= 1 ? 'dashed' : 'mediumDashed';
    case 'dotted':
      return 'dotted';
    case 'double':
      return 'double';
    default:
      return width <= 1 ? 'thin' : width <= 2 ? 'medium' : 'thick';
  }
}

// ---------------------------------------------------------------- mapping

/**
 * A style in Excel's terms. Colours are ARGB hex ('' = automatic / none);
 * each border side is 'style:color' or ''.
 */
export type MappedStyle = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  /**
   * In points; 0 = the default (11).
   */
  size: number;
  color: string;
  fill: string;
  left: string;
  right: string;
  top: string;
  bottom: string;
  horizontal: string;
  vertical: string;
  wrap: boolean;
  /**
   * How many properties couldn't be read and were left out.
   */
  dropped: number;
};

const HORIZONTAL: Record<string, string> = {
  left: 'left',
  start: 'left',
  right: 'right',
  end: 'right',
  center: 'center',
  justify: 'justify',
};
const VERTICAL: Record<string, string> = {
  top: 'top',
  middle: 'center',
  center: 'center',
  bottom: 'bottom',
};
const WRAPPING: Record<string, boolean> = {
  normal: true,
  'pre-wrap': true,
  'pre-line': true,
  'break-spaces': true,
  nowrap: false,
  pre: false,
};

function readKeyword(
  value: unknown,
  map: Record<string, string>,
): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const result = map[value.trim().toLowerCase()];
  return result === undefined ? null : result;
}

/**
 * Maps a CSS style to Excel's terms.
 */
export function mapCssStyle(style: ExportCellStyle): MappedStyle {
  const result: MappedStyle = {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    size: 0,
    color: '',
    fill: '',
    left: '',
    right: '',
    top: '',
    bottom: '',
    horizontal: '',
    vertical: '',
    wrap: false,
    dropped: 0,
  };
  const has = (key: string) => {
    const value = (style as Record<string, unknown>)[key];
    return value !== undefined && value !== null && value !== '';
  };
  const get = (key: string) => (style as Record<string, unknown>)[key];

  if (has('fontWeight')) {
    const weight = get('fontWeight');
    const text = String(weight).trim().toLowerCase();
    const number = Number(text);
    if (text === 'bold' || text === 'bolder') {
      result.bold = true;
    } else if (text === 'normal' || text === 'lighter') {
      // not bold
    } else if (text && !isNaN(number)) {
      result.bold = number >= 600;
    } else {
      result.dropped++;
    }
  }
  if (has('fontStyle')) {
    const text = String(get('fontStyle')).trim().toLowerCase();
    if (text === 'italic' || text.indexOf('oblique') === 0) {
      result.italic = true;
    } else if (text !== 'normal') {
      result.dropped++;
    }
  }
  if (has('textDecoration')) {
    const parts = tokens(String(get('textDecoration')).toLowerCase());
    for (const part of parts) {
      if (part === 'underline') {
        result.underline = true;
      } else if (part === 'line-through') {
        result.strike = true;
      }
    }
  }
  if (has('fontSize')) {
    const px = parseLengthPx(get('fontSize'));
    if (px === null || px <= 0) {
      result.dropped++;
    } else {
      result.size = clamp(Math.round(px * 0.75 * 100) / 100, 1, 409);
    }
  }
  if (has('textAlign')) {
    const horizontal = readKeyword(get('textAlign'), HORIZONTAL);
    if (horizontal === null) {
      result.dropped++;
    } else {
      result.horizontal = horizontal;
    }
  }
  if (has('verticalAlign')) {
    const vertical = readKeyword(get('verticalAlign'), VERTICAL);
    if (vertical === null) {
      result.dropped++;
    } else {
      result.vertical = vertical;
    }
  }
  if (has('whiteSpace')) {
    const value = get('whiteSpace');
    const wrap =
      typeof value === 'string'
        ? WRAPPING[value.trim().toLowerCase()]
        : undefined;
    if (wrap === undefined) {
      result.dropped++;
    } else {
      result.wrap = wrap;
    }
  }

  let fill: Rgba = WHITE;
  if (has('backgroundColor')) {
    const color = parseCssColor(get('backgroundColor'));
    if (!color) {
      result.dropped++;
    } else if (color[3] > 0) {
      fill = blend(color, WHITE);
      result.fill = toArgb(fill);
    }
  }
  if (has('color')) {
    const color = parseCssColor(get('color'));
    if (!color) {
      result.dropped++;
    } else {
      result.color = toArgb(blend(color, fill));
    }
  }

  // borders: the shorthand, then the all-sides longhands, then each side's
  // shorthand, then each side's longhands; a later one overrides an earlier
  const sides: BorderSideInput[] = [0, 1, 2, 3].map(() => ({
    width: undefined,
    style: undefined,
    color: undefined,
  }));
  const applyShorthand = (key: string, indexes: number[]) => {
    if (!has(key)) {
      return;
    }
    const value = get(key);
    const parsed =
      typeof value === 'string' || typeof value === 'number'
        ? parseBorderShorthand(value)
        : null;
    if (!parsed) {
      result.dropped++;
      return;
    }
    for (const index of indexes) {
      sides[index] = {
        width: parsed.width,
        style: parsed.style,
        color: parsed.color,
      };
    }
  };
  const applyLonghand = (
    key: string,
    indexes: number[],
    part: 'width' | 'style' | 'color',
  ) => {
    if (!has(key)) {
      return;
    }
    const value = get(key);
    const values =
      typeof value === 'string' || typeof value === 'number'
        ? indexes.length === 1
          ? [value]
          : boxValues(value)
        : null;
    if (!values) {
      result.dropped++;
      return;
    }
    const parsed: (number | string | Rgba)[] = [];
    for (const item of values) {
      const one =
        part === 'width'
          ? parseBorderWidth(item)
          : part === 'style'
          ? typeof item === 'string' &&
            BORDER_STYLES.indexOf(item.trim().toLowerCase()) !== -1
            ? item.trim().toLowerCase()
            : null
          : parseCssColor(item);
      if (one === null) {
        result.dropped++;
        return;
      }
      parsed.push(one);
    }
    indexes.forEach((index, i) => {
      (sides[index] as Record<string, unknown>)[part] = parsed[i];
    });
  };
  applyShorthand('border', [0, 1, 2, 3]);
  applyLonghand('borderWidth', [0, 1, 2, 3], 'width');
  applyLonghand('borderStyle', [0, 1, 2, 3], 'style');
  applyLonghand('borderColor', [0, 1, 2, 3], 'color');
  for (let i = 0; i < 4; i++) {
    applyShorthand('border' + SIDE_NAMES[i], [i]);
  }
  for (let i = 0; i < 4; i++) {
    applyLonghand('border' + SIDE_NAMES[i] + 'Width', [i], 'width');
    applyLonghand('border' + SIDE_NAMES[i] + 'Style', [i], 'style');
    applyLonghand('border' + SIDE_NAMES[i] + 'Color', [i], 'color');
  }
  const encoded = sides.map((side) => {
    const excelStyle = excelBorderStyle(side);
    if (!excelStyle) {
      return '';
    }
    // no colour: currentColor, the text colour
    const color = side.color ? toArgb(blend(side.color, fill)) : result.color;
    return excelStyle + ':' + color;
  });
  result.top = encoded[0];
  result.right = encoded[1];
  result.bottom = encoded[2];
  result.left = encoded[3];
  return result;
}

/**
 * A copy without the top and / or bottom border: the inner edges of a
 * header box are never drawn.
 */
export function withoutEdges(
  style: MappedStyle,
  top: boolean,
  bottom: boolean,
): MappedStyle {
  if ((!top || !style.top) && (!bottom || !style.bottom)) {
    return style;
  }
  const copy: MappedStyle = { ...style };
  if (top) {
    copy.top = '';
  }
  if (bottom) {
    copy.bottom = '';
  }
  return copy;
}

// ---------------------------------------------------------------- registry

export const MAX_CELL_FORMATS = 60000;
export const MAX_FONTS = 512;
const FIRST_CUSTOM_FORMAT = 164;
// Excel documents 200 to 250 number formats per workbook, depending on the
// language version: past 200 custom codes, a new code is dropped
// (format-dropped) and the cell keeps its default format
const MAX_CUSTOM_FORMATS = 200;
const MAX_INDENT = 250;

const FONT_0 =
  '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>';
const FILL_NONE = '<fill><patternFill patternType="none"/></fill>';
const FILL_GRAY = '<fill><patternFill patternType="gray125"/></fill>';
const BORDER_NONE =
  '<border><left/><right/><top/><bottom/><diagonal/></border>';

function colorElement(argb: string) {
  return argb ? '<color rgb="' + argb + '"/>' : '<color auto="1"/>';
}

function fontKey(style: MappedStyle) {
  if (
    !style.bold &&
    !style.italic &&
    !style.underline &&
    !style.strike &&
    !style.size &&
    !style.color
  ) {
    return '';
  }
  return (
    (style.bold ? 'b' : '') +
    (style.italic ? 'i' : '') +
    (style.strike ? 's' : '') +
    (style.underline ? 'u' : '') +
    '|' +
    style.size +
    '|' +
    style.color
  );
}

function fontXml(style: MappedStyle) {
  return (
    '<font>' +
    (style.bold ? '<b/>' : '') +
    (style.italic ? '<i/>' : '') +
    (style.strike ? '<strike/>' : '') +
    (style.underline ? '<u/>' : '') +
    '<sz val="' +
    (style.size || 11) +
    '"/>' +
    (style.color ? '<color rgb="' + style.color + '"/>' : '') +
    '<name val="Calibri"/><family val="2"/></font>'
  );
}

function borderSideXml(name: string, side: string) {
  if (!side) {
    return '<' + name + '/>';
  }
  const colon = side.indexOf(':');
  return (
    '<' +
    name +
    ' style="' +
    side.slice(0, colon) +
    '">' +
    colorElement(side.slice(colon + 1)) +
    '</' +
    name +
    '>'
  );
}

function borderKey(style: MappedStyle) {
  if (!style.left && !style.right && !style.top && !style.bottom) {
    return '';
  }
  return style.left + '|' + style.right + '|' + style.top + '|' + style.bottom;
}

function borderXml(style: MappedStyle) {
  return (
    '<border>' +
    borderSideXml('left', style.left) +
    borderSideXml('right', style.right) +
    borderSideXml('top', style.top) +
    borderSideXml('bottom', style.bottom) +
    '<diagonal/></border>'
  );
}

type StyleEntry = {
  font: number;
  fill: number;
  border: number;
  horizontal: string;
  vertical: string;
  wrap: boolean;
};

type ObjectEntry = { id: number; dropped: number };

/**
 * Dedupes everything styles.xml holds. Style ids (the font / fill / border /
 * alignment part of a cell format, 0 = none) and cell format ids (xf, what a
 * cell's `s` attribute names) are separate: a cell format is a style id plus
 * a number format and an indent.
 */
export class StyleRegistry {
  private fonts: string[] = [FONT_0];
  private fontIds = new Map<string, number>();
  private fills: string[] = [FILL_NONE, FILL_GRAY];
  private fillIds = new Map<string, number>();
  private borders: string[] = [BORDER_NONE];
  private borderIds = new Map<string, number>();
  private numFmts: string[] = [];
  private numFmtIds = new Map<string, number>();
  private styles: StyleEntry[] = [
    { font: 0, fill: 0, border: 0, horizontal: '', vertical: '', wrap: false },
  ];
  private styleIds = new Map<string, number>();
  private objects = new WeakMap<object, ObjectEntry>();
  private xfs: string[] = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  ];
  private xfIds = new Map<number, number>();

  /**
   * The style id of a CSS style, cached by object. `dropped` is how many of
   * its properties couldn't be mapped; id 0 with `dropped > 0` also when the
   * font cap was reached.
   */
  styleFor(style: ExportCellStyle): ObjectEntry {
    let entry = this.objects.get(style);
    if (!entry) {
      const mapped = mapCssStyle(style);
      const id = this.styleForMapped(mapped);
      entry = {
        id: id < 0 ? 0 : id,
        dropped: mapped.dropped + (id < 0 ? 1 : 0),
      };
      this.objects.set(style, entry);
    }
    return entry;
  }

  /**
   * The style id of a mapped style; -1 when it needs a new font past
   * Excel's 512.
   */
  styleForMapped(style: MappedStyle): number {
    const fKey = fontKey(style);
    let font = fKey ? this.fontIds.get(fKey) : 0;
    if (font === undefined) {
      if (this.fonts.length >= MAX_FONTS) {
        return -1;
      }
      font = this.fonts.length;
      this.fonts.push(fontXml(style));
      this.fontIds.set(fKey, font);
    }
    let fill = style.fill ? this.fillIds.get(style.fill) : 0;
    if (fill === undefined) {
      fill = this.fills.length;
      this.fills.push(
        '<fill><patternFill patternType="solid"><fgColor rgb="' +
          style.fill +
          '"/><bgColor indexed="64"/></patternFill></fill>',
      );
      this.fillIds.set(style.fill, fill);
    }
    const bKey = borderKey(style);
    let border = bKey ? this.borderIds.get(bKey) : 0;
    if (border === undefined) {
      border = this.borders.length;
      this.borders.push(borderXml(style));
      this.borderIds.set(bKey, border);
    }
    const key =
      font +
      '|' +
      fill +
      '|' +
      border +
      '|' +
      style.horizontal +
      '|' +
      style.vertical +
      '|' +
      (style.wrap ? 1 : 0);
    let id = this.styleIds.get(key);
    if (id === undefined) {
      if (
        !font &&
        !fill &&
        !border &&
        !style.horizontal &&
        !style.vertical &&
        !style.wrap
      ) {
        id = 0;
      } else {
        id = this.styles.length;
        this.styles.push({
          font,
          fill,
          border,
          horizontal: style.horizontal,
          vertical: style.vertical,
          wrap: style.wrap,
        });
      }
      this.styleIds.set(key, id);
    }
    return id;
  }

  /**
   * The id of a custom number format (from 164), the code written verbatim.
   * -1 past the registry's cap.
   */
  numFmtFor(code: string): number {
    let id = this.numFmtIds.get(code);
    if (id === undefined) {
      if (this.numFmts.length >= MAX_CUSTOM_FORMATS) {
        return -1;
      }
      id = FIRST_CUSTOM_FORMAT + this.numFmts.length;
      this.numFmts.push(code);
      this.numFmtIds.set(code, id);
    }
    return id;
  }

  /**
   * The cell format of a style id, a number format id and an indent; -1
   * when it would be a new cell format past the cap of 60,000 (the caller
   * then keeps the number format and drops the style).
   */
  xfFor(styleId: number, numFmtId: number, indent: number): number {
    indent = indent > 0 ? Math.min(Math.floor(indent), MAX_INDENT) : 0;
    const key = (styleId * 65536 + numFmtId) * 256 + indent;
    if (key === 0) {
      return 0;
    }
    let xf = this.xfIds.get(key);
    if (xf === undefined) {
      if (
        this.xfs.length >= MAX_CELL_FORMATS &&
        (styleId !== 0 || indent !== 0)
      ) {
        return -1;
      }
      const style = this.styles[styleId];
      let horizontal = style.horizontal;
      if (indent) {
        if (!horizontal) {
          horizontal = 'left';
        } else if (horizontal !== 'left' && horizontal !== 'right') {
          // Excel applies an indent to left and right alignment only
          indent = 0;
        }
      }
      const alignment = horizontal || style.vertical || style.wrap || indent;
      xf = this.xfs.length;
      this.xfs.push(
        '<xf numFmtId="' +
          numFmtId +
          '" fontId="' +
          style.font +
          '" fillId="' +
          style.fill +
          '" borderId="' +
          style.border +
          '" xfId="0"' +
          (numFmtId ? ' applyNumberFormat="1"' : '') +
          (style.font ? ' applyFont="1"' : '') +
          (style.fill ? ' applyFill="1"' : '') +
          (style.border ? ' applyBorder="1"' : '') +
          (alignment
            ? ' applyAlignment="1"><alignment' +
              (horizontal ? ' horizontal="' + horizontal + '"' : '') +
              (style.vertical ? ' vertical="' + style.vertical + '"' : '') +
              (style.wrap ? ' wrapText="1"' : '') +
              (indent ? ' indent="' + indent + '"' : '') +
              '/></xf>'
            : '/>'),
      );
      this.xfIds.set(key, xf);
    }
    return xf;
  }

  get cellFormatCount() {
    return this.xfs.length;
  }

  toXml(): string {
    let xml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    if (this.numFmts.length) {
      xml += '<numFmts count="' + this.numFmts.length + '">';
      for (let i = 0; i < this.numFmts.length; i++) {
        xml +=
          '<numFmt numFmtId="' +
          (FIRST_CUSTOM_FORMAT + i) +
          '" formatCode="' +
          escapeXmlAttribute(this.numFmts[i]) +
          '"/>';
      }
      xml += '</numFmts>';
    }
    xml +=
      '<fonts count="' +
      this.fonts.length +
      '">' +
      this.fonts.join('') +
      '</fonts>';
    xml +=
      '<fills count="' +
      this.fills.length +
      '">' +
      this.fills.join('') +
      '</fills>';
    xml +=
      '<borders count="' +
      this.borders.length +
      '">' +
      this.borders.join('') +
      '</borders>';
    xml +=
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>';
    xml +=
      '<cellXfs count="' +
      this.xfs.length +
      '">' +
      this.xfs.join('') +
      '</cellXfs>';
    xml +=
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>';
    xml += '</styleSheet>';
    return xml;
  }
}

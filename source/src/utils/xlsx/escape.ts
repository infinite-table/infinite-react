// XML escaping for SpreadsheetML.
//
// Cell text (and formulas, which use the same string type) goes through
// escapeCellText: Excel reads `_xHHHH_` as an escaped UTF-16 unit, so
//  - a literal `_xHHHH_` gets `_x005F` in front (an escaped underscore);
//  - characters XML 1.0 can't hold (U+0000-0008, 000B, 000C, 000E-001F,
//    FFFE, FFFF and lone surrogates) and CR are written as `_xHHHH_`;
//  - tab and LF are kept.
// Attribute values (sheet names, defined names, link targets, format codes)
// go through escapeXmlAttribute.

const CELL_SPECIAL_TEST =
  /[\x00-\x08\x0B\x0C\x0E-\x1F\r\uD800-\uDFFF￾￿]|_x[0-9A-Fa-f]{4}_/;
const CELL_SPECIAL =
  /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\x00-\x08\x0B\x0C\x0E-\x1F\r\uD800-\uDFFF￾￿]|_x[0-9A-Fa-f]{4}_/g;
const TEXT_TEST = /[&<>]/;
const TEXT_ALL = /[&<>]/g;
const ATTRIBUTE_TEST = /[&<>"\t\n\r]/;
const ATTRIBUTE_ALL = /[&<>"\t\n\r]/g;
const ATTRIBUTE_CONTROL = /[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/g;
const EDGE_WHITESPACE = /^[ \t\n\r]|[ \t\n\r]$/;

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  '\t': '&#9;',
  '\n': '&#10;',
  '\r': '&#13;',
};

function toEntity(char: string): string {
  return ENTITIES[char];
}

function hex4(code: number): string {
  return ('000' + code.toString(16).toUpperCase()).slice(-4);
}

function toCellEscape(match: string): string {
  if (match.length === 2) {
    // a surrogate pair: a valid character
    return match;
  }
  if (match.length === 1) {
    return '_x' + hex4(match.charCodeAt(0)) + '_';
  }
  // a literal _xHHHH_
  return '_x005F' + match;
}

/**
 * Escapes `&`, `<` and `>` for element content.
 */
export function escapeXmlText(text: string): string {
  return TEXT_TEST.test(text) ? text.replace(TEXT_ALL, toEntity) : text;
}

/**
 * Escapes text for a double-quoted attribute value: `&`, `<`, `>`, `"`, and
 * tab / LF / CR as character references (an attribute's whitespace is
 * normalised otherwise). Characters XML can't hold at all are removed.
 */
export function escapeXmlAttribute(text: string): string {
  text = text.replace(ATTRIBUTE_CONTROL, '');
  return ATTRIBUTE_TEST.test(text)
    ? text.replace(ATTRIBUTE_ALL, toEntity)
    : text;
}

const LITERAL_ESCAPE = /_x[0-9A-Fa-f]{4}_/g;

/**
 * Escapes an attribute of the ST_Xstring type (the names and captions of a
 * PivotTable): Excel decodes `_xHHHH_` in those too, so a literal one gets
 * `_x005F` in front.
 */
export function escapeXstringAttribute(text: string): string {
  return escapeXmlAttribute(text.replace(LITERAL_ESCAPE, '_x005F$&'));
}

/**
 * Escapes cell text (shared strings, inline strings, formula results and
 * formulas) for element content, with Excel's `_xHHHH_` rules.
 */
export function escapeCellText(text: string): string {
  if (CELL_SPECIAL_TEST.test(text)) {
    text = text.replace(CELL_SPECIAL, toCellEscape);
  }
  return escapeXmlText(text);
}

/**
 * True when a `<t>` holding this text needs `xml:space="preserve"`.
 */
export function needsSpacePreserve(text: string): boolean {
  return EDGE_WHITESPACE.test(text);
}

/**
 * `<t>…</t>` for cell text, with `xml:space="preserve"` when the text starts
 * or ends with whitespace.
 */
export function textElement(text: string): string {
  return needsSpacePreserve(text)
    ? '<t xml:space="preserve">' + escapeCellText(text) + '</t>'
    : '<t>' + escapeCellText(text) + '</t>';
}

export const MAX_CELL_TEXT = 32767;

/**
 * Cuts text to Excel's 32,767 UTF-16 units, never inside a surrogate pair.
 * Returns the text unchanged when it fits.
 */
export function cutCellText(text: string): string {
  if (text.length <= MAX_CELL_TEXT) {
    return text;
  }
  let end = MAX_CELL_TEXT;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    end--;
  }
  return text.slice(0, end);
}

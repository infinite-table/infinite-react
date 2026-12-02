// A test-only .xlsx reader: it unzips with node:zlib, checks every part is
// well-formed XML, and returns the parts as strings plus, per sheet, a cell
// map with shared strings and cell formats resolved. It is exported from no
// package entry.

import * as zlib from 'node:zlib';

/**
 * node:zlib's CRC-32 (Node 22.2+), else a plain bit-by-bit one: either way
 * not the writer's own code.
 */
function zlibCrc32(bytes: Uint8Array): number {
  const native = (zlib as unknown as { crc32?: (data: Uint8Array) => number })
    .crc32;
  if (native) {
    return native(bytes);
  }
  let crc = -1;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return ~crc >>> 0;
}

// ---------------------------------------------------------------- XML

export type XmlNode = {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  /**
   * The node's own text (its text children joined), entities decoded.
   */
  text: string;
};

const NAME = /^[A-Za-z_][\w.:-]*/;
const INVALID_XML_CHAR = /[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]/;

function decodeEntities(text: string, where: string): string {
  return text.replace(
    /&(#x[0-9A-Fa-f]+|#[0-9]+|amp|lt|gt|quot|apos);?/g,
    (match, body: string) => {
      if (!match.endsWith(';')) {
        throw new Error('Unterminated entity ' + match + ' in ' + where);
      }
      switch (body) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        default:
          return String.fromCodePoint(
            body[1] === 'x'
              ? parseInt(body.slice(2), 16)
              : parseInt(body.slice(1), 10),
          );
      }
    },
  );
}

/**
 * Parses XML into a tree and throws on anything that isn't well-formed:
 * unclosed or mismatched tags, a raw `<` or `&` in text, duplicate
 * attributes, characters XML 1.0 forbids, more than one root.
 */
export function parseXml(xml: string, where = 'xml'): XmlNode {
  if (INVALID_XML_CHAR.test(xml)) {
    throw new Error('Invalid XML character in ' + where);
  }
  let i = 0;
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  const fail = (message: string): never => {
    throw new Error(message + ' at ' + i + ' in ' + where);
  };
  if (xml.startsWith('<?xml')) {
    const end = xml.indexOf('?>');
    if (end === -1) {
      fail('Unclosed declaration');
    }
    i = end + 2;
  }
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    const textEnd = lt === -1 ? xml.length : lt;
    if (textEnd > i) {
      const raw = xml.slice(i, textEnd);
      if (
        raw.includes('&') &&
        /&(?!(#x[0-9A-Fa-f]+|#[0-9]+|amp|lt|gt|quot|apos);)/.test(raw)
      ) {
        fail('Raw & in text');
      }
      if (stack.length) {
        stack[stack.length - 1].text += decodeEntities(raw, where);
      } else if (raw.trim()) {
        fail('Text outside the root');
      }
    }
    if (lt === -1) {
      break;
    }
    i = lt;
    if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i);
      if (end === -1) {
        fail('Unclosed comment');
      }
      i = end + 3;
      continue;
    }
    if (xml.startsWith('</', i)) {
      const end = xml.indexOf('>', i);
      const name = xml.slice(i + 2, end).trim();
      const open = stack.pop();
      if (!open || open.name !== name) {
        fail('Mismatched </' + name + '>');
      }
      i = end + 1;
      continue;
    }
    i++;
    const nameMatch = NAME.exec(xml.slice(i, i + 200));
    if (!nameMatch) {
      fail('Bad tag name');
    }
    const node: XmlNode = {
      name: nameMatch![0],
      attrs: {},
      children: [],
      text: '',
    };
    i += node.name.length;
    for (;;) {
      while (/\s/.test(xml[i])) {
        i++;
      }
      if (xml.startsWith('/>', i)) {
        i += 2;
        attach(node, false);
        break;
      }
      if (xml[i] === '>') {
        i++;
        attach(node, true);
        break;
      }
      const attr = NAME.exec(xml.slice(i, i + 200));
      if (!attr) {
        fail('Bad attribute');
      }
      const attrName = attr![0];
      i += attrName.length;
      while (/\s/.test(xml[i])) {
        i++;
      }
      if (xml[i] !== '=') {
        fail('Expected =');
      }
      i++;
      while (/\s/.test(xml[i])) {
        i++;
      }
      const quote = xml[i];
      if (quote !== '"' && quote !== "'") {
        fail('Expected a quote');
      }
      const end = xml.indexOf(quote, i + 1);
      if (end === -1) {
        fail('Unclosed attribute');
      }
      const raw = xml.slice(i + 1, end);
      if (raw.includes('<')) {
        fail('< in attribute');
      }
      if (attrName in node.attrs) {
        fail('Duplicate attribute ' + attrName);
      }
      node.attrs[attrName] = decodeEntities(raw, where);
      i = end + 1;
    }
  }
  if (stack.length) {
    throw new Error(
      'Unclosed <' + stack[stack.length - 1].name + '> in ' + where,
    );
  }
  if (!root) {
    throw new Error('No root element in ' + where);
  }
  return root;

  function attach(node: XmlNode, open: boolean) {
    if (stack.length) {
      stack[stack.length - 1].children.push(node);
    } else if (root) {
      fail('More than one root');
    } else {
      root = node;
    }
    if (open) {
      stack.push(node);
    }
  }
}

export function child(
  node: XmlNode | undefined,
  name: string,
): XmlNode | undefined {
  return node ? node.children.find((item) => item.name === name) : undefined;
}

export function children(node: XmlNode | undefined, name: string): XmlNode[] {
  return node ? node.children.filter((item) => item.name === name) : [];
}

export function descendants(
  node: XmlNode,
  name: string,
  out: XmlNode[] = [],
): XmlNode[] {
  for (const item of node.children) {
    if (item.name === name) {
      out.push(item);
    }
    descendants(item, name, out);
  }
  return out;
}

/**
 * Excel's `_xHHHH_` escapes decoded.
 */
export function decodeExcelEscapes(text: string): string {
  return text.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

// ---------------------------------------------------------------- zip

export type ZipEntryInfo = {
  name: string;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  size: number;
  offset: number;
};

function readZip(bytes: Uint8Array): {
  entries: ZipEntryInfo[];
  data: Record<string, Uint8Array>;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error('No end of central directory');
  }
  const count = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  let offset = view.getUint32(eocd + 16, true);
  if (offset + centralSize !== eocd) {
    throw new Error(
      'The central directory does not end where the end record starts',
    );
  }
  const entries: ZipEntryInfo[] = [];
  const data: Record<string, Uint8Array> = {};
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let n = 0; n < count; n++) {
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error('Bad central directory record');
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const local = view.getUint32(offset + 42, true);
    const name = decoder.decode(
      bytes.subarray(offset + 46, offset + 46 + nameLength),
    );
    offset += 46 + nameLength + extraLength + commentLength;

    if (view.getUint32(local, true) !== 0x04034b50) {
      throw new Error('Bad local header for ' + name);
    }
    const localFlags = view.getUint16(local + 6, true);
    if (localFlags & 8) {
      throw new Error('Data descriptor used for ' + name);
    }
    if (
      view.getUint16(local + 8, true) !== method ||
      view.getUint32(local + 14, true) !== crc ||
      view.getUint32(local + 18, true) !== compressedSize ||
      view.getUint32(local + 22, true) !== size
    ) {
      throw new Error('Local header and central directory differ for ' + name);
    }
    const localName = view.getUint16(local + 26, true);
    const localExtra = view.getUint16(local + 28, true);
    const start = local + 30 + localName + localExtra;
    const raw = bytes.subarray(start, start + compressedSize);
    let content: Uint8Array;
    if (method === 0) {
      content = raw;
    } else if (method === 8) {
      content = new Uint8Array(zlib.inflateRawSync(raw));
    } else {
      throw new Error('Unknown compression method ' + method + ' for ' + name);
    }
    if (content.length !== size) {
      throw new Error('Size mismatch for ' + name);
    }
    if (zlibCrc32(content) >>> 0 !== crc) {
      throw new Error('CRC mismatch for ' + name);
    }
    if (data[name]) {
      throw new Error('Duplicate entry ' + name);
    }
    data[name] = content;
    entries.push({
      name,
      method,
      flags,
      crc,
      compressedSize,
      size,
      offset: local,
    });
  }
  return { entries, data };
}

// ---------------------------------------------------------------- styles

export type ReadFont = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  size: number;
  color: string;
  name: string;
};

export type ReadStyle = {
  xf: number;
  numFmtId: number;
  /**
   * The format code; for built-in ids, 'General' for 0 and '#<id>' for the
   * others.
   */
  numFmt: string;
  font: ReadFont;
  /**
   * The solid fill colour (ARGB), or '' for none.
   */
  fill: string;
  border: { left: string; right: string; top: string; bottom: string };
  alignment: Record<string, string>;
};

const BUILTIN_DATE_FORMATS = [14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47];

/**
 * True for a number format that shows a date or time.
 */
export function isDateFormat(numFmtId: number, code: string): boolean {
  if (numFmtId < 164) {
    return BUILTIN_DATE_FORMATS.includes(numFmtId);
  }
  const stripped = code.replace(
    /"[^"]*"|\\.|_.|\*.|\[(?![hms]+\])[^\]]*\]/gi,
    '',
  );
  const section = stripped.split(';')[0];
  return /[ymdhs]/i.test(
    section.replace(/general/gi, '').replace(/[eE][+-]/g, ''),
  );
}

// ---------------------------------------------------------------- workbook

export type ReadCell = {
  ref: string;
  /**
   * The t attribute ('' when there is none).
   */
  t: string;
  /**
   * The raw <v> text, '' when absent.
   */
  v: string;
  s: number;
  f?: string;
  /**
   * For text cells (shared, inline, formula string): the text, escapes
   * decoded.
   */
  text?: string;
  /**
   * The typed value as a reader sees it: a number, a boolean, a string,
   * or null for no value.
   */
  value: number | boolean | string | null;
  /**
   * 'number', 'date' (a number with a date format), 'boolean', 'text', or
   * 'empty'.
   */
  type: 'number' | 'date' | 'boolean' | 'text' | 'empty';
  style: ReadStyle;
};

export type ReadSheet = {
  name: string;
  path: string;
  xml: string;
  root: XmlNode;
  cells: Record<string, ReadCell>;
  merges: string[];
  pane: Record<string, string> | null;
  selections: Record<string, string>[];
  autoFilter: string | null;
  rows: Record<number, Record<string, string>>;
  cols: Record<string, string>[];
  hyperlinks: { ref: string; target?: string; location?: string }[];
  sheetFormatPr: Record<string, string>;
  outlinePr: Record<string, string> | null;
  dimension: string | null;
  ignoredErrors: Record<string, string>[];
  /**
   * The names of the child elements of <worksheet>, in order.
   */
  elementOrder: string[];
};

export type ReadWorkbook = {
  entries: ZipEntryInfo[];
  parts: Record<string, string>;
  xml: Record<string, XmlNode>;
  sharedStrings: string[];
  styles: ReadStyle[];
  sheets: ReadSheet[];
  definedNames: {
    name: string;
    localSheetId?: string;
    hidden?: string;
    value: string;
  }[];
};

function resolveTarget(base: string, target: string): string {
  if (target.startsWith('/')) {
    return target.slice(1);
  }
  const parts = base.split('/').filter(Boolean);
  for (const segment of target.split('/')) {
    if (segment === '..') {
      parts.pop();
    } else if (segment !== '.') {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

/**
 * The folder a .rels part describes: 'xl/_rels/workbook.xml.rels' → 'xl'.
 */
export function relsSourceFolder(relsPath: string): string {
  const folder = relsPath.slice(0, relsPath.lastIndexOf('_rels/'));
  return folder.replace(/\/$/, '');
}

export function readRelationships(
  book: { xml: Record<string, XmlNode> },
  relsPath: string,
) {
  const node = book.xml[relsPath];
  return children(node, 'Relationship').map((rel) => ({
    id: rel.attrs.Id,
    type: rel.attrs.Type,
    target: rel.attrs.Target,
    external: rel.attrs.TargetMode === 'External',
    resolved:
      rel.attrs.TargetMode === 'External'
        ? rel.attrs.Target
        : resolveTarget(relsSourceFolder(relsPath), rel.attrs.Target),
  }));
}

function textOf(node: XmlNode | undefined): string {
  if (!node) {
    return '';
  }
  // an inline or shared string: <t> or rich-text runs <r><t>
  const direct = child(node, 't');
  if (direct) {
    return direct.text;
  }
  return children(node, 'r')
    .map((run) => (child(run, 't') || { text: '' }).text)
    .join('');
}

function readStyles(root: XmlNode | undefined): ReadStyle[] {
  if (!root) {
    return [];
  }
  const codes = new Map<number, string>();
  for (const fmt of children(child(root, 'numFmts'), 'numFmt')) {
    codes.set(Number(fmt.attrs.numFmtId), fmt.attrs.formatCode);
  }
  const fonts = children(child(root, 'fonts'), 'font').map(
    (font): ReadFont => ({
      bold: !!child(font, 'b'),
      italic: !!child(font, 'i'),
      underline: !!child(font, 'u'),
      strike: !!child(font, 'strike'),
      size: Number((child(font, 'sz') || { attrs: { val: '11' } }).attrs.val),
      color:
        (child(font, 'color') || { attrs: {} as Record<string, string> }).attrs
          .rgb || '',
      name: (child(font, 'name') || { attrs: { val: '' } }).attrs.val,
    }),
  );
  const fills = children(child(root, 'fills'), 'fill').map((fill) => {
    const pattern = child(fill, 'patternFill');
    if (!pattern || pattern.attrs.patternType !== 'solid') {
      return '';
    }
    return (
      (child(pattern, 'fgColor') || { attrs: {} as Record<string, string> })
        .attrs.rgb || ''
    );
  });
  const borders = children(child(root, 'borders'), 'border').map((border) => {
    const side = (name: string) => {
      const node = child(border, name);
      if (!node || !node.attrs.style) {
        return '';
      }
      const color = child(node, 'color');
      return node.attrs.style + ':' + (color ? color.attrs.rgb || 'auto' : '');
    };
    return {
      left: side('left'),
      right: side('right'),
      top: side('top'),
      bottom: side('bottom'),
    };
  });
  return children(child(root, 'cellXfs'), 'xf').map((xf, index): ReadStyle => {
    const numFmtId = Number(xf.attrs.numFmtId || 0);
    return {
      xf: index,
      numFmtId,
      numFmt:
        numFmtId === 0 ? 'General' : codes.get(numFmtId) ?? '#' + numFmtId,
      font: fonts[Number(xf.attrs.fontId || 0)],
      fill: fills[Number(xf.attrs.fillId || 0)],
      border: borders[Number(xf.attrs.borderId || 0)],
      alignment: { ...(child(xf, 'alignment') || { attrs: {} }).attrs },
    };
  });
}

/**
 * Reads an .xlsx file (bytes or a Blob).
 */
export async function readXlsxBlob(blob: Blob): Promise<ReadWorkbook> {
  return readXlsx(new Uint8Array(await blob.arrayBuffer()));
}

export function readXlsx(bytes: Uint8Array): ReadWorkbook {
  const { entries, data } = readZip(bytes);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parts: Record<string, string> = {};
  const xml: Record<string, XmlNode> = {};
  for (const name of Object.keys(data)) {
    parts[name] = decoder.decode(data[name]);
    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      xml[name] = parseXml(parts[name], name);
    }
  }
  const book: ReadWorkbook = {
    entries,
    parts,
    xml,
    sharedStrings: [],
    styles: [],
    sheets: [],
    definedNames: [],
  };
  const officeDocument = readRelationships(book, '_rels/.rels').find((rel) =>
    rel.type.endsWith('/officeDocument'),
  );
  if (!officeDocument) {
    throw new Error('No officeDocument relationship');
  }
  const workbookPath = officeDocument.resolved;
  const workbook = xml[workbookPath];
  const workbookFolder = workbookPath.slice(0, workbookPath.lastIndexOf('/'));
  const relsPath =
    workbookFolder +
    '/_rels/' +
    workbookPath.slice(workbookFolder.length + 1) +
    '.rels';
  const rels = readRelationships(book, relsPath);
  const byType = (suffix: string) =>
    rels.find((rel) => rel.type.endsWith(suffix));
  const sst = byType('/sharedStrings');
  if (sst) {
    book.sharedStrings = children(xml[sst.resolved], 'si').map((si) =>
      decodeExcelEscapes(textOf(si)),
    );
  }
  const stylesRel = byType('/styles');
  book.styles = readStyles(stylesRel ? xml[stylesRel.resolved] : undefined);
  book.definedNames = children(
    child(workbook, 'definedNames'),
    'definedName',
  ).map((node) => ({
    ...node.attrs,
    name: node.attrs.name,
    value: node.text,
  }));

  for (const sheetNode of children(child(workbook, 'sheets'), 'sheet')) {
    const rel = rels.find((item) => item.id === sheetNode.attrs['r:id']);
    if (!rel) {
      throw new Error('No relationship for sheet ' + sheetNode.attrs.name);
    }
    const path = rel.resolved;
    const root = xml[path];
    const sheetRelsPath = path.replace(/([^/]+)$/, '_rels/$1.rels');
    const sheetRels = xml[sheetRelsPath]
      ? readRelationships(book, sheetRelsPath)
      : [];
    const cells: Record<string, ReadCell> = {};
    const rows: Record<number, Record<string, string>> = {};
    for (const row of children(child(root, 'sheetData'), 'row')) {
      rows[Number(row.attrs.r)] = row.attrs;
      for (const c of children(row, 'c')) {
        const t = c.attrs.t || '';
        const vNode = child(c, 'v');
        const v = vNode ? vNode.text : '';
        const fNode = child(c, 'f');
        const s = Number(c.attrs.s || 0);
        const style = book.styles[s];
        let text: string | undefined;
        let value: ReadCell['value'] = null;
        let type: ReadCell['type'] = 'empty';
        if (t === 's') {
          text = book.sharedStrings[Number(v)];
          value = text;
          type = 'text';
        } else if (t === 'inlineStr') {
          text = decodeExcelEscapes(textOf(child(c, 'is')));
          value = text;
          type = 'text';
        } else if (t === 'str') {
          text = decodeExcelEscapes(v);
          value = text;
          type = 'text';
        } else if (t === 'b') {
          value = v === '1';
          type = 'boolean';
        } else if (vNode) {
          value = Number(v);
          type =
            style && isDateFormat(style.numFmtId, style.numFmt)
              ? 'date'
              : 'number';
        }
        cells[c.attrs.r] = {
          ref: c.attrs.r,
          t,
          v,
          s,
          ...(fNode ? { f: decodeExcelEscapes(fNode.text) } : null),
          ...(text !== undefined ? { text } : null),
          value,
          type,
          style,
        };
      }
    }
    const sheetView = child(child(root, 'sheetViews'), 'sheetView');
    const pane = child(sheetView, 'pane');
    const autoFilter = child(root, 'autoFilter');
    const dimension = child(root, 'dimension');
    const outlinePr = child(child(root, 'sheetPr'), 'outlinePr');
    book.sheets.push({
      name: sheetNode.attrs.name,
      path,
      xml: parts[path],
      root,
      cells,
      merges: children(child(root, 'mergeCells'), 'mergeCell').map(
        (node) => node.attrs.ref,
      ),
      pane: pane ? pane.attrs : null,
      selections: children(sheetView, 'selection').map((node) => node.attrs),
      autoFilter: autoFilter ? autoFilter.attrs.ref : null,
      rows,
      cols: children(child(root, 'cols'), 'col').map((node) => node.attrs),
      hyperlinks: children(child(root, 'hyperlinks'), 'hyperlink').map(
        (node) => {
          const target = node.attrs['r:id']
            ? (
                sheetRels.find((item) => item.id === node.attrs['r:id']) || {
                  target: undefined,
                }
              ).target
            : undefined;
          return {
            ref: node.attrs.ref,
            ...(target !== undefined ? { target } : null),
            ...(node.attrs.location !== undefined
              ? { location: node.attrs.location }
              : null),
          };
        },
      ),
      sheetFormatPr: (
        child(root, 'sheetFormatPr') || { attrs: {} as Record<string, string> }
      ).attrs,
      outlinePr: outlinePr ? outlinePr.attrs : null,
      dimension: dimension ? dimension.attrs.ref : null,
      ignoredErrors: children(child(root, 'ignoredErrors'), 'ignoredError').map(
        (node) => node.attrs,
      ),
      elementOrder: root.children.map((node) => node.name),
    });
  }
  return book;
}

// ---------------------------------------------------------------- invariants

const COUNTED: [string, string, string][] = [
  ['styles', 'numFmts', 'numFmt'],
  ['styles', 'fonts', 'font'],
  ['styles', 'fills', 'fill'],
  ['styles', 'borders', 'border'],
  ['styles', 'cellStyleXfs', 'xf'],
  ['styles', 'cellXfs', 'xf'],
  ['styles', 'cellStyles', 'cellStyle'],
];

/**
 * The rules an XSD can't check. Returns the problems found (none: []).
 *  - every count attribute equals its number of children;
 *  - every style index and shared-string index is in range;
 *  - every relationship target and content-type override names a part, and
 *    every part has a content type;
 *  - rows and cells are in order and each cell is in its row.
 */
export function checkInvariants(book: ReadWorkbook): string[] {
  const problems: string[] = [];
  const partNames = new Set(Object.keys(book.parts));

  // counts
  const stylesPath = Object.keys(book.xml).find((name) =>
    name.endsWith('styles.xml'),
  );
  const styles = stylesPath ? book.xml[stylesPath] : undefined;
  for (const [, parent, item] of COUNTED) {
    const node = child(styles, parent);
    if (node && Number(node.attrs.count) !== children(node, item).length) {
      problems.push(
        parent +
          ' count ' +
          node.attrs.count +
          ' but ' +
          children(node, item).length +
          ' children',
      );
    }
  }
  const fonts = children(child(styles, 'fonts'), 'font').length;
  const fills = children(child(styles, 'fills'), 'fill').length;
  const borders = children(child(styles, 'borders'), 'border').length;
  const customFormats = new Set(
    children(child(styles, 'numFmts'), 'numFmt').map((node) =>
      Number(node.attrs.numFmtId),
    ),
  );
  children(child(styles, 'cellXfs'), 'xf').forEach((xf, index) => {
    if (Number(xf.attrs.fontId) >= fonts) {
      problems.push('xf ' + index + ' fontId out of range');
    }
    if (Number(xf.attrs.fillId) >= fills) {
      problems.push('xf ' + index + ' fillId out of range');
    }
    if (Number(xf.attrs.borderId) >= borders) {
      problems.push('xf ' + index + ' borderId out of range');
    }
    const numFmtId = Number(xf.attrs.numFmtId);
    if (numFmtId >= 164 && !customFormats.has(numFmtId)) {
      problems.push(
        'xf ' + index + ' numFmtId ' + numFmtId + ' is not declared',
      );
    }
  });

  let sharedReferences = 0;
  const xfCount = book.styles.length;
  for (const sheet of book.sheets) {
    const mergeCells = child(sheet.root, 'mergeCells');
    if (mergeCells) {
      const count = children(mergeCells, 'mergeCell').length;
      if (Number(mergeCells.attrs.count) !== count) {
        problems.push(
          sheet.name +
            ': mergeCells count ' +
            mergeCells.attrs.count +
            ' but ' +
            count,
        );
      }
      if (!count) {
        problems.push(sheet.name + ': empty <mergeCells>');
      }
    }
    let lastRow = 0;
    for (const row of children(child(sheet.root, 'sheetData'), 'row')) {
      const r = Number(row.attrs.r);
      if (!(r > lastRow)) {
        problems.push(sheet.name + ': row ' + r + ' out of order');
      }
      lastRow = r;
      let lastColumn = -1;
      for (const c of children(row, 'c')) {
        const match = /^([A-Z]+)(\d+)$/.exec(c.attrs.r || '');
        if (!match || Number(match[2]) !== r) {
          problems.push(
            sheet.name + ': cell ' + c.attrs.r + ' not in row ' + r,
          );
          continue;
        }
        let column = 0;
        for (const char of match[1]) {
          column = column * 26 + char.charCodeAt(0) - 64;
        }
        if (!(column > lastColumn)) {
          problems.push(sheet.name + ': cell ' + c.attrs.r + ' out of order');
        }
        lastColumn = column;
        const s = Number(c.attrs.s || 0);
        if (s >= xfCount) {
          problems.push(
            sheet.name +
              ': cell ' +
              c.attrs.r +
              ' style ' +
              s +
              ' out of range',
          );
        }
        if (c.attrs.t === 's') {
          sharedReferences++;
          const index = Number((child(c, 'v') || { text: '' }).text);
          if (!(index >= 0 && index < book.sharedStrings.length)) {
            problems.push(
              sheet.name +
                ': cell ' +
                c.attrs.r +
                ' shared string ' +
                index +
                ' out of range',
            );
          }
        }
      }
    }
  }
  const sstPath = Object.keys(book.xml).find((name) =>
    name.endsWith('sharedStrings.xml'),
  );
  if (sstPath) {
    const sst = book.xml[sstPath];
    const si = children(sst, 'si').length;
    if (Number(sst.attrs.uniqueCount) !== si) {
      problems.push(
        'sst uniqueCount ' + sst.attrs.uniqueCount + ' but ' + si + ' <si>',
      );
    }
    if (Number(sst.attrs.count) !== sharedReferences) {
      problems.push(
        'sst count ' +
          sst.attrs.count +
          ' but ' +
          sharedReferences +
          ' references',
      );
    }
  }

  // relationships
  for (const name of partNames) {
    if (!name.endsWith('.rels')) {
      continue;
    }
    for (const rel of readRelationships(book, name)) {
      if (!rel.external && !partNames.has(rel.resolved)) {
        problems.push(
          name + ': ' + rel.id + ' names a missing part ' + rel.resolved,
        );
      }
    }
  }
  // content types
  const types = book.xml['[Content_Types].xml'];
  if (!types) {
    problems.push('No [Content_Types].xml');
  } else {
    const defaults = new Set(
      children(types, 'Default').map((node) =>
        node.attrs.Extension.toLowerCase(),
      ),
    );
    const overrides = new Set<string>();
    for (const node of children(types, 'Override')) {
      const part = node.attrs.PartName.replace(/^\//, '');
      overrides.add(part);
      if (!partNames.has(part)) {
        problems.push('Content type override for a missing part ' + part);
      }
    }
    for (const name of partNames) {
      if (name === '[Content_Types].xml') {
        continue;
      }
      const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
      if (!overrides.has(name) && !defaults.has(extension)) {
        problems.push('No content type for ' + name);
      }
    }
  }
  return problems;
}

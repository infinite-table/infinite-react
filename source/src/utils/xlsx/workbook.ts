// The workbook-level parts: [Content_Types].xml, the relationships,
// workbook.xml, sharedStrings.xml and the document properties.

import { escapeXmlAttribute, textElement } from './escape';
import type { SharedStrings } from './worksheet';
import type { Yielder } from './yield';
import type { ZipEntryWriter } from './zip';

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PACKAGE_REL =
  'http://schemas.openxmlformats.org/package/2006/relationships';
const CT_PREFIX = 'application/vnd.openxmlformats-officedocument.';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function sheetPath(index: number): string {
  return 'xl/worksheets/sheet' + (index + 1) + '.xml';
}

export function sheetRelsPath(index: number): string {
  return 'xl/worksheets/_rels/sheet' + (index + 1) + '.xml.rels';
}

/**
 * The order of the parts in the zip: the package parts first, as Excel
 * writes them.
 */
export function partOrder(sheetCount: number): string[] {
  const order = [
    '[Content_Types].xml',
    '_rels/.rels',
    'docProps/core.xml',
    'docProps/app.xml',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
  ];
  for (let i = 0; i < sheetCount; i++) {
    order.push(sheetPath(i), sheetRelsPath(i));
  }
  return order;
}

export function contentTypesXml(
  sheetCount: number,
  sharedStrings: boolean,
): string {
  let xml =
    XML_HEAD +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="' +
    CT_PREFIX +
    'spreadsheetml.sheet.main+xml"/>';
  for (let i = 0; i < sheetCount; i++) {
    xml +=
      '<Override PartName="/' +
      sheetPath(i) +
      '" ContentType="' +
      CT_PREFIX +
      'spreadsheetml.worksheet+xml"/>';
  }
  xml +=
    '<Override PartName="/xl/styles.xml" ContentType="' +
    CT_PREFIX +
    'spreadsheetml.styles+xml"/>';
  if (sharedStrings) {
    xml +=
      '<Override PartName="/xl/sharedStrings.xml" ContentType="' +
      CT_PREFIX +
      'spreadsheetml.sharedStrings+xml"/>';
  }
  xml +=
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="' +
    CT_PREFIX +
    'extended-properties+xml"/>' +
    '</Types>';
  return xml;
}

export function rootRelsXml(): string {
  return (
    XML_HEAD +
    '<Relationships xmlns="' +
    NS_PACKAGE_REL +
    '">' +
    '<Relationship Id="rId1" Type="' +
    NS_REL +
    '/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="' +
    NS_PACKAGE_REL +
    '/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="' +
    NS_REL +
    '/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>'
  );
}

export type DefinedName = {
  name: string;
  localSheetId?: number;
  hidden?: boolean;
  value: string;
};

export function workbookXml(
  sheetNames: string[],
  definedNames: DefinedName[],
): string {
  let xml =
    XML_HEAD +
    '<workbook xmlns="' +
    NS_MAIN +
    '" xmlns:r="' +
    NS_REL +
    '"><bookViews><workbookView/></bookViews><sheets>';
  for (let i = 0; i < sheetNames.length; i++) {
    xml +=
      '<sheet name="' +
      escapeXmlAttribute(sheetNames[i]) +
      '" sheetId="' +
      (i + 1) +
      '" r:id="rId' +
      (i + 1) +
      '"/>';
  }
  xml += '</sheets>';
  if (definedNames.length) {
    xml += '<definedNames>';
    for (const defined of definedNames) {
      xml +=
        '<definedName name="' +
        escapeXmlAttribute(defined.name) +
        '"' +
        (defined.localSheetId !== undefined
          ? ' localSheetId="' + defined.localSheetId + '"'
          : '') +
        (defined.hidden ? ' hidden="1"' : '') +
        '>' +
        escapeXmlAttribute(defined.value) +
        '</definedName>';
    }
    xml += '</definedNames>';
  }
  return xml + '</workbook>';
}

export function workbookRelsXml(
  sheetCount: number,
  sharedStrings: boolean,
): string {
  let xml = XML_HEAD + '<Relationships xmlns="' + NS_PACKAGE_REL + '">';
  for (let i = 0; i < sheetCount; i++) {
    xml +=
      '<Relationship Id="rId' +
      (i + 1) +
      '" Type="' +
      NS_REL +
      '/worksheet" Target="worksheets/sheet' +
      (i + 1) +
      '.xml"/>';
  }
  xml +=
    '<Relationship Id="rId' +
    (sheetCount + 1) +
    '" Type="' +
    NS_REL +
    '/styles" Target="styles.xml"/>';
  if (sharedStrings) {
    xml +=
      '<Relationship Id="rId' +
      (sheetCount + 2) +
      '" Type="' +
      NS_REL +
      '/sharedStrings" Target="sharedStrings.xml"/>';
  }
  return xml + '</Relationships>';
}

export function sheetRelsXml(links: { id: string; target: string }[]): string {
  let xml = XML_HEAD + '<Relationships xmlns="' + NS_PACKAGE_REL + '">';
  for (const link of links) {
    xml +=
      '<Relationship Id="' +
      link.id +
      '" Type="' +
      NS_REL +
      '/hyperlink" Target="' +
      escapeXmlAttribute(link.target) +
      '" TargetMode="External"/>';
  }
  return xml + '</Relationships>';
}

function w3cdtf(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function coreXml(date: Date): string {
  const time = w3cdtf(date);
  return (
    XML_HEAD +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"' +
    ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"' +
    ' xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dcterms:created xsi:type="dcterms:W3CDTF">' +
    time +
    '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' +
    time +
    '</dcterms:modified></cp:coreProperties>'
  );
}

export function appXml(): string {
  return (
    XML_HEAD +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"' +
    ' xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
    '<Application>Infinite Table</Application></Properties>'
  );
}

/**
 * Streams sharedStrings.xml: `count` is the number of cells that reference
 * a shared string, `uniqueCount` the number of strings.
 */
export async function writeSharedStrings(
  entry: ZipEntryWriter,
  strings: SharedStrings,
  yielder: Yielder,
): Promise<void> {
  entry.write(
    XML_HEAD +
      '<sst xmlns="' +
      NS_MAIN +
      '" count="' +
      strings.references +
      '" uniqueCount="' +
      strings.list.length +
      '">',
  );
  const list = strings.list;
  for (let i = 0; i < list.length; i++) {
    const flushed = entry.write('<si>' + textElement(list[i]) + '</si>');
    if (flushed) {
      await flushed;
      yielder.check();
    }
    const tick = yielder.tick();
    if (tick) {
      await tick;
    }
  }
  entry.write('</sst>');
  await entry.close();
}

// The parts of a native PivotTable: the cache definition and the table
// definition.
//
// Neither holds data. The cache has no records and asks to be refreshed on
// load, and the table has placeholder items, so the app that opens the file
// reads the source sheet, builds the cache and lays the table out. An app
// that doesn't refresh pivots on load shows an empty table.

import { escapeXstringAttribute } from './escape';
import { columnName } from './header';
import type { XlsxPivotTable } from './types';

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PACKAGE_REL =
  'http://schemas.openxmlformats.org/package/2006/relationships';

/**
 * The table's top-left cell. Rows 1 and 2 stay free, as in the tables Excel
 * itself inserts (they hold the report filters there).
 */
export const PIVOT_ANCHOR = 'A3';

export function pivotCachePath(index: number): string {
  return 'xl/pivotCache/pivotCacheDefinition' + (index + 1) + '.xml';
}

export function pivotTablePath(index: number): string {
  return 'xl/pivotTables/pivotTable' + (index + 1) + '.xml';
}

export function pivotTableRelsPath(index: number): string {
  return 'xl/pivotTables/_rels/pivotTable' + (index + 1) + '.xml.rels';
}

/**
 * The cache id of the nth PivotTable of the workbook.
 */
export function pivotCacheId(index: number): number {
  return index + 1;
}

export type PivotSource = {
  sheetName: string;
  /**
   * The header texts of the source sheet, one per column: the field names.
   */
  fieldNames: string[];
  /**
   * Rows below the header row.
   */
  recordCount: number;
};

/**
 * pivotCacheDefinition.xml: where the data is and what the fields are
 * called. No records part is written.
 */
export function pivotCacheDefinitionXml(source: PivotSource): string {
  const fieldCount = source.fieldNames.length;
  // a source needs its header row and at least one row below it
  const lastRow = Math.max(source.recordCount, 1) + 1;
  let xml =
    XML_HEAD +
    '<pivotCacheDefinition xmlns="' +
    NS_MAIN +
    '" xmlns:r="' +
    NS_REL +
    '" saveData="0" refreshOnLoad="1" createdVersion="3" refreshedVersion="3" minRefreshableVersion="3" recordCount="' +
    source.recordCount +
    '"><cacheSource type="worksheet"><worksheetSource ref="A1:' +
    columnName(Math.max(fieldCount, 1) - 1) +
    lastRow +
    '" sheet="' +
    escapeXstringAttribute(source.sheetName) +
    '"/></cacheSource><cacheFields count="' +
    fieldCount +
    '">';
  for (let i = 0; i < fieldCount; i++) {
    xml +=
      '<cacheField name="' +
      escapeXstringAttribute(source.fieldNames[i]) +
      '" numFmtId="0"><sharedItems/></cacheField>';
  }
  return xml + '</cacheFields></pivotCacheDefinition>';
}

function axisItems(tag: string, hasFields: boolean): string {
  return (
    '<' +
    tag +
    ' count="1">' +
    (hasFields ? '<i t="grand"><x/></i>' : '<i/>') +
    '</' +
    tag +
    '>'
  );
}

/**
 * pivotTable.xml. `numFmtIds[i]` is the number format id of data field i
 * (0 for none).
 */
export function pivotTableDefinitionXml(
  pivot: XlsxPivotTable,
  fieldCount: number,
  cacheId: number,
  name: string,
  numFmtIds: number[],
): string {
  const { rowFields, columnFields, dataFields } = pivot;
  const outlineForm = pivot.layout === 'outline';
  const grandTotalRow = pivot.grandTotalRow !== false;
  const grandTotalColumn = pivot.grandTotalColumn !== false;
  const columnSubtotals = pivot.columnSubtotals !== false;
  const captions = pivot.captions || {};
  const hasValuesField = dataFields.length > 1;

  let xml =
    XML_HEAD +
    '<pivotTableDefinition xmlns="' +
    NS_MAIN +
    '" name="' +
    escapeXstringAttribute(name) +
    '" cacheId="' +
    cacheId +
    '" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="1" dataCaption="Values"';
  if (captions.grandTotal) {
    xml +=
      ' grandTotalCaption="' +
      escapeXstringAttribute(captions.grandTotal) +
      '"';
  }
  xml +=
    ' updatedVersion="3" minRefreshableVersion="3" showCalcMbrs="0" useAutoFormatting="1"';
  // The attribute names read the other way round from Excel's own options:
  // rowGrandTotals is the total of the row axis, the row at the bottom, and
  // colGrandTotals is the column at the right.
  if (!grandTotalRow) {
    xml += ' rowGrandTotals="0"';
  }
  if (!grandTotalColumn) {
    xml += ' colGrandTotals="0"';
  }
  xml += ' itemPrintTitles="1" createdVersion="3" indent="0"';
  xml += outlineForm
    ? ' compact="0" outline="1" outlineData="1" compactData="0"'
    : ' outline="1" outlineData="1"';
  xml += ' multipleFieldFilters="0"';
  if (captions.rowLabels) {
    xml +=
      ' rowHeaderCaption="' + escapeXstringAttribute(captions.rowLabels) + '"';
  }
  if (captions.columnLabels) {
    xml +=
      ' colHeaderCaption="' +
      escapeXstringAttribute(captions.columnLabels) +
      '"';
  }
  xml += '>';

  // ---- location: one header row per column field, and one more for the
  // "Values" field that several data fields add
  const headerRows = columnFields.length + (hasValuesField ? 1 : 0);
  const firstDataColumn =
    !rowFields.length && !columnFields.length
      ? 0
      : outlineForm
      ? Math.max(rowFields.length, 1)
      : 1;
  xml +=
    '<location ref="' +
    PIVOT_ANCHOR +
    '" firstHeaderRow="1" firstDataRow="' +
    (1 + headerRows) +
    '" firstDataCol="' +
    firstDataColumn +
    '"/>';

  // ---- one pivotField per source column
  const axisOf: Record<number, string> = {};
  const isData: Record<number, boolean> = {};
  const noSubtotal: Record<number, boolean> = {};
  for (const index of rowFields) {
    axisOf[index] = 'axisRow';
  }
  for (let i = 0; i < columnFields.length; i++) {
    const index = columnFields[i];
    if (axisOf[index] === undefined) {
      axisOf[index] = 'axisCol';
      noSubtotal[index] = !columnSubtotals;
    }
  }
  for (const field of dataFields) {
    isData[field.field] = true;
  }
  xml += '<pivotFields count="' + fieldCount + '">';
  for (let i = 0; i < fieldCount; i++) {
    const axis = axisOf[i];
    let attributes =
      (axis ? ' axis="' + axis + '"' : '') +
      (isData[i] ? ' dataField="1"' : '') +
      (outlineForm ? ' compact="0"' : '') +
      ' showAll="0"' +
      (noSubtotal[i] ? ' defaultSubtotal="0"' : '');
    xml += axis
      ? '<pivotField' +
        attributes +
        '><items count="1"><item t="default"/></items></pivotField>'
      : '<pivotField' + attributes + '/>';
  }
  xml += '</pivotFields>';

  // ---- the axes
  if (rowFields.length) {
    xml += '<rowFields count="' + rowFields.length + '">';
    for (const index of rowFields) {
      xml += '<field x="' + index + '"/>';
    }
    xml += '</rowFields>';
  }
  if (!rowFields.length || grandTotalRow) {
    xml += axisItems('rowItems', rowFields.length > 0);
  }

  if (columnFields.length || hasValuesField) {
    const count = columnFields.length + (hasValuesField ? 1 : 0);
    xml += '<colFields count="' + count + '">';
    for (const index of columnFields) {
      xml += '<field x="' + index + '"/>';
    }
    if (hasValuesField) {
      // the "Values" field: the data fields side by side, innermost
      xml += '<field x="-2"/>';
    }
    xml += '</colFields>';
  }
  if (!columnFields.length || grandTotalColumn) {
    if (hasValuesField) {
      xml += '<colItems count="' + dataFields.length + '">';
      for (let i = 0; i < dataFields.length; i++) {
        const grand = columnFields.length > 0;
        xml +=
          '<i' +
          (grand ? ' t="grand"' : '') +
          (i > 0 ? ' i="' + i + '"' : '') +
          '>' +
          (grand || i === 0 ? '<x/>' : '<x v="' + i + '"/>') +
          '</i>';
      }
      xml += '</colItems>';
    } else {
      xml += axisItems('colItems', columnFields.length > 0);
    }
  }

  // ---- the data fields
  xml += '<dataFields count="' + dataFields.length + '">';
  for (let i = 0; i < dataFields.length; i++) {
    const field = dataFields[i];
    xml +=
      '<dataField name="' +
      escapeXstringAttribute(field.name) +
      '" fld="' +
      field.field +
      '"' +
      (field.function !== 'sum' ? ' subtotal="' + field.function + '"' : '') +
      ' baseField="0" baseItem="0"' +
      (numFmtIds[i] > 0 ? ' numFmtId="' + numFmtIds[i] + '"' : '') +
      '/>';
  }
  xml += '</dataFields>';

  xml +=
    '<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/>';
  return xml + '</pivotTableDefinition>';
}

/**
 * The table's one relationship: its cache definition.
 */
export function pivotTableRelsXml(index: number): string {
  return (
    XML_HEAD +
    '<Relationships xmlns="' +
    NS_PACKAGE_REL +
    '"><Relationship Id="rId1" Type="' +
    NS_REL +
    '/pivotCacheDefinition" Target="../pivotCache/pivotCacheDefinition' +
    (index + 1) +
    '.xml"/></Relationships>'
  );
}

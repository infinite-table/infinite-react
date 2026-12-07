// The xlsx writer: sheets in, a .xlsx Blob out. It knows nothing about the
// grid; the export model and the sheet input of exportToExcel are both
// turned into XlsxSheet first.

import { createExportError } from './errors';
import { MAX_COLUMNS, validateSheetInput } from './header';
import { isValidFormatCode } from './numfmt';
import {
  pivotCacheDefinitionXml,
  pivotCacheId,
  pivotCachePath,
  pivotTableDefinitionXml,
  pivotTablePath,
  pivotTableRelsPath,
  pivotTableRelsXml,
  usablePivotItems,
} from './pivot';
import { makeUniqueSheetNames } from './sheetNames';
import { StyleRegistry } from './styles';
import type { XlsxSheet, XlsxWriteOptions } from './types';
import {
  appXml,
  contentTypesXml,
  coreXml,
  DefinedName,
  partOrder,
  pivotCacheRelId,
  rootRelsXml,
  sheetPath,
  sheetRelsPath,
  sheetRelsXml,
  workbookRelsXml,
  workbookXml,
  writeSharedStrings,
  XLSX_MIME_TYPE,
} from './workbook';
import { SharedStrings, WorkbookContext, writeWorksheet } from './worksheet';
import { createYielder } from './yield';
import { ZipWriter } from './zip';

export type * from './types';
export { createExportError } from './errors';
export { createYielder, yieldToEventLoop } from './yield';
export type { Yielder } from './yield';
export {
  toExcelSerial,
  dateToText,
  dateHasTime,
  isDateInExcelRange,
  isInvalidDate,
} from './dates';
export {
  encodeCellValue,
  createEncodedCellValue,
  isDroppedNumber,
  hasMoreThan15Digits,
  bigintToCell,
} from './values';
export type { EncodedCellValue, CellValueKind } from './values';
export { isValidFormatCode } from './numfmt';
export { PIVOT_ANCHOR } from './pivot';
export {
  cleanSheetName,
  makeUniqueSheetNames,
  quoteSheetName,
} from './sheetNames';
export { columnName, cellRef, parseRangeRef } from './header';
export { XLSX_MIME_TYPE } from './workbook';

const DEFAULT_SHARED_STRINGS_CAP = 100000;
const EMPTY_SHEET: XlsxSheet = {
  name: 'Sheet1',
  columns: [],
  headerRows: [],
  rows: [],
};

/**
 * Writes the sheets as an .xlsx file.
 *
 * Checks that need no row run first and fail before anything is written:
 * the column limit (EXPORT002) and, for sheets with `validate: true`, the
 * header rows and merges (EXPORT008). Rows are then streamed, with the row
 * limit (EXPORT001) and the size limits (EXPORT004) checked as they go. The
 * loop yields to the event loop about every 12 ms; an aborted `signal`
 * rejects with its reason, before any work and after each yield. Warnings
 * go to `options.warnings` once the file is complete.
 */
export async function writeXlsx(
  sheets: XlsxSheet[],
  options: XlsxWriteOptions,
): Promise<Blob> {
  const yielder = createYielder(options.signal);
  yielder.check();
  if (!sheets.length) {
    sheets = [EMPTY_SHEET];
  }
  const names = makeUniqueSheetNames(sheets.map((sheet) => sheet.name));
  for (let i = 0; i < sheets.length; i++) {
    const count = sheets[i].columns.length;
    if (count > MAX_COLUMNS) {
      throw createExportError(
        'EXPORT002',
        'Sheet "' +
          names[i] +
          '" has ' +
          count +
          ' columns; Excel holds at most 16,384.',
      );
    }
  }
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].validate) {
      validateSheetInput(sheets[i], names[i]);
    }
  }

  const zip = new ZipWriter({
    compression: options.compression,
    partByteLimit: options.partByteLimit,
    fileByteLimit: options.fileByteLimit,
  });
  const ctx: WorkbookContext = {
    styles: new StyleRegistry(),
    strings: new SharedStrings(
      options.sharedStringsCap ?? DEFAULT_SHARED_STRINGS_CAP,
    ),
    yielder,
    warnings: [],
    formats: new Map(),
  };

  try {
    const definedNames: DefinedName[] = [];
    const rowCounts: number[] = [];
    // the sheets that hold a PivotTable, in sheet order
    const pivotSheets: number[] = [];
    for (let i = 0; i < sheets.length; i++) {
      const result = await writeWorksheet(
        ctx,
        zip.openEntry(sheetPath(i)),
        sheets[i],
        i,
        names[i],
      );
      rowCounts.push(result.rowCount);
      const pivot = sheets[i].pivotTable;
      const pivotIndex =
        pivot && sheets[pivot.sourceSheet] ? pivotSheets.push(i) - 1 : -1;
      if (result.links.length || pivotIndex >= 0) {
        await zip.addEntry(
          sheetRelsPath(i),
          sheetRelsXml(result.links, pivotIndex),
        );
      }
      if (result.filterDatabase) {
        definedNames.push({
          name: '_xlnm._FilterDatabase',
          localSheetId: i,
          hidden: true,
          value: result.filterDatabase,
        });
      }
      yielder.check();
    }
    // the PivotTable parts come after the sheets: a table needs the row
    // count of its source sheet
    for (let p = 0; p < pivotSheets.length; p++) {
      const pivot = sheets[pivotSheets[p]].pivotTable!;
      const source = sheets[pivot.sourceSheet];
      const header = source.headerRows[source.headerRows.length - 1] || [];
      const fieldNames = source.columns.map((_c, c) => {
        const cell = header[c];
        return cell && cell.value != null ? String(cell.value) : '';
      });
      await zip.addEntry(
        pivotCachePath(p),
        pivotCacheDefinitionXml(
          {
            sheetName: names[pivot.sourceSheet],
            fieldNames,
            recordCount: Math.max(
              rowCounts[pivot.sourceSheet] - source.headerRows.length,
              0,
            ),
          },
          usablePivotItems(pivot),
        ),
      );
      const numFmtIds = pivot.dataFields.map((field) => {
        const code = field.numberFormat;
        if (!code || code === 'General') {
          return 0;
        }
        let id = ctx.formats.get(code);
        if (id === undefined) {
          id = isValidFormatCode(code) ? ctx.styles.numFmtFor(code) : -1;
          ctx.formats.set(code, id);
        }
        if (id < 0) {
          ctx.warnings.push({ code: 'format-dropped', count: 1 });
        }
        return id;
      });
      await zip.addEntry(
        pivotTablePath(p),
        pivotTableDefinitionXml(
          pivot,
          fieldNames.length,
          pivotCacheId(p),
          'PivotTable' + (p + 1),
          numFmtIds,
        ),
      );
      await zip.addEntry(pivotTableRelsPath(p), pivotTableRelsXml(p));
    }
    const sharedStrings = ctx.strings.list.length > 0;
    if (sharedStrings) {
      await writeSharedStrings(
        zip.openEntry('xl/sharedStrings.xml'),
        ctx.strings,
        yielder,
      );
    }
    const pivotCount = pivotSheets.length;
    await zip.addEntry('xl/styles.xml', ctx.styles.toXml());
    await zip.addEntry(
      'xl/workbook.xml',
      workbookXml(
        names,
        definedNames,
        pivotSheets.map((_sheet, p) => ({
          cacheId: pivotCacheId(p),
          relId: pivotCacheRelId(sheets.length, sharedStrings, p),
        })),
      ),
    );
    await zip.addEntry(
      'xl/_rels/workbook.xml.rels',
      workbookRelsXml(sheets.length, sharedStrings, pivotCount),
    );
    await zip.addEntry('_rels/.rels', rootRelsXml());
    await zip.addEntry('docProps/core.xml', coreXml(new Date()));
    await zip.addEntry('docProps/app.xml', appXml());
    await zip.addEntry(
      '[Content_Types].xml',
      contentTypesXml(sheets.length, sharedStrings, pivotCount),
    );
    yielder.check();
    const blob = zip.finish(XLSX_MIME_TYPE, partOrder(sheets.length));
    for (const warning of ctx.warnings) {
      options.warnings.add(
        warning.code,
        warning.columnId !== undefined
          ? { count: warning.count, columnId: warning.columnId }
          : { count: warning.count },
      );
    }
    return blob;
  } catch (error) {
    zip.abort(error);
    throw error;
  }
}

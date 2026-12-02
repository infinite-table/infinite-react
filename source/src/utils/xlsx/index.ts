// The xlsx writer: sheets in, a .xlsx Blob out. It knows nothing about the
// grid; the export model and the sheet input of exportToExcel are both
// turned into XlsxSheet first.

import { createExportError } from './errors';
import { MAX_COLUMNS, validateSheetInput } from './header';
import { makeUniqueSheetNames } from './sheetNames';
import { StyleRegistry } from './styles';
import type { XlsxSheet, XlsxWriteOptions } from './types';
import {
  appXml,
  contentTypesXml,
  coreXml,
  DefinedName,
  partOrder,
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
    for (let i = 0; i < sheets.length; i++) {
      const result = await writeWorksheet(
        ctx,
        zip.openEntry(sheetPath(i)),
        sheets[i],
        i,
        names[i],
      );
      if (result.links.length) {
        await zip.addEntry(sheetRelsPath(i), sheetRelsXml(result.links));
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
    const sharedStrings = ctx.strings.list.length > 0;
    if (sharedStrings) {
      await writeSharedStrings(
        zip.openEntry('xl/sharedStrings.xml'),
        ctx.strings,
        yielder,
      );
    }
    await zip.addEntry('xl/styles.xml', ctx.styles.toXml());
    await zip.addEntry('xl/workbook.xml', workbookXml(names, definedNames));
    await zip.addEntry(
      'xl/_rels/workbook.xml.rels',
      workbookRelsXml(sheets.length, sharedStrings),
    );
    await zip.addEntry('_rels/.rels', rootRelsXml());
    await zip.addEntry('docProps/core.xml', coreXml(new Date()));
    await zip.addEntry('docProps/app.xml', appXml());
    await zip.addEntry(
      '[Content_Types].xml',
      contentTypesXml(sheets.length, sharedStrings),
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

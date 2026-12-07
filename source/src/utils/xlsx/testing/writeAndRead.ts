// Spec helper: writes sheets with writeXlsx, reads the file back with the
// test reader, saves it as a fixture and lists the invariant problems.

import { writeXlsx } from '../index';
import type { WarningInfo, XlsxSheet, XlsxWriteOptions } from '../types';
import type { ExportWarningCode } from '../../../components/InfiniteTable/export/types';
import { checkInvariants, readXlsx, type ReadWorkbook } from './readXlsx';
import { saveFixture } from './saveFixture';

export type CollectedTestWarning = { code: ExportWarningCode } & WarningInfo;

export async function writeAndRead(
  fixtureName: string,
  sheets: XlsxSheet[],
  options: Partial<XlsxWriteOptions> = {},
  extraExpected?: (book: ReadWorkbook) => Record<string, unknown>,
) {
  const warnings: CollectedTestWarning[] = [];
  const blob = await writeXlsx(sheets, {
    warnings: { add: (code, info) => warnings.push({ code, ...info }) },
    ...options,
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const book = readXlsx(bytes);
  saveFixture(fixtureName, bytes, book, extraExpected?.(book));
  const problems = checkInvariants(book);
  if (problems.length) {
    throw new Error(fixtureName + ': ' + problems.join('; '));
  }
  return {
    blob,
    bytes,
    book,
    sheet: book.sheets[0],
    warnings,
    problems,
  };
}

/**
 * The total count reported for a warning code.
 */
export function warningCount(
  warnings: CollectedTestWarning[],
  code: ExportWarningCode,
) {
  return warnings
    .filter((warning) => warning.code === code)
    .reduce((sum, warning) => sum + (warning.count ?? 1), 0);
}

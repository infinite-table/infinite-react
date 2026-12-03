// Saves a file a spec produced, with an expected.json beside it, into the
// folder named by EXPORT_FIXTURES_DIR (nothing happens when it isn't set).
// A later CI job reads the fixtures with other tools (the Open XML SDK
// validator, openpyxl, calamine) and compares them with expected.json.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ReadWorkbook, readXlsx } from './readXlsx';

/**
 * The local wall-clock date and time an Excel serial stands for, as
 * 'YYYY-MM-DDTHH:mm:ss(.sss)': what a reader shows for a date cell.
 */
export function serialToText(serial: number): string {
  // serials below 60 are one day off: Excel counts a 1900-02-29
  const days = serial < 60 ? serial + 1 : serial;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.round(days * 86400000));
  const text = date.toISOString().replace('Z', '');
  return text.endsWith('.000') ? text.slice(0, -4) : text;
}

export type ExpectedCell = {
  type: 'number' | 'date' | 'boolean' | 'text' | 'empty';
  value: number | boolean | string | null;
  /**
   * For a date cell: the date and time it shows.
   */
  date?: string;
  formula?: string;
  numFmtId: number;
  numberFormat: string;
};

/**
 * What a reader must find in the file, from the cells our own reader found
 * (and the spec asserted).
 */
export function expectedFromWorkbook(book: ReadWorkbook) {
  return {
    sheets: book.sheets.map((sheet) => {
      const filterDatabase = book.definedNames.find(
        (name) =>
          name.name === '_xlnm._FilterDatabase' &&
          Number(name.localSheetId) === book.sheets.indexOf(sheet),
      );
      const cells: Record<string, ExpectedCell> = {};
      for (const ref of Object.keys(sheet.cells)) {
        const cell = sheet.cells[ref];
        if (cell.type === 'empty' && !cell.f) {
          continue;
        }
        cells[ref] = {
          type: cell.type,
          value: cell.value,
          ...(cell.type === 'date'
            ? { date: serialToText(cell.value as number) }
            : null),
          ...(cell.f !== undefined ? { formula: cell.f } : null),
          numFmtId: cell.style.numFmtId,
          numberFormat: cell.style.numFmt,
        };
      }
      const rows: Record<
        string,
        { outlineLevel: number; hidden: boolean; collapsed: boolean }
      > = {};
      for (const r of Object.keys(sheet.rows)) {
        const attrs = sheet.rows[Number(r)];
        if (attrs.outlineLevel || attrs.hidden || attrs.collapsed) {
          rows[r] = {
            outlineLevel: Number(attrs.outlineLevel || 0),
            hidden: attrs.hidden === '1',
            collapsed: attrs.collapsed === '1',
          };
        }
      }
      const columnWidths: Record<string, number> = {};
      for (const col of sheet.cols) {
        for (let c = Number(col.min); c <= Number(col.max); c++) {
          columnWidths[String(c)] = Number(col.width);
        }
      }
      return {
        name: sheet.name,
        cells,
        merges: sheet.merges,
        freeze: sheet.pane
          ? {
              rows: Number(sheet.pane.ySplit || 0),
              columns: Number(sheet.pane.xSplit || 0),
              topLeftCell: sheet.pane.topLeftCell,
            }
          : null,
        autoFilter: sheet.autoFilter,
        filterDatabase: filterDatabase ? filterDatabase.value : null,
        outlineLevelRow: Number(sheet.sheetFormatPr.outlineLevelRow || 0),
        summaryBelow: sheet.outlinePr
          ? sheet.outlinePr.summaryBelow !== '0'
          : true,
        rows,
        columnWidths,
        hyperlinks: sheet.hyperlinks,
      };
    }),
  };
}

function safeName(name: string) {
  return name.replace(/[^\w.-]+/g, '_').slice(0, 120);
}

/**
 * Writes `<dir>/<name>/<name>.xlsx` and `<dir>/<name>/expected.json` when
 * EXPORT_FIXTURES_DIR is set. `extra` adds keys to expected.json (`pivots`:
 * see expectedPivot.ts).
 */
export function saveFixture(
  name: string,
  bytes: Uint8Array,
  book?: ReadWorkbook,
  extra?: Record<string, unknown>,
): void {
  const dir = process.env.EXPORT_FIXTURES_DIR;
  if (!dir) {
    return;
  }
  const base = safeName(name);
  const folder = join(dir, base);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, base + '.xlsx'), bytes);
  const expected = {
    file: base + '.xlsx',
    ...expectedFromWorkbook(book || readXlsx(bytes)),
    ...extra,
  };
  writeFileSync(
    join(folder, 'expected.json'),
    JSON.stringify(expected, null, 2) + '\n',
  );
}

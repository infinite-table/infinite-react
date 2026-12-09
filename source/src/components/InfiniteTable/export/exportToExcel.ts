import { writeXlsx } from '../../../utils/xlsx';
import type {
  XlsxCell,
  XlsxColumn,
  XlsxRow,
  XlsxSheet,
} from '../../../utils/xlsx/types';
import { buildExportModel, type ExportModel } from './buildExportModel';
import { assertCanDownload, downloadBlob, resolveFileName } from './download';
import {
  createNumberFormatResolver,
  type NumberFormatResolver,
} from './numberFormats';
import { buildNativePivot } from './pivotTable';
import { createProgress, withProgress } from './progress';
import { isSheetsInput, snapshotForExport, throwIfAborted } from './run';
import { getThemeElement } from './gridStyles';
import { createStyleResolver, type StyleResolver } from './styleResolver';
import { prepareSheet } from './sheetInput';
import type { ExportSnapshot } from './snapshot';
import type {
  ExcelExportOptions,
  ExcelSheet,
  ExcelSheetsInput,
  ExportCell,
  ExportFileOptions,
} from './types';
import { reportWarnings, WarningCollector } from './warnings';

function toXlsxCell(
  cell: ExportCell,
  indent: number,
  columnId: string | undefined,
  resolveFormat: NumberFormatResolver,
  resolveStyle?: StyleResolver,
): XlsxCell {
  const result: XlsxCell = { value: cell.value };
  if (cell.numberFormat !== undefined) {
    const code = resolveFormat(cell.numberFormat, columnId);
    if (code !== undefined) {
      result.numberFormat = code;
    }
  }
  if (cell.style !== undefined) {
    result.style = resolveStyle ? resolveStyle.resolve(cell.style) : cell.style;
  }
  if (cell.formula !== undefined) {
    result.formula = cell.formula;
  }
  if (cell.link !== undefined) {
    result.link = cell.link;
  }
  if (indent > 0) {
    result.indent = indent;
  }
  return result;
}

function modelToSheet<T>(
  model: ExportModel<T>,
  options: ExcelExportOptions<T>,
  resolveFormat: NumberFormatResolver,
  resolveStyle: StyleResolver,
): XlsxSheet {
  const columns: XlsxColumn[] = model.columns.map((c) => ({
    id: c.id,
    width: c.width,
  }));
  const columnCount = columns.length;
  const ids = model.columns.map((c) => c.id);

  const rows: Iterable<XlsxRow> = {
    [Symbol.iterator]() {
      const iterator = model.rows()[Symbol.iterator]();
      return {
        next(): IteratorResult<XlsxRow> {
          const next = iterator.next();
          if (next.done) {
            return { done: true, value: undefined as any };
          }
          const row = next.value;
          const cells: XlsxCell[] = new Array(columnCount);
          for (let i = 0; i < columnCount; i++) {
            const mc = row.cells[i];
            cells[i] = toXlsxCell(
              mc.cell,
              mc.indent,
              ids[i],
              resolveFormat,
              resolveStyle,
            );
          }
          return {
            done: false,
            value: {
              cells,
              kind: row.kind,
              level: row.level,
              collapsed: row.collapsed,
              hidden: row.hidden,
            },
          };
        },
      };
    },
  };

  const headerRowCount = model.headerRowCount;
  // header cells: number formats translated, styles resolved
  const headerRows = model.headerRows.map((row) =>
    row.map((cell) => {
      if (
        !cell ||
        (cell.style === undefined && typeof cell.numberFormat !== 'object')
      ) {
        return cell;
      }
      const copy = { ...cell };
      if (copy.style !== undefined) {
        copy.style = resolveStyle.resolve(copy.style);
      }
      if (copy.numberFormat !== undefined) {
        copy.numberFormat = resolveFormat(copy.numberFormat, undefined);
      }
      return copy;
    }),
  );
  return {
    name: options.sheetName ?? 'Sheet1',
    columns,
    headerRows,
    rows,
    freeze: { rows: headerRowCount, columns: model.frozenColumns },
    autoFilter:
      model.flat && headerRowCount > 0 && model.rowCount > 0 && columnCount > 0,
    outline: model.outline,
  };
}

function sheetInputToSheet(
  sheet: ExcelSheet,
  index: number,
  resolveFormat: NumberFormatResolver,
): XlsxSheet {
  const prepared = prepareSheet(sheet);
  const columnCount = prepared.columnCount;
  const ids = prepared.columns ? prepared.columns.map((c) => c.id) : [];
  const columns: XlsxColumn[] = [];
  for (let i = 0; i < columnCount; i++) {
    const c = prepared.columns ? prepared.columns[i] : undefined;
    const column: XlsxColumn = {};
    if (c) {
      column.id = c.id;
      if (c.width !== undefined) {
        column.width = c.width;
      }
      if (c.numberFormat !== undefined) {
        const code = resolveFormat(c.numberFormat, c.id);
        if (code !== undefined) {
          column.numberFormat = code;
        }
      }
    }
    columns.push(column);
  }

  const sourceRows = prepared.rows;
  const rows: Iterable<XlsxRow> = {
    [Symbol.iterator]() {
      const iterator = sourceRows[Symbol.iterator]();
      // the open groups above the current row: a row is hidden when one of
      // them is collapsed
      const open: { level: number; collapsed: boolean }[] = [];
      return {
        next(): IteratorResult<XlsxRow> {
          const next = iterator.next();
          if (next.done) {
            return { done: true, value: undefined as any };
          }
          const row = next.value;
          while (open.length && open[open.length - 1].level >= row.level) {
            open.pop();
          }
          const hidden = open.some((g) => g.collapsed);
          if (row.kind === 'group') {
            open.push({ level: row.level, collapsed: row.collapsed });
          }
          const cells: XlsxCell[] = new Array(columnCount);
          for (let i = 0; i < columnCount; i++) {
            const cell = row.cells[i];
            cells[i] = cell ? toXlsxCell(cell, 0, ids[i], resolveFormat) : {};
          }
          return {
            done: false,
            value: {
              cells,
              kind: row.kind,
              level: Math.min(row.level, 7),
              collapsed: row.collapsed,
              hidden,
            },
          };
        },
      };
    },
  };

  const freeze = sheet.freeze ?? {};
  return {
    name: sheet.name ?? `Sheet${index + 1}`,
    columns,
    headerRows: prepared.headerRows,
    rows,
    merges: sheet.merges,
    freeze: {
      rows: freeze.rows ?? prepared.headerRows.length,
      columns: freeze.columns ?? 0,
    },
    autoFilter: sheet.autoFilter ?? 'auto',
    outline: true,
    validate: true,
  };
}

/**
 * The grid-driven Excel export from a snapshot: the model, then the writer.
 */
export function snapshotToXlsx<T>(
  snapshot: ExportSnapshot<T>,
  options: ExcelExportOptions<T>,
  warnings: WarningCollector,
): Promise<Blob> {
  const resolveFormat = createNumberFormatResolver(warnings, snapshot.locale);
  const { onProgress } = options;
  const done =
    (progress: { done: number; total: number | undefined }) => (blob: Blob) => {
      if (onProgress) {
        progress.done = progress.total!;
        onProgress(progress);
      }
      return blob;
    };

  // a client-side pivot as a native PivotTable, when asked for and possible
  const native = options.pivotTable
    ? buildNativePivot(snapshot, options, warnings, resolveFormat)
    : undefined;
  if (native) {
    const progress = createProgress(native.rowCount);
    const dataSheet = native.sheets[1];
    dataSheet.rows = withProgress(dataSheet.rows, onProgress, progress);
    onProgress?.(progress);
    return writeXlsx(native.sheets, { signal: options.signal, warnings }).then(
      done(progress),
    );
  }

  const resolveStyle = createStyleResolver(
    getThemeElement(options.theme, snapshot.gridElement),
    warnings,
  );
  const model = buildExportModel(snapshot, options, 'excel', warnings);
  const sheet = modelToSheet(model, options, resolveFormat, resolveStyle);
  const progress = createProgress(
    model.rowCount + (model.hasGrandTotal ? 1 : 0),
  );
  sheet.rows = withProgress(sheet.rows, onProgress, progress);
  onProgress?.(progress);
  return writeXlsx([sheet], { signal: options.signal, warnings })
    .then(done(progress))
    .finally(() => resolveStyle.dispose());
}

/**
 * Exports the grid (or the given sheets) as an .xlsx file. Resolves with the
 * file as a Blob and downloads it, unless `download: false`.
 */
export function exportToExcel<T = any>(
  api: unknown,
  options?: ExcelExportOptions<T>,
): Promise<Blob>;
export function exportToExcel(
  input: ExcelSheetsInput,
  options?: ExportFileOptions,
): Promise<Blob>;
export function exportToExcel<T = any>(
  input: unknown,
  options?: ExcelExportOptions<T>,
): Promise<Blob> {
  return exportToExcelImpl(input, options ?? {});
}

async function exportToExcelImpl<T>(
  input: unknown,
  options: ExcelExportOptions<T>,
): Promise<Blob> {
  const { signal } = options;
  const download = options.download !== false;
  throwIfAborted(signal);
  if (download) {
    assertCanDownload();
  }
  const warnings = new WarningCollector();
  const resolveFormat = createNumberFormatResolver(warnings);

  let blob: Blob;
  if (isSheetsInput(input)) {
    const inputSheets = (input as ExcelSheetsInput).sheets;
    const sheets = inputSheets.map((sheet, i) =>
      sheetInputToSheet(sheet, i, resolveFormat),
    );
    const { onProgress } = options;
    const progress = createProgress(
      inputSheets.every((sheet) => Array.isArray(sheet.rows))
        ? inputSheets.reduce(
            (sum, sheet) => sum + (sheet.rows as unknown[]).length,
            0,
          )
        : undefined,
    );
    sheets.forEach((sheet) => {
      sheet.rows = withProgress(sheet.rows, onProgress, progress);
    });
    onProgress?.(progress);
    blob = await writeXlsx(sheets, { signal, warnings });
    if (onProgress) {
      if (progress.total !== undefined) {
        progress.done = progress.total;
      }
      onProgress(progress);
    }
  } else {
    const snapshot = await snapshotForExport<T>(input, signal);
    blob = await snapshotToXlsx(snapshot, options, warnings);
  }

  reportWarnings(warnings, options.onWarnings);
  if (download) {
    downloadBlob(
      blob,
      resolveFileName(options.fileName, 'export.xlsx', '.xlsx', ['.xlsx']),
    );
  }
  return blob;
}

import { buildExportModel } from './buildExportModel';
import {
  resolveCsvSettings,
  writeCsv,
  type CsvSource,
  type CsvValue,
} from './csv';
import { assertCanDownload, downloadBlob, resolveFileName } from './download';
import { createProgress, withProgress } from './progress';
import { isSheetInput, snapshotForExport, throwIfAborted } from './run';
import { headerText, prepareSheet } from './sheetInput';
import type { ExportSnapshot } from './snapshot';
import type {
  CsvExportOptions,
  CsvFormatOptions,
  CsvSheetInput,
  ExcelSheet,
  ExportFileOptions,
} from './types';
import { reportWarnings, WarningCollector } from './warnings';

function sheetToCsvSource(sheet: ExcelSheet): CsvSource {
  const prepared = prepareSheet(sheet);
  const rowCount = Array.isArray(sheet.rows) ? sheet.rows.length : undefined;
  const lastHeaderRow = prepared.headerRows.length
    ? prepared.headerRows[prepared.headerRows.length - 1]
    : undefined;
  const columnCount = prepared.columnCount;
  const values: CsvValue[] = new Array(columnCount);
  const rows = prepared.rows;
  return {
    header: lastHeaderRow
      ? Array.from({ length: columnCount }, (_, i) =>
          headerText(lastHeaderRow[i] ? lastHeaderRow[i]!.value : null),
        )
      : undefined,
    columnCount,
    rowCount,
    columnIds: prepared.columns
      ? prepared.columns.map((c) => c.id)
      : new Array(columnCount).fill(undefined),
    rows: {
      [Symbol.iterator]() {
        const iterator = rows[Symbol.iterator]();
        return {
          next(): IteratorResult<CsvValue[]> {
            const next = iterator.next();
            if (next.done) {
              return { done: true, value: undefined as any };
            }
            const cells = next.value.cells;
            for (let i = 0; i < columnCount; i++) {
              const cell = cells[i];
              values[i] = cell ? (cell.value as CsvValue) : undefined;
            }
            return { done: false, value: values };
          },
        };
      },
    },
  };
}

/**
 * Exports the grid (or the given sheet) as CSV. Resolves with the file as a
 * Blob (UTF-8 with a BOM) and downloads it, unless `download: false`.
 */
export function exportToCsv<T = any>(
  api: unknown,
  options?: CsvExportOptions<T>,
): Promise<Blob>;
export function exportToCsv(
  input: CsvSheetInput,
  options?: ExportFileOptions & CsvFormatOptions,
): Promise<Blob>;
export function exportToCsv<T = any>(
  input: unknown,
  options?: CsvExportOptions<T>,
): Promise<Blob> {
  return exportToCsvImpl(input, options ?? {});
}

async function exportToCsvImpl<T>(
  input: unknown,
  options: CsvExportOptions<T>,
): Promise<Blob> {
  const { signal } = options;
  const download = options.download !== false;
  throwIfAborted(signal);
  if (download) {
    assertCanDownload();
  }
  const settings = resolveCsvSettings(options);
  const warnings = new WarningCollector();

  let source: CsvSource;
  if (isSheetInput(input)) {
    source = sheetToCsvSource((input as CsvSheetInput).sheet);
  } else {
    const snapshot = await snapshotForExport<T>(input, signal);
    source = snapshotToCsvSource(snapshot, options, warnings);
  }

  const { onProgress } = options;
  const progress = createProgress(source.rowCount);
  source.rows = withProgress(source.rows, onProgress, progress);
  onProgress?.(progress);
  const blob = await writeCsv(source, settings, warnings, signal);
  if (onProgress) {
    if (progress.total !== undefined) {
      progress.done = progress.total;
    }
    onProgress(progress);
  }
  reportWarnings(warnings, options.onWarnings);
  if (download) {
    downloadBlob(
      blob,
      resolveFileName(options.fileName, 'export.csv', '.csv', [
        '.csv',
        '.tsv',
        '.txt',
      ]),
    );
  }
  return blob;
}

/**
 * The grid-driven CSV source from a snapshot.
 */
export function snapshotToCsvSource<T>(
  snapshot: ExportSnapshot<T>,
  options: CsvExportOptions<T>,
  warnings: WarningCollector,
): CsvSource {
  const model = buildExportModel(snapshot, options, 'csv', warnings);
  const columnCount = model.columns.length;
  const values: CsvValue[] = new Array(columnCount);
  const headers = options.headers ?? true;
  return {
    header: headers === false || !columnCount ? undefined : model.csvHeader,
    columnCount,
    rowCount: model.rowCount,
    columnIds: model.columns.map((c) => c.id),
    rows: {
      [Symbol.iterator]() {
        const iterator = model.rows()[Symbol.iterator]();
        return {
          next(): IteratorResult<CsvValue[]> {
            const next = iterator.next();
            if (next.done) {
              return { done: true, value: undefined as any };
            }
            const cells = next.value.cells;
            for (let i = 0; i < columnCount; i++) {
              values[i] = cells[i].cell.value as CsvValue;
            }
            return { done: false, value: values };
          },
        };
      },
    },
  };
}

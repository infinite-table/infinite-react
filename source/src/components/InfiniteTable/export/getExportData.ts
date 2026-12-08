import { buildExportModel } from './buildExportModel';
import { getExportContext } from './context';
import { assertNotLoading } from './run';
import { takeSnapshot, type ExportSnapshot } from './snapshot';
import type {
  ExportCellValue,
  ExportData,
  ExportDataCell,
  ExportDataRow,
  ExportOptions,
} from './types';
import { reportWarnings, WarningCollector } from './warnings';

/**
 * The value a cell can hold in every output: NaN, ±Infinity and invalid dates
 * hold none, and a bigint is a number only while Excel can keep its digits.
 */
function normalizeDataValue(
  value: ExportCellValue | bigint | undefined,
): ExportCellValue {
  if (value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : null;
  }
  if (typeof value === 'bigint') {
    const digits = (value < BigInt(0) ? -value : value).toString().length;
    return digits <= 15 ? Number(value) : value.toString();
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  return value;
}

/**
 * The export as data: header rows and typed cells, with no file format.
 * Synchronous: it exports the committed state (await
 * `api.dataSourceApi.flush()` first after data updates).
 */
export function getExportData<T = any>(
  api: unknown,
  options?: ExportOptions<T>,
): ExportData {
  const opts = options ?? {};
  const context = getExportContext<T>(api);
  const snapshot = takeSnapshot(context);
  assertNotLoading(snapshot);

  const warnings = new WarningCollector();
  const data = snapshotToExportData(snapshot, opts, warnings);
  reportWarnings(warnings, opts.onWarnings);
  return data;
}

/**
 * getExportData from a snapshot.
 */
export function snapshotToExportData<T>(
  snapshot: ExportSnapshot<T>,
  opts: ExportOptions<T>,
  warnings: WarningCollector,
): ExportData {
  const model = buildExportModel(snapshot, opts, 'data', warnings);

  const columns = model.columns.map((c, i) => ({
    id: c.id,
    header: model.names[i] ?? '',
    width: c.width,
  }));

  const rows: Iterable<ExportDataRow> = {
    [Symbol.iterator]() {
      const iterator = model.rows()[Symbol.iterator]();
      return {
        next(): IteratorResult<ExportDataRow> {
          const next = iterator.next();
          if (next.done) {
            return { done: true, value: undefined as any };
          }
          const row = next.value;
          const cells: ExportDataCell[] = row.cells.map((mc) => {
            const cell: ExportDataCell = {
              ...mc.cell,
              value: normalizeDataValue(mc.cell.value as ExportCellValue),
              rawValue: mc.kept ? mc.rawValue : undefined,
            };
            return cell;
          });
          const result: ExportDataRow = {
            kind: row.kind === 'group' ? 'group' : 'row',
            level: row.level,
            cells,
          };
          const rowInfo = row.rowInfo;
          if (row.kind === 'group') {
            result.collapsed = row.collapsed;
            if (rowInfo.isGroupRow) {
              result.groupKeys = rowInfo.groupKeys;
            }
          } else {
            if (rowInfo.isTreeNode && rowInfo.isParentNode) {
              result.collapsed = row.collapsed;
            }
            result.id = rowInfo.id;
          }
          return { done: false, value: result };
        },
      };
    },
  };

  return {
    columns,
    headerRows: model.headerRows,
    freeze: { rows: model.headerRowCount, columns: model.frozenColumns },
    rows,
  };
}

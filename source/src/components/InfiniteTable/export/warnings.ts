import type { WarningInfo, WarningSink } from '../../../utils/xlsx/types';
import type { ExportWarning, ExportWarningCode } from './types';

type WarningEntry = {
  count: number;
  hasCount: boolean;
  groups: number;
  columnIds: string[];
  columnGroupIds: string[];
  reducerKeys: string[];
};

function pushUnique(list: string[], value: string | undefined) {
  if (value !== undefined && list.indexOf(value) === -1) {
    list.push(value);
  }
}

function names(list: string[]) {
  const shown = list.slice(0, 10).map((x) => `"${x}"`);
  const more = list.length > 10 ? ` and ${list.length - 10} more` : '';
  return shown.join(', ') + more;
}

function messageFor(code: ExportWarningCode, entry: WarningEntry): string {
  const n = entry.count;
  const cols = entry.columnIds.length
    ? ` Columns: ${names(entry.columnIds)}.`
    : '';
  const groups = entry.columnGroupIds.length
    ? ` Column groups: ${names(entry.columnGroupIds)}.`
    : '';
  const reducers = entry.reducerKeys.length
    ? ` Reducers: ${names(entry.reducerKeys)}.`
    : '';

  switch (code) {
    case 'rows-not-loaded':
      return (
        `${n - entry.groups} row(s) were not loaded and were skipped, and ${
          entry.groups
        } group row(s) were written without their children, which were never loaded. ` +
        'Load the rows in the grid first, or pass the rows to export.'
      );
    case 'all-equals-visible':
      return "rows: 'all' exported the filtered rows: the data is filtered on the server, so the grid only holds those.";
    case 'no-selected-cells':
      return "cells: 'selected' found no selected cell: the file has the header rows and no body rows.";
    case 'no-columns':
      return 'No column was exported: the file has no header row and no body row.';
    case 'columns-unknown':
      return `These column ids match no column and were skipped.${cols}`;
    case 'columns-hidden':
      return `These columns are hidden by the grouping and were left out of the flat sheet; pass them in "columns" to export them.${cols}`;
    case 'value-dropped':
      return `${n} cell value(s) could not be written (NaN, Infinity, an invalid date, or an object with no formatted text) and were left empty.${cols}`;
    case 'digits-cut':
      return `${n} number(s) have more than 15 significant digits; Excel keeps 15, so big integers were written as text when they were bigints, else Excel shows zeros for the extra digits.${cols}`;
    case 'format-dropped':
      return `${n} number format(s) could not be written and were left out; those cells keep their default format.${cols}`;
    case 'text-cut':
      return `${n} cell text(s) were longer than 32,767 characters and were cut.${cols}`;
    case 'links-dropped':
      return `${n} hyperlink(s) were written as text: a sheet holds at most 65,530 links of at most 2,079 characters.${cols}`;
    case 'styles-dropped':
      return `${n} style(s) could not be written.${cols}`;
    case 'outline-clamped':
      return `${n} row(s) are nested deeper than Excel's 7 outline levels and were written at level 7.`;
    case 'outline-ignored':
      return 'The outline option is ignored with a native PivotTable.';
    case 'reducer-fixed':
      return `These aggregations were written as fixed values, not as formulas.${reducers}`;
    case 'total-empty':
      return `${n} total cell(s) were left empty: the exported rows differ from the grid's and the total can't be recomputed.${reducers}`;
    case 'pivot-fallback':
      return 'A native PivotTable could not be written for this export; the pivot was written as a fixed table.';
    case 'pivot-reducer-dropped':
      return `These aggregations can't be expressed in an Excel PivotTable and were left out of it.${reducers}`;
    case 'pivot-header-dropped':
      return `The native PivotTable writes its own header; these headers aren't carried over.${cols}${groups}`;
    case 'header-fallback':
      return `These headers are functions or JSX, so their ids were written instead; use the "header" callback to set their text.${cols}${groups}`;
  }
  return code;
}

/**
 * Collects what an export had to degrade, one entry per code, and reports it
 * once at the end.
 */
export class WarningCollector implements WarningSink {
  private entries: Map<ExportWarningCode, WarningEntry> | undefined;
  private order: ExportWarningCode[] = [];

  add(code: ExportWarningCode, info?: WarningInfo & { groups?: number }) {
    if (!this.entries) {
      this.entries = new Map();
    }
    let entry = this.entries.get(code);
    if (!entry) {
      entry = {
        count: 0,
        hasCount: false,
        groups: 0,
        columnIds: [],
        columnGroupIds: [],
        reducerKeys: [],
      };
      this.entries.set(code, entry);
      this.order.push(code);
    }
    if (info) {
      if (info.count !== undefined) {
        entry.count += info.count;
        entry.hasCount = true;
      }
      if (info.groups) {
        entry.groups += info.groups;
      }
      pushUnique(entry.columnIds, info.columnId);
      pushUnique(entry.columnGroupIds, info.columnGroupId);
      pushUnique(entry.reducerKeys, info.reducerKey);
    }
  }

  isEmpty() {
    return this.order.length === 0;
  }

  toList(): ExportWarning[] {
    const result: ExportWarning[] = [];
    if (!this.entries) {
      return result;
    }
    for (const code of this.order) {
      const entry = this.entries.get(code)!;
      const warning: ExportWarning = {
        code,
        message: messageFor(code, entry),
      };
      if (entry.hasCount) {
        warning.count = entry.count;
      }
      if (entry.columnIds.length) {
        warning.columnIds = entry.columnIds;
      }
      if (entry.columnGroupIds.length) {
        warning.columnGroupIds = entry.columnGroupIds;
      }
      if (entry.reducerKeys.length) {
        warning.reducerKeys = entry.reducerKeys;
      }
      result.push(warning);
    }
    return result;
  }
}

/**
 * Hands the warnings to `onWarnings`, or logs them once when no callback is
 * given. Nothing happens when there is nothing to report.
 */
export function reportWarnings(
  collector: WarningCollector,
  onWarnings: ((warnings: ExportWarning[]) => void) | undefined,
) {
  if (collector.isEmpty()) {
    return;
  }
  const list = collector.toList();
  if (onWarnings) {
    onWarnings(list);
    return;
  }
  console.warn('Infinite Table export:', list);
}

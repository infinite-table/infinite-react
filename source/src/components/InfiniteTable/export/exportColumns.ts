import { isValueFormatData } from '../../../utils/valueFormat';
import type {
  InfiniteTableColumn,
  InfiniteTableComputedColumn,
} from '../types/InfiniteTableColumn';
import { getComputedPinned } from '../utils/getComputedColumns';
import type { ExportSnapshot } from './snapshot';
import type { ExportColumnsOption } from './types';
import type { WarningCollector } from './warnings';

export type ExportColumnEntry<T> = {
  id: string;
  column: InfiniteTableComputedColumn<T>;
  pinned: 'start' | 'end' | false;
  /**
   * A column definition from the `columns` option, not a grid column.
   */
  definition?: true;
};

/**
 * The format of a column: its `valueFormat` (a computed column holds the
 * resolved one there), or the deprecated `valueFormatter`.
 */
export function getColumnFormat<T>(column: InfiniteTableComputedColumn<T>) {
  return column.valueFormat !== undefined
    ? column.valueFormat
    : column.valueFormatter;
}

/**
 * The format of a column when it is given as data (`Intl` options): what an
 * Excel file can use as the number format of the column.
 */
export function getColumnDataFormat<T>(column: InfiniteTableComputedColumn<T>) {
  const format = getColumnFormat(column);
  return isValueFormatData(format) ? format : undefined;
}

/**
 * A column that shows nothing a file can hold: no field, no value getter and
 * no format function, and not a generated group or pivot column (action and
 * checkbox columns, for example).
 */
export function isRenderOnlyColumn<T>(column: InfiniteTableComputedColumn<T>) {
  return (
    column.field === undefined &&
    !column.valueGetter &&
    typeof getColumnFormat(column) !== 'function' &&
    !column.groupByForColumn &&
    !column.pivotColumn
  );
}

/**
 * Every column id in display order, hidden ones included: the column order
 * (start-pinned, unpinned, end-pinned), skipping ids with no column, with
 * the columns the order leaves out inserted before the first end-pinned id.
 */
export function getAllColumnsInOrder<T>(
  map: Map<string, InfiniteTableComputedColumn<T>>,
  order: string[],
  snapshot: Pick<ExportSnapshot<T>, 'columnPinning'>,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of order) {
    if (map.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  const missing: string[] = [];
  map.forEach((_c, id) => {
    if (!seen.has(id)) {
      missing.push(id);
    }
  });
  if (!missing.length) {
    return result;
  }
  const firstEnd = result.findIndex(
    (id) => getComputedPinned(id, snapshot.columnPinning) === 'end',
  );
  if (firstEnd === -1) {
    return result.concat(missing);
  }
  return result.slice(0, firstEnd).concat(missing, result.slice(firstEnd));
}

type SelectColumnsParams<T> = {
  option: ExportColumnsOption<T> | undefined;
  map: Map<string, InfiniteTableComputedColumn<T>>;
  order: string[];
  snapshot: ExportSnapshot<T>;
  /**
   * Visibility to use for the 'visible' default (the rebuilt user columns
   * read the grid's own visibility of the same id).
   */
  isVisible: (column: InfiniteTableComputedColumn<T>) => boolean;
  warnings: WarningCollector;
  /**
   * Whether the list form may define columns the grid doesn't have. When
   * false, a definition whose id isn't in `map` is reported as unknown.
   */
  allowDefinitions: boolean;
};

/**
 * The id of an entry of the `columns` list: a column id, or a column
 * definition's `id`. Undefined for an entry that is neither.
 */
function getEntryId(entry: unknown): string | undefined {
  if (typeof entry === 'string') {
    return entry;
  }
  if (entry && typeof entry === 'object') {
    const id = (entry as { id?: unknown }).id;
    return typeof id === 'string' && id ? id : undefined;
  }
  return undefined;
}

/**
 * The column definitions of a `columns` list whose ids `map` doesn't
 * have, by id, the first one for an id that repeats.
 */
function getColumnDefinitions<T>(
  option: ExportColumnsOption<T> | undefined,
  map: Map<string, InfiniteTableComputedColumn<T>>,
): Record<string, InfiniteTableColumn<T>> | undefined {
  if (!Array.isArray(option)) {
    return undefined;
  }
  let definitions: Record<string, InfiniteTableColumn<T>> | undefined;
  for (const entry of option) {
    if (typeof entry !== 'object' || !entry) {
      continue;
    }
    const id = getEntryId(entry);
    if (id === undefined || map.has(id)) {
      continue;
    }
    definitions = definitions ?? {};
    if (!(id in definitions)) {
      definitions[id] = entry;
    }
  }
  return definitions;
}

/**
 * The `columns` option: which columns, in which order.
 */
export function selectColumns<T>(
  params: SelectColumnsParams<T>,
): ExportColumnEntry<T>[] {
  const { option, map, order, snapshot, isVisible, warnings } = params;
  const allIds = getAllColumnsInOrder(map, order, snapshot);

  const exportedByDefault = (column: InfiniteTableComputedColumn<T>) =>
    isVisible(column) && !isRenderOnlyColumn(column);

  // the pinned value comes from the pinning state, since a hidden column's
  // computedPinned is always false
  const toEntry = (id: string): ExportColumnEntry<T> => ({
    id,
    column: map.get(id)!,
    pinned: getComputedPinned(id, snapshot.columnPinning),
  });

  let entries: ExportColumnEntry<T>[];
  if (option === undefined || option === 'visible') {
    entries = allIds
      .filter((id) => exportedByDefault(map.get(id)!))
      .map(toEntry);
  } else if (option === 'all') {
    entries = allIds
      .filter((id) => !isRenderOnlyColumn(map.get(id)!))
      .map(toEntry);
  } else if (Array.isArray(option)) {
    const definitionsInput = params.allowDefinitions
      ? getColumnDefinitions(option, map)
      : undefined;
    const definitions = definitionsInput
      ? snapshot.computeColumnDefinitions(definitionsInput)
      : undefined;
    entries = [];
    const seen = new Set<string>();
    for (const item of option) {
      const id = getEntryId(item);
      if (id !== undefined && seen.has(id)) {
        continue;
      }
      if (id !== undefined && map.has(id)) {
        seen.add(id);
        entries.push(toEntry(id));
        continue;
      }
      const definition =
        id !== undefined && typeof item === 'object'
          ? definitions?.get(id)
          : undefined;
      if (!definition) {
        warnings.add('columns-unknown', {
          columnId:
            id ??
            String(
              item && typeof item === 'object'
                ? (item as { id?: unknown }).id
                : item,
            ),
        });
        continue;
      }
      seen.add(id!);
      entries.push({
        id: id!,
        column: definition,
        pinned: false,
        definition: true,
      });
    }
  } else {
    const info = { exportedByDefault: false };
    entries = allIds
      .filter((id) => {
        const column = map.get(id)!;
        info.exportedByDefault = exportedByDefault(column);
        return option(column, info);
      })
      .map(toEntry);
  }

  // a pinned column outside its leading / trailing run counts as unpinned
  normalizePinnedRuns(entries);
  return entries;
}

/**
 * Keeps 'start' only on the leading run of start-pinned columns and 'end' only
 * on the trailing run of end-pinned columns.
 */
export function normalizePinnedRuns<T>(entries: ExportColumnEntry<T>[]) {
  let i = 0;
  while (i < entries.length && entries[i].pinned === 'start') {
    i++;
  }
  let j = entries.length - 1;
  while (j >= i && entries[j].pinned === 'end') {
    j--;
  }
  for (let k = i; k <= j; k++) {
    entries[k].pinned = false;
  }
}

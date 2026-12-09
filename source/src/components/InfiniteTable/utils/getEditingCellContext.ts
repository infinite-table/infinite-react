import { getCellContext } from '../components/InfiniteTableRow/columnRendering';
import type { InfiniteTableState } from '../types';
import type { InfiniteTableContextValue } from '../types/InfiniteTableContextValue';
import { devWarning } from '../../../devChecks/devWarning';

export type EditingCell<T> = NonNullable<InfiniteTableState<T>['editingCell']>;

export type EditingCellContextParams<T> = Omit<
  InfiniteTableContextValue<T>,
  'state' | 'computed'
>;

/**
 * Resolves the row of an edit: by primary key when the edit recorded one,
 * falling back to the recorded index. Returns -1 when the row is no longer
 * in the data array.
 *
 * Edits are persisted asynchronously and their callbacks run after the data
 * has changed, so the recorded index can be stale: the edit may have moved
 * the row (its group sorts differently, or its single-row group collapsed)
 * or removed it (filtered out, deleted).
 */
export function resolveEditingCellRowIndex<T>(
  context: EditingCellContextParams<T>,
  editingCell: EditingCell<T>,
): number {
  const { rowIndex, primaryKey } = editingCell;
  const { dataArray } = context.getDataSourceState();

  if (primaryKey !== undefined) {
    const indexByKey = context.dataSourceApi.getIndexByPrimaryKey(primaryKey);

    if (indexByKey !== -1) {
      return indexByKey;
    }
    if (dataArray[rowIndex]?.id !== primaryKey) {
      return -1;
    }
  }

  return dataArray[rowIndex] ? rowIndex : -1;
}

/**
 * Cell context for an edit lifecycle callback, or `null` when the edited
 * row is no longer in the data array. See {@link resolveEditingCellRowIndex}.
 */
export function getEditingCellContext<T>(
  context: EditingCellContextParams<T>,
  editingCell: EditingCell<T>,
) {
  const rowIndex = resolveEditingCellRowIndex(context, editingCell);

  if (rowIndex === -1) {
    return null;
  }

  return getCellContext<T>({
    ...context,
    rowIndex,
    columnId: editingCell.columnId,
  });
}

/** only in development: in production the edit ends without a message */
export function warnEditedRowGone(
  callbackName: string,
  editingCell: EditingCell<any>,
) {
  if (__DEV_CHECKS__) {
    devWarning({
      code: 'EDIT001',
      message: `"${callbackName}" was skipped: the row that was edited (primary key ${String(
        editingCell.primaryKey,
      )}) is no longer in the data, so the edit can't be saved.
The data changed while the cell was edited: a new "data", a filter, or an update that removed the row.`,
      about: `${callbackName}:${String(editingCell.primaryKey)}`,
    });
  }
}

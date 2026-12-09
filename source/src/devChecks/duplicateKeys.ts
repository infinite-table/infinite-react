import type { DataSourceProps } from '../components/DataSource/types';
import type { InfiniteTableRowInfo } from '../components/InfiniteTable/types';
import { devWarning } from './devWarning';

/**
 * DS002: rows that share a primary key.
 *
 * A data source is identified by its `idToIndexMap`, which it keeps for as
 * long as it lives. That map can't be used to find the duplicates: it also has
 * the group rows, and the rows that aren't loaded yet, which have an index for
 * an id.
 */
const rowsByKey = /* @__PURE__ */ new WeakMap<object, Map<unknown, unknown>>();

/** call it before the rows are indexed (again) */
export function startDuplicateKeyCheck(dataSource: object) {
  rowsByKey.set(dataSource, new Map());
}

export function checkDuplicateKey<T>(
  dataSource: object,
  rowInfo: InfiniteTableRowInfo<T>,
  primaryKey: DataSourceProps<T>['primaryKey'],
  debugId: string | undefined,
) {
  const rows = rowsByKey.get(dataSource);
  if (!rows || rowInfo.isGroupRow || rowInfo.data == null) {
    return;
  }
  const { id, data } = rowInfo;
  if (!rows.has(id)) {
    rows.set(id, data);
    return;
  }
  // one pair is enough to find the cause
  rowsByKey.delete(dataSource);

  const name =
    typeof primaryKey === 'function' ? null : `"${String(primaryKey)}"`;
  devWarning({
    code: 'DS002',
    message:
      id == null
        ? `the primary key of the rows is ${id}. ${
            name
              ? `The "primaryKey" of the DataSource is ${name}, and the rows have no value for it: check the spelling, upper and lower case included.`
              : `Check what the "primaryKey" function of the DataSource returns.`
          }
The grid finds rows by their primary key, so every row needs one of its own.`
        : `two rows have the same primary key, ${formatKey(id)}${
            name ? ` (the value of ${name})` : ''
          }.
The grid finds rows by their primary key, so it can't tell the two apart: selecting one selects both, and an update reaches only one of them. Use a "primaryKey" that is unique: another field, or a function that combines several.`,
    about: dataSource,
    details: [rows.get(id), data],
    debugId,
  });
}

/** for trees, where a key only has to be unique among the children of a node */
export function warnAboutDuplicateNodePath(
  dataSource: object,
  nodePath: unknown[],
  debugId: string | undefined,
) {
  devWarning({
    code: 'DS002',
    message: `two nodes of the tree have the same path, ${nodePath
      .map(formatKey)
      .join(' / ')}.
The grid finds nodes by their path, so it can't tell the two apart. The "primaryKey" has to be unique among the children of a node.`,
    about: dataSource,
    debugId,
  });
}

function formatKey(key: unknown) {
  return typeof key === 'string' ? JSON.stringify(key) : String(key);
}

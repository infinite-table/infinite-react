import type {
  DataSourceChange,
  DataSourceTreeChange,
} from '../components/DataSource/DataSourceCache';
import type { NodePath } from '../components/DataSource/TreeExpandState';
import { devWarning } from './devWarning';

// the arrays of rows made by insertData, to name it in API006: the others
// come from insertDataArray
const insertDataRows = /* @__PURE__ */ new WeakSet<object>();

/** insertData calls it with the array it makes for its row */
export function calledWithInsertData<T extends object>(rows: T): T {
  insertDataRows.add(rows);
  return rows;
}

/**
 * API006: `insertData` or `insertDataArray` with position 'before' or 'after'
 * and a `primaryKey` that no row has, or in tree data a `nodePath` that no
 * node is at, so the rows are not added (Indexer.indexArrayWithChanges and
 * Indexer.indexTreeWithChanges call this).
 *
 * Checked when the change is applied, not when the method is called: in a
 * batch, the row can be added by an earlier call.
 *
 * Not reported:
 * - for a row removed earlier in the same batch: the rows take its place;
 * - when there are no rows (no top-level nodes in a tree): the rows are added
 *   at the end;
 * - for an insert of no rows.
 */
export function warnAboutMissingInsertAnchor<T>(
  /** stands for the DataSource: the same object for as long as it lives */
  dataSource: object,
  change:
    | Extract<DataSourceChange<T>, { type: 'insert' }>
    | Extract<
        DataSourceTreeChange<T>,
        { type: 'insert'; position: 'before' | 'after' }
      >,
  debugId: string | undefined,
) {
  const method = insertDataRows.has(change.rows)
    ? 'insertData'
    : 'insertDataArray';
  const count = change.rows.length;
  // tree data, called with a node path: a call with a primary key has the
  // key, and the node path the key had when it was called
  const nodePath: NodePath | null =
    'nodePath' in change &&
    change.primaryKey === undefined &&
    change.nodePath.length
      ? change.nodePath
      : null;
  devWarning({
    code: 'API006',
    message: nodePath
      ? `"${method}" was called with { position: "${
          change.position
        }", nodePath: ${formatPath(
          nodePath,
        )} }, but there is no node at that path, so ${
          count === 1 ? 'the node was' : `the ${count} nodes were`
        } not added.
Insert next to a node that is there: check the path, and the type of its keys (1 is not "1"). A node is gone when it, or a node above it, was removed by an earlier call; when the node itself was removed in the same batch, the nodes inserted next to it take its place. To add nodes as the first or last children of a node, use position "start" or "end" with its nodePath.`
      : `"${method}" was called with { position: "${
          change.position
        }", primaryKey: ${formatKey(
          change.primaryKey,
        )} }, but no row has that primary key, so ${
          count === 1 ? 'the row was' : `the ${count} rows were`
        } not added.
Insert next to a row that is there: check the key, and its type (1 is not "1"). A row removed by an earlier call is gone, unless it was removed in the same batch: then the rows inserted next to it take its place. To add rows with no row next to them, use position "start" or "end".`,
    about: dataSource,
    // the rows not added
    details: [count === 1 ? change.rows[0] : change.rows],
    debugId,
  });
}

function formatKey(key: unknown) {
  return typeof key === 'string' ? JSON.stringify(key) : String(key);
}

function formatPath(nodePath: NodePath) {
  return `[${nodePath.map(formatKey).join(', ')}]`;
}

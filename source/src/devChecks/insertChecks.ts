import type { DataSourceChange } from '../components/DataSource/DataSourceCache';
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
 * and a `primaryKey` that no row has, so the rows are not added
 * (Indexer.indexArrayWithChanges calls this).
 *
 * Checked when the change is applied, not when the method is called: in a
 * batch, the row can be added by an earlier call.
 *
 * Not reported:
 * - for a row removed earlier in the same batch: the rows take its place;
 * - when there are no rows: the rows are added at the end;
 * - for an insert of no rows;
 * - in a tree, where the rows are inserted by `nodePath`.
 */
export function warnAboutMissingInsertAnchor<T>(
  /** stands for the DataSource: the same object for as long as it lives */
  dataSource: object,
  change: Extract<DataSourceChange<T>, { type: 'insert' }>,
  debugId: string | undefined,
) {
  const method = insertDataRows.has(change.rows)
    ? 'insertData'
    : 'insertDataArray';
  const count = change.rows.length;
  devWarning({
    code: 'API006',
    message: `"${method}" was called with { position: "${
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

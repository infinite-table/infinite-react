import {
  DataSourceApi,
  DataSourceComponentActions,
  DataSourceCRUDParam,
  DataSourceSingleSortInfo,
  DataSourceState,
  DataSourceUpdateParam,
  UpdateChildrenFn,
  WaitForNodeOptions,
} from '.';
import { InfiniteTableRowInfo } from '../InfiniteTable/types';
import { DataSourceCache } from './DataSourceCache';
import { getRowInfoAt, getRowInfoArray } from './dataSourceGetters';
import { getIdToIndexMap } from './state/reducer';
import { TreeApi, TreeApiImpl } from './TreeApi';
import { RowDisabledState } from './RowDisabledState';
import { NodePath } from './TreeExpandState';
import { DataSourceInsertParam } from './types';
import { calledWithInsertData } from '../../devChecks/insertChecks';
import { DeepMap } from '../../utils/DeepMap';
import { NodePathRenames } from './NodePathRenames';
import { checkDataChangeWithLazyLoad } from '../../devChecks/lazyLoadChecks';

const DEFAULT_NODE_PATH_WAIT_TIMEOUT = 1000;

type GetDataSourceApiParam<T> = {
  getState: () => DataSourceState<T>;
  actions: DataSourceComponentActions<T>;
};

export function getDataSourceApi<T>(
  param: GetDataSourceApiParam<T>,
): DataSourceApi<T> {
  return new DataSourceApiImpl<T>(param);
}

type DataSourceOperation<T> =
  | {
      type: 'update';
      primaryKeys: any[];
      nodePaths?: never;
      array: Partial<T>[];
      metadata: any;
    }
  | {
      type: 'update';
      primaryKeys?: never;
      nodePaths: NodePath[];
      // when called with the primary keys of the nodes (updateData on a
      // tree): the primary keys, and nodePaths are their paths then
      nodePrimaryKeys?: any[];
      array: (Partial<T> | UpdateChildrenFn<T>)[];
      metadata: any;
    }
  | {
      type: 'delete';
      primaryKeys: any[];
      nodePaths?: never;
      metadata: any;
    }
  | {
      type: 'delete';
      primaryKeys?: never;
      nodePaths: NodePath[];
      // as for 'update'
      nodePrimaryKeys?: any[];
      metadata: any;
    }
  | {
      type: 'insert';
      array: T[];
      position: 'before' | 'after';
      // here the primary key is the primary key of the item relative to which
      // the insert is being made - so before or after this primaryKey
      primaryKey: any;
      nodePath?: never;
      // for an insert at the start or the end: the primary key is the first
      // or last row when it was called, but the rows go at the start or the
      // end of the rows there are when it is applied
      edge?: 'start' | 'end';
      metadata: any;
    }
  | {
      type: 'insert';
      array: T[];
      position: 'before' | 'after';
      // here the primary key is the primary key of the item relative to which
      // the insert is being made - so before or after this primaryKey
      primaryKey?: never;
      nodePath: NodePath;
      // when called with a primary key: that primary key, and nodePath is its
      // path then
      nodePrimaryKey?: any;
      // for an insert at the start or the end of the top-level nodes: the
      // node path is the first or last one when it was called, but the nodes
      // go at the start or the end of the ones there are when it is applied
      edge?: 'start' | 'end';
      metadata: any;
    }
  | {
      type: 'replace-all';
      array: T[];
      metadata: any;
    };

class DataSourceApiImpl<T> implements DataSourceApi<T> {
  private pendingOperations: DataSourceOperation<T>[] = [];

  public treeApi: TreeApi<T>;

  private getState: () => DataSourceState<T>;
  private actions: DataSourceComponentActions<T>;
  //@ts-ignore
  private batchOperationRafId: any = 0;
  //@ts-ignore
  private batchOperationTimeoutId: any = 0;

  constructor(param: GetDataSourceApiParam<T>) {
    this.getState = param.getState;
    this.getState().__apiRef.current = this;
    this.actions = param.actions;
    this.treeApi = new TreeApiImpl({ ...param, dataSourceApi: this });
  }

  private pendingPromise: Promise<boolean> | null = null;
  private resolvePendingPromise: ((value: boolean) => void) | null = null;

  toPrimaryKey = (data: T): any => {
    return this.getState().toPrimaryKey(data);
  };

  getPendingOperationPromise(): Promise<boolean> | null {
    return this.pendingPromise;
  }

  batchOperation(operation: DataSourceOperation<T>) {
    if (!this.pendingPromise) {
      this.pendingPromise = new Promise((resolve) => {
        this.resolvePendingPromise = resolve;
      });

      const delay = Math.max(0, this.getState().batchOperationDelay ?? 0);

      if (delay === 0) {
        this.batchOperationRafId = setTimeout(() => {
          this.commit();
        });
      } else {
        this.batchOperationTimeoutId = setTimeout(() => {
          this.batchOperationRafId = setTimeout(() => {
            this.commit();
          });
        }, delay);
      }
    }
    if (operation.type === 'replace-all') {
      this.pendingOperations.length = 0;
    }

    this.pendingOperations.push(operation);

    return this.pendingPromise;
  }

  /**
   * What onDataMutations reports for the rows added in this batch. They are
   * not in the data yet, so an update or a removal of one, made before the
   * batch is committed, has no original data: the update is reported in the
   * insert of the row, and a row removed is not reported as inserted. The
   * rows inserted before or after a removed row, before or after it was
   * removed, are reported in its place, in the order they have with the row
   * there.
   *
   * The rows themselves come from the changes, which the indexer applies in
   * the order they were made (see DataSourceCache.addChange).
   */
  private applyToRowsAddedInBatch(
    operations: DataSourceOperation<T>[],
  ): DataSourceOperation<T>[] {
    if (!operations.some((operation) => operation.type === 'insert')) {
      return operations;
    }
    const state = this.getState();
    if (state.isTree) {
      // only what is reported needs it: onTreeDataMutations, and the info
      // onDataArrayChange gets. Without them, the mutations are the calls
      // as they were made
      return state.onTreeDataMutations || state.onDataArrayChange
        ? this.applyToNodesAddedInBatch(operations)
        : operations;
    }

    type Insert = Extract<
      DataSourceOperation<T>,
      { type: 'insert'; nodePath?: never }
    >;
    type AddedRow = {
      data: T;
      metadata: any;
      // the inserts made before or after it, once it was added
      anchored: AddedInsert[] | null;
      removed: boolean;
    };
    type AddedInsert = {
      operation: Insert;
      rows: AddedRow[];
      // the row added in this batch it was inserted next to: when that row
      // is removed, its rows take its place
      anchor: AddedRow | undefined;
    };

    // the rows added so far in the batch, by primary key
    const addedRows = new Map<any, AddedRow>();
    // the rows added and then removed, by primary key (the last one removed)
    const removedRows = new Map<any, AddedRow>();
    const result: (DataSourceOperation<T> | AddedInsert)[] = [];
    // after a replace-all, the rows in the data now are gone
    let replacedAll = false;
    // a row in the data is not one of the rows added
    const addedRow = (primaryKey: any, rows = addedRows) => {
      const row = rows.get(primaryKey);
      return row && (replacedAll || !this.getDataByPrimaryKey(primaryKey))
        ? row
        : undefined;
    };

    for (const operation of operations) {
      if (operation.type === 'replace-all') {
        addedRows.clear();
        removedRows.clear();
        replacedAll = true;
        result.push(operation);
        continue;
      }
      if (operation.type === 'insert' && !operation.nodePath) {
        // an insert at the start or the end is not next to a row: its primary
        // key is the first or last row of the data when it was called
        const anchor = operation.edge
          ? undefined
          : addedRow(operation.primaryKey) ??
            addedRow(operation.primaryKey, removedRows);
        const insert: AddedInsert = {
          operation,
          rows: operation.array.map((data) => ({
            data,
            metadata: operation.metadata,
            anchored: null,
            removed: false,
          })),
          anchor,
        };
        if (anchor) {
          (anchor.anchored ??= []).push(insert);
        }
        insert.rows.forEach((row) => {
          addedRows.set(this.toPrimaryKey(row.data), row);
        });
        result.push(insert);
        continue;
      }
      if (
        (operation.type !== 'update' && operation.type !== 'delete') ||
        !operation.primaryKeys
      ) {
        result.push(operation);
        continue;
      }

      const array: Partial<T>[] = [];
      const primaryKeys: any[] = [];

      operation.primaryKeys.forEach((primaryKey, index) => {
        const added = addedRow(primaryKey);
        if (!added) {
          if (operation.type === 'update') {
            array.push(operation.array[index]);
          }
          primaryKeys.push(primaryKey);
          return;
        }

        if (operation.type === 'update') {
          added.data = { ...added.data, ...operation.array[index] };
          return;
        }

        added.removed = true;
        addedRows.delete(primaryKey);
        removedRows.set(primaryKey, added);
      });

      if (primaryKeys.length === operation.primaryKeys.length) {
        result.push(operation);
      } else if (primaryKeys.length) {
        result.push(
          operation.type === 'update'
            ? { ...operation, array, primaryKeys }
            : { ...operation, primaryKeys },
        );
      }
    }

    // the rows of an insert, a removed row replaced by the rows that take its
    // place: as with the row there, the rows inserted before it, in the order
    // of the calls, then the rows inserted after it, the last call first
    const rowsOf = (insert: AddedInsert) => {
      const rows: AddedRow[] = [];
      const stack: AddedRow[] = [];
      const pushRows = (insert: AddedInsert) => {
        for (let i = insert.rows.length - 1; i >= 0; i--) {
          stack.push(insert.rows[i]);
        }
      };
      pushRows(insert);
      while (stack.length) {
        const row = stack.pop()!;
        if (!row.removed) {
          rows.push(row);
          continue;
        }
        const anchored = row.anchored;
        if (!anchored) {
          continue;
        }
        // pushed in reverse, as the stack is read from the end
        for (let i = 0; i < anchored.length; i++) {
          if (anchored[i].operation.position === 'after') {
            pushRows(anchored[i]);
          }
        }
        for (let i = anchored.length - 1; i >= 0; i--) {
          if (anchored[i].operation.position === 'before') {
            pushRows(anchored[i]);
          }
        }
      }
      return rows;
    };

    const operationsToCommit: DataSourceOperation<T>[] = [];

    result.forEach((item) => {
      if (!('rows' in item)) {
        operationsToCommit.push(item);
        return;
      }
      if (item.anchor && item.anchor.removed) {
        // its rows are in the place of that row
        return;
      }
      // a new array, so the one given to the api is not changed. The rows
      // that came from another insert keep its metadata: one insert for each
      // run of rows with the same metadata, after the last row of the one
      // before
      let insert: Insert | null = null;
      rowsOf(item).forEach((row) => {
        if (!insert || insert.metadata !== row.metadata) {
          insert = insert
            ? {
                ...item.operation,
                array: [],
                position: 'after',
                primaryKey: this.toPrimaryKey(
                  insert.array[insert.array.length - 1],
                ),
                metadata: row.metadata,
              }
            : { ...item.operation, array: [], metadata: row.metadata };
          operationsToCommit.push(insert);
        }
        insert.array.push(row.data);
      });
    });

    return operationsToCommit;
  }

  /**
   * What onTreeDataMutations reports for the nodes added in this batch, as
   * applyToRowsAddedInBatch for rows: a node added and then removed is not
   * reported as inserted (nor as removed), an update of a node added is
   * reported in its insert, and the nodes inserted before or after a node
   * added and then removed are reported in its place.
   *
   * Here a change to a node added is folded into it, and a change under it
   * (an update, a removal, its children changed) is left out: it is in the
   * data of that node. Once the tree is worked out, the nodes inserted are
   * reported with the data they have in it, and the ones not in it, or under
   * another node inserted, are left out (Indexer.reportTreeInserts): a node
   * inserted under a node added, or into the children of a node removed or
   * replaced later in the batch.
   *
   * As the indexer (Indexer.indexTreeWithChanges), a change made with a
   * primary key is to the node added last with it, and a change made with a
   * node path to the node added last at that path. An update that gives a
   * node added another primary key moves it to the path with that one. The
   * changes made with a primary key find only the nodes inserted, not the
   * nodes under them: those changes are left as they are, and their node
   * path is empty, so they are not reported.
   */
  private applyToNodesAddedInBatch(
    operations: DataSourceOperation<T>[],
  ): DataSourceOperation<T>[] {
    // one insert, with no change after it (a replace-all is always first):
    // nothing to apply, as for addDataArray or replaceAllData on their own
    let inserts = 0;
    let changedAfterInsert = false;
    for (let i = 0, len = operations.length; i < len; i++) {
      if (operations[i].type === 'insert') {
        inserts++;
      } else if (inserts) {
        changedAfterInsert = true;
      }
    }
    if (inserts === 1 && !changedAfterInsert) {
      return operations;
    }

    type Insert = Extract<
      DataSourceOperation<T>,
      { type: 'insert'; nodePath: NodePath }
    >;
    type AddedNode = {
      data: T;
      metadata: any;
      // the path of the node it was inserted next to, without that node: the
      // path of the array it is in
      parentPath: NodePath;
      // its primary key: the changes find it by it (an update may give it
      // another one)
      primaryKey: any;
      // the inserts made before or after it, once it was added
      anchored: AddedInsert[] | null;
      removed: boolean;
    };
    type AddedInsert = {
      operation: Insert;
      rows: AddedNode[];
      // the node added in this batch it was inserted next to: when that node
      // is removed, its nodes take its place
      anchor: AddedNode | undefined;
    };

    const pathOf = (node: AddedNode) => [...node.parentPath, node.primaryKey];

    // the nodes added so far in the batch, by path, and the ones added and
    // then removed (the last one removed at each path)
    const addedNodes = new DeepMap<any, AddedNode>();
    const removedNodes = new DeepMap<any, AddedNode>();
    // by primary key, the node added last with it (it may be removed)
    const addedById = new Map<any, AddedNode>();
    const result: (DataSourceOperation<T> | AddedInsert)[] = [];

    // the node added at this path, or the node added that it is under
    const addedAtOrAbove = (nodePath: NodePath) => {
      for (let i = 1, len = nodePath.length; i <= len; i++) {
        const path = i === len ? nodePath : nodePath.slice(0, i);
        const node = addedNodes.get(path) ?? removedNodes.get(path);
        if (node) {
          return { node, under: i < len };
        }
      }
      return undefined;
    };

    for (const operation of operations) {
      if (operation.type === 'replace-all') {
        addedNodes.clear();
        removedNodes.clear();
        addedById.clear();
        result.push(operation);
        continue;
      }
      if (operation.type === 'insert') {
        const insertOperation = operation as Insert;
        const { nodePath, nodePrimaryKey } = insertOperation;
        // an insert at the start or the end is not next to a node: its node
        // path is the first or last top-level node when it was called
        let anchor: AddedNode | undefined;
        let parentPath: NodePath;
        if (insertOperation.edge) {
          parentPath = [];
        } else if (nodePrimaryKey !== undefined) {
          anchor = addedById.get(nodePrimaryKey);
          parentPath = anchor ? anchor.parentPath : nodePath.slice(0, -1);
        } else {
          anchor = nodePath.length
            ? addedNodes.get(nodePath) ?? removedNodes.get(nodePath)
            : undefined;
          parentPath = nodePath.slice(0, -1);
        }
        const insert: AddedInsert = {
          operation: insertOperation,
          rows: insertOperation.array.map((data) => ({
            data,
            metadata: insertOperation.metadata,
            parentPath,
            primaryKey: this.toPrimaryKey(data),
            anchored: null,
            removed: false,
          })),
          anchor,
        };
        if (anchor) {
          (anchor.anchored ??= []).push(insert);
        }
        insert.rows.forEach((row) => {
          addedNodes.set(pathOf(row), row);
          addedById.set(row.primaryKey, row);
        });
        result.push(insert);
        continue;
      }
      if (!operation.nodePaths) {
        result.push(operation);
        continue;
      }

      const { nodePaths, nodePrimaryKeys } = operation;
      const keptNodePaths: NodePath[] = [];
      const keptPrimaryKeys: any[] = [];
      const keptArray: (Partial<T> | UpdateChildrenFn<T>)[] = [];

      nodePaths.forEach((nodePath, index) => {
        const primaryKey = nodePrimaryKeys?.[index];
        let node: AddedNode | undefined;
        let under = false;
        if (primaryKey !== undefined) {
          node = addedById.get(primaryKey);
        } else {
          const found = addedAtOrAbove(nodePath);
          node = found?.node;
          under = !!found?.under;
        }

        if (!node) {
          keptNodePaths.push(nodePath);
          keptPrimaryKeys.push(primaryKey);
          if (operation.type === 'update') {
            keptArray.push(operation.array[index]);
          }
          return;
        }
        // a change to a node added, or under it, is in its data: a change
        // to a node removed (or under it) does nothing
        if (under || node.removed) {
          return;
        }
        if (operation.type === 'update') {
          const data = operation.array[index];
          if (typeof data !== 'function') {
            node.data = { ...node.data, ...data } as T;
            const pk = this.toPrimaryKey(node.data);
            if (pk !== node.primaryKey) {
              // the changes after it find it by the new primary key and
              // path, not by the ones it had
              const path = pathOf(node);
              if (addedNodes.get(path) === node) {
                addedNodes.delete(path);
              }
              if (addedById.get(node.primaryKey) === node) {
                addedById.delete(node.primaryKey);
              }
              node.primaryKey = pk;
              addedNodes.set(pathOf(node), node);
              addedById.set(pk, node);
            }
          }
          return;
        }
        node.removed = true;
        const path = pathOf(node);
        if (addedNodes.get(path) === node) {
          addedNodes.delete(path);
        }
        removedNodes.set(path, node);
      });

      if (keptNodePaths.length === nodePaths.length) {
        result.push(operation);
      } else if (keptNodePaths.length) {
        const kept = {
          nodePaths: keptNodePaths,
          nodePrimaryKeys: nodePrimaryKeys ? keptPrimaryKeys : undefined,
        };
        result.push(
          operation.type === 'update'
            ? { ...operation, ...kept, array: keptArray }
            : { ...operation, ...kept },
        );
      }
    }

    // the nodes of an insert, a removed node replaced by the nodes that take
    // its place: as with the node there, the nodes inserted before it, in the
    // order of the calls, then the nodes inserted after it, the last call
    // first
    const rowsOf = (insert: AddedInsert) => {
      const rows: AddedNode[] = [];
      const stack: AddedNode[] = [];
      const pushRows = (insert: AddedInsert) => {
        for (let i = insert.rows.length - 1; i >= 0; i--) {
          stack.push(insert.rows[i]);
        }
      };
      pushRows(insert);
      while (stack.length) {
        const row = stack.pop()!;
        if (!row.removed) {
          rows.push(row);
          continue;
        }
        const anchored = row.anchored;
        if (!anchored) {
          continue;
        }
        // pushed in reverse, as the stack is read from the end
        for (let i = 0; i < anchored.length; i++) {
          if (anchored[i].operation.position === 'after') {
            pushRows(anchored[i]);
          }
        }
        for (let i = anchored.length - 1; i >= 0; i--) {
          if (anchored[i].operation.position === 'before') {
            pushRows(anchored[i]);
          }
        }
      }
      return rows;
    };

    const operationsToCommit: DataSourceOperation<T>[] = [];

    result.forEach((item) => {
      if (!('rows' in item)) {
        operationsToCommit.push(item);
        return;
      }
      if (item.anchor && item.anchor.removed) {
        // its nodes are in the place of that node
        return;
      }
      // next to a node added in the batch: the node path that node has (its
      // primary key may have changed, or the insert was called with it)
      const first: Insert = item.anchor
        ? {
            ...item.operation,
            nodePath: [
              ...item.anchor.parentPath,
              this.toPrimaryKey(item.anchor.data),
            ],
          }
        : item.operation;
      // a new array, so the one given to the api is not changed. The nodes
      // that came from another insert keep its metadata: one insert for each
      // run of nodes with the same metadata, after the last node of the one
      // before
      let insert: Insert | null = null;
      rowsOf(item).forEach((row) => {
        if (!insert || insert.metadata !== row.metadata) {
          insert = insert
            ? {
                ...first,
                array: [],
                position: 'after',
                nodePath: [
                  ...first.nodePath.slice(0, -1),
                  this.toPrimaryKey(insert.array[insert.array.length - 1]),
                ],
                metadata: row.metadata,
              }
            : { ...first, array: [], metadata: row.metadata };
          operationsToCommit.push(insert);
        }
        insert.array.push(row.data);
      });
    });

    return operationsToCommit;
  }

  private commitOperations(operations: DataSourceOperation<T>[]) {
    if (!operations.length) {
      return;
    }

    const changes = operations;
    // what onDataMutations reports
    operations = this.applyToRowsAddedInBatch(operations);

    const currentCache = this.getState().cache;

    const { isTree, nodesKey } = this.getState();

    let cache = currentCache
      ? DataSourceCache.clone(currentCache, { light: true })
      : new DataSourceCache<T>({ nodesKey: isTree ? nodesKey : undefined });

    // tree data: the primary keys of the nodes the operations so far may have
    // put in the tree (the nodes inserted, a replace-all included), and of
    // the nodes whose children they replaced. A change by node path to a node
    // under one of them is to a node that may not be there yet: the changes
    // are applied in order (see Indexer.indexTreeWithChanges), so it is made
    // and isn't warned about
    const addedInBatch = new Set<any>();
    const childrenChangedInBatch = new Set<any>();
    const mayBeAddedInBatch = (nodePath: NodePath) => {
      for (let i = 0, len = nodePath.length; i < len; i++) {
        if (
          addedInBatch.has(nodePath[i]) ||
          (i < len - 1 && childrenChangedInBatch.has(nodePath[i]))
        ) {
          return true;
        }
      }
      return false;
    };
    // the data at the node path, for what onDataMutations reports
    const dataAtNodePath = (nodePath: NodePath): T | null => {
      // a node path is empty when it was called with the primary key of a
      // node that was not there (it may be added in the batch)
      if (!nodePath.length) {
        return null;
      }
      const data = this.getState().indexer.getDataForNodePath(nodePath);
      if (data || mayBeAddedInBatch(nodePath)) {
        return data ?? null;
      }
      // warns in development: the node isn't there
      return this.getDataByNodePath(nodePath);
    };

    // tree data: the node paths changed by the updates so far that gave a
    // node of the data another primary key (see NodePathRenames). A change
    // after one finds the node, and the nodes under it, by the new path, as
    // the indexer does; the data reported is at the path it had before the
    // batch. `renamedPaths` has that path, by the primary key they gave it
    const renames = new NodePathRenames();
    const renamedPaths = new Map<any, NodePath>();
    // the node a change is to: the path it had before the batch, and the one
    // it has at this point of it (the node path the change was called with,
    // or the one its primary key gives), or null when the node there before
    // the batch has another primary key now
    const pathsOf = (
      nodePath: NodePath,
      primaryKey: any,
    ): { before: NodePath; now: NodePath } | null => {
      if (!renames.size) {
        return { before: nodePath, now: nodePath };
      }
      if (primaryKey === undefined) {
        const before = renames.backward(nodePath);
        const now = renames.forward(before);
        return now.length === nodePath.length &&
          now.every((key, i) => key === nodePath[i])
          ? { before, now }
          : null;
      }
      const before = nodePath.length ? nodePath : renamedPaths.get(primaryKey);
      if (!before) {
        return { before: nodePath, now: nodePath };
      }
      const now = renames.forward(before);
      return now[now.length - 1] === primaryKey ? { before, now } : null;
    };
    const primaryKeyField = this.getState().primaryKey;
    // the primary key a node has after an update by node path
    const primaryKeyAfter = (
      nodePath: NodePath,
      data: Partial<T>,
      originalData: T,
    ) => {
      if (typeof primaryKeyField === 'string') {
        return Object.prototype.hasOwnProperty.call(data, primaryKeyField)
          ? data[primaryKeyField as keyof T]
          : nodePath[nodePath.length - 1];
      }
      // with a function, from the data before the batch: the update gives
      // it another primary key when it changes the one of that data
      const pk = this.toPrimaryKey({ ...originalData, ...data } as T);
      return pk === this.toPrimaryKey(originalData)
        ? nodePath[nodePath.length - 1]
        : pk;
    };

    operations.forEach((operation) => {
      switch (operation.type) {
        case 'update':
          operation.array.forEach((data, index) => {
            if (operation.primaryKeys) {
              const key = operation.primaryKeys[index];
              const originalData = this.getDataByPrimaryKey(key);
              if (originalData) {
                cache.update(
                  operation.primaryKeys[index],
                  data as Partial<T>,
                  originalData,
                  operation.metadata,
                );
              }
            } else if (operation.nodePaths) {
              const primaryKey = operation.nodePrimaryKeys?.[index];
              const paths = pathsOf(operation.nodePaths[index], primaryKey);
              // reported at the path it has at this point of the batch
              const nodePath = paths ? paths.now : operation.nodePaths[index];
              const originalData = paths ? dataAtNodePath(paths.before) : null;

              if (
                paths &&
                paths.before.length &&
                (typeof data === 'function' ||
                  (nodesKey &&
                    Object.prototype.hasOwnProperty.call(data, nodesKey)))
              ) {
                childrenChangedInBatch.add(
                  paths.before[paths.before.length - 1],
                );
              }

              if (originalData) {
                if (typeof data === 'function') {
                  cache.updateChildren(
                    nodePath,
                    data,
                    originalData,
                    operation.metadata,
                  );
                } else {
                  cache.updateNodePath(
                    nodePath,
                    data,
                    originalData,
                    operation.metadata,
                  );
                  if (primaryKey === undefined) {
                    const pk = primaryKeyAfter(nodePath, data, originalData);
                    if (pk !== nodePath[nodePath.length - 1]) {
                      renames.add(nodePath, [...nodePath.slice(0, -1), pk]);
                      renamedPaths.set(pk, paths!.before);
                    }
                  }
                }
              }
            }
          });
          break;
        case 'delete':
          if (operation.primaryKeys) {
            operation.primaryKeys.forEach((key) => {
              const originalData = this.getDataByPrimaryKey(key);
              if (originalData) {
                cache.delete(key, originalData, operation.metadata);
              }
            });
          } else if (operation.nodePaths) {
            const { nodePrimaryKeys } = operation;
            operation.nodePaths.forEach((nodePath, index) => {
              const paths = pathsOf(nodePath, nodePrimaryKeys?.[index]);
              const originalData = paths ? dataAtNodePath(paths.before) : null;
              if (originalData) {
                cache.deleteNodePath(
                  paths!.now,
                  originalData,
                  operation.metadata,
                );
              }
            });
          }
          break;
        case 'insert':
          let pk = operation.primaryKey;
          let position = operation.position;

          if (operation.nodePath) {
            // a copy: the node path given to the api is not changed
            let nodePath = operation.nodePath.slice();
            const anchorKey = operation.nodePrimaryKey;
            if (renames.size && anchorKey !== undefined) {
              // next to a node found by its primary key: the path it has at
              // this point of the batch (or, when it has another primary key
              // now, the path the one it had gives)
              const before = nodePath.length
                ? nodePath
                : renamedPaths.get(anchorKey);
              if (before) {
                const now = renames.forward(before);
                nodePath =
                  now[now.length - 1] === anchorKey
                    ? now
                    : renames.forwardAbove(before);
              }
            }
            operation.array.forEach((data) => {
              cache.insertNodePath(
                nodePath,
                data,
                position,
                operation.metadata,
              );
              // in order to respect the order of the insertions, we need to
              // update the nodePath to the nodePath of the last inserted item
              pk = this.toPrimaryKey(data);
              addedInBatch.add(pk);
              nodePath = [...nodePath.slice(0, -1), pk];
              // and we need to change the position to 'after' for the next
              position = 'after';
            });
          } else {
            operation.array.forEach((data) => {
              cache.insert(pk, data, position, operation.metadata);

              // in order to respect the order of the insertions, we need to
              // update the pk to the primary key of the last inserted item
              pk = this.toPrimaryKey(data);
              // and we need to change the position to 'after' for the next
              position = 'after';
            });
          }
          break;
        case 'replace-all':
          cache.resetDataSource(operation.metadata);
          break;
      }
    });

    if (!isTree) {
      // the rows come from the changes, applied in the order they were made
      changes.forEach((change) => {
        switch (change.type) {
          case 'replace-all':
            cache.addChange({ type: 'clear-all' });
            break;
          case 'insert':
            if (!change.nodePath) {
              cache.addChange({
                type: 'insert',
                rows: change.array,
                position: change.edge ?? change.position,
                primaryKey: change.primaryKey,
              });
            }
            break;
          case 'update':
            change.primaryKeys?.forEach((primaryKey, index) => {
              cache.addChange({
                type: 'update',
                primaryKey,
                data: change.array[index] as Partial<T>,
              });
            });
            break;
          case 'delete':
            change.primaryKeys?.forEach((primaryKey) => {
              cache.addChange({ type: 'delete', primaryKey });
            });
            break;
        }
      });
    } else {
      // the tree comes from the changes, applied in the order they were made
      changes.forEach((change) => {
        switch (change.type) {
          case 'replace-all':
            cache.addTreeChange({ type: 'clear-all' });
            break;
          case 'insert':
            if (change.edge) {
              cache.addTreeChange({
                type: 'insert',
                rows: change.array,
                position: change.edge,
              });
            } else if (change.nodePath) {
              cache.addTreeChange({
                type: 'insert',
                rows: change.array,
                position: change.position,
                nodePath: change.nodePath.slice(),
                primaryKey: change.nodePrimaryKey,
              });
            }
            break;
          case 'update':
            change.nodePaths?.forEach((nodePath, index) => {
              const data = change.array[index];
              if (typeof data === 'function') {
                cache.addTreeChange({
                  type: 'update-children',
                  nodePath: nodePath.slice(),
                  children: data,
                });
              } else {
                cache.addTreeChange({
                  type: 'update',
                  nodePath: nodePath.slice(),
                  primaryKey: change.nodePrimaryKeys?.[index],
                  data,
                });
              }
            });
            break;
          case 'delete':
            change.nodePaths?.forEach((nodePath, index) => {
              cache.addTreeChange({
                type: 'delete',
                nodePath: nodePath.slice(),
                primaryKey: change.nodePrimaryKeys?.[index],
              });
            });
            break;
        }
      });
    }

    // this.actions.originalLazyGroupDataChangeDetect = getChangeDetect();
    this.actions.cache = cache;
  }

  flush() {
    return this.commit();
  }

  waitForNodePath(
    nodePath: NodePath,
    options?: { timeout?: number },
  ): Promise<boolean> {
    const state = this.getState();

    if (this.isNodePathAvailable(nodePath)) {
      return Promise.resolve(true);
    }

    const timeout = options?.timeout ?? DEFAULT_NODE_PATH_WAIT_TIMEOUT;

    const result = state.waitForNodePathPromises.get(nodePath);

    if (result) {
      return result.promise;
    }

    const timestamp = Date.now();
    let resolve: (value: boolean) => void = () => {};

    const promise = new Promise<boolean>((res) => {
      let resolved: boolean | undefined;
      let timeoutId: any;

      resolve = (value: boolean) => {
        clearTimeout(timeoutId);
        resolved = value;
        state.waitForNodePathPromises.delete(nodePath);
        res(value);
      };

      timeoutId = setTimeout(() => {
        if (resolved === undefined) {
          resolve(false);
        }
      }, timeout);
    });

    state.waitForNodePathPromises.set(nodePath, {
      timestamp,
      promise,
      resolve,
    });

    return promise;
  }

  commit() {
    this.commitOperations(this.pendingOperations);
    this.pendingOperations.length = 0;

    const pendingPromise = this.pendingPromise;
    if (pendingPromise && this.resolvePendingPromise) {
      const resolve = this.resolvePendingPromise;
      // let's resolve the promise in the next frame
      // so we give the DataSource reducer the chance to pick up the commited operations
      // and recompute the dataSource array (the row infos)
      // so the updated data is available when the promise is resolved
      //
      // a hidden tab gets no animation frames, so there a timer resolves the
      // promise too (whichever fires first). It is a timer, not a microtask or
      // scheduler.yield(), so it still runs after the framework has
      // recomputed the row infos.
      let done = false;
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const rafId = requestAnimationFrame(() => {
        if (done) {
          return;
        }
        done = true;
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
        resolve(true);
      });
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        timeoutId = setTimeout(() => {
          if (done) {
            return;
          }
          done = true;
          if (typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
          }
          resolve(true);
        }, 16);
      }
      this.pendingPromise = null;
      this.resolvePendingPromise = null;
    }

    return pendingPromise || Promise.resolve(true);
  }

  getRowInfoArray = () => {
    return getRowInfoArray(this.getState);
  };
  getRowInfoByIndex = (index: number): InfiniteTableRowInfo<T> | null => {
    return getRowInfoAt(index, this.getState) ?? null;
  };
  getRowInfoByPrimaryKey = (id: any): InfiniteTableRowInfo<T> | null => {
    const index = this.getIndexByPrimaryKey(id);
    return this.getRowInfoByIndex(index);
  };

  getRowInfoByNodePath = (
    nodePath: NodePath,
  ): InfiniteTableRowInfo<T> | null => {
    const index = this.getIndexByNodePath(nodePath);
    return this.getRowInfoByIndex(index);
  };

  getIndexByPrimaryKey = (id: any) => {
    const map = getIdToIndexMap(this.getState());
    return map.get(id) ?? -1;
  };
  getIndexByNodePath = (nodePath: NodePath) => {
    const map = this.getState().pathToIndexMap;
    return map.get(nodePath) ?? -1;
  };
  getNodePathById = (id: any): NodePath | null => {
    const map = this.getState().idToPathMap;
    return map.get(id) ?? null;
  };
  getNodePathByIndex = (index: number): NodePath | null => {
    const rowInfo = this.getRowInfoByIndex(index);
    return rowInfo && rowInfo.isTreeNode ? rowInfo.nodePath : null;
  };
  getPrimaryKeyByIndex = (index: number) => {
    const rowInfo = this.getRowInfoByIndex(index);

    return rowInfo ? rowInfo.id : undefined;
  };

  getOriginalDataArray = () => {
    return this.getState().originalDataArray;
  };

  getDataByIndex = (index: number): T | null => {
    const rowInfo = this.getRowInfoByIndex(index);
    if (!rowInfo) {
      return null;
    }
    return rowInfo.data as T;
  };

  getDataByPrimaryKey = (id: any): T | null => {
    const state = this.getState();
    if (state.lazyLoad) {
      // a row that is loaded, in its batch
      const found = state.lazyRowIndex.find(id, state);
      if (found) {
        return found.data;
      }
    }
    return state.indexer.getDataForPrimaryKey(id) ?? null;
  };

  isNodePathAvailable = (nodePath: NodePath): boolean => {
    return this.getState().indexer.getDataForNodePath(nodePath) !== undefined;
  };

  getDataByNodePath = (nodePath: NodePath): T | null => {
    const { indexer } = this.getState();
    const data = indexer.getDataForNodePath(nodePath);

    if (!data) {
      if (__DEV__) {
        console.warn(
          `getDataByNodePath: no data found for nodePath: "${nodePath.join(
            ' / ',
          )}"`,
        );
      }
      return null;
    }

    return data;
  };

  // Each method that changes the data and does nothing with lazyLoad checks
  // first, before it reads any row, for API005. With lazyLoad, updateData and
  // updateDataArray change the rows that are loaded, except in a tree.

  /**
   * Replaces all data in the DataSource with the provided data.
   * @param data - The new data to replace the existing data with.
   * @param options - Additional options for the operation.
   * @param options.flush - If true, the mutations will be flushed immediately.
   * @param options.metadata - Additional metadata for the operation.
   * @returns A promise that resolves when the operation is complete.
   */
  replaceAllData = (data: T[], options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'replaceAllData');
    }
    this.batchOperation({
      type: 'replace-all',
      array: data,
      metadata: options?.metadata,
    });

    return this.addDataArray(data, options);
  };

  /**
   * Clears all data in the DataSource.
   * @param options - Additional options for the operation.
   * @param options.flush - If true, the mutations will be flushed immediately.
   * @param options.metadata - Additional metadata for the operation.
   * @returns A promise that resolves when the operation is complete.
   */
  clearAllData = (options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'clearAllData');
    }
    return this.replaceAllData([], options);
  };

  updateData = (data: Partial<T>, options?: DataSourceUpdateParam) => {
    if (__DEV_CHECKS__ && this.getState().isTree) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'updateData');
    }
    return this.updateDataArray([data], options);
  };
  updateDataArray = (data: Partial<T>[], options?: DataSourceCRUDParam) => {
    const isTree = this.getState().isTree;
    if (__DEV_CHECKS__ && isTree) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'updateDataArray');
    }
    let primaryKeys: any[] | undefined = !isTree
      ? data.map((d) => {
          return this.toPrimaryKey(d as T);
        })
      : undefined;

    const nodePaths = isTree
      ? data.map((d) => {
          return this.getNodePathById(this.toPrimaryKey(d as T)) || [];
        })
      : null;

    const result = primaryKeys
      ? this.batchOperation({
          type: 'update',
          array: data,
          primaryKeys: data.map((d) => {
            return this.toPrimaryKey(d as T);
          }),
          metadata: options?.metadata,
        })
      : this.batchOperation({
          type: 'update',
          array: data,
          nodePaths: nodePaths || [],
          nodePrimaryKeys: data.map((d) => this.toPrimaryKey(d as T)),
          metadata: options?.metadata,
        });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };

  private withWaitForNode = <X = boolean>(
    nodePath: NodePath,
    fn: (opts: {
      error?: string | true | Error;
      resolved: boolean | undefined;
    }) => X | Promise<X>,
    options?: WaitForNodeOptions,
  ): Promise<X> => {
    const waitForNode = options?.waitForNode ?? true;

    // when the node is there, the change is made now, not after a promise
    // resolves: so it keeps its place among the changes made after it
    if (
      (waitForNode === true || typeof waitForNode === 'number') &&
      !this.isNodePathAvailable(nodePath)
    ) {
      let timeout =
        waitForNode === true ? DEFAULT_NODE_PATH_WAIT_TIMEOUT : waitForNode;

      if (isNaN(timeout)) {
        timeout = DEFAULT_NODE_PATH_WAIT_TIMEOUT;
      }

      return this.waitForNodePath(nodePath, { timeout }).then((okay) => {
        if (!okay) {
          const error = `Cannot find node path "${nodePath.join(
            '/',
          )}" (we waited for it ${timeout}ms)`;
          console.error(error);

          return fn({
            error,
            resolved: false,
          });
        }

        return fn({
          resolved: true,
        });
      });
    }

    const result = fn({
      resolved: waitForNode ? true : undefined,
    });

    return result instanceof Promise ? result : Promise.resolve(result);
  };

  updateChildrenByNodePath = (
    childrenOrFn: T[] | undefined | null | UpdateChildrenFn<T>,
    nodePath: NodePath,
    options?: DataSourceUpdateParam,
  ) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'updateChildrenByNodePath',
      );
    }
    return this.withWaitForNode(
      nodePath,
      ({ error }) => {
        if (error) {
          return false;
        }

        return this.updateChildrenByNodePath_Internal(
          childrenOrFn,
          nodePath,
          options,
        );
      },
      options,
    );
  };

  private updateChildrenByNodePath_Internal = (
    childrenOrFn: T[] | undefined | null | UpdateChildrenFn<T>,
    nodePath: NodePath,
    options?: DataSourceUpdateParam,
  ) => {
    const children =
      typeof childrenOrFn === 'function' ? childrenOrFn : () => childrenOrFn;

    return this.updateDataArrayByNodePath_Internal(
      [
        {
          nodePath,
          children,
        },
      ],
      options,
    );
  };

  updateDataByNodePath = (
    data: Partial<T>,
    nodePath: NodePath,
    options?: DataSourceUpdateParam,
  ) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'updateDataByNodePath',
      );
    }
    if (!this.isNodePathAvailable(nodePath)) {
      return this.withWaitForNode(
        nodePath,
        ({ error }) => {
          if (error) {
            return false;
          }

          return this.updateDataArrayByNodePath_Internal(
            [
              {
                data,
                nodePath,
              },
            ],
            options,
          );
        },
        options,
      );
    }

    return this.updateDataArrayByNodePath_Internal(
      [
        {
          data,
          nodePath,
        },
      ],
      options,
    );
  };

  updateDataArrayByNodePath = (
    updateInfo: ({
      nodePath: NodePath;
    } & (
      | {
          data: Partial<T>;
          children?: never;
        }
      | {
          data?: never;
          children: UpdateChildrenFn<T>;
        }
    ))[],
    options?: DataSourceUpdateParam,
  ) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'updateDataArrayByNodePath',
      );
    }
    if (
      (options &&
        typeof options.waitForNode !== 'undefined' &&
        !options.waitForNode) ||
      // all the nodes are there: the change is made now, so it keeps its
      // place among the changes made after it
      updateInfo.every((info) => this.isNodePathAvailable(info.nodePath))
    ) {
      return this.updateDataArrayByNodePath_Internal(updateInfo, options);
    }

    const allNodePaths = updateInfo.map((info) => info.nodePath);

    const promiseWithAll = Promise.allSettled(
      allNodePaths.map((nodePath) => {
        return this.withWaitForNode(nodePath, ({ error }) => !error, options);
      }),
    );

    return promiseWithAll.then((allGood) => {
      if (!allGood.every(Boolean)) {
        return false;
      }
      return this.updateDataArrayByNodePath_Internal(updateInfo, options);
    });
  };

  updateDataArrayByNodePath_Internal = (
    updateInfo: ({
      nodePath: NodePath;
    } & (
      | {
          data: Partial<T>;
          children?: never;
        }
      | {
          data?: never;
          children: UpdateChildrenFn<T>;
        }
    ))[],
    options?: DataSourceUpdateParam,
  ) => {
    const data: (Partial<T> | UpdateChildrenFn<T>)[] = [];
    const nodePaths: NodePath[] = [];

    updateInfo.forEach((info) => {
      if (info.data) {
        data.push(info.data);
      } else if (info.children) {
        data.push(info.children);
      }
      nodePaths.push(info.nodePath);
    });

    const result = this.batchOperation({
      type: 'update',
      array: data,
      nodePaths: nodePaths,
      metadata: options?.metadata,
    });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };

  removeDataByPrimaryKey = (id: any, options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'removeDataByPrimaryKey',
      );
    }
    const isTree = this.getState().isTree;
    if (isTree) {
      return this.batchDeleteNodePaths(
        [this.getNodePathById(id) || []],
        options,
        [id],
      );
    }

    const result = this.batchOperation({
      type: 'delete',
      primaryKeys: [id],
      metadata: options?.metadata,
    });

    if (options?.flush) {
      this.commit();
    }
    return result;
  };
  removeDataByNodePath = (
    nodePath: NodePath,
    options?: DataSourceCRUDParam,
  ) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'removeDataByNodePath',
      );
    }
    return this.batchDeleteNodePaths([nodePath], options);
  };

  removeData = (data: T, options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'removeData');
    }
    const isTree = this.getState().isTree;

    if (isTree) {
      const id = this.toPrimaryKey(data);
      return this.batchDeleteNodePaths(
        [this.getNodePathById(id) || []],
        options,
        [id],
      );
    }

    return this.batchDeletePrimaryKeys([this.toPrimaryKey(data)], options);
  };

  removeDataArrayByPrimaryKeys = (
    ids: any[],
    options?: DataSourceCRUDParam,
  ) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(
        this,
        this.getState(),
        'removeDataArrayByPrimaryKeys',
      );
    }
    const isTree = this.getState().isTree;

    if (isTree) {
      const nodePaths = ids.map((id) => this.getNodePathById(id) || []);
      return this.batchDeleteNodePaths(nodePaths, options, ids);
    }

    return this.batchDeletePrimaryKeys(ids, options);
  };

  private batchDeleteNodePaths = (
    nodePaths: NodePath[],
    options?: DataSourceCRUDParam,
    // when called with primary keys: the primary keys of the nodes
    nodePrimaryKeys?: any[],
  ) => {
    const result = this.batchOperation({
      type: 'delete',
      nodePaths: nodePaths || [],
      nodePrimaryKeys,
      metadata: options?.metadata,
    });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };

  private batchDeletePrimaryKeys = (
    primaryKeys: any[],
    options?: DataSourceCRUDParam,
  ) => {
    const result = this.batchOperation({
      type: 'delete',
      primaryKeys,
      metadata: options?.metadata,
    });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };
  removeDataArray = (data: T[], options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'removeDataArray');
    }
    const isTree = this.getState().isTree;

    if (isTree) {
      const ids = data.map((d) => this.toPrimaryKey(d));
      const nodePaths = ids.map((id) => this.getNodePathById(id) || []);

      return this.batchDeleteNodePaths(nodePaths, options, ids);
    }

    const primaryKeys = data.map(this.toPrimaryKey);

    return this.batchDeletePrimaryKeys(primaryKeys, options);
  };

  addData = (data: T, options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'addData');
    }
    return this.addDataArray([data], options);
  };
  addDataArray = (data: T[], options?: DataSourceCRUDParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'addDataArray');
    }
    return this.insertDataArray(data, {
      ...options,
      position: 'end',
    });
  };

  insertData = (data: T, options: DataSourceInsertParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'insertData');
    }
    return this.insertDataArray(
      // the development warning API006 names the method that was called
      __DEV_CHECKS__ ? calledWithInsertData([data]) : [data],
      options,
    );
  };

  insertDataArray = (data: T[], options: DataSourceInsertParam) => {
    if (__DEV_CHECKS__) {
      checkDataChangeWithLazyLoad(this, this.getState(), 'insertDataArray');
    }
    const isTree = this.getState().isTree;

    let position: 'before' | 'after' = 'before';
    let primaryKey: any = undefined;
    let nodePath: NodePath | undefined = options.nodePath;

    if (isTree && nodePath?.length) {
      return this.withWaitForNode(
        nodePath,
        ({ error }) => {
          if (error) {
            return false;
          }

          if (options.position === 'before' || options.position === 'after') {
            return this.batchTreeInsert(
              data,
              options.position,
              nodePath!,
              options,
            );
          }

          const newChildren: UpdateChildrenFn<T> = (childrenOfNode) => {
            return options.position === 'start'
              ? [...data, ...(childrenOfNode || [])]
              : [...(childrenOfNode || []), ...data];
          };

          return this.updateChildrenByNodePath(newChildren, nodePath!, options);
        },
        options,
      );
    }

    if (options.position === 'before' || options.position === 'after') {
      position = options.position;
      primaryKey = options.primaryKey;
    } else {
      const arr = this.getOriginalDataArray();

      if (options.position === 'start') {
        position = 'before';

        if (!arr.length) {
          primaryKey = undefined;
        } else {
          primaryKey = this.toPrimaryKey(arr[0]);
        }
      } else {
        position = 'after';

        if (!arr.length) {
          primaryKey = undefined;
        } else {
          primaryKey = this.toPrimaryKey(arr[arr.length - 1]);
        }
      }
    }

    const edge =
      options.position === 'start' || options.position === 'end'
        ? options.position
        : undefined;

    const result = isTree
      ? this.batchOperation({
          type: 'insert',
          array: data,
          position,
          metadata: options?.metadata,
          nodePath: this.getNodePathById(primaryKey) || [],
          nodePrimaryKey: edge ? undefined : primaryKey,
          edge,
        })
      : this.batchOperation({
          type: 'insert',
          array: data,
          position,
          metadata: options?.metadata,
          primaryKey,
          nodePath,
          edge,
        });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };

  private batchTreeInsert = (
    data: T[],
    position: 'before' | 'after',
    nodePath: NodePath,
    options: DataSourceInsertParam,
  ) => {
    if (nodePath.length && !this.isNodePathAvailable(nodePath)) {
      return this.withWaitForNode(
        nodePath,
        ({ error }) => {
          if (error) {
            return false;
          }
          const result = this.batchOperation({
            type: 'insert',
            array: data,
            position,
            metadata: options?.metadata,
            nodePath,
          });

          if (options?.flush) {
            this.commit();
          }

          return result;
        },
        options,
      );
    }

    const result = this.batchOperation({
      type: 'insert',
      array: data,
      position,
      metadata: options?.metadata,
      nodePath,
    });

    if (options?.flush) {
      this.commit();
    }

    return result;
  };

  setSortInfo = (sortInfo: null | DataSourceSingleSortInfo<T>[]) => {
    const multiSort = this.getState().multiSort;

    if (Array.isArray(sortInfo)) {
      //@ts-ignore - ignore for now. The type of dataSourceState.sortInfo is either null or []
      // but the signature of onSortInfoChange is different (info|info[]|null)
      // we'll need to fix this later TODO
      this.actions.sortInfo = sortInfo.length
        ? multiSort
          ? sortInfo
          : sortInfo[0]
        : null;
      return;
    }

    //@ts-ignore
    this.actions.sortInfo = sortInfo;
    return;
  };

  setGroupBy = (groupBy: DataSourceState<T>['groupBy']) => {
    this.actions.groupBy = groupBy;
  };

  toggleGroupByField = (field: keyof T) => {
    const groupBy = this.getState().groupBy;
    const index = groupBy.findIndex((g) => g.field === field);
    if (index === -1) {
      this.actions.groupBy = [...groupBy, { field: field as any }];
    } else {
      this.actions.groupBy = groupBy.filter((g) => g.field !== field);
    }
  };

  isRowDisabledAt = (rowIndex: number) => {
    const rowInfo = this.getRowInfoByIndex(rowIndex);

    return rowInfo?.rowDisabled ?? false;
  };

  isRowDisabled = (primaryKey: any) => {
    const rowInfo = this.getRowInfoByPrimaryKey(primaryKey);

    return rowInfo?.rowDisabled ?? false;
  };

  setRowEnabledAt = (rowIndex: number, enabled: boolean) => {
    const currentRowDisabledState = this.getState().rowDisabledState;

    const rowDisabledState = currentRowDisabledState
      ? new RowDisabledState<T>(currentRowDisabledState)
      : new RowDisabledState<T>({
          enabledRows: true,
          disabledRows: [],
        });

    const rowInfo = this.getRowInfoByIndex(rowIndex);
    if (!rowInfo) {
      return;
    }
    rowDisabledState.setRowEnabled(rowInfo.id, enabled);

    this.actions.rowDisabledState = rowDisabledState;
  };

  setRowEnabled = (primaryKey: any, enabled: boolean) => {
    const rowInfo = this.getRowInfoByPrimaryKey(primaryKey);
    if (!rowInfo) {
      return;
    }
    this.setRowEnabledAt(rowInfo.indexInAll, enabled);
  };

  enableAllRows = () => {
    const currentRowDisabledState = this.getState().rowDisabledState;

    if (!currentRowDisabledState) {
      this.actions.rowDisabledState = new RowDisabledState<T>({
        enabledRows: true,
        disabledRows: [],
      });
      return;
    }

    const rowDisabledState = new RowDisabledState(currentRowDisabledState);
    rowDisabledState.enableAll();
    this.actions.rowDisabledState = rowDisabledState;
  };
  disableAllRows = () => {
    const currentRowDisabledState = this.getState().rowDisabledState;

    if (!currentRowDisabledState) {
      this.actions.rowDisabledState = new RowDisabledState<T>({
        disabledRows: true,
        enabledRows: [],
      });
      return;
    }

    const rowDisabledState = new RowDisabledState(currentRowDisabledState);
    rowDisabledState.disableAll();
    this.actions.rowDisabledState = rowDisabledState;
  };

  areAllRowsEnabled = () => {
    const rowDisabledState = this.getState().rowDisabledState;
    return rowDisabledState ? rowDisabledState.areAllEnabled() : true;
  };

  areAllRowsDisabled = () => {
    const rowDisabledState = this.getState().rowDisabledState;
    return rowDisabledState ? rowDisabledState.areAllDisabled() : false;
  };
}

export function getCacheAffectedParts<T>(state: DataSourceState<T>): {
  sortInfo: boolean;
  groupBy: boolean;
  tree: boolean;
  filterValue: boolean;
  aggregationReducers: boolean;
} {
  const cache: DataSourceCache<T> | undefined = state.cache;
  if (!cache) {
    return {
      sortInfo: false,
      groupBy: false,
      tree: false,
      filterValue: false,
      aggregationReducers: false,
    };
  }

  let sortInfoAffected = false;
  let groupByAffected = false;
  let treeAffected = false;
  let filterAffected = false;
  let aggregationsAffected = false;

  const keys = cache.getAffectedFields();

  const {
    sortInfo,
    groupBy,
    filterValue,
    aggregationReducers,
    nodesKey,
    isTree,
  } = state;

  if (sortInfo && sortInfo.length) {
    if (keys === true) {
      sortInfoAffected = true;
    } else {
      for (const sort of sortInfo) {
        let field = sort.field;
        if (field) {
          field = (Array.isArray(field) ? field : [field]) as (keyof T)[];
          sortInfoAffected = field.reduce((result: boolean, f) => {
            return result || typeof f !== 'function'
              ? keys.has(f as keyof T)
              : false;
          }, false);
          if (sortInfoAffected) {
            break;
          }
        }
      }
    }
  }
  if (groupBy && groupBy.length) {
    if (keys === true) {
      groupByAffected = true;
    } else {
      for (const group of groupBy) {
        if (group.field && keys.has(group.field)) {
          groupByAffected = true;
          break;
        }
      }
    }
  }

  if (isTree) {
    if (keys === true) {
      treeAffected = true;
    } else {
      treeAffected = keys.has(nodesKey as keyof T);
    }
  }

  if (filterValue && filterValue.length) {
    if (keys === true) {
      filterAffected = true;
    } else {
      for (const filter of filterValue) {
        if (filter.id) {
          filterAffected = true;
          break;
        }
        if (filter.field && keys.has(filter.field)) {
          filterAffected = true;
          break;
        }
      }
    }
  }

  if (aggregationReducers && Object.keys(aggregationReducers).length) {
    if (keys === true) {
      aggregationsAffected = true;
    } else {
      for (const key in aggregationReducers)
        if (aggregationReducers.hasOwnProperty(key)) {
          const reducer = aggregationReducers[key];

          if (!reducer.field) {
            aggregationsAffected = true;
            break;
          } else {
            if (keys.has(reducer.field)) {
              aggregationsAffected = true;
              break;
            }
          }
        }
    }
  }

  return {
    sortInfo: sortInfoAffected,
    groupBy: groupByAffected,
    filterValue: filterAffected,
    aggregationReducers: aggregationsAffected,
    tree: treeAffected,
  };
}

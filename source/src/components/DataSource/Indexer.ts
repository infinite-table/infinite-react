import { DeepMap } from '../../utils/DeepMap';
import { TreeParams } from '../../utils/groupAndPivot';
import { DataSourceCache, DataSourceChange } from './DataSourceCache';
import { NodePath } from './TreeExpandState';

type IndexerOptions<DataType, PrimaryKeyType> = {
  toPrimaryKey: (data: DataType) => PrimaryKeyType;
  cache?: DataSourceCache<DataType, PrimaryKeyType>;

  getNodeChildren?: TreeParams<DataType, PrimaryKeyType>['getNodeChildren'];
  isLeafNode?: TreeParams<DataType, PrimaryKeyType>['isLeafNode'];
  nodesKey: string | undefined;
};

type InsertChange<DataType> = Extract<
  DataSourceChange<DataType>,
  { type: 'insert' }
>;

/**
 * A row that changes refer to: a row of the data, a row inserted, or the start
 * or the end of the rows. The rows inserted next to it hang off it, so they
 * stay in its place when it is removed, the ones inserted after it was
 * removed too.
 */
class ChangedRow<DataType> {
  // the rows inserted before it, in the order they were inserted
  before: (ChangedRow<DataType> | DataType)[] | null = null;
  // the rows inserted after it, the last one inserted at the end of the array,
  // so it is the first after it: the array is read from the end
  after: (ChangedRow<DataType> | DataType)[] | null = null;

  constructor(
    public data: DataType | null,
    public primaryKey: any,
    public removed = false,
  ) {}
}

// Members typed here rather than as class fields, so the class emits nothing
// for them (and no `declare` field, which Babel-based tools can't parse).
export interface Indexer<DataType, PrimaryKeyType = string> {
  /**
   * Set and called only behind `__DEV_CHECKS__`: for an insert of rows next
   * to a row that is not there, so they are not added (data that is not a
   * tree). Nothing of it in production builds.
   */
  onMissingInsertAnchor?: (change: InsertChange<DataType>) => void;
}

export class Indexer<DataType, PrimaryKeyType = string> {
  primaryKeyToData: Map<PrimaryKeyType, DataType> = new Map();
  nodePathsToData: DeepMap<PrimaryKeyType, DataType> = new DeepMap();

  private removeNodePath = (
    nodePath: NodePath,
    options?: IndexerOptions<DataType, PrimaryKeyType>,
  ) => {
    this.nodePathsToData.delete(nodePath);
    this.remove(nodePath[nodePath.length - 1]);

    if (!options) {
      return;
    }

    const data = this.nodePathsToData.get(nodePath);

    if (data) {
      const children = options.getNodeChildren
        ? options.getNodeChildren(data)
        : options.nodesKey
        ? //@ts-ignore
          data[options.nodesKey]
        : null;

      if (children && Array.isArray(children)) {
        for (let i = 0, len = children.length; i < len; i++) {
          const child = children[i];
          const childPath = [...nodePath, options.toPrimaryKey(child)];
          this.removeNodePath(childPath, options);
        }
      }
    }
  };

  private remove = (primaryKey: PrimaryKeyType) => {
    this.primaryKeyToData.delete(primaryKey);
  };

  private add = (primaryKey: PrimaryKeyType, data: DataType) => {
    this.primaryKeyToData.set(primaryKey, data);
  };

  private addNodePath = (
    nodePath: NodePath,
    data: DataType,
    options?: IndexerOptions<DataType, PrimaryKeyType>,
  ) => {
    if (__DEV__) {
      if (this.nodePathsToData.has(nodePath)) {
        console.warn(
          `There is a problem! The node at path [${nodePath.join(
            '/',
          )}] is already in the indexer! You're doing too much work!`,
        );
      }
    }
    this.nodePathsToData.set(nodePath, data);
    this.add(nodePath[nodePath.length - 1], data);

    if (!options) {
      return;
    }

    const children = options.getNodeChildren
      ? options.getNodeChildren(data)
      : options.nodesKey
      ? //@ts-ignore
        data[options.nodesKey]
      : null;

    if (children && Array.isArray(children)) {
      for (let i = 0, len = children.length; i < len; i++) {
        const child = children[i];
        const childPath = [...nodePath, options.toPrimaryKey(child)];
        this.addNodePath(childPath, child, options);
      }
    }
  };

  clear = () => {
    this.primaryKeyToData.clear();
    this.nodePathsToData.clear();
  };

  getDataForPrimaryKey = (primaryKey: PrimaryKeyType): DataType | undefined => {
    return this.primaryKeyToData.get(primaryKey);
  };
  getDataForNodePath = (nodePath: NodePath): DataType | undefined => {
    return this.nodePathsToData.get(nodePath);
  };

  /**
   * Applies the changes to data that is not a tree, in the order they were
   * made, the same as if each was applied on its own: a row is inserted next
   * to its anchor as the data is at that point (the rows added before it
   * included), 'start' and 'end' are the first and last row at that point, and
   * a change to a row that is not there does nothing. When there are no rows
   * at that point, a row inserted next to one that is not there is added;
   * otherwise it is not, and development builds warn (API006).
   *
   * One exception: a row removed in these changes keeps its place until they
   * are applied, so the rows inserted next to it, before or after it was
   * removed, take its place. Applied one at a time, a row inserted next to a
   * row already removed is not added.
   *
   * It takes time in proportion to the rows and the changes: it builds a new
   * array and does not splice the one it gets.
   */
  private indexArrayWithChanges = (
    arr: DataType[],
    changes: DataSourceChange<DataType>[],
    toPrimaryKey: (data: DataType) => PrimaryKeyType,
  ): DataType[] => {
    // the primary keys the changes refer to: only these rows need a ChangedRow
    const referenced = new Set<any>();
    for (let i = 0, len = changes.length; i < len; i++) {
      const change = changes[i];
      if (change.type === 'clear-all') {
        continue;
      }
      if (
        change.type !== 'insert' ||
        change.position === 'before' ||
        change.position === 'after'
      ) {
        referenced.add(change.primaryKey);
      }
    }

    // the rows that are there now, by primary key
    const rows = new Map<any, ChangedRow<DataType>>();
    // the rows removed, by primary key (the last one removed): a row inserted
    // next to one of them takes its place
    const removedRows = new Map<any, ChangedRow<DataType>>();
    // the rows of the data the changes refer to, in the order of the data
    const dataRows: ChangedRow<DataType>[] = [];
    const dataRowIndexes: number[] = [];
    // the primary keys of the rows of the data, when they are read here
    let keys: PrimaryKeyType[] | null = null;

    if (referenced.size) {
      keys = new Array(arr.length);
      for (let i = 0, len = arr.length; i < len; i++) {
        const item = arr[i];
        if (item == null) {
          continue;
        }
        const pk = toPrimaryKey(item);
        keys[i] = pk;
        if (referenced.has(pk) && !rows.has(pk)) {
          const row = new ChangedRow<DataType>(item, pk);
          rows.set(pk, row);
          dataRows.push(row);
          dataRowIndexes.push(i);
        }
      }
    }

    const start = new ChangedRow<DataType>(null, undefined, true);
    const end = new ChangedRow<DataType>(null, undefined, true);
    let count = arr.length;
    let dataCleared = false;

    for (let i = 0, len = changes.length; i < len; i++) {
      const change = changes[i];

      if (change.type === 'clear-all') {
        dataCleared = true;
        rows.clear();
        removedRows.clear();
        start.after = null;
        end.before = null;
        count = 0;
        continue;
      }

      if (change.type === 'update' || change.type === 'delete') {
        const row = rows.get(change.primaryKey);
        if (!row) {
          continue;
        }
        if (change.type === 'update') {
          row.data = { ...row.data, ...change.data } as DataType;
        } else {
          row.removed = true;
          rows.delete(change.primaryKey);
          removedRows.set(change.primaryKey, row);
          count--;
        }
        continue;
      }

      let anchor: ChangedRow<DataType> | undefined;
      let before: boolean;

      if (change.position === 'start') {
        anchor = start;
        before = false;
      } else if (change.position === 'end') {
        anchor = end;
        before = true;
      } else {
        anchor =
          rows.get(change.primaryKey) ?? removedRows.get(change.primaryKey);
        before = change.position === 'before';
        if (!anchor) {
          if (count) {
            // next to a row that is not there: not added
            if (
              __DEV_CHECKS__ &&
              this.onMissingInsertAnchor &&
              change.rows.length
            ) {
              this.onMissingInsertAnchor(change);
            }
            continue;
          }
          // there are no rows: it is added
          anchor = end;
          before = true;
        }
      }

      const inserted = change.rows;
      const list = before ? (anchor.before ??= []) : (anchor.after ??= []);

      for (let j = 0, insertedLen = inserted.length; j < insertedLen; j++) {
        // 'after' lists are read from the end
        const data = inserted[before ? j : insertedLen - 1 - j];
        const pk = toPrimaryKey(data);

        if (referenced.has(pk)) {
          const row = new ChangedRow<DataType>(data, pk);
          rows.set(pk, row);
          list.push(row);
        } else {
          list.push(data);
        }
      }
      count += inserted.length;
    }

    const result: DataType[] = [];

    // a stack, so a long chain of rows inserted one after the other does not
    // overflow the call stack
    const stack: (ChangedRow<DataType> | DataType)[] = [];
    // for a ChangedRow in the stack: true to add the rows next to it, false
    // to add the row itself
    const expand: boolean[] = [];

    const addRows = (first: ChangedRow<DataType>) => {
      stack.push(first);
      expand.push(true);

      while (stack.length) {
        const item = stack.pop()!;
        const expandItem = expand.pop()!;

        if (!(item instanceof ChangedRow)) {
          result.push(item);
          this.add(toPrimaryKey(item), item);
          continue;
        }
        if (!expandItem) {
          if (!item.removed) {
            result.push(item.data!);
            this.add(item.primaryKey, item.data!);
          }
          continue;
        }

        const { before, after } = item;
        if (after) {
          for (let i = 0, len = after.length; i < len; i++) {
            stack.push(after[i]);
            expand.push(true);
          }
        }
        stack.push(item);
        expand.push(false);
        if (before) {
          for (let i = before.length - 1; i >= 0; i--) {
            stack.push(before[i]);
            expand.push(true);
          }
        }
      }
    };

    addRows(start);

    if (!dataCleared) {
      let next = 0;
      for (let i = 0, len = arr.length; i < len; i++) {
        if (dataRowIndexes[next] === i) {
          addRows(dataRows[next]);
          next++;
          continue;
        }
        const item = arr[i];
        result.push(item);
        if (item != null) {
          this.add(keys ? keys[i] : toPrimaryKey(item), item);
        }
      }
    }

    addRows(end);

    return result;
  };

  indexArray = (
    arr: DataType[],
    options: IndexerOptions<DataType, PrimaryKeyType>,
  ) => {
    const { cache, toPrimaryKey, getNodeChildren, isLeafNode, nodesKey } =
      options;

    const isTree = !!getNodeChildren && !!isLeafNode;

    const changes = !isTree && cache ? cache.getChanges() : null;
    if (changes && changes.length) {
      return this.indexArrayWithChanges(arr, changes, toPrimaryKey);
    }

    if (cache && cache.shouldResetDataSource()) {
      this.clear();
      arr = [];
    }

    const shouldCloneArray = cache && !cache.isEmpty();

    if (shouldCloneArray) {
      // because of React.StrictMode, we need to clone the array and return a copy
      // not very efficient for large arrays
      // TODO IMPORTANT seek to improve this
      arr = arr.concat();
    }

    if (!arr.length && cache) {
      if (!cache.isEmpty()) {
        const cacheInfo = [
          ...cache.getMutationsArray(),
          ...cache.getTreeMutationsArray(),
        ];
        // we had inserts when the array was empty
        for (
          let cacheIndex = 0, cacheLength = cacheInfo.length;
          cacheIndex < cacheLength;
          cacheIndex++
        ) {
          const info = cacheInfo[cacheIndex];

          if (info.type === 'insert') {
            const insertPK = toPrimaryKey(info.data);
            if (isTree) {
              this.addNodePath([insertPK], info.data, options);
            } else {
              this.add(insertPK, info.data);
            }
            // just add them at the end
            arr.push(info.data);
          }
        }
        cache?.removeInfo(undefined as any as PrimaryKeyType);
      }
    } else {
      const indexArray = (arr: DataType[], parentPath: NodePath) => {
        for (let i = 0; i < arr.length; i++) {
          let item = arr[i];

          //@ts-ignore
          if (shouldCloneArray && isTree && Array.isArray(item[nodesKey])) {
            item = arr[i] = { ...item };
          }

          let deleted = false;
          if (item != null) {
            // we need this check because for lazy loading we have rows which are not loaded yet

            const pk = toPrimaryKey(item);
            const nodePath = isTree ? [...parentPath, pk] : undefined;

            let isTreeModeForNode = isTree && !!nodePath;
            let cacheInfo = isTreeModeForNode
              ? cache?.getMutationsForNodePath(nodePath!)
              : cache?.getMutationsForPrimaryKey(pk);

            if (cacheInfo && cacheInfo.length) {
              for (
                let cacheIndex = 0, cacheLength = cacheInfo.length;
                cacheIndex < cacheLength;
                cacheIndex++
              ) {
                const info = cacheInfo[cacheIndex];

                if (info.type === 'delete' && !deleted) {
                  if (isTreeModeForNode) {
                    this.removeNodePath(nodePath!, options);
                  } else {
                    this.remove(pk);
                  }
                  deleted = true;
                  arr.splice(i, 1);
                  i--;
                }

                if (info.type === 'update' && !deleted) {
                  item = { ...item, ...info.data };
                  // we probably don't need to recompute the pk as part of the update, as it should stay the same?
                  arr[i] = item;
                }
                if (info.type === 'update-children' && !deleted) {
                  const children = info.children(
                    (item as any)[nodesKey!],
                    item,
                  );
                  item = { ...item };
                  if (children !== undefined) {
                    //@ts-ignore
                    item[nodesKey] = children;
                  } else {
                    //@ts-ignore
                    delete item[nodesKey];
                  }
                  arr[i] = item;
                }

                if (info.type === 'insert') {
                  // there's no need for this this.add/this.addNodePath at this point
                  // since it's anyways done below
                  // const insertPK = toPrimaryKey(info.data);
                  // if (isTreeModeForNode) {
                  //   const currentPath = [...parentPath, insertPK];
                  //   this.addNodePath(currentPath, info.data);
                  // } else {
                  //   this.add(insertPK, info.data);
                  // }

                  if (info.position === 'before') {
                    arr.splice(i, 0, info.data);
                    // we intentionally decrement here
                    // so on next loop, we can have elements inserted based on the position
                    // of this newly inserted element
                    i--;
                  } else {
                    arr.splice(i + 1, 0, info.data);
                  }
                }
              }
              if (isTreeModeForNode) {
                cache?.removeNodePathInfo(nodePath!);
              } else {
                cache?.removeInfo(pk);
              }
            }
            if (!deleted) {
              if (isTreeModeForNode) {
                this.addNodePath(nodePath!, item);

                const isLeaf = isLeafNode!(item);
                let children = isLeaf ? null : getNodeChildren!(item);

                if (!isLeaf && Array.isArray(children)) {
                  parentPath.push(pk);

                  if (shouldCloneArray) {
                    //@ts-ignore
                    item[nodesKey] = children = children.concat();
                  }

                  indexArray(children, parentPath);

                  parentPath.pop();
                }
              } else {
                this.add(pk, item);
              }
            }
          }
        }
      };

      indexArray(arr, []);
    }

    return arr;
  };
}

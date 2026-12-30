import { DeepMap } from '../../utils/DeepMap';
import { TreeParams } from '../../utils/groupAndPivot';
import {
  DataSourceCache,
  DataSourceChange,
  DataSourceMutation,
  DataSourceTreeChange,
} from './DataSourceCache';
import { NodePath } from './TreeExpandState';
import { NodePathRenames } from './NodePathRenames';

type IndexerOptions<DataType, PrimaryKeyType> = {
  toPrimaryKey: (data: DataType) => PrimaryKeyType;
  cache?: DataSourceCache<DataType, PrimaryKeyType>;

  getNodeChildren?: TreeParams<DataType, PrimaryKeyType>['getNodeChildren'];
  isLeafNode?: TreeParams<DataType, PrimaryKeyType>['isLeafNode'];
  nodesKey: string | undefined;
};

// an insert next to a row, or a node of tree data, that is not there
type InsertChange<DataType> =
  | Extract<DataSourceChange<DataType>, { type: 'insert' }>
  | Extract<
      DataSourceTreeChange<DataType>,
      { type: 'insert'; position: 'before' | 'after' }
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

/**
 * A node of tree data that changes refer to, like a ChangedRow, in the level
 * it is in. When a change goes into its children, they get a level too.
 */
class ChangedNode<DataType> extends ChangedRow<DataType> {
  childLevel: TreeLevel<DataType> | null = null;

  constructor(
    data: DataType | null,
    primaryKey: any,
    public level: TreeLevel<DataType> | null,
    removed = false,
  ) {
    super(data, primaryKey, removed);
  }
}

/**
 * The top-level nodes, or the children of a node, while changes are applied:
 * the nodes of the array the changes refer to are ChangedNodes, the rest stay
 * in the array.
 */
class TreeLevel<DataType> {
  // the nodes that are there now, by primary key
  rows = new Map<any, ChangedNode<DataType>>();
  // the nodes removed, by primary key (the last one removed): a node inserted
  // next to one of them takes its place
  removedRows = new Map<any, ChangedNode<DataType>>();
  start: ChangedNode<DataType>;
  end: ChangedNode<DataType>;
  // the nodes of the array the changes refer to, and their indexes in it: in
  // the order of the array once sortDataRows is called
  dataRows: ChangedNode<DataType>[] = [];
  dataRowIndexes: number[] = [];
  // the nodes there now
  count: number;
  // a node was added, removed or changed in it, or in the levels below it
  dirty = false;

  // the index of each node of the array, by primary key: made when a node
  // the changes did not name up front is looked for
  private indexes: Map<any, number> | null = null;
  // the indexes in dataRowIndexes, made with `indexes`
  private dataRowIndexSet: Set<number> | null = null;
  // dataRows are in the order of the array: a node found by `find` is added
  // at the end, and they are sorted once, before they are used
  private sorted = true;

  constructor(
    // the array of nodes as it was
    public items: DataType[],
    // the path of the node these are the children of ([] for the top level)
    public path: NodePath,
    public parent: ChangedNode<DataType> | null,
    referenced: Set<any>,
    private toPrimaryKey: (data: DataType) => any,
  ) {
    this.start = new ChangedNode<DataType>(null, undefined, this, true);
    this.end = new ChangedNode<DataType>(null, undefined, this, true);
    this.count = items.length;

    for (let i = 0, len = items.length; i < len; i++) {
      const item = items[i];
      if (item == null) {
        continue;
      }
      const pk = toPrimaryKey(item);
      if (referenced.has(pk) && !this.rows.has(pk)) {
        const node = new ChangedNode<DataType>(item, pk, this);
        this.rows.set(pk, node);
        this.dataRows.push(node);
        this.dataRowIndexes.push(i);
      }
    }
  }

  // the node there with this primary key
  find(pk: any): ChangedNode<DataType> | undefined {
    const node = this.rows.get(pk);
    if (node || this.removedRows.has(pk)) {
      return node;
    }
    if (!this.indexes) {
      this.indexes = new Map();
      for (let i = this.items.length - 1; i >= 0; i--) {
        const item = this.items[i];
        if (item != null) {
          this.indexes.set(this.toPrimaryKey(item), i);
        }
      }
    }
    const index = this.indexes.get(pk);
    if (index === undefined) {
      return undefined;
    }
    if (!this.dataRowIndexSet) {
      this.dataRowIndexSet = new Set(this.dataRowIndexes);
    }
    if (this.dataRowIndexSet.has(index)) {
      // a node of the array with this primary key was there, and is not now
      return undefined;
    }
    const result = new ChangedNode<DataType>(this.items[index], pk, this);
    this.rows.set(pk, result);
    // at the end, not spliced in its place: many nodes found this way would
    // take time in proportion to their number times the nodes of the level
    const last = this.dataRowIndexes.length - 1;
    if (last >= 0 && this.dataRowIndexes[last] > index) {
      this.sorted = false;
    }
    this.dataRows.push(result);
    this.dataRowIndexes.push(index);
    this.dataRowIndexSet.add(index);
    return result;
  }

  // puts dataRows and dataRowIndexes in the order of the array
  sortDataRows() {
    if (this.sorted) {
      return;
    }
    const { dataRows, dataRowIndexes } = this;
    const order = dataRowIndexes.map((_, i) => i);
    order.sort((a, b) => dataRowIndexes[a] - dataRowIndexes[b]);
    this.dataRows = order.map((i) => dataRows[i]);
    this.dataRowIndexes = order.map((i) => dataRowIndexes[i]);
    this.sorted = true;
  }

  markDirty() {
    let level: TreeLevel<DataType> | null = this;
    while (level && !level.dirty) {
      level.dirty = true;
      level = level.parent ? level.parent.level : null;
    }
  }
}

// Members typed here rather than as class fields, so the class emits nothing
// for them (and no `declare` field, which Babel-based tools can't parse).
export interface Indexer<DataType, PrimaryKeyType = string> {
  /**
   * Set and called only behind `__DEV_CHECKS__`: for an insert of rows next
   * to a row, or a node of tree data, that is not there, so they are not
   * added. Nothing of it in production builds.
   */
  onMissingInsertAnchor?: (change: InsertChange<DataType>) => void;
}

export class Indexer<DataType, PrimaryKeyType = string> {
  primaryKeyToData: Map<PrimaryKeyType, DataType> = new Map();
  nodePathsToData: DeepMap<PrimaryKeyType, DataType> = new DeepMap();

  // the nodes the last changes to tree data did not add, as they were
  // inserted next to a node that was not there (indexTreeWithChanges): the
  // data given, and its primary keys
  private treeRowsNotAdded: Set<DataType> | null = null;
  private treeKeysNotAdded: Set<any> | null = null;

  // the rows primaryKeyToData was made from by the last indexArray, and the
  // primaryKey of the DataSource they were indexed with: see updateIndexedArray
  private indexedArray: DataType[] | null = null;
  private indexedPrimaryKey: unknown = undefined;

  private remove = (primaryKey: PrimaryKeyType) => {
    this.primaryKeyToData.delete(primaryKey);
  };

  private add = (primaryKey: PrimaryKeyType, data: DataType) => {
    this.primaryKeyToData.set(primaryKey, data);
  };

  private addNodePath = (nodePath: NodePath, data: DataType) => {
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
  };

  /**
   * Indexes the nodes of tree data by node path and by primary key, as they
   * are: the changes made with the DataSource api are applied by
   * indexTreeWithChanges.
   */
  private indexTree = (
    arr: DataType[],
    options: IndexerOptions<DataType, PrimaryKeyType>,
  ) => {
    const { toPrimaryKey } = options;
    const getNodeChildren = options.getNodeChildren!;
    const isLeafNode = options.isLeafNode!;
    const parentPath: NodePath = [];

    const indexNodes = (nodes: DataType[]) => {
      for (let i = 0, len = nodes.length; i < len; i++) {
        const item = nodes[i];
        // lazily loaded data has rows that are not loaded yet
        if (item == null) {
          continue;
        }
        const pk = toPrimaryKey(item);
        this.addNodePath([...parentPath, pk], item);

        if (isLeafNode(item)) {
          continue;
        }
        const children = getNodeChildren(item);
        if (Array.isArray(children)) {
          parentPath.push(pk);
          indexNodes(children);
          parentPath.pop();
        }
      }
    };

    indexNodes(arr);
  };

  clear = () => {
    this.primaryKeyToData.clear();
    this.nodePathsToData.clear();
    this.indexedArray = null;
    this.indexedPrimaryKey = undefined;
  };

  /**
   * Remembers that the index is the one of these rows, so that changes that
   * only update rows can be applied to it by updateIndexedArray.
   */
  setIndexedArray = (arr: DataType[], primaryKey: unknown) => {
    this.indexedArray = arr;
    this.indexedPrimaryKey = primaryKey;
  };

  /**
   * Applies changes that only update rows (live updates) without indexing all
   * the rows again: gives the new array and the indexes of the rows updated,
   * in ascending order. The index and the rows are the same as after `clear`
   * and `indexArray`.
   *
   * Gives null, with nothing changed, when all the rows have to be indexed:
   * there are other changes than updates, an update gives a row another
   * primary key, two rows have the same primary key (or some are not loaded),
   * or the index is not the one of `arr` (React.StrictMode calls the reducer
   * twice with the same state).
   */
  updateIndexedArray = (
    arr: DataType[],
    options: {
      cache: DataSourceCache<DataType, PrimaryKeyType>;
      primaryKey: unknown;
      toPrimaryKey: (data: DataType) => PrimaryKeyType;
    },
  ): { array: DataType[]; updatedIndexes: number[] } | null => {
    const { cache, primaryKey, toPrimaryKey } = options;
    if (
      arr !== this.indexedArray ||
      primaryKey !== this.indexedPrimaryKey ||
      this.primaryKeyToData.size !== arr.length
    ) {
      return null;
    }

    const changes = cache.getChanges();
    if (!changes.length) {
      return null;
    }

    const updated = new Map<any, DataType>();
    for (let i = 0, len = changes.length; i < len; i++) {
      const change = changes[i];
      if (change.type !== 'update') {
        return null;
      }
      const pk = change.primaryKey;
      const current = updated.get(pk) ?? this.primaryKeyToData.get(pk);
      if (current === undefined) {
        // not there: the update does nothing
        continue;
      }
      const data = { ...current, ...change.data } as DataType;
      if (toPrimaryKey(data) !== pk) {
        return null;
      }
      updated.set(pk, data);
    }

    const array = arr.slice();
    const updatedIndexes: number[] = [];
    const count = updated.size;
    for (
      let i = 0, len = arr.length;
      i < len && updatedIndexes.length < count;
      i++
    ) {
      const data = updated.get(toPrimaryKey(arr[i]));
      if (data !== undefined) {
        array[i] = data;
        updatedIndexes.push(i);
      }
    }
    if (updatedIndexes.length !== count) {
      // the rows are not the ones that were indexed (the array was mutated)
      return null;
    }

    updated.forEach((data, pk) => {
      this.primaryKeyToData.set(pk, data);
    });
    this.indexedArray = array;

    return { array, updatedIndexes };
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

  /**
   * Applies the changes to tree data, in the order they were made, the same as
   * if each was applied on its own: a node is inserted next to its anchor as
   * the tree is at that point (the nodes added before it included), 'start'
   * and 'end' are the first and last top-level node at that point, the
   * children a function gets are the ones the node has at that point, and a
   * change to a node that is not there (or under a node that is not there)
   * does nothing. When there are no top-level nodes at that point, a node
   * inserted next to one that is not there is added at the top level;
   * otherwise it is not, and development builds warn (API006). An update
   * that gives a node another primary key is followed: the changes after it
   * find the node, and the nodes under it, by the new primary key and node
   * paths, and nothing by the old ones.
   *
   * One exception, as for data that is not a tree: a node removed in these
   * changes keeps its place until they are applied, so the nodes inserted next
   * to it, before or after it was removed, take its place. Applied one at a
   * time, a node inserted next to a node already removed is not added.
   *
   * Only the arrays of nodes the changes go into are rebuilt, and the nodes
   * above them; the others are kept as they are. Each array takes time in
   * proportion to its nodes and the changes made to it.
   */
  private indexTreeWithChanges = (
    arr: DataType[],
    changes: DataSourceTreeChange<DataType>[],
    options: IndexerOptions<DataType, PrimaryKeyType>,
  ): DataType[] => {
    const { toPrimaryKey } = options;
    const nodesKey = options.nodesKey as keyof DataType;
    const getChildren = (data: DataType) =>
      options.getNodeChildren!(data) as DataType[] | null | undefined;
    const notAdded = new Set<any>();
    const rowsNotAdded = new Set<DataType>();
    this.treeKeysNotAdded = notAdded;
    this.treeRowsNotAdded = rowsNotAdded;

    // the primary keys the changes refer to, in a node path or as a primary
    // key: only these nodes need a ChangedNode
    const referenced = new Set<any>();
    // the ones they refer to as a primary key
    const referencedIds = new Set<any>();
    for (let i = 0, len = changes.length; i < len; i++) {
      const change = changes[i];
      if (change.type === 'clear-all' || !change.nodePath) {
        continue;
      }
      const nodePath = change.nodePath;
      for (let j = 0; j < nodePath.length; j++) {
        referenced.add(nodePath[j]);
      }
      const primaryKey =
        change.type === 'update-children' ? undefined : change.primaryKey;
      if (primaryKey !== undefined) {
        referenced.add(primaryKey);
        referencedIds.add(primaryKey);
      }
    }

    // the node paths changed so far by updates that gave a node another
    // primary key: the changes after them find the nodes by the new paths, as
    // one at a time
    const renames = new NodePathRenames();

    // the path of the nodes added by the changes so far, for the primary keys
    // the changes refer to, and the updates that changed a node path before
    // it was added (see NodePathRenames). It is called before the nodes go
    // in: the nodes on the path are referred to from then on, so they get a
    // ChangedNode.
    const addedPaths = new Map<
      any,
      { nodePath: NodePath; renamesBefore: number }
    >();
    const addPaths = (
      nodes: DataType[] | null | undefined,
      parentPath: NodePath,
    ) => {
      if (!referencedIds.size || !Array.isArray(nodes)) {
        return;
      }
      // a stack, so a deep tree does not overflow the call stack
      const stack: [DataType[], NodePath][] = [[nodes, parentPath]];
      while (stack.length) {
        const [items, path] = stack.pop()!;
        for (let i = 0, len = items.length; i < len; i++) {
          const item = items[i];
          if (item == null) {
            continue;
          }
          const pk = toPrimaryKey(item);
          if (referencedIds.has(pk)) {
            const nodePath = [...path, pk];
            addedPaths.set(pk, { nodePath, renamesBefore: renames.size });
            for (let j = 0; j < nodePath.length; j++) {
              referenced.add(nodePath[j]);
            }
          }
          const children = getChildren(item);
          if (Array.isArray(children) && children.length) {
            stack.push([children, [...path, pk]]);
          }
        }
      }
    };

    let root = new TreeLevel<DataType>(arr, [], null, referenced, toPrimaryKey);

    const childLevel = (node: ChangedNode<DataType>) => {
      if (!node.childLevel) {
        const children = getChildren(node.data!);
        if (!Array.isArray(children)) {
          return null;
        }
        node.childLevel = new TreeLevel<DataType>(
          children,
          [...node.level!.path, node.primaryKey],
          node,
          referenced,
          toPrimaryKey,
        );
      }
      return node.childLevel;
    };

    // the level the node at this path is in, when the nodes above it are there
    const levelOf = (nodePath: NodePath) => {
      let level: TreeLevel<DataType> | null = root;
      for (let i = 0, len = nodePath.length - 1; i < len && level; i++) {
        const node = level.find(nodePath[i]);
        level = node ? childLevel(node) : null;
      }
      return level;
    };

    // the node at this path, when it is there
    const nodeAt = (nodePath: NodePath) => {
      if (!nodePath.length) {
        return undefined;
      }
      return levelOf(nodePath)?.find(nodePath[nodePath.length - 1]);
    };

    // the paths of the nodes of the data, for the primary keys the changes
    // refer to (the last one, when more nodes have the same primary key, as
    // getNodePathById)
    let dataPaths: Map<any, NodePath> | null = null;
    const dataPathOf = (pk: any) => {
      if (!dataPaths) {
        const paths = new Map<any, NodePath>();
        // a stack, so a deep tree does not overflow the call stack: the
        // nodes are visited in order, each before its children
        const stack: [DataType[], number, NodePath][] = [[arr, 0, []]];
        while (stack.length) {
          const top = stack[stack.length - 1];
          const [items, index, parentPath] = top;
          if (index >= items.length) {
            stack.pop();
            continue;
          }
          top[1] = index + 1;
          const item = items[index];
          if (item == null) {
            continue;
          }
          const id = toPrimaryKey(item);
          if (referencedIds.has(id)) {
            paths.set(id, [...parentPath, id]);
          }
          const children = getChildren(item);
          if (Array.isArray(children) && children.length) {
            stack.push([children, 0, [...parentPath, id]]);
          }
        }
        dataPaths = paths;
      }
      return dataPaths.get(pk);
    };

    // a change made with a primary key is to the node with that primary key
    // added by the changes before it, or to the node at the path the primary
    // key had when it was called (the node there, or removed by the changes),
    // or else to the node of the data with that primary key: its path was
    // not known when it was called, as when the changes before it were
    // committed but not rendered yet, or when it was filtered out. The paths
    // are the ones the nodes above it have now: an update before it may have
    // given one of them another primary key
    const pathOf = (change: { nodePath: NodePath; primaryKey?: any }) => {
      const pk = change.primaryKey;
      if (pk === undefined) {
        return change.nodePath;
      }
      const added = addedPaths.get(pk);
      if (added) {
        return renames.size
          ? renames.forwardAbove(added.nodePath, added.renamesBefore)
          : added.nodePath;
      }
      let nodePath = change.nodePath;
      if (nodePath.length && nodePath[nodePath.length - 1] === pk) {
        if (renames.size) {
          nodePath = renames.forwardAbove(nodePath);
        }
        const level = levelOf(nodePath);
        if (level && (level.find(pk) || level.removedRows.has(pk))) {
          return nodePath;
        }
      }
      const dataPath = dataPathOf(pk);
      if (!dataPath) {
        return nodePath;
      }
      return renames.size ? renames.forwardAbove(dataPath) : dataPath;
    };

    // an update gave the node another primary key: it is found by it from
    // now on, and the nodes under it by the paths that start with it, as one
    // at a time (when the data is indexed again)
    const rename = (node: ChangedNode<DataType>, pk: any) => {
      const level = node.level!;
      const from = [...level.path, node.primaryKey];
      if (level.rows.get(node.primaryKey) === node) {
        level.rows.delete(node.primaryKey);
      }
      // nothing is found by the one it had: TreeLevel.find does not make
      // another ChangedNode for a node of the array that has one (dataRows)
      node.primaryKey = pk;
      level.rows.set(pk, node);
      const to = [...level.path, pk];
      renames.add(from, to);
      if (referencedIds.has(pk)) {
        addedPaths.set(pk, { nodePath: to, renamesBefore: renames.size });
      }
      // the levels under it, made by the changes so far
      const stack: ChangedNode<DataType>[] = [node];
      while (stack.length) {
        const item = stack.pop()!;
        const childLevel = item.childLevel;
        if (!childLevel) {
          continue;
        }
        childLevel.path = [...item.level!.path, item.primaryKey];
        childLevel.rows.forEach((child) => stack.push(child));
      }
    };

    const materialize = (level: TreeLevel<DataType>): DataType[] => {
      if (!level.dirty) {
        return level.items;
      }
      level.sortDataRows();
      const result: DataType[] = [];

      // a stack, so a long chain of nodes inserted one after the other does
      // not overflow the call stack
      const stack: (ChangedRow<DataType> | DataType)[] = [];
      // for a ChangedNode in the stack: true to add the nodes next to it,
      // false to add the node itself
      const expand: boolean[] = [];

      const addRows = (first: ChangedRow<DataType>) => {
        stack.push(first);
        expand.push(true);

        while (stack.length) {
          const item = stack.pop()!;
          const expandItem = expand.pop()!;

          if (!(item instanceof ChangedRow)) {
            result.push(item);
            continue;
          }
          if (!expandItem) {
            if (!item.removed) {
              const node = item as ChangedNode<DataType>;
              const children = node.childLevel;
              result.push(
                children && children.dirty
                  ? ({
                      ...node.data,
                      [nodesKey]: materialize(children),
                    } as DataType)
                  : node.data!,
              );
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

      addRows(level.start);

      const { items, dataRows, dataRowIndexes } = level;
      let next = 0;
      for (let i = 0, len = items.length; i < len; i++) {
        if (dataRowIndexes[next] === i) {
          addRows(dataRows[next]);
          next++;
          continue;
        }
        result.push(items[i]);
      }

      addRows(level.end);

      return result;
    };

    for (let i = 0, len = changes.length; i < len; i++) {
      const change = changes[i];

      switch (change.type) {
        case 'clear-all': {
          root = new TreeLevel<DataType>(
            [],
            [],
            null,
            referenced,
            toPrimaryKey,
          );
          root.dirty = true;
          addedPaths.clear();
          break;
        }
        case 'insert': {
          let level: TreeLevel<DataType> | null;
          let anchor: ChangedNode<DataType> | undefined;
          let before: boolean;

          if (change.position === 'start') {
            level = root;
            anchor = root.start;
            before = false;
          } else if (change.position === 'end') {
            level = root;
            anchor = root.end;
            before = true;
          } else {
            const nodePath = pathOf(change as { nodePath: NodePath });
            const pk = nodePath[nodePath.length - 1];
            level = nodePath.length ? levelOf(nodePath) : null;
            anchor = level
              ? level.find(pk) ?? level.removedRows.get(pk)
              : undefined;
            before = change.position === 'before';
          }
          if (!anchor || !level) {
            if (root.count) {
              // next to a node that is not there: not added
              if (
                __DEV_CHECKS__ &&
                this.onMissingInsertAnchor &&
                change.rows.length &&
                (change.position === 'before' || change.position === 'after')
              ) {
                this.onMissingInsertAnchor(change);
              }
              for (let j = 0, rowsLen = change.rows.length; j < rowsLen; j++) {
                notAdded.add(toPrimaryKey(change.rows[j]));
                rowsNotAdded.add(change.rows[j]);
              }
              break;
            }
            // there are no nodes: it is added
            level = root;
            anchor = root.end;
            before = true;
          }

          const inserted = change.rows;
          const list = before ? (anchor.before ??= []) : (anchor.after ??= []);
          addPaths(inserted, level.path);

          for (let j = 0, insertedLen = inserted.length; j < insertedLen; j++) {
            // 'after' lists are read from the end
            const data = inserted[before ? j : insertedLen - 1 - j];
            const pk = toPrimaryKey(data);

            if (referenced.has(pk)) {
              const node = new ChangedNode<DataType>(data, pk, level);
              level.rows.set(pk, node);
              list.push(node);
            } else {
              list.push(data);
            }
          }
          level.count += inserted.length;
          level.markDirty();
          break;
        }
        case 'update': {
          const node = nodeAt(pathOf(change));
          if (!node) {
            break;
          }
          node.data = { ...node.data, ...change.data } as DataType;
          const pk = toPrimaryKey(node.data);
          if (pk !== node.primaryKey) {
            rename(node, pk);
          }
          if (Object.prototype.hasOwnProperty.call(change.data, nodesKey)) {
            // its children are the ones in the data
            node.childLevel = null;
            addPaths(getChildren(node.data), [
              ...node.level!.path,
              node.primaryKey,
            ]);
          }
          node.level!.markDirty();
          break;
        }
        case 'update-children': {
          const node = nodeAt(change.nodePath);
          if (!node) {
            break;
          }
          let data: DataType = node.data!;
          let children = getChildren(data);
          if (node.childLevel && node.childLevel.dirty) {
            // the children it has at this point
            children = materialize(node.childLevel);
            data = { ...data, [nodesKey]: children } as DataType;
          }
          const newChildren = change.children(children, data);
          data = { ...data };
          if (newChildren !== undefined) {
            data[nodesKey] = newChildren as any;
          } else {
            delete data[nodesKey];
          }
          node.data = data;
          node.childLevel = null;
          addPaths(newChildren, [...node.level!.path, node.primaryKey]);
          node.level!.markDirty();
          break;
        }
        case 'delete': {
          const node = nodeAt(pathOf(change));
          if (!node) {
            break;
          }
          const level = node.level!;
          node.removed = true;
          level.rows.delete(node.primaryKey);
          level.removedRows.set(node.primaryKey, node);
          level.count--;
          level.markDirty();
          break;
        }
      }
    }

    const result = root.dirty ? materialize(root) : arr;

    // the nodes are indexed as when there are no changes
    return this.indexArray(result, { ...options, cache: undefined });
  };

  /**
   * The nodes inserted, as onTreeDataMutations reports them once the changes
   * of a batch are applied (indexTreeWithChanges), from the mutations of the
   * batch (DataSourceApi applyToNodesAddedInBatch):
   *
   * - a node inserted is reported with the data it has in the tree, the
   *   changes made to it and under it in the same batch included;
   * - a node that is not in the tree is left out: it was removed, a node
   *   above it was, or its parent got other children. One inserted next to a
   *   node that isn't there (the development warning API006) is reported as
   *   before, as rows are;
   * - a node inserted under another node inserted in the same batch is in the
   *   data of that one, so it is left out too.
   *
   * The other mutations are as they are. It returns the mutations it is
   * given when it has nothing to change.
   */
  reportTreeInserts = (
    treeMutations: DeepMap<any, DataSourceMutation<DataType>[]>,
    options: {
      toPrimaryKey: (data: DataType) => PrimaryKeyType;
      getNodeChildren: (data: DataType) => DataType[] | null | undefined;
    },
  ): DeepMap<any, DataSourceMutation<DataType>[]> => {
    const { toPrimaryKey, getNodeChildren } = options;

    const entries: [NodePath, DataSourceMutation<DataType>[]][] = [];
    let hasInserts = false;
    treeMutations.visit((pair, keys) => {
      const list = pair.value!;
      entries.push([keys, list]);
      if (!hasInserts) {
        hasInserts = list.some((mutation) => mutation.type === 'insert');
      }
    });
    if (!hasInserts) {
      return treeMutations;
    }

    const rowsNotAdded = this.treeRowsNotAdded;
    const keysNotAdded = this.treeKeysNotAdded;

    // the node in the tree each insert is, in the order of the entries: none
    // for the data of an insert next to a node that isn't there, or else the
    // one with its primary key in the array it was inserted into, or else one
    // anywhere in the tree (it was inserted next to a node whose path wasn't
    // known, or a node above it got another primary key later in the batch).
    // The path of the ones found in their array, below the top level
    const nodes: (DataType | undefined)[] = [];
    const pathOf = new Map<DataType, NodePath>();
    let pathsNotKnown = false;
    for (let i = 0, len = entries.length; i < len; i++) {
      const [keys, list] = entries[i];
      for (let j = 0, count = list.length; j < count; j++) {
        const mutation = list[j];
        if (mutation.type !== 'insert') {
          continue;
        }
        if (rowsNotAdded && rowsNotAdded.has(mutation.data)) {
          nodes.push(undefined);
          continue;
        }
        const pk = toPrimaryKey(mutation.data);
        const nodePath = keys.length ? keys.slice() : [pk];
        nodePath[nodePath.length - 1] = pk;
        let node = this.nodePathsToData.get(nodePath);
        if (node) {
          if (nodePath.length > 1) {
            pathOf.set(node, nodePath);
          }
        } else {
          node = this.primaryKeyToData.get(pk);
          pathsNotKnown = pathsNotKnown || !!node;
        }
        nodes.push(node);
      }
    }

    // the nodes inserted under another node inserted (none when they are all
    // top-level nodes): a node above one whose path is known is looked up by
    // its path, the others are looked for under the nodes inserted
    const under = new Set<DataType>();
    if (pathOf.size || pathsNotKnown) {
      const inserted = new Set<DataType>();
      nodes.forEach((node) => {
        if (node) {
          inserted.add(node);
        }
      });
      pathOf.forEach((nodePath, node) => {
        for (let i = 1, len = nodePath.length; i < len; i++) {
          const above = this.nodePathsToData.get(nodePath.slice(0, i));
          if (above !== undefined && inserted.has(above)) {
            under.add(node);
            break;
          }
        }
      });
      if (pathsNotKnown) {
        // a node already walked is not walked again
        const walked = new Set<DataType>();
        const stack: DataType[] = [];
        inserted.forEach((node) => {
          if (walked.has(node)) {
            return;
          }
          walked.add(node);
          stack.push(node);
          while (stack.length) {
            const children = getNodeChildren(stack.pop()!);
            if (!Array.isArray(children)) {
              continue;
            }
            for (let i = 0, len = children.length; i < len; i++) {
              const child = children[i];
              if (child == null) {
                continue;
              }
              if (inserted.has(child) && !pathOf.has(child)) {
                under.add(child);
              }
              if (!walked.has(child)) {
                walked.add(child);
                stack.push(child);
              }
            }
          }
        });
      }
    }

    // what is reported for an insert: as it is, with the data of its node,
    // or nothing (null)
    const reported = (
      mutation: Extract<DataSourceMutation<DataType>, { type: 'insert' }>,
      node: DataType | undefined,
    ): DataSourceMutation<DataType> | null => {
      if (node) {
        if (under.has(node)) {
          return null;
        }
        return node === mutation.data ? mutation : { ...mutation, data: node };
      }
      // inserted next to a node that isn't there (with the data given, or
      // with the changes made to it in the batch), or else not in the tree
      return (rowsNotAdded && rowsNotAdded.has(mutation.data)) ||
        (keysNotAdded && keysNotAdded.has(toPrimaryKey(mutation.data)))
        ? mutation
        : null;
    };

    // most of the time, the nodes inserted are reported as they are: the
    // mutations are made again only when one of them is not
    let index = 0;
    const changed = entries.some(([, list]) =>
      list.some(
        (mutation) =>
          mutation.type === 'insert' &&
          reported(mutation, nodes[index++]) !== mutation,
      ),
    );
    if (!changed) {
      return treeMutations;
    }

    index = 0;
    const result = new DeepMap<any, DataSourceMutation<DataType>[]>();
    entries.forEach(([keys, list]) => {
      const mutations: DataSourceMutation<DataType>[] = [];
      list.forEach((mutation) => {
        const item =
          mutation.type === 'insert'
            ? reported(mutation, nodes[index++])
            : mutation;
        if (item) {
          mutations.push(item);
        }
      });
      if (mutations.length) {
        result.set(keys as any, mutations);
      }
    });

    return result;
  };

  indexArray = (
    arr: DataType[],
    options: IndexerOptions<DataType, PrimaryKeyType>,
  ) => {
    const { cache, toPrimaryKey, getNodeChildren, isLeafNode } = options;

    const isTree = !!getNodeChildren && !!isLeafNode;

    if (isTree) {
      // each commit of the DataSource api records a tree change
      // (DataSourceCache.addTreeChange) for each of its mutations of tree
      // data, so a cache with mutations has tree changes
      const treeChanges = cache ? cache.getTreeChanges() : null;
      if (treeChanges && treeChanges.length) {
        return this.indexTreeWithChanges(arr, treeChanges, options);
      }
      this.indexTree(arr, options);
      return arr;
    }

    const changes = cache ? cache.getChanges() : null;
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
            this.add(toPrimaryKey(info.data), info.data);
            // just add them at the end
            arr.push(info.data);
          }
        }
        cache?.removeInfo(undefined as any as PrimaryKeyType);
      }
    } else {
      for (let i = 0; i < arr.length; i++) {
        let item = arr[i];

        // lazily loaded data has rows that are not loaded yet
        if (item == null) {
          continue;
        }

        let deleted = false;
        const pk = toPrimaryKey(item);
        const cacheInfo = cache?.getMutationsForPrimaryKey(pk);

        if (cacheInfo && cacheInfo.length) {
          for (
            let cacheIndex = 0, cacheLength = cacheInfo.length;
            cacheIndex < cacheLength;
            cacheIndex++
          ) {
            const info = cacheInfo[cacheIndex];

            if (info.type === 'delete' && !deleted) {
              this.remove(pk);
              deleted = true;
              arr.splice(i, 1);
              i--;
            }

            if (info.type === 'update' && !deleted) {
              item = { ...item, ...info.data };
              // we probably don't need to recompute the pk as part of the update, as it should stay the same?
              arr[i] = item;
            }

            if (info.type === 'insert') {
              // the rows inserted are indexed when the loop gets to them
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
          cache?.removeInfo(pk);
        }
        if (!deleted) {
          this.add(pk, item);
        }
      }
    }

    return arr;
  };
}

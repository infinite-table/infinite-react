import { DeepMap } from '../../utils/DeepMap';
import { TreeParams } from '../../utils/groupAndPivot';
import {
  DataSourceCache,
  DataSourceChange,
  DataSourceMutation,
  DataSourceTreeChange,
} from './DataSourceCache';
import { NodePath } from './TreeExpandState';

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

export class Indexer<DataType, PrimaryKeyType = string> {
  primaryKeyToData: Map<PrimaryKeyType, DataType> = new Map();
  nodePathsToData: DeepMap<PrimaryKeyType, DataType> = new DeepMap();

  /**
   * Set and called only behind `__DEV_CHECKS__`: for an insert of rows next
   * to a row, or a node of tree data, that is not there, so they are not
   * added. `declare`: nothing of it in production builds.
   */
  declare onMissingInsertAnchor?: (change: InsertChange<DataType>) => void;

  // the primary keys of the nodes the last changes to tree data did not add,
  // as they were inserted next to a node that was not there
  // (indexTreeWithChanges)
  private treeRowsNotAdded: Set<any> | null = null;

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

  /**
   * Applies the changes to tree data, in the order they were made, the same as
   * if each was applied on its own: a node is inserted next to its anchor as
   * the tree is at that point (the nodes added before it included), 'start'
   * and 'end' are the first and last top-level node at that point, the
   * children a function gets are the ones the node has at that point, and a
   * change to a node that is not there (or under a node that is not there)
   * does nothing. When there are no top-level nodes at that point, a node
   * inserted next to one that is not there is added at the top level;
   * otherwise it is not, and development builds warn (API006).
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
    this.treeRowsNotAdded = notAdded;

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

    // the path of the nodes added by the changes so far, for the primary keys
    // the changes refer to. It is called before the nodes go in: the nodes on
    // the path are referred to from then on, so they get a ChangedNode.
    const addedPaths = new Map<any, NodePath>();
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
            addedPaths.set(pk, nodePath);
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
    // committed but not rendered yet, or when it was filtered out
    const pathOf = (change: { nodePath: NodePath; primaryKey?: any }) => {
      const pk = change.primaryKey;
      if (pk === undefined) {
        return change.nodePath;
      }
      const added = addedPaths.get(pk);
      if (added) {
        return added;
      }
      const nodePath = change.nodePath;
      if (nodePath.length && nodePath[nodePath.length - 1] === pk) {
        const level = levelOf(nodePath);
        if (level && (level.find(pk) || level.removedRows.has(pk))) {
          return nodePath;
        }
      }
      return dataPathOf(pk) ?? nodePath;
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

    // the node in the tree each insert is: the one with its primary key in
    // the array it was inserted into, or else anywhere in the tree (it was
    // inserted next to a node whose path wasn't known)
    const nodeOf = new Map<DataSourceMutation<DataType>, DataType>();
    const inserted = new Set<DataType>();
    entries.forEach(([keys, list]) => {
      list.forEach((mutation) => {
        if (mutation.type !== 'insert') {
          return;
        }
        const pk = toPrimaryKey(mutation.data);
        const node =
          this.nodePathsToData.get([...keys.slice(0, -1), pk]) ??
          this.primaryKeyToData.get(pk);
        if (node) {
          nodeOf.set(mutation, node);
          inserted.add(node);
        }
      });
    });

    // the nodes inserted under another node inserted. A node already walked
    // is not walked again: the nodes inserted under it are found already
    const under = new Set<DataType>();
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
          if (inserted.has(child)) {
            under.add(child);
          }
          if (!walked.has(child)) {
            walked.add(child);
            stack.push(child);
          }
        }
      }
    });

    const notAdded = this.treeRowsNotAdded;
    const result = new DeepMap<any, DataSourceMutation<DataType>[]>();
    let changed = false;

    entries.forEach(([keys, list]) => {
      const mutations: DataSourceMutation<DataType>[] = [];
      list.forEach((mutation) => {
        if (mutation.type !== 'insert') {
          mutations.push(mutation);
          return;
        }
        const node = nodeOf.get(mutation);
        if (node && !under.has(node)) {
          if (node === mutation.data) {
            mutations.push(mutation);
          } else {
            changed = true;
            mutations.push({ ...mutation, data: node });
          }
          return;
        }
        if (!node && notAdded && notAdded.has(toPrimaryKey(mutation.data))) {
          // inserted next to a node that isn't there
          mutations.push(mutation);
          return;
        }
        changed = true;
      });
      if (mutations.length) {
        result.set(keys as any, mutations);
      }
    });

    return changed ? result : treeMutations;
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

    const treeChanges = isTree && cache ? cache.getTreeChanges() : null;
    if (treeChanges && treeChanges.length) {
      return this.indexTreeWithChanges(arr, treeChanges, options);
    }

    // Tree data: each commit of the DataSource api records its tree changes
    // (DataSourceCache.addTreeChange) next to its mutations, so a cache with
    // tree mutations is applied above. The tree parts of the cache handling
    // below (getMutationsForNodePath, removeNodePath, the inserts into an
    // empty tree) are left from before that, and can be removed.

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

import { UpdateChildrenFn } from '.';
import { DeepMap } from '../../utils/DeepMap';
import { NodePath } from './TreeExpandState';

export type DataSourceMutation<T> =
  | {
      type: 'delete';
      primaryKey: any;
      nodePath?: never;
      originalData: T;
      metadata: any;
    }
  | {
      type: 'delete';
      primaryKey?: never;
      nodePath: NodePath;
      originalData: T;
      metadata: any;
    }
  | {
      type: 'update';
      primaryKey: any;
      nodePath?: never;
      data: Partial<T>;
      originalData: T;
      metadata: any;
    }
  | {
      type: 'update';
      primaryKey?: never;
      nodePath: NodePath;
      data: Partial<T>;
      originalData: T;
      metadata: any;
    }
  | {
      type: 'update-children';
      primaryKey?: never;
      nodePath: NodePath;
      children: UpdateChildrenFn<T>;
      originalData: T;
      metadata: any;
    }
  | {
      type: 'insert';
      primaryKey: any;
      nodePath?: never;
      position: 'before' | 'after';
      originalData: null;
      data: T;
      metadata: any;
    }
  | {
      type: 'insert';
      primaryKey?: never;
      nodePath: NodePath;
      position: 'before' | 'after';
      originalData: null;
      data: T;
      metadata: any;
    }
  | {
      type: 'clear-all';
      primaryKey: undefined;
      metadata: any;
    };

/**
 * A change made with the DataSource api to data that is not a tree, as it was
 * made: the indexer applies these in order, so a batch gives the same rows as
 * the same calls committed one at a time (but for rows inserted next to a row
 * removed in the batch: see Indexer.indexArrayWithChanges).
 */
export type DataSourceChange<T> =
  | {
      type: 'insert';
      rows: T[];
      // 'before' / 'after' the row with this primary key, or at the 'start' /
      // 'end' of the rows there are when it is applied
      position: 'before' | 'after' | 'start' | 'end';
      primaryKey: any;
    }
  | {
      type: 'update';
      primaryKey: any;
      data: Partial<T>;
    }
  | {
      type: 'delete';
      primaryKey: any;
    }
  | {
      type: 'clear-all';
    };

/**
 * A change made with the DataSource api to tree data, as it was made: the
 * indexer applies these in order, so a batch gives the same tree as the same
 * calls committed one at a time (but for nodes inserted next to a node removed
 * in the batch: see Indexer.indexTreeWithChanges).
 *
 * A change made with a primary key instead of a node path (updateData,
 * removeDataByPrimaryKey, insertData with a primaryKey...) has the node path
 * the primary key had when it was called (empty when it had none) and the
 * primary key: when a node with that primary key was added by the changes
 * before it, it is that node.
 */
export type DataSourceTreeChange<T> =
  | {
      type: 'insert';
      rows: T[];
      // next to the node at this path
      position: 'before' | 'after';
      nodePath: NodePath;
      primaryKey?: any;
    }
  | {
      type: 'insert';
      rows: T[];
      // at the start or the end of the top-level nodes there are when it is
      // applied
      position: 'start' | 'end';
      nodePath?: never;
      primaryKey?: never;
    }
  | {
      type: 'update';
      nodePath: NodePath;
      primaryKey?: any;
      data: Partial<T>;
    }
  | {
      type: 'update-children';
      nodePath: NodePath;
      children: UpdateChildrenFn<T>;
    }
  | {
      type: 'delete';
      nodePath: NodePath;
      primaryKey?: any;
    }
  | {
      type: 'clear-all';
    };

const CLEAR_SYMBOL = Symbol('CLEAR');

export type DataSourceMutationMap<PrimaryKeyType, DataType> = Map<
  PrimaryKeyType,
  DataSourceMutation<DataType>[]
>;

export type DataSourceNodePathMutationMap<PrimaryKeyType, DataType> = DeepMap<
  PrimaryKeyType,
  DataSourceMutation<DataType>[]
>;
export class DataSourceCache<DataType, PrimaryKeyType = string> {
  private affectedFields: Set<keyof DataType> = new Set();
  private allFieldsAffected: boolean = false;

  private nodesKey: string | undefined;

  private primaryKeyToData: DataSourceMutationMap<PrimaryKeyType, DataType> =
    new Map();

  private nodePathToData: DataSourceNodePathMutationMap<NodePath, DataType> =
    new DeepMap();

  // the changes to data that is not a tree, in the order they were made
  private changes: DataSourceChange<DataType>[] = [];

  // the changes to tree data, in the order they were made
  private treeChanges: DataSourceTreeChange<DataType>[] = [];

  constructor(options: { nodesKey: string | undefined }) {
    this.nodesKey = options.nodesKey;
  }

  static clone<DataType, PrimaryKeyType = string>(
    cache: DataSourceCache<DataType, PrimaryKeyType>,
    { light = false }: { light?: boolean } = {},
  ): DataSourceCache<DataType, PrimaryKeyType> {
    const clone = new DataSourceCache<DataType, PrimaryKeyType>({
      nodesKey: cache.nodesKey,
    });

    clone.allFieldsAffected = cache.allFieldsAffected;

    clone.affectedFields = new Set(cache.affectedFields);
    clone.primaryKeyToData = light
      ? cache.primaryKeyToData
      : new Map<PrimaryKeyType, DataSourceMutation<DataType>[]>(
          cache.primaryKeyToData,
        );

    clone.nodePathToData = light
      ? cache.nodePathToData
      : DeepMap.clone(cache.nodePathToData);

    clone.changes = light ? cache.changes : cache.changes.slice();
    clone.treeChanges = light ? cache.treeChanges : cache.treeChanges.slice();

    return clone;
  }

  getAffectedFields = (): true | Set<keyof DataType> => {
    if (this.allFieldsAffected) {
      return true;
    }

    return this.affectedFields;
  };

  delete = (
    primaryKey: PrimaryKeyType,
    originalData: DataType,
    metadata: any,
  ) => {
    this.allFieldsAffected = true;
    const pk = primaryKey;
    const value = this.primaryKeyToData.get(pk) || [];
    value.push({
      type: 'delete',
      primaryKey,
      originalData,
      metadata,
    });
    this.primaryKeyToData.set(pk, value);
  };

  deleteNodePath = (
    nodePath: NodePath,
    originalData: DataType,
    metadata: any,
  ) => {
    this.allFieldsAffected = true;
    const value = this.nodePathToData.get(nodePath) || [];
    value.push({
      type: 'delete',
      nodePath,
      originalData,
      metadata,
    });
    this.nodePathToData.set(nodePath, value);
  };

  insert = (
    primaryKey: PrimaryKeyType,
    data: DataType,
    position: 'before' | 'after',
    metadata: any,
  ) => {
    const pk = primaryKey;
    const value = this.primaryKeyToData.get(pk) || [];

    this.allFieldsAffected = true;

    value.push({
      type: 'insert',
      primaryKey,
      data,
      position,
      originalData: null,
      metadata,
    });
    this.primaryKeyToData.set(pk, value);
  };

  insertNodePath = (
    nodePath: NodePath,
    data: DataType,
    position: 'before' | 'after',
    metadata: any,
  ) => {
    const value = this.nodePathToData.get(nodePath) || [];

    this.allFieldsAffected = true;

    value.push({
      type: 'insert',
      nodePath,
      data,
      position,
      originalData: null,
      metadata,
    });
    this.nodePathToData.set(nodePath, value);
  };

  update = (
    primaryKey: PrimaryKeyType,
    data: Partial<DataType>,
    originalData: DataType,
    metadata: any,
  ) => {
    if (!this.allFieldsAffected) {
      if (this.nodesKey && Array.isArray((data as any)[this.nodesKey])) {
        this.allFieldsAffected = true;
      } else {
        const keys = Object.keys(data) as (keyof DataType)[];
        keys.forEach((key) => this.affectedFields.add(key));
      }
    }

    const pk = primaryKey;
    const value = this.primaryKeyToData.get(pk) || [];

    value.push({
      type: 'update',
      primaryKey,
      data,
      originalData,
      metadata,
    });
    this.primaryKeyToData.set(primaryKey, value);
  };

  updateNodePath = (
    nodePath: NodePath,
    data: Partial<DataType>,
    originalData: DataType,
    metadata: any,
  ) => {
    if (!this.allFieldsAffected) {
      if (this.nodesKey && Array.isArray((data as any)[this.nodesKey])) {
        this.allFieldsAffected = true;
      } else {
        const keys = Object.keys(data) as (keyof DataType)[];
        keys.forEach((key) => this.affectedFields.add(key));
      }
    }

    const value = this.nodePathToData.get(nodePath) || [];

    value.push({
      type: 'update',
      nodePath,
      data,
      originalData,
      metadata,
    });
    this.nodePathToData.set(nodePath, value);
  };

  updateChildren = (
    nodePath: NodePath,
    children: UpdateChildrenFn<DataType>,
    originalData: DataType,
    metadata: any,
  ) => {
    this.allFieldsAffected = true;

    const value = this.nodePathToData.get(nodePath) || [];

    value.push({
      type: 'update-children',
      nodePath,
      children,
      originalData,
      metadata,
    });
    this.nodePathToData.set(nodePath, value);
  };

  resetDataSource = (metadata: any) => {
    this.clear();
    this.allFieldsAffected = true;

    const pk = CLEAR_SYMBOL as any as PrimaryKeyType;
    const value = this.primaryKeyToData.get(pk) || [];

    value.push({
      type: 'clear-all',
      primaryKey: undefined,
      metadata,
    });
    this.primaryKeyToData.set(pk, value);
  };

  addChange = (change: DataSourceChange<DataType>) => {
    if (change.type === 'clear-all') {
      this.changes.length = 0;
    }
    this.changes.push(change);
  };

  getChanges = (): DataSourceChange<DataType>[] => {
    return this.changes;
  };

  addTreeChange = (change: DataSourceTreeChange<DataType>) => {
    if (change.type === 'clear-all') {
      this.treeChanges.length = 0;
    }
    this.treeChanges.push(change);
  };

  getTreeChanges = (): DataSourceTreeChange<DataType>[] => {
    return this.treeChanges;
  };

  shouldResetDataSource = () => {
    return this.primaryKeyToData.has(CLEAR_SYMBOL as any as PrimaryKeyType);
  };

  clear = () => {
    this.allFieldsAffected = false;
    this.affectedFields.clear();
    this.primaryKeyToData.clear();
    this.changes.length = 0;
    this.treeChanges.length = 0;
  };

  isEmpty = () => {
    return this.primaryKeyToData.size === 0 && this.nodePathToData.size === 0;
  };

  removeInfo = (primaryKey: PrimaryKeyType) => {
    this.primaryKeyToData.delete(primaryKey);
  };

  removeNodePathInfo = (nodePath: NodePath) => {
    this.nodePathToData.delete(nodePath);
  };

  getMutationsForPrimaryKey = (
    primaryKey: PrimaryKeyType,
  ): DataSourceMutation<DataType>[] | undefined => {
    const data = this.primaryKeyToData.get(primaryKey);

    return data;
  };
  getMutationsForNodePath = (
    nodePath: NodePath,
  ): DataSourceMutation<DataType>[] | undefined => {
    const data = this.nodePathToData.get(nodePath);

    return data;
  };

  getMutationsCount = () => {
    return this.primaryKeyToData.size;
  };

  getMutations = () => {
    return new Map(this.primaryKeyToData);
  };

  getTreeMutations = () => {
    return DeepMap.clone(this.nodePathToData);
  };

  getMutationsArray = () => {
    return Array.from(this.primaryKeyToData.values()).flat();
  };
  getTreeMutationsArray = () => {
    return Array.from(this.nodePathToData.values()).flat();
  };
}

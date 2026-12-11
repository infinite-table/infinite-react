/**
 * @jest-environment jsdom
 *
 * Random changes to tree data made with the DataSource api in one batch, each
 * compared with the same calls committed one at a time: the tree (the nodes
 * and their order at every level), the rows shown and the nodes found by
 * primary key must be the same. The one exception: in a batch, a node removed
 * keeps its place until the batch is committed, so a node inserted next to it
 * takes its place, while one at a time it is not added. Both are also compared
 * with the tree worked out here (`Tree`), which has that exception.
 *
 * A fixed list of seeds runs by default. To run more:
 *
 *   TREE_BATCH_FUZZ_SEEDS=20000 npx jest TreeDataSourceBatchFuzz
 *
 * TREE_BATCH_FUZZ_FIRST_SEED sets the first one (1 by default). To replay one
 * seed:
 *
 *   TREE_BATCH_FUZZ_FIRST_SEED=17 TREE_BATCH_FUZZ_SEEDS=1 npx jest TreeDataSourceBatchFuzz
 *
 * The development warning API006, for an insert next to a node that is not
 * there, is counted too: once for each insert that `Tree` doesn't add. The
 * warning itself is replaced by a counter, so nothing is written to the
 * console (it would be written only once for each data source).
 *
 * What onTreeDataMutations reports is checked against the tree it reports
 * (its dataArray): a node reported as inserted is in it, with the data it
 * has there (its children included), and no node above it is reported as
 * inserted too (it is in the data of that one). The one exception, as for
 * rows: a node inserted next to a node that is not there is reported, though
 * it is not added.
 *
 * Some updates by node path give a node another primary key: one at a time,
 * the calls after it find the node, and the nodes under it, by the new path,
 * and so must the calls after it in a batch.
 *
 * A call with a node path waits for the node when it is not there
 * (waitForNode, true by default): in a batch, a node added by the calls
 * before it is not there until the batch is committed, so such a call is made
 * after the batch. The calls here pass waitForNode: false, except for nodes
 * of the data that no call before them changed.
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { TreeDataSource } from '../TreeGrid';
import type { DataSourceApi } from './types';
import type { NodePath } from './TreeExpandState';
import type { DataSourceMutation } from './DataSourceCache';
import type { DeepMap } from '../../utils/DeepMap';
import { warnAboutMissingInsertAnchor } from '../../devChecks/insertChecks';

jest.mock('../../devChecks/insertChecks', () => ({
  ...jest.requireActual('../../devChecks/insertChecks'),
  warnAboutMissingInsertAnchor: jest.fn(),
}));

const missingAnchorWarnings = () =>
  (warnAboutMissingInsertAnchor as jest.Mock).mock.calls.length;

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SEEDS = Number(process.env.TREE_BATCH_FUZZ_SEEDS) || 300;
const FIRST_SEED = Number(process.env.TREE_BATCH_FUZZ_FIRST_SEED) || 1;

type Node = {
  id: number;
  name: string;
  children?: Node[];
};

type Where =
  | { position: 'start' | 'end' }
  | { position: 'before' | 'after'; nodePath: NodePath }
  | { position: 'before' | 'after'; primaryKey: number };

type Slot = {
  id: number;
  name: string;
  // undefined for a leaf
  children: Slot[] | undefined;
  // 0 for a node there, or the order in which it was removed
  removed: number;
};

const toSlots = (nodes: Node[] | undefined | null): Slot[] | undefined =>
  nodes
    ? nodes.map((item) => ({
        id: item.id,
        name: item.name,
        children: toSlots(item.children),
        removed: 0,
      }))
    : undefined;

const toNodes = (slots: Slot[]): Node[] =>
  slots
    .filter((slot) => !slot.removed)
    .map((slot) =>
      slot.children
        ? { id: slot.id, name: slot.name, children: toNodes(slot.children) }
        : { id: slot.id, name: slot.name },
    );

/**
 * The tree the calls give, worked out with arrays: a node removed stays in
 * its array, hidden, until the batch is committed, so a node inserted next to
 * it takes its place. Committed after each call, it gives what one at a time
 * gives.
 */
class Tree {
  private root: Slot[];
  private removals = 0;
  // a node was inserted next to a node removed in the same batch
  insertedNextToRemoved = false;
  // the inserts of nodes next to a node that is not there, which add
  // nothing: committed, and since the last commit (a replace-all in the same
  // batch drops those calls)
  private notAddedCommitted = 0;
  private notAddedInBatch = 0;
  // the nodes of those inserts, as given, and their primary keys
  notAddedRows = new Set<Node>();
  notAddedIds = new Set<number>();

  constructor(data: Node[]) {
    this.root = toSlots(data)!;
  }

  // the inserts that get the development warning API006
  notAdded() {
    return this.notAddedCommitted + this.notAddedInBatch;
  }

  private there(level: Slot[], id: number) {
    return level.find((slot) => !slot.removed && slot.id === id);
  }

  private lastRemoved(level: Slot[], id: number) {
    let result: Slot | undefined;
    level.forEach((slot) => {
      if (
        slot.removed &&
        slot.id === id &&
        (!result || slot.removed > result.removed)
      ) {
        result = slot;
      }
    });
    return result;
  }

  // the array the node at this path is in, when the nodes above it are there
  private levelOf(nodePath: NodePath): Slot[] | undefined {
    let level: Slot[] | undefined = this.root;
    for (let i = 0; i < nodePath.length - 1 && level; i++) {
      level = this.there(level, nodePath[i])?.children;
    }
    return level;
  }

  private nodeAt(nodePath: NodePath) {
    const level = nodePath.length ? this.levelOf(nodePath) : undefined;
    return level ? this.there(level, nodePath[nodePath.length - 1]) : undefined;
  }

  // the path of the node there with this id, or of the last one removed
  // (when the nodes above it are there)
  private pathOf(id: number): NodePath | undefined {
    let found: NodePath | undefined;
    let removed: { nodePath: NodePath; removed: number } | undefined;
    const visit = (level: Slot[], parentPath: NodePath) => {
      level.forEach((slot) => {
        const nodePath = [...parentPath, slot.id];
        if (slot.id === id) {
          if (!slot.removed) {
            found = nodePath;
          } else if (!removed || slot.removed > removed.removed) {
            removed = { nodePath, removed: slot.removed };
          }
        }
        if (!slot.removed && slot.children) {
          visit(slot.children, nodePath);
        }
      });
    };
    visit(this.root, []);
    return found ?? removed?.nodePath;
  }

  nodes() {
    return toNodes(this.root);
  }

  // the paths of the nodes there, in the order of the rows
  paths() {
    const result: NodePath[] = [];
    const visit = (level: Slot[], parentPath: NodePath) => {
      level.forEach((slot) => {
        if (!slot.removed) {
          const nodePath = [...parentPath, slot.id];
          result.push(nodePath);
          if (slot.children) {
            visit(slot.children, nodePath);
          }
        }
      });
    };
    visit(this.root, []);
    return result;
  }

  commit() {
    const clean = (level: Slot[]): Slot[] =>
      level
        .filter((slot) => !slot.removed)
        .map((slot) =>
          slot.children ? { ...slot, children: clean(slot.children) } : slot,
        );
    this.root = clean(this.root);
    this.notAddedCommitted += this.notAddedInBatch;
    this.notAddedInBatch = 0;
  }

  insert(rows: Node[], where: Where) {
    const slots = toSlots(rows)!;
    if (where.position === 'start') {
      this.root.splice(0, 0, ...slots);
      return;
    }
    if (where.position === 'end') {
      this.root.push(...slots);
      return;
    }
    const nodePath =
      'nodePath' in where
        ? where.nodePath
        : this.pathOf((where as { primaryKey: number }).primaryKey);
    const level = nodePath?.length ? this.levelOf(nodePath) : undefined;
    let anchor: Slot | undefined;
    if (level) {
      const id = nodePath![nodePath!.length - 1];
      anchor = this.there(level, id);
      if (!anchor) {
        anchor = this.lastRemoved(level, id);
        if (anchor && rows.length) {
          this.insertedNextToRemoved = true;
        }
      }
    }
    if (anchor) {
      level!.splice(
        level!.indexOf(anchor) + (where.position === 'after' ? 1 : 0),
        0,
        ...slots,
      );
    } else if (!this.root.some((slot) => !slot.removed)) {
      // there are no nodes: it is added
      this.root.push(...slots);
    } else if (rows.length) {
      // next to a node that is not there: not added
      this.notAddedInBatch++;
      rows.forEach((row) => {
        this.notAddedRows.add(row);
        this.notAddedIds.add(row.id);
      });
    }
  }

  // into the children of the node at this path
  insertInto(rows: Node[], nodePath: NodePath, position: 'start' | 'end') {
    this.updateChildren(nodePath, (children) =>
      position === 'start'
        ? [...rows, ...(children || [])]
        : [...(children || []), ...rows],
    );
  }

  update(target: NodePath | number, data: Partial<Node>) {
    const nodePath = Array.isArray(target) ? target : this.pathOf(target);
    const slot = nodePath ? this.nodeAt(nodePath) : undefined;
    if (!slot) {
      return;
    }
    if (data.id !== undefined) {
      slot.id = data.id;
    }
    if (data.name !== undefined) {
      slot.name = data.name;
    }
    if ('children' in data) {
      slot.children = toSlots(data.children);
    }
  }

  updateChildren(
    nodePath: NodePath,
    fn: (children: Node[] | undefined, data: Node) => Node[] | undefined,
  ) {
    const slot = this.nodeAt(nodePath);
    if (!slot) {
      return;
    }
    const data = toNodes([slot])[0];
    slot.children = toSlots(fn(data.children, data));
  }

  remove(target: NodePath | number) {
    const nodePath = Array.isArray(target) ? target : this.pathOf(target);
    const slot = nodePath ? this.nodeAt(nodePath) : undefined;
    if (slot) {
      slot.removed = ++this.removals;
    }
  }

  replaceAll(rows: Node[]) {
    this.root = toSlots(rows)!;
    this.notAddedInBatch = 0;
  }

  byPrimaryKey(ids: number[]) {
    return ids.map((id) => {
      const nodePath = this.pathOf(id);
      const slot = nodePath ? this.nodeAt(nodePath) : undefined;
      return [id, slot ? toNodes([slot])[0] : null];
    });
  }
}

type Call = {
  // the call, as code, to print a failing seed
  code: string;
  run: (api: DataSourceApi<Node>, inBatch: boolean) => void;
  // the same call on the tree worked out here
  model: (tree: Tree) => void;
  // in a batch, it commits the calls made so far
  flush: boolean;
  // it changes the nodes at these paths, and the ones under them: a call
  // after it waits for them when they are not there
  unsettles: (tree: Tree) => NodePath[] | 'all';
};

// a seeded random number generator (mulberry32)
function randomGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// what is given to the api is frozen: it must not be changed
function freeze<X>(value: X): X {
  if (Array.isArray(value)) {
    value.forEach(freeze);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => {
      if (item && typeof item === 'object') {
        freeze(item);
      }
    });
  }
  return Object.freeze(value);
}

// functions that update the children of a node: pure, so a batch and one at
// a time give the same children
const childrenFunctions: [
  string,
  (children: Node[] | undefined | null) => Node[] | undefined,
][] = [
  [
    '(children) => children ? children.slice().reverse() : children',
    (children) =>
      children ? children.slice().reverse() : children ?? undefined,
  ],
  [
    '(children) => children ? children.slice(1) : children',
    (children) => (children ? children.slice(1) : children ?? undefined),
  ],
  ['() => undefined', () => undefined],
];

type TreeMutations = DeepMap<any, DataSourceMutation<Node>[]>;

// what onTreeDataMutations reported, and the tree it reported
type Report = { dataArray: Node[]; treeMutations: TreeMutations };

async function mountTree(data: Node[]) {
  let api: DataSourceApi<Node> | null = null;
  const reports: Report[] = [];
  const container = document.createElement('div');
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <TreeDataSource<Node>
        primaryKey="id"
        data={data}
        onReady={(dataSourceApi) => {
          api = dataSourceApi;
        }}
        onTreeDataMutations={({ dataArray, treeMutations }) => {
          reports.push({ dataArray: dataArray as Node[], treeMutations });
        }}
      >
        {() => null}
      </TreeDataSource>,
    );
  });

  return {
    run(calls: Call[], inBatch: boolean) {
      act(() => {
        calls.forEach((call) => call.run(api!, inBatch));
        api!.flush();
      });
    },
    nodes: () => api!.getOriginalDataArray() as Node[],
    paths: () =>
      api!
        .getRowInfoArray()
        .map((rowInfo) => (rowInfo.isTreeNode ? rowInfo.nodePath : null)),
    byPrimaryKey: (ids: number[]) =>
      ids.map((id) => [id, api!.getDataByPrimaryKey(id)]),
    reports,
    unmount: () => act(() => root.unmount()),
  };
}

/**
 * What is wrong with the inserts onTreeDataMutations reported, or null: a
 * node reported as inserted must be in the tree reported, with the data it
 * has there, and no node above it reported as inserted too. But for one
 * inserted next to a node that is not there: it is reported with the data
 * given (`notAddedRows`), or, changed later in the batch, it is not in the
 * tree (`notAddedIds`).
 */
function checkReports(
  reports: Report[],
  { notAddedRows, notAddedIds }: Tree,
  counts: { inserts: number },
): string | null {
  for (const { dataArray, treeMutations } of reports) {
    // the nodes of the tree reported, and the path of each
    const nodes = new Map<number, { item: Node; path: number[] }>();
    const visit = (items: Node[] | undefined, parentPath: number[]) => {
      (items || []).forEach((item) => {
        const path = [...parentPath, item.id];
        nodes.set(item.id, { item, path });
        visit(item.children, path);
      });
    };
    visit(dataArray, []);

    const inserted: Node[] = [];
    for (const list of treeMutations.values()) {
      list.forEach((mutation) => {
        if (mutation.type === 'insert') {
          counts.inserts++;
          if (!notAddedRows.has(mutation.data)) {
            inserted.push(mutation.data);
          }
        }
      });
    }
    const insertedIds = new Set(inserted.map((item) => item.id));

    for (const data of inserted) {
      const there = nodes.get(data.id);
      if (!there) {
        if (notAddedIds.has(data.id)) {
          continue;
        }
        return `onTreeDataMutations reported ${data.id} as inserted, and it is not in the tree`;
      }
      if (json(normalize([data])) !== json(normalize([there.item]))) {
        return `onTreeDataMutations reported ${data.id} as inserted with ${show(
          [data],
        )}, and the tree has ${show([there.item])}`;
      }
      const above = there.path.slice(0, -1).find((id) => insertedIds.has(id));
      if (above !== undefined) {
        return `onTreeDataMutations reported ${data.id} as inserted, and ${above} above it too`;
      }
    }
  }
  return null;
}

const json = (value: any) => JSON.stringify(value);

/**
 * The next call, made on the tree there is after the calls before it, in
 * `tree` (one at a time). A node added has a primary key that no node there
 * has, one at a time or in the batch (`idsInBatch`).
 */
function nextCall(
  random: () => number,
  tree: Tree,
  idsInBatch: Set<number>,
  usedIds: Set<number>,
  newId: () => number,
  // the paths a call with waitForNode can name: nodes of the data no call
  // changed (in the batch, they are there when the call is made)
  settled: (nodePath: NodePath) => boolean,
  // the paths of the nodes there were so far
  knownPaths: Set<string>,
): Call {
  const int = (max: number) => Math.floor(random() * max);
  const pick = <X,>(items: X[]): X => items[int(items.length)];

  const paths = tree.paths();
  const idsThere = new Set(
    paths.map((nodePath) => nodePath[nodePath.length - 1]),
  );
  const idsNotThere = Array.from(usedIds).filter((id) => !idsThere.has(id));

  // a node there (most of the time), a node that was there, or none
  const someId = () => {
    const r = random();
    if (paths.length && (r < 0.8 || (!idsNotThere.length && r < 0.95))) {
      const nodePath = pick(paths);
      return nodePath[nodePath.length - 1];
    }
    if (idsNotThere.length && r < 0.95) {
      return pick(idsNotThere);
    }
    return 999;
  };
  const idThere = () => {
    if (!paths.length) {
      return someId();
    }
    const nodePath = pick(paths);
    return nodePath[nodePath.length - 1];
  };
  // the paths of nodes that were there before, and are not now
  const pathsNotThere = Array.from(knownPaths)
    .filter((key) => !paths.some((nodePath) => nodePath.join('/') === key))
    .map((key) => key.split('/').map(Number));
  // the path of a node there, of a node that was there, or of none
  const somePath = (): NodePath => {
    const r = random();
    if (paths.length && r < 0.8) {
      return freeze(pick(paths).slice());
    }
    if (pathsNotThere.length && r < 0.92) {
      return freeze(pick(pathsNotThere));
    }
    if (paths.length && r < 0.96) {
      return freeze([...pick(paths), pick([...idsNotThere, 999])]);
    }
    return freeze([pick([...idsNotThere, 999])]);
  };
  // the primary keys a node added can have: not of a node there, one at a
  // time or in the batch
  const free = idsNotThere.filter((id) => !idsInBatch.has(id));
  // nodes that are not there, some with children, some with the primary key
  // of a node removed
  const newRows = (count: number, depth = 0): Node[] => {
    const rows: Node[] = [];
    for (let i = 0; i < count; i++) {
      let id: number;
      if (free.length && random() < 0.2) {
        id = free.splice(int(free.length), 1)[0];
      } else {
        id = newId();
      }
      usedIds.add(id);
      const r = random();
      rows.push(
        depth < 2 && r < 0.25
          ? { id, name: `n${id}`, children: newRows(int(3), depth + 1) }
          : { id, name: `n${id}` },
      );
    }
    return depth ? rows : freeze(rows);
  };
  const where = (): Where => {
    const position = pick(['before', 'after', 'start', 'end'] as const);
    if (position === 'start' || position === 'end') {
      return { position };
    }
    return random() < 0.5
      ? { position, nodePath: somePath() }
      : { position, primaryKey: someId() };
  };
  const name = () => `x${int(100)}`;
  // waitForNode: false, but for nodes of the data that no call changed
  const waitFor = (nodePath: NodePath) =>
    settled(nodePath) && random() < 0.5 ? {} : { waitForNode: false };

  // sometimes the batch is committed early, with what was called so far
  const flush = random() < 0.08;
  const options =
    (other?: object) =>
    (inBatch: boolean): any =>
      freeze({ ...other, ...(flush && inBatch ? { flush: true } : null) });
  const withFlush = flush ? ' (flush in the batch)' : '';

  const call = (
    code: string,
    run: Call['run'],
    model: Call['model'],
    unsettles: Call['unsettles'] = () => [],
  ): Call => ({ code: `${code}${withFlush}`, run, model, flush, unsettles });

  // the paths of the nodes with these primary keys, one at a time
  const pathsOf = (ids: number[]) => (tree: Tree) =>
    tree
      .paths()
      .filter((nodePath) => ids.includes(nodePath[nodePath.length - 1]));

  const kind = int(17);
  switch (kind) {
    case 0: {
      const [row] = newRows(1);
      return call(
        `api.addData(${json(row)})`,
        (api, inBatch) => api.addData(row, options()(inBatch)),
        (tree) => tree.insert([row], { position: 'end' }),
      );
    }
    case 1: {
      const rows = newRows(int(4));
      return call(
        `api.addDataArray(${json(rows)})`,
        (api, inBatch) => api.addDataArray(rows, options()(inBatch)),
        (tree) => tree.insert(rows, { position: 'end' }),
      );
    }
    case 2:
    case 3: {
      const rows = newRows(1 + int(3));
      const at = where();
      const wait = 'nodePath' in at ? waitFor(at.nodePath) : {};
      const opts = { ...at, ...wait };
      return call(
        `api.insertDataArray(${json(rows)}, ${json(opts)})`,
        (api, inBatch) =>
          api.insertDataArray(rows, options(opts as any)(inBatch)),
        (tree) => tree.insert(rows, at),
      );
    }
    case 4: {
      // into the children of a node
      const rows = newRows(1 + int(2));
      const nodePath = somePath();
      const position = random() < 0.5 ? 'start' : 'end';
      const opts = { position, nodePath, ...waitFor(nodePath) };
      return call(
        `api.insertDataArray(${json(rows)}, ${json(opts)})`,
        (api, inBatch) =>
          api.insertDataArray(rows, options(opts as any)(inBatch)),
        (tree) => tree.insertInto(rows, nodePath, position),
        () => [nodePath],
      );
    }
    case 5: {
      const ids = freeze(
        Array.from({ length: 1 + int(2) }, () => someId()).filter(
          (id, index, all) => all.indexOf(id) === index,
        ),
      );
      const data = freeze(ids.map((id) => ({ id, name: name() })));
      return call(
        `api.updateDataArray(${json(data)})`,
        (api, inBatch) => api.updateDataArray(data, options()(inBatch)),
        (tree) => data.forEach((item) => tree.update(item.id, item)),
      );
    }
    case 6: {
      const nodePath = somePath();
      const data = freeze({ name: name() });
      const opts = waitFor(nodePath);
      return call(
        `api.updateDataByNodePath(${json(data)}, ${json(nodePath)}, ${json(
          opts,
        )})`,
        (api, inBatch) =>
          api.updateDataByNodePath(data, nodePath, options(opts)(inBatch)),
        (tree) => tree.update(nodePath, data),
      );
    }
    case 7: {
      // the children replaced
      const nodePath = somePath();
      const data = freeze(
        random() < 0.8
          ? { children: newRows(int(3)) }
          : { children: undefined },
      );
      const opts = waitFor(nodePath);
      return call(
        `api.updateDataByNodePath(${json(data)}, ${json(nodePath)}, ${json(
          opts,
        )})`,
        (api, inBatch) =>
          api.updateDataByNodePath(data, nodePath, options(opts)(inBatch)),
        (tree) => tree.update(nodePath, data),
        () => [nodePath],
      );
    }
    case 8: {
      const nodePath = somePath();
      const opts = waitFor(nodePath);
      if (random() < 0.4) {
        const rows = newRows(int(3));
        return call(
          `api.updateChildrenByNodePath(${json(rows)}, ${json(
            nodePath,
          )}, ${json(opts)})`,
          (api, inBatch) =>
            api.updateChildrenByNodePath(
              rows,
              nodePath,
              options(opts)(inBatch),
            ),
          (tree) => tree.updateChildren(nodePath, () => rows),
          () => [nodePath],
        );
      }
      const [code, fn] = pick(childrenFunctions);
      return call(
        `api.updateChildrenByNodePath(${code}, ${json(nodePath)}, ${json(
          opts,
        )})`,
        (api, inBatch) =>
          api.updateChildrenByNodePath(
            fn as any,
            nodePath,
            options(opts)(inBatch),
          ),
        (tree) => tree.updateChildren(nodePath, fn),
        () => [nodePath],
      );
    }
    case 9: {
      const nodePath = somePath();
      return call(
        `api.removeDataByNodePath(${json(nodePath)})`,
        (api, inBatch) =>
          api.removeDataByNodePath(nodePath, options()(inBatch)),
        (tree) => tree.remove(nodePath),
        () => [nodePath],
      );
    }
    case 10: {
      const id = someId();
      const r = random();
      if (r < 0.4) {
        return call(
          `api.removeDataByPrimaryKey(${id})`,
          (api, inBatch) => api.removeDataByPrimaryKey(id, options()(inBatch)),
          (tree) => tree.remove(id),
          pathsOf([id]),
        );
      }
      if (r < 0.7) {
        const row = freeze({ id, name: `n${id}` });
        return call(
          `api.removeData(${json(row)})`,
          (api, inBatch) => api.removeData(row, options()(inBatch)),
          (tree) => tree.remove(id),
          pathsOf([id]),
        );
      }
      const ids = freeze(
        [id, someId()].filter((x, index, all) => all.indexOf(x) === index),
      );
      return call(
        `api.removeDataArrayByPrimaryKeys(${json(ids)})`,
        (api, inBatch) =>
          api.removeDataArrayByPrimaryKeys(ids, options()(inBatch)),
        (tree) => ids.forEach((x) => tree.remove(x)),
        pathsOf(ids),
      );
    }
    case 11: {
      if (random() < 0.15) {
        return call(
          `api.clearAllData()`,
          (api, inBatch) => api.clearAllData(options()(inBatch)),
          (tree) => tree.replaceAll([]),
          () => 'all',
        );
      }
      // any primary keys: the nodes there are replaced
      const rows: Node[] = [];
      const count = int(4);
      for (let i = 0; i < count; i++) {
        const id =
          random() < 0.5 && usedIds.size ? pick(Array.from(usedIds)) : newId();
        if (!rows.some((row) => row.id === id)) {
          usedIds.add(id);
          rows.push(
            random() < 0.3
              ? {
                  id,
                  name: `n${id}`,
                  children: [{ id: newId(), name: 'c' }],
                }
              : { id, name: `n${id}` },
          );
        }
      }
      rows.forEach((row) => row.children?.forEach((c) => usedIds.add(c.id)));
      freeze(rows);
      return call(
        `api.replaceAllData(${json(rows)})`,
        (api, inBatch) => api.replaceAllData(rows, options()(inBatch)),
        (tree) => tree.replaceAll(rows),
        () => 'all',
      );
    }
    case 12: {
      // a node updated by primary key, more often a node added in the batch
      const id = idThere();
      const data = freeze({ id, name: name() });
      return call(
        `api.updateData(${json(data)})`,
        (api, inBatch) => api.updateData(data, options()(inBatch)),
        (tree) => tree.update(id, data),
      );
    }
    case 13: {
      // another primary key: of no node there, one at a time or in the batch
      const nodePath = somePath();
      const id = free.length && random() < 0.3 ? pick(free) : newId();
      usedIds.add(id);
      const data = freeze(random() < 0.5 ? { id } : { id, name: name() });
      const opts = waitFor(nodePath);
      return call(
        `api.updateDataByNodePath(${json(data)}, ${json(nodePath)}, ${json(
          opts,
        )})`,
        (api, inBatch) =>
          api.updateDataByNodePath(
            data as Partial<Node>,
            nodePath,
            options(opts)(inBatch),
          ),
        (tree) => tree.update(nodePath, data),
        () => [nodePath],
      );
    }
    default: {
      // an insert next to a node there (or that was there), more often than
      // the other calls
      const rows = newRows(1 + int(2));
      const position = random() < 0.5 ? 'before' : 'after';
      if (random() < 0.5) {
        const nodePath =
          pathsNotThere.length && random() < 0.25
            ? freeze(pick(pathsNotThere))
            : paths.length
            ? freeze(pick(paths).slice())
            : somePath();
        const opts = { position, nodePath, ...waitFor(nodePath) };
        return call(
          `api.insertDataArray(${json(rows)}, ${json(opts)})`,
          (api, inBatch) =>
            api.insertDataArray(rows, options(opts as any)(inBatch)),
          (tree) => tree.insert(rows, { position, nodePath }),
        );
      }
      const primaryKey = idThere();
      const opts = { position, primaryKey };
      return call(
        `api.insertDataArray(${json(rows)}, ${json(opts)})`,
        (api, inBatch) =>
          api.insertDataArray(rows, options(opts as any)(inBatch)),
        (tree) => tree.insert(rows, { position, primaryKey }),
      );
    }
  }
}

type Result = {
  nodes: Node[];
  paths: (NodePath | null)[];
  byPrimaryKey: any[];
  // the times API006 was reported
  warnings: number;
};

type Failure = {
  seed: number;
  data: Node[];
  calls: string[];
  // what is wrong
  problem: string;
  oneAtATime: Result;
  inOneBatch: Result;
  // the tree worked out here, for the batch
  expectedInOneBatch: Result;
};

type SeedResult = {
  failure: Failure | null;
  // the batch has a node inserted next to a node removed in it
  insertedNextToRemoved: boolean;
  // the times API006 was reported: one at a time, and in one batch
  warnings: [number, number];
  // the inserts onTreeDataMutations reported, both ways
  reportedInserts: number;
};

// the same as JSON, whatever the order of the keys of a node
const normalize = (nodes: Node[] | undefined): any =>
  nodes
    ? nodes.map((item) => [item.id, item.name, normalize(item.children)])
    : null;

const sameResult = (a: Result, b: Result) =>
  json(normalize(a.nodes)) === json(normalize(b.nodes)) &&
  json(a.paths) === json(b.paths) &&
  json(a.byPrimaryKey.map(([id, item]) => [id, item && normalize([item])])) ===
    json(b.byPrimaryKey.map(([id, item]) => [id, item && normalize([item])]));

async function runSeed(seed: number): Promise<SeedResult> {
  const random = randomGenerator(seed);
  const int = (max: number) => Math.floor(random() * max);

  let lastId = 0;
  const newId = () => ++lastId;
  const usedIds = new Set<number>();
  const someNodes = (count: number, depth: number): Node[] =>
    Array.from({ length: count }, () => {
      const id = newId();
      usedIds.add(id);
      return depth < 2 && random() < 0.4
        ? { id, name: `n${id}`, children: someNodes(int(4), depth + 1) }
        : { id, name: `n${id}` };
    });
  const data = freeze(someNodes(int(5), 0));
  // the paths of the data no call changed so far
  const settledPaths = new Set(
    new Tree(data).paths().map((nodePath) => nodePath.join('/')),
  );
  let allUnsettled = false;
  const settled = (nodePath: NodePath) =>
    !allUnsettled && settledPaths.has(nodePath.join('/'));

  const knownPaths = new Set<string>();

  // the tree worked out here: one at a time, and in one batch
  const oneAtATimeTree = new Tree(data);
  const inOneBatchTree = new Tree(data);

  // one at a time: each call is made, then committed
  let warningsBefore = missingAnchorWarnings();
  const oneAtATime = await mountTree(data);
  const calls: Call[] = [];
  const callCount = 1 + int(8);
  for (let i = 0; i < callCount; i++) {
    const idsInBatch = new Set(
      inOneBatchTree.paths().map((nodePath) => nodePath[nodePath.length - 1]),
    );
    oneAtATimeTree
      .paths()
      .forEach((nodePath) => knownPaths.add(nodePath.join('/')));
    const call = nextCall(
      random,
      oneAtATimeTree,
      idsInBatch,
      usedIds,
      newId,
      settled,
      knownPaths,
    );
    calls.push(call);

    const unsettled = call.unsettles(oneAtATimeTree);
    if (unsettled === 'all') {
      allUnsettled = true;
    } else {
      unsettled.forEach((nodePath) => {
        const prefix = nodePath.join('/');
        settledPaths.forEach((key) => {
          if (key === prefix || key.startsWith(`${prefix}/`)) {
            settledPaths.delete(key);
          }
        });
      });
    }

    oneAtATime.run([call], false);

    call.model(oneAtATimeTree);
    oneAtATimeTree.commit();
    call.model(inOneBatchTree);
    if (call.flush) {
      inOneBatchTree.commit();
    }
  }
  const ids = Array.from(usedIds).sort((a, b) => a - b);
  const oneAtATimeResult: Result = {
    nodes: oneAtATime.nodes(),
    paths: oneAtATime.paths(),
    byPrimaryKey: oneAtATime.byPrimaryKey(ids),
    warnings: missingAnchorWarnings() - warningsBefore,
  };
  const counts = { inserts: 0 };
  const oneAtATimeReports = checkReports(
    oneAtATime.reports,
    oneAtATimeTree,
    counts,
  );
  oneAtATime.unmount();

  // the same calls in one batch
  warningsBefore = missingAnchorWarnings();
  const inOneBatch = await mountTree(data);
  inOneBatch.run(calls, true);
  const inOneBatchResult: Result = {
    nodes: inOneBatch.nodes(),
    paths: inOneBatch.paths(),
    byPrimaryKey: inOneBatch.byPrimaryKey(ids),
    warnings: missingAnchorWarnings() - warningsBefore,
  };
  const inOneBatchReports = checkReports(
    inOneBatch.reports,
    inOneBatchTree,
    counts,
  );
  inOneBatch.unmount();

  const expectedOneAtATime: Result = {
    nodes: oneAtATimeTree.nodes(),
    paths: oneAtATimeTree.paths(),
    byPrimaryKey: oneAtATimeTree.byPrimaryKey(ids),
    warnings: oneAtATimeTree.notAdded(),
  };
  inOneBatchTree.commit();
  const expectedInOneBatch: Result = {
    nodes: inOneBatchTree.nodes(),
    paths: inOneBatchTree.paths(),
    byPrimaryKey: inOneBatchTree.byPrimaryKey(ids),
    warnings: inOneBatchTree.notAdded(),
  };
  const insertedNextToRemoved = inOneBatchTree.insertedNextToRemoved;

  const problem = !sameResult(oneAtATimeResult, expectedOneAtATime)
    ? 'one at a time is not what the tree worked out here gives'
    : !sameResult(inOneBatchResult, expectedInOneBatch)
    ? 'in one batch is not what the tree worked out here gives'
    : !insertedNextToRemoved && !sameResult(inOneBatchResult, oneAtATimeResult)
    ? 'in one batch is not what one at a time gives'
    : oneAtATimeResult.warnings !== expectedOneAtATime.warnings
    ? `one at a time, API006 was reported ${oneAtATimeResult.warnings} times for ${expectedOneAtATime.warnings} inserts next to a node that is not there`
    : inOneBatchResult.warnings !== expectedInOneBatch.warnings
    ? `in one batch, API006 was reported ${inOneBatchResult.warnings} times for ${expectedInOneBatch.warnings} inserts next to a node that is not there`
    : oneAtATimeReports
    ? `one at a time, ${oneAtATimeReports}`
    : inOneBatchReports
    ? `in one batch, ${inOneBatchReports}`
    : null;

  return {
    insertedNextToRemoved,
    warnings: [oneAtATimeResult.warnings, inOneBatchResult.warnings],
    reportedInserts: counts.inserts,
    failure: problem
      ? {
          seed,
          data,
          calls: calls.map((call) => call.code),
          problem,
          oneAtATime: oneAtATimeResult,
          inOneBatch: inOneBatchResult,
          expectedInOneBatch,
        }
      : null,
  };
}

// the tree as a string, as in TreeDataSourceBatch.jestspec.tsx
function show(nodes: Node[] | null | undefined): string {
  return (nodes || [])
    .map((item) => {
      const name = item.name === `n${item.id}` ? '' : `:${item.name}`;
      return item.children
        ? `${item.id}${name}(${show(item.children)})`
        : `${item.id}${name}`;
    })
    .join(' ');
}

describe('TreeDataSource api, random changes in one batch', () => {
  test(`give the same tree as one at a time, but next to a removed node (${SEEDS} seeds from ${FIRST_SEED})`, async () => {
    const failures: Failure[] = [];
    let insertedNextToRemoved = 0;
    // the inserts onTreeDataMutations reported, checked
    let reportedInserts = 0;
    // API006: the seeds with a warning, and the warnings, one at a time and
    // in one batch
    const seedsWithWarnings = [0, 0];
    const warnings = [0, 0];

    // a change to a node path that is not there warns in development; any
    // other warning or error is a failure
    const messages: string[] = [];
    const warn = jest.spyOn(console, 'warn').mockImplementation((...args) => {
      if (!String(args[0]).startsWith('getDataByNodePath: no data found')) {
        messages.push(args.join(' '));
      }
    });
    const error = jest
      .spyOn(console, 'error')
      .mockImplementation((...args) => messages.push(args.join(' ')));

    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed++) {
      let result: SeedResult;
      try {
        result = await runSeed(seed);
      } catch (error) {
        const empty = { nodes: [], paths: [], byPrimaryKey: [], warnings: 0 };
        result = {
          insertedNextToRemoved: false,
          warnings: [0, 0],
          reportedInserts: 0,
          failure: {
            seed,
            data: [],
            calls: [],
            problem: `it throws: ${(error as Error).message}`,
            oneAtATime: empty,
            inOneBatch: empty,
            expectedInOneBatch: empty,
          },
        };
      }
      if (result.failure) {
        failures.push(result.failure);
      }
      if (result.insertedNextToRemoved) {
        insertedNextToRemoved++;
      }
      reportedInserts += result.reportedInserts;
      result.warnings.forEach((count, index) => {
        warnings[index] += count;
        if (count) {
          seedsWithWarnings[index]++;
        }
      });
      if (messages.length && !result.failure) {
        const empty = { nodes: [], paths: [], byPrimaryKey: [], warnings: 0 };
        failures.push({
          seed,
          data: [],
          calls: [],
          problem: `a console message: ${messages[0]}`,
          oneAtATime: empty,
          inOneBatch: empty,
          expectedInOneBatch: empty,
        });
      }
      messages.length = 0;
    }

    warn.mockRestore();
    error.mockRestore();

    if (process.env.TREE_BATCH_FUZZ_SEEDS) {
      // eslint-disable-next-line no-console
      console.log(
        `${SEEDS} seeds from ${FIRST_SEED}: ${failures.length} differ; ${insertedNextToRemoved} have a node inserted next to a node removed in the batch; API006 one at a time: ${warnings[0]} in ${seedsWithWarnings[0]} seeds, in one batch: ${warnings[1]} in ${seedsWithWarnings[1]} seeds; ${reportedInserts} inserts reported by onTreeDataMutations checked`,
      );
    }

    if (failures.length) {
      const showFailure = (failure: Failure) =>
        [
          `seed ${failure.seed}, data ${show(failure.data)}: ${
            failure.problem
          }`,
          ...failure.calls.map((call) => `  ${call}`),
          `  one at a time:          ${show(failure.oneAtATime.nodes)}`,
          `  in one batch:           ${show(failure.inOneBatch.nodes)}`,
          `  in one batch, expected: ${show(failure.expectedInOneBatch.nodes)}`,
          `  API006: ${failure.oneAtATime.warnings} one at a time, ${failure.inOneBatch.warnings} in one batch (expected ${failure.expectedInOneBatch.warnings})`,
        ].join('\n');
      throw new Error(
        `${failures.length} of ${SEEDS} seeds differ: ${failures
          .map((failure) => failure.seed)
          .slice(0, 50)
          .join(', ')}\n\n${failures
          .slice(0, 5)
          .map(showFailure)
          .join('\n\n')}`,
      );
    }

    // the fixed seeds (from 1, at least 300 of them) have some inserts next
    // to a node that is not there; a seed replayed alone may have none
    if (FIRST_SEED === 1 && SEEDS >= 300) {
      expect(warnings[0]).toBeGreaterThan(0);
      expect(warnings[1]).toBeGreaterThan(0);
      expect(reportedInserts).toBeGreaterThan(0);
    }
  }, 600_000);
});

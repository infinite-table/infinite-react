import { NodePath } from './TreeExpandState';

const isPrefix = (prefix: NodePath, nodePath: NodePath) => {
  for (let i = 0, len = prefix.length; i < len; i++) {
    if (prefix[i] !== nodePath[i]) {
      return false;
    }
  }
  return true;
};

const addIndex = (map: Map<any, number[]>, key: any, index: number) => {
  const indexes = map.get(key);
  if (indexes) {
    indexes.push(index);
  } else {
    map.set(key, [index]);
  }
};

/**
 * The node paths that the updates of a batch changed, in the order they were
 * made, for tree data: an update that gives a node another primary key
 * changes its path, and the paths of the nodes under it.
 *
 * One at a time, the data is indexed again after each change, so the changes
 * after such an update find the node, and the nodes under it, by the new
 * paths. In a batch, the paths worked out when the calls were made (from a
 * primary key, with the data indexed before the batch) are the old ones:
 * `forward` gives the path a node has after the updates from the one it had
 * before them, and `backward` the path it had before them from the one it has
 * after them.
 *
 * When the primary keys are unique, each takes time in proportion to the
 * depth of the path and to the updates it applies to it, not to the number of
 * updates.
 */
export class NodePathRenames {
  private from: NodePath[] = [];
  private to: NodePath[] = [];
  // the updates, by the last primary key of the path they change and of the
  // path they give, in the order they were made
  private byFromKey = new Map<any, number[]>();
  private byToKey = new Map<any, number[]>();

  get size() {
    return this.from.length;
  }

  // a node at `from` is at `to` from now on, and the nodes under it too
  add(from: NodePath, to: NodePath) {
    const index = this.from.length;
    this.from.push(from);
    this.to.push(to);
    addIndex(this.byFromKey, from[from.length - 1], index);
    addIndex(this.byToKey, to[to.length - 1], index);
  }

  /**
   * The path a node has now, from the path it had before the updates.
   */
  forward(nodePath: NodePath): NodePath {
    return this.forwardFrom(nodePath, 0, nodePath.length);
  }

  /**
   * The path a node has now, from the path it had after the first `start`
   * updates, with the primary key it had: only the nodes above it are
   * changed. A change that finds a node by a primary key the node no longer
   * has finds nothing at that path.
   */
  forwardAbove(nodePath: NodePath, start = 0): NodePath {
    return this.forwardFrom(nodePath, start, nodePath.length - 1);
  }

  // `levels`: how many of the nodes on the path, from the top, can be renamed
  private forwardFrom(
    nodePath: NodePath,
    start: number,
    levels: number,
  ): NodePath {
    let index = start;
    while (index < this.from.length) {
      // the first update from `index` on of a node on the path
      let next = -1;
      for (let i = 0; i < levels; i++) {
        const indexes = this.byFromKey.get(nodePath[i]);
        if (!indexes) {
          continue;
        }
        for (let k = 0; k < indexes.length; k++) {
          const candidate = indexes[k];
          if (candidate < index) {
            continue;
          }
          if (next !== -1 && candidate >= next) {
            break;
          }
          const from = this.from[candidate];
          if (from.length === i + 1 && isPrefix(from, nodePath)) {
            next = candidate;
            break;
          }
        }
      }
      if (next === -1) {
        break;
      }
      nodePath = [...this.to[next], ...nodePath.slice(this.from[next].length)];
      index = next + 1;
    }
    return nodePath;
  }

  /**
   * The path a node had before the updates, from the path it has now.
   */
  backward(nodePath: NodePath): NodePath {
    let index = this.to.length;
    while (index > 0) {
      // the last update before `index` that gave the node, or a node above
      // it, the path it has
      let next = -1;
      for (let i = 0, len = nodePath.length; i < len; i++) {
        const indexes = this.byToKey.get(nodePath[i]);
        if (!indexes) {
          continue;
        }
        for (let k = indexes.length - 1; k >= 0; k--) {
          const candidate = indexes[k];
          if (candidate >= index) {
            continue;
          }
          if (candidate <= next) {
            break;
          }
          const to = this.to[candidate];
          if (to.length === i + 1 && isPrefix(to, nodePath)) {
            next = candidate;
            break;
          }
        }
      }
      if (next === -1) {
        break;
      }
      nodePath = [...this.from[next], ...nodePath.slice(this.to[next].length)];
      index = next;
    }
    return nodePath;
  }
}

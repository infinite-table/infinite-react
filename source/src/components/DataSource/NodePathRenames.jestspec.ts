import { NodePathRenames } from './NodePathRenames';

describe('NodePathRenames', () => {
  test('a node and the nodes under it get the new path', () => {
    const renames = new NodePathRenames();
    renames.add([3], [33]);

    expect(renames.forward([3])).toEqual([33]);
    expect(renames.forward([3, 30, 300])).toEqual([33, 30, 300]);
    // not under it
    expect(renames.forward([4, 3])).toEqual([4, 3]);
    expect(renames.forward([33])).toEqual([33]);

    expect(renames.backward([33, 30])).toEqual([3, 30]);
    expect(renames.backward([3])).toEqual([3]);
  });

  test('renames are applied in the order they were made', () => {
    const renames = new NodePathRenames();
    renames.add([3], [33]);
    renames.add([33, 30], [33, 31]);
    renames.add([33], [333]);
    // a child of another node 3, added after the first one was renamed: the
    // children of the first one are not renamed by it
    renames.add([3, 31], [3, 32]);

    expect(renames.forward([3, 30, 300])).toEqual([333, 31, 300]);
    expect(renames.forward([3, 31])).toEqual([333, 31]);
    expect(renames.backward([333, 31, 300])).toEqual([3, 30, 300]);
    expect(renames.backward([3, 32])).toEqual([3, 31]);
    expect(renames.forward([3, 31, 1])).toEqual([333, 31, 1]);
  });

  test('forwardAbove changes only the nodes above, from the renames given', () => {
    const renames = new NodePathRenames();
    renames.add([2], [22]);
    renames.add([22, 20], [22, 21]);

    expect(renames.forwardAbove([2, 20])).toEqual([22, 20]);
    expect(renames.forwardAbove([2, 20, 200])).toEqual([22, 21, 200]);
    // the path after the first rename: only the second applies
    expect(renames.forwardAbove([22, 20, 200], 1)).toEqual([22, 21, 200]);
    expect(renames.forwardAbove([2, 20, 200], 2)).toEqual([2, 20, 200]);
  });

  test('a node renamed back gets its first path again', () => {
    const renames = new NodePathRenames();
    renames.add([1, 10], [1, 11]);
    renames.add([1, 11], [1, 10]);

    expect(renames.forward([1, 10, 100])).toEqual([1, 10, 100]);
    expect(renames.backward([1, 10, 100])).toEqual([1, 10, 100]);
    expect(renames.backward([1, 11])).toEqual([1, 10]);
    expect(renames.size).toBe(2);
  });
});

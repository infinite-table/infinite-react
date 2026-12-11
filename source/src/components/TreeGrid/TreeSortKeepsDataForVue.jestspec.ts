/**
 * @jest-environment jsdom
 *
 * The local sort of a tree sorts the rows, not the data (Vue): the nodes, the
 * children arrays and their order stay as they were given, so frozen data
 * can be sorted, and the DataSource API works on the data order.
 *
 * React: treeSortKeepsData.jestspec.tsx.
 */
import { createApp, defineComponent, h, nextTick, shallowRef } from 'vue';
import type { App } from 'vue';

import type {
  DataSourceApi,
  DataSourceSingleSortInfo,
} from '../DataSource/types';
import type { InfiniteTablePropColumns } from '../InfiniteTable/types';
import { TreeDataSource, TreeGrid } from './TreeGridForVue.vue';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

type FileNode = {
  id: string;
  kind: 'folder' | 'file';
  size: number;
  children?: FileNode[];
};

const file = (id: string, size: number): FileNode => ({
  id,
  kind: 'file',
  size,
});
const folder = (id: string, size: number, children: FileNode[]): FileNode => ({
  id,
  kind: 'folder',
  size,
  children,
});

// every level is in a different order than any of the sorts below
const makeTree = (): FileNode[] => [
  folder('docs', 50, [
    folder('work', 30, [
      file('report', 20),
      file('budget', 5),
      file('slides', 40),
    ]),
    file('resume', 3),
    folder('taxes', 70, [file('tax2024', 9), file('tax2023', 1)]),
  ]),
  file('notes', 2),
  folder('pics', 10, [file('beach', 8), file('city', 6), file('lake', 7)]),
];

const DATA_ORDER = [
  'docs',
  'work',
  'report',
  'budget',
  'slides',
  'resume',
  'taxes',
  'tax2024',
  'tax2023',
  'notes',
  'pics',
  'beach',
  'city',
  'lake',
];

const BY_SIZE: DataSourceSingleSortInfo<FileNode>[] = [
  { field: 'size', dir: 1, type: 'number' },
];
const BY_SIZE_ASC = [
  'notes',
  'pics',
  'city',
  'lake',
  'beach',
  'docs',
  'resume',
  'work',
  'budget',
  'report',
  'slides',
  'taxes',
  'tax2023',
  'tax2024',
];

const BY_SIZE_DESC_SORT: DataSourceSingleSortInfo<FileNode>[] = [
  { field: 'size', dir: -1, type: 'number' },
];
const BY_SIZE_DESC = [
  'docs',
  'taxes',
  'tax2024',
  'tax2023',
  'work',
  'slides',
  'report',
  'budget',
  'resume',
  'pics',
  'beach',
  'lake',
  'city',
  'notes',
];

// files before folders, then the biggest first
const BY_KIND_AND_SIZE: DataSourceSingleSortInfo<FileNode>[] = [
  { field: 'kind', dir: 1, type: 'string' },
  { field: 'size', dir: -1, type: 'number' },
];
const BY_KIND_AND_SIZE_ORDER = [
  'notes',
  'docs',
  'resume',
  'taxes',
  'tax2024',
  'tax2023',
  'work',
  'slides',
  'report',
  'budget',
  'pics',
  'beach',
  'lake',
  'city',
];

function deepFreeze<T>(nodes: T[]): T[] {
  nodes.forEach((node: any) => {
    if (Array.isArray(node.children)) {
      deepFreeze(node.children);
    }
    Object.freeze(node);
  });
  return Object.freeze(nodes) as T[];
}

/**
 * The ids of every level of the tree, by parent id ('' for the top level).
 */
function levels(nodes: readonly FileNode[], parentId = '') {
  const result: Record<string, string[]> = {
    [parentId]: nodes.map((node) => node.id),
  };
  nodes.forEach((node) => {
    if (node.children) {
      Object.assign(result, levels(node.children, node.id));
    }
  });
  return result;
}

/**
 * The children array of every parent node, by parent id.
 */
function childrenArrays(nodes: readonly FileNode[]) {
  const result = new Map<string, FileNode[]>();
  const visit = (nodes: readonly FileNode[]) =>
    nodes.forEach((node) => {
      if (node.children) {
        result.set(node.id, node.children);
        visit(node.children);
      }
    });
  visit(nodes);
  return result;
}

async function flush(ms = 30) {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
}

// the same object on every render
const COLUMNS: InfiniteTablePropColumns<FileNode> = {
  id: { field: 'id', renderTreeIcon: true },
  kind: { field: 'kind' },
  size: { field: 'size', type: 'number' },
};

let app: App | null = null;
let container: HTMLElement | undefined;
let errors: unknown[];
let warnings: unknown[];

beforeEach(() => {
  errors = [];
  warnings = [];
  jest.spyOn(console, 'error').mockImplementation((...args) => {
    errors.push(args[0]);
  });
  jest.spyOn(console, 'warn').mockImplementation((...args) => {
    warnings.push(args[0]);
  });
});

afterEach(async () => {
  app?.unmount();
  app = null;
  container?.remove();
  container = undefined;
  await flush(10);
  jest.restoreAllMocks();
  // no development warning in any test
  expect(warnings).toEqual([]);
});

async function mountTree(
  initialData: FileNode[],
  props: {
    defaultSortInfo?: DataSourceSingleSortInfo<FileNode>[];
    onTreeDataMutations?: (params: { dataArray: FileNode[] }) => void;
  } = {},
) {
  let api: DataSourceApi<FileNode> | undefined;
  const data = shallowRef(initialData);

  container = document.body.appendChild(document.createElement('div'));

  const Root = defineComponent({
    setup() {
      return () =>
        h(
          TreeDataSource,
          {
            primaryKey: 'id',
            nodesKey: 'children',
            data: data.value,
            defaultSortInfo: props.defaultSortInfo,
            onTreeDataMutations: props.onTreeDataMutations,
            onReady: (dataSourceApi: DataSourceApi<FileNode>) => {
              api = dataSourceApi;
            },
          } as any,
          {
            default: () => h(TreeGrid, { columns: COLUMNS } as any),
          },
        );
    },
  });

  app = createApp(Root);
  app.config.errorHandler = (error) => {
    errors.push(error);
  };
  app.mount(container);
  await flush();

  const getApi = () => {
    if (!api) {
      throw new Error('the DataSource is not ready');
    }
    return api;
  };

  return {
    api: getApi,
    setData: async (newData: FileNode[]) => {
      data.value = newData;
      await flush();
    },
    rowIds: () =>
      getApi()
        .getRowInfoArray()
        .map((rowInfo) => rowInfo.id),
    // waits for the batch of the API calls before it to be committed
    commit: async () => {
      await getApi().flush();
      await flush();
    },
    sort: async (sortInfo: DataSourceSingleSortInfo<FileNode>[] | null) => {
      getApi().setSortInfo(sortInfo);
      await flush();
    },
  };
}

describe('Vue TreeDataSource: a local sort does not change the data', () => {
  test('deep-frozen tree data with a sort renders sorted rows, and sorts again', async () => {
    const data = deepFreeze(makeTree());
    const { rowIds, sort } = await mountTree(data, {
      defaultSortInfo: BY_SIZE,
    });

    expect(rowIds()).toEqual(BY_SIZE_ASC);

    await sort(BY_SIZE_DESC_SORT);
    expect(rowIds()).toEqual(BY_SIZE_DESC);

    await sort(BY_KIND_AND_SIZE);
    expect(rowIds()).toEqual(BY_KIND_AND_SIZE_ORDER);

    await sort(null);
    expect(rowIds()).toEqual(DATA_ORDER);

    expect(errors).toEqual([]);
  });

  test('frozen tree data without a sort can be sorted later', async () => {
    const data = deepFreeze(makeTree());
    const { rowIds, sort } = await mountTree(data);

    expect(rowIds()).toEqual(DATA_ORDER);

    await sort(BY_SIZE);
    expect(rowIds()).toEqual(BY_SIZE_ASC);
    expect(errors).toEqual([]);
  });

  test('the children arrays keep their order and identity: ascending, descending, multi-level, a sort change', async () => {
    const data = makeTree();
    const dataLevels = levels(data);
    const arrays = childrenArrays(data);

    const expectDataUnchanged = () => {
      expect(levels(data)).toEqual(dataLevels);
      const now = childrenArrays(data);
      arrays.forEach((children, id) => {
        expect(now.get(id)).toBe(children);
      });
    };

    const { rowIds, sort } = await mountTree(data, {
      defaultSortInfo: BY_SIZE,
    });
    expect(rowIds()).toEqual(BY_SIZE_ASC);
    expectDataUnchanged();

    await sort(BY_SIZE_DESC_SORT);
    expect(rowIds()).toEqual(BY_SIZE_DESC);
    expectDataUnchanged();

    await sort(BY_KIND_AND_SIZE);
    expect(rowIds()).toEqual(BY_KIND_AND_SIZE_ORDER);
    expectDataUnchanged();

    // the rows go back to the order of the data
    await sort(null);
    expect(rowIds()).toEqual(DATA_ORDER);
    expectDataUnchanged();
  });

  test('getOriginalDataArray returns the data as it was given', async () => {
    const data = makeTree();
    const dataLevels = levels(data);
    const { api, sort } = await mountTree(data, {
      defaultSortInfo: BY_SIZE,
    });

    expect(api().getOriginalDataArray()).toBe(data);
    expect(levels(api().getOriginalDataArray())).toEqual(dataLevels);

    await sort(BY_SIZE_DESC_SORT);
    expect(levels(api().getOriginalDataArray())).toEqual(dataLevels);
  });

  test('parent rows keep the objects of the data', async () => {
    const data = makeTree();
    const docs = data[0];
    const work = docs.children![0];
    const { api } = await mountTree(data, { defaultSortInfo: BY_SIZE });

    expect(api().getRowInfoByPrimaryKey('docs')!.data).toBe(docs);
    expect(api().getRowInfoByPrimaryKey('work')!.data).toBe(work);
    expect(api().getDataByPrimaryKey('docs')).toBe(docs);
    expect(api().getDataByNodePath(['docs', 'work'])).toBe(work);
  });

  test('updateChildrenByNodePath functions get the children in the data order', async () => {
    const data = makeTree();
    const { api, rowIds, commit } = await mountTree(data, {
      defaultSortInfo: BY_SIZE,
    });
    expect(rowIds()).toEqual(BY_SIZE_ASC);

    const seen: Record<string, string[]> = {};
    api().updateChildrenByNodePath(
      (children) => {
        seen.docs = children!.map((child) => child.id);
        return children;
      },
      ['docs'],
    );
    api().updateChildrenByNodePath(
      (children) => {
        seen.work = children!.map((child) => child.id);
        return children;
      },
      ['docs', 'work'],
    );
    await commit();

    expect(seen).toEqual({
      docs: ['work', 'resume', 'taxes'],
      work: ['report', 'budget', 'slides'],
    });
    expect(rowIds()).toEqual(BY_SIZE_ASC);
    expect(errors).toEqual([]);
  });

  test('a data update re-sorts the rows and keeps the data order', async () => {
    const data = deepFreeze(makeTree());
    const dataLevels = levels(data);
    const mutationLevels: Record<string, string[]>[] = [];
    const { api, rowIds, commit, setData } = await mountTree(data, {
      defaultSortInfo: BY_SIZE,
      onTreeDataMutations: ({ dataArray }) => {
        mutationLevels.push(levels(dataArray));
      },
    });

    // budget is now the biggest file of work
    api().updateDataByNodePath({ size: 100 }, ['docs', 'work', 'budget']);
    await commit();

    expect(rowIds()).toEqual([
      'notes',
      'pics',
      'city',
      'lake',
      'beach',
      'docs',
      'resume',
      'work',
      'report',
      'slides',
      'budget',
      'taxes',
      'tax2023',
      'tax2024',
    ]);
    expect(levels(api().getOriginalDataArray())).toEqual(dataLevels);
    expect(api().getDataByPrimaryKey('budget')!.size).toBe(100);
    // onTreeDataMutations gets the data in the data order too
    expect(mutationLevels).toEqual([dataLevels]);

    // what a cell edit calls: slides is now the smallest file of work
    api().updateData({ id: 'slides', size: 0 });
    await commit();

    expect(rowIds().slice(7, 11)).toEqual([
      'work',
      'slides',
      'report',
      'budget',
    ]);
    expect(levels(api().getOriginalDataArray())).toEqual(dataLevels);

    // a node inserted after another one goes next to it in the data order
    api().insertData(file('cv', 4), {
      position: 'after',
      nodePath: ['docs', 'work'],
    });
    await commit();

    expect(levels(api().getOriginalDataArray()).docs).toEqual([
      'work',
      'cv',
      'resume',
      'taxes',
    ]);
    expect(rowIds().slice(5, 9)).toEqual(['docs', 'resume', 'cv', 'work']);

    // new data is sorted too, and stays as given
    const newData = deepFreeze(makeTree().slice(1));
    const newLevels = levels(newData);
    await setData(newData);

    expect(rowIds()).toEqual(['notes', 'pics', 'city', 'lake', 'beach']);
    expect(levels(newData)).toEqual(newLevels);
    expect(levels(data)).toEqual(dataLevels);
    expect(errors).toEqual([]);
  });
});

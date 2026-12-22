/**
 * Pinning tests for the DataSource state pipeline:
 * initSetupState + forwardProps + deriveStateFromProps (mapPropsToState) +
 * concludeReducer (sort -> group/tree -> filter -> flatten).
 *
 * These tests drive the REAL DataSource state machinery through the
 * framework-neutral managed-state functions (managedComponentState.ts),
 * with no React involved — pinning the pipeline behavior independently of
 * any framework adapter. They also document the reference-equality
 * memoization contract that every framework adapter must respect
 * (state objects must never be wrapped in reactivity proxies).
 */
import {
  initManagedState,
  managedComponentReducer,
} from '../../hooks/useComponentState/managedComponentState';

import {
  initSetupState,
  forwardProps,
  deriveStateFromProps,
} from './getInitialState';
import { concludeReducer, getIdToIndexMap } from './reducer';
import { RowDisabledState } from '../RowDisabledState';
import { CellSelectionState } from '../CellSelectionState';
import {
  defaultFilterFunction,
  defaultTreeFilterFunction,
} from '../defaultFilterFunction';
import { multisort } from '../../../utils/multisort';

import type { DataSourceProps } from '../types';

type Developer = {
  id: number;
  name: string;
  age: number;
  country: string;
};

const developers: Developer[] = [
  { id: 1, name: 'Bob', age: 30, country: 'USA' },
  { id: 2, name: 'Alice', age: 25, country: 'France' },
  { id: 3, name: 'Carl', age: 40, country: 'USA' },
  { id: 4, name: 'Dana', age: 35, country: 'France' },
];

type TreeNode = {
  id: string;
  name: string;
  children?: TreeNode[];
};

const treeData: TreeNode[] = [
  {
    id: 'root1',
    name: 'Documents',
    children: [
      { id: 'leaf1', name: 'report.doc' },
      { id: 'leaf2', name: 'photo.jpg' },
    ],
  },
  { id: 'root2', name: 'empty.txt' },
];

/**
 * Builds DataSource state exactly like the managed component does, then
 * lets tests dispatch actions through the same reducer path the React
 * adapter (useReducer) uses.
 */
function createDataSourceHarness<T>(initialProps: DataSourceProps<T>) {
  let props: any = initialProps;

  const propsToStateSet = new Set<string>();
  const setupState = initSetupState(props);
  const propsToForward = forwardProps(setupState as any, props);

  let state: any = initManagedState({
    props,
    initialSetupState: setupState,
    propsToForward: propsToForward as any,
    parentState: null,
    mapPropsToState: deriveStateFromProps as any,
    propsToStateSet,
  });

  const dispatch = (action: any) => {
    state = managedComponentReducer(state, action, {
      getProps: () => props,
      getParentState: () => null,
      mapPropsToState: deriveStateFromProps as any,
      concludeReducer: concludeReducer as any,
      propsToStateSet,
    });
    return state;
  };

  return {
    getState: () => state,
    setProps(newProps: Partial<DataSourceProps<T>>) {
      props = { ...props, ...newProps };
    },
    dispatch,
    // mirrors what generated action setters dispatch (actions.xyz = value)
    setStateValue(key: string, value: any) {
      return dispatch({
        payload: {
          updatedProps: null,
          mappedState: { [key]: value },
        },
      });
    },
    setData(dataArray: T[]) {
      return this.setStateValue('originalDataArray', dataArray);
    },
  };
}

describe('DataSource reducer pipeline - flat data', () => {
  test('setting originalDataArray produces rowInfo dataArray with ids, order and counts', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });

    harness.setData(developers);
    const state = harness.getState();

    expect(state.dataArray.length).toBe(4);
    expect(state.dataArray.map((ri: any) => ri.id)).toEqual([1, 2, 3, 4]);
    expect(state.dataArray.map((ri: any) => ri.data)).toEqual(developers);
    expect(state.dataArray[0]).toMatchObject({
      isGroupRow: false,
      indexInAll: 0,
      selfLoaded: true,
    });
    expect(state.unfilteredCount).toBe(4);
    expect(state.filteredCount).toBe(4);
  });

  test('uncontrolled defaultSortInfo -> sortMode local -> dataArray is sorted locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultSortInfo: { field: 'age', dir: 1 },
    });

    expect(harness.getState().sortMode).toBe('local');

    harness.setData(developers);
    const state = harness.getState();

    expect(state.dataArray.map((ri: any) => ri.data.age)).toEqual([
      25, 30, 35, 40,
    ]);
    // the original data array is NOT mutated by sorting
    expect(developers.map((d) => d.age)).toEqual([30, 25, 40, 35]);
  });

  test('controlled sortInfo -> sortMode local -> dataArray is sorted locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      sortInfo: { field: 'age', dir: 1 },
    });

    expect(harness.getState().sortMode).toBe('local');
    expect(harness.getState().controlledSort).toBe(true);
    expect(harness.getState().shouldReloadData.sortInfo).toBe(false);

    harness.setData(developers);
    const state = harness.getState();

    expect(state.dataArray.map((ri: any) => ri.data.age)).toEqual([
      25, 30, 35, 40,
    ]);
  });

  test('controlled sortInfo + shouldReloadData.sortInfo -> sortMode remote -> NO local sorting', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      sortInfo: { field: 'age', dir: 1 },
      shouldReloadData: { sortInfo: true },
    });

    expect(harness.getState().sortMode).toBe('remote');

    harness.setData(developers);

    // data stays in the original order - the server is expected to sort
    expect(harness.getState().dataArray.map((ri: any) => ri.data.age)).toEqual([
      30, 25, 40, 35,
    ]);
  });

  test('controlled filterValue + shouldReloadData.filterValue -> the owner filters, rows are kept as passed', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      filterValue: [
        {
          field: 'country',
          filter: { type: 'string', operator: 'includes', value: 'usa' },
        },
      ],
      shouldReloadData: { filterValue: true },
    });

    expect(harness.getState().filterMode).toBe('remote');

    harness.setData(developers);
    const state = harness.getState();

    expect(state.dataArray.map((ri: any) => ri.data.name)).toEqual([
      'Bob',
      'Alice',
      'Carl',
      'Dana',
    ]);
  });

  test('sortInfo change re-sorts; descending', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultSortInfo: { field: 'age', dir: 1 },
    });
    harness.setData(developers);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: -1 }]);

    expect(harness.getState().dataArray.map((ri: any) => ri.data.age)).toEqual([
      40, 35, 30, 25,
    ]);
  });

  test('local filtering via filterValue with default string filter type', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: [],
    });
    expect(harness.getState().filterMode).toBe('local');

    harness.setData(developers);
    harness.setStateValue('filterValue', [
      {
        field: 'country',
        filter: { type: 'string', operator: 'includes', value: 'usa' },
      },
    ]);

    const state = harness.getState();
    expect(state.dataArray.map((ri: any) => ri.data.name)).toEqual([
      'Bob',
      'Carl',
    ]);
    expect(state.unfilteredCount).toBe(4);
    expect(state.filteredCount).toBe(2);
  });

  test('empty filter values (per filterType.emptyValues) are discarded', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: [],
    });
    harness.setData(developers);
    harness.setStateValue('filterValue', [
      {
        field: 'country',
        filter: { type: 'string', operator: 'includes', value: '' },
      },
    ]);

    expect(harness.getState().filteredCount).toBe(4);
  });

  test('filterFunction filters locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      filterFunction: ({ data }) => data.age > 30,
    });
    expect(harness.getState().filterMode).toBe('local');

    harness.setData(developers);
    expect(harness.getState().dataArray.map((ri: any) => ri.data.name)).toEqual(
      ['Carl', 'Dana'],
    );
  });

  test('groupBy generates group rows followed by their (expanded) leaf rows', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      groupBy: [{ field: 'country' }],
    });

    harness.setData(developers);
    const state = harness.getState();

    const shape = state.dataArray.map((ri: any) =>
      ri.isGroupRow ? `group:${ri.groupKeys.join('/')}` : `leaf:${ri.id}`,
    );
    expect(shape).toEqual([
      'group:USA',
      'leaf:1',
      'leaf:3',
      'group:France',
      'leaf:2',
      'leaf:4',
    ]);

    const groupRow = state.dataArray[0];
    expect(groupRow).toMatchObject({
      isGroupRow: true,
      groupCount: 2,
    });
  });

  test('sorting + grouping compose: leaf rows are sorted within groups', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      groupBy: [{ field: 'country' }],
      defaultSortInfo: { field: 'age', dir: -1 },
    });

    harness.setData(developers);
    const state = harness.getState();

    const shape = state.dataArray.map((ri: any) =>
      ri.isGroupRow ? `group:${ri.groupKeys.join('/')}` : `leaf:${ri.id}`,
    );
    // age desc: Carl(40, USA), Dana(35, France), Bob(30, USA), Alice(25, France)
    expect(shape).toEqual([
      'group:USA',
      'leaf:3',
      'leaf:1',
      'group:France',
      'leaf:4',
      'leaf:2',
    ]);
  });

  test('sortInfo { id: group-by, dir } resolves fields from groupBy', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      groupBy: [{ field: 'country' }],
      defaultSortInfo: { id: 'group-by', dir: 1 },
    });

    harness.setData(developers);
    const state = harness.getState();

    const shape = state.dataArray.map((ri: any) =>
      ri.isGroupRow ? `group:${ri.groupKeys.join('/')}` : `leaf:${ri.id}`,
    );
    expect(shape).toEqual([
      'group:France',
      'leaf:2',
      'leaf:4',
      'group:USA',
      'leaf:1',
      'leaf:3',
    ]);
  });

  test('pivot column sort orders sibling groups by the aggregated pivot cell', () => {
    type Framework = {
      id: number;
      language: string;
      license: string;
      has_wiki: boolean;
      stargazers_count: number;
    };

    const frameworks: Framework[] = [
      {
        id: 1,
        language: 'JavaScript',
        license: 'MIT',
        has_wiki: true,
        stargazers_count: 100,
      },
      {
        id: 2,
        language: 'JavaScript',
        license: 'MIT',
        has_wiki: false,
        stargazers_count: 50,
      },
      {
        id: 3,
        language: 'JavaScript',
        license: 'BSD',
        has_wiki: true,
        stargazers_count: 10,
      },
      {
        id: 4,
        language: 'JavaScript',
        license: 'BSD',
        has_wiki: false,
        stargazers_count: 1000,
      },
      {
        id: 5,
        language: 'TypeScript',
        license: 'MIT',
        has_wiki: true,
        stargazers_count: 200,
      },
      {
        id: 6,
        language: 'TypeScript',
        license: 'MIT',
        has_wiki: false,
        stargazers_count: 1,
      },
    ];

    const harness = createDataSourceHarness<Framework>({
      primaryKey: 'id',
      data: frameworks,
      groupBy: [{ field: 'language' }, { field: 'license' }],
      pivotBy: [{ field: 'has_wiki' }],
      aggregationReducers: {
        stargazers_count: {
          field: 'stargazers_count',
          initialValue: 0,
          reducer: (acc, value) => acc + value,
        },
      },
      defaultSortInfo: {
        id: 'stargazers_count:true',
        dir: 1,
        type: 'number',
      },
    });

    harness.setData(frameworks);
    let state = harness.getState();

    const shape = (s: any) =>
      s.dataArray
        .filter((ri: any) => ri.isGroupRow)
        .map((ri: any) => ri.groupKeys.join('/'));

    expect(shape(state)).toEqual([
      'JavaScript',
      'JavaScript/BSD',
      'JavaScript/MIT',
      'TypeScript',
      'TypeScript/MIT',
    ]);

    const pivotColumnIds = Object.keys(state.pivotColumns || {});
    expect(pivotColumnIds.indexOf('stargazers_count:true')).toBeLessThan(
      pivotColumnIds.indexOf('stargazers_count:false'),
    );

    harness.setStateValue('sortInfo', [
      { id: 'stargazers_count:true', dir: -1, type: 'number' },
    ]);
    state = harness.getState();

    expect(shape(state)).toEqual([
      'TypeScript',
      'TypeScript/MIT',
      'JavaScript',
      'JavaScript/MIT',
      'JavaScript/BSD',
    ]);

    const pivotColumnIdsDesc = Object.keys(state.pivotColumns || {});
    expect(pivotColumnIdsDesc.indexOf('stargazers_count:true')).toBeLessThan(
      pivotColumnIdsDesc.indexOf('stargazers_count:false'),
    );
  });
});

describe('DataSource reducer pipeline - memoization contract', () => {
  test('unrelated state updates do NOT re-run sorting (lastSortDataArray reference reused)', () => {
    const sortFunction = jest.fn((_sortInfo: any, arr: Developer[]) =>
      [...arr].sort((a, b) => a.age - b.age),
    );

    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultSortInfo: { field: 'age', dir: 1 },
      sortFunction,
    });

    harness.setData(developers);
    expect(sortFunction).toHaveBeenCalledTimes(1);

    const sortedArrayRef = harness.getState().lastSortDataArray;

    // unrelated update - loading flag - must not re-run the sort
    harness.setStateValue('loading', true);

    expect(sortFunction).toHaveBeenCalledTimes(1);
    expect(harness.getState().lastSortDataArray).toBe(sortedArrayRef);
  });

  test('replacing originalDataArray with a NEW reference re-runs the pipeline (identity-based dep tracking)', () => {
    const sortFunction = jest.fn((_sortInfo: any, arr: Developer[]) =>
      [...arr].sort((a, b) => a.age - b.age),
    );

    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultSortInfo: { field: 'age', dir: 1 },
      sortFunction,
    });

    harness.setData(developers);
    expect(sortFunction).toHaveBeenCalledTimes(1);

    // same contents, new array reference -> deps changed -> re-sort
    harness.setData([...developers]);
    expect(sortFunction).toHaveBeenCalledTimes(2);
  });

  test('rowInfo dataArray identity is stable across unrelated updates', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });

    harness.setData(developers);
    const dataArrayRef = harness.getState().dataArray;

    harness.setStateValue('loading', true);

    expect(harness.getState().dataArray).toBe(dataArrayRef);
  });
});

describe('DataSource reducer pipeline - a sort that only changes direction', () => {
  // many people with the same age, so there are rows that compare as equal
  const people: Developer[] = Array.from({ length: 60 }, (_, index) => ({
    id: index + 1,
    name: `Name ${(index * 7) % 60}`,
    age: 20 + ((index * 13) % 9),
    country: index % 2 ? 'USA' : 'France',
  }));

  const byAge = jest.fn((a: number, b: number) => a - b);
  const sortTypes = { counted: byAge };

  const sortedIds = (state: any) => state.dataArray.map((ri: any) => ri.id);

  // what sorting from scratch gives
  const idsWhenSorted = (
    data: Developer[],
    dir: 1 | -1,
    props?: Partial<DataSourceProps<Developer>>,
  ) => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data,
      sortTypes,
      defaultSortInfo: { field: 'age', type: 'counted', dir },
      ...props,
    });
    harness.setData(data);
    return sortedIds(harness.getState());
  };

  const createSortedHarness = (props?: Partial<DataSourceProps<Developer>>) => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: people,
      sortTypes,
      defaultSortInfo: { field: 'age', type: 'counted', dir: 1 },
      ...props,
    });
    harness.setData(people);
    return harness;
  };

  const sortByAge = (harness: any, dir: 1 | -1) => {
    harness.setStateValue('sortInfo', [{ field: 'age', type: 'counted', dir }]);
  };

  test('reuses the order of the last sort, with one comparison per row', () => {
    const descending = idsWhenSorted(people, -1);
    const ascending = idsWhenSorted(people, 1);
    const harness = createSortedHarness();

    expect(sortedIds(harness.getState())).toEqual(ascending);

    byAge.mockClear();
    sortByAge(harness, -1);

    expect(byAge).toHaveBeenCalledTimes(people.length - 1);
    expect(sortedIds(harness.getState())).toEqual(descending);

    byAge.mockClear();
    sortByAge(harness, 1);

    expect(byAge).toHaveBeenCalledTimes(people.length - 1);
    expect(sortedIds(harness.getState())).toEqual(ascending);
  });

  test('reuses the order after the sort was removed and added back', () => {
    const harness = createSortedHarness();

    harness.setStateValue('sortInfo', []);
    expect(sortedIds(harness.getState())).toEqual(people.map((p) => p.id));

    byAge.mockClear();
    sortByAge(harness, -1);

    expect(byAge).toHaveBeenCalledTimes(people.length - 1);
    expect(sortedIds(harness.getState())).toEqual(idsWhenSorted(people, -1));
  });

  test('sorts again when the rows changed while there was no sort', () => {
    const harness = createSortedHarness();
    const otherPeople = people
      .slice(10)
      .map((person) => ({ ...person, age: 60 - person.age }));

    harness.setStateValue('sortInfo', []);
    harness.setData(otherPeople);
    sortByAge(harness, -1);

    expect(sortedIds(harness.getState())).toEqual(
      idsWhenSorted(otherPeople, -1),
    );
  });

  test('sorts again when the data array was changed in place (with a new refetchKey) while there was no sort', () => {
    const rows = [...people];
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: rows,
      sortTypes,
      defaultSortInfo: { field: 'age', type: 'counted', dir: 1 },
    });
    harness.setData(rows);

    harness.setStateValue('sortInfo', []);
    rows.push({ id: 1000, name: 'New', age: 24, country: 'USA' });
    harness.setStateValue('refetchKey', 'changed');
    sortByAge(harness, -1);

    expect(sortedIds(harness.getState())).toEqual(idsWhenSorted(rows, -1));
  });

  test('sorts the new rows when the rows and the direction change together', () => {
    const harness = createSortedHarness();
    const otherPeople = people
      .slice(10)
      .map((person) => ({ ...person, age: 60 - person.age }));

    harness.dispatch({
      payload: {
        updatedProps: null,
        mappedState: {
          originalDataArray: otherPeople,
          sortInfo: [{ field: 'age', type: 'counted', dir: -1 }],
        },
      },
    });

    expect(sortedIds(harness.getState())).toEqual(
      idsWhenSorted(otherPeople, -1),
    );
  });

  test('reuses the order of the filtered rows, and sorts again when the filter changes', () => {
    const olderThan25 = ({ data }: { data: Developer }) => data.age > 25;
    const fromUSA = ({ data }: { data: Developer }) => data.country === 'USA';

    const harness = createSortedHarness({ filterFunction: olderThan25 });
    const filteredCount = people.filter((p) => p.age > 25).length;

    byAge.mockClear();
    sortByAge(harness, -1);

    expect(byAge).toHaveBeenCalledTimes(filteredCount - 1);
    expect(sortedIds(harness.getState())).toEqual(
      idsWhenSorted(people, -1, { filterFunction: olderThan25 }),
    );

    harness.dispatch({
      payload: {
        updatedProps: null,
        mappedState: {
          filterFunction: fromUSA,
          sortInfo: [{ field: 'age', type: 'counted', dir: 1 }],
        },
      },
    });

    expect(sortedIds(harness.getState())).toEqual(
      idsWhenSorted(people, 1, { filterFunction: fromUSA }),
    );
  });

  test('sorts again when the sort types change', () => {
    const harness = createSortedHarness();
    const byAgeModulo = (a: number, b: number) => (a % 5) - (b % 5);

    harness.dispatch({
      payload: {
        updatedProps: null,
        mappedState: {
          sortTypes: { counted: byAgeModulo },
          sortInfo: [{ field: 'age', type: 'counted', dir: -1 }],
        },
      },
    });

    expect(sortedIds(harness.getState())).toEqual(
      idsWhenSorted(people, -1, { sortTypes: { counted: byAgeModulo } }),
    );
  });

  test('reuses the order for the sort of a group column whose groupBy has a valueGetter', () => {
    const byCountry = jest.fn((a: string, b: string) => a.localeCompare(b));
    const props: DataSourceProps<Developer> = {
      primaryKey: 'id',
      data: people,
      sortTypes: { counted: byCountry },
      groupBy: [
        { field: 'country', valueGetter: ({ data }) => data.country[0] },
      ],
      defaultSortInfo: { id: 'group-by', type: 'counted', dir: 1 },
    };
    const leafIds = (state: any) =>
      state.dataArray
        .filter((ri: any) => !ri.isGroupRow)
        .map((ri: any) => ri.id);

    const harness = createDataSourceHarness<Developer>(props);
    harness.setData(people);

    byCountry.mockClear();
    harness.setStateValue('sortInfo', [
      { id: 'group-by', type: 'counted', dir: -1 },
    ]);

    expect(byCountry).toHaveBeenCalledTimes(people.length - 1);

    const sortedFromScratch = createDataSourceHarness<Developer>({
      ...props,
      defaultSortInfo: { id: 'group-by', type: 'counted', dir: -1 },
    });
    sortedFromScratch.setData(people);

    expect(leafIds(harness.getState())).toEqual(
      leafIds(sortedFromScratch.getState()),
    );
  });

  test('a custom sortFunction is always called', () => {
    const sortFunction = jest.fn((sortInfo: any, arr: Developer[]) =>
      [...arr].sort((a, b) => sortInfo[0].dir * (a.age - b.age)),
    );
    const harness = createSortedHarness({ sortFunction });

    expect(sortFunction).toHaveBeenCalledTimes(1);

    sortByAge(harness, -1);

    expect(sortFunction).toHaveBeenCalledTimes(2);
    expect(sortedIds(harness.getState())).toEqual(idsWhenSorted(people, -1));
  });
});

describe('DataSource reducer pipeline - a tree sort that only changes direction', () => {
  type SizedNode = {
    id: string;
    size: number;
    children?: SizedNode[];
  };

  // 3 levels, few distinct sizes, so there are nodes that compare as equal
  const makeTree = (sizeOffset = 0): SizedNode[] => {
    const level = (prefix: string, count: number, depth: number) =>
      Array.from({ length: count }, (_, i): SizedNode => {
        const id = `${prefix}${i}`;
        return {
          id,
          size: ((i + sizeOffset) * 7) % 4,
          children: depth ? level(`${id}.`, count - 1, depth - 1) : undefined,
        };
      });
    return level('n', 6, 2);
  };

  const deepFreeze = (nodes: SizedNode[]): SizedNode[] => {
    nodes.forEach((node) => {
      if (node.children) {
        deepFreeze(node.children);
      }
      Object.freeze(node);
    });
    return Object.freeze(nodes) as SizedNode[];
  };

  // the comparisons flipping the order needs: one per node and the next one
  // on its level
  const neighbourCount = (nodes: SizedNode[]): number =>
    Math.max(nodes.length - 1, 0) +
    nodes.reduce(
      (sum, node) => sum + (node.children ? neighbourCount(node.children) : 0),
      0,
    );

  const bySize = jest.fn((a: number, b: number) => a - b);
  const sortTypes = { counted: bySize };

  const rowIds = (state: any) => state.dataArray.map((ri: any) => ri.id);

  const createTreeHarness = (
    data: SizedNode[],
    dir?: 1 | -1,
    props?: Partial<DataSourceProps<SizedNode>>,
  ) => {
    const harness = createDataSourceHarness<SizedNode>({
      primaryKey: 'id',
      data,
      nodesKey: 'children',
      sortTypes,
      defaultSortInfo: dir
        ? { field: 'size', type: 'counted', dir }
        : undefined,
      ...props,
    } as any);
    harness.setData(data);
    return harness;
  };

  // what sorting from scratch gives
  const idsWhenSorted = (
    data: SizedNode[],
    dir: 1 | -1,
    props?: Partial<DataSourceProps<SizedNode>>,
  ) => rowIds(createTreeHarness(data, dir, props).getState());

  const sortBySize = (harness: any, dir: 1 | -1) => {
    harness.setStateValue('sortInfo', [
      { field: 'size', type: 'counted', dir },
    ]);
  };

  test('reuses the order of every level of the last sort, and changes nothing in the data', () => {
    const data = deepFreeze(makeTree());
    const before = JSON.stringify(data);
    const ascending = idsWhenSorted(data, 1);
    const descending = idsWhenSorted(data, -1);
    expect(descending).not.toEqual(ascending);

    const harness = createTreeHarness(data, 1);
    expect(rowIds(harness.getState())).toEqual(ascending);

    bySize.mockClear();
    sortBySize(harness, -1);
    expect(bySize).toHaveBeenCalledTimes(neighbourCount(data));
    expect(rowIds(harness.getState())).toEqual(descending);

    bySize.mockClear();
    sortBySize(harness, 1);
    expect(bySize).toHaveBeenCalledTimes(neighbourCount(data));
    expect(rowIds(harness.getState())).toEqual(ascending);

    expect(JSON.stringify(data)).toBe(before);
  });

  test('sorts again when the data changed', () => {
    const harness = createTreeHarness(deepFreeze(makeTree()), 1);
    const otherData = deepFreeze(makeTree(1));

    harness.setData(otherData);
    expect(rowIds(harness.getState())).toEqual(idsWhenSorted(otherData, 1));

    sortBySize(harness, -1);
    expect(rowIds(harness.getState())).toEqual(idsWhenSorted(otherData, -1));
  });

  test('sorts again after the sort was removed and added back', () => {
    const data = deepFreeze(makeTree());
    const harness = createTreeHarness(data, 1);

    harness.setStateValue('sortInfo', []);
    sortBySize(harness, -1);
    expect(rowIds(harness.getState())).toEqual(idsWhenSorted(data, -1));
  });

  test('with a treeFilterFunction that copies the parent nodes', () => {
    const data = deepFreeze(makeTree());
    // drops the leaves of size 3, so the parents are copies with fewer children
    const treeFilterFunction = ({ data, filterTreeNode }: any) =>
      data.children ? filterTreeNode(data) : data.size !== 3;
    const props = { treeFilterFunction } as any;

    const harness = createTreeHarness(data, 1, props);
    expect(rowIds(harness.getState())).toEqual(idsWhenSorted(data, 1, props));

    bySize.mockClear();
    sortBySize(harness, -1);
    // the order of the filtered tree is reused
    expect(bySize).toHaveBeenCalledTimes(
      neighbourCount(harness.getState().postFilterDataArray),
    );
    const descending = idsWhenSorted(data, -1, props);
    expect(rowIds(harness.getState())).toEqual(descending);
    expect(descending.length).toBeLessThan(idsWhenSorted(data, -1).length);
  });
});

describe('DataSource reducer pipeline - tree data', () => {
  test('nodesKey flattens tree with parent and leaf nodes (default expanded)', () => {
    const harness = createDataSourceHarness<TreeNode>({
      primaryKey: 'id',
      data: treeData,
      nodesKey: 'children',
    } as any);

    expect(harness.getState().isTree).toBe(true);

    harness.setData(treeData);
    const state = harness.getState();

    const shape = state.dataArray.map((ri: any) =>
      ri.isParentNode
        ? `parent:${ri.id}:${ri.nodePath.join('/')}`
        : `leaf:${ri.id}:${ri.nodePath.join('/')}`,
    );

    expect(shape).toEqual([
      'parent:root1:root1',
      'leaf:leaf1:root1/leaf1',
      'leaf:leaf2:root1/leaf2',
      'leaf:root2:root2',
    ]);

    expect(state.dataArray[0]).toMatchObject({
      isTreeNode: true,
      totalLeafNodesCount: 2,
    });
  });

  test('treeFilterFunction filters leaf nodes and drops empty parents', () => {
    const harness = createDataSourceHarness<TreeNode>({
      primaryKey: 'id',
      data: treeData,
      nodesKey: 'children',
      treeFilterFunction: ({ data, filterTreeNode }: any) => {
        const node = filterTreeNode(data);
        if (!node) {
          return false;
        }
        if (Array.isArray((node as any).children)) {
          return node;
        }
        return (node as any).name.includes('.doc');
      },
    } as any);

    harness.setData(treeData);
    const state = harness.getState();

    const ids = state.dataArray.map((ri: any) => ri.id);
    expect(ids).toEqual(['root1', 'leaf1']);
  });

  test('column filters without a treeFilterFunction are matched against the leaf nodes', () => {
    const harness = createDataSourceHarness<TreeNode>({
      primaryKey: 'id',
      data: treeData,
      nodesKey: 'children',
      defaultFilterValue: [
        {
          field: 'name',
          filter: { type: 'string', operator: 'includes', value: 'photo' },
        },
      ],
    } as any);

    harness.setData(treeData);

    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      'root1',
      'leaf2',
    ]);
    // the input tree is not modified
    expect(treeData[0].children!.length).toBe(2);
  });

  test('column filters on tree data do not match the fields of parent nodes', () => {
    const harness = createDataSourceHarness<TreeNode>({
      primaryKey: 'id',
      data: treeData,
      nodesKey: 'children',
      defaultFilterValue: [
        {
          field: 'name',
          filter: { type: 'string', operator: 'includes', value: 'documents' },
        },
      ],
    } as any);

    harness.setData(treeData);

    expect(harness.getState().dataArray).toEqual([]);
  });

  test('treeFilterFunction gets isLeafNode and can compose defaultTreeFilterFunction', () => {
    const seen: Record<string, boolean> = {};
    const filterFunction = jest.fn(() => true);

    const harness = createDataSourceHarness<TreeNode>({
      primaryKey: 'id',
      data: treeData,
      nodesKey: 'children',
      filterFunction,
      defaultFilterValue: [
        {
          field: 'name',
          filter: { type: 'string', operator: 'includes', value: '.doc' },
        },
      ],
      treeFilterFunction: (param: any) => {
        seen[param.data.id] = param.isLeafNode;
        return defaultTreeFilterFunction(param);
      },
    } as any);

    harness.setData(treeData);

    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      'root1',
      'leaf1',
    ]);
    expect(seen).toEqual({
      root1: false,
      leaf1: true,
      leaf2: true,
      root2: true,
    });
    // with both, only the treeFilterFunction runs on tree data
    expect(filterFunction).not.toHaveBeenCalled();
  });
});

describe('DataSource defaults - what is done locally and what triggers a reload', () => {
  const dataFn = () => Promise.resolve(developers);

  test('a data function without shouldReloadData does everything locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: dataFn,
      sortInfo: { field: 'age', dir: 1 },
      defaultFilterValue: [],
    });

    const state = harness.getState();
    expect(state.shouldReloadData).toEqual({
      sortInfo: false,
      filterValue: false,
      groupBy: false,
      pivotBy: false,
    });
    expect(state.sortMode).toBe('local');
    expect(state.filterMode).toBe('local');
  });

  test('lazyLoad defaults every operation to the server', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: dataFn,
      lazyLoad: { batchSize: 10 },
    });

    const state = harness.getState();
    expect(state.shouldReloadData).toEqual({
      sortInfo: true,
      filterValue: true,
      groupBy: true,
      pivotBy: true,
    });
    expect(state.sortMode).toBe('remote');
    expect(state.filterMode).toBe('remote');
  });

  test('livePagination defaults sorting and filtering to the server, grouping stays local', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: dataFn,
      livePagination: true,
    });

    expect(harness.getState().shouldReloadData).toEqual({
      sortInfo: true,
      filterValue: true,
      groupBy: false,
      pivotBy: false,
    });
  });

  test('an explicit shouldReloadData value wins over the lazyLoad default', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: dataFn,
      lazyLoad: true,
      shouldReloadData: { sortInfo: false },
    });

    expect(harness.getState().shouldReloadData.sortInfo).toBe(false);
    expect(harness.getState().shouldReloadData.filterValue).toBe(true);
  });

  test('sortFunction + shouldReloadData.sortInfo: refetch and sort locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultSortInfo: { field: 'age', dir: -1 },
      sortFunction: multisort,
      shouldReloadData: { sortInfo: true },
    });

    expect(harness.getState().shouldReloadData.sortInfo).toBe(true);
    expect(harness.getState().sortMode).toBe('local');

    harness.setData(developers);
    expect(harness.getState().dataArray.map((ri: any) => ri.data.age)).toEqual([
      40, 35, 30, 25,
    ]);
  });

  test('filterFunction + shouldReloadData.filterValue: refetch and filter locally', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      filterFunction: defaultFilterFunction,
      shouldReloadData: { filterValue: true },
      defaultFilterValue: [],
    });

    expect(harness.getState().shouldReloadData.filterValue).toBe(true);
    expect(harness.getState().filterMode).toBe('local');

    harness.setData(developers);
    harness.setStateValue('filterValue', [
      {
        field: 'country',
        filter: { type: 'string', operator: 'includes', value: 'france' },
      },
    ]);

    expect(harness.getState().dataArray.map((ri: any) => ri.data.name)).toEqual(
      ['Alice', 'Dana'],
    );
  });

  test('under lazyLoad, a filterFunction never runs (rows are placeholders until loaded)', () => {
    const filterFunction = jest.fn(() => true);
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: dataFn,
      lazyLoad: { batchSize: 2 },
      filterFunction,
    });

    expect(harness.getState().filterMode).toBe('remote');

    harness.setData(developers);
    expect(filterFunction).not.toHaveBeenCalled();
    expect(harness.getState().dataArray.length).toBe(4);
  });
});

describe('DataSource filterFunction replaces the built-in column filtering', () => {
  const franceFilter = [
    {
      field: 'country' as const,
      filter: { type: 'string', operator: 'includes', value: 'france' },
    },
  ];

  test('a filterFunction alone ignores the column filters', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: franceFilter,
      filterFunction: ({ data }) => data.age > 30,
    });

    harness.setData(developers);
    expect(harness.getState().dataArray.map((ri: any) => ri.data.name)).toEqual(
      ['Carl', 'Dana'],
    );
  });

  test('composing defaultFilterFunction applies both', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: franceFilter,
      filterFunction: (param) =>
        defaultFilterFunction(param) && param.data.age > 30,
    });

    harness.setData(developers);
    expect(harness.getState().dataArray.map((ri: any) => ri.data.name)).toEqual(
      ['Dana'],
    );
  });

  test('filterFunction={defaultFilterFunction} gives the same rows as the built-in filtering', () => {
    const builtIn = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: franceFilter,
    });
    const viaFunction = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: franceFilter,
      filterFunction: defaultFilterFunction,
    });

    builtIn.setData(developers);
    viaFunction.setData(developers);

    expect(viaFunction.getState().dataArray.map((ri: any) => ri.id)).toEqual(
      builtIn.getState().dataArray.map((ri: any) => ri.id),
    );
    expect(builtIn.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      2, 4,
    ]);
  });

  test('the filter function param carries filterValue and filterTypes', () => {
    const params: any[] = [];
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: franceFilter,
      filterFunction: (param) => {
        params.push(param);
        return true;
      },
    });

    harness.setData(developers);
    expect(params.length).toBe(4);
    expect(params[0].filterValue).toEqual(franceFilter);
    expect(Object.keys(params[0].filterTypes)).toEqual(
      expect.arrayContaining(['string', 'number']),
    );
  });

  test('the column filter operator runs once per row', () => {
    const fn = jest.fn(({ currentValue, filterValue }: any) =>
      String(currentValue).toLowerCase().includes(filterValue),
    );
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      filterTypes: {
        text: {
          defaultOperator: 'has',
          emptyValues: [''],
          operators: [{ name: 'has', fn }],
        },
      },
      defaultFilterValue: [
        {
          field: 'country',
          filter: { type: 'text', operator: 'has', value: 'usa' },
        },
      ],
      filterFunction: defaultFilterFunction,
    });

    harness.setData(developers);
    expect(fn).toHaveBeenCalledTimes(4);
    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      1, 3,
    ]);
  });
});

describe('DataSource reducer pipeline - unsort caching and lazy idToIndexMap', () => {
  test('unsorting flat data reuses the unsorted rowInfo array and skips rebuilding idToIndexMap', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });

    harness.setData(developers);
    const unsortedRowInfos = harness.getState().dataArray;
    expect(unsortedRowInfos.map((ri: any) => ri.id)).toEqual([1, 2, 3, 4]);
    // idToIndexMap is not populated eagerly during load
    expect(harness.getState().idToIndexMap.size).toBe(0);

    // sort ascending, then descending, then unsort
    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      2, 1, 4, 3,
    ]);
    expect(harness.getState().idToIndexMap.size).toBe(0);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: -1 }]);
    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      3, 4, 1, 2,
    ]);
    expect(harness.getState().idToIndexMap.size).toBe(0);

    harness.setStateValue('sortInfo', null);
    expect(harness.getState().dataArray).toBe(unsortedRowInfos);
    expect(harness.getState().idToIndexMap.size).toBe(0);
  });

  test('unsorting filtered flat data reuses the filtered unsorted rowInfo array', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultFilterValue: [
        {
          field: 'country',
          filter: { type: 'string', operator: 'includes', value: 'france' },
        },
      ],
    });

    harness.setData(developers);
    const filteredUnsorted = harness.getState().dataArray;
    expect(filteredUnsorted.map((ri: any) => ri.id)).toEqual([2, 4]);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: -1 }]);
    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      4, 2,
    ]);

    harness.setStateValue('sortInfo', []);
    expect(harness.getState().dataArray).toBe(filteredUnsorted);
  });

  test('unsorting preserves custom rowInfoReducerResults and recomputes when rowInfoReducers change', () => {
    const totalAgeReducer = {
      totalAge: {
        initialValue: 0,
        reducer: (acc: number, rowInfo: any) => acc + rowInfo.data.age,
      },
    };
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      rowInfoReducers: totalAgeReducer,
    });

    harness.setData(developers);
    const unsortedRowInfos = harness.getState().dataArray;
    expect(harness.getState().rowInfoReducerResults).toEqual({ totalAge: 130 });

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue('sortInfo', null);
    expect(harness.getState().dataArray).toBe(unsortedRowInfos);
    expect(harness.getState().rowInfoReducerResults).toEqual({ totalAge: 130 });

    // changing rowInfoReducers while sorted invalidates the cache
    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    const countReducer = {
      count: {
        initialValue: 0,
        reducer: (acc: number) => acc + 1,
      },
    };
    harness.setStateValue('rowInfoReducers', countReducer);
    harness.setStateValue('sortInfo', null);
    expect(harness.getState().dataArray).not.toBe(unsortedRowInfos);
    expect(harness.getState().rowInfoReducerResults).toEqual({ count: 4 });
  });

  test('rowInfoReducers get the group rows and the data rows', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      groupBy: [{ field: 'country' }],
      rowInfoReducers: {
        rows: {
          initialValue: () => [],
          reducer: (acc: any[], rowInfo: any) => [
            ...acc,
            rowInfo.isGroupRow ? rowInfo.value : rowInfo.id,
          ],
          done: (acc: any[]) => acc.join(),
        },
      },
    });
    harness.setData(developers);
    expect(harness.getState().rowInfoReducerResults).toEqual({
      rows: 'USA,1,3,France,2,4',
    });
  });

  test('a row that is not there has its index for an id', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: [],
    });
    harness.setData([developers[2], null as any, developers[3]]);
    expect(harness.getState().dataArray.map((ri: any) => ri.id)).toEqual([
      3, 1, 4,
    ]);
  });

  test('the production build warns about duplicate keys when there is a debugId', () => {
    const g = globalThis as any;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    g.__DEV_CHECKS__ = false;
    try {
      const messages = (debugId?: string) => {
        warn.mockClear();
        const harness = createDataSourceHarness<Developer>({
          primaryKey: 'id',
          data: [],
          debugId,
        });
        harness.setData([...developers, developers[1]]);
        return warn.mock.calls.map(([message]) => message);
      };
      expect(messages('grid')).toEqual([
        'Duplicate id found in data source: 2',
      ]);
      expect(messages()).toEqual([]);
    } finally {
      g.__DEV_CHECKS__ = true;
      warn.mockRestore();
    }
  });

  test('changing rowSelection while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultRowSelection: { selectedRows: [], defaultSelection: false },
    });

    harness.setData(developers);
    const unsortedBefore = harness.getState().dataArray;
    expect(unsortedBefore.map((ri: any) => ri.rowSelected)).toEqual([
      false,
      false,
      false,
      false,
    ]);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue('rowSelection', {
      selectedRows: [1, 3],
      defaultSelection: false,
    });
    harness.setStateValue('sortInfo', null);

    const unsortedAfter = harness.getState().dataArray;
    expect(unsortedAfter).not.toBe(unsortedBefore);
    expect(unsortedAfter.map((ri: any) => [ri.id, ri.rowSelected])).toEqual([
      [1, true],
      [2, false],
      [3, true],
      [4, false],
    ]);
  });

  test('changing rowDisabledState while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultRowDisabledState: { disabledRows: [], enabledRows: true },
    });

    harness.setData(developers);
    const unsortedBefore = harness.getState().dataArray;
    expect(unsortedBefore.map((ri: any) => ri.rowDisabled)).toEqual([
      false,
      false,
      false,
      false,
    ]);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue(
      'rowDisabledState',
      new RowDisabledState({ disabledRows: [2], enabledRows: true }),
    );
    harness.setStateValue('sortInfo', null);

    const unsortedAfter = harness.getState().dataArray;
    expect(unsortedAfter).not.toBe(unsortedBefore);
    expect(unsortedAfter.map((ri: any) => [ri.id, ri.rowDisabled])).toEqual([
      [1, false],
      [2, true],
      [3, false],
      [4, false],
    ]);
  });

  test('changing cellSelection while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      defaultCellSelection: { selectedCells: [], defaultSelection: false },
    });

    harness.setData(developers);
    const unsortedBefore = harness.getState().dataArray;
    expect(unsortedBefore[0].isCellSelected('name')).toBe(false);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue(
      'cellSelection',
      new CellSelectionState({
        selectedCells: [[1, 'name']],
        defaultSelection: false,
      }),
    );
    harness.setStateValue('sortInfo', null);

    const unsortedAfter = harness.getState().dataArray;
    expect(unsortedAfter).not.toBe(unsortedBefore);
    expect(unsortedAfter[0].isCellSelected('name')).toBe(true);
    expect(unsortedAfter[1].isCellSelected('name')).toBe(false);
  });

  test('changing selectionMode while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
      selectionMode: 'multi-row',
      defaultRowSelection: { selectedRows: [2], defaultSelection: false },
    });

    harness.setData(developers);
    const selected = () =>
      harness.getState().dataArray.map((ri: any) => ri.rowSelected);
    expect(selected()).toEqual([false, true, false, false]);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setProps({ selectionMode: false });
    harness.dispatch({ payload: { updatedProps: null, mappedState: null } });
    // Alice is the first one, and nothing is selected any more
    expect(selected()).toEqual([false, false, false, false]);
    harness.setStateValue('sortInfo', null);
    expect(selected()).toEqual([false, false, false, false]);
  });

  test('changing the filter while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });
    harness.setData(developers);
    const ids = () => harness.getState().dataArray.map((ri: any) => ri.id);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue('filterValue', [
      {
        field: 'country',
        filter: { type: 'string', operator: 'eq', value: 'France' },
      },
    ]);
    expect(ids()).toEqual([2, 4]);
    harness.setStateValue('sortInfo', null);
    expect(ids()).toEqual([2, 4]);
    harness.setStateValue('filterValue', []);
    expect(ids()).toEqual([1, 2, 3, 4]);
  });

  test('changing primaryKey while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });
    harness.setData(developers);
    const ids = () => harness.getState().dataArray.map((ri: any) => ri.id);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue('primaryKey', 'name');
    expect(ids()).toEqual(['Alice', 'Bob', 'Dana', 'Carl']);
    harness.setStateValue('sortInfo', null);
    expect(ids()).toEqual(['Bob', 'Alice', 'Carl', 'Dana']);
  });

  test('grouping while sorted, then removing both, gives rows without groups', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });
    harness.setData(developers);

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    harness.setStateValue('groupBy', [{ field: 'country' }]);
    expect(harness.getState().dataArray[0].isGroupRow).toBe(true);
    // the rows of the data order are not kept in memory for a grouped view
    expect(harness.getState().lastFlatUnsortedRowInfoCache).toBe(undefined);

    harness.setStateValue('sortInfo', null);
    harness.setStateValue('groupBy', []);
    expect(
      harness
        .getState()
        .dataArray.map((ri: any) => [ri.id, ri.dataSourceHasGrouping]),
    ).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [4, false],
    ]);
  });

  test('changing data while sorted invalidates the unsorted cache', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });

    harness.setData(developers);
    const unsortedBefore = harness.getState().dataArray;

    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    const nextData = [...developers.slice(0, 3)];
    harness.setData(nextData);
    harness.setStateValue('sortInfo', null);

    const unsortedAfter = harness.getState().dataArray;
    expect(unsortedAfter).not.toBe(unsortedBefore);
    expect(unsortedAfter.map((ri: any) => ri.id)).toEqual([1, 2, 3]);
  });

  test('getIdToIndexMap lazily syncs with current dataArray across load, sort and unsort', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: developers,
    });

    harness.setData(developers);
    expect(harness.getState().idToIndexMap.size).toBe(0);

    // first lookup populates the map for unsorted order
    const unsortedMap = getIdToIndexMap(harness.getState());
    expect(unsortedMap.get(1)).toBe(0);
    expect(unsortedMap.get(2)).toBe(1);
    expect(unsortedMap.get(3)).toBe(2);
    expect(unsortedMap.get(4)).toBe(3);

    // sorting does not eagerly rebuild the map, but lookup reflects sorted order
    harness.setStateValue('sortInfo', [{ field: 'age', dir: 1 }]);
    const sortedMap = getIdToIndexMap(harness.getState());
    expect(sortedMap).toBe(unsortedMap);
    expect(sortedMap.get(2)).toBe(0); // Alice (25)
    expect(sortedMap.get(1)).toBe(1); // Bob (30)
    expect(sortedMap.get(4)).toBe(2); // Dana (35)
    expect(sortedMap.get(3)).toBe(3); // Carl (40)

    // unsorting hits the rowInfo cache, and lookup reflects unsorted order again
    harness.setStateValue('sortInfo', null);
    const afterUnsortMap = getIdToIndexMap(harness.getState());
    expect(afterUnsortMap.get(1)).toBe(0);
    expect(afterUnsortMap.get(2)).toBe(1);
    expect(afterUnsortMap.get(3)).toBe(2);
    expect(afterUnsortMap.get(4)).toBe(3);
  });

  test('getIdToIndexMap does not let an unloaded lazy placeholder overwrite a loaded row with the same key', () => {
    const harness = createDataSourceHarness<Developer>({
      primaryKey: 'id',
      data: [],
    });

    // index 0 is loaded with id 1; index 1 is an unloaded placeholder whose fallback id is 1
    harness.setData([
      { id: 1, name: 'Bob', age: 30, country: 'USA' },
      undefined as any,
    ]);
    const map = getIdToIndexMap(harness.getState());
    expect(map.get(1)).toBe(0);
  });
});

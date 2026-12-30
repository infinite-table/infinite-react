/**
 * @jest-environment jsdom
 *
 * Rows found by their primary key with the DataSource api. The map from the
 * primary keys to the indexes is made on the first lookup after the rows
 * change, so there is a lookup after each kind of change.
 * Vue: DataSourceForVue.jestspec.ts, Angular: DataSourceForAngular.spec.angular.ts
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { TreeDataSource } from '../TreeGrid';
import { DataSource } from './index';
import type { DataSourceApi, DataSourceProps } from './types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

type Row = {
  id: number;
  name: string;
  age: number;
  city: string;
  children?: Row[];
};

const row = (id: number, age: number, city: string): Row => ({
  id,
  name: `row ${id}`,
  age,
  city,
});

const ROWS = [
  row(1, 30, 'Rome'),
  row(2, 10, 'Paris'),
  row(3, 40, 'Rome'),
  row(4, 20, 'Oslo'),
];

let unmount: VoidFunction | undefined;
afterEach(() => {
  unmount?.();
  unmount = undefined;
});

async function mount(
  initialProps: Partial<DataSourceProps<Row>>,
  {
    tree,
    strict,
  }: {
    tree?: boolean;
    strict?: boolean;
  } = {},
) {
  let api: DataSourceApi<Row> | null = null;
  let props = initialProps;
  const root = createRoot(document.createElement('div'));
  const Component = (tree ? TreeDataSource : DataSource) as typeof DataSource;
  const Wrapper = strict ? React.StrictMode : React.Fragment;

  const change = (newProps: Partial<DataSourceProps<Row>> = {}) => {
    props = { ...props, ...newProps } as typeof props;
    return act(async () => {
      root.render(
        <Wrapper>
          <Component<Row>
            primaryKey="id"
            data={ROWS}
            {...props}
            onReady={(dataSourceApi) => {
              api = dataSourceApi;
            }}
          >
            {() => null}
          </Component>
        </Wrapper>,
      );
    });
  };
  await change();
  unmount = () => act(() => root.unmount());

  return {
    api: api!,
    change,
    commit: (fn: (dataSourceApi: DataSourceApi<Row>) => unknown) =>
      act(async () => {
        await fn(api!);
      }),
    /** every row is found, at the index it is shown at: gives their ids */
    ids() {
      const rowInfos = api!.getRowInfoArray();
      rowInfos.forEach((rowInfo, index) => {
        expect([rowInfo.id, api!.getIndexByPrimaryKey(rowInfo.id)]).toEqual([
          rowInfo.id,
          index,
        ]);
        expect(api!.getRowInfoByPrimaryKey(rowInfo.id)).toBe(rowInfo);
      });
      expect(api!.getIndexByPrimaryKey('not there')).toBe(-1);
      return rowInfos.map((rowInfo) => rowInfo.id);
    },
  };
}

describe('the rows found by their primary key', () => {
  test.each([false, true])(
    'after sorting, filtering and changing the data (StrictMode: %s)',
    async (strict) => {
      const { ids, change, commit, api } = await mount({}, { strict });
      expect(ids()).toEqual([1, 2, 3, 4]);

      await change({ sortInfo: { field: 'age', dir: 1, type: 'number' } });
      expect(ids()).toEqual([2, 4, 1, 3]);
      await change({ sortInfo: { field: 'age', dir: -1, type: 'number' } });
      expect(ids()).toEqual([3, 1, 4, 2]);

      // the row goes to another place
      await commit((dataSourceApi) =>
        dataSourceApi.updateData({ id: 2, age: 35 }),
      );
      expect(ids()).toEqual([3, 2, 1, 4]);

      await change({ sortInfo: null });
      expect(ids()).toEqual([1, 2, 3, 4]);
      expect(api.getRowInfoByPrimaryKey(2)!.data).toMatchObject({ age: 35 });

      await commit((dataSourceApi) =>
        dataSourceApi.updateDataArray([
          { id: 4, age: 50 },
          { id: 1, name: 'updated' },
        ]),
      );
      expect(ids()).toEqual([1, 2, 3, 4]);
      expect(api.getRowInfoByPrimaryKey(4)!.data).toMatchObject({ age: 50 });
      expect(api.getRowInfoByPrimaryKey(1)!.data).toMatchObject({
        name: 'updated',
        age: 30,
      });

      await commit((dataSourceApi) =>
        dataSourceApi.insertData(row(5, 5, 'Oslo'), {
          position: 'before',
          primaryKey: 2,
        }),
      );
      expect(ids()).toEqual([1, 5, 2, 3, 4]);

      await commit((dataSourceApi) => dataSourceApi.removeDataByPrimaryKey(1));
      expect(ids()).toEqual([5, 2, 3, 4]);
      expect(api.getIndexByPrimaryKey(1)).toBe(-1);

      await change({
        filterValue: [
          {
            field: 'age',
            filter: { type: 'number', operator: 'gte', value: 40 },
          },
        ],
      });
      expect(ids()).toEqual([3, 4]);
      // there, but not shown
      expect(api.getIndexByPrimaryKey(2)).toBe(-1);
      expect(api.getDataByPrimaryKey(2)).toMatchObject({ id: 2 });

      await change({ filterValue: [] });
      expect(ids()).toEqual([5, 2, 3, 4]);

      await change({ data: [ROWS[3], ROWS[0]] });
      expect(ids()).toEqual([4, 1]);
    },
  );

  test('after grouping, an update of a grouped row, and removing the grouping', async () => {
    const { ids, change, commit, api } = await mount({});
    expect(ids()).toEqual([1, 2, 3, 4]);

    await change({ groupBy: [{ field: 'city' }] });
    const [rome, first, second, paris] = ids();
    expect([first, second]).toEqual([1, 3]);
    expect(api.getRowInfoByPrimaryKey(rome)!.isGroupRow).toBe(true);
    expect(api.getIndexByPrimaryKey(paris)).toBe(3);

    // from Rome to Oslo, which is the first group now: it has the first row
    await commit((dataSourceApi) =>
      dataSourceApi.updateData({ id: 1, city: 'Oslo' }),
    );
    const grouped = ids();
    expect([1, 4, 2, 3].map((id) => grouped.indexOf(id))).toEqual([1, 2, 4, 6]);

    await change({ groupBy: [] });
    expect(ids()).toEqual([1, 2, 3, 4]);
    expect(api.getRowInfoByPrimaryKey(1)!.data).toMatchObject({ city: 'Oslo' });
  });

  test('in a tree, after collapsing a node and updating another', async () => {
    const data = [
      { ...ROWS[0], children: [row(10, 1, 'Rome'), row(11, 2, 'Rome')] },
      ROWS[1],
    ];
    // the paths of the nodes are found with a rowInfoReducer: the ones given
    // are called as well
    const { ids, commit, api } = await mount(
      {
        data,
        nodesKey: 'children',
        rowInfoReducers: {
          count: { initialValue: 0, reducer: (count: number) => count + 1 },
        },
      } as any,
      { tree: true },
    );
    expect(ids()).toEqual([1, 10, 11, 2]);
    expect(api.getIndexByNodePath([1, 11])).toBe(2);
    expect(
      (globalThis as any).getDataSourceState().rowInfoReducerResults,
    ).toMatchObject({ count: 4 });

    await commit((dataSourceApi) => dataSourceApi.treeApi.collapseNode([1]));
    expect(ids()).toEqual([1, 2]);
    expect(api.getIndexByPrimaryKey(10)).toBe(-1);

    await commit((dataSourceApi) =>
      dataSourceApi.updateDataByNodePath({ name: 'updated' }, [2]),
    );
    expect(ids()).toEqual([1, 2]);
    expect(api.getRowInfoByPrimaryKey(2)!.data).toMatchObject({
      name: 'updated',
    });

    await commit((dataSourceApi) => dataSourceApi.treeApi.expandNode([1]));
    expect(ids()).toEqual([1, 10, 11, 2]);
    expect(api.getIndexByNodePath([1, 11])).toBe(2);
  });
});

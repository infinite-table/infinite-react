/**
 * @jest-environment jsdom
 *
 * Changes made with the DataSource api before the batch is committed.
 * Vue: DataSourceForVue.jestspec.ts.
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { DataSource } from './index';
import type { DataSourceApi, DataSourceProps } from './types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

type Person = {
  id: number;
  name: string;
  age: number;
};

const people: Person[] = [
  { id: 1, name: 'bob', age: 30 },
  { id: 2, name: 'alice', age: 20 },
  { id: 3, name: 'carol', age: 40 },
];

async function renderDataSource(
  data: Person[],
  props?: Partial<DataSourceProps<Person>>,
  { renderRows = true } = {},
) {
  let api: DataSourceApi<Person> | null = null;
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <DataSource<Person>
        primaryKey="id"
        data={data}
        {...props}
        onReady={(dataSourceApi) => {
          api = dataSourceApi;
        }}
      >
        {(state) =>
          renderRows &&
          state.dataArray.map((rowInfo) => (
            <div key={rowInfo.id} data-row={rowInfo.id}>
              {rowInfo.data?.name}
            </div>
          ))
        }
      </DataSource>,
    );
  });

  return {
    getApi: () => api!,
    // waits for the batch to be committed and rendered
    commit: (fn: () => Promise<boolean> | void) =>
      act(async () => {
        await fn();
        await new Promise((resolve) => setTimeout(resolve, 20));
      }),
    renderedNames: () =>
      Array.from(container.querySelectorAll('[data-row]')).map(
        (el) => el.textContent,
      ),
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

const person = (id: number, name = `p${id}`): Person => ({ id, name, age: id });

type Change = (api: DataSourceApi<Person>) => Promise<boolean> | void;

// [what, the changes, in one batch, the names shown after]
// The names are the ones shown when each change is committed on its own.
const changesInOneBatch: [string, Change[], string[]][] = [
  [
    'a row added, updated and removed',
    [
      (api) => api.addData(person(4)),
      (api) => api.updateData({ id: 4, name: 'dan' }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'alice', 'carol'],
  ],
  [
    'a row added, removed and updated',
    [
      (api) => api.addData(person(4)),
      (api) => api.removeData(person(4)),
      (api) => api.updateData({ id: 4, name: 'dan' }),
    ],
    ['bob', 'alice', 'carol'],
  ],
  [
    'a row added, removed and added again',
    [
      (api) => api.addData(person(4, 'dan')),
      (api) => api.removeDataByPrimaryKey(4),
      (api) => api.addData(person(4, 'DAN')),
    ],
    ['bob', 'alice', 'carol', 'DAN'],
  ],
  [
    'a row inserted after a removed row that was the only one added',
    [
      (api) => api.addData(person(4)),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'alice', 'carol', 'p7'],
  ],
  [
    'a row inserted before a removed row that was the only one inserted',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'p7', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row that was first of an array inserted after a row',
    [
      (api) =>
        api.insertDataArray([person(4), person(5), person(6)], {
          position: 'after',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'alice', 'p7', 'p5', 'p6', 'carol'],
  ],
  [
    'a row inserted before a removed row that was first of an array inserted before a row',
    [
      (api) =>
        api.insertDataArray([person(4), person(5), person(6)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'p7', 'p5', 'p6', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row that was first of an array inserted at the start',
    [
      (api) =>
        api.insertDataArray([person(4), person(5), person(6)], {
          position: 'start',
        }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['p7', 'p5', 'p6', 'bob', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row that was last of its array',
    [
      (api) => api.addDataArray([person(4), person(5), person(6)]),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 6 }),
      (api) => api.removeDataByPrimaryKey(6),
    ],
    ['bob', 'alice', 'carol', 'p4', 'p5', 'p7'],
  ],
  [
    'a row inserted before a removed row that was last of its array',
    [
      (api) => api.addDataArray([person(4), person(5), person(6)]),
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 6 }),
      (api) => api.removeDataByPrimaryKey(6),
    ],
    ['bob', 'alice', 'carol', 'p4', 'p5', 'p7'],
  ],
  [
    'a row inserted after a removed row when the rows before it in its array are removed',
    [
      (api) => api.addDataArray([person(4), person(5), person(6), person(8)]),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 6 }),
      (api) => api.removeDataArrayByPrimaryKeys([4, 5]),
      (api) => api.removeDataByPrimaryKey(6),
    ],
    ['bob', 'alice', 'carol', 'p7', 'p8'],
  ],
  [
    'a row inserted after a removed row when the rows before it in an array inserted before a row are removed',
    [
      (api) =>
        api.insertDataArray([person(4), person(5), person(6), person(8)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 6 }),
      (api) => api.removeDataArrayByPrimaryKeys([4, 5]),
      (api) => api.removeDataByPrimaryKey(6),
    ],
    ['bob', 'p7', 'p8', 'alice', 'carol'],
  ],
  [
    'two rows inserted after a removed row that was inserted before a row',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'p8', 'p7', 'alice', 'carol'],
  ],
  [
    'two rows inserted after a removed row that was inserted at the start',
    [
      (api) => api.insertData(person(4), { position: 'start' }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['p8', 'p7', 'bob', 'alice', 'carol'],
  ],
  [
    'rows inserted after the removed rows of an array inserted before a row',
    [
      (api) =>
        api.insertDataArray([person(4), person(5)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 5 }),
      (api) => api.removeDataArrayByPrimaryKeys([4, 5]),
    ],
    ['bob', 'p7', 'p8', 'alice', 'carol'],
  ],
  [
    'two rows inserted after a removed row that was first of an array inserted before a row',
    [
      (api) =>
        api.insertDataArray([person(4), person(5)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'p8', 'p7', 'p5', 'alice', 'carol'],
  ],
  [
    'rows inserted before and after a removed row that was inserted before a row',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(9), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'p7', 'p9', 'p8', 'alice', 'carol'],
  ],
  [
    'rows inserted after added rows, then the last added row removed',
    [
      (api) => api.addDataArray([person(4), person(5)]),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 5 }),
      (api) => api.removeDataByPrimaryKey(5),
    ],
    ['bob', 'alice', 'carol', 'p4', 'p7', 'p8'],
  ],
  [
    'rows inserted after added rows, then both added rows removed',
    [
      (api) => api.addDataArray([person(4), person(5)]),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 5 }),
      (api) => api.removeDataArrayByPrimaryKeys([4, 5]),
    ],
    ['bob', 'alice', 'carol', 'p7', 'p8'],
  ],
  [
    'a row inserted after a row of the data and one after a removed row inserted after it',
    [
      (api) =>
        api.insertDataArray([person(5), person(6)], {
          position: 'after',
          primaryKey: 1,
        }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 1 }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 5 }),
      (api) => api.removeDataByPrimaryKey(5),
    ],
    ['bob', 'p8', 'p7', 'p6', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row, which is removed too',
    [
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 1 }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 7 }),
      (api) => api.removeDataByPrimaryKey(4),
      (api) => api.removeDataByPrimaryKey(7),
    ],
    ['bob', 'p8', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row, then updated',
    [
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 1 }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
      (api) => api.updateData({ id: 7, name: 'gus' }),
    ],
    ['bob', 'gus', 'alice', 'carol'],
  ],
  [
    'a row inserted after a removed row that is added again, with a row inserted after it',
    [
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 1 }),
      (api) => api.insertData(person(7), { position: 'after', primaryKey: 4 }),
      (api) => api.removeDataByPrimaryKey(4),
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 2 }),
      (api) => api.insertData(person(8), { position: 'after', primaryKey: 4 }),
    ],
    ['bob', 'p7', 'alice', 'p4', 'p8', 'carol'],
  ],
  [
    'a row inserted before a row that is added after it and removed',
    [
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 4 }),
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 1 }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'alice', 'carol'],
  ],
  [
    'rows removed by data object',
    [
      (api) => api.addDataArray([person(4), person(5), person(6)]),
      (api) => api.removeData(person(4)),
      (api) => api.removeDataArray([person(6), people[0]]),
    ],
    ['alice', 'carol', 'p5'],
  ],
  [
    'a row inserted at the start and removed',
    [
      (api) => api.insertData(person(4), { position: 'start' }),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['bob', 'alice', 'carol'],
  ],
  [
    'rows inserted at the end and one removed',
    [
      (api) => api.insertDataArray([person(4), person(5)], { position: 'end' }),
      (api) => api.removeDataArrayByPrimaryKeys([5]),
    ],
    ['bob', 'alice', 'carol', 'p4'],
  ],
  [
    'a replace-all, then a removal of a row that was also in the data',
    [
      (api) => api.replaceAllData([person(7), person(2), person(9)]),
      (api) => api.removeDataByPrimaryKey(2),
    ],
    ['p7', 'p9'],
  ],
  [
    'a row added, then a replace-all, then the row removed',
    [
      (api) => api.addData(person(4)),
      (api) => api.replaceAllData([person(7), person(8)]),
      (api) => api.removeDataByPrimaryKey(4),
    ],
    ['p7', 'p8'],
  ],
  [
    'changes to rows added and rows in the data',
    [
      (api) => api.addData(person(4)),
      (api) =>
        api.updateDataArray([
          { id: 1, name: 'BOB' },
          { id: 4, name: 'dan' },
        ]),
      (api) => api.removeDataArrayByPrimaryKeys([4, 2]),
      (api) => api.updateData({ id: 3, name: 'CAROL' }),
    ],
    ['BOB', 'CAROL'],
  ],
  [
    'two rows added',
    [(api) => api.addData(person(4)), (api) => api.addData(person(5))],
    ['bob', 'alice', 'carol', 'p4', 'p5'],
  ],
  [
    'rows added, then a row inserted after the first of them and one added',
    [
      (api) => api.addDataArray([person(4), person(5)]),
      (api) => api.insertData(person(6), { position: 'after', primaryKey: 4 }),
      (api) => api.addData(person(7)),
      (api) => api.insertData(person(8), { position: 'end' }),
    ],
    ['bob', 'alice', 'carol', 'p4', 'p6', 'p5', 'p7', 'p8'],
  ],
  [
    'a row added, then a row inserted after the last row of the data',
    [
      (api) => api.addData(person(4)),
      (api) => api.insertData(person(5), { position: 'after', primaryKey: 3 }),
    ],
    ['bob', 'alice', 'carol', 'p5', 'p4'],
  ],
  [
    'two rows inserted before the same row',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.insertData(person(5), { position: 'before', primaryKey: 2 }),
    ],
    ['bob', 'p4', 'p5', 'alice', 'carol'],
  ],
  [
    'three rows inserted before the first row',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 1 }),
      (api) => api.insertData(person(5), { position: 'before', primaryKey: 1 }),
      (api) => api.insertData(person(6), { position: 'before', primaryKey: 1 }),
    ],
    ['p4', 'p5', 'p6', 'bob', 'alice', 'carol'],
  ],
  [
    'two rows inserted at the start',
    [
      (api) => api.insertData(person(4), { position: 'start' }),
      (api) => api.insertData(person(5), { position: 'start' }),
    ],
    ['p5', 'p4', 'bob', 'alice', 'carol'],
  ],
  [
    'a row inserted before the first row, then one at the start',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 1 }),
      (api) =>
        api.insertDataArray([person(5), person(6)], { position: 'start' }),
    ],
    ['p5', 'p6', 'p4', 'bob', 'alice', 'carol'],
  ],
  [
    'two rows inserted after the same row',
    [
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 2 }),
      (api) => api.insertData(person(5), { position: 'after', primaryKey: 2 }),
    ],
    ['bob', 'alice', 'p5', 'p4', 'carol'],
  ],
  [
    'arrays inserted before and after the same row',
    [
      (api) =>
        api.insertDataArray([person(4), person(5)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) =>
        api.insertDataArray([person(6), person(7)], {
          position: 'after',
          primaryKey: 2,
        }),
      (api) =>
        api.insertDataArray([person(8), person(9)], {
          position: 'before',
          primaryKey: 2,
        }),
      (api) =>
        api.insertDataArray([person(10), person(11)], {
          position: 'after',
          primaryKey: 2,
        }),
    ],
    ['bob', 'p4', 'p5', 'p8', 'p9', 'alice', 'p10', 'p11', 'p6', 'p7', 'carol'],
  ],
  [
    'a row inserted before a row of the data, which is updated',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.updateData({ id: 2, name: 'ALICE' }),
    ],
    ['bob', 'p4', 'ALICE', 'carol'],
  ],
  [
    'a row inserted before a row of the data, which is removed',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.removeDataByPrimaryKey(2),
    ],
    ['bob', 'p4', 'carol'],
  ],
  [
    'a row inserted before the first row, which is updated and removed',
    [
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 1 }),
      (api) => api.updateData({ id: 1, name: 'BOB' }),
      (api) => api.insertData(person(5), { position: 'before', primaryKey: 1 }),
      (api) => api.removeData(people[0]),
    ],
    ['p4', 'p5', 'alice', 'carol'],
  ],
  [
    'a row of the data removed, added again, then a row inserted after it',
    [
      (api) => api.removeDataByPrimaryKey(1),
      (api) => api.addData(person(1, 'BOB')),
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 1 }),
      (api) => api.updateData({ id: 1, age: 99 }),
    ],
    ['alice', 'carol', 'BOB', 'p4'],
  ],
  [
    'a replace-all, then a row inserted before one of its rows',
    [
      (api) => api.replaceAllData([person(7), person(8), person(9)]),
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 8 }),
    ],
    ['p7', 'p4', 'p8', 'p9'],
  ],
  [
    'a replace-all, then rows inserted at the start, added and inserted after its first row',
    [
      (api) => api.replaceAllData([person(7), person(8)]),
      (api) => api.insertData(person(4), { position: 'start' }),
      (api) => api.addData(person(5)),
      (api) => api.insertData(person(6), { position: 'after', primaryKey: 7 }),
    ],
    ['p4', 'p7', 'p6', 'p8', 'p5'],
  ],
  [
    'a replace-all, then a row inserted after one of its rows, which is removed',
    [
      (api) => api.replaceAllData([person(7), person(8)]),
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 7 }),
      (api) => api.removeDataByPrimaryKey(7),
    ],
    ['p4', 'p8'],
  ],
  [
    'all rows removed, then rows inserted',
    [
      (api) => api.removeDataArrayByPrimaryKeys([1, 2, 3]),
      (api) => api.insertData(person(4), { position: 'start' }),
      (api) => api.insertData(person(5), { position: 'start' }),
    ],
    ['p5', 'p4'],
  ],
  [
    'a replace-all with the rows of the data and one more',
    [(api) => api.replaceAllData([...people, person(4)])],
    ['bob', 'alice', 'carol', 'p4'],
  ],
  [
    'a replace-all with the last row of the data in the middle',
    [(api) => api.replaceAllData([person(5), people[2], person(6)])],
    ['p5', 'carol', 'p6'],
  ],
];

// [what, the changes, the names shown after: in one batch, one at a time].
// In a batch, a row removed keeps its place until the batch is committed: a
// row inserted next to it takes its place. One at a time, it is not added, as
// the row it is inserted next to is not there.
const nextToARemovedRow: [string, Change[], string[], string[]][] = [
  [
    'a row of the data removed, then a row inserted next to it',
    [
      (api) => api.removeDataByPrimaryKey(2),
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) => api.insertData(person(5), { position: 'after', primaryKey: 3 }),
    ],
    ['bob', 'p4', 'carol', 'p5'],
    ['bob', 'carol', 'p5'],
  ],
  [
    'a row of the data removed, then rows inserted before and after it',
    [
      (api) => api.removeData(people[1]),
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 2 }),
      (api) =>
        api.insertDataArray([person(5), person(6)], {
          position: 'after',
          primaryKey: 2,
        }),
      (api) => api.insertData(person(7), { position: 'before', primaryKey: 2 }),
    ],
    ['bob', 'p4', 'p7', 'p5', 'p6', 'carol'],
    ['bob', 'carol'],
  ],
  [
    'the last row removed, then a row inserted after it',
    [
      (api) => api.removeDataByPrimaryKey(3),
      (api) => api.insertData(person(4), { position: 'after', primaryKey: 3 }),
    ],
    ['bob', 'alice', 'p4'],
    ['bob', 'alice'],
  ],
  [
    'a row added and removed, then a row inserted after it',
    [
      (api) => api.addData(person(4)),
      (api) => api.removeDataByPrimaryKey(4),
      (api) => api.insertData(person(5), { position: 'after', primaryKey: 4 }),
    ],
    ['bob', 'alice', 'carol', 'p5'],
    ['bob', 'alice', 'carol'],
  ],
  [
    'a replace-all, one of its rows removed, then a row inserted before it',
    [
      (api) => api.replaceAllData([person(7), person(8), person(9)]),
      (api) => api.removeDataByPrimaryKey(8),
      (api) => api.insertData(person(4), { position: 'before', primaryKey: 8 }),
    ],
    ['p7', 'p4', 'p9'],
    ['p7', 'p9'],
  ],
];

describe('React DataSource, changes in one batch', () => {
  test('a removal of a row added in the same batch is applied', async () => {
    const harness = await renderDataSource(people);
    const api = harness.getApi();
    expect(harness.renderedNames()).toEqual(['bob', 'alice', 'carol']);

    const added = [
      { id: 4, name: 'dan', age: 50 },
      { id: 5, name: 'eve', age: 60 },
      { id: 6, name: 'fay', age: 70 },
    ];
    const removed = [6, 1];
    await harness.commit(() => {
      api.addDataArray(added);
      // inserted after a row that is removed below: it takes its place
      api.insertData(
        { id: 7, name: 'gus', age: 80 },
        { position: 'after', primaryKey: 5 },
      );
      api.updateData({ id: 5, name: 'EVE' });
      api.removeDataByPrimaryKey(5);
      api.removeDataArrayByPrimaryKeys(removed);
      return api.updateData({ id: 4, name: 'DAN' });
    });

    expect(harness.renderedNames()).toEqual(['alice', 'carol', 'DAN', 'gus']);
    expect(api.getDataByPrimaryKey(5)).toBeNull();
    expect(api.getDataByPrimaryKey(6)).toBeNull();
    // the arrays and objects given to the api are not changed
    expect(added).toEqual([
      { id: 4, name: 'dan', age: 50 },
      { id: 5, name: 'eve', age: 60 },
      { id: 6, name: 'fay', age: 70 },
    ]);
    expect(removed).toEqual([6, 1]);

    harness.unmount();
  });

  test('a removal of a row added in the same batch is applied when the data was empty', async () => {
    const harness = await renderDataSource([]);
    const api = harness.getApi();

    await harness.commit(() => {
      api.addDataArray(people);
      return api.removeData(people[1]);
    });

    expect(harness.renderedNames()).toEqual(['bob', 'carol']);

    harness.unmount();
  });

  test('rows that take the place of a removed row keep their metadata', async () => {
    const inserted: { id: number; metadata: any }[] = [];
    const harness = await renderDataSource(people, {
      onDataMutations: ({ mutations }) => {
        mutations.forEach((list) =>
          list.forEach((mutation) => {
            if (mutation.type === 'insert') {
              inserted.push({
                id: mutation.data.id,
                metadata: mutation.metadata,
              });
            }
          }),
        );
      },
    });
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertDataArray([person(4), person(5)], {
        position: 'after',
        primaryKey: 1,
        metadata: 'first',
      });
      api.insertData(person(7), {
        position: 'after',
        primaryKey: 4,
        metadata: 'second',
      });
      return api.removeDataByPrimaryKey(4);
    });

    expect(harness.renderedNames()).toEqual([
      'bob',
      'p7',
      'p5',
      'alice',
      'carol',
    ]);
    expect(inserted.sort((a, b) => a.id - b.id)).toEqual([
      { id: 5, metadata: 'first' },
      { id: 7, metadata: 'second' },
    ]);

    harness.unmount();
  });

  test('after a replace-all, a row inserted next to a removed row is reported in its place', async () => {
    const inserted: number[] = [];
    const harness = await renderDataSource(people, {
      onDataMutations: ({ mutations }) => {
        mutations.forEach((list) =>
          list.forEach((mutation) => {
            if (mutation.type === 'insert') {
              inserted.push(mutation.data.id);
            }
          }),
        );
      },
    });
    const api = harness.getApi();

    await harness.commit(() => {
      api.replaceAllData([person(7), person(8)]);
      api.insertData(person(4), { position: 'after', primaryKey: 7 });
      return api.removeDataByPrimaryKey(7);
    });

    expect(harness.renderedNames()).toEqual(['p4', 'p8']);
    expect(inserted).toEqual([4, 8]);

    harness.unmount();
  });

  test('after a replace-all, a row added is not reported in the place of a removed row', async () => {
    const inserted: string[] = [];
    const harness = await renderDataSource(people, {
      onDataMutations: ({ mutations }) => {
        mutations.forEach((list) =>
          list.forEach((mutation) => {
            if (mutation.type === 'insert') {
              inserted.push(
                `${mutation.data.id} ${mutation.position} ${mutation.primaryKey}`,
              );
            }
          }),
        );
      },
    });
    const api = harness.getApi();

    await harness.commit(() => {
      // 3 is the last row of the data
      api.replaceAllData([person(7), person(3), person(8)]);
      api.addData(person(9));
      return api.removeDataByPrimaryKey(3);
    });

    expect(harness.renderedNames()).toEqual(['p7', 'p8', 'p9']);
    // as when it is called: after the last row of the data
    expect(inserted).toContain('9 after 3');
    expect(inserted).not.toContain('9 after 7');

    harness.unmount();
  });

  test('a row inserted next to a row added and removed in the same batch is reported in its place', async () => {
    const inserted: string[] = [];
    const harness = await renderDataSource(people, {
      onDataMutations: ({ mutations }) => {
        mutations.forEach((list) =>
          list.forEach((mutation) => {
            if (mutation.type === 'insert') {
              inserted.push(
                `${mutation.data.id} ${mutation.position} ${mutation.primaryKey}`,
              );
            }
          }),
        );
      },
    });
    const api = harness.getApi();

    await harness.commit(() => {
      api.insertData(person(4), { position: 'after', primaryKey: 1 });
      api.removeDataByPrimaryKey(4);
      return api.insertData(person(5), { position: 'before', primaryKey: 4 });
    });

    expect(harness.renderedNames()).toEqual(['bob', 'p5', 'alice', 'carol']);
    expect(inserted).toEqual(['5 after 1']);

    harness.unmount();
  });

  test('rows inserted into an empty grid next to one of them keep their order', async () => {
    const harness = await renderDataSource([]);
    const api = harness.getApi();

    await harness.commit(() =>
      api.insertDataArray([person(2), person(1), person(3)], {
        position: 'after',
        primaryKey: 1,
      }),
    );

    expect(harness.renderedNames()).toEqual(['p2', 'p1', 'p3']);

    harness.unmount();
  });

  test.each(nextToARemovedRow)(
    '%s, in one batch',
    async (_, changes, names) => {
      const harness = await renderDataSource(people);
      const api = harness.getApi();

      await harness.commit(() => {
        let result: Promise<boolean> | void = undefined;
        changes.forEach((change) => {
          result = change(api);
        });
        return result;
      });

      expect(harness.renderedNames()).toEqual(names);

      harness.unmount();
    },
  );

  test.each(nextToARemovedRow)(
    '%s, one change at a time',
    async (_, changes, __, names) => {
      const harness = await renderDataSource(people);
      const api = harness.getApi();

      for (const change of changes) {
        await harness.commit(() => change(api));
      }

      expect(harness.renderedNames()).toEqual(names);

      harness.unmount();
    },
  );

  test.each(changesInOneBatch)('%s', async (_, changes, names) => {
    const harness = await renderDataSource(people);
    const api = harness.getApi();

    await harness.commit(() => {
      let result: Promise<boolean> | void = undefined;
      changes.forEach((change) => {
        result = change(api);
      });
      return result;
    });

    expect(harness.renderedNames()).toEqual(names);

    harness.unmount();
  });

  // the names above are the ones shown when each change is committed alone
  test.each(changesInOneBatch)(
    '%s, one change at a time',
    async (_, changes, names) => {
      const harness = await renderDataSource(people);
      const api = harness.getApi();

      for (const change of changes) {
        await harness.commit(() => change(api));
      }

      expect(harness.renderedNames()).toEqual(names);

      harness.unmount();
    },
  );

  // last: when it fails, it throws inside act and the tests after it fail too
  test('a large array inserted next to a row added and removed in the same batch', async () => {
    const harness = await renderDataSource(people, undefined, {
      renderRows: false,
    });
    const api = harness.getApi();
    const rows = Array.from({ length: 300_000 }, (_, i) => person(10 + i));

    await harness.commit(() => {
      api.addData(person(4));
      api.insertDataArray(rows, { position: 'after', primaryKey: 4 });
      return api.removeDataByPrimaryKey(4);
    });

    const ids = api.getRowInfoArray().map((rowInfo) => rowInfo.id);
    expect(ids.length).toBe(300_003);
    expect(ids.slice(0, 5)).toEqual([1, 2, 3, 10, 11]);
    expect(ids[ids.length - 1]).toBe(300_009);

    harness.unmount();
  });
});

/**
 * @jest-environment jsdom
 *
 * Random changes made with the DataSource api in one batch, each compared with
 * the same calls committed one at a time: the rows, their order and the rows
 * found by primary key must be the same.
 *
 * A fixed list of seeds runs by default. To run more:
 *
 *   BATCH_FUZZ_SEEDS=20000 npx jest DataSourceBatchFuzz
 *
 * BATCH_FUZZ_FIRST_SEED sets the first one (1 by default).
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { DataSource } from './index';
import type { DataSourceApi } from './types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SEEDS = Number(process.env.BATCH_FUZZ_SEEDS) || 300;
const FIRST_SEED = Number(process.env.BATCH_FUZZ_FIRST_SEED) || 1;

type Person = {
  id: number;
  name: string;
  age: number;
};

type Call = {
  // the call, as code, to print a failing seed
  code: string;
  run: (api: DataSourceApi<Person>, inBatch: boolean) => void;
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
  }
  return Object.freeze(value);
}

const person = (id: number): Person => freeze({ id, name: `p${id}`, age: id });

async function mountDataSource(data: Person[]) {
  let api: DataSourceApi<Person> | null = null;
  const container = document.createElement('div');
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <DataSource<Person>
        primaryKey="id"
        data={data}
        onReady={(dataSourceApi) => {
          api = dataSourceApi;
        }}
      >
        {() => null}
      </DataSource>,
    );
  });

  return {
    run(calls: Call[], inBatch: boolean) {
      act(() => {
        calls.forEach((call) => call.run(api!, inBatch));
        api!.flush();
      });
    },
    rows: () => api!.getRowInfoArray().map((rowInfo) => rowInfo.data as Person),
    byPrimaryKey: (ids: number[]) =>
      ids.map((id) => [id, api!.getDataByPrimaryKey(id)]),
    unmount: () => act(() => root.unmount()),
  };
}

const json = (value: any) => JSON.stringify(value);

/**
 * The next call: it is made on the rows there are after the calls before it
 * (`ids`), so a row added has a primary key that is not used by a row there.
 */
function nextCall(
  random: () => number,
  ids: number[],
  usedIds: Set<number>,
  newId: () => number,
): Call {
  const int = (max: number) => Math.floor(random() * max);
  const pick = <X,>(items: X[]): X => items[int(items.length)];

  const idsThere = new Set(ids);
  const idsNotThere = Array.from(usedIds).filter((id) => !idsThere.has(id));

  // a row there, a row that was there (or added and removed), or none
  const someId = () => {
    const r = random();
    if (ids.length && (r < 0.8 || (!idsNotThere.length && r < 0.95))) {
      return pick(ids);
    }
    if (idsNotThere.length && r < 0.95) {
      return pick(idsNotThere);
    }
    return 999;
  };
  // rows that are not there, some with the primary key of a row removed
  const newRows = (count: number) => {
    const free = idsNotThere.slice();
    const rows: Person[] = [];
    for (let i = 0; i < count; i++) {
      let id: number;
      if (free.length && random() < 0.2) {
        id = free.splice(int(free.length), 1)[0];
      } else {
        id = newId();
      }
      usedIds.add(id);
      rows.push(person(id));
    }
    return freeze(rows);
  };
  const someIds = (max: number) => {
    const count = int(max + 1);
    const result: number[] = [];
    for (let i = 0; i < count; i++) {
      const id = someId();
      if (!result.includes(id)) {
        result.push(id);
      }
    }
    return freeze(result);
  };
  const position = (): any => {
    const where = pick(['before', 'after', 'start', 'end'] as const);
    return where === 'start' || where === 'end'
      ? { position: where }
      : { position: where, primaryKey: someId() };
  };
  const change = (id: number): Partial<Person> => {
    const r = random();
    return freeze(
      r < 0.4
        ? { id, name: `n${int(100)}` }
        : r < 0.8
        ? { id, age: int(100) }
        : { id, name: `n${int(100)}`, age: int(100) },
    );
  };
  // sometimes the batch is committed early, with what was called so far
  const flush = random() < 0.08;
  const options =
    (other?: object) =>
    (inBatch: boolean): any =>
      freeze({ ...other, ...(flush && inBatch ? { flush: true } : null) });
  const withFlush = flush ? ' (flush in the batch)' : '';

  const kind = int(12);
  switch (kind) {
    case 0: {
      const [row] = newRows(1);
      return {
        code: `api.addData(${json(row)})${withFlush}`,
        run: (api, inBatch) => api.addData(row, options()(inBatch)),
      };
    }
    case 1: {
      const rows = newRows(int(4));
      return {
        code: `api.addDataArray(${json(rows)})${withFlush}`,
        run: (api, inBatch) => api.addDataArray(rows, options()(inBatch)),
      };
    }
    case 2:
    case 3: {
      const [row] = newRows(1);
      const where = position();
      return {
        code: `api.insertData(${json(row)}, ${json(where)})${withFlush}`,
        run: (api, inBatch) => api.insertData(row, options(where)(inBatch)),
      };
    }
    case 4:
    case 5: {
      const rows = newRows(int(4));
      const where = position();
      return {
        code: `api.insertDataArray(${json(rows)}, ${json(where)})${withFlush}`,
        run: (api, inBatch) =>
          api.insertDataArray(rows, options(where)(inBatch)),
      };
    }
    case 6: {
      const data = change(someId());
      return {
        code: `api.updateData(${json(data)})${withFlush}`,
        run: (api, inBatch) => api.updateData(data, options()(inBatch)),
      };
    }
    case 7: {
      const data = freeze(someIds(3).map(change));
      return {
        code: `api.updateDataArray(${json(data)})${withFlush}`,
        run: (api, inBatch) => api.updateDataArray(data, options()(inBatch)),
      };
    }
    case 8: {
      const id = someId();
      if (random() < 0.5) {
        return {
          code: `api.removeDataByPrimaryKey(${id})${withFlush}`,
          run: (api, inBatch) =>
            api.removeDataByPrimaryKey(id, options()(inBatch)),
        };
      }
      const row = person(id);
      return {
        code: `api.removeData(${json(row)})${withFlush}`,
        run: (api, inBatch) => api.removeData(row, options()(inBatch)),
      };
    }
    case 9: {
      const ids = someIds(3);
      if (random() < 0.5) {
        return {
          code: `api.removeDataArrayByPrimaryKeys(${json(ids)})${withFlush}`,
          run: (api, inBatch) =>
            api.removeDataArrayByPrimaryKeys(ids, options()(inBatch)),
        };
      }
      const rows = freeze(ids.map(person));
      return {
        code: `api.removeDataArray(${json(rows)})${withFlush}`,
        run: (api, inBatch) => api.removeDataArray(rows, options()(inBatch)),
      };
    }
    case 10: {
      // any primary keys: the rows there are replaced
      const rows: Person[] = [];
      const count = int(4);
      for (let i = 0; i < count; i++) {
        const id =
          random() < 0.5 && usedIds.size ? pick(Array.from(usedIds)) : newId();
        if (!rows.some((row) => row.id === id)) {
          usedIds.add(id);
          rows.push(person(id));
        }
      }
      freeze(rows);
      return {
        code: `api.replaceAllData(${json(rows)})${withFlush}`,
        run: (api, inBatch) => api.replaceAllData(rows, options()(inBatch)),
      };
    }
    default: {
      // an insert next to a row there, more often than the other calls
      const rows = newRows(1 + int(2));
      const where = freeze({
        position: random() < 0.5 ? 'before' : 'after',
        primaryKey: ids.length ? pick(ids) : someId(),
      } as const);
      return {
        code: `api.insertDataArray(${json(rows)}, ${json(where)})${withFlush}`,
        run: (api, inBatch) =>
          api.insertDataArray(rows, options(where)(inBatch)),
      };
    }
  }
}

type Failure = {
  seed: number;
  data: Person[];
  calls: string[];
  oneAtATime: any;
  inOneBatch: any;
};

async function runSeed(seed: number): Promise<Failure | null> {
  const random = randomGenerator(seed);
  const int = (max: number) => Math.floor(random() * max);

  const data = freeze(Array.from({ length: int(5) }, (_, i) => person(i + 1)));
  const usedIds = new Set(data.map((row) => row.id));
  let lastId = data.length;
  const newId = () => ++lastId;

  // one at a time: each call is made, then committed
  const oneAtATime = await mountDataSource(data);
  const calls: Call[] = [];
  const callCount = 1 + int(8);
  for (let i = 0; i < callCount; i++) {
    const ids = oneAtATime.rows().map((row) => row.id);
    const call = nextCall(random, ids, usedIds, newId);
    calls.push(call);
    oneAtATime.run([call], false);
  }
  const ids = Array.from(usedIds).sort((a, b) => a - b);
  const expected = {
    rows: oneAtATime.rows(),
    byPrimaryKey: oneAtATime.byPrimaryKey(ids),
  };
  oneAtATime.unmount();

  // the same calls in one batch
  const inOneBatch = await mountDataSource(data);
  inOneBatch.run(calls, true);
  const received = {
    rows: inOneBatch.rows(),
    byPrimaryKey: inOneBatch.byPrimaryKey(ids),
  };
  inOneBatch.unmount();

  if (json(received) === json(expected)) {
    return null;
  }
  return {
    seed,
    data,
    calls: calls.map((call) => call.code),
    oneAtATime: expected,
    inOneBatch: received,
  };
}

describe('DataSource api, random changes in one batch', () => {
  test(`give the same rows as one at a time (${SEEDS} seeds from ${FIRST_SEED})`, async () => {
    const failures: Failure[] = [];
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed++) {
      const failure = await runSeed(seed);
      if (failure) {
        failures.push(failure);
      }
    }

    if (failures.length) {
      const show = (failure: Failure) =>
        [
          `seed ${failure.seed}, data ${json(failure.data)}`,
          ...failure.calls.map((call) => `  ${call}`),
          `  one at a time: ${json(
            failure.oneAtATime.rows.map((row: Person) => row.id),
          )}`,
          `  in one batch:  ${json(
            failure.inOneBatch.rows.map((row: Person) => row.id),
          )}`,
        ].join('\n');
      throw new Error(
        `${failures.length} of ${SEEDS} seeds differ: ${failures
          .map((failure) => failure.seed)
          .slice(0, 50)
          .join(', ')}\n\n${failures.slice(0, 5).map(show).join('\n\n')}`,
      );
    }
  }, 600_000);
});

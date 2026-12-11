/**
 * @jest-environment jsdom
 *
 * Random changes made with the DataSource api in one batch, each compared with
 * the same calls committed one at a time: the rows, their order and the rows
 * found by primary key must be the same. The one exception: in a batch, a row
 * removed keeps its place until the batch is committed, so a row inserted next
 * to it takes its place, while one at a time it is not added. Both are also
 * compared with the rows worked out here (`Rows`), which have that exception.
 *
 * A fixed list of seeds runs by default. To run more:
 *
 *   BATCH_FUZZ_SEEDS=20000 npx jest DataSourceBatchFuzz
 *
 * BATCH_FUZZ_FIRST_SEED sets the first one (1 by default). To replay one seed:
 *
 *   BATCH_FUZZ_FIRST_SEED=17 BATCH_FUZZ_SEEDS=1 npx jest DataSourceBatchFuzz
 *
 * The development warning API006, for an insert next to a row that is not
 * there, is counted too: once for each insert that `Rows` doesn't add. The
 * warning itself is replaced by a counter, so nothing is written to the
 * console (it would be written only once for each data source).
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { DataSource } from './index';
import type { DataSourceApi } from './types';
import { warnAboutMissingInsertAnchor } from '../../devChecks/insertChecks';

jest.mock('../../devChecks/insertChecks', () => ({
  ...jest.requireActual('../../devChecks/insertChecks'),
  warnAboutMissingInsertAnchor: jest.fn(),
}));

const missingAnchorWarnings = () =>
  (warnAboutMissingInsertAnchor as jest.Mock).mock.calls.length;

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SEEDS = Number(process.env.BATCH_FUZZ_SEEDS) || 300;
const FIRST_SEED = Number(process.env.BATCH_FUZZ_FIRST_SEED) || 1;

type Person = {
  id: number;
  name: string;
  age: number;
};

type Where =
  | { position: 'start' }
  | { position: 'end' }
  | { position: 'before' | 'after'; primaryKey: number };

/**
 * The rows the calls give, worked out with an array: a row removed stays in
 * it, hidden, until the batch is committed, so a row inserted next to it takes
 * its place. Committed after each call, it gives what one at a time gives.
 */
class Rows {
  // removed: 0 for a row there, or the order in which it was removed
  private slots: { row: Person; removed: number }[];
  private removals = 0;
  // a row was inserted next to a row removed in the same batch
  insertedNextToRemoved = false;
  // the inserts of rows next to a row that is not there, which add nothing:
  // committed, and since the last commit (a replace-all in the same batch
  // drops those calls)
  private notAddedCommitted = 0;
  private notAddedInBatch = 0;

  constructor(data: Person[]) {
    this.slots = data.map((row) => ({ row, removed: 0 }));
  }

  private there(id: number) {
    return this.slots.find((slot) => !slot.removed && slot.row.id === id);
  }

  private lastRemoved(id: number) {
    let result: { row: Person; removed: number } | undefined;
    this.slots.forEach((slot) => {
      if (
        slot.removed &&
        slot.row.id === id &&
        (!result || slot.removed > result.removed)
      ) {
        result = slot;
      }
    });
    return result;
  }

  rows() {
    return this.slots.filter((slot) => !slot.removed).map((slot) => slot.row);
  }

  commit() {
    this.slots = this.slots.filter((slot) => !slot.removed);
    this.notAddedCommitted += this.notAddedInBatch;
    this.notAddedInBatch = 0;
  }

  // the inserts that get the development warning API006
  notAdded() {
    return this.notAddedCommitted + this.notAddedInBatch;
  }

  insert(rows: Person[], where: Where) {
    let index: number;
    if (where.position === 'start') {
      index = 0;
    } else if (where.position === 'end') {
      index = this.slots.length;
    } else {
      let anchor = this.there(where.primaryKey);
      if (!anchor) {
        anchor = this.lastRemoved(where.primaryKey);
        if (anchor && rows.length) {
          this.insertedNextToRemoved = true;
        }
      }
      if (anchor) {
        index =
          this.slots.indexOf(anchor) + (where.position === 'after' ? 1 : 0);
      } else if (this.rows().length) {
        // next to a row that is not there: not added
        if (rows.length) {
          this.notAddedInBatch++;
        }
        return;
      } else {
        // there are no rows: it is added
        index = this.slots.length;
      }
    }
    this.slots.splice(index, 0, ...rows.map((row) => ({ row, removed: 0 })));
  }

  update(data: Partial<Person>) {
    const slot = this.there(data.id!);
    if (slot) {
      slot.row = { ...slot.row, ...data };
    }
  }

  remove(id: number) {
    const slot = this.there(id);
    if (slot) {
      slot.removed = ++this.removals;
    }
  }

  replaceAll(rows: Person[]) {
    this.slots = rows.map((row) => ({ row, removed: 0 }));
    this.notAddedInBatch = 0;
  }

  byPrimaryKey(ids: number[]) {
    return ids.map((id) => [id, this.there(id)?.row ?? null]);
  }
}

type Call = {
  // the call, as code, to print a failing seed
  code: string;
  run: (api: DataSourceApi<Person>, inBatch: boolean) => void;
  // the same call on the rows worked out here
  model: (rows: Rows) => void;
  // in a batch, it commits the calls made so far
  flush: boolean;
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
 * (`ids`), so a row added has a primary key that is not used by a row there,
 * or by a row there in the batch (`idsInBatch`).
 */
function nextCall(
  random: () => number,
  ids: number[],
  idsInBatch: Set<number>,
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
    const free = idsNotThere.filter((id) => !idsInBatch.has(id));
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
  const position = (): Where => {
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

  const call = (
    code: string,
    run: Call['run'],
    model: Call['model'],
  ): Call => ({ code: `${code}${withFlush}`, run, model, flush });

  const kind = int(12);
  switch (kind) {
    case 0: {
      const [row] = newRows(1);
      return call(
        `api.addData(${json(row)})`,
        (api, inBatch) => api.addData(row, options()(inBatch)),
        (rows) => rows.insert([row], { position: 'end' }),
      );
    }
    case 1: {
      const rows = newRows(int(4));
      return call(
        `api.addDataArray(${json(rows)})`,
        (api, inBatch) => api.addDataArray(rows, options()(inBatch)),
        (model) => model.insert(rows, { position: 'end' }),
      );
    }
    case 2:
    case 3: {
      const [row] = newRows(1);
      const where = position();
      return call(
        `api.insertData(${json(row)}, ${json(where)})`,
        (api, inBatch) => api.insertData(row, options(where)(inBatch)),
        (rows) => rows.insert([row], where),
      );
    }
    case 4:
    case 5: {
      const rows = newRows(int(4));
      const where = position();
      return call(
        `api.insertDataArray(${json(rows)}, ${json(where)})`,
        (api, inBatch) => api.insertDataArray(rows, options(where)(inBatch)),
        (model) => model.insert(rows, where),
      );
    }
    case 6: {
      const data = change(someId());
      return call(
        `api.updateData(${json(data)})`,
        (api, inBatch) => api.updateData(data, options()(inBatch)),
        (rows) => rows.update(data),
      );
    }
    case 7: {
      const data = freeze(someIds(3).map(change));
      return call(
        `api.updateDataArray(${json(data)})`,
        (api, inBatch) => api.updateDataArray(data, options()(inBatch)),
        (rows) => data.forEach((item) => rows.update(item)),
      );
    }
    case 8: {
      const id = someId();
      if (random() < 0.5) {
        return call(
          `api.removeDataByPrimaryKey(${id})`,
          (api, inBatch) => api.removeDataByPrimaryKey(id, options()(inBatch)),
          (rows) => rows.remove(id),
        );
      }
      const row = person(id);
      return call(
        `api.removeData(${json(row)})`,
        (api, inBatch) => api.removeData(row, options()(inBatch)),
        (rows) => rows.remove(id),
      );
    }
    case 9: {
      const ids = someIds(3);
      if (random() < 0.5) {
        return call(
          `api.removeDataArrayByPrimaryKeys(${json(ids)})`,
          (api, inBatch) =>
            api.removeDataArrayByPrimaryKeys(ids, options()(inBatch)),
          (rows) => ids.forEach((id) => rows.remove(id)),
        );
      }
      const rows = freeze(ids.map(person));
      return call(
        `api.removeDataArray(${json(rows)})`,
        (api, inBatch) => api.removeDataArray(rows, options()(inBatch)),
        (model) => ids.forEach((id) => model.remove(id)),
      );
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
      return call(
        `api.replaceAllData(${json(rows)})`,
        (api, inBatch) => api.replaceAllData(rows, options()(inBatch)),
        (model) => model.replaceAll(rows),
      );
    }
    default: {
      // an insert next to a row there, more often than the other calls
      const rows = newRows(1 + int(2));
      const where = freeze({
        position: random() < 0.5 ? 'before' : 'after',
        primaryKey: ids.length ? pick(ids) : someId(),
      } as const);
      return call(
        `api.insertDataArray(${json(rows)}, ${json(where)})`,
        (api, inBatch) => api.insertDataArray(rows, options(where)(inBatch)),
        (model) => model.insert(rows, where),
      );
    }
  }
}

type Result = {
  rows: Person[];
  byPrimaryKey: any[];
  // the times API006 was reported
  warnings: number;
};

type Failure = {
  seed: number;
  data: Person[];
  calls: string[];
  // what is wrong
  problem: string;
  oneAtATime: Result;
  inOneBatch: Result;
  // the rows worked out here, for the batch
  expectedInOneBatch: Result;
};

type SeedResult = {
  failure: Failure | null;
  // the batch has a row inserted next to a row removed in it
  insertedNextToRemoved: boolean;
  // the times API006 was reported: one at a time, and in one batch
  warnings: [number, number];
};

async function runSeed(seed: number): Promise<SeedResult> {
  const random = randomGenerator(seed);
  const int = (max: number) => Math.floor(random() * max);

  const data = freeze(Array.from({ length: int(5) }, (_, i) => person(i + 1)));
  const usedIds = new Set(data.map((row) => row.id));
  let lastId = data.length;
  const newId = () => ++lastId;

  // the rows worked out here: one at a time, and in one batch
  const oneAtATimeRows = new Rows(data);
  const inOneBatchRows = new Rows(data);

  // one at a time: each call is made, then committed
  let warningsBefore = missingAnchorWarnings();
  const oneAtATime = await mountDataSource(data);
  const calls: Call[] = [];
  const callCount = 1 + int(8);
  for (let i = 0; i < callCount; i++) {
    const ids = oneAtATime.rows().map((row) => row.id);
    const idsInBatch = new Set(inOneBatchRows.rows().map((row) => row.id));
    const call = nextCall(random, ids, idsInBatch, usedIds, newId);
    calls.push(call);
    oneAtATime.run([call], false);

    call.model(oneAtATimeRows);
    oneAtATimeRows.commit();
    call.model(inOneBatchRows);
    if (call.flush) {
      inOneBatchRows.commit();
    }
  }
  const ids = Array.from(usedIds).sort((a, b) => a - b);
  const oneAtATimeResult: Result = {
    rows: oneAtATime.rows(),
    byPrimaryKey: oneAtATime.byPrimaryKey(ids),
    warnings: missingAnchorWarnings() - warningsBefore,
  };
  oneAtATime.unmount();

  // the same calls in one batch
  warningsBefore = missingAnchorWarnings();
  const inOneBatch = await mountDataSource(data);
  inOneBatch.run(calls, true);
  const inOneBatchResult: Result = {
    rows: inOneBatch.rows(),
    byPrimaryKey: inOneBatch.byPrimaryKey(ids),
    warnings: missingAnchorWarnings() - warningsBefore,
  };
  inOneBatch.unmount();

  const expectedOneAtATime: Result = {
    rows: oneAtATimeRows.rows(),
    byPrimaryKey: oneAtATimeRows.byPrimaryKey(ids),
    warnings: oneAtATimeRows.notAdded(),
  };
  const expectedInOneBatch: Result = {
    rows: inOneBatchRows.rows(),
    byPrimaryKey: inOneBatchRows.byPrimaryKey(ids),
    warnings: inOneBatchRows.notAdded(),
  };
  const insertedNextToRemoved = inOneBatchRows.insertedNextToRemoved;
  // the rows, without the warnings
  const rowsOf = ({ rows, byPrimaryKey }: Result) =>
    json({ rows, byPrimaryKey });

  const problem =
    rowsOf(oneAtATimeResult) !== rowsOf(expectedOneAtATime)
      ? 'one at a time is not what the rows worked out here give'
      : rowsOf(inOneBatchResult) !== rowsOf(expectedInOneBatch)
      ? 'in one batch is not what the rows worked out here give'
      : !insertedNextToRemoved &&
        rowsOf(inOneBatchResult) !== rowsOf(oneAtATimeResult)
      ? 'in one batch is not what one at a time gives'
      : oneAtATimeResult.warnings !== expectedOneAtATime.warnings
      ? `one at a time, API006 was reported ${oneAtATimeResult.warnings} times for ${expectedOneAtATime.warnings} inserts next to a row that is not there`
      : inOneBatchResult.warnings !== expectedInOneBatch.warnings
      ? `in one batch, API006 was reported ${inOneBatchResult.warnings} times for ${expectedInOneBatch.warnings} inserts next to a row that is not there`
      : null;

  return {
    insertedNextToRemoved,
    warnings: [oneAtATimeResult.warnings, inOneBatchResult.warnings],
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

describe('DataSource api, random changes in one batch', () => {
  test(`give the same rows as one at a time, but next to a removed row (${SEEDS} seeds from ${FIRST_SEED})`, async () => {
    // nothing else is written to the console
    const consoleWarn = jest.spyOn(console, 'warn');
    const consoleError = jest.spyOn(console, 'error');

    const failures: Failure[] = [];
    let insertedNextToRemoved = 0;
    // API006: the seeds with a warning, and the warnings, one at a time and
    // in one batch
    const seedsWithWarnings = [0, 0];
    const warnings = [0, 0];
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed++) {
      const result = await runSeed(seed);
      if (result.failure) {
        failures.push(result.failure);
      }
      if (result.insertedNextToRemoved) {
        insertedNextToRemoved++;
      }
      result.warnings.forEach((count, index) => {
        warnings[index] += count;
        if (count) {
          seedsWithWarnings[index]++;
        }
      });
    }

    if (process.env.BATCH_FUZZ_SEEDS) {
      // eslint-disable-next-line no-console
      console.log(
        `${SEEDS} seeds from ${FIRST_SEED}: ${failures.length} differ; ${insertedNextToRemoved} have a row inserted next to a row removed in the batch; API006 one at a time: ${warnings[0]} in ${seedsWithWarnings[0]} seeds, in one batch: ${warnings[1]} in ${seedsWithWarnings[1]} seeds`,
      );
    }
    if (failures.length) {
      const ids = (result: Result) =>
        json(result.rows.map((row: Person) => row.id));
      const show = (failure: Failure) =>
        [
          `seed ${failure.seed}, data ${json(failure.data)}: ${
            failure.problem
          }`,
          ...failure.calls.map((call) => `  ${call}`),
          `  one at a time:          ${ids(failure.oneAtATime)}`,
          `  in one batch:           ${ids(failure.inOneBatch)}`,
          `  in one batch, expected: ${ids(failure.expectedInOneBatch)}`,
          `  API006: ${failure.oneAtATime.warnings} one at a time, ${failure.inOneBatch.warnings} in one batch (expected ${failure.expectedInOneBatch.warnings})`,
        ].join('\n');
      throw new Error(
        `${failures.length} of ${SEEDS} seeds differ: ${failures
          .map((failure) => failure.seed)
          .slice(0, 50)
          .join(', ')}\n\n${failures.slice(0, 5).map(show).join('\n\n')}`,
      );
    }

    expect(consoleWarn).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();

    // the fixed seeds (from 1, at least 300 of them) have some inserts next
    // to a row that is not there; a seed replayed alone may have none
    if (FIRST_SEED === 1 && SEEDS >= 300) {
      expect(warnings[0]).toBeGreaterThan(0);
      expect(warnings[1]).toBeGreaterThan(0);
    }
  }, 600_000);
});

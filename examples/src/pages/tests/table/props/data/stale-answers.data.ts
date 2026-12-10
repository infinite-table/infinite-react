/**
 * A data function whose answers the test sends: the first one (no sort)
 * comes right away, the others when the test calls `resolveCalls(dir)` or
 * `resolveFirstCall(dir)`, in the order it wants. The pages replace the
 * data function with an equivalent one when the test calls
 * `newDataFunction()`. Shared by the React, Vue and Angular pages.
 */
export type Row = { id: number; name: string; age: number };

const rows: Row[] = [
  { id: 1, name: 'Bob', age: 30 },
  { id: 2, name: 'Alice', age: 10 },
  { id: 3, name: 'Carol', age: 50 },
  { id: 4, name: 'Dan', age: 20 },
  { id: 5, name: 'Eve', age: 40 },
];

type Call = { dir: 1 | -1; done: boolean; send: () => void };

const globals = globalThis as any;
const calls: Call[] = [];

globals.dataCalls = calls;
globals.resolveCalls = (dir: 1 | -1) => {
  calls
    .filter((call) => !call.done && call.dir === dir)
    .forEach((call) => {
      call.done = true;
      call.send();
    });
};

globals.resolveFirstCall = (dir: 1 | -1) => {
  const call = calls.find((call) => !call.done && call.dir === dir);
  if (call) {
    call.done = true;
    call.send();
  }
};

export const makeData = () => (params: { sortInfo?: any }) => data(params);

export const data = ({ sortInfo }: { sortInfo?: any }): Promise<Row[]> => {
  const info = Array.isArray(sortInfo) ? sortInfo[0] : sortInfo;
  const dir: 0 | 1 | -1 = info ? info.dir : 0;
  if (!dir) {
    return Promise.resolve(rows);
  }
  const answer = [...rows].sort((a, b) => dir * (a.age - b.age));
  return new Promise((resolve) => {
    calls.push({ dir, done: false, send: () => resolve(answer) });
  });
};

export const columns = {
  id: { field: 'id' as const, type: 'number' },
  name: { field: 'name' as const },
  age: { field: 'age' as const, type: 'number' },
};

export const shouldReloadData = { sortInfo: true };

export const domProps = { style: { height: '80vh' } };

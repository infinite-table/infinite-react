/**
 * A lazily loaded data function whose answers the test sends: the batches
 * of the first load (no sort) come right away, the others when the test
 * calls `resolveCalls(dir)`, in the order it wants. Shared by the React,
 * Vue and Angular pages.
 */
export type Row = { id: number; name: string };

const rowCount = 100;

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

// the ids in the order of the sort: 1 to 100, 100 to 1, or mixed when unsorted
const idAt = (index: number, dir: 0 | 1 | -1) => {
  if (dir === 1) {
    return index + 1;
  }
  if (dir === -1) {
    return rowCount - index;
  }
  return ((index * 37) % rowCount) + 1;
};

export const data = ({
  sortInfo,
  lazyLoadStartIndex = 0,
  lazyLoadBatchSize = rowCount,
}: {
  sortInfo?: any;
  lazyLoadStartIndex?: number;
  lazyLoadBatchSize?: number;
}) => {
  const info = Array.isArray(sortInfo) ? sortInfo[0] : sortInfo;
  const dir: 0 | 1 | -1 = info ? info.dir : 0;

  const end = Math.min(lazyLoadStartIndex + lazyLoadBatchSize, rowCount);
  const rows: Row[] = [];
  for (let index = lazyLoadStartIndex; index < end; index++) {
    const id = idAt(index, dir);
    rows.push({ id, name: `Row ${id}` });
  }
  const answer = { data: rows, totalCount: rowCount };

  if (!dir) {
    return Promise.resolve(answer);
  }
  return new Promise<typeof answer>((resolve) => {
    calls.push({ dir, done: false, send: () => resolve(answer) });
  });
};

export const columns = {
  id: { field: 'id' as const, type: 'number' },
  name: { field: 'name' as const },
};

export const lazyLoad = { batchSize: 20 };

export const domProps = { style: { height: '80vh' } };

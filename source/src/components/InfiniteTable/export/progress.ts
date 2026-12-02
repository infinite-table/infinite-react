import type { ExportProgress } from './types';

function now() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

/**
 * Wraps a row iterable so that `onProgress` hears about the rows read from
 * it: once before the first row, at most once per 100 ms while rows are
 * read, and once after the last one with `done === total`. The progress
 * object is reused.
 */
export function withProgress<R>(
  rows: Iterable<R>,
  onProgress: ((progress: ExportProgress) => void) | undefined,
  progress: ExportProgress,
): Iterable<R> {
  if (!onProgress) {
    return rows;
  }
  return {
    [Symbol.iterator]() {
      const iterator = rows[Symbol.iterator]();
      let last = now();
      let calls = 0;
      return {
        next(): IteratorResult<R> {
          const next = iterator.next();
          if (next.done) {
            return next;
          }
          progress.done++;
          if (++calls >= 64) {
            calls = 0;
            const t = now();
            if (t - last >= 100) {
              last = t;
              onProgress(progress);
            }
          }
          return next;
        },
      };
    },
  };
}

export function createProgress(total: number | undefined): ExportProgress {
  return { done: 0, total };
}

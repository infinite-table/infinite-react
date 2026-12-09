// in `firstDifference`: the two neighbours are equal at every sort level
const EQUAL = 255;

/**
 * Re-sorts an array that is already sorted, for the same sort with some of
 * the directions flipped (a column going from ascending to descending) -
 * without sorting again.
 *
 * In a sorted array, the rows that are equal at a sort level are next to each
 * other. So flipping the direction of a level only reverses the order of those
 * groups of rows, at that level - and comparing each row with the next one
 * (once, instead of the ~20 comparisons per row of a sort of 1,000,000 rows)
 * finds where the groups start. Rows that are equal at all the levels keep the
 * order they have, as in a stable sort. The result is the order that a stable
 * sort with the new directions gives for the array that `sorted` was sorted
 * from.
 *
 * `compareFns` are the comparators of the sort levels, in order, with the
 * directions that `sorted` is sorted in, and `flipped` tells which of the
 * levels change direction. The rows are written to `target`, another array of
 * the same length.
 *
 * Returns false, with `target` untouched, when `sorted` turns out not to be
 * in the order of `compareFns` (the values changed since, or a comparator
 * gives NaN, for example for undefined values in a number column) - the
 * caller then has to sort.
 */
export function flipSortDirs<T>(
  sorted: T[],
  compareFns: ((first: T, second: T) => number)[],
  flipped: boolean[],
  target: T[],
): boolean {
  const len = sorted.length;
  const levelCount = compareFns.length;

  if (levelCount >= EQUAL || target === sorted || target.length !== len) {
    return false;
  }

  // firstDifference[i] = the first sort level at which sorted[i - 1] and
  // sorted[i] differ, so the level at which a new group starts at i
  const firstDifference = new Uint8Array(len);

  for (let i = 1; i < len; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];

    let level = 0;
    for (; level < levelCount; level++) {
      const result = compareFns[level](previous, current);

      if (result === 0) {
        continue;
      }
      if (result < 0) {
        break;
      }
      // the previous row is after the current one, or the result is NaN
      return false;
    }

    firstDifference[i] = level === levelCount ? EQUAL : level;
  }

  let lastFlippedLevel = -1;
  for (let level = 0; level < levelCount; level++) {
    if (flipped[level]) {
      lastFlippedLevel = level;
    }
  }

  let targetIndex = 0;

  // writes the rows from start to end (which are equal at the levels before
  // `level`), in their new order
  const write = (start: number, end: number, level: number) => {
    if (level > lastFlippedLevel) {
      // these rows keep their order
      for (let i = start; i < end; i++) {
        target[targetIndex++] = sorted[i];
      }
      return;
    }

    if (flipped[level]) {
      // the rows of a group keep their order when no level after this one
      // is flipped, so they are copied here: most often every row is a
      // group, and a function call for each would take longer than the copy
      const keepGroupOrder = level === lastFlippedLevel;

      let groupEnd = end;
      for (let i = end - 1; i >= start; i--) {
        if (i === start || firstDifference[i] === level) {
          if (keepGroupOrder) {
            for (let j = i; j < groupEnd; j++) {
              target[targetIndex++] = sorted[j];
            }
          } else {
            write(i, groupEnd, level + 1);
          }
          groupEnd = i;
        }
      }
      return;
    }

    let groupStart = start;
    for (let i = start + 1; i <= end; i++) {
      if (i === end || firstDifference[i] === level) {
        write(groupStart, i, level + 1);
        groupStart = i;
      }
    }
  };

  write(0, len, 0);

  return true;
}

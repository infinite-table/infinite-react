// in `firstDifference`: the two neighbours are equal at every sort level
const EQUAL = 255;

/**
 * A sort level whose value is read from each row once and carried forward to
 * the next comparison, avoiding repeated property lookups, coercions and
 * `valueGetter` calls on adjacent rows.
 */
export type FlipSortValueLevel<T> = {
  read: (item: T) => any;
  compare: (first: any, second: any) => number;
};

export type FlipSortLevel<T> =
  | ((first: T, second: T) => number)
  | FlipSortValueLevel<T>;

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
 * `levels` are the comparators (or `{ read, compare }` value levels) of the
 * sort levels, in order, with the directions that `sorted` is sorted in, and
 * `flipped` tells which of the levels change direction. The rows are written
 * to `target`, another array of the same length.
 *
 * Returns false, with `target` untouched, when `sorted` turns out not to be
 * in the order of `levels` (the values changed since, or a comparator gives
 * NaN, for example for undefined values in a number column) - the caller then
 * has to sort.
 */
export function flipSortDirs<T>(
  sorted: T[],
  levels: FlipSortLevel<T>[],
  flipped: boolean[],
  target: T[],
): boolean {
  const len = sorted.length;
  const levelCount = levels.length;

  if (levelCount >= EQUAL || target === sorted || target.length !== len) {
    return false;
  }

  if (len < 2) {
    if (len === 1) {
      target[0] = sorted[0];
    }
    return true;
  }

  // firstDifference[i] = the first sort level at which sorted[i - 1] and
  // sorted[i] differ, so the level at which a new group starts at i
  const firstDifference = new Uint8Array(len);

  if (levelCount === 1) {
    const level0 = levels[0];
    let hasEqual = false;

    if (typeof level0 === 'function') {
      for (let i = 1; i < len; i++) {
        const result = level0(sorted[i - 1], sorted[i]);
        if (result < 0) {
          continue;
        }
        if (result === 0) {
          firstDifference[i] = EQUAL;
          hasEqual = true;
          continue;
        }
        return false;
      }
    } else {
      const { read, compare } = level0;
      let prevValue = read(sorted[0]);
      for (let i = 1; i < len; i++) {
        const currValue = read(sorted[i]);
        const result = compare(prevValue, currValue);
        if (result < 0) {
          prevValue = currValue;
          continue;
        }
        if (result === 0) {
          firstDifference[i] = EQUAL;
          hasEqual = true;
          prevValue = currValue;
          continue;
        }
        return false;
      }
    }

    if (!flipped[0]) {
      for (let i = 0; i < len; i++) {
        target[i] = sorted[i];
      }
    } else if (!hasEqual) {
      for (let i = 0; i < len; i++) {
        target[i] = sorted[len - 1 - i];
      }
    } else {
      let targetIndex = 0;
      let groupEnd = len;
      for (let i = len - 1; i >= 0; i--) {
        if (i === 0 || firstDifference[i] === 0) {
          for (let j = i; j < groupEnd; j++) {
            target[targetIndex++] = sorted[j];
          }
          groupEnd = i;
        }
      }
    }

    return true;
  }

  // Carry-forward 1-element cache per level: at level `l`, `cachedIndex[l]`
  // holds the last row index whose value was read, so each row is read at most
  // once at level 0 and at most once across runs of ties at deeper levels.
  const cachedIndex = new Int32Array(levelCount);
  cachedIndex.fill(-1);
  const cachedValue: any[] = new Array(levelCount);

  for (let i = 1; i < len; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];

    let level = 0;
    for (; level < levelCount; level++) {
      const levelSpec = levels[level];
      let result: number;

      if (typeof levelSpec === 'function') {
        result = levelSpec(previous, current);
      } else {
        const { read, compare } = levelSpec;
        const a =
          cachedIndex[level] === i - 1 ? cachedValue[level] : read(previous);
        const b = read(current);
        cachedIndex[level] = i;
        cachedValue[level] = b;
        result = compare(a, b);
      }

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

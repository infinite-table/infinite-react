import type { PerfMarker } from '../devTools/PerfMarker';
import { treeTraverse } from '../groupAndPivot/treeUtils';
import { flipSortDirs } from './flipSortDirs';
import { sortByNumber, SORT_BY_NUMBER_MIN_LENGTH } from './sortByNumber';
import TYPES, {
  compareSortTimes,
  createDateComparatorForOneSort,
  dateComparator,
  numberComparator,
  toSortTime,
} from './sortTypes';
import { devWarning } from '../../devChecks/devWarning';

export type SortDir = 1 | -1;

export type MultisortInfo<T> = {
  /**
   * The sorting direction
   */
  dir: SortDir;

  /**
   * for now 'string' and 'number' are known types, meaning they have
   * sort functions already implemented
   */
  type?: string | string[];

  fn?: (a: any, b: any) => number;

  /**
   * a property whose value to use for sorting on the array items
   */
  field?: keyof T;

  /**
   * or a function to retrieve the item value to use for sorting
   */
  valueGetter?: (item: T) => any;
};

export type MultisortInfoAllowMultipleFields<T> = Omit<
  MultisortInfo<T>,
  'field'
> & {
  field?: keyof T | (keyof T | ((item: T) => any))[];
};

export interface MultisortFn<T> {
  (sortInfo: MultisortInfo<T>[], array: T[]): T[];
  knownTypes: {
    [key: string]: (first: T, second: T) => number;
  };
}

function toPlainSortInfo<T>(
  sortInfo: MultisortInfoAllowMultipleFields<T>[],
): MultisortInfo<T>[] {
  const plainSortInfo = sortInfo
    .map((sortInfo) => {
      if (Array.isArray(sortInfo.field)) {
        return sortInfo.field.map((field, index) => {
          // the sort type will most likely also
          // be an array of the same length
          // so make sure to also get the associated sort type
          let type = Array.isArray(sortInfo.type)
            ? sortInfo.type[index] ?? sortInfo.type[0]
            : sortInfo.type;

          if (typeof field === 'function') {
            const result = {
              ...sortInfo,
              valueGetter: field,
              field: undefined,
              type,
            };
            return result;
          }

          const result = { ...sortInfo, type, field };
          return result;
        });
      }

      return sortInfo as MultisortInfo<T>;
    })
    .flat();

  return plainSortInfo;
}

export type MultisortOptions<T> = {
  marker?: PerfMarker;
  get?: (item: any) => T;
  /**
   * The last sort of the same items (in the same order as in `array`): the
   * sort info it was done with and the array it gave.
   *
   * When `sortInfo` only differs from the sort info of the last sort in the
   * direction of some of the sorts (the same fields, types and functions, in
   * the same order - the usual case being a click on the header of a sorted
   * column), the items are not sorted again: the order of the last sort is
   * reused, with one comparison per item - see flipSortDirs. The result is
   * the same as without this option.
   *
   * That the two arrays have the same items is not checked (it would take
   * about as long as what this saves): with the sort of other items, the
   * result has those items.
   *
   * Not used together with `get`.
   */
  lastSort?: {
    sortInfo: MultisortInfoAllowMultipleFields<T>[];
    array: T[];
  };
};

export const multisort = <T>(
  sortInfo: MultisortInfoAllowMultipleFields<T>[],
  array: T[],
  options?: MultisortOptions<T> | ((item: any) => T),
): T[] => {
  const get = typeof options === 'function' ? options : options?.get;
  const { marker, lastSort } =
    options && typeof options === 'object'
      ? options
      : ({} as MultisortOptions<T>);

  if (marker) {
    marker.start();
  }

  const plainSortInfo = toPlainSortInfo(sortInfo);

  // a big array sorted by a number column is sorted without a comparator,
  // which is even faster than reusing the order of the last sort
  if (
    !sortByNumberIfPossible(plainSortInfo, array, get) &&
    !(lastSort && !get && sortFromLastSort(plainSortInfo, array, lastSort)) &&
    !sortWithDateTimes(plainSortInfo, array, get)
  ) {
    array.sort(getMultisortFunction<T>(plainSortInfo, get));
  }

  if (marker) {
    marker.end();
  }

  return array;
};

/**
 * Puts in `array` the items of the last sort, in the order of `sortInfo` -
 * see the `lastSort` option of multisort.
 *
 * Returns false, with `array` untouched, when the order of the last sort
 * cannot be reused.
 */
function sortFromLastSort<T>(
  sortInfo: MultisortInfo<T>[],
  array: T[],
  lastSort: NonNullable<MultisortOptions<T>['lastSort']>,
): boolean {
  const lastSortInfo = toPlainSortInfo(lastSort.sortInfo);

  if (!sortInfo.length || sortInfo.length !== lastSortInfo.length) {
    return false;
  }

  const flipped: boolean[] = [];

  for (let i = 0; i < sortInfo.length; i++) {
    const last = lastSortInfo[i];
    const current = sortInfo[i];
    const lastDir = Math.sign(last.dir);
    const dir = Math.sign(current.dir);

    if (
      !lastDir ||
      !dir ||
      last.field !== current.field ||
      last.valueGetter !== current.valueGetter ||
      last.fn !== current.fn ||
      getSortType(last) !== getSortType(current)
    ) {
      return false;
    }

    flipped.push(lastDir !== dir);
  }

  // no direction is 0, so there is a function for every sort
  const compareFns = getSortFunctions(lastSortInfo) as ((
    first: T,
    second: T,
  ) => number)[];

  return flipSortDirs(lastSort.array, compareFns, flipped, array);
}

function getSortType<T>(info: MultisortInfo<T>) {
  return Array.isArray(info.type) ? info.type[0] : info.type;
}

export type NestedMultiSortOptions<T> = {
  get?: (item: any) => T;
  nodesKey: string;
  isLeafNode?: (item: T) => boolean;
  getNodeChildren?: (item: T) => null | T[];
  toKey: (item: T) => any;
  depthFirst?: boolean;
  inplace?: boolean;
  marker?: PerfMarker;
};
export const multisortNested = <T>(
  sortInfo: MultisortInfoAllowMultipleFields<T>[],
  array: T[],
  options: NestedMultiSortOptions<T>,
): T[] => {
  const { marker } = options;
  if (marker) {
    marker.start();
  }

  const sortFn = getMultisortFunction<T>(
    toPlainSortInfo(sortInfo),
    options.get,
  );

  const depthFirst = options.depthFirst ?? false;
  const inplace = options.inplace ?? false;

  if (!depthFirst) {
    if (inplace) {
      array.sort(sortFn);
    } else {
      array = [...array].sort(sortFn);
    }
  }

  const { nodesKey, toKey } = options;

  const getNodeChildren = (node: T) => {
    return node[nodesKey as keyof T] as any as T[] | null;
  };

  const isLeafNode = (node: T) => {
    return node[nodesKey as keyof T] === undefined;
  };

  treeTraverse(
    {
      isLeafNode: options.isLeafNode ?? isLeafNode,
      getNodeChildren: options.getNodeChildren ?? getNodeChildren,
      toKey,
    },
    {
      onParentNode: (item, next, children) => {
        if (depthFirst) {
          next();
        }

        if (Array.isArray(children)) {
          const res = inplace
            ? children.sort(sortFn)
            : [...children].sort(sortFn);

          //@ts-ignore
          item[nodesKey] = res;
        }

        if (!depthFirst) {
          next();
        }
      },
    },
    array,
  );

  if (depthFirst) {
    if (inplace) {
      array.sort(sortFn);
    } else {
      array = [...array].sort(sortFn);
    }
  }

  if (marker) {
    marker.end();
  }

  return array;
};

multisort.knownTypes = TYPES;

/**
 * A big array sorted by one column with the built-in number comparator can
 * be sorted without calling the comparator - see sortByNumber.
 *
 * Returns true if it sorted the array (in place, in the same order the
 * comparator would give).
 */
function sortByNumberIfPossible<T>(
  sortInfo: MultisortInfo<T>[],
  array: T[],
  get?: (item: any) => T,
): boolean {
  if (sortInfo.length !== 1 || array.length < SORT_BY_NUMBER_MIN_LENGTH) {
    return false;
  }

  const info = sortInfo[0];

  if (!info || info.fn || !info.type || (info.dir !== 1 && info.dir !== -1)) {
    return false;
  }

  const type = Array.isArray(info.type) ? info.type[0] : info.type;

  // the type could be overridden with a custom comparator
  if (multisort.knownTypes[type] !== numberComparator) {
    return false;
  }

  const { field, valueGetter } = info;

  return sortByNumber(
    array,
    (item: T) => {
      if (get) {
        item = get(item);
      }
      return valueGetter ? valueGetter(item) : field ? item[field] : item;
    },
    info.dir,
  );
}

function isDateSort<T>(info: MultisortInfo<T>): boolean {
  if (!info || info.fn || !info.type || !Math.sign(info.dir)) {
    return false;
  }
  const type = Array.isArray(info.type) ? info.type[0] : info.type;

  // the type could be overridden with a custom comparator
  return multisort.knownTypes[type] === dateComparator;
}

/**
 * A sort with the built-in date comparator reads the time of each value
 * once, before sorting: reading a date string takes much longer than
 * comparing two times, and a sort compares every value many times. The
 * indexes of the items are sorted, in the order the comparators would give
 * (a stable sort), then the items are put in that order.
 *
 * Returns false, with the array untouched, when no sort uses the date
 * comparator.
 */
function sortWithDateTimes<T>(
  sortInfo: MultisortInfo<T>[],
  array: T[],
  get?: (item: any) => T,
): boolean {
  const len = array.length;

  if (len < 2 || !sortInfo.some(isDateSort)) {
    return false;
  }

  // the items as the comparators see them
  const items = get ? array.map(get) : array;

  const compareFns: ((first: number, second: number) => number)[] = [];

  for (const info of sortInfo) {
    if (!isDateSort(info)) {
      const fn = getSingleSortFunction(info);
      if (fn) {
        compareFns.push((first, second) => fn(items[first], items[second]));
      }
      continue;
    }

    const { field, valueGetter } = info;
    const dir = info.dir < 0 ? -1 : 1;
    const times = new Float64Array(len);
    // the same date string is often in many rows
    const stringTimes = new Map<string, number>();

    for (let i = 0; i < len; i++) {
      const item = items[i];
      const value = valueGetter
        ? valueGetter(item)
        : field
        ? item[field]
        : item;

      if (typeof value === 'string') {
        let time = stringTimes.get(value);
        if (time === undefined) {
          time = toSortTime(value);
          stringTimes.set(value, time);
        }
        times[i] = time;
      } else {
        times[i] = toSortTime(value);
      }
    }

    compareFns.push((first, second) => {
      const result = compareSortTimes(times[first], times[second]);
      return result === 0 ? result : dir * result;
    });
  }

  const count = compareFns.length;
  const indexes: number[] = new Array(len);
  for (let i = 0; i < len; i++) {
    indexes[i] = i;
  }

  indexes.sort((first, second) => {
    for (let k = 0; k < count; k++) {
      const result = compareFns[k](first, second);
      if (result !== 0) {
        return result;
      }
    }
    return 0;
  });

  const original = array.slice();
  for (let i = 0; i < len; i++) {
    array[i] = original[indexes[i]];
  }

  return true;
}

const getSingleSortFunction = <T>(info: MultisortInfo<T>) => {
  if (!info) {
    return;
  }

  const field = info.field;
  const valueGetter = info.valueGetter;
  const dir = info.dir < 0 ? -1 : info.dir > 0 ? 1 : 0;

  if (!dir) {
    return;
  }

  let fn = info.fn;

  if (!fn && info.type) {
    const type = Array.isArray(info.type) ? info.type[0] : info.type;
    fn = multisort.knownTypes[type];
    if (__DEV_CHECKS__ && !fn) {
      devWarning({
        code: 'SORT001',
        message: `unknown sort type "${type}": the values are sorted as text.
Use one of ${Object.keys(multisort.knownTypes)
          .map((name) => `"${name}"`)
          .join(
            ', ',
          )}, or add "${type}" to the "sortTypes" of the DataSource, with the function that compares two values.`,
        about: String(type),
      });
    }
  }

  if (!fn) {
    fn = TYPES.string;
  }

  if (fn === dateComparator) {
    // the same order, with each date string read once in this sort
    fn = createDateComparatorForOneSort();
  }

  return (first: T, second: T) => {
    const a = valueGetter ? valueGetter(first) : field ? first[field] : first;
    const b = valueGetter
      ? valueGetter(second)
      : field
      ? second[field]
      : second;

    const result = fn!(a, b);
    return result === 0 ? result : dir * result;
  };
};

const getSortFunctions = <T>(sortInfo: MultisortInfo<T>[]) => {
  return sortInfo
    .map(getSingleSortFunction)
    .filter((fn) => fn instanceof Function);
};

const getMultisortFunction = <T>(
  sortInfo: MultisortInfo<T>[],
  get?: (item: any) => T,
) => {
  const fns = getSortFunctions<T>(sortInfo);

  return (first: T, second: T): number => {
    if (get) {
      first = get(first);
      second = get(second);
    }

    let result = 0;
    let i = 0;
    let fn;

    const len = fns.length;

    for (; i < len; i++) {
      fn = fns[i];
      if (!fn) {
        continue;
      }

      result = fn(first, second);

      if (result !== 0) {
        return result;
      }
    }

    return result;
  };
};

export { getMultisortFunction, getSortFunctions };

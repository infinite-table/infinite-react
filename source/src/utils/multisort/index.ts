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
    !sortWithValuesReadOnce(plainSortInfo, array, get)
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
  const flips = getSortDirFlips(sortInfo, toPlainSortInfo(lastSort.sortInfo));

  return (
    !!flips &&
    flipSortDirs(lastSort.array, flips.compareFns, flips.flipped, array)
  );
}

/**
 * When `sortInfo` only differs from `lastSortInfo` in the direction of some
 * of the sorts (the same fields, types and functions, in the same order): the
 * comparators of the last sort and which of its levels change direction - what
 * flipSortDirs needs to reuse the order of the last sort. Undefined otherwise.
 */
function getSortDirFlips<T>(
  sortInfo: MultisortInfo<T>[],
  lastSortInfo: MultisortInfo<T>[],
):
  | {
      compareFns: ((first: T, second: T) => number)[];
      flipped: boolean[];
    }
  | undefined {
  if (!sortInfo.length || sortInfo.length !== lastSortInfo.length) {
    return undefined;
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
      return undefined;
    }

    flipped.push(lastDir !== dir);
  }

  // no direction is 0, so there is a function for every sort
  const compareFns = getSortFunctions(lastSortInfo) as ((
    first: T,
    second: T,
  ) => number)[];

  return { compareFns, flipped };
}

function getSortType<T>(info: MultisortInfo<T>) {
  return Array.isArray(info.type) ? info.type[0] : info.type;
}

/**
 * A tree sorted on every level, as `sortTreeLevels` gives it: the sorted top
 * level, and the sorted children of every parent node, by node.
 */
export type SortedTreeLevels<T> = {
  array: T[];
  children: Map<T, T[]>;
};

/**
 * Sorts a tree on every level without changing it: the nodes, their children
 * arrays and the order in those arrays stay as they are (the tree can be
 * frozen). The order is in the arrays it returns - read the children of a
 * parent node from `children` (see `getSortedTreeNodeChildren`).
 */
export function sortTreeLevels<T>(
  sortInfo: MultisortInfoAllowMultipleFields<T>[],
  array: T[],
  options: {
    isLeafNode: (item: T) => boolean;
    getNodeChildren: (item: T) => null | T[];
    marker?: PerfMarker;
    /**
     * The last sort of the same tree (the same nodes, with the same children
     * arrays): the sort info it was done with and the sorted tree it gave.
     *
     * When `sortInfo` only differs from the sort info of the last sort in the
     * direction of some of the sorts, the levels are not sorted again: the
     * order of every level of the last sort is reused, as with the `lastSort`
     * option of multisort. The result is the same as without this option.
     */
    lastSort?: {
      sortInfo: MultisortInfoAllowMultipleFields<T>[];
      tree: SortedTreeLevels<T>;
    };
  },
): SortedTreeLevels<T> {
  const { isLeafNode, getNodeChildren, marker, lastSort } = options;

  if (marker) {
    marker.start();
  }

  const plainSortInfo = toPlainSortInfo(sortInfo);
  const canReadOnce = plainSortInfo.some(
    (info) => isDateSort(info) || isValueGetterSort(info),
  );
  let sortFn: ((first: T, second: T) => number) | undefined;
  const children = new Map<T, T[]>();

  const flips = lastSort
    ? getSortDirFlips(plainSortInfo, toPlainSortInfo(lastSort.sortInfo))
    : undefined;
  const lastChildren = flips ? lastSort!.tree.children : undefined;

  const sortLevel = (level: T[], lastSorted: T[] | undefined): T[] => {
    const sorted = level.slice();

    if (
      !flips ||
      !lastSorted ||
      !flipSortDirs(lastSorted, flips.compareFns, flips.flipped, sorted)
    ) {
      if (
        sorted.length > 1 &&
        !sortByNumberIfPossible(plainSortInfo, sorted) &&
        !(canReadOnce && sortWithValuesReadOnce(plainSortInfo, sorted))
      ) {
        if (!sortFn) {
          sortFn = getMultisortFunction<T>(plainSortInfo);
        }
        sorted.sort(sortFn);
      }
    }

    for (let i = 0, len = sorted.length; i < len; i++) {
      const item = sorted[i];
      if (isLeafNode(item)) {
        continue;
      }
      const nodeChildren = getNodeChildren(item);
      if (Array.isArray(nodeChildren)) {
        children.set(item, sortLevel(nodeChildren, lastChildren?.get(item)));
      }
    }

    return sorted;
  };

  const result = {
    array: sortLevel(array, flips ? lastSort!.tree.array : undefined),
    children,
  };

  if (marker) {
    marker.end();
  }

  return result;
}

/**
 * The children of a node, in the order of the sort: `getNodeChildren` for the
 * tree that `sortTreeLevels` sorted.
 */
export function getSortedTreeNodeChildren<T>(
  sorted: SortedTreeLevels<T>,
  getNodeChildren: (item: T) => null | T[],
): (item: T) => null | T[] {
  const { children } = sorted;
  return (item: T) => children.get(item) ?? getNodeChildren(item);
}

export type NestedMultiSortOptions<T> = {
  get?: (item: any) => T;
  nodesKey: string;
  isLeafNode?: (item: T) => boolean;
  getNodeChildren?: (item: T) => null | T[];
  toKey: (item: T) => any;
  depthFirst?: boolean;
  /**
   * With `inplace: true`, every array of the tree is sorted in place. With
   * `inplace: false` (the default), the top-level array is copied before it
   * is sorted, and the children of every parent node are sorted in a copy
   * that is assigned back onto the parent node (`node[nodesKey]`).
   *
   * The built-in sort of a `TreeDataSource` doesn't use this function: it
   * sorts copies of the arrays, and changes nothing in the data.
   */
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
 * Whether the values of this sort are read with a function, which is called
 * once per item before sorting - see sortWithValuesReadOnce.
 */
function isValueGetterSort<T>(info: MultisortInfo<T>): boolean {
  return !!info && !!info.valueGetter && !!Math.sign(info.dir);
}

/**
 * Sorts with the value of each item read once, before sorting, for the sorts
 * where reading the value is what takes the time:
 *
 * - a sort with the built-in date comparator: reading a date string takes
 *   much longer than comparing two times
 * - a sort with a value getter (a column with a `valueGetter`, a group column
 *   of a `groupBy` with one): the function is the code of the developer, and
 *   can be slow.
 *
 * A sort compares every value many times (about 30 times for 100,000 items),
 * and a comparator that reads the values would call the getter that often.
 * So the indexes of the items are sorted, in the order the comparators would
 * give (a stable sort), then the items are put in that order.
 *
 * Returns false, with the array untouched, when no sort uses the date
 * comparator or a value getter.
 */
function sortWithValuesReadOnce<T>(
  sortInfo: MultisortInfo<T>[],
  array: T[],
  get?: (item: any) => T,
): boolean {
  const len = array.length;

  if (
    len < 2 ||
    !sortInfo.some((info) => isDateSort(info) || isValueGetterSort(info))
  ) {
    return false;
  }

  // the items as the comparators see them
  const items = get ? array.map(get) : array;

  const compareFns: ((first: number, second: number) => number)[] = [];

  for (const info of sortInfo) {
    const isPrimary = compareFns.length === 0;

    if (!isDateSort(info)) {
      if (isValueGetterSort(info)) {
        const compareValues = getValueComparator(info)!;
        const getValue = info.valueGetter!;

        if (isPrimary) {
          const values: any[] = new Array(len);
          for (let i = 0; i < len; i++) {
            values[i] = getValue(items[i]);
          }
          compareFns.push((first, second) =>
            compareValues(values[first], values[second]),
          );
        } else {
          // secondary sort: only rows that tie on earlier levels are ever
          // compared, so read and cache each row's value on first use
          let values: any[] | undefined;
          let hasValue: Uint8Array | undefined;

          const readValue = (index: number) => {
            if (!values) {
              values = new Array(len);
              hasValue = new Uint8Array(len);
            }
            if (!hasValue![index]) {
              hasValue![index] = 1;
              values[index] = getValue(items[index]);
            }
            return values[index];
          };

          compareFns.push((first, second) =>
            compareValues(readValue(first), readValue(second)),
          );
        }
        continue;
      }
      const fn = getSingleSortFunction(info);
      if (fn) {
        compareFns.push((first, second) => fn(items[first], items[second]));
      }
      continue;
    }

    const { field, valueGetter } = info;
    const dir = info.dir < 0 ? -1 : 1;

    if (isPrimary) {
      const times = new Float64Array(len);
      // the same date string is often in many rows
      const stringTimes = new Map<string, number>();

      for (let i = 0; i < len; i++) {
        times[i] = readDateSortTime(items[i], field, valueGetter, stringTimes);
      }

      compareFns.push((first, second) => {
        const result = compareSortTimes(times[first], times[second]);
        return result === 0 ? result : dir * result;
      });
    } else {
      let times: Float64Array | undefined;
      let hasTime: Uint8Array | undefined;
      let stringTimes: Map<string, number> | undefined;

      const readTime = (index: number): number => {
        if (!times) {
          times = new Float64Array(len);
          hasTime = new Uint8Array(len);
          stringTimes = new Map();
        }
        if (!hasTime![index]) {
          hasTime![index] = 1;
          times[index] = readDateSortTime(
            items[index],
            field,
            valueGetter,
            stringTimes!,
          );
        }
        return times[index];
      };

      compareFns.push((first, second) => {
        const result = compareSortTimes(readTime(first), readTime(second));
        return result === 0 ? result : dir * result;
      });
    }
  }

  const count = compareFns.length;
  const indexes: number[] = new Array(len);
  for (let i = 0; i < len; i++) {
    indexes[i] = i;
  }

  indexes.sort(
    count === 1
      ? compareFns[0]
      : (first, second) => {
          for (let k = 0; k < count; k++) {
            const result = compareFns[k](first, second);
            if (result !== 0) {
              return result;
            }
          }
          return 0;
        },
  );

  const original = array.slice();
  for (let i = 0; i < len; i++) {
    array[i] = original[indexes[i]];
  }

  return true;
}

function readDateSortTime<T>(
  item: T,
  field: keyof T | undefined,
  valueGetter: ((item: T) => any) | undefined,
  stringTimes: Map<string, number>,
): number {
  const value = valueGetter ? valueGetter(item) : field ? item[field] : item;

  if (typeof value === 'string') {
    let time = stringTimes.get(value);
    if (time === undefined) {
      time = toSortTime(value);
      stringTimes.set(value, time);
    }
    return time;
  }

  return toSortTime(value);
}

/**
 * The function that compares two values of a sort, in the direction of the
 * sort. Undefined for a sort with no direction.
 */
const getValueComparator = <T>(
  info: MultisortInfo<T>,
): ((a: any, b: any) => number) | undefined => {
  if (!info) {
    return;
  }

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

  const compare = fn as (a: any, b: any) => number;

  return (a, b) => {
    const result = compare(a, b);
    return result === 0 ? result : dir * result;
  };
};

const getSingleSortFunction = <T>(info: MultisortInfo<T>) => {
  const compareValues = getValueComparator(info);

  if (!compareValues) {
    return;
  }

  const field = info.field;
  const valueGetter = info.valueGetter;

  return (first: T, second: T) => {
    const a = valueGetter ? valueGetter(first) : field ? first[field] : first;
    const b = valueGetter
      ? valueGetter(second)
      : field
      ? second[field]
      : second;

    return compareValues(a, b);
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

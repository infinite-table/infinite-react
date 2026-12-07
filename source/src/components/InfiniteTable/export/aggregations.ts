import type { ExcelAggregation } from './types';

/**
 * What Excel's SUBTOTAL functions read from a range of cells.
 */
export type AggregationStats = {
  sum: number;
  /**
   * Number cells.
   */
  count: number;
  /**
   * Non-empty cells of any type.
   */
  nonEmpty: number;
  min: number;
  max: number;
  /**
   * Leaf rows in the range.
   */
  leaves: number;
};

export function createStats(): AggregationStats {
  return {
    sum: 0,
    count: 0,
    nonEmpty: 0,
    min: Infinity,
    max: -Infinity,
    leaves: 0,
  };
}

export function addToStats(stats: AggregationStats, value: unknown) {
  stats.leaves++;
  if (value === null || value === undefined || value === '') {
    return;
  }
  stats.nonEmpty++;
  if (typeof value === 'number' && Number.isFinite(value)) {
    stats.count++;
    stats.sum += value;
    if (value < stats.min) {
      stats.min = value;
    }
    if (value > stats.max) {
      stats.max = value;
    }
  } else if (value instanceof Date && !isNaN(value.getTime())) {
    // a date cell is a number in Excel; its serial isn't known here, so it
    // counts but makes sums and extremes unverifiable
    stats.count++;
    stats.sum = NaN;
    stats.min = NaN;
    stats.max = NaN;
  }
}

export function foldStats(into: AggregationStats, from: AggregationStats) {
  into.sum += from.sum;
  into.count += from.count;
  into.nonEmpty += from.nonEmpty;
  into.leaves += from.leaves;
  if (from.min < into.min || Number.isNaN(from.min)) {
    into.min = from.min;
  }
  if (from.max > into.max || Number.isNaN(from.max)) {
    into.max = from.max;
  }
}

export const SUBTOTAL_CODES: Record<ExcelAggregation, number> = {
  average: 1,
  count: 2,
  countA: 3,
  max: 4,
  min: 5,
  sum: 9,
};

export const ALL_AGGREGATIONS: ExcelAggregation[] = [
  'sum',
  'average',
  'count',
  'countA',
  'min',
  'max',
];

/**
 * What Excel computes for a range: SUM, COUNT, MIN and MAX of a range with no
 * number give 0; AVERAGE gives #DIV/0! (NaN here).
 */
export function evaluateAggregation(
  fn: ExcelAggregation,
  stats: AggregationStats,
): number {
  switch (fn) {
    case 'sum':
      return stats.sum;
    case 'average':
      return stats.count ? stats.sum / stats.count : NaN;
    case 'count':
      return stats.count;
    case 'countA':
      return stats.nonEmpty;
    case 'min':
      return stats.count ? stats.min : 0;
    case 'max':
      return stats.count ? stats.max : 0;
  }
}

/**
 * Two numbers match when |a - b| <= 1e-9 * max(|a|, |b|); counts must be equal.
 */
export function aggregationValuesMatch(
  fn: ExcelAggregation,
  computed: number,
  grid: unknown,
) {
  if (typeof grid !== 'number') {
    // AVERAGE over a range with no number is #DIV/0!: only an equally
    // undefined grid value matches it
    return Number.isNaN(computed) && (grid === null || grid === undefined);
  }
  if (Number.isNaN(computed) || Number.isNaN(grid)) {
    return Number.isNaN(computed) && Number.isNaN(grid);
  }
  if (fn === 'count' || fn === 'countA') {
    return computed === grid;
  }
  if (computed === 0 && grid === 0) {
    return true;
  }
  if (!Number.isFinite(computed) || !Number.isFinite(grid)) {
    // Infinity is within any relative tolerance of everything
    return computed === grid;
  }
  return (
    Math.abs(computed - grid) <=
    1e-9 * Math.max(Math.abs(computed), Math.abs(grid))
  );
}

const KEY_AGGREGATIONS: Record<string, ExcelAggregation> = {
  sum: 'sum',
  total: 'sum',
  avg: 'average',
  average: 'average',
  count: 'count',
  counta: 'countA',
  min: 'min',
  max: 'max',
};

/**
 * The function a reducer's key names: the key has to be the name itself
 * (`sum`, `total`, `avg`, `average`, `count`, `countA`, `min`, `max`, in any
 * case). Nothing is read out of a longer key (`salarySum`, `discount`) or of
 * the reducer's `name`, which is a label for the UI.
 */
export function aggregationFromKey(
  key: string | undefined,
): ExcelAggregation | undefined {
  if (!key) {
    return undefined;
  }
  const lower = String(key).toLowerCase();
  return Object.prototype.hasOwnProperty.call(KEY_AGGREGATIONS, lower)
    ? KEY_AGGREGATIONS[lower]
    : undefined;
}

export type AggregationCheckCase = {
  stats: AggregationStats;
  gridValue: unknown;
};

/**
 * A case as a worksheet function sees it (SUBTOTAL over a range).
 */
export function matchesAsFormula(
  fn: ExcelAggregation,
  c: AggregationCheckCase,
) {
  return aggregationValuesMatch(
    fn,
    evaluateAggregation(fn, c.stats),
    c.gridValue,
  );
}

/**
 * A case as a PivotTable shows it. Where every source cell is blank the
 * table has an empty cell, whatever the function: that matches a grid value
 * that is empty, 0 or not a finite number (the start value of a reducer that
 * met no value). Elsewhere the functions compute what the formulas do.
 */
export function matchesAsPivot(fn: ExcelAggregation, c: AggregationCheckCase) {
  if (c.stats.nonEmpty === 0) {
    const grid = c.gridValue;
    return (
      grid === null ||
      grid === undefined ||
      grid === 0 ||
      (typeof grid === 'number' && !Number.isFinite(grid))
    );
  }
  return matchesAsFormula(fn, c);
}

/**
 * Picks the Excel function that reproduces the grid's values in every case.
 * - an explicit function is only checked;
 * - otherwise all six are tried; a tie is broken by the reducer's key when
 *   the key is the name of a function (aggregationFromKey), and count with
 *   countA resolves to countA.
 * Returns undefined when nothing (or more than one function) passes.
 * `matches` says how a case is compared (default: as a worksheet formula).
 */
export function chooseAggregation(
  cases: AggregationCheckCase[],
  explicit: ExcelAggregation | undefined,
  reducerKey: string,
  matches: (
    fn: ExcelAggregation,
    c: AggregationCheckCase,
  ) => boolean = matchesAsFormula,
): ExcelAggregation | undefined {
  const passes = (fn: ExcelAggregation) => cases.every((c) => matches(fn, c));

  if (explicit) {
    return passes(explicit) ? explicit : undefined;
  }
  if (!cases.length) {
    return undefined;
  }
  let candidates = ALL_AGGREGATIONS.filter(passes);
  if (candidates.length > 1) {
    const hint = aggregationFromKey(reducerKey);
    if (hint && candidates.indexOf(hint) !== -1) {
      return hint;
    }
    if (
      candidates.length === 2 &&
      candidates.indexOf('count') !== -1 &&
      candidates.indexOf('countA') !== -1
    ) {
      return 'countA';
    }
    return undefined;
  }
  return candidates[0];
}

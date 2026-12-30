/**
 * What build-comparison.bench.ts makes of its samples: how the candidate build
 * did against the baseline, and what counts as a regression. Kept apart from
 * the measuring, so that it has its own tests
 * (src/pages/tests/benchmark-check/compareBuilds.spec.ts).
 */
import {
  MetricDef,
  bootstrapDiffCI,
  bootstrapRatioCI,
  median,
} from '../benchmark/benchUtils';

/**
 * `gate`: the metric can fail the run (BENCH_FAIL_ON_REGRESSION), when it also
 * got worse by at least this much, in its unit: a few ms are not a regression
 * anybody sees, whatever the percentage
 */
export type BuildMetric = MetricDef & { gate?: number };

/** the metrics of each run, by build id */
export type Samples = Record<string, Record<string, number>[]>;

export type Comparison = {
  /** build ids */
  baseline: string;
  candidate: string;
  /** a percentage, or null when the run only reports */
  failOnRegression: number | null;
};

export function fmt(value: number, unit: string) {
  if (!Number.isFinite(value)) {
    return '-';
  }
  const digits = Math.abs(value) >= 100 || unit === '' ? 0 : 1;
  return `${value.toFixed(digits)}${unit && unit !== '' ? ` ${unit}` : ''}`;
}

/**
 * candidate vs baseline, for one metric: the ratio of medians and its 95%
 * bootstrap interval - or, when the baseline median is 0 (0% dropped
 * frames...), the difference of medians and its interval
 */
export function compareMetric(
  metric: BuildMetric,
  samples: Samples,
  { baseline, candidate, failOnRegression }: Comparison,
) {
  const a = samples[baseline].map((s) => s[metric.key]);
  const b = samples[candidate].map((s) => s[metric.key]);
  const ma = median(a.filter(Number.isFinite));
  const mb = median(b.filter(Number.isFinite));
  const useRatio = ma !== 0 && Number.isFinite(ma);
  const [lo, hi] = useRatio ? bootstrapRatioCI(a, b) : bootstrapDiffCI(a, b);
  const neutral = useRatio ? 1 : 0;
  const significant = lo > neutral || hi < neutral;
  const candidateHigher = lo > neutral;
  const candidateBetter =
    significant && (metric.better === 'lower') !== candidateHigher;
  // a metric that has to be higher got worse when the ratio went down
  const lowerIsBetter = metric.better === 'lower';
  const limit = (failOnRegression ?? 0) / 100;
  const worseRatio = lowerIsBetter ? mb / ma : ma / mb;
  const worseRatioLow = lowerIsBetter ? lo : 1 / hi;
  const gated = metric.gate != null && failOnRegression != null;
  const regressed =
    gated &&
    useRatio &&
    Math.abs(mb - ma) >= metric.gate! &&
    // the medians are over the limit, and even the end of the interval that
    // is best for the candidate is well past "no change"
    worseRatio > 1 + limit &&
    worseRatioLow > 1 + limit / 2;
  // there is no interval without two numbers from each build: nothing was
  // compared, which must not look like "no regression"
  const notMeasured = gated && !Number.isFinite(lo);
  return {
    a,
    b,
    ma,
    mb,
    regressed,
    notMeasured,
    change: useRatio
      ? `×${(mb / ma).toFixed(2)} [${lo.toFixed(2)}, ${hi.toFixed(2)}]`
      : `${fmt(mb - ma, metric.unit)} [${fmt(lo, metric.unit)}, ${fmt(
          hi,
          metric.unit,
        )}]`,
    verdict: regressed
      ? '**REGRESSION**'
      : notMeasured
      ? '**NOT MEASURED**'
      : !significant
      ? 'no significant difference'
      : candidateBetter
      ? `**${candidate} better**`
      : `**${baseline} better**`,
  };
}

/**
 * The gated metrics that got worse by more than `failOnRegression` %, and the
 * ones that could not be compared. Scenarios without results are left out.
 */
export function findRegressions(
  scenarios: { id: string; metrics: BuildMetric[] }[],
  results: Record<string, { samples: Samples }>,
  comparison: Comparison,
) {
  return scenarios.flatMap((scenario) => {
    const result = results[scenario.id];
    return result
      ? scenario.metrics.flatMap((metric) => {
          const c = compareMetric(metric, result.samples, comparison);
          const name = `${scenario.id} - ${metric.label}`;
          return c.regressed
            ? [
                `${name}: ${fmt(c.ma, metric.unit)} → ${fmt(
                  c.mb,
                  metric.unit,
                )}, ${c.change}`,
              ]
            : c.notMeasured
            ? [`${name}: not measured`]
            : [];
        })
      : [];
  });
}

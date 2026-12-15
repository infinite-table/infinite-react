/**
 * Summary statistics for the benchmark pages and the home pages, computed at
 * build time from the raw samples of a run's results.json.
 *
 * The runs are the latest of each benchmark repository: the website build
 * downloads them to public/benchmarks/latest/<framework>/
 * (scripts/fetch-benchmarks.mjs), with the history of every set of versions
 * measured so far. The copies in git are what a local build uses.
 *
 * Same algorithm as the benchmark's own report (src/benchmark/benchUtils.ts
 * in the benchmark repository): medians, and - for Infinite Table against
 * each of the other grids - a seeded 95% bootstrap confidence interval of the
 * ratio of medians (or of the difference, when the other grid has zeros), so
 * the numbers here match report.md exactly.
 */
import type { BenchmarkChartColor } from '@www/components/MDX/BenchmarkChart';

import history from '../../public/benchmarks/latest/react/history.json';
import results from '../../public/benchmarks/latest/react/results.json';

/** where the files of the run are served: report.md, results.json, history.json */
export const REACT_BENCHMARK_RUN_PATH = '/benchmarks/latest/react';

export const REACT_BENCHMARK_REPO =
  'https://github.com/infinite-table/react-datagrid-performance-comparison';

export type Grid = 'mui' | 'ag-grid' | 'tanstack' | 'infinite';

type Metric = {
  key: string;
  label: string;
  unit: string;
  better: 'lower' | 'higher';
};
type Scenario<G extends string = Grid> = {
  scenario: string;
  description: string;
  metrics: Metric[];
  /** a grid a scenario doesn't run for has no samples */
  samples: Partial<Record<G, Record<string, number>[]>>;
};
type ScrollInfo = {
  ratio: number;
  scrollMax: number;
  lastVisibleRow: number;
  rowCount: number;
};
type Size<G extends string = Grid> = {
  size: string;
  rowCount: number;
  checksum: string;
  scroll: Partial<Record<G, ScrollInfo>> | null;
  results: Record<string, Scenario<G>>;
};
type Results<G extends string = Grid> = {
  environment: {
    runId: string;
    date: string;
    chrome: string;
    headless: boolean;
    cpuThrottle: number;
    runs: number;
    warmup: number;
    os: string;
    cpu: string;
    viewport: string;
    versions: Record<G, string>;
  };
  sizes: Record<string, Size<G>>;
};

/**
 * The machine of a run, in words. The results only record the CPU model and
 * the logical CPU count (`"<model> × <count>"`). On CI that is a shared
 * GitHub-hosted virtual machine: it gets a few virtual CPUs of the host's
 * processor, not the whole processor, so we say that and leave the model out.
 */
export function describeMachine(env: {
  runId: string;
  os: string;
  cpu: string;
}) {
  const [, model = env.cpu, count = ''] =
    env.cpu.match(/^(.*?)\s*×\s*(\d+)$/) ?? [];
  const hosted = env.runId === 'ci' || /azure/i.test(env.os);
  if (hosted) {
    return count
      ? `GitHub Actions hosted runner (shared VM and ${count} vCPUs)`
      : 'GitHub Actions hosted runner (shared VM)';
  }
  return count ? `${model} (${count} cores)` : model;
}

function percentile(values: number[], p: number) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const idx = ((v.length - 1) * p) / 100;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}

const median = (values: number[]) => percentile(values, 50);

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function bootstrap(
  a: number[],
  b: number[],
  seed: number,
  stat: (ma: number, mb: number) => number | undefined,
) {
  const A = a.filter(Number.isFinite);
  const B = b.filter(Number.isFinite);
  if (A.length < 2 || B.length < 2) return [NaN, NaN] as const;
  const random = seeded(seed);
  const resample = (v: number[]) =>
    v.map(() => v[Math.floor(random() * v.length)]);
  const values: number[] = [];
  for (let i = 0; i < 2000; i++) {
    const value = stat(median(resample(A)), median(resample(B)));
    if (value !== undefined) values.push(value);
  }
  return [percentile(values, 2.5), percentile(values, 97.5)] as const;
}

/** Infinite Table against one other grid */
export type Comparison<G extends string = Grid> = {
  /** Infinite / other, when it means something */
  ratio?: number;
  /** Infinite - other, when the other grid has zeros */
  diff?: number;
  ci: readonly [number, number];
  /** 'tie': the confidence interval includes "no difference" */
  winner: G | 'tie';
};

export type MetricSummary<G extends string = Grid> = {
  metric: Metric;
  /** the median of each grid that was measured */
  values: Partial<Record<G, number>>;
  vs: Partial<Record<Exclude<G, 'infinite'>, Comparison<G>>>;
};

/** What a page needs to show a run: its grids, in the order they are shown. */
export type GridInfo<G extends string = string> = {
  id: G;
  name: string;
  short: string;
};

/** A grid of a run that is shown on a benchmark page: its name and color in the charts. */
export type ChartGridInfo<G extends string = string> = GridInfo<G> & {
  chartName: string;
  color: BenchmarkChartColor;
};

/**
 * One set of versions measured by a benchmark repository: the medians of
 * every metric (results/history.json in the repository).
 */
export type HistoryEntry<G extends string = string> = {
  versions: Partial<Record<G, string>>;
  date: string;
  /** "<CPU model> × <count>" */
  machine: string;
  runner: string | null;
  /** `<size>/<scenario>/<metric key>` -> the median of each grid */
  metrics: Record<
    string,
    {
      values: Partial<Record<G, number>>;
      unit: string;
      better: 'lower' | 'higher';
    }
  >;
};

/** The statistics of one run (createBenchmarkStats). */
export type BenchmarkStats<
  G extends string = string,
  I extends GridInfo<G> = GridInfo<G>,
> = ReturnType<typeof createBenchmarkStats<G, I>>;

/**
 * The statistics of one run. `grids` has an `infinite` entry: every other
 * grid is compared against it. The React run below, the Vue one
 * (vueStats.ts) and the Angular one (angularStats.ts) are read with this.
 * `history` is the repository's results/history.json, newest first.
 */
export function createBenchmarkStats<
  G extends string,
  I extends GridInfo<G> = GridInfo<G>,
>(results: unknown, grids: I[], history: unknown = []) {
  type Other = Exclude<G, 'infinite'>;
  const benchmark = results as Results<G>;
  const infinite = 'infinite' as G;
  const otherGrids = grids.filter((grid) => grid.id !== infinite) as (I & {
    id: Other;
  })[];

  function summarize(size: string, scenario: string): MetricSummary<G>[] {
    const result = benchmark.sizes[size].results[scenario];
    return result.metrics.map((metric) => {
      // a grid that can't do one of the steps of a scenario (its samples
      // don't have the metric) has no value for it
      const samples = (grid: G) =>
        (result.samples[grid] ?? [])
          .map((s) => s[metric.key])
          .filter((v) => v !== undefined);
      const values: MetricSummary<G>['values'] = {};
      for (const grid of grids) {
        const v = samples(grid.id);
        if (v.length) {
          values[grid.id] = median(v);
        }
      }
      const vs: MetricSummary<G>['vs'] = {};
      const inf = samples(infinite);
      for (const { id: other } of otherGrids) {
        const otherSamples = samples(other);
        if (!inf.length || !otherSamples.length) {
          continue;
        }
        const useRatio = otherSamples
          .filter(Number.isFinite)
          .every((v) => v > 0);
        const ci = useRatio
          ? bootstrap(otherSamples, inf, 1234567, (ma, mb) =>
              ma !== 0 ? mb / ma : undefined,
            )
          : bootstrap(otherSamples, inf, 7654321, (ma, mb) => mb - ma);
        const same = useRatio ? 1 : 0;
        let winner: Comparison<G>['winner'] = 'tie';
        if (Number.isFinite(ci[0]) && (ci[1] < same || ci[0] > same)) {
          const infLower = ci[1] < same;
          winner = infLower === (metric.better === 'lower') ? infinite : other;
        }
        vs[other] = {
          ratio: useRatio ? values[infinite]! / values[other]! : undefined,
          diff: useRatio ? undefined : values[infinite]! - values[other]!,
          ci,
          winner,
        };
      }
      return { metric, values, vs };
    });
  }

  function metric(size: string, scenario: string, key: string) {
    const found = summarize(size, scenario).find((m) => m.metric.key === key);
    if (!found) {
      throw new Error(`No metric ${scenario}/${key} for ${size}`);
    }
    return found;
  }

  /** false for a metric that was added after the run */
  function hasMetric(size: string, scenario: string, key: string) {
    return !!benchmark.sizes[size]?.results[scenario]?.metrics.some(
      (m) => m.key === key,
    );
  }

  /** the grids that have samples in a scenario */
  function gridsOf(size: string, scenario: string) {
    const { samples } = benchmark.sizes[size].results[scenario];
    return grids.filter((grid) => samples[grid.id]?.length);
  }

  /**
   * The memory of the mount scenario: the total (JS heap + ArrayBuffers +
   * WebAssembly memory) in the runs that measure it, the JS heap in the
   * older ones.
   */
  const memoryKey = benchmark.sizes['1m']?.results.mount?.metrics.some(
    (m) => m.key === 'memoryMB',
  )
    ? 'memoryMB'
    : 'heapMB';

  return {
    benchmark,
    grids,
    otherGrids,
    summarize,
    metric,
    hasMetric,
    gridsOf,
    memoryKey,
    /** every set of versions measured so far, oldest first */
    history: [...(history as HistoryEntry<G>[])].reverse(),
  };
}

/** in the order they are shown, as in the benchmark's own report */
export const REACT_GRIDS: ChartGridInfo<Grid>[] = [
  {
    id: 'mui',
    name: 'MUI X Data Grid',
    short: 'MUI X',
    chartName: 'MUI X Data Grid',
    color: 'mui',
  },
  {
    id: 'ag-grid',
    name: 'AG Grid',
    short: 'AG Grid',
    chartName: 'AG Grid',
    color: 'ag',
  },
  {
    id: 'tanstack',
    name: 'TanStack Table',
    short: 'TanStack',
    chartName: 'TanStack Table',
    color: 'tanstack',
  },
  {
    id: 'infinite',
    name: 'Infinite Table',
    short: 'Infinite',
    chartName: 'Infinite Table',
    color: 'infinite',
  },
];

/** The latest React run. */
export const reactBenchmark = createBenchmarkStats<Grid, ChartGridInfo<Grid>>(
  results,
  REACT_GRIDS,
  history,
);

export function formatMetric(value: number, unit: string) {
  if (!Number.isFinite(value)) return '–';
  const abs = Math.abs(value);
  const text = value.toLocaleString('en-US', {
    maximumFractionDigits: abs >= 100 ? 0 : abs >= 10 ? 1 : 2,
  });
  if (!unit) return text;
  return unit === '%' ? `${text}%` : `${text} ${unit}`;
}

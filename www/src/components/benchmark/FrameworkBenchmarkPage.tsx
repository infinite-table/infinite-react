/*
 * The benchmark page of a framework (/benchmark, /vue/benchmark,
 * /angular/benchmark): the latest run of that framework's benchmark
 * repository, with its grids, and the history of every set of versions it
 * measured. The numbers, the "ahead of / behind" lists and the charts all
 * come from the run (src/benchmark/<framework>Stats.ts), so they stay right
 * when a new run replaces it (the website build downloads the latest one);
 * only what is true of the setup of each grid is written by hand, in the page
 * of the route.
 */
import Link from 'next/link';
import * as React from 'react';

import {
  describeMachine,
  formatMetric,
  type BenchmarkStats,
  type ChartGridInfo,
  type Comparison as GridComparison,
  type HistoryEntry,
  type MetricSummary,
} from '@www/benchmark/stats';
import styles from '@www/compare/components/compare.module.css';
import {
  JsonLd,
  Section,
  breadcrumbJsonLd,
} from '@www/compare/components/sections';
import { CodeBlock } from '@www/components/CodeBlock';
import {
  BenchmarkChart,
  type BenchmarkChartRow,
  type BenchmarkChartSeries,
} from '@www/components/MDX/BenchmarkChart';
import type { DocsFrameworkId } from '@www/utils/docsFrameworks';
import { DOCS_FRAMEWORK_BENCHMARK } from '@www/utils/docsFrameworks';
import { docsFramework } from '@www/utils/docsFrameworksRegistry';

import { BenchmarkFrameworkNotice } from './BenchmarkFrameworkNotice';
import {
  BenchmarkHistoryChart,
  BenchmarkHistoryLegend,
  type HistoryPoint,
} from './BenchmarkHistoryChart';
import historyStyles from './BenchmarkHistoryChart.module.css';

type Run = BenchmarkStats<string, ChartGridInfo<string>>;

/** The runs of these benchmarks measure 1,000,000 rows only. */
const SIZE = '1m';

export type FrameworkBenchmarkConfig = {
  framework: DocsFrameworkId;
  run: Run;
  /** public/benchmarks/latest/<framework>: report.md and results.json */
  runPath: string;
  /** the benchmark's GitHub repository */
  repo: string;
  /** "Node.js 20.19 or newer (we used 22)" */
  node: string;
  /**
   * Grids left out of the sort charts, with the reason (shown under them):
   * the ones whose sorting is not their own.
   */
  sortChartExclude?: { ids: string[]; note: React.ReactNode };
  /** Shown under the sort charts when the run measured the third click. */
  unsortNote?: React.ReactNode;
  /** What is set for each grid and why, as cards (from the repository's README). */
  gridNotes: { title: string; body: React.ReactNode }[];
  /** Setup, framework-specific items (after the data / sizes ones). */
  setup: React.ReactNode[];
  /** Framework-specific limitations, added to the common ones. */
  limitations?: React.ReactNode[];
  /** More buttons under "Run it yourself", after the report and the raw results. */
  links?: { href: string; label: string }[];
};

const SCENARIO_TITLES: Record<string, string> = {
  mount: 'Mount',
  'sort-string': 'Sort a string column',
  'sort-number': 'Sort a number column',
  'scroll-jump': 'Jump through the dataset',
  'scroll-vertical': 'Scroll vertically',
  'scroll-horizontal': 'Scroll horizontally',
  'correctness-vertical': 'Very fast vertical scroll: correct cells',
  'correctness-horizontal': 'Very fast horizontal scroll: correct cells',
  'visual-blank-vertical': 'Very fast vertical scroll: what is on screen',
  'updates-low': 'Live updates, low frequency',
  'updates-low-sorted': 'Live updates, low frequency, sorted',
  'updates-low-filtered': 'Live updates, low frequency, filtered',
  'updates-low-grouped': 'Live updates, low frequency, grouped',
  'updates-high': 'Live updates, high frequency',
  'updates-high-sorted': 'Live updates, high frequency, sorted',
  'updates-high-filtered': 'Live updates, high frequency, filtered',
  'updates-high-grouped': 'Live updates, high frequency, grouped',
};

const VIEWS = [
  { suffix: '', label: 'Rows as they are' },
  { suffix: '-sorted', label: 'Sorted' },
  { suffix: '-filtered', label: 'Filtered' },
  { suffix: '-grouped', label: 'Grouped, with sums' },
];

function round(value: number) {
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

const COUNT_WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

/** "Five", for the start of a sentence */
const countWord = (n: number) => COUNT_WORDS[n] ?? String(n);

/** "A, B and C" */
function listOf(items: string[]) {
  if (items.length <= 1) {
    return items.join('');
  }
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function hasScenario(run: Run, scenario: string) {
  return !!run.benchmark.sizes[SIZE]?.results[scenario];
}

const UTC_DATE = { timeZone: 'UTC' } as const;

/** "AMD EPYC 9V45, 4 vCPUs", from "AMD EPYC 9V45 96-Core Processor × 4" */
function machineOf(entry: HistoryEntry) {
  const [, model = entry.machine, count] =
    entry.machine.match(/^(.*?)\s*×\s*(\d+)$/) ?? [];
  const name = model
    .replace(/\((R|TM)\)/g, '')
    .replace(/\b\d+-Core\b/g, '')
    .replace(/\bProcessor\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const hosted = /github actions/i.test(entry.runner ?? '');
  return count ? `${name}, ${count} ${hosted ? 'vCPUs' : 'cores'}` : name;
}

/**
 * One point per set of versions measured, oldest first: the medians of the
 * first of `ids` that the run has (a metric that was renamed has its older
 * id after it). Runs without the metric stay, with no values, so the charts
 * of a page all have the same runs in the same places.
 */
function historyPoints(
  run: Run,
  ids: string[],
  exclude: string[] = [],
): HistoryPoint[] {
  return run.history.map((entry) => {
    const metric = ids.map((id) => entry.metrics[id]).find(Boolean);
    const values: HistoryPoint['values'] = {};
    for (const grid of run.grids) {
      if (!exclude.includes(grid.id)) {
        values[grid.id] = metric?.values[grid.id];
      }
    }
    const date = new Date(entry.date);
    return {
      label: date.toLocaleDateString('en-US', {
        ...UTC_DATE,
        month: 'short',
        day: 'numeric',
      }),
      title: date.toLocaleDateString('en-US', {
        ...UTC_DATE,
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      machine: machineOf(entry),
      values,
      versions: entry.versions,
    };
  });
}

const hasHistory = (points: HistoryPoint[]) =>
  points.some((p) => Object.values(p.values).some((v) => v != null));

function series(run: Run, exclude: string[] = []): BenchmarkChartSeries[] {
  return run.grids
    .filter((grid) => !exclude.includes(grid.id))
    .map((grid) => ({ key: grid.id, name: grid.chartName, color: grid.color }));
}

/** a chart row with the median of every grid that was measured */
function chartRow(
  run: Run,
  label: string,
  m: MetricSummary<string>,
  exclude: string[] = [],
): BenchmarkChartRow {
  const row: BenchmarkChartRow = { label };
  for (const grid of run.grids) {
    const value = m.values[grid.id];
    if (value != null && !exclude.includes(grid.id)) {
      row[grid.id] = round(value);
    }
  }
  return row;
}

/** "PrimeNG Table 88.3 ms, AG Grid Angular 805 ms, ..." - the other grids */
function others(run: Run, m: MetricSummary<string>, unit: string) {
  return run.otherGrids
    .filter((grid) => m.values[grid.id] != null)
    .map((grid) => `${grid.short} ${formatMetric(m.values[grid.id]!, unit)}`)
    .join(', ');
}

function Comparison({
  run,
  c,
  unit,
}: {
  run: Run;
  c: GridComparison<string> | undefined;
  unit: string;
}) {
  if (!c) {
    return <>–</>;
  }
  const winner = run.grids.find((grid) => grid.id === c.winner);
  const better =
    c.winner === 'tie' || !winner ? (
      <span className={styles.featureDescription}>
        no significant difference
      </span>
    ) : (
      <span className={styles.featureDescription}>
        <strong>{winner.short}</strong> is better
      </span>
    );
  if (c.ratio !== undefined && Number.isFinite(c.ratio)) {
    return (
      <>
        {c.ratio.toFixed(2)}×
        <span className={styles.featureDescription}>
          95% CI {c.ci[0].toFixed(2)}–{c.ci[1].toFixed(2)}
        </span>
        {better}
      </>
    );
  }
  return (
    <>
      {c.diff && c.diff > 0 ? '+' : ''}
      {formatMetric(c.diff ?? NaN, unit)}
      <span className={styles.featureDescription}>
        95% CI {formatMetric(c.ci[0], unit)} to {formatMetric(c.ci[1], unit)}
      </span>
      {better}
    </>
  );
}

/** Every metric of a scenario, for every grid, with the comparisons. */
function ScenarioTable({ run, scenario }: { run: Run; scenario: string }) {
  if (!hasScenario(run, scenario)) {
    return null;
  }
  const summary = run.summarize(SIZE, scenario);
  const description = run.benchmark.sizes[SIZE].results[scenario].description;
  const grids = run.gridsOf(SIZE, scenario);
  const compared = run.otherGrids.filter((grid) =>
    grids.some((g) => g.id === grid.id),
  );
  return (
    <details className={styles.card} style={{ marginTop: '0.75rem' }}>
      <summary
        style={{
          cursor: 'pointer',
          color: 'var(--cmp-text)',
          fontWeight: 700,
        }}
      >
        {SCENARIO_TITLES[scenario] ?? scenario}: every metric
      </summary>
      <p className={styles.muted} style={{ marginTop: '0.75rem' }}>
        {description}
      </p>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {grids.map((grid) => (
                <th
                  key={grid.id}
                  scope="col"
                  className={`${styles.num} ${
                    grid.id === 'infinite' ? styles.infiniteCol : ''
                  }`}
                >
                  {grid.name}
                </th>
              ))}
              {compared.map((grid) => (
                <th key={grid.id} scope="col" className={styles.num}>
                  Infinite / {grid.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.map((m) => (
              <tr key={m.metric.key}>
                <th scope="row">
                  {m.metric.label}
                  <span className={styles.featureDescription}>
                    {m.metric.better} is better
                  </span>
                </th>
                {grids.map((grid) => (
                  <td
                    key={grid.id}
                    className={`${styles.num} ${
                      grid.id === 'infinite' ? styles.infiniteCol : ''
                    }`}
                  >
                    {formatMetric(m.values[grid.id] ?? NaN, m.metric.unit)}
                  </td>
                ))}
                {compared.map((grid) => (
                  <td key={grid.id} className={styles.num}>
                    <Comparison
                      run={run}
                      c={m.vs[grid.id]}
                      unit={m.metric.unit}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * The headline metrics, each with whether Infinite Table is ahead of every
 * other grid that was measured (the confidence interval says so for each).
 */
function headlines(run: Run, sortExclude: string[]) {
  const items: {
    label: string;
    /** [scenario, metric]: with more than one, "ahead" is in all of them */
    metrics: [string, string][];
    exclude?: string[];
  }[] = [
    { label: 'mount time', metrics: [['mount', 'visibleMs']] },
    { label: 'memory', metrics: [['mount', run.memoryKey]] },
    {
      label: 'sorting a string column',
      metrics: [['sort-string', 'ascVisibleMs']],
      exclude: sortExclude,
    },
    {
      label: 'sorting a number column',
      metrics: [['sort-number', 'ascVisibleMs']],
      exclude: sortExclude,
    },
    {
      label: 'reversing a sort',
      metrics: [
        ['sort-string', 'descVisibleMs'],
        ['sort-number', 'descVisibleMs'],
      ],
      exclude: sortExclude,
    },
    {
      label: 'removing a sort',
      metrics: [
        ['sort-string', 'unsortVisibleMs'],
        ['sort-number', 'unsortVisibleMs'],
      ],
      exclude: sortExclude,
    },
    {
      label: 'jumping to far-away rows',
      metrics: [['scroll-jump', 'visibleMs']],
    },
    {
      label: 'frames fully presented while scrolling',
      metrics: [['scroll-vertical', 'presentedAllPct']],
    },
    {
      label: 'keeping up with a high-frequency feed',
      metrics: [['updates-high', 'lagMs']],
    },
  ];
  const measured = items.filter((item) =>
    item.metrics.every(([scenario, key]) => run.hasMetric(SIZE, scenario, key)),
  );
  return measured.map((item) => {
    const all = item.metrics.map(([scenario, key]) =>
      run.metric(SIZE, scenario, key),
    );
    const compared = run.otherGrids.filter(
      (grid) =>
        all.every((m) => m.vs[grid.id]) &&
        !(item.exclude ?? []).includes(grid.id),
    );
    const ahead = compared.every((grid) =>
      all.every((m) => m.vs[grid.id]!.winner === 'infinite'),
    );
    const behind = compared
      .filter((grid) => all.some((m) => m.vs[grid.id]!.winner === grid.id))
      .map((grid) => grid.short);
    return { label: item.label, ahead, behind };
  });
}

export function FrameworkBenchmarkPage(props: FrameworkBenchmarkConfig) {
  const { framework, run, runPath, repo } = props;
  const label = docsFramework(framework).label;
  const env = run.benchmark.environment;
  const repoName = repo.split('/').pop()!;
  const path = DOCS_FRAMEWORK_BENCHMARK[framework];
  const sortExclude = props.sortChartExclude?.ids ?? [];
  const allSeries = series(run);
  const sortSeries = series(run, sortExclude);
  const otherNames = listOf(run.otherGrids.map((grid) => grid.name));

  const metric = (scenario: string, key: string) =>
    run.metric(SIZE, scenario, key);
  const row = (
    rowLabel: string,
    scenario: string,
    key: string,
    exclude: string[] = [],
  ) => chartRow(run, rowLabel, metric(scenario, key), exclude);

  const mount = metric('mount', 'visibleMs');
  const memory = metric('mount', run.memoryKey);
  const totalMemory = run.memoryKey === 'memoryMB';
  const sortString = metric('sort-string', 'ascVisibleMs');
  const hasUpdates = hasScenario(run, 'updates-high');
  const lag = hasUpdates ? metric('updates-high', 'lagMs') : null;

  const lines = headlines(run, sortExclude);
  const ahead = lines.filter((line) => line.ahead).map((line) => line.label);
  const notAhead = lines.filter((line) => !line.ahead);

  // the grids that can't scroll to their last row
  const scroll = run.benchmark.sizes[SIZE].scroll ?? {};
  const truncated = run.grids.filter((grid) => {
    const info = scroll[grid.id];
    return info && info.lastVisibleRow < info.rowCount;
  });
  const reaching = run.grids.filter((grid) => !truncated.includes(grid));
  const lastReachable = truncated.length
    ? Math.min(...truncated.map((grid) => scroll[grid.id]!.lastVisibleRow))
    : 0;

  const runDate = new Date(env.date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const versions = (separator: string) =>
    run.grids
      .map((grid) => `${grid.name} ${env.versions[grid.id]}`)
      .join(separator);
  const median = `median of ${env.runs} runs`;

  // the third click of the sort scenarios: not in the runs from before the
  // benchmark had it
  const hasUnsort = run.hasMetric(SIZE, 'sort-string', 'unsortVisibleMs');
  const sortRows = [
    { scenario: 'sort-string', label: 'String column' },
    { scenario: 'sort-number', label: 'Number column' },
  ].flatMap(({ scenario, label: column }) => [
    row(`${column}, ascending`, scenario, 'ascVisibleMs', sortExclude),
    row(`${column}, descending`, scenario, 'descVisibleMs', sortExclude),
    ...(hasUnsort
      ? [
          row(
            `${column}, back to unsorted`,
            scenario,
            'unsortVisibleMs',
            sortExclude,
          ),
        ]
      : []),
  ]);

  // the three clicks, each for the string column and then the number column:
  // a row of the history grid per click, where it has two columns
  const sortHistory = [
    { key: 'ascVisibleMs', label: 'ascending' },
    { key: 'descVisibleMs', label: 'descending' },
    { key: 'unsortVisibleMs', label: 'back to unsorted' },
  ].flatMap((click) =>
    [
      { scenario: 'sort-string', label: 'Sort a string column' },
      { scenario: 'sort-number', label: 'Sort a number column' },
    ].map((column) => {
      const id = `${SIZE}/${column.scenario}/${click.key}`;
      const first = run.history.findIndex((entry) => entry.metrics[id]);
      return {
        id,
        title: `${column.label}: ${click.label}`,
        points: historyPoints(run, [id], sortExclude),
        // a metric that the older runs don't have
        since:
          first > 0
            ? new Date(run.history[first].date).toLocaleDateString('en-US', {
                ...UTC_DATE,
                month: 'long',
                day: 'numeric',
              })
            : null,
      };
    }),
  );
  const history = {
    mount: historyPoints(run, [`${SIZE}/mount/visibleMs`]),
    memory: historyPoints(run, [
      `${SIZE}/mount/memoryMB`,
      `${SIZE}/mount/heapMB`,
    ]),
    feed: historyPoints(run, [`${SIZE}/updates-high-sorted/lagMs`]),
  };
  const showHistory = run.history.length > 1 && hasHistory(history.mount);
  const historyFrom = run.history.length
    ? new Date(run.history[0].date).toLocaleDateString('en-US', {
        ...UTC_DATE,
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  // the first run that measured the total memory, when older ones didn't
  const firstTotal = run.history.find(
    (entry) => entry.metrics[`${SIZE}/mount/memoryMB`],
  );
  const memorySubtitle = !firstTotal
    ? 'JS heap, after garbage collection'
    : firstTotal === run.history[0]
    ? 'JS heap + ArrayBuffers + WebAssembly memory'
    : `JS heap; from ${new Date(firstTotal.date).toLocaleDateString('en-US', {
        ...UTC_DATE,
        month: 'long',
        day: 'numeric',
      })}, also ArrayBuffers and WebAssembly memory`;

  const updateViews = (kind: 'low' | 'high', key: string) =>
    VIEWS.filter((view) =>
      hasScenario(run, `updates-${kind}${view.suffix}`),
    ).map((view) => row(view.label, `updates-${kind}${view.suffix}`, key));

  return (
    <div className={styles.page}>
      <JsonLd data={breadcrumbJsonLd([{ name: 'Benchmark', path }])} />

      <header className={styles.hero}>
        <BenchmarkFrameworkNotice framework={framework} />
        <h1 className={styles.heroTitle}>
          <span>Infinite Table</span> vs{' '}
          {listOf(run.otherGrids.map((grid) => grid.chartName))}, benchmarked in{' '}
          {label}
        </h1>
        <p className={styles.heroTagline}>
          {countWord(run.grids.length)} {label} DataGrids at 1,000,000 rows, the
          same data and the same interactions in every grid, measured in Chrome.
          Open source and reproducible: run it on your own machine.
        </p>
        <p className={styles.heroMeta}>
          Run on {runDate} · {versions(' · ')}
        </p>
        <ul className={styles.toc} aria-label="On this page">
          <li>
            <a href="#results">Results</a>
          </li>
          {showHistory ? (
            <li>
              <a href="#history">History</a>
            </li>
          ) : null}
          <li>
            <a href="#grids">The {run.grids.length} grids</a>
          </li>
          <li>
            <a href="#method">Method</a>
          </li>
          <li>
            <a href="#machine">Machine</a>
          </li>
          <li>
            <a href="#limitations">Limitations</a>
          </li>
          <li>
            <a href="#run-it-yourself">Run it yourself</a>
          </li>
        </ul>
      </header>

      <div className={styles.stats}>
        <div className={`${styles.card} ${styles.stat}`}>
          <span className={styles.statValue}>
            {formatMetric(mount.values.infinite!, 'ms')}
          </span>
          <span className={styles.statLabel}>
            for Infinite Table to show 1M rows. {others(run, mount, 'ms')}
          </span>
        </div>
        <div className={`${styles.card} ${styles.stat}`}>
          <span className={styles.statValue}>
            {formatMetric(sortString.values.infinite!, 'ms')}
          </span>
          <span className={styles.statLabel}>
            to sort 1M rows by a string column. {others(run, sortString, 'ms')}
          </span>
        </div>
        <div className={`${styles.card} ${styles.stat}`}>
          <span className={styles.statValue}>
            {formatMetric(memory.values.infinite!, 'MB')}
          </span>
          <span className={styles.statLabel}>
            of memory for 1M rows. {others(run, memory, 'MB')}
          </span>
        </div>
        {lag ? (
          <div className={`${styles.card} ${styles.stat}`}>
            <span className={styles.statValue}>
              {formatMetric(lag.values.infinite!, 'ms')}
            </span>
            <span className={styles.statLabel}>
              behind a feed of 50 updates a second, at its end.{' '}
              {others(run, lag, 'ms')}
            </span>
          </div>
        ) : null}
      </div>

      <Section
        id="results"
        title="Results"
        lead={
          <>
            <p>
              Medians of {env.runs} runs per grid and scenario, all at 1,000,000
              rows. Infinite Table is compared with each of the other grids, and
              where the 95% confidence interval includes &quot;no
              difference&quot; we say so. Every chart has a table view, and
              every scenario has a table with all its metrics.
            </p>
            <p>
              {ahead.length ? (
                <>
                  Infinite Table is ahead of all the others in {listOf(ahead)}.{' '}
                </>
              ) : null}
              {notAhead.length ? (
                <>
                  It is not in{' '}
                  {listOf(
                    notAhead.map((line) =>
                      line.behind.length
                        ? `${line.label} (${listOf(line.behind)} ${
                            line.behind.length > 1 ? 'are' : 'is'
                          } ahead)`
                        : line.label,
                    ),
                  )}
                  .{' '}
                </>
              ) : null}
              The grids are not all the same kind of thing: read{' '}
              <a href="#grids">the {run.grids.length} grids</a> before comparing
              the numbers.
            </p>
          </>
        }
      >
        <h3 className={styles.cardTitle}>Mount</h3>
        <p>
          From setting the rows, with all of them already in memory, to the
          first frame that shows the whole viewport correctly, and until the
          grid stops changing the DOM.{' '}
          {totalMemory
            ? 'Memory is what the grid keeps after garbage collection: its JavaScript heap, its ArrayBuffers (typed arrays) and any WebAssembly memory.'
            : 'Memory is the JavaScript heap the grid keeps after garbage collection.'}{' '}
          A grid that keeps nothing per row uses little, whatever the row count.
        </p>
        <BenchmarkChart
          title="Mount 1,000,000 rows"
          subtitle={median}
          unit="ms"
          series={allSeries}
          rows={[
            row('First rows painted', 'mount', 'visibleMs'),
            row('Settled', 'mount', 'settledMs'),
          ]}
        />
        <BenchmarkChart
          title={
            totalMemory
              ? 'Memory retained by the grid'
              : 'JS heap retained by the grid'
          }
          subtitle={
            totalMemory
              ? 'JS heap + ArrayBuffers + WebAssembly memory, after garbage collection'
              : 'after garbage collection'
          }
          unit="MB"
          series={allSeries}
          rows={[row('1,000,000 rows', 'mount', run.memoryKey)]}
        />
        <ScenarioTable run={run} scenario="mount" />

        <h3 className={styles.cardTitle} style={{ marginTop: '2.5rem' }}>
          Sorting
        </h3>
        <p>
          Click a column header, from <code>pointerdown</code> to the first
          frame with every visible row sorted: ascending first, then descending.
          {hasUnsort
            ? ' The third click removes the sort, until every visible row is back in the order of the data.'
            : null}{' '}
          The string column is lowercase a-z text, sorted in an{' '}
          <code>en-US</code> browser.
        </p>
        <BenchmarkChart
          title="Sort 1,000,000 rows"
          subtitle={median}
          unit="ms"
          series={sortSeries}
          rows={sortRows}
        />
        {props.sortChartExclude ? <p>{props.sortChartExclude.note}</p> : null}
        {hasUnsort && props.unsortNote ? <p>{props.unsortNote}</p> : null}
        <ScenarioTable run={run} scenario="sort-string" />
        <ScenarioTable run={run} scenario="sort-number" />

        <h3 className={styles.cardTitle} style={{ marginTop: '2.5rem' }}>
          Jumping through the dataset
        </h3>
        <p>
          Ten programmatic jumps to far-away positions, like dragging the
          scrollbar thumb: from setting the scroll position to the first frame
          with the right rows in place.
        </p>
        <BenchmarkChart
          title="Jump to rows painted"
          subtitle={`10 jumps per run, ${median}`}
          unit="ms"
          series={allSeries}
          rows={[
            row('Median jump', 'scroll-jump', 'visibleMs'),
            row('Worst jump', 'scroll-jump', 'visibleMaxMs'),
          ]}
        />
        <ScenarioTable run={run} scenario="scroll-jump" />

        <h3 className={styles.cardTitle} style={{ marginTop: '2.5rem' }}>
          Scrolling
        </h3>
        <p>
          A wheel gesture through Chrome&apos;s real input pipeline: 24,000 px
          down at 8,000 px/s, and sweeps across all the columns. A frame is
          fully presented when it includes the grid&apos;s latest update; the
          others show content the compositor moved without it.
        </p>
        <BenchmarkChart
          title="Vertical scrolling: frames fully presented"
          subtitle="share of frames that include the grid's latest update"
          unit="%"
          better="higher"
          series={allSeries}
          rows={[row('1,000,000 rows', 'scroll-vertical', 'presentedAllPct')]}
        />
        <BenchmarkChart
          title="Main-thread work while scrolling"
          subtitle={`all tasks over the gesture, ${median}`}
          unit="ms"
          series={allSeries}
          rows={[
            row('Vertical', 'scroll-vertical', 'taskMs'),
            row('Horizontal', 'scroll-horizontal', 'taskMs'),
          ]}
        />
        <ScenarioTable run={run} scenario="scroll-vertical" />
        <ScenarioTable run={run} scenario="scroll-horizontal" />

        {hasScenario(run, 'correctness-vertical') ? (
          <>
            <h3 className={styles.cardTitle} style={{ marginTop: '2.5rem' }}>
              What you see during a very fast scroll
            </h3>
            <p>
              A flick at 20,000 px/s, faster than any grid can render. After
              every frame, points across the body are checked: is there a cell,
              and is it the right one for the scroll position? A screencast of
              the same gesture counts the blank rows the compositor actually
              shows.
            </p>
            <BenchmarkChart
              title="Very fast vertical scroll"
              subtitle={median}
              unit="%"
              series={allSeries}
              rows={[
                row(
                  'Frames with a blank or wrong cell',
                  'correctness-vertical',
                  'badFramesPct',
                ),
                ...(hasScenario(run, 'visual-blank-vertical')
                  ? [
                      row(
                        'Screencast frames with blank rows',
                        'visual-blank-vertical',
                        'blankFramesPct',
                      ),
                    ]
                  : []),
              ]}
            />
            <ScenarioTable run={run} scenario="correctness-vertical" />
            <ScenarioTable run={run} scenario="correctness-horizontal" />
            <ScenarioTable run={run} scenario="visual-blank-vertical" />
          </>
        ) : null}

        {hasUpdates ? (
          <>
            <h3 className={styles.cardTitle} style={{ marginTop: '2.5rem' }}>
              Live updates
            </h3>
            <p>
              New copies of changed rows, given to the grid the way its
              documentation says: five updates of 1,000 rows, one at a time, and
              a feed of 50 updates a second of 100 rows each, for 4 s. Each with
              the rows as they are, sorted, filtered, and grouped with the sum
              of a changing column. A grid that can&apos;t sort, filter or
              aggregate the rows itself has no numbers for that view.
            </p>
            <BenchmarkChart
              title="Low frequency: update to rows painted"
              subtitle={`median of 5 updates, ${median}`}
              unit="ms"
              series={allSeries}
              rows={updateViews('low', 'visibleMs')}
            />
            <BenchmarkChart
              title="High frequency: lag at the end of the feed"
              subtitle={`last update to painted, ${median}`}
              unit="ms"
              series={allSeries}
              rows={updateViews('high', 'lagMs')}
            />
            <BenchmarkChart
              title="High frequency: frames committed per second"
              subtitle={median}
              unit="fps"
              better="higher"
              series={allSeries}
              rows={updateViews('high', 'fps')}
            />
            {(['low', 'high'] as const).flatMap((kind) =>
              VIEWS.map((view) => (
                <ScenarioTable
                  key={kind + view.suffix}
                  run={run}
                  scenario={`updates-${kind}${view.suffix}`}
                />
              )),
            )}
          </>
        ) : null}
      </Section>

      {showHistory ? (
        <Section
          id="history"
          title="History"
          lead={
            <p>
              Every set of versions the benchmark has measured since{' '}
              {historyFrom}: it runs again on GitHub Actions for every new
              version of any of the grids. The hosted runners don&apos;t all
              have the same processor, and when it changes, the numbers of every
              grid move with it - compare the grids within a run more than one
              run with the next. The processor of each run is in the tooltips
              and the tables.
            </p>
          }
        >
          <BenchmarkHistoryLegend series={allSeries} />
          <div className={historyStyles.grid}>
            <BenchmarkHistoryChart
              title="Mount: first rows painted"
              subtitle="1,000,000 rows, median of each run"
              unit="ms"
              series={allSeries}
              points={history.mount}
            />
            {hasHistory(history.memory) ? (
              <BenchmarkHistoryChart
                title="Memory retained by the grid"
                subtitle={memorySubtitle}
                unit="MB"
                series={allSeries}
                points={history.memory}
              />
            ) : null}
            {sortHistory
              .filter((chart) => hasHistory(chart.points))
              .map((chart) => (
                <BenchmarkHistoryChart
                  key={chart.id}
                  title={chart.title}
                  subtitle={
                    chart.since
                      ? `1,000,000 rows, measured since ${chart.since}`
                      : '1,000,000 rows, median of each run'
                  }
                  unit="ms"
                  series={sortSeries}
                  points={chart.points}
                />
              ))}
            {hasHistory(history.feed) ? (
              <BenchmarkHistoryChart
                title="Live feed, sorted: lag at the end"
                subtitle="50 updates a second, last update to painted"
                unit="ms"
                series={allSeries}
                points={history.feed}
              />
            ) : null}
          </div>
        </Section>
      ) : null}

      <Section
        id="grids"
        title={`The ${run.grids.length} grids`}
        lead={
          <p>
            Each grid is installed from npm and on its defaults, except for what
            makes the layouts the same. Some of them are a different kind of
            thing, which matters when you read their numbers.
          </p>
        }
      >
        <div className={styles.grid2}>
          {props.gridNotes.map((note) => (
            <div key={note.title} className={styles.card}>
              <h3 className={styles.cardTitle}>{note.title}</h3>
              {note.body}
            </div>
          ))}
        </div>
        {truncated.length ? (
          <div className={styles.card} style={{ marginTop: '1rem' }}>
            <h3 className={styles.cardTitle}>The last of a million rows</h3>
            <p style={{ marginBottom: 0 }}>
              1,000,000 rows of 40 px are taller than browsers allow an element
              to be. {listOf(reaching.map((grid) => grid.short))} map the
              scrollbar onto the rows and reach the last one.{' '}
              {listOf(truncated.map((grid) => grid.short))} don&apos;t: the last
              row they can scroll to is near{' '}
              {lastReachable.toLocaleString('en-US')}. Their scrolling numbers
              are for the rows they can reach.
            </p>
          </div>
        ) : null}
      </Section>

      <Section id="method" title="Method">
        <div className={styles.grid2}>
          <div className={styles.card}>
            <h3 className={styles.cardTitle}>Setup</h3>
            <ul className={styles.list}>
              <li>
                The same deterministic data in every grid: 1,000,000 rows of 20
                columns, with a checksum verified before every run, and a check
                that every grid shows the same text.
              </li>
              <li>
                Same row height, header height and column widths, and a body of
                the same height, so every grid renders the same number of rows.
              </li>
              {props.setup.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
              <li>Production builds only.</li>
              <li>
                {env.runs} measured runs per grid and scenario, plus{' '}
                {env.warmup} discarded warmup, interleaved, a fresh browser
                context for every run.
              </li>
            </ul>
          </div>
          <div className={styles.card}>
            <h3 className={styles.cardTitle}>How we measure</h3>
            <ul className={styles.list}>
              <li>
                Latency comes from Chrome performance traces, as in{' '}
                <a
                  href="https://github.com/krausest/js-framework-benchmark"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  js-framework-benchmark
                </a>
                : from the input event to the end of the first frame where the
                DOM shows the expected rows and columns.
              </li>
              <li>
                Scrolling uses <code>Input.synthesizeScrollGesture</code>, so
                every grid gets the same real wheel input. Frame outcomes come
                from Chrome&apos;s compositor.
              </li>
              <li>
                Medians, with a seeded 95% bootstrap confidence interval of the
                ratio between Infinite Table and each other grid. We only say
                one is better when the interval excludes &quot;no
                difference&quot;.
              </li>
              <li>
                {framework === 'react' ? (
                  <>
                    The same measuring code, scenarios and statistics as the{' '}
                    <Link href={DOCS_FRAMEWORK_BENCHMARK.vue}>Vue</Link> and{' '}
                    <Link href={DOCS_FRAMEWORK_BENCHMARK.angular}>Angular</Link>{' '}
                    benchmarks.
                  </>
                ) : (
                  <>
                    The same measuring code, scenarios and statistics as the{' '}
                    <Link href={DOCS_FRAMEWORK_BENCHMARK.react}>
                      React benchmark
                    </Link>
                    .
                  </>
                )}
              </li>
            </ul>
          </div>
        </div>
      </Section>

      <Section id="machine" title="Machine and browser">
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <tbody>
              {[
                ['Machine', `${describeMachine(env)}, ${env.os}`],
                [
                  'Browser',
                  `Chrome ${env.chrome}, ${
                    env.headless ? 'headless' : 'headed'
                  }, display scale 1, en-US`,
                ],
                ['CPU throttling', `${env.cpuThrottle}× (none)`],
                ['Viewport', env.viewport],
                [
                  'Runs',
                  `${env.runs} measured + ${env.warmup} warmup per grid and scenario`,
                ],
                ['Versions', `${versions(', ')}, all installed from npm`],
                ['Run', runDate],
              ].map(([rowLabel, value]) => (
                <tr key={rowLabel}>
                  <th scope="row" className={styles.stickyCol}>
                    {rowLabel}
                  </th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="limitations" title="Limitations">
        <div className={styles.card}>
          <ul className={styles.list}>
            <li>
              <strong>One machine, one browser.</strong> A shared cloud machine
              without a GPU. Compare the ratios between the grids, not the
              absolute numbers.
            </li>
            <li>
              <strong>Headless Chrome.</strong> It runs the same rendering code
              as headed Chrome, but frame pacing can differ with a real display.
            </li>
            <li>
              <strong>Defaults only.</strong> Every grid has options that could
              change these results. We didn&apos;t tune any of them.
            </li>
            <li>
              <strong>Not {run.grids.length} of the same thing.</strong> See{' '}
              <a href="#grids">the {run.grids.length} grids</a>.
            </li>
            <li>
              <strong>One dataset shape.</strong> Plain text and numbers, no
              custom cell renderers.
            </li>
            {props.limitations?.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
            <li>
              <strong>We have an interest.</strong> We make Infinite Table. That
              is why everything here is open, and why you can run it yourself.
            </li>
          </ul>
        </div>
      </Section>

      <Section
        id="run-it-yourself"
        title="Run it yourself"
        lead={
          <p>
            The benchmark has{' '}
            <a href={repo} target="_blank" rel="noopener noreferrer">
              its own repository
            </a>
            , with {otherNames} and Infinite Table installed from npm. You need
            git and {props.node}, on macOS or Linux. Playwright downloads its
            own Chromium.
          </p>
        }
      >
        <CodeBlock lang="sh">{`git clone ${repo}.git
cd ${repoName}
npm install
npx playwright install chromium

# production build, then every scenario at 1M rows (about an hour and a half)
BENCH_HEADLESS=1 npm run benchmark

# or a taste of it: mount and string sorting, 300k rows, 3 runs
npm run benchmark:build
BENCH_HEADLESS=1 BENCH_SIZES=300k BENCH_SCENARIOS=mount,sort-string BENCH_RUNS=3 npm run benchmark:run`}</CodeBlock>
        <p>
          Each run writes <code>report.md</code> (medians, ratios, confidence
          intervals) and <code>results.json</code> (every raw sample) to{' '}
          <code>benchmark-results/&lt;run id&gt;/</code>. The{' '}
          <a href={`${repo}#readme`} target="_blank" rel="noopener noreferrer">
            README
          </a>{' '}
          documents every option and scenario, and has the results for the
          latest versions, measured again on GitHub Actions for every new
          release.
        </p>
        <div
          className={styles.actions}
          style={{ justifyContent: 'flex-start' }}
        >
          <a className={styles.button} href={`${runPath}/report.md`}>
            Full report (Markdown)
          </a>
          <a className={styles.button} href={`${runPath}/results.json`}>
            Raw results (JSON)
          </a>
          {props.links?.map((link) => (
            <Link key={link.href} className={styles.button} href={link.href}>
              {link.label}
            </Link>
          ))}
          <Link
            className={`${styles.button} ${styles.buttonPrimary}`}
            href="/compare"
          >
            Compare the features
          </Link>
        </div>
      </Section>

      <Section id="fairer" title="Help us make it fairer">
        <div className={styles.card}>
          <p>
            If you know a setting that makes any of the grids faster, or a
            scenario we should add, please{' '}
            <a
              href={`${repo}/issues/new`}
              target="_blank"
              rel="noopener noreferrer"
            >
              open an issue
            </a>{' '}
            or a pull request. We want the benchmark to be fair to every grid.
          </p>
        </div>
      </Section>
    </div>
  );
}

'use client';

/*
 * How a metric changed over every set of versions a benchmark has measured:
 * one line per grid (the benchmark pages' History section).
 *
 * Same card, colors and table view as BenchmarkChart. The colors are only
 * just apart for colorblind readers in light mode (AG Grid / TanStack Table),
 * and lines aren't labelled with their grid, so every grid also has its own
 * marker shape. The runs are evenly spaced (by run, not by date: some days
 * have several). A crosshair shows every grid at the run under the pointer;
 * the arrow keys move it when the chart has focus.
 */
import * as React from 'react';

import chartStyles from '@www/components/MDX/BenchmarkChart.module.css';
import type {
  BenchmarkChartColor,
  BenchmarkChartSeries,
} from '@www/components/MDX/BenchmarkChart';

import styles from './BenchmarkHistoryChart.module.css';

export type HistoryPoint = {
  /** on the axis: "Dec 8" */
  label: string;
  /** in the tooltip and the table: "December 8, 2026" */
  title: string;
  /** the machine of the run, e.g. "AMD EPYC 9V45, 4 vCPUs" */
  machine: string;
  /** a grid that was not measured in this run has no value */
  values: Record<string, number | undefined>;
  versions: Record<string, string | undefined>;
};

export type BenchmarkHistoryChartProps = {
  title: string;
  subtitle?: string;
  unit: string;
  better?: 'lower' | 'higher';
  series: BenchmarkChartSeries[];
  /** oldest first */
  points: HistoryPoint[];
};

type Shape = 'circle' | 'square' | 'triangle' | 'diamond' | 'triangleDown';

/** one shape per grid, the same in every chart (see the comment at the top) */
const SHAPES: Record<BenchmarkChartColor, Shape> = {
  infinite: 'circle',
  mui: 'square',
  prime: 'square',
  ag: 'triangle',
  tanstack: 'diamond',
  violet: 'triangleDown',
};

const HEIGHT = 200;
const MARGIN = { top: 12, right: 70, bottom: 28, left: 44 };
/** the width the server renders at, before the chart measures itself */
const DEFAULT_WIDTH = 560;

const colorOf = (color: BenchmarkChartColor) => `var(--bc-${color})`;

function formatValue(value: number, unit: string) {
  const abs = Math.abs(value);
  const text = value.toLocaleString('en-US', {
    maximumFractionDigits: abs >= 100 ? 0 : abs >= 10 ? 1 : 2,
  });
  return unit === '%' ? `${text}%` : `${text} ${unit}`;
}

/** 0 and 3-5 round steps up to at least `max` */
function ticksFor(max: number) {
  if (!(max > 0)) {
    return [0, 1];
  }
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ??
    10 * power;
  const ticks = [];
  for (let t = 0; t < max + step * 0.001; t += step) {
    ticks.push(t);
  }
  if (ticks[ticks.length - 1] < max) {
    ticks.push(ticks[ticks.length - 1] + step);
  }
  return ticks;
}

/** one style per axis: compact (2.5K, 10K) when it reaches 10,000 */
function tickLabel(value: number, compact: boolean) {
  return compact
    ? `${(value / 1000).toLocaleString('en-US')}${value ? 'K' : ''}`
    : value.toLocaleString('en-US');
}

function Marker({
  shape,
  x,
  y,
  size,
  color,
}: {
  shape: Shape;
  x: number;
  y: number;
  /** half the width of the mark */
  size: number;
  color: string;
}) {
  // a 2px ring of the surface keeps markers apart where lines cross
  const common = {
    fill: color,
    stroke: 'var(--bc-surface)',
    strokeWidth: 2,
    paintOrder: 'stroke' as const,
  };
  const s = size;
  switch (shape) {
    case 'circle':
      return <circle cx={x} cy={y} r={s} {...common} />;
    case 'square':
      return (
        <rect
          x={x - s * 0.9}
          y={y - s * 0.9}
          width={s * 1.8}
          height={s * 1.8}
          rx={1}
          {...common}
        />
      );
    case 'triangle':
      return (
        <polygon
          points={`${x},${y - s * 1.15} ${x + s * 1.1},${y + s * 0.8} ${
            x - s * 1.1
          },${y + s * 0.8}`}
          {...common}
        />
      );
    case 'triangleDown':
      return (
        <polygon
          points={`${x},${y + s * 1.15} ${x + s * 1.1},${y - s * 0.8} ${
            x - s * 1.1
          },${y - s * 0.8}`}
          {...common}
        />
      );
    case 'diamond':
      return (
        <polygon
          points={`${x},${y - s * 1.2} ${x + s * 1.2},${y} ${x},${
            y + s * 1.2
          } ${x - s * 1.2},${y}`}
          {...common}
        />
      );
  }
}

/** The key of a grid: a short line with its marker, as in the charts. */
export function HistorySeriesKey({ color }: { color: BenchmarkChartColor }) {
  return (
    <svg width="22" height="12" aria-hidden="true" className={styles.key}>
      <line
        x1="1"
        x2="21"
        y1="6"
        y2="6"
        stroke={colorOf(color)}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Marker
        shape={SHAPES[color]}
        x={11}
        y={6}
        size={4}
        color={colorOf(color)}
      />
    </svg>
  );
}

/** The legend of a set of history charts: one per section, above them. */
export function BenchmarkHistoryLegend({
  series,
}: {
  series: BenchmarkChartSeries[];
}) {
  return (
    <div className={`${chartStyles.root} ${styles.legendCard}`}>
      <div className={chartStyles.legend} style={{ marginBottom: 0 }}>
        {series.map((s) => (
          <span key={s.key} className={chartStyles.legendItem}>
            <HistorySeriesKey color={s.color} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function BenchmarkHistoryChart(props: BenchmarkHistoryChartProps) {
  const { title, subtitle, unit, better = 'lower', points } = props;
  const series = props.series.filter((s) =>
    points.some((p) => p.values[s.key] != null),
  );
  // Infinite Table last, so its line is on top
  const drawOrder = [
    ...series.filter((s) => s.color !== 'infinite'),
    ...series.filter((s) => s.color === 'infinite'),
  ];

  const plotRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(DEFAULT_WIDTH);
  const [measured, setMeasured] = React.useState(false);
  const [active, setActive] = React.useState<number | null>(null);
  const tooltipRef = React.useRef<HTMLDivElement>(null);
  const [tooltipWidth, setTooltipWidth] = React.useState(0);

  // the tooltip's width, to keep it inside the chart
  React.useLayoutEffect(() => {
    const measuredWidth = tooltipRef.current?.offsetWidth ?? 0;
    if (measuredWidth !== tooltipWidth) {
      setTooltipWidth(measuredWidth);
    }
  });

  React.useEffect(() => {
    const node = plotRef.current;
    if (!node) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, Math.round(entry.contentRect.width)));
      setMeasured(true);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const max = Math.max(
    0,
    ...points.flatMap((p) => series.map((s) => p.values[s.key] ?? 0)),
  );
  const ticks = ticksFor(max);
  const top = ticks[ticks.length - 1];
  const compactTicks = top >= 10_000;

  const x = (i: number) =>
    MARGIN.left +
    (points.length > 1 ? (i * plotWidth) / (points.length - 1) : plotWidth / 2);
  const y = (value: number) =>
    MARGIN.top + plotHeight - (value / top) * plotHeight;

  // date labels: as many as fit, counted back from the latest run
  const labelEvery = Math.max(
    1,
    Math.ceil(points.length / Math.max(1, Math.floor(plotWidth / 56))),
  );

  function segments(key: string) {
    const out: string[] = [];
    let current = '';
    points.forEach((p, i) => {
      const value = p.values[key];
      if (value == null) {
        if (current) out.push(current);
        current = '';
        return;
      }
      current += `${current ? 'L' : 'M'}${x(i).toFixed(1)},${y(value).toFixed(
        1,
      )}`;
    });
    if (current) out.push(current);
    return out;
  }

  const infinite = series.find((s) => s.color === 'infinite');
  const lastInfinite = infinite
    ? points.reduce<number | null>(
        (found, p, i) => (p.values[infinite.key] != null ? i : found),
        null,
      )
    : null;

  function pointAt(clientX: number) {
    const rect = plotRef.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    }
    return best;
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const last = points.length - 1;
    const current = active ?? last;
    const next =
      event.key === 'ArrowLeft'
        ? Math.max(0, current - 1)
        : event.key === 'ArrowRight'
        ? Math.min(last, current + 1)
        : event.key === 'Home'
        ? 0
        : event.key === 'End'
        ? last
        : null;
    if (next != null) {
      event.preventDefault();
      setActive(next);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  }

  const caption = [subtitle, `${better} is better`].filter(Boolean).join(' · ');
  const activePoint = active != null ? points[active] : null;
  // next to the crosshair, on the side with more room, and inside the chart
  let tooltipLeft = 0;
  if (active != null) {
    const gap = 12;
    tooltipLeft =
      x(active) > width / 2 ? x(active) - gap - tooltipWidth : x(active) + gap;
    tooltipLeft = Math.max(0, Math.min(tooltipLeft, width - tooltipWidth));
  }

  return (
    <figure className={`${chartStyles.root} ${styles.figure}`}>
      <figcaption className={chartStyles.header}>
        <div className={chartStyles.title}>{title}</div>
        <div className={chartStyles.subtitle}>{caption}</div>
      </figcaption>

      <div
        ref={plotRef}
        className={styles.plot}
        tabIndex={0}
        role="group"
        aria-label={`${title}: a line per grid over ${points.length} runs. The arrow keys move between runs; the table view has every value.`}
        onPointerMove={(event) => setActive(pointAt(event.clientX))}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((a) => a ?? points.length - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        <svg
          className={styles.svg}
          width="100%"
          height={HEIGHT}
          // before it is measured (the server render), the default width is
          // scaled down to fit; after, one unit is one pixel
          viewBox={`0 0 ${width} ${HEIGHT}`}
          preserveAspectRatio="xMinYMin meet"
          data-measured={measured || undefined}
          aria-hidden="true"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className={t === 0 ? styles.baseline : styles.gridline}
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={y(t)}
                y2={y(t)}
              />
              <text
                className={styles.tick}
                x={MARGIN.left - 8}
                y={y(t) + 4}
                textAnchor="end"
              >
                {tickLabel(t, compactTicks)}
              </text>
            </g>
          ))}

          {points.map((p, i) =>
            (points.length - 1 - i) % labelEvery === 0 ? (
              <text
                key={i}
                className={styles.tick}
                x={x(i)}
                y={HEIGHT - 8}
                textAnchor={
                  points.length > 1 && i === points.length - 1
                    ? 'end'
                    : i === 0 && points.length > 1
                    ? 'start'
                    : 'middle'
                }
              >
                {p.label}
              </text>
            ) : null,
          )}

          {active != null ? (
            <line
              className={styles.crosshair}
              x1={x(active)}
              x2={x(active)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
            />
          ) : null}

          {drawOrder.map((s) => (
            <g key={s.key}>
              {segments(s.key).map((d) => (
                <path
                  key={d}
                  d={d}
                  fill="none"
                  stroke={colorOf(s.color)}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {points.map((p, i) => {
                const value = p.values[s.key];
                return value == null ? null : (
                  <Marker
                    key={i}
                    shape={SHAPES[s.color]}
                    x={x(i)}
                    y={y(value)}
                    size={i === active ? 5.5 : 4}
                    color={colorOf(s.color)}
                  />
                );
              })}
            </g>
          ))}

          {infinite && lastInfinite != null ? (
            <text
              className={styles.endLabel}
              x={x(lastInfinite) + 10}
              y={y(points[lastInfinite].values[infinite.key]!) + 4}
            >
              {formatValue(points[lastInfinite].values[infinite.key]!, unit)}
            </text>
          ) : null}
        </svg>

        {activePoint ? (
          <div
            ref={tooltipRef}
            className={styles.tooltip}
            style={{ left: tooltipLeft }}
          >
            <span className={styles.tooltipTitle}>{activePoint.title}</span>
            {series.map((s) => {
              const value = activePoint.values[s.key];
              return value == null ? null : (
                <span key={s.key} className={styles.tooltipRow}>
                  <HistorySeriesKey color={s.color} />
                  <strong>{formatValue(value, unit)}</strong>
                  <span>
                    {s.name} {activePoint.versions[s.key]}
                  </span>
                </span>
              );
            })}
            <span className={styles.tooltipDetail}>{activePoint.machine}</span>
          </div>
        ) : null}
      </div>

      <details className={chartStyles.tableView}>
        <summary>View as table</summary>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th scope="col">Run</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.name}
                  </th>
                ))}
                <th scope="col">Machine</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p, i) => (
                <tr key={i}>
                  <th scope="row">{p.title}</th>
                  {series.map((s) => {
                    const value = p.values[s.key];
                    return (
                      <td
                        key={s.key}
                        title={
                          p.versions[s.key]
                            ? `${s.name} ${p.versions[s.key]}`
                            : undefined
                        }
                      >
                        {value == null ? '–' : formatValue(value, unit)}
                      </td>
                    );
                  })}
                  <td>{p.machine}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

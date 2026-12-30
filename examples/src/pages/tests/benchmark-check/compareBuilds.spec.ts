/**
 * When the benchmark check fails (.github/workflows/benchmark-check.yml): only
 * for a metric with a gate that got clearly worse.
 */
import { test, expect } from '@playwright/test';

import {
  BuildMetric,
  compareMetric,
  findRegressions,
} from '../../../benchmark-builds/compareBuilds';

const LATENCY: BuildMetric = {
  key: 'visibleMs',
  label: 'Update to rows painted',
  unit: 'ms',
  better: 'lower',
  gate: 10,
};
const FPS: BuildMetric = {
  key: 'fps',
  label: 'Frames per second',
  unit: '',
  better: 'higher',
  gate: 5,
};
const COMPARISON = { baseline: 'base', candidate: 'new', failOnRegression: 10 };

/** ten runs close to `value`: 1% apart from end to end */
const around = (value: number, spread = 0.01) =>
  Array.from({ length: 10 }, (_, i) => value * (1 + (spread * (i - 4.5)) / 9));

const compare = (
  metric: BuildMetric,
  base: number[],
  candidate: number[],
  comparison: Parameters<typeof compareMetric>[2] = COMPARISON,
) =>
  compareMetric(
    metric,
    {
      base: base.map((value) => ({ [metric.key]: value })),
      new: candidate.map((value) => ({ [metric.key]: value })),
    },
    comparison,
  );

test.describe('Benchmark check: is it a regression?', () => {
  test('a metric that got worse by more than the limit is', () => {
    const result = compare(LATENCY, around(100), around(130));
    expect(result.regressed).toBe(true);
    expect(result.verdict).toBe('**REGRESSION**');
    expect(result.change).toContain('×1.30');
  });

  test('a metric that got better is not', () => {
    const result = compare(LATENCY, around(130), around(100));
    expect(result.regressed).toBe(false);
    expect(result.verdict).toBe('**new better**');
  });

  test('a metric for which higher is better regresses when it goes down', () => {
    expect(compare(FPS, around(60), around(40)).regressed).toBe(true);
    expect(compare(FPS, around(40), around(60)).regressed).toBe(false);
    expect(compare(FPS, around(40), around(60)).verdict).toBe('**new better**');
  });

  test('a difference under the limit is reported, and does not fail', () => {
    const result = compare(LATENCY, around(200), around(216));
    expect(result.regressed).toBe(false);
    expect(result.verdict).toBe('**base better**');
  });

  test('a difference smaller than the gate does not fail, whatever the percentage', () => {
    expect(compare(LATENCY, around(10), around(18)).regressed).toBe(false);
    expect(compare(LATENCY, around(10), around(21)).regressed).toBe(true);
  });

  test('a difference that can be noise does not fail', () => {
    // the medians are 20% apart, the runs of each build up to 100%
    const result = compare(LATENCY, around(100, 1), around(120, 1));
    expect(result.mb / result.ma).toBeCloseTo(1.2);
    expect(result.regressed).toBe(false);
    expect(result.verdict).toBe('no significant difference');
  });

  test('a metric without a gate never fails', () => {
    const { gate, ...noGate } = LATENCY;
    const result = compare(noGate, around(100), around(300));
    expect(result.regressed).toBe(false);
    expect(result.verdict).toBe('**base better**');
  });

  test('nothing fails when the run only reports', () => {
    const result = compare(LATENCY, around(100), around(300), {
      ...COMPARISON,
      failOnRegression: null,
    });
    expect(result.regressed).toBe(false);
    expect(result.notMeasured).toBe(false);
  });

  test('the limit is the one given', () => {
    const limit = (failOnRegression: number) =>
      compare(LATENCY, around(100), around(130), {
        ...COMPARISON,
        failOnRegression,
      }).regressed;
    expect(limit(25)).toBe(true);
    expect(limit(35)).toBe(false);
  });

  test('a baseline of 0 is compared by difference', () => {
    const result = compare(
      { ...FPS, better: 'lower', unit: '%', gate: undefined },
      around(0),
      around(4),
    );
    expect(result.change).toContain('4.0 %');
    expect(result.verdict).toBe('**base better**');
  });

  test('a metric that was not measured is not a pass', () => {
    const missing = around(100).map(() => NaN);
    [
      compare(LATENCY, around(100), missing),
      compare(LATENCY, missing, around(100)),
      // one run has no interval
      compare(LATENCY, [100], [100]),
    ].forEach((result) => {
      expect(result.regressed).toBe(false);
      expect(result.notMeasured).toBe(true);
      expect(result.verdict).toBe('**NOT MEASURED**');
    });

    // one without a gate only gives information
    const { gate, ...noGate } = LATENCY;
    expect(compare(noGate, around(100), missing).notMeasured).toBe(false);
  });

  test('the run lists what regressed or was not measured, by scenario', () => {
    const samples = (base: number, candidate: number) => ({
      samples: {
        base: around(base).map((visibleMs) => ({ visibleMs })),
        new: around(candidate).map((visibleMs) => ({ visibleMs })),
      },
    });
    const scenario = (id: string) => ({ id, metrics: [LATENCY] });
    const regressions = findRegressions(
      ['slower', 'same', 'missing', 'not-run'].map(scenario),
      {
        slower: samples(100, 150),
        same: samples(100, 100),
        missing: samples(100, NaN),
      },
      COMPARISON,
    );
    expect(regressions).toHaveLength(2);
    expect(regressions[0]).toContain(
      'slower - Update to rows painted: 100 ms → 150 ms, ×1.50',
    );
    expect(regressions[1]).toBe(
      'missing - Update to rows painted: not measured',
    );
  });
});

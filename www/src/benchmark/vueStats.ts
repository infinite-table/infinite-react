/**
 * The Vue benchmark: five Vue DataGrids, measured by
 * https://github.com/infinite-table/vue-datagrid-performance-comparison (the
 * Vue counterpart of the React benchmark, with the same scenarios, measuring
 * code and statistics). The raw samples of its latest run are copied to
 * public/benchmarks/<run>/results.json, and read like the React ones.
 */
import results from '../../public/benchmarks/2026-11-27-vue-tanstack-table-ag-grid-primevue-element-plus-infinite-table/results.json';

import { createBenchmarkStats, type ChartGridInfo } from './stats';

export const VUE_BENCHMARK_RUN_PATH =
  '/benchmarks/2026-11-27-vue-tanstack-table-ag-grid-primevue-element-plus-infinite-table';

export const VUE_BENCHMARK_REPO =
  'https://github.com/infinite-table/vue-datagrid-performance-comparison';

export type VueGrid =
  | 'tanstack'
  | 'ag-grid'
  | 'primevue'
  | 'element-plus'
  | 'infinite';

/** in the order they are shown, as in the benchmark's own report */
export const VUE_GRIDS: ChartGridInfo<VueGrid>[] = [
  {
    id: 'tanstack',
    name: 'TanStack Table',
    short: 'TanStack',
    chartName: 'TanStack Table',
    color: 'tanstack',
  },
  {
    id: 'ag-grid',
    name: 'AG Grid Vue',
    short: 'AG Grid',
    chartName: 'AG Grid',
    color: 'ag',
  },
  {
    id: 'primevue',
    name: 'PrimeVue DataTable',
    short: 'PrimeVue',
    chartName: 'PrimeVue',
    color: 'prime',
  },
  {
    id: 'element-plus',
    name: 'Element Plus Table V2',
    short: 'Element Plus',
    chartName: 'Element Plus',
    color: 'violet',
  },
  {
    id: 'infinite',
    name: 'Infinite Table for Vue',
    short: 'Infinite',
    chartName: 'Infinite Table',
    color: 'infinite',
  },
];

export const vueBenchmark = createBenchmarkStats<
  VueGrid,
  ChartGridInfo<VueGrid>
>(results, VUE_GRIDS);

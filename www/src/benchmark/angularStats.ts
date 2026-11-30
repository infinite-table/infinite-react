/**
 * The Angular benchmark: five Angular DataGrids, measured by
 * https://github.com/infinite-table/angular-datagrid-performance-comparison
 * (the Angular counterpart of the React and Vue benchmarks, with the same
 * scenarios, measuring code and statistics). The raw samples of its latest
 * run are copied to public/benchmarks/<run>/results.json, and read like the
 * React ones.
 */
import results from '../../public/benchmarks/2026-11-27-angular-infinite-table-primeng-ag-grid-tanstack-table-ng-zorro/results.json';

import { createBenchmarkStats, type GridInfo } from './stats';

export const ANGULAR_BENCHMARK_RUN_PATH =
  '/benchmarks/2026-11-27-angular-infinite-table-primeng-ag-grid-tanstack-table-ng-zorro';

export const ANGULAR_BENCHMARK_REPO =
  'https://github.com/infinite-table/angular-datagrid-performance-comparison';

export type AngularGrid =
  | 'infinite'
  | 'primeng'
  | 'ag-grid'
  | 'tanstack'
  | 'ng-zorro';

/** in the order they are shown, as in the benchmark's own report */
export const ANGULAR_GRIDS: GridInfo<AngularGrid>[] = [
  { id: 'infinite', name: 'Infinite Table for Angular', short: 'Infinite' },
  { id: 'primeng', name: 'PrimeNG Table', short: 'PrimeNG' },
  { id: 'ag-grid', name: 'AG Grid Angular', short: 'AG Grid' },
  { id: 'tanstack', name: 'TanStack Table', short: 'TanStack' },
  { id: 'ng-zorro', name: 'NG-ZORRO Table', short: 'NG-ZORRO' },
];

export const angularBenchmark = createBenchmarkStats<AngularGrid>(
  results,
  ANGULAR_GRIDS,
);

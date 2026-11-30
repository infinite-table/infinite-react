import {
  VUE_BENCHMARK_REPO,
  VUE_BENCHMARK_RUN_PATH,
  vueBenchmark,
} from '@www/benchmark/vueStats';
import { FrameworkBenchmarkPage } from '@www/components/benchmark/FrameworkBenchmarkPage';
import { asMeta } from '@www/utils/asMeta';

export const metadata = asMeta(
  {
    title:
      'Vue DataGrid benchmark: Infinite Table vs TanStack Table, AG Grid, PrimeVue and Element Plus with 1,000,000 rows',
    description:
      'An open, reproducible benchmark of five Vue DataGrids at 1,000,000 rows - Infinite Table, TanStack Table, AG Grid, PrimeVue DataTable and Element Plus Table V2: mount time, memory, sorting, scrolling and live updates, with the method, the machine and the steps to run it yourself.',
  },
  'vue/benchmark',
);

const DOCS_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const;

export default function VueBenchmarkPage() {
  return (
    <FrameworkBenchmarkPage
      framework="vue"
      run={vueBenchmark}
      runPath={VUE_BENCHMARK_RUN_PATH}
      repo={VUE_BENCHMARK_REPO}
      node="Node.js 20.19 or newer (we used 22)"
      sortChartExclude={{
        ids: ['element-plus'],
        note: (
          <>
            Element Plus Table V2 is not in this chart: it has no sorting of its
            own. It draws the sort indicator and tells the page about the click;
            as in its documentation, the page sorts a copy of the array (
            <code>Array.prototype.sort</code>) and gives it to the table. Its
            numbers are in the tables below, and measure the browser&apos;s
            sort.
          </>
        ),
      }}
      gridNotes={[
        {
          title: 'TanStack Table: headless, with our markup',
          body: (
            <>
              <p>
                TanStack Table has the row model and the sorting, and renders
                nothing. We measured what its documentation recommends for large
                tables: TanStack Table with TanStack Virtual for rows and
                columns and plain <code>&lt;table&gt;</code> markup, following
                the official Vue{' '}
                <a
                  href="https://github.com/TanStack/table/tree/main/examples/vue/virtualized-columns"
                  {...DOCS_LINK}
                >
                  virtualized-columns example
                </a>
                .
              </p>
              <p style={{ marginBottom: 0 }}>
                That page has no keyboard navigation, selection, column menus,
                resizing or pinned columns, and renders fewer DOM elements than
                any of the others: less to do on every frame.
              </p>
            </>
          ),
        },
        {
          title: 'AG Grid: its own copy of the rows',
          body: (
            <p style={{ marginBottom: 0 }}>
              AG Grid Community with the Quartz theme,{' '}
              <code>animateRows: false</code> and a <code>getRowId</code>. The
              rows go through the <code>rowData</code> prop, as in its
              documentation; <code>ag-grid-vue3</code> then copies rows that are
              plain objects, to detach them from Vue&apos;s reactivity. That
              copy is part of its mount time and of its memory.
            </p>
          ),
        },
        {
          title: 'PrimeVue DataTable: the virtual scroller mode',
          body: (
            <>
              <p>
                <code>DataTable</code> renders every row unless its virtual
                scroller is on. The page follows the &quot;Virtual Scroll&quot;
                example of its{' '}
                <a href="https://primevue.org/datatable/" {...DOCS_LINK}>
                  documentation
                </a>
                , with the Aura theme preset. It doesn&apos;t virtualize
                columns: every rendered row has all the 20 cells.
              </p>
              <p style={{ marginBottom: 0 }}>
                This is PrimeVue 4, the last MIT-licensed major version:
                PrimeVue 5 asks for a license key.
              </p>
            </>
          ),
        },
        {
          title: 'Element Plus Table V2: a smaller component',
          body: (
            <p style={{ marginBottom: 0 }}>
              The virtualized table of Element Plus has fixed columns, custom
              cell renderers and expandable rows, and leaves the rest to the
              page: it has no sorting of its own. It doesn&apos;t virtualize
              columns, and it scrolls on the main thread - it listens to the
              wheel and draws its own scrollbars - so a frame presented without
              its update shows no movement, where the other grids show the
              content scrolled.
            </p>
          ),
        },
      ]}
      setup={[
        <>
          The rows are plain objects: the page keeps the array in a{' '}
          <code>shallowRef</code> and gives every grid the same, non-reactive
          array (a <code>ref</code> would wrap every row in a reactive proxy).
        </>,
        'Each page loads only its own grid: its code and its stylesheet.',
      ]}
      limitations={[
        <>
          <strong>The last free versions.</strong> PrimeVue is measured at 4.x,
          its last MIT-licensed major version.
        </>,
      ]}
    />
  );
}

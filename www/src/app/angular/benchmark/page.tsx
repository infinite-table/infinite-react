import {
  ANGULAR_BENCHMARK_REPO,
  ANGULAR_BENCHMARK_RUN_PATH,
  angularBenchmark,
} from '@www/benchmark/angularStats';
import { FrameworkBenchmarkPage } from '@www/components/benchmark/FrameworkBenchmarkPage';
import { asMeta } from '@www/utils/asMeta';

export const metadata = asMeta(
  {
    title:
      'Angular DataGrid benchmark: Infinite Table vs PrimeNG, AG Grid, TanStack Table and NG-ZORRO with 1,000,000 rows',
    description:
      'An open, reproducible benchmark of five Angular DataGrids at 1,000,000 rows - Infinite Table, PrimeNG Table, AG Grid, TanStack Table and NG-ZORRO Table: mount time, memory, sorting, scrolling and live updates, with the method, the machine and the steps to run it yourself.',
  },
  'angular/benchmark',
);

const DOCS_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const;

export default function AngularBenchmarkPage() {
  return (
    <FrameworkBenchmarkPage
      framework="angular"
      run={angularBenchmark}
      runPath={ANGULAR_BENCHMARK_RUN_PATH}
      repo={ANGULAR_BENCHMARK_REPO}
      node="Node.js 22.22.3 or newer (we used 24), what Angular 22's CLI asks for"
      unsortNote={
        <>
          PrimeNG Table has no bar for the third click: its headers have no
          unsorted state, and the clicks go on reversing the order. Its
          documentation gets there with <code>customSort</code>, where the page
          sorts the rows instead of the table.
        </>
      }
      gridNotes={[
        {
          title: 'PrimeNG Table: the virtual scroller mode',
          body: (
            <>
              <p>
                <code>p-table</code> renders every row unless its virtual
                scroller is on. The page follows the &quot;Virtual Scroll&quot;
                example of its{' '}
                <a href="https://primeng.org/table" {...DOCS_LINK}>
                  documentation
                </a>
                , with the Aura theme preset and sortable headers. It
                doesn&apos;t virtualize columns: every rendered row has all the
                20 cells. It keeps a reference to the rows it is given and
                builds nothing per row, which is why it mounts fast and keeps
                little memory.
              </p>
              <p style={{ marginBottom: 0 }}>
                This is PrimeNG 21, the last MIT-licensed major version (PrimeNG
                22 asks for a license key), installed next to Angular 22.
              </p>
            </>
          ),
        },
        {
          title: 'AG Grid: Community, on its defaults',
          body: (
            <p style={{ marginBottom: 0 }}>
              AG Grid Community with the Quartz theme,{' '}
              <code>animateRows: false</code> (the other grids don&apos;t
              animate rows on sort) and a <code>getRowId</code>. The rows go
              through the <code>rowData</code> input, as in its documentation.
            </p>
          ),
        },
        {
          title: 'TanStack Table: headless, with our markup',
          body: (
            <>
              <p>
                TanStack Table has the row model and the sorting, and renders
                nothing. We measured what its documentation recommends for large
                tables: TanStack Table with TanStack Virtual for rows and
                columns and plain <code>&lt;table&gt;</code> markup, following
                the official Angular{' '}
                <a
                  href="https://github.com/TanStack/table/tree/main/examples/angular/virtualized-columns"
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
          title: "NG-ZORRO Table: the page's comparators",
          body: (
            <>
              <p>
                <code>nz-table</code> with its virtual scroll (a CDK virtual
                scroll viewport), as in the &quot;Virtual&quot; example of its{' '}
                <a
                  href="https://ng.ant.design/components/table/en"
                  {...DOCS_LINK}
                >
                  documentation
                </a>
                . It doesn&apos;t virtualize columns.
              </p>
              <p style={{ marginBottom: 0 }}>
                It sorts the rows itself, with the compare function the page
                gives each column - which it requires; the ones of its
                &quot;Sort&quot; examples. With sortable columns it copies and
                sorts the rows whenever they change, even when no column is
                sorted: that is part of what is measured.
              </p>
            </>
          ),
        },
        {
          title: 'Infinite Table: without a license key',
          body: (
            <p style={{ marginBottom: 0 }}>
              Measured as a fresh clone gets it, with no license key: it then
              shows a &quot;Powered by Infinite Table&quot; footer, which takes
              24 px from its body. The setup makes its box taller until every
              grid has a body of the same height, and the &quot;settled&quot;
              metric ignores the footer&apos;s own style updates.
            </p>
          ),
        },
      ]}
      setup={[
        'The rows are plain objects, the same array for every grid; the page keeps it in a signal, set once.',
        'The same Angular, 22, with its default zoneless change detection: every grid is told about changes by signals, inputs and template events.',
        'Each grid is a lazy chunk of one Angular application, with its own code and styles.',
      ]}
      limitations={[
        <>
          <strong>The last free versions.</strong> PrimeNG is measured at 21.x,
          its last MIT-licensed major version, which declares Angular 21 as its
          peer dependency.
        </>,
      ]}
    />
  );
}

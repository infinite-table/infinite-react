import {
  REACT_BENCHMARK_REPO,
  REACT_BENCHMARK_RUN_PATH,
  reactBenchmark,
} from '@www/benchmark/stats';
import { FrameworkBenchmarkPage } from '@www/components/benchmark/FrameworkBenchmarkPage';
import { siteContent } from '@www/content';
import { asMeta } from '@www/utils/asMeta';

export const metadata = asMeta(
  {
    title:
      'React DataGrid benchmark: Infinite Table vs MUI X Data Grid, AG Grid and TanStack Table with 1,000,000 rows',
    description:
      'An open, reproducible benchmark of four React DataGrids at 1,000,000 rows - Infinite Table, MUI X Data Grid, AG Grid and TanStack Table: mount time, memory, sorting, scrolling and live updates, every version measured so far, the method, the machine and the steps to run it yourself.',
  },
  'benchmark',
);

const DOCS_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** the post about the benchmark's first run (300,000 and 1,000,000 rows) */
const BLOG_POST =
  '/blog/2026/11/11/benchmarking-infinite-table-mui-x-ag-grid-and-tanstack-table-with-a-million-rows';

/** link the blog post only once it's published */
function blogPostIsPublished() {
  const post = siteContent.paths[BLOG_POST];
  return !!post && post.frontmatter?.draft !== true;
}

export default function ReactBenchmarkPage() {
  return (
    <FrameworkBenchmarkPage
      framework="react"
      run={reactBenchmark}
      runPath={REACT_BENCHMARK_RUN_PATH}
      repo={REACT_BENCHMARK_REPO}
      node="Node.js 20 or newer (we used 22)"
      links={
        blogPostIsPublished()
          ? [{ href: BLOG_POST, label: 'The blog post about the first run' }]
          : []
      }
      gridNotes={[
        {
          title: 'MUI X Data Grid: all the rows on one page',
          body: (
            <>
              <p>
                We used the free, MIT-licensed <code>DataGrid</code>. It always
                paginates, and by default a page has 100 rows.
              </p>
              <p style={{ marginBottom: 0 }}>
                To make it show what the other grids show, it has a page size of{' '}
                <code>-1</code>, the value its{' '}
                <a
                  href="https://mui.com/x/react-data-grid/pagination/"
                  {...DOCS_LINK}
                >
                  documentation
                </a>{' '}
                gives for &quot;all results&quot;. Every row is then on one
                page, which the grid virtualizes and scrolls through like the
                others do.
              </p>
            </>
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
                the official{' '}
                <a
                  href="https://github.com/TanStack/table/tree/main/examples/react/virtualized-columns"
                  {...DOCS_LINK}
                >
                  virtualized-columns example
                </a>
                .
              </p>
              <p style={{ marginBottom: 0 }}>
                That page has no keyboard navigation, cell selection, column
                menus, resizing or pinned columns, and renders fewer DOM
                elements than any of the others: less to do on every frame.
              </p>
            </>
          ),
        },
      ]}
      setup={[
        <>
          AG Grid Community uses the Quartz theme,{' '}
          <code>animateRows=&#123;false&#125;</code> and a <code>getRowId</code>
          . MUI X Data Grid has all its rows on one page and shows numbers as
          they are, without formatting. TanStack Table has{' '}
          <code>sortDescFirst: false</code>, so the first click sorts ascending,
          as in the other grids.
        </>,
      ]}
      limitations={[
        <>
          <strong>One browser locale.</strong> Strings are sorted in an{' '}
          <code>en-US</code> browser, and the grids don&apos;t all compare
          strings the same way.
        </>,
      ]}
    />
  );
}

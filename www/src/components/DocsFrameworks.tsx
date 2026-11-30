'use client';

import {
  createHasPage,
  mapRouteTree,
  resolveFrameworkLink,
  resolveSwitchTarget,
} from '@thedatagrid/docs-kit/frameworks';
import {
  FrameworkBanner,
  useFrameworkPreference,
} from '@thedatagrid/docs-kit/frameworks/react';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';

import {
  benchmarkHrefFor,
  docsFrameworks,
  DOCS_FRAMEWORK_BENCHMARK,
  DOCS_FRAMEWORK_HOME,
  DOCS_FRAMEWORKS_CONFIG,
  mapBenchmarkRoutes,
  type DocsFrameworkId,
  type DocsFrameworkPages,
} from '@www/utils/docsFrameworks';
import { docsFramework } from '@www/utils/docsFrameworksRegistry';

const PagesContext = React.createContext<DocsFrameworkPages>({});

/**
 * The pages that exist once per framework outside the docs, each with its
 * own URL: the home pages (`/` is the React one, `/vue` the Vue one) and the
 * benchmark pages (`/benchmark`, `/vue/benchmark`). The switcher goes from
 * one to the same page of another framework.
 */
const FRAMEWORK_PAGES = [DOCS_FRAMEWORK_HOME, DOCS_FRAMEWORK_BENCHMARK];

/** The framework page this is (see FRAMEWORK_PAGES), or `null`. */
function frameworkPageOf(pathname: string) {
  for (const page of FRAMEWORK_PAGES) {
    const framework = docsFrameworks.ids.find((id) => page[id] === pathname);
    if (framework) {
      return { framework, page };
    }
  }
  return null;
}

/** The framework of the home or benchmark page this is, or `null`. */
const homeFrameworkOf = (pathname: string): DocsFrameworkId | null =>
  frameworkPageOf(pathname)?.framework ?? null;

/**
 * The framework the visitor is in: the page's (a docs page or a home page),
 * else the one they chose, else React. The switcher shows it as active and
 * the logo links to its home page.
 */
export function useCurrentDocsFramework(): DocsFrameworkId {
  const pathname = usePathname() || '';
  const [preference] = useFrameworkPreference(docsFrameworks);
  return (
    docsFrameworks.frameworkOf(pathname) ??
    homeFrameworkOf(pathname) ??
    preference ??
    docsFrameworks.default
  );
}

/** The home page of the framework the visitor is in. */
export function useDocsFrameworkHome(): string {
  return DOCS_FRAMEWORK_HOME[useCurrentDocsFramework()];
}

/**
 * The benchmark page of the framework the visitor is in: on a page of no
 * framework (/compare), the one they chose, else React's. Before hydration
 * (and in the static HTML) it is React's.
 */
export function useDocsFrameworkBenchmark(): string {
  return DOCS_FRAMEWORK_BENCHMARK[useCurrentDocsFramework()];
}

/** Hands the list of pages each framework has (from the content index) to the components below. */
export function DocsFrameworksProvider(props: {
  pages: DocsFrameworkPages;
  children: React.ReactNode;
}) {
  return (
    <PagesContext.Provider value={props.pages}>
      {props.children}
    </PagesContext.Provider>
  );
}

/**
 * The framework of the page being shown (`null` outside the docs), and how to
 * point links and sidebar trees written in the React form at it.
 */
export function useDocsFramework() {
  const pages = React.useContext(PagesContext);
  const pathname = usePathname() || '';
  const [preference] = useFrameworkPreference(docsFrameworks);
  return React.useMemo(() => {
    const framework = docsFrameworks.frameworkOf(pathname);
    const hasPage = createHasPage<DocsFrameworkId>(pages);
    // outside the docs: a home page links into its framework's docs (`/` is
    // the React one, `/vue` the Vue one), any other page (blog, pricing) into
    // the docs of the framework the visitor chose
    const linkFramework =
      framework ?? homeFrameworkOf(pathname) ?? preference ?? null;
    return {
      framework,
      /** The page's path in the React form: `/vue/docs/x` → `/docs/x`. */
      neutralPath: docsFrameworks.neutralPath(pathname),
      /**
       * A docs link for this page's framework (the React page when there's
       * no other); `/benchmark` goes to that framework's benchmark.
       */
      hrefFor(href: string) {
        if (!linkFramework) {
          return href;
        }
        const benchmark = benchmarkHrefFor(href, linkFramework);
        if (benchmark) {
          return benchmark;
        }
        const link = resolveFrameworkLink(
          docsFrameworks,
          href,
          linkFramework,
          hasPage,
        );
        return link.kind === 'missing' ? href : link.href;
      },
      /**
       * A sidebar tree for this page's framework (React's is the tree as it
       * is, unless React lacks a page: then there's a list of its pages).
       */
      routesFor<R extends { path?: string; routes?: R[] }>(routes: R[]): R[] {
        if (
          !framework ||
          (framework === docsFrameworks.default && !pages[framework])
        ) {
          return routes;
        }
        // the Benchmark entry goes to this framework's benchmark page
        return mapBenchmarkRoutes(
          mapRouteTree(docsFrameworks, routes, framework, hasPage, {
            onFallback: (route, fallback) => ({
              ...route,
              frameworkFallback: docsFrameworks.label(fallback),
            }),
          }),
          framework,
        );
      },
    };
  }, [pages, pathname, preference]);
}

/**
 * The current hash, for the same page in the `target` framework.
 *
 * Headings keep their ids across frameworks. A demo hash
 * (`#<demo-slug>/<file>`) names a file of that framework's demo: the main
 * file is mapped (`x.demo.tsx` ↔ `x.demo.vue`); for any other file only the
 * demo slug is kept, as the other framework's demo may not have that file
 * (and a demo only scrolls into view when the file is found).
 */
function hashFor(hash: string, target: DocsFrameworkId): string {
  const raw = hash.replace(/^#/, '');
  if (!raw) {
    return '';
  }
  const slash = raw.indexOf('/');
  if (slash < 0) {
    return `#${raw}`;
  }
  const slug = raw.slice(0, slash);
  const file = raw.slice(slash + 1);
  for (const id of docsFrameworks.ids) {
    const ext = docsFramework(id).demoSuffix;
    if (file.endsWith(ext)) {
      return `#${slug}/${file.slice(0, -ext.length)}${
        docsFramework(target).demoSuffix
      }`;
    }
  }
  return `#${slug}`;
}

/**
 * React | Vue | Angular (every framework of www/frameworks.json), in the site
 * header and the phone menus: a segmented control from 640px up, a dropdown
 * below (no room for three segments there).
 *
 * - On a docs page, each option links to the same page in that framework (or
 *   the nearest parent that exists there).
 * - On a home page (`/` is the React one, `/vue` the Vue one) or a benchmark
 *   page (`/benchmark`, `/vue/benchmark`), to that page of the other
 *   framework.
 * - Anywhere else (blog, pricing) it only remembers the choice.
 *
 * The choice is stored: the banner on a docs page of another framework offers
 * the page in theirs, and links into the docs from the rest of the site
 * (`useDocsFramework().hrefFor`) go to their framework.
 */
export function DocsFrameworkSwitcher(props: { className?: string }) {
  const pages = React.useContext(PagesContext);
  const pathname = usePathname() || '';
  const router = useRouter();
  const [, setPreference] = useFrameworkPreference(docsFrameworks);
  const current = useCurrentDocsFramework();
  const hasPage = React.useMemo(
    () => createHasPage<DocsFrameworkId>(pages),
    [pages],
  );

  const pageFramework = docsFrameworks.frameworkOf(pathname);
  const frameworkPage = frameworkPageOf(pathname);

  const options = docsFrameworks.ids.map((id) => {
    let href: string | undefined;
    // only when the same page exists in that framework: then the
    // current hash (heading, demo) is kept on switching
    let samePage = false;
    if (pageFramework) {
      const target = resolveSwitchTarget(docsFrameworks, pathname, id, hasPage);
      samePage = !!target?.exact;
      href = target?.href ?? docsFrameworks.pathFor('/docs', id);
    } else if (frameworkPage) {
      href = frameworkPage.page[id];
    }
    return { id, href, samePage, active: id === current };
  });

  /**
   * `href` with the current hash, when it's the same page: the hash is only
   * known (and changes) on the client, so it's added when switching.
   */
  const fullHrefOf = (option: (typeof options)[number]) =>
    option.href && option.samePage && option.id !== pageFramework
      ? `${option.href}${hashFor(window.location.hash, option.id)}`
      : option.href;

  const switchTo = (option: (typeof options)[number]) => {
    setPreference(option.id);
    const fullHref = fullHrefOf(option);
    if (option.href && option.href !== pathname && fullHref) {
      router.push(fullHref);
    }
  };

  return (
    <div className={`docs-framework-switcher-box ${props.className ?? ''}`}>
      <div
        className="dk-framework-switcher docs-framework-switcher"
        role="group"
        aria-label="Framework"
      >
        {options.map((option) => {
          const { id, href, active } = option;
          const className = `dk-framework-option${
            active ? ' dk-framework-option--active' : ''
          }`;
          const onClick = (event: React.MouseEvent<HTMLElement>) => {
            // this covers cmd/middle clicks too, as the browser reads the
            // link's href after this handler
            const fullHref = fullHrefOf(option);
            if (fullHref && fullHref !== href) {
              event.currentTarget.setAttribute('href', fullHref);
            }
            const plainClick =
              event.button === 0 &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.shiftKey &&
              !event.altKey;
            if (!href || !plainClick) {
              setPreference(id);
              return;
            }
            event.preventDefault();
            switchTo(option);
          };
          return href ? (
            <a
              key={id}
              href={href}
              className={className}
              data-framework={id}
              aria-current={active ? 'true' : undefined}
              onClick={onClick}
            >
              {docsFrameworks.label(id)}
            </a>
          ) : (
            <button
              key={id}
              type="button"
              className={className}
              data-framework={id}
              aria-current={active ? 'true' : undefined}
              onClick={onClick}
            >
              {docsFrameworks.label(id)}
            </button>
          );
        })}
      </div>
      <span className="docs-framework-select">
        <select
          aria-label="Framework"
          value={current}
          onChange={(event) => {
            const option = options.find((o) => o.id === event.target.value);
            if (option) {
              switchTo(option);
            }
          }}
        >
          {options.map(({ id }) => (
            <option key={id} value={id}>
              {docsFrameworks.label(id)}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}

/** "View this page for Vue" / "React only for now", when the page isn't in the visitor's framework. */
export function DocsFrameworkBanner(props: { className?: string }) {
  const pages = React.useContext(PagesContext);
  const pathname = usePathname();
  const router = useRouter();
  return (
    <FrameworkBanner
      config={DOCS_FRAMEWORKS_CONFIG}
      pages={pages}
      pathname={pathname}
      navigate={router.push}
      className={props.className}
    />
  );
}

import {
  defineFrameworks,
  type FrameworksConfig,
} from '@thedatagrid/docs-kit/frameworks';

import {
  DOCS_DEFAULT_FRAMEWORK,
  DOCS_FALLBACK_NOTICE,
  DOCS_FRAMEWORK_IDS,
  DOCS_FRAMEWORKS_REGISTRY,
  docsFramework,
  type DocsFrameworkId,
} from './docsFrameworksRegistry';

export type { DocsFrameworkId };
export { DOCS_FALLBACK_NOTICE };

/** `{ react: …, vue: … }`: a value per framework of the registry. */
const perFramework = <T>(value: (id: DocsFrameworkId) => T) =>
  Object.fromEntries(DOCS_FRAMEWORK_IDS.map((id) => [id, value(id)])) as Record<
    DocsFrameworkId,
    T
  >;

/**
 * The docs exist once per framework (www/frameworks.json). React keeps
 * `/docs/...`; Vue lives under `/vue/docs/...`. Pages and links are written
 * once, in the React form, and mapped to the page's framework when the site
 * is built.
 */
export const DOCS_FRAMEWORKS_CONFIG: FrameworksConfig<DocsFrameworkId> = {
  default: DOCS_DEFAULT_FRAMEWORK,
  frameworks: perFramework((id) => ({
    label: docsFramework(id).label,
    prefix: docsFramework(id).prefix,
  })),
  roots: DOCS_FRAMEWORKS_REGISTRY.roots,
  storageKey: DOCS_FRAMEWORKS_REGISTRY.storageKey,
};

export const docsFrameworks = defineFrameworks(DOCS_FRAMEWORKS_CONFIG);

/** Each framework's home page: the site's homepage is the React one. */
export const DOCS_FRAMEWORK_HOME = perFramework((id) => docsFramework(id).home);

/**
 * Each framework's benchmark page: `/benchmark` is the React one, then
 * `/vue/benchmark`, `/angular/benchmark` (under the framework's prefix).
 */
export const DOCS_FRAMEWORK_BENCHMARK = perFramework(
  (id) => `${docsFramework(id).prefix}/benchmark`,
);

/** The path of the React benchmark page; `/benchmark` links go to the visitor's. */
export const BENCHMARK_PATH = DOCS_FRAMEWORK_BENCHMARK[DOCS_DEFAULT_FRAMEWORK];

/**
 * `/benchmark` (with a hash or not) for `framework`: its own benchmark page,
 * `/vue/benchmark#results`. `null` for any other link.
 */
export function benchmarkHrefFor(
  href: string,
  framework: DocsFrameworkId,
): string | null {
  const [path, hash] = href.split('#');
  if (path !== BENCHMARK_PATH) {
    return null;
  }
  return DOCS_FRAMEWORK_BENCHMARK[framework] + (hash ? `#${hash}` : '');
}

/** A sidebar tree whose Benchmark entry goes to `framework`'s benchmark page. */
export function mapBenchmarkRoutes<R extends { path?: string; routes?: R[] }>(
  routes: R[],
  framework: DocsFrameworkId,
): R[] {
  return routes.map((route) => ({
    ...route,
    path: (route.path && benchmarkHrefFor(route.path, framework)) || route.path,
    routes: route.routes
      ? mapBenchmarkRoutes(route.routes, framework)
      : route.routes,
  }));
}

/** Each framework's npm package. */
export const DOCS_FRAMEWORK_PACKAGE = perFramework(
  (id) => docsFramework(id).package,
);

/** Neutral paths of the pages each framework has; a framework without a list has every page. */
export type DocsFrameworkPages = Partial<
  Record<DocsFrameworkId, readonly string[]>
>;

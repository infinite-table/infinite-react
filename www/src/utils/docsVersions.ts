// The docs of each major version (www/docsVersions.json). infinite-table.com
// has the latest. An older major has its own site, v<major>.infinite-table.com,
// which keeps only its docs: every other page is on the latest site.
//
// next.config.js sets the version this build is for, from
// source/package.json, and whether it is an older major (scripts/docs-version.cjs).

import config from '../../docsVersions.json' with { type: 'json' };
import registry from '../../frameworks.json' with { type: 'json' };

export const FIRST_VERSIONED_MAJOR: number = config.firstMajor;
export const LATEST_ORIGIN: string = config.latestOrigin;

/** The version of the library these docs are for: '12.1.0'. */
export const DOCS_VERSION: string =
  process.env.NEXT_PUBLIC_DOCS_VERSION || '0.0.0';
export const DOCS_MAJOR = Number(DOCS_VERSION.split('.')[0]);

/** Whether this is the site of an older major. */
export const DOCS_ARCHIVED = process.env.NEXT_PUBLIC_DOCS_ARCHIVED === 'true';

export type DocsVersions = {
  latest: number;
  versions: { major: number; url: string }[];
};

/** The site of a major, given the latest one. */
export const originOfMajor = (major: number, latest: number) =>
  major === latest
    ? LATEST_ORIGIN
    : `https://${config.archiveHost.replace('{major}', String(major))}`;

/** The majors that have docs, newest first (the same as /versions.json). */
export function docsVersions(latest: number): DocsVersions {
  const versions: DocsVersions['versions'] = [];
  for (let major = latest; major >= FIRST_VERSIONED_MAJOR; major--) {
    versions.push({ major, url: originOfMajor(major, latest) });
  }
  return { latest, versions };
}

/**
 * What this build knows: the latest site, that it is the latest; an older
 * one, that the next major came out (that is when it was archived). The older
 * sites then read the live list (useDocsVersions).
 */
export const BUILT_IN_DOCS_VERSIONS = docsVersions(
  DOCS_ARCHIVED ? DOCS_MAJOR + 1 : DOCS_MAJOR,
);

const isDocsVersions = (value: unknown): value is DocsVersions => {
  const v = value as DocsVersions;
  return (
    !!v &&
    Number.isInteger(v.latest) &&
    Array.isArray(v.versions) &&
    v.versions.every(
      (item) =>
        Number.isInteger(item?.major) &&
        typeof item.url === 'string' &&
        /^https:\/\//.test(item.url),
    )
  );
};

let liveVersions: Promise<DocsVersions> | null = null;

/** The list of the latest site, once per page load; the built-in one when it can't be read. */
export function fetchDocsVersions(): Promise<DocsVersions> {
  liveVersions ??= fetch(`${LATEST_ORIGIN}/versions.json`)
    .then((response) => (response.ok ? response.json() : null))
    .then((value) =>
      isDocsVersions(value) && value.latest > DOCS_MAJOR
        ? value
        : BUILT_IN_DOCS_VERSIONS,
    )
    .catch(() => BUILT_IN_DOCS_VERSIONS);
  return liveVersions;
}

/**
 * The query parameters of a link to another version of the docs: the version
 * it comes from. When the page isn't there, its site opens the nearest page
 * that is and adds `missing` (site-worker/src/index.ts).
 */
export const FROM_PARAM = 'from';
export const MISSING_PARAM = 'missing';

/** The same page in another version: `https://v11.infinite-table.com/docs/x?from=v12`. */
export function pageInVersion(
  origin: string,
  pathname: string,
  search = '',
): string {
  const params = new URLSearchParams(search);
  params.delete(FROM_PARAM);
  params.delete(MISSING_PARAM);
  params.set(FROM_PARAM, `v${DOCS_MAJOR}`);
  return `${origin}${pathname}?${params}`;
}

/**
 * Whether the site of an older major has this path: its docs, and the
 * Markdown and text files.
 */
export function archiveHasPath(href: string): boolean {
  const path = href.split(/[?#]/)[0];
  if (/\.(md|txt|json)$/.test(path)) return true;
  return DOCS_PREFIXES.some(
    (prefix) => path === `${prefix}/docs` || path.startsWith(`${prefix}/docs/`),
  );
}

/** `''` (React), `/vue`, `/angular` */
const DOCS_PREFIXES = Object.values(registry.frameworks).map(
  (framework) => framework.prefix,
);

/**
 * A link of the site: on an older major's site, a page it doesn't have (the
 * home pages, pricing, the blog...) is on the latest site.
 */
export function siteHref(href: string): string {
  if (!DOCS_ARCHIVED || !href.startsWith('/') || archiveHasPath(href)) {
    return href;
  }
  return `${LATEST_ORIGIN}${href}`;
}

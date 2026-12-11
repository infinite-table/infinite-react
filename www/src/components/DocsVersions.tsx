'use client';
// The version of the docs: the picker in the header, the banner of an older
// major's site, and the notice of a page that isn't in the version a link
// came from (src/utils/docsVersions.ts).

import * as React from 'react';
import { usePathname } from 'next/navigation';

import {
  BUILT_IN_DOCS_VERSIONS,
  DOCS_ARCHIVED,
  DOCS_MAJOR,
  DOCS_VERSION,
  FROM_PARAM,
  LATEST_ORIGIN,
  MISSING_PARAM,
  fetchDocsVersions,
  pageInVersion,
  type DocsVersions,
} from '@www/utils/docsVersions';

/** The majors that have docs: on an older major's site, from the latest site. */
export function useDocsVersions(): DocsVersions {
  const [versions, setVersions] = React.useState(BUILT_IN_DOCS_VERSIONS);
  React.useEffect(() => {
    if (!DOCS_ARCHIVED) return;
    let current = true;
    fetchDocsVersions().then((live) => current && setVersions(live));
    return () => {
      current = false;
    };
  }, []);
  return versions;
}

/** Opens the page you are on in another version of the docs. */
export function DocsVersionPicker(props: { className?: string }) {
  const { latest, versions } = useDocsVersions();
  const pathname = usePathname() || '/';
  if (versions.length < 2) return null;

  return (
    <label className={`site-version-picker ${props.className ?? ''}`}>
      <span className="sr-only">Version of the docs</span>
      <select
        value={DOCS_MAJOR}
        onChange={(event) => {
          const target = versions.find(
            (version) => version.major === Number(event.target.value),
          );
          if (!target || target.major === DOCS_MAJOR) return;
          window.location.assign(
            pageInVersion(target.url, pathname, window.location.search) +
              window.location.hash,
          );
        }}
      >
        {versions.map(({ major }) => (
          <option key={major} value={major}>
            {`v${major}${major === latest ? ' (latest)' : ''}`}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Coming from another version (`?from=v11`) to a page that wasn't there
 * (`&missing=/docs/x`): the site Worker opened the nearest page there is, or
 * the latest docs have the page and the older version doesn't. The
 * parameters leave the address once read.
 */
function useVersionNotice(pathname: string) {
  const [notice, setNotice] = React.useState<string | null>(null);
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const from = /^v(\d+)$/.exec(url.searchParams.get(FROM_PARAM) ?? '');
    const missing = url.searchParams.get(MISSING_PARAM);
    if (!url.searchParams.has(FROM_PARAM) && !missing) {
      setNotice(null);
      return;
    }
    url.searchParams.delete(FROM_PARAM);
    url.searchParams.delete(MISSING_PARAM);
    window.history.replaceState(window.history.state, '', url);

    if (!from || !missing?.startsWith('/')) {
      setNotice(null);
    } else if (missing === pathname) {
      setNotice(
        `This page isn't in the docs of version ${from[1]}: it came in a later version.`,
      );
    } else {
      setNotice(
        `${missing} isn't in the docs of version ${DOCS_MAJOR}. This is the nearest page that is.`,
      );
    }
  }, [pathname]);
  return [notice, () => setNotice(null)] as const;
}

/** Above the docs page: which version it is for, on an older major's site. */
export function DocsVersionBanner(props: { className?: string }) {
  const pathname = usePathname() || '/';
  const { latest } = useDocsVersions();
  const [notice, dismiss] = useVersionNotice(pathname);
  const className = `dk-framework-banner docs-version-banner ${props.className ?? ''}`;

  return (
    <>
      {DOCS_ARCHIVED ? (
        <div className={className} role="note" data-archived="">
          <span className="dk-framework-banner-text">
            These are the docs of Infinite Table {DOCS_VERSION}. The latest
            version is {latest}.
          </span>
          <a
            className="dk-framework-banner-link"
            href={pageInVersion(LATEST_ORIGIN, pathname)}
          >
            See this page in the latest docs
          </a>
        </div>
      ) : null}
      {notice ? (
        <div className={className} role="status">
          <span className="dk-framework-banner-text">{notice}</span>
          <button
            type="button"
            className="dk-framework-banner-dismiss"
            aria-label="Dismiss"
            title="Dismiss"
            onClick={dismiss}
          >
            ×
          </button>
        </div>
      ) : null}
    </>
  );
}

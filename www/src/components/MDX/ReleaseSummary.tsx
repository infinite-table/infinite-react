import * as React from 'react';

import { DocsLink } from '../DocsLink';
import { formatReleaseDate } from '../../utils/docsReleases';

/**
 * The summary of a release: at the top of its page
 * (content/docs/releases/<version>.page.md), and on the index of the
 * releases, where it also links to that page. The date and the counts come
 * from the page (src/utils/docsReleases.ts), not from the markdown.
 */
export function ReleaseSummary(props: {
  /** On the index: the version the summary is of. */
  version?: string;
  /** `2026-12-10`. Without one, the version isn't published yet. */
  date?: string;
  /** `1 new · 5 improved · 40 fixed` */
  counts?: string;
  /** On the index: the release's page. */
  href?: string;
  children?: React.ReactNode;
}) {
  const { version, date, counts, href, children } = props;
  return (
    <div className="docs-release">
      <div className="docs-release__meta">
        {date ? (
          <time dateTime={date}>{formatReleaseDate(date)}</time>
        ) : (
          <span className="docs-release__unreleased">Unreleased</span>
        )}
        {counts ? <span className="docs-release__counts">{counts}</span> : null}
      </div>
      <div className="docs-release__summary">{children}</div>
      {href ? (
        <div className="docs-release__more">
          <DocsLink href={href as any}>
            {`Full release notes${version ? ` for ${version}` : ''}`}
          </DocsLink>
        </div>
      ) : null}
    </div>
  );
}

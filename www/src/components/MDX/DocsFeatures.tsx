import NextLink from 'next/link';
import * as React from 'react';

/*
 * The list of features on the docs home page (content/docs/index.page.md):
 *
 *   <DocsFeatures>
 *   <DocsFeature icon="sorting" title="Sorting" path="/docs/learn/sorting/overview">
 *   One line about it.
 *   </DocsFeature>
 *   </DocsFeatures>
 *
 * One column, and two from 1024px (styles/docs.css, .docs-features).
 * scripts/generate-llms-docs.js writes each one as a list item with a link.
 */

/**
 * The icons: 24x24, drawn with the color of the text. `dim` is the part of
 * the grid the feature doesn't change, `on` is the part it does.
 */
const ICONS = {
  sorting: (
    <>
      <path className="dim" d="M4 7h9M4 12h6M4 17h3" />
      <path d="M17.5 5v14M14 15.5l3.5 3.5 3.5-3.5" />
    </>
  ),
  'row-grouping': (
    <>
      <rect className="on" x="3" y="4" width="18" height="5" rx="1" />
      <path className="dim" d="M9.5 13.5H21M9.5 18.5H21" />
      <path className="dim" d="M5 12v6.5h1.5M5 13.5h1.5" />
    </>
  ),
  pivoting: (
    <>
      <rect className="dim" x="3" y="3" width="18" height="18" rx="1" />
      <path className="dim" d="M9 15h12M15 9v12" />
      <rect className="on" x="3" y="3" width="18" height="6" rx="1" />
      <rect className="on" x="3" y="9" width="6" height="12" />
    </>
  ),
  aggregations: <path d="M17.5 7V5H6.5l6 7-6 7h11v-2" />,
  'live-pagination': (
    <>
      <path className="dim" d="M4 5h16M4 9.5h16" />
      <path d="M4 14h16" />
      <path d="M8.5 17.5L12 21l3.5-3.5" />
    </>
  ),
  'lazy-loading': (
    <>
      <path d="M4 6h16M4 10.5h16" />
      <path className="dim" strokeDasharray="2.5 2.5" d="M4 15h16M4 19.5h16" />
    </>
  ),
  'keyboard-navigation': (
    <>
      <rect className="on" x="8.75" y="4" width="6.5" height="6.5" rx="1" />
      <rect className="dim" x="1.5" y="13" width="6.5" height="6.5" rx="1" />
      <rect className="dim" x="8.75" y="13" width="6.5" height="6.5" rx="1" />
      <rect className="dim" x="16" y="13" width="6.5" height="6.5" rx="1" />
    </>
  ),
  'column-sizing': (
    <>
      <rect className="dim" x="3" y="4" width="5" height="16" rx="1" />
      <rect className="on" x="11" y="4" width="10" height="16" rx="1" />
      <path d="M13.5 12h5M15.25 10l-2 2 2 2M16.75 10l2 2-2 2" />
    </>
  ),
  'column-grouping': (
    <>
      <rect className="on" x="3" y="4" width="18" height="6" rx="1" />
      <rect className="dim" x="3" y="13" width="8" height="7" rx="1" />
      <rect className="dim" x="13" y="13" width="8" height="7" rx="1" />
    </>
  ),
  filtering: <path className="on" d="M4 5h16l-6.25 7.25V18l-3.5 2v-7.75L4 5z" />,
  theming: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path className="solid" d="M12 3.5a8.5 8.5 0 0 0 0 17z" />
    </>
  ),
  exporting: (
    <>
      <path className="dim" d="M6 3h8.5L19 7.5V21H6z" />
      <path className="dim" d="M14.5 3v4.5H19" />
      <path d="M12.5 11v6.5M9.75 14.75l2.75 2.75 2.75-2.75" />
    </>
  ),
} as const;

export type DocsFeatureIcon = keyof typeof ICONS;

export function DocsFeatures(props: { children?: React.ReactNode }) {
  return <ul className="docs-features">{props.children}</ul>;
}

export function DocsFeature(props: {
  icon: DocsFeatureIcon;
  title: string;
  /** the docs page about it */
  path: string;
  /** one line about the feature */
  children?: React.ReactNode;
}) {
  const { icon, title, path, children } = props;
  return (
    <li className="docs-feature">
      <NextLink href={path} className="docs-feature__link">
        <span className="docs-feature__icon" aria-hidden>
          <svg viewBox="0 0 24 24" width="32" height="32">
            {ICONS[icon]}
          </svg>
        </span>
        <div className="docs-feature__body">
          <div className="docs-feature__title">{title}</div>
          <div className="docs-feature__text">{children}</div>
        </div>
        <span className="docs-feature__arrow" aria-hidden>
          →
        </span>
      </NextLink>
    </li>
  );
}

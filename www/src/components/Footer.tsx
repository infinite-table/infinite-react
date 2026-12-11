import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { docsFrameworks } from '@www/utils/docsFrameworks';
import { docsFrameworksText } from '@www/utils/docsFrameworksRegistry';
import { siteHref } from '@www/utils/docsVersions';

import { useDocsFramework } from './DocsFrameworks';
import { ExternalLink } from './ExternalLink';

type FooterItem = { label: string; href: string };

const COLUMNS: { title: string; items: FooterItem[] }[] = [
  {
    title: 'Product',
    items: [
      { label: 'Get started', href: '/docs/learn/getting-started' },
      { label: 'Demo', href: '/demo' },
      { label: 'Themes', href: '/themes' },
      { label: 'Compare', href: '/compare' },
      { label: 'Benchmark', href: '/benchmark' },
      { label: 'Buy a license', href: '/pricing' },
      { label: 'Blog', href: '/blog' },
    ],
  },
  {
    title: 'Reference',
    items: [
      { label: 'Props', href: '/docs/reference' },
      { label: 'API', href: '/docs/reference/api' },
      { label: 'Releases', href: '/docs/releases' },
      { label: 'llms.txt', href: '/llms.txt' },
    ],
  },
  {
    title: 'Community',
    items: [
      {
        label: 'GitHub',
        href: 'https://github.com/infinite-table/infinite-react',
      },
      { label: 'X / Twitter', href: 'https://twitter.com/get_infinite' },
      { label: 'Community', href: '/community' },
    ],
  },
  {
    title: 'Company',
    items: [
      { label: 'Privacy policy', href: '/privacy' },
      { label: 'License & terms', href: '/eula' },
      { label: 'Email us', href: 'mailto:admin@infinite-table.com' },
    ],
  },
];

function FooterLink({ label, href }: FooterItem) {
  const docs = useDocsFramework();
  if (/^(https:|mailto:)/.test(href)) {
    return <ExternalLink href={href}>{label}</ExternalLink>;
  }
  // a file, not a page: a Next link would prefetch it as a page, and 404
  if (/\.(md|txt)$/.test(href)) {
    return <a href={href}>{label}</a>;
  }
  return <SiteLink href={docs.hrefFor(href)}>{label}</SiteLink>;
}

/** A page of the site: on an older major's site, maybe one of the latest site. */
function SiteLink(props: React.ComponentProps<'a'> & { href: string }) {
  const href = siteHref(props.href);
  return href.startsWith('https:') ? (
    <a {...props} href={href} />
  ) : (
    <Link {...props} href={href} />
  );
}

export const Footer = () => {
  const pathname = usePathname() || '';
  // the docs (of every framework) and the blog have a fixed sidebar on the left
  const besideSidebar =
    docsFrameworks.frameworkOf(pathname) != null ||
    pathname.startsWith('/blog');

  return (
    <footer
      className={`site-footer ${besideSidebar ? 'site-footer--beside-sidebar' : ''}`}
    >
      <div className="site-footer__wrap">
        <div className="site-footer__grid">
          <div className="site-footer__brand">
            <SiteLink
              href="/"
              className="site-brand"
              aria-label="Infinite Table home"
            >
              <i className="site-brand__mark" aria-hidden="true" />
              <span>Infinite Table</span>
            </SiteLink>
            <p>One Table — Infinite Applications.</p>
          </div>
          {COLUMNS.map((column) => (
            <div key={column.title} className="site-footer__col">
              <h3>{column.title}</h3>
              {column.items.map((item) => (
                <FooterLink key={item.href} {...item} />
              ))}
            </div>
          ))}
        </div>
        <div className="site-footer__base">
          <span>© {new Date().getFullYear()} Infinite Table</span>
          <span>{`${docsFrameworksText()} DataGrid`}</span>
        </div>
      </div>
    </footer>
  );
};

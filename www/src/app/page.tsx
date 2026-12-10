import { JsonLd } from '@www/compare/components/sections';
import { HomePage } from '@www/components/home/HomePage';
import { asMeta } from '@www/utils/asMeta';
import { sortedPosts } from './blog/sortedPosts';

const seoTitle =
  'Infinite Table DataGrid for React — One Table — Infinite Applications.';
const seoDescription = `Infinite Table is the modern React DataGrid for building React apps — faster. Virtualized, with sorting, row grouping, pivoting, aggregations, filtering and lazy loading. Every feature is free with a "Powered by" footer link.`;

export const metadata = asMeta({
  title: seoTitle,
  description: seoDescription,
});

// tells search engines which profiles belong to Infinite Table
const siteJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://infinite-table.com/#organization',
      name: 'Infinite Table',
      url: 'https://infinite-table.com',
      logo: 'https://infinite-table.com/logo-infinite-square-2x.png',
      sameAs: [
        'https://github.com/infinite-table',
        'https://www.npmjs.com/package/@infinite-table/infinite-react',
        'https://x.com/get_infinite',
        'https://www.youtube.com/@infinite-table',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': 'https://infinite-table.com/#website',
      name: 'Infinite Table',
      url: 'https://infinite-table.com',
      publisher: { '@id': 'https://infinite-table.com/#organization' },
    },
  ],
};

export default function Home() {
  return (
    <>
      <JsonLd data={siteJsonLd} />
      <HomePage
        posts={sortedPosts.filter((post) => !post.hide_in_homepage).slice(0, 4)}
      />
    </>
  );
}

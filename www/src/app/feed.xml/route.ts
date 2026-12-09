import { getBlogPosts } from '@www/utils/blogUtils';

const BASE_URL = 'https://infinite-table.com';

// required for `output: 'export'` — emits a static feed.xml at build time
export const dynamic = 'force-static';

function escapeXml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The RSS feed of the blog: every published post, newest first. */
export function GET() {
  const items = getBlogPosts({ skipDrafts: true }).map((post) => {
    const url = escapeXml(`${BASE_URL}${post.path}`);
    return [
      '<item>',
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      post.date
        ? `<pubDate>${new Date(post.date).toUTCString()}</pubDate>`
        : '',
      post.description
        ? `<description>${escapeXml(post.description)}</description>`
        : '',
      '</item>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Infinite Table blog</title>
<link>${BASE_URL}/blog</link>
<description>News, guides and benchmarks from Infinite Table, the DataGrid for React, Vue and Angular.</description>
<language>en</language>
<atom:link href="${BASE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
${items.join('\n')}
</channel>
</rss>
`;

  return new Response(feed, {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
  });
}

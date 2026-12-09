import { MetadataRoute } from 'next';

import { competitors } from '@www/compare/matrix';
import { siteContent } from '@www/content';
import { getBlogPosts } from '@www/utils/blogUtils';
import {
  docsHasPage,
  getDocsPage,
  getDocsPagePaths,
} from '@www/utils/docsFrameworkContent';
import {
  docsFrameworks,
  DOCS_FRAMEWORK_BENCHMARK,
  DOCS_FRAMEWORK_HOME,
} from '@www/utils/docsFrameworks';

import { getAllTagsFromPosts, tagHref } from './blog/blogTagUtils';

const BASE_URL = 'https://infinite-table.com';

// required for `output: 'export'` — emits a static sitemap.xml at build time
export const dynamic = 'force-static';

function normalizePath(path: string) {
  return path !== '/' && path.endsWith('/') ? path.slice(0, -1) : path;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const urls = new Map<string, MetadataRoute.Sitemap[number]>();

  const add = (path: string, entry?: Partial<MetadataRoute.Sitemap[number]>) => {
    const normalized = normalizePath(path);
    urls.set(normalized, {
      url: `${BASE_URL}${normalized === '/' ? '' : normalized}`,
      ...entry,
    });
  };

  // app-router pages that don't come from markdown content
  add('/');
  add('/blog');
  add('/pricing');
  add('/demo');
  add('/themes');
  add('/compare');
  competitors.forEach((product) => {
    add(`/compare/${product.id}`, { lastModified: new Date(product.lastVerified) });
  });
  // the benchmark of every framework: /benchmark, /vue/benchmark, ...
  docsFrameworks.ids.forEach((framework) =>
    add(DOCS_FRAMEWORK_BENCHMARK[framework]),
  );

  // all markdown-driven pages: the React docs, community, eula, privacy.
  // blog posts are added below (with dates and draft filtering), so skip them here.
  siteContent.routes.forEach((route) => {
    const path = normalizePath(route.routePath);
    if (
      path === '/404' ||
      path.startsWith('/blog') ||
      route.frontmatter?.draft === true ||
      // a moved page: its old URL redirects
      route.frontmatter?.redirect_to ||
      // a docs page written only for other frameworks (`react: false`)
      (docsFrameworks.frameworkOf(path) != null &&
        !docsHasPage(path, docsFrameworks.default))
    ) {
      return;
    }
    add(path);
  });

  // the docs of the other frameworks: their home (/vue) and the pages that
  // have a version for them, under their prefix (/vue/docs)
  docsFrameworks.ids
    .filter((framework) => framework !== docsFrameworks.default)
    .forEach((framework) => {
      add(DOCS_FRAMEWORK_HOME[framework]);
      getDocsPagePaths(framework).forEach((neutralPath) => {
        // like the React pages above: drafts and moved pages stay out
        const frontmatter = getDocsPage(neutralPath)?.frontmatter;
        if (frontmatter?.draft === true || frontmatter?.redirect_to) {
          return;
        }
        add(docsFrameworks.pathFor(neutralPath, framework));
      });
    });

  const posts = getBlogPosts({ skipDrafts: true });

  posts.forEach((post) => {
    add(post.path, {
      lastModified: post.date ? new Date(post.date) : undefined,
    });
  });

  getAllTagsFromPosts(posts).forEach((tag) => {
    add(tagHref(tag));
  });

  return Array.from(urls.values());
}

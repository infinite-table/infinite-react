// What the link check (remarkCheckLinks, from docs-kit) needs to know about
// this site: which component links to which reference page, the id a heading
// gets, and what is at a path.
//
// Imported by Node scripts as well (scripts/check-links.mjs), like
// docsReferenceNames.ts: relative imports only, with their `.ts` extension,
// and no TypeScript syntax that needs transpiling. The docs-kit functions are
// passed in, as the site and the scripts load the kit in different ways.
import fs from 'node:fs';
import path from 'node:path';

import { docsPropAnchors } from './docsReferenceNames.ts';
import { frontmatterHasFramework } from './docsFrameworkPages.ts';
import {
  DOCS_DEFAULT_FRAMEWORK,
  DOCS_FRAMEWORK_IDS,
  DOCS_FRAMEWORKS_REGISTRY,
  docsFramework,
} from './docsFrameworksRegistry.ts';
import {
  DOCS_LINK_ATTRIBUTES,
  DOCS_REFERENCE_LINKS,
} from './docsReferenceLinks.ts';
import { RELEASES_PATH, releaseAnchors } from './docsReleases.ts';
import { getHashForText } from './getMarkdownHeadings.ts';
import { toHashUrl } from './toHashUrl.ts';

export { DOCS_LINK_ATTRIBUTES, DOCS_REFERENCE_LINKS };

/** The components of the reference pages whose entries Angular names differently. */
const PROPS_COMPONENT_OF_PAGE: Record<string, 'InfiniteTable' | 'DataSource'> =
  {
    '/docs/reference/infinite-table-props': 'InfiniteTable',
    '/docs/reference/datasource-props': 'DataSource',
  };

/**
 * The id the site gives a heading (components/Heading.tsx): only a heading
 * of level 1 to 3 that is plain text has one. `## Using \`sortInfo\``, or a
 * heading with a link in it, has no id, so nothing can link to it.
 */
export function docsHeadingId(_text: string, heading: any): string | null {
  const [only, ...rest] = heading.children ?? [];
  if (heading.depth > 3 || rest.length || only?.type !== 'text') {
    return null;
  }
  return toHashUrl(getHashForText(only.value)) || null;
}

type ContentPage = {
  content: string;
  routePath: string;
  frontmatter?: Record<string, unknown>;
};

type CollectAnchors = (
  tree: any,
  options: {
    headingId: (text: string, heading: any) => string | null | undefined;
    jsxIds: Record<string, string[]>;
  },
) => Set<string>;

const withoutTrailingSlash = (pathname: string) =>
  pathname.replace(/(.)\/$/, '$1');

/**
 * `resolve` for remarkCheckLinks: the markdown page at a path, `true` for a
 * path the site serves in another way, `null` for nothing.
 *
 * A page has the ids of every framework's version of it (a link is written
 * once, for all of them): its headings, without those inside a reference
 * entry (they aren't in the page until the entry is opened), the `id`s in
 * it, and its reference entries, each by its name (`columns.field`), by its
 * element id (`columns-field`) and by its Angular names. Typed links are
 * checked against the entries: the `<Prop name>`s of a reference page, and
 * the versions of the releases index (with the `<ReleasesIndex />` filled
 * in: `withReleasesIndex`).
 *
 * `/vue/docs/x` is the page `/docs/x`, when it has a Vue version.
 */
export function createDocsLinkResolver(options: {
  /** The content index: the pages by route path (src/.gen/index.json). */
  paths: Record<string, ContentPage>;
  /** Markdown (MDX) to mdast. */
  parse: (markdown: string) => any;
  /** `collectAnchors` of docs-kit. */
  collectAnchors: CollectAnchors;
  /** A path that isn't a markdown page but exists: an app page, a public file. */
  isOtherPath: (pathname: string) => boolean;
}) {
  const pages = new Map<string, ContentPage>();
  for (const page of Object.values(options.paths)) {
    pages.set(withoutTrailingSlash(page.routePath), page);
  }
  const targets = new Map<
    string,
    { anchors: Set<string>; entries: Set<string> }
  >();

  const targetOf = (pathname: string, page: ContentPage) => {
    let target = targets.get(pathname);
    if (!target) {
      const tree = options.parse(page.content.replace(/<!--[\s\S]*?-->/g, ''));
      // the reference entries: `<Prop name>`
      const entries = options.collectAnchors(tree, {
        headingId: () => null,
        jsxIds: { Prop: ['name'] },
      });
      // a heading inside an entry isn't in the page until the entry is opened
      dropHeadingsInEntries(tree, false);
      const anchors = options.collectAnchors(tree, {
        headingId: docsHeadingId,
        jsxIds: {},
      });
      const component = PROPS_COMPONENT_OF_PAGE[pathname];
      for (const entry of entries) {
        anchors.add(entry);
        anchors.add(entry.replaceAll('.', '-'));
        if (component) {
          for (const framework of DOCS_FRAMEWORK_IDS) {
            for (const other of docsPropAnchors(framework, component, entry)) {
              anchors.add(other);
            }
          }
        }
      }
      // the versions, for `<ReleaseLink version>`
      if (pathname === RELEASES_PATH) {
        for (const version of releaseAnchors(page.content).keys()) {
          entries.add(version);
        }
      }
      target = { anchors, entries };
      targets.set(pathname, target);
    }
    return target;
  };

  // `/vue/docs/x`: the page of another framework, linked as such
  const otherFrameworks = DOCS_FRAMEWORK_IDS.filter(
    (id) => id !== DOCS_DEFAULT_FRAMEWORK,
  ).map((id) => ({ id, prefix: docsFramework(id).prefix }));

  return (pathname: string) => {
    let page = pages.get(pathname);
    for (const { id, prefix } of otherFrameworks) {
      if (
        !DOCS_FRAMEWORKS_REGISTRY.roots.some(
          (root) =>
            pathname === prefix + root ||
            pathname.startsWith(`${prefix}${root}/`),
        )
      ) {
        continue;
      }
      pathname = pathname.slice(prefix.length);
      page = pages.get(pathname);
      if (page && !frontmatterHasFramework(page.frontmatter, id)) {
        return null;
      }
      break;
    }
    if (page) {
      return targetOf(pathname, page);
    }
    return options.isOtherPath(pathname) ? true : null;
  };
}

function dropHeadingsInEntries(node: any, inEntry: boolean) {
  if (!node.children) {
    return;
  }
  const isEntry =
    inEntry ||
    ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
      node.name === 'Prop');
  if (isEntry) {
    node.children = node.children.filter(
      (child: any) => child.type !== 'heading',
    );
  }
  for (const child of node.children) {
    dropHeadingsInEntries(child, isEntry);
  }
}

/** Anchors that aren't ids: the search of a reference page (`#search=sort`). */
export const isDocsSearchAnchor = (anchor: string) =>
  anchor.startsWith('search=');

/**
 * `isOtherPath` for the resolver: is a path one of the app's own pages
 * (src/app: `/pricing`, `/compare/<id>`, `/vue`) or a file in `public`?
 * A dynamic segment (`[competitor]`) stands for any one segment. Catch-all
 * routes are the markdown pages, which the content index knows.
 */
export function createOtherPathCheck(options: {
  /** `www/src/app` */
  appDir: string;
  /** `www/public` */
  publicDir: string;
}) {
  const routes: RegExp[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const name = entry.name;
        if (name.startsWith('[...') || name.startsWith('_')) continue;
        walk(
          path.join(dir, name),
          // a route group: `(docs)` isn't part of the URL
          name.startsWith('(') ? segments : [...segments, name],
        );
      } else if (/^(page|route)\.(tsx?|jsx?)$/.test(entry.name)) {
        const pattern = segments
          .map((segment) =>
            segment.startsWith('[')
              ? '[^/]+'
              : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
          )
          .join('/');
        routes.push(new RegExp(`^/${pattern}$`));
      }
    }
  };
  walk(options.appDir, []);

  const isPublicFile = (pathname: string) => {
    const file = path.join(options.publicDir, pathname);
    return (
      file.startsWith(options.publicDir + path.sep) &&
      fs.existsSync(file) &&
      fs.statSync(file).isFile()
    );
  };

  return (pathname: string) =>
    routes.some((route) => route.test(pathname)) || isPublicFile(pathname);
}

/**
 * How many lines of a page's file are before its content in the content
 * index (which has no frontmatter): a line of the content + this is the line
 * in the file.
 */
export function contentLineOffset(source: string, content: string): number {
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n/.exec(source);
  if (!frontmatter) {
    return 0;
  }
  const linesOf = (text: string) => text.split('\n').length - 1;
  const blankStart = (text: string) => /^\s*/.exec(text)?.[0] ?? '';
  return (
    linesOf(frontmatter[0]) +
    linesOf(blankStart(source.slice(frontmatter[0].length))) -
    linesOf(blankStart(content))
  );
}

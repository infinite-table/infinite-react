// Server side: the link check of a docs page as it is compiled
// (components/renderMarkdownPage.tsx). scripts/check-links.mjs runs the same
// check on every page without building the site.
import fs from 'node:fs';
import path from 'node:path';

import { createProcessor } from '@mdx-js/mdx';
import {
  collectAnchors,
  DeadLinksError,
  remarkCheckLinks,
  type LinkProblem,
} from '@thedatagrid/docs-kit/remark';
import remarkGfm from 'remark-gfm';

import { siteContent, siteReleases } from '../content';
import {
  contentLineOffset,
  createDocsLinkResolver,
  createOtherPathCheck,
  DOCS_LINK_ATTRIBUTES,
  DOCS_REFERENCE_LINKS,
  isDocsSearchAnchor,
} from './docsLinkCheck';
import { isReleasesPath, RELEASES_PATH } from './docsReleases';
import type { MarkdownFileInfo } from './MarkdownFileInfo';

let resolver: ReturnType<typeof createDocsLinkResolver> | undefined;

/** What is at a path of the site. The ids of a page are read once. */
function docsLinkResolver() {
  if (!resolver) {
    const parser = createProcessor({
      format: 'mdx',
      remarkPlugins: [remarkGfm],
    });
    resolver = createDocsLinkResolver({
      paths: siteContent.paths,
      parse: (markdown) => parser.parse(markdown),
      collectAnchors,
      // the site is built and served from www
      isOtherPath: createOtherPathCheck({
        appDir: path.join(process.cwd(), 'src/app'),
        publicDir: path.join(process.cwd(), 'public'),
      }),
    });
  }
  return resolver;
}

/**
 * The remark plugin that checks the links of a page: the page and the
 * `#anchor` of a markdown link, the entry of a typed link
 * (`<PropLink name="x" />`).
 *
 * The pages of the releases fail the build for any of them. The other pages
 * fail it only for a link to a page that doesn't exist, as before this
 * check: `npm run check:links` lists what else they have.
 */
export function docsLinkCheck(fileInfo: MarkdownFileInfo) {
  const pagePath = fileInfo.routePath.replace(/(.)\/$/, '$1');
  const strict = isReleasesPath(pagePath);
  const file = `content${fileInfo.folderPath}${fileInfo.fileName}`;

  return remarkCheckLinks({
    pagePath,
    file,
    resolve: docsLinkResolver(),
    referenceLinks: DOCS_REFERENCE_LINKS,
    jsxAttributes: DOCS_LINK_ATTRIBUTES,
    ignoreAnchor: isDocsSearchAnchor,
    onProblems: (problems: LinkProblem[]) => {
      const failing = strict
        ? problems
        : problems.filter((problem) => problem.kind === 'page');
      if (!failing.length) {
        return;
      }
      throw new DeadLinksError(
        withFileLines(failing, fileInfo, pagePath),
        file,
      );
    },
  });
}

/** The problems with their lines in the file: the content index has no frontmatter. */
function withFileLines(
  problems: LinkProblem[],
  fileInfo: MarkdownFileInfo,
  pagePath: string,
): LinkProblem[] {
  let offset = 0;
  try {
    offset = contentLineOffset(
      fs.readFileSync(fileInfo.fileAbsolutePath, 'utf8'),
      fileInfo.content,
    );
  } catch {
    // the file isn't where the content index says: the lines of the content
  }
  // the index of the releases is compiled with its <ReleasesIndex /> filled in
  const sourceLine =
    pagePath === RELEASES_PATH
      ? siteReleases.sourceLine
      : (line: number) => line;
  return problems.map((problem) =>
    problem.line == null
      ? problem
      : { ...problem, line: sourceLine(problem.line) + offset },
  );
}

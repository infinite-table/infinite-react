#!/usr/bin/env node
// Checks the links of every markdown page (docs, blog, the other pages),
// without building the site: a link to a page that doesn't exist, a
// `#anchor` the page doesn't have, a typed link (`<PropLink name="x" />`)
// to an entry its reference page doesn't have. Also checks the pages of the
// releases against their template (src/utils/docsReleases.ts).
//
// The site build runs the same checks on the pages it renders
// (src/components/renderMarkdownPage.tsx). It fails for any of these on the
// pages of the releases, and on the other pages only for a link to a page
// that doesn't exist.
//
//   npm run check:links                 every page; exit code 1 for a dead link
//   npm run check:links -- docs/releases   only the pages under content/docs/releases
//   npm run check:links -- --report     list them, exit code 0
//   npm run check:links -- --json       the problems as JSON
//
// Needs the content index: `npm run index-content`.
import fs from 'node:fs';
import path from 'node:path';

import { createProcessor } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';

import {
  contentLineOffset,
  createDocsLinkResolver,
  createOtherPathCheck,
  DOCS_LINK_ATTRIBUTES,
  DOCS_REFERENCE_LINKS,
  isDocsSearchAnchor,
} from '../src/utils/docsLinkCheck.ts';
import {
  isReleasesPath,
  RELEASES_PATH,
  releaseProblemsMessage,
  withReleasesIndex,
} from '../src/utils/docsReleases.ts';
import { importDocsKit } from './docs-kit-import.mjs';

const WWW_DIR = path.resolve(import.meta.dirname, '..');
const INDEX_FILE = path.join(WWW_DIR, 'src/.gen/index.json');

const args = process.argv.slice(2);
const report = args.includes('--report');
const json = args.includes('--json');
const only = args
  .filter((arg) => !arg.startsWith('--'))
  .map((arg) => '/' + arg.replace(/^\/?(content\/)?/, '').replace(/\/$/, ''));

if (!fs.existsSync(INDEX_FILE)) {
  console.error('No content index: run `npm run index-content` first.');
  process.exit(1);
}
// the index of the releases with its <ReleasesIndex /> filled in, as the site has it
const releases = withReleasesIndex(
  JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')),
);
const { paths } = releases.content;
const { collectAnchors, remarkCheckLinks } = await importDocsKit('remark');

const parser = createProcessor({ format: 'mdx', remarkPlugins: [remarkGfm] });
const resolve = createDocsLinkResolver({
  paths,
  parse: (markdown) => parser.parse(markdown),
  collectAnchors,
  isOtherPath: createOtherPathCheck({
    appDir: path.join(WWW_DIR, 'src/app'),
    publicDir: path.join(WWW_DIR, 'public'),
  }),
});

const problems = [];
/** The pages of the releases that don't follow the template: a message for each. */
const templateProblems = [];
let checked = 0;
for (const page of Object.values(paths)) {
  const pagePath = page.routePath.replace(/(.)\/$/, '$1');
  if (only.length && !only.some((prefix) => pagePath.startsWith(prefix))) {
    continue;
  }
  checked++;
  const file = path.relative(WWW_DIR, page.fileAbsolutePath);
  if (isReleasesPath(pagePath)) {
    const message = releaseProblemsMessage(pagePath, releases);
    if (message) {
      templateProblems.push(message);
    }
  }
  // the content index has no frontmatter: the lines are those of the file
  const lineOffset = contentLineOffset(
    fs.readFileSync(page.fileAbsolutePath, 'utf8'),
    page.content,
  );
  const sourceLine =
    pagePath === RELEASES_PATH ? releases.sourceLine : (line) => line;
  const processor = createProcessor({
    format: 'mdx',
    remarkPlugins: [
      remarkGfm,
      remarkCheckLinks({
        pagePath,
        file,
        resolve,
        referenceLinks: DOCS_REFERENCE_LINKS,
        jsxAttributes: DOCS_LINK_ATTRIBUTES,
        ignoreAnchor: isDocsSearchAnchor,
        onProblems: (found) =>
          problems.push(
            ...found.map((problem) => ({
              ...problem,
              line: sourceLine(problem.line) + lineOffset,
            })),
          ),
      }),
    ],
  });
  const tree = processor.parse(page.content.replace(/<!--[\s\S]*?-->/g, ''));
  await processor.run(tree);
}

if (json) {
  console.log(
    JSON.stringify({ links: problems, templates: templateProblems }, null, 2),
  );
} else {
  for (const message of templateProblems) {
    console.log(`\n${message}`);
  }
  const byFile = Map.groupBy(problems, (problem) => problem.file);
  for (const [file, list] of byFile) {
    console.log(`\n${file}`);
    for (const problem of list) {
      const suggestions = problem.suggestions.length
        ? ` Did you mean ${problem.suggestions
            .map((name) => `"${name}"`)
            .join(', ')}?`
        : '';
      console.log(
        `  ${problem.line}:${problem.column}  ${problem.link}: ${problem.message}${suggestions}`,
      );
    }
  }
  const kinds = Object.entries(
    Object.groupBy(problems, (problem) => problem.kind),
  ).map(([kind, list]) => `${list.length} ${kind}`);
  console.log(
    `\n${checked} pages checked: ${
      problems.length
        ? `${problems.length} dead links in ${byFile.size} pages (${kinds.join(
            ', ',
          )})`
        : 'no dead links'
    }.`,
  );
}
// not process.exit(): piped output would be cut short
process.exitCode =
  (problems.length || templateProblems.length) && !report ? 1 : 0;

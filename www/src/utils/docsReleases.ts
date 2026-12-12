// The release notes. A release has its own page,
// content/docs/releases/<version>.page.md, written to a template:
//
//   ---
//   title: Infinite Table 12.1.1
//   version: 12.1.1
//   date: 2026-12-14      (absent while the version isn't published)
//   vue: true
//   angular: true
//   ---
//
//   <ReleaseSummary>
//   What the release is about, in a few sentences or bullets.
//   </ReleaseSummary>
//
//   ## Breaking           (each section is optional, in this order)
//   ## New
//   ## Improved
//   ## Fixed
//
// A section is a list ("- "). A long one can be split in groups, each with a
// lead-in on a line of its own: **Tree data.**
//
// The index (content/docs/releases/index.page.md) has a `<ReleasesIndex />`
// line: on the site it becomes the summaries of the releases that have a
// page, newest first, and in `/docs/releases/index.md` their full notes. The
// older releases are written in the index itself, below that line.
//
// Imported by Node scripts as well (scripts/check-links.mjs,
// scripts/generate-llms-docs.js): relative imports only, with their `.ts`
// extension, and no TypeScript syntax that needs transpiling.
import {
  DOCS_DEFAULT_FRAMEWORK,
  DOCS_FRAMEWORK_IDS,
} from './docsFrameworksRegistry.ts';
import { getHashForText } from './getMarkdownHeadings.ts';
import { toHashUrl } from './toHashUrl.ts';

/** The index of the releases. A release is at `/docs/releases/<version>`. */
export const RELEASES_PATH = '/docs/releases';

/** The sections of a release page, in the order they are written. */
export const RELEASE_SECTIONS = ['Breaking', 'New', 'Improved', 'Fixed'];

/** The longest a summary can be. */
export const RELEASE_SUMMARY_MAX_WORDS = 120;

const VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
const INDEX_MARKER_RE = /^<ReleasesIndex\s*\/>[ \t]*$/gm;
const SUMMARY_RE =
  /^\s*<ReleaseSummary>[ \t]*\n([\s\S]*?)\n<\/ReleaseSummary>[ \t]*(?:\n|$)/;

type ContentPage = {
  content: string;
  routePath: string;
  folderPath?: string;
  fileName?: string;
  frontmatter?: Record<string, any>;
};

/** `content/docs/releases/12.1.1.page.md` */
const fileOf = (page: ContentPage) =>
  page.fileName
    ? `content${page.folderPath ?? '/'}${page.fileName}`
    : page.routePath;

type SiteContent<PAGE extends ContentPage> = {
  paths: Record<string, PAGE>;
  routes: PAGE[];
};

export type ReleaseSection = {
  name: string;
  /** The section's markdown, without its heading. */
  body: string;
  /** How many items its lists have. */
  count: number;
};

export type Release = {
  version: string;
  /** `2026-12-10`, or `null` while the version isn't published. */
  date: string | null;
  /** `/docs/releases/12.1.1` */
  path: string;
  /** The markdown inside `<ReleaseSummary>`. */
  summary: string;
  sections: ReleaseSection[];
  /** `1 new · 5 improved · 40 fixed` */
  counts: string;
  /** What the page has that the template doesn't allow. */
  problems: string[];
  /** The page's file, as the content index names it. */
  file: string;
};

const withoutTrailingSlash = (pathname: string) =>
  pathname.replace(/(.)\/$/, '$1');

/** A page under `/docs/releases` whose name starts with a digit is a release. */
export function isReleasePath(routePath: string): boolean {
  const pathname = withoutTrailingSlash(routePath);
  return (
    pathname.startsWith(`${RELEASES_PATH}/`) &&
    /^\d/.test(pathname.slice(RELEASES_PATH.length + 1))
  );
}

/** Is the page the index of the releases, or the page of one? */
export function isReleasesPath(routePath: string): boolean {
  return (
    withoutTrailingSlash(routePath) === RELEASES_PATH ||
    isReleasePath(routePath)
  );
}

/** Newest first. */
export function compareReleaseVersions(a: string, b: string): number {
  const partsOf = (version: string) =>
    version.split(/[.-]/).map((part) => Number(part) || 0);
  const [one, two] = [partsOf(a), partsOf(b)];
  for (let i = 0; i < 3; i++) {
    if (one[i] !== two[i]) {
      return (two[i] ?? 0) - (one[i] ?? 0);
    }
  }
  return 0;
}

/** Text without tags; a self-closing one (a typed link) shows a word. */
const wordsOf = (markdown: string) =>
  markdown
    .replace(/<[^>]*\/>/g, ' link ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\]\([^)]*\)/g, ' ')
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

const shown = (line: string) =>
  line.length > 60 ? `${line.slice(0, 60)}…` : line;

/** A release page, read by its template. `problems` lists what doesn't fit it. */
export function parseRelease(page: ContentPage): Release {
  const pathname = withoutTrailingSlash(page.routePath);
  const version = pathname.slice(RELEASES_PATH.length + 1);
  const frontmatter = page.frontmatter ?? {};
  const problems: string[] = [];

  if (!VERSION_RE.test(version)) {
    problems.push(
      `the file name "${version}" isn't a version, like 12.1.1 (the pages of /docs/releases whose name starts with a digit are releases)`,
    );
  }
  if (String(frontmatter.version ?? '') !== version) {
    problems.push(
      `"version: ${
        frontmatter.version ?? ''
      }" in the frontmatter has to be the file's name: ${version}`,
    );
  }
  const title = `Infinite Table ${version}`;
  if (frontmatter.title !== title) {
    problems.push(`the title has to be "${title}"`);
  }
  for (const framework of DOCS_FRAMEWORK_IDS) {
    if (
      framework !== DOCS_DEFAULT_FRAMEWORK &&
      (frontmatter[framework] == null || frontmatter[framework] === false)
    ) {
      problems.push(
        `"${framework}: true" is missing from the frontmatter: a release has a page in every framework`,
      );
    }
  }
  if (frontmatter[DOCS_DEFAULT_FRAMEWORK] === false) {
    problems.push(
      `"${DOCS_DEFAULT_FRAMEWORK}: false" in the frontmatter: a release has a page in every framework`,
    );
  }

  // the content index has a date as an ISO timestamp
  let date: string | null = null;
  if (frontmatter.date != null) {
    const text = String(frontmatter.date);
    if (
      /^\d{4}-\d{2}-\d{2}/.test(text) &&
      !Number.isNaN(Date.parse(text.slice(0, 10)))
    ) {
      date = text.slice(0, 10);
    } else {
      problems.push(`"date: ${text}" isn't a date, like 2026-12-14`);
    }
  }

  let body = page.content.replace(/<!--[\s\S]*?-->/g, '');
  let summary = '';
  const summaryMatch = SUMMARY_RE.exec(body);
  if (!summaryMatch) {
    problems.push(
      'the page has to start with a <ReleaseSummary> block (the tags on lines of their own)',
    );
  } else {
    summary = summaryMatch[1].trim();
    body = body.slice(summaryMatch[0].length);
    // the summary is shown on the index too: a relative link or a `#x` one
    // would go somewhere else there
    for (const match of summary.matchAll(
      /\]\(([^)\s]+)[^)]*\)|\bhref="([^"]*)"/g,
    )) {
      const href = match[1] ?? match[2];
      if (!/^(\/|[a-z][a-z0-9+.-]*:)/i.test(href)) {
        problems.push(
          `the <ReleaseSummary> links to "${href}": its links have to start with / (it is shown on the index too)`,
        );
      }
    }
    const words = wordsOf(summary);
    if (!words) {
      problems.push('the <ReleaseSummary> is empty');
    } else if (words > RELEASE_SUMMARY_MAX_WORDS) {
      problems.push(
        `the <ReleaseSummary> has ${words} words: ${RELEASE_SUMMARY_MAX_WORDS} at most`,
      );
    }
  }

  const sections: ReleaseSection[] = [];
  let section: (ReleaseSection & { lines: string[] }) | null = null;
  let lastSectionIndex = -1;
  /** A group's lead-in that has no item after it yet. */
  let openGroup: string | null = null;
  let inItem = false;
  const closeSection = () => {
    if (!section) {
      return;
    }
    if (openGroup) {
      problems.push(
        `the group ${openGroup} of ## ${section.name} has no items`,
      );
    }
    if (!section.count) {
      problems.push(`## ${section.name} is empty: leave the section out`);
    }
    section.body = section.lines.join('\n').trim();
    sections.push({
      name: section.name,
      body: section.body,
      count: section.count,
    });
  };

  for (const line of body.split('\n')) {
    const heading = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
    if (heading) {
      closeSection();
      section = null;
      openGroup = null;
      inItem = false;
      const index = RELEASE_SECTIONS.indexOf(heading[2]);
      if (heading[1] !== '##' || index === -1) {
        problems.push(
          `"${shown(
            line,
          )}" isn't a section of the template: ${RELEASE_SECTIONS.map(
            (name) => `## ${name}`,
          ).join(', ')}`,
        );
        continue;
      }
      if (index <= lastSectionIndex) {
        problems.push(
          `## ${
            heading[2]
          } is out of order: the sections are ${RELEASE_SECTIONS.join(
            ', ',
          )}, each once`,
        );
      }
      lastSectionIndex = Math.max(lastSectionIndex, index);
      section = { name: heading[2], body: '', count: 0, lines: [] };
      continue;
    }
    if (!section) {
      if (line.trim()) {
        problems.push(
          `"${shown(line)}" is outside the sections (${RELEASE_SECTIONS.map(
            (name) => `## ${name}`,
          ).join(', ')})`,
        );
      }
      continue;
    }
    section.lines.push(line);
    if (!line.trim()) {
      continue;
    }
    if (line.startsWith('- ')) {
      section.count++;
      openGroup = null;
      inItem = true;
    } else if (/^(?: {2,}|\t)/.test(line) && inItem) {
      // more of the item above: text, a fence, a nested list
    } else if (/^\*\*[^*]+\*\*$/.test(line.trimEnd())) {
      if (openGroup) {
        problems.push(
          `the group ${openGroup} of ## ${section.name} has no items`,
        );
      }
      openGroup = line.trimEnd();
      inItem = false;
    } else {
      problems.push(
        `"${shown(line)}" in ## ${
          section.name
        }: a section has only list items ("- …", their other lines indented) and the lead-ins of its groups (**Tree data.**)`,
      );
    }
  }
  closeSection();
  if (!sections.length) {
    problems.push(
      `the page has no sections: ${RELEASE_SECTIONS.map(
        (name) => `## ${name}`,
      ).join(', ')}`,
    );
  }

  return {
    version,
    date,
    path: pathname,
    summary,
    sections,
    counts: sections
      .map((section) => `${section.count} ${section.name.toLowerCase()}`)
      .join(' · '),
    problems,
    file: fileOf(page),
  };
}

/** The releases that have a page, newest first. */
export function releasesOf(paths: Record<string, ContentPage>): Release[] {
  return Object.values(paths)
    .filter((page) => isReleasePath(page.routePath))
    .map(parseRelease)
    .sort((a, b) => compareReleaseVersions(a.version, b.version));
}

/** The versions written in the index itself, with the ids of their headings. */
export function releaseAnchors(indexContent: string): Map<string, string> {
  const anchors = new Map<string, string>();
  for (const match of indexContent.matchAll(/^## +((\d[^\s]*).*?)\s*$/gm)) {
    if (VERSION_RE.test(match[2]) && !anchors.has(match[2])) {
      anchors.set(match[2], toHashUrl(getHashForText(match[1])));
    }
  }
  return anchors;
}

/**
 * The description of a release page (its `<meta>` and the line under the
 * title of its `.md`). "React" is replaced by the page's framework.
 */
const releaseDescription = (release: Release) =>
  `What is new, improved and fixed in version ${release.version} | Infinite Table DataGrid for React`;

/** What `<ReleasesIndex />` stands for on the site: the summary of each release. */
function summariesMarkdown(releases: Release[]): string {
  return releases
    .map((release) =>
      [
        `## ${release.version}`,
        '',
        `<ReleaseSummary version="${release.version}"${
          release.date ? ` date="${release.date}"` : ''
        } counts="${release.counts}" href="${release.path}">`,
        '',
        release.summary,
        '',
        '</ReleaseSummary>',
      ].join('\n'),
    )
    .join('\n\n');
}

/** What it stands for in `/docs/releases/index.md`: the notes of each release. */
function fullNotesMarkdown(releases: Release[]): string {
  return releases
    .map((release) =>
      [
        `## ${release.version}`,
        '',
        `${
          release.date ? `Released ${release.date}.` : 'Not released yet.'
        } [Infinite Table ${release.version}](${release.path})`,
        '',
        release.summary,
        ...release.sections.flatMap((section) => [
          '',
          `### ${section.name}`,
          '',
          section.body,
        ]),
      ].join('\n'),
    )
    .join('\n\n');
}

export type ReleasesIndex<PAGE extends ContentPage> = {
  /** The content index, with the `<ReleasesIndex />` of the releases index filled in. */
  content: SiteContent<PAGE>;
  /** Newest first. */
  releases: Release[];
  /** What is wrong with the index itself. */
  problems: string[];
  /** The index's file. */
  file: string;
  /** The line of a problem in the filled-in index, as a line of the file's content. */
  sourceLine: (line: number) => number;
  /** The id of a version's heading on the index, for the versions without a page. */
  anchors: Map<string, string>;
};

/**
 * Reads the release pages and fills in the index's `<ReleasesIndex />`:
 * with the summaries (`summary`, the site) or with the full notes (`full`,
 * the `.md` file that the installed skills read). The content index it is
 * given isn't changed.
 */
export function withReleasesIndex<PAGE extends ContentPage>(
  content: SiteContent<PAGE>,
  mode: 'summary' | 'full' = 'summary',
): ReleasesIndex<PAGE> {
  const releases = releasesOf(content.paths);
  const key = Object.keys(content.paths).find(
    (path) => withoutTrailingSlash(path) === RELEASES_PATH,
  );
  const index = key ? content.paths[key] : undefined;
  if (!key || !index) {
    return {
      content,
      releases,
      problems: releases.length ? [`there is no page at ${RELEASES_PATH}`] : [],
      file: RELEASES_PATH,
      sourceLine: (line) => line,
      anchors: new Map(),
    };
  }

  const problems: string[] = [];
  const anchors = releaseAnchors(index.content);
  for (const release of releases) {
    if (anchors.has(release.version)) {
      problems.push(
        `${release.version} has its own page (${release.file}): take its "## ${release.version}" section out of the index`,
      );
    }
  }
  const markers = [...index.content.matchAll(INDEX_MARKER_RE)];
  if (markers.length !== 1) {
    problems.push(
      `the index has to have one <ReleasesIndex /> line (it has ${markers.length}): the releases with a page are listed there`,
    );
  }

  let filled = index.content;
  let sourceLine = (line: number) => line;
  if (markers.length === 1) {
    const marker = markers[0];
    const markdown =
      mode === 'full'
        ? fullNotesMarkdown(releases)
        : summariesMarkdown(releases);
    filled =
      index.content.slice(0, marker.index) +
      markdown +
      index.content.slice(marker.index + marker[0].length);
    const markerLine = index.content.slice(0, marker.index).split('\n').length;
    const added = markdown.split('\n').length - 1;
    sourceLine = (line) =>
      line <= markerLine
        ? line
        : line <= markerLine + added
        ? markerLine
        : line - added;
  }

  // a release page gets its description from the template
  const described = (page: PAGE): PAGE => {
    const pathname = withoutTrailingSlash(page.routePath);
    if (pathname === RELEASES_PATH) {
      return { ...page, content: filled };
    }
    const release = releases.find((one) => one.path === pathname);
    return release && !page.frontmatter?.description
      ? {
          ...page,
          frontmatter: {
            ...page.frontmatter,
            description: releaseDescription(release),
          },
        }
      : page;
  };
  return {
    content: {
      paths: Object.fromEntries(
        Object.entries(content.paths).map(([path, page]) => [
          path,
          described(page),
        ]),
      ),
      routes: content.routes.map(described),
    },
    releases,
    problems,
    file: fileOf(index),
    sourceLine,
    anchors,
  };
}

/** Where `<ReleaseLink version>` goes: the release's page, or its section of the index. */
export function releaseHref(
  version: string,
  index: Pick<ReleasesIndex<ContentPage>, 'releases' | 'anchors'>,
): string | null {
  const release = index.releases.find((one) => one.version === version);
  if (release) {
    return release.path;
  }
  const anchor = index.anchors.get(version);
  return anchor ? `${RELEASES_PATH}#${anchor}` : null;
}

/** What a page of the releases has against the template, as one message; `null` when it is fine. */
export function releaseProblemsMessage(
  routePath: string,
  index: Pick<ReleasesIndex<ContentPage>, 'releases' | 'problems' | 'file'>,
): string | null {
  const pathname = withoutTrailingSlash(routePath);
  const [file, problems] =
    pathname === RELEASES_PATH
      ? [index.file, index.problems]
      : (() => {
          const release = index.releases.find((one) => one.path === pathname);
          return [release?.file ?? pathname, release?.problems ?? []] as const;
        })();
  if (!problems.length) {
    return null;
  }
  return [
    `${file} doesn't follow the template of the release notes (src/utils/docsReleases.ts):`,
    ...problems.map((problem) => `  - ${problem}`),
  ].join('\n');
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `2026-12-10` → `10 December 2026` */
export function formatReleaseDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

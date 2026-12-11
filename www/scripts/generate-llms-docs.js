// Generates LLM-friendly markdown versions of all docs pages and blog posts:
//   - public/docs/**/<page>.md    one markdown file per docs page: the page's
//                                 address + `.md` (a section's page is also
//                                 at <section>/index.md)
//   - public/docs/releases/index.md  the complete changelog: the full notes
//                                 of every release under `## <version>`,
//                                 those with a page of their own included
//                                 (installed copies of the infinite-dev
//                                 skill read it by those headings)
//   - public/vue/docs/**/<page>.md the Vue version of each page that has one
//                                 (and so on for every framework of
//                                 www/frameworks.json, under its prefix)
//   - public/blog/**/<post>.md    one markdown file per blog post
//   - public/blog/index.md        blog index (all posts, recent first)
//   - public/llms.md              the index of the indexes: one per framework
//   - public/react/llms.md        index of the React docs and the blog
//   - public/vue/llms.md          index of the Vue docs (and so on per framework)
//   - public/llms.txt, public/vue/llms.txt, public/angular/llms.txt
//                                 the indexes of React, Vue and Angular again,
//                                 at the addresses they had first (the
//                                 llmstxt.org convention)
//   - public/llms-full.md         all docs + blog content concatenated (also at
//                                 llms-full.txt, the address it had first)
//
// Runs after `index-content` (needs src/.gen/index.json). The generated
// files are gitignored and copied into `out/` by the static export.

const fs = require('fs');
const path = require('path');

const WWW_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(WWW_DIR, 'content');
const PUBLIC_DIR = path.join(WWW_DIR, 'public');

const docsVersion = require('./docs-version.cjs');
/** This site: infinite-table.com, or v11.infinite-table.com for an older major. */
const BASE_URL = docsVersion.siteOrigin;
/** The blog is only on the latest site. */
const BLOG_URL = docsVersion.latestOrigin;

// the index of the releases gets the full notes of the releases that have
// their own page (`withReleasesIndex` in `main`)
let siteContent = require(path.join(WWW_DIR, 'src/.gen/index.json'));

/**
 * src/utils/docsReleases.ts (loaded in `main`): the releases that have a
 * page, and where a `<ReleaseLink version>` goes.
 */
let releases = null;
let docsReleases = null;

/** The version of the library that the docs are written for. */
const VERSION = docsVersion.version;

/** @thedatagrid/docs-kit/code - regions and highlight markers (loaded in `main`). */
let docsKitCode = null;

/**
 * src/utils/docsFrameworkPages.ts (loaded in `main`): each framework's .md
 * page leaves out the `<FrameworkContent>` blocks of the other frameworks.
 */
let contentForFramework = (content) => content;
let frontmatterHasFramework = () => true;

/**
 * src/utils/docsFrameworksRegistry.ts (loaded in `main`): the frameworks of
 * www/frameworks.json - their ids (the default one, React, first), URL
 * prefixes (Vue pages live under /vue/docs), packages and sibling files.
 */
let frameworks = null;
let DEFAULT_FRAMEWORK = null;

/**
 * src/utils/docsReferenceNames.ts (loaded in `main`): how a page of a
 * framework spells a prop or a hook of the reference (`[(sortInfo)]` on an
 * Angular page), as the links on the docs page show it.
 */
let referenceNames = null;

/** src/utils/agentPrompt.ts (loaded in `main`): the prompt of `<AgentSetup />`. */
let agentPrompt = null;
/** src/utils/agentPrompt.ts: the license in one line, for the indexes. */
let LICENSE_LINE = null;

const packageOf = (framework) => frameworks.docsFramework(framework).package;
const prefixOf = (framework) => frameworks.docsFramework(framework).prefix;
const labelOf = (framework) => frameworks.docsFramework(framework).label;

/**
 * A Vue page shows the `x.demo.vue` / `x.snippet.vue(.ts)` sibling of a React
 * file (`docsFrameworkSiblings`, as remarkDemoFences does on the docs page);
 * `null` when it has none.
 */
function frameworkSibling(fileAbsolutePath, framework) {
  const siblings = frameworks.docsFrameworkSiblings(framework);
  if (!siblings) {
    return fileAbsolutePath;
  }
  const ext = Object.keys(siblings).find((e) => fileAbsolutePath.endsWith(e));
  if (!ext) {
    return fileAbsolutePath;
  }
  const base = fileAbsolutePath.slice(0, -ext.length);
  const sibling = siblings[ext]
    .map((e) => base + e)
    .find((file) => fs.existsSync(file));
  return sibling || null;
}

// The typed links: a component, the reference page it links into and the
// attribute with the entry's name (src/utils/docsReferenceLinks.ts, loaded
// in `main`). `<ReleaseLink>` is written apart: it links to a page.
let LINK_COMPONENTS = {};

// the link components whose name a page of another framework may spell
// differently (src/utils/docsReferenceNames.ts)
const FRAMEWORK_NAMES = {
  PropLink: (framework, name) =>
    referenceNames.docsPropName(framework, 'InfiniteTable', name),
  DataSourcePropLink: (framework, name) =>
    referenceNames.docsPropName(framework, 'DataSource', name),
  DPropLink: (framework, name) =>
    referenceNames.docsPropName(framework, 'DataSource', name),
  HookLink: (framework, name) => referenceNames.docsHookName(framework, name),
};

/** The name of a link component's entry as a page of `framework` shows it. */
function linkLabel(cmp, name, framework) {
  const framed = FRAMEWORK_NAMES[cmp]?.(framework, name);
  return framed ? framed.label : name;
}

// wrapper components whose tags we drop but whose inner content we keep
const STRIP_WRAPPERS = [
  'Note',
  'Description',
  'PropTable',
  'HeroCards',
  'DocsFeatures',
  'TerminalBlock',
  // docs-kit demo cards (<DemoTitle> becomes an "Example" heading below)
  'Demo',
  'DemoDescription',
  // the summary a release page starts with
  'ReleaseSummary',
];

// components removed entirely (interactive/visual only, no text value)
const REMOVE_TAGS = ['HomepageHero'];

// matches JSX attributes, allowing `>` inside quoted strings and `{...}` expressions
const ATTRS = '((?:"[^"]*"|\\{[^}]*\\}|[^>"{])*?)';

function getAttr(attrsString, attrName) {
  const match = attrsString.match(
    new RegExp(`${attrName}\\s*=\\s*"([^"]*)"`),
  );
  return match ? match[1] : null;
}

/** The React package's name, as a page of `framework` should have it. */
function withPackageOf(framework, text) {
  return framework === DEFAULT_FRAMEWORK
    ? text
    : text.split(packageOf(DEFAULT_FRAMEWORK)).join(packageOf(framework));
}

// inline `file="..."` code fences by reading the referenced sibling file
function inlineCodeFence(fence, mdFileAbsolutePath, framework) {
  const headerMatch = fence.match(/^```([^\n]*)\n?/);
  if (!headerMatch) {
    return fence;
  }
  const header = headerMatch[1];
  const fileRef = getAttr(header, 'file');
  if (!fileRef) {
    // code written in the page itself, as remarkFrameworkText has it on the
    // site: `npm i @infinite-table/infinite-vue` on a Vue page
    return withPackageOf(framework, fence);
  }

  let fileAbsolutePath;
  if (fileRef.startsWith('/')) {
    // docs-kit fences: `/docs/...` is relative to the content folder
    fileAbsolutePath = path.join(CONTENT_DIR, fileRef);
  } else {
    fileAbsolutePath = path.resolve(
      path.dirname(mdFileAbsolutePath),
      fileRef,
    );
  }

  if (!fs.existsSync(fileAbsolutePath)) {
    console.warn(`  warning: missing snippet file ${fileAbsolutePath}`);
    return fence;
  }

  let lang = header.trim().split(/\s/)[0] || 'ts';
  let notice = '';
  // `neutral` fences show the same file in every framework
  const siblingPath = /\bneutral\b/.test(header)
    ? fileAbsolutePath
    : frameworkSibling(fileAbsolutePath, framework);
  if (siblingPath === null) {
    notice = `_${frameworks.DOCS_FALLBACK_NOTICE}:_\n\n`;
  } else if (siblingPath !== fileAbsolutePath) {
    fileAbsolutePath = siblingPath;
    // `x.demo.vue` → vue, `x.snippet.vue.ts` and `x.demo.angular.ts` → ts,
    // `x.snippet.angular.html` → html
    lang = path.extname(siblingPath).slice(1);
  }
  let code = fs.readFileSync(fileAbsolutePath, 'utf8').trim();
  // docs-kit snippets/demos: show the `region`, without `#region` /
  // `#highlight` marker comments - the same code the docs page shows
  const region = getAttr(header, 'region');
  const context = `${fileRef} (in ${mdFileAbsolutePath})`;
  if (region && docsKitCode) {
    code = docsKitCode.sliceRegion(code, region, context).source;
  }
  if (
    docsKitCode &&
    /\.(demo|snippet)\.(?:[cm]?[jt]sx?|vue|vue\.ts|angular\.ts|angular\.html)$/.test(
      fileAbsolutePath,
    )
  ) {
    code = docsKitCode.extractCodeMarkers(code, context).source;
  }
  // a titled docs-kit live demo gets an "Example" heading.
  // Demo fences are live unless they say `live=false` (DOCS_FENCE_DEFAULTS
  // in src/utils/docsKit.ts).
  const live = /\.demo\.[cm]?[jt]sx?$/.test(fileRef)
    ? !/\blive=false\b/.test(header)
    : /\blive\b/.test(header);
  const title = live ? getAttr(header, 'title') : null;
  const heading = title ? `**Example: ${title}**\n\n` : '';
  return heading + notice + '```' + lang + '\n' + code + '\n```';
}

/**
 * The site path of a relative link, or `null` when no page is there. The
 * links are written for both ways to open an index page (/docs/learn/filtering
 * and /docs/learn/filtering/).
 */
function resolveRelativeLink(href, routePath, framework) {
  const withoutSlash = routePath.replace(/\/$/, '');
  for (const from of [withoutSlash, `${withoutSlash}/`]) {
    const url = new URL(href, `${BASE_URL}${from}`);
    if (pagePathToMd(url.pathname, framework)) {
      return `${url.pathname}${url.hash}`;
    }
  }
  return null;
}

function transformProse(text, framework, routePath) {
  let result = withPackageOf(framework, text);

  // <AgentSetup /> (the "Copy AI prompt" panel) -> the prompt it copies
  result = result.replace(/<AgentSetup\s*\/>/g, () => {
    const entry = { id: framework, ...frameworks.docsFramework(framework) };
    return [
      'The prompt, to paste into your coding agent:',
      '',
      '```text',
      agentPrompt(entry).trim(),
      '```',
    ].join('\n');
  });

  // <YouWillLearnCard title="Theming" path="/docs/learn/theming">text</...>
  //   -> a list item with a link to the page
  result = result.replace(
    new RegExp(`<YouWillLearnCard\\b${ATTRS}>([\\s\\S]*?)</YouWillLearnCard>`, 'g'),
    (_all, attrs, children) => {
      const title = getAttr(attrs, 'title');
      const href = getAttr(attrs, 'path');
      const about = children.trim().replace(/\s+/g, ' ');
      return `\n- [${title}](${href})${about ? `: ${about}` : ''}\n`;
    },
  );

  // <DocsFeature icon="sorting" title="Sorting" path="/docs/...">text</...>
  //   -> a list item with a link to the page
  result = result.replace(
    new RegExp(`<DocsFeature\\b${ATTRS}>([\\s\\S]*?)</DocsFeature>`, 'g'),
    (_all, attrs, children) => {
      const about = children.trim().replace(/\s+/g, ' ');
      return `- [${getAttr(attrs, 'title')}](${getAttr(attrs, 'path')})${
        about ? `: ${about}` : ''
      }`;
    },
  );

  // <PropLink name="x" /> | <PropLink name="x">label</PropLink> | <PropLink>x</PropLink>
  //   -> [`x`](https://infinite-table.com/docs/reference/...#x)
  // <ReleaseLink version="10.2.1" /> -> [10.2.1](/docs/releases#10-2-1), or
  // the release's own page
  result = result.replace(
    new RegExp(
      `<ReleaseLink\\b${ATTRS}(?:/>|>([\\s\\S]*?)</ReleaseLink>)`,
      'g',
    ),
    (_all, attrs, children) => {
      const version = getAttr(attrs, 'version');
      const href = version && docsReleases.releaseHref(version, releases);
      const label = (children || '').trim() || version;
      return href ? `[${label}](${href})` : label || '';
    },
  );

  Object.entries(LINK_COMPONENTS).forEach(([cmp, link]) => {
    const url = `${BASE_URL}${link.page}`;
    const nameAttr = link.attribute || 'name';

    result = result.replace(
      new RegExp(`<${cmp}\\b${ATTRS}/>`, 'g'),
      (_all, attrs) => {
        const name = getAttr(attrs, nameAttr);
        return name
          ? `[\`${linkLabel(cmp, name, framework)}\`](${url}#${name})`
          : '';
      },
    );

    result = result.replace(
      new RegExp(`<${cmp}\\b${ATTRS}>([\\s\\S]*?)</${cmp}>`, 'g'),
      (_all, attrs, children) => {
        const name = getAttr(attrs, nameAttr) || children.trim();
        let label = children.trim() || name;
        const framed = linkLabel(cmp, name, framework);
        if (label === name && framed !== name) {
          label = `\`${framed}\``;
        }
        return name ? `[${label}](${url}#${name})` : label;
      },
    );
  });

  // <Prop name="x" type="T"> -> heading (used in reference pages)
  result = result.replace(
    new RegExp(`<Prop\\b${ATTRS}/?>`, 'g'),
    (_all, attrs) => {
      const name = getAttr(attrs, 'name');
      const type = getAttr(attrs, 'type');
      if (!name) {
        return '';
      }
      return type ? `### ${name} (\`${type}\`)` : `### ${name}`;
    },
  );
  result = result.replace(/<\/Prop>/g, '');

  // CodeSandbox / YouTube embeds -> plain links
  result = result.replace(
    new RegExp(`<CSEmbed\\b${ATTRS}(?:/>|>[\\s\\S]*?</CSEmbed>)`, 'g'),
    (_all, attrs) => {
      const id = getAttr(attrs, 'id');
      const title = getAttr(attrs, 'title') || 'CodeSandbox demo';
      return id ? `[${title}](https://codesandbox.io/s/${id})` : '';
    },
  );
  result = result.replace(
    new RegExp(`<CodeSandboxEmbed\\b${ATTRS}/?>`, 'g'),
    (_all, attrs) => {
      const src = getAttr(attrs, 'src');
      return src ? `[CodeSandbox demo](${src})` : '';
    },
  );
  result = result.replace(
    new RegExp(`<YTEmbed\\b${ATTRS}/?>`, 'g'),
    (_all, attrs) => {
      const code = getAttr(attrs, 'code');
      const url = getAttr(attrs, 'url');
      const videoUrl = code
        ? `https://www.youtube.com/watch?v=${code}`
        : url;
      return videoUrl ? `[Watch video](${videoUrl})` : '';
    },
  );

  // <DemoTitle>...</DemoTitle> (docs-kit card header) -> "Example: ..."
  result = result.replace(
    /<DemoTitle>\s*([\s\S]*?)\s*<\/DemoTitle>/g,
    (_all, title) => `**Example: ${title}**`,
  );

  STRIP_WRAPPERS.forEach((cmp) => {
    result = result.replace(
      new RegExp(`</?${cmp}(\\s[^>]*)?/?>`, 'g'),
      '',
    );
  });

  REMOVE_TAGS.forEach((cmp) => {
    result = result.replace(
      new RegExp(`<${cmp}\\b[^>]*?/>|<${cmp}\\b[^>]*?>[\\s\\S]*?</${cmp}>`, 'g'),
      '',
    );
  });

  // [Excel export](./excel-export) -> [Excel export](/docs/learn/...)
  result = result.replace(
    /\]\((?!\/|#|[a-z]+:)([^)\s]+)\)/g,
    (all, href) => {
      const target = resolveRelativeLink(href, routePath, framework);
      return target ? `](${target})` : all;
    },
  );

  // make site-relative markdown links absolute
  result = result.replace(/\]\(\//g, `](${BASE_URL}/`);

  // point links to other docs/blog pages at their .md siblings, so the
  // markdown files link between themselves and LLMs/crawlers stay in markdown
  result = result.replace(
    new RegExp(
      `\\]\\(${BASE_URL}(/(?:docs|blog)[^)#?\\s]*)([#?][^)\\s]*)?\\)`,
      'g',
    ),
    (all, pagePath, suffix) => {
      const mdPath = pagePathToMd(pagePath, framework);
      return mdPath
        ? `](${BASE_URL}/${mdPath}${suffix || ''})`
        : all;
    },
  );

  // collapse the blank lines left behind by removed tags
  result = result.replace(/\n{3,}/g, '\n\n');

  return result;
}

// valid docs/blog route paths per framework (filled in run()), used to rewrite links
const mdRoutePathSets = {};

/**
 * The .md file a link to `/docs/...` points at on a page of `framework`: its
 * page in that framework, or the React page where it has none yet (or, for a
 * page without a React version, that of another framework).
 */
function pagePathToMd(pagePath, framework = DEFAULT_FRAMEWORK) {
  const withoutSlash = pagePath.endsWith('/')
    ? pagePath.slice(0, -1)
    : pagePath;
  if (pagePath === '/blog' || pagePath === '/blog/') {
    return 'blog/index.md';
  }
  const lookIn = [
    ...new Set([framework, DEFAULT_FRAMEWORK, ...frameworks.DOCS_FRAMEWORK_IDS]),
  ];
  for (const fw of lookIn) {
    const set = mdRoutePathSets[fw];
    if (set.has(withoutSlash)) {
      return routeToMdPath(withoutSlash, fw);
    }
    if (set.has(`${withoutSlash}/`)) {
      return routeToMdPath(`${withoutSlash}/`, fw);
    }
  }
  return null;
}

function transformContent(route, framework) {
  const mdFileAbsolutePath = path.join(
    CONTENT_DIR,
    route.folderPath,
    route.fileName,
  );

  // split into code fences and prose so transforms never touch code
  const segments = contentForFramework(route.content, framework).split(
    /(```[\s\S]*?```)/,
  );

  return segments
    .map((segment) =>
      segment.startsWith('```')
        ? inlineCodeFence(segment, mdFileAbsolutePath, framework)
        : transformProse(segment, framework, route.routePath),
    )
    .join('')
    .trim();
}

function routeToMdPath(routePath, framework = DEFAULT_FRAMEWORK) {
  // '/docs/learn/filtering/' (index page) -> 'docs/learn/filtering/index.md'
  // '/docs/learn/sorting/overview'        -> 'docs/learn/sorting/overview.md'
  // Vue: 'vue/docs/learn/sorting/overview.md'
  const normalized = routePath.endsWith('/')
    ? `${routePath}index`
    : routePath;
  return `${prefixOf(framework)}${normalized}.md`.slice(1);
}

/** Title and description of a page for a framework (getDocsPageMeta in src/utils/docsFrameworkContent.ts). */
function pageMeta(route, framework) {
  const frontmatter = route.frontmatter || {};
  if (framework === DEFAULT_FRAMEWORK) {
    return { title: frontmatter.title, description: frontmatter.description };
  }
  const own =
    typeof frontmatter[framework] === 'object' ? frontmatter[framework] : {};
  let description = own.description ?? frontmatter.description;
  if (description && !own.description) {
    description = description
      .split(packageOf(DEFAULT_FRAMEWORK))
      .join(packageOf(framework))
      .replace(
        new RegExp(`\\b${labelOf(DEFAULT_FRAMEWORK)}\\b`, 'g'),
        labelOf(framework),
      );
  }
  return { title: own.title ?? frontmatter.title, description };
}

function pageToMarkdown(route, framework) {
  const { date, author, tags } = route.frontmatter || {};
  const { title, description } = pageMeta(route, framework);
  const body = transformContent(route, framework);

  const header = [`# ${title || route.routePath}`];
  if (description) {
    header.push('', `> ${description}`);
  }
  const metaLines = [];
  if (docsReleases.isReleasePath(route.routePath)) {
    metaLines.push(date ? `Released: ${formatDate(date)}` : 'Not released yet');
  } else if (date) {
    metaLines.push(`Published: ${formatDate(date)}`);
  }
  if (author) {
    metaLines.push(`Author: ${author}`);
  }
  if (tags) {
    const tagList = Array.isArray(tags) ? tags.join(', ') : tags;
    metaLines.push(`Tags: ${tagList}`);
  }
  if (metaLines.length) {
    header.push('', metaLines.join('  \n'));
  }
  header.push(
    '',
    `Canonical page: ${BASE_URL}${prefixOf(framework)}${route.routePath}`,
  );

  return `${header.join('\n')}\n\n${body}\n`;
}

function writePage(route, framework = DEFAULT_FRAMEWORK) {
  const mdRelativePath = routeToMdPath(route.routePath, framework);
  const outFile = path.join(PUBLIC_DIR, mdRelativePath);
  const markdown = pageToMarkdown(route, framework);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, markdown);
  // a section's page (docs/learn/filtering/index.md) is also at the page's
  // address + `.md` (docs/learn/filtering.md), like every other page
  if (mdRelativePath.endsWith('/index.md')) {
    fs.writeFileSync(
      path.join(PUBLIC_DIR, mdRelativePath.replace(/\/index\.md$/, '.md')),
      markdown,
    );
  }

  const { title, description } = pageMeta(route, framework);
  return {
    title: title || route.routePath,
    description: description || '',
    date: route.frontmatter?.date,
    url: `${route.routePath.startsWith('/blog') ? BLOG_URL : BASE_URL}/${mdRelativePath}`,
    routePath: route.routePath,
    markdown,
  };
}

function formatDate(date) {
  // frontmatter dates come through as ISO timestamps - keep just the date part
  return String(date).slice(0, 10);
}

function isPublished(route) {
  return (
    !route.frontmatter?.redirect_to && route.frontmatter?.draft !== true
  );
}

function run() {
  const docsRoutes = siteContent.routes
    .filter(
      (route) => route.routePath.startsWith('/docs') && isPublished(route),
    )
    .sort((a, b) => a.routePath.localeCompare(b.routePath));

  const blogRoutes = siteContent.routes
    .filter(
      (route) =>
        route.routePath.startsWith('/blog/') &&
        route.routePath !== '/blog/' &&
        isPublished(route),
    )
    // most recent first
    .sort((a, b) =>
      String(b.frontmatter?.date || '').localeCompare(
        String(a.frontmatter?.date || ''),
      ),
    );

  // the frameworks with a prefix (Vue: /vue/docs)
  const otherFrameworks = frameworks.DOCS_FRAMEWORK_IDS.filter(
    (framework) => framework !== DEFAULT_FRAMEWORK,
  );

  const docsRoutesOf = (framework) =>
    docsRoutes.filter((route) =>
      frontmatterHasFramework(route.frontmatter, framework),
    );

  for (const framework of frameworks.DOCS_FRAMEWORK_IDS) {
    mdRoutePathSets[framework] = new Set(
      docsRoutesOf(framework).map((route) => route.routePath),
    );
  }
  blogRoutes.forEach((route) =>
    mdRoutePathSets[DEFAULT_FRAMEWORK].add(route.routePath),
  );

  // no stale Vue pages from an earlier run
  for (const framework of otherFrameworks) {
    fs.rmSync(path.join(PUBLIC_DIR, prefixOf(framework), 'docs'), {
      recursive: true,
      force: true,
    });
  }

  const docsEntries = docsRoutesOf(DEFAULT_FRAMEWORK).map((route) =>
    writePage(route),
  );
  const otherDocsEntries = otherFrameworks.map((framework) => ({
    framework,
    entries: docsRoutesOf(framework).map((route) => writePage(route, framework)),
  }));
  const blogEntries = blogRoutes.map((route) => writePage(route));

  const entryLine = (e) =>
    `- [${e.title}](${e.url})${e.description ? `: ${e.description}` : ''}`;

  const blogEntryLine = (e) =>
    `- [${e.title}](${e.url})${e.date ? ` (${formatDate(e.date)})` : ''}${
      e.description ? `: ${e.description}` : ''
    }`;

  // blog index markdown - the /blog page has no markdown source, so generate a listing
  const blogIndexMd = [
    '# Infinite Table Blog',
    '',
    '> Official Infinite Table React news, announcements, guides and release notes.',
    '',
    `Canonical page: ${BLOG_URL}/blog`,
    '',
    ...blogEntries.map(blogEntryLine),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'blog', 'index.md'), blogIndexMd);

  // Every framework has its index under its prefix, React's too:
  // Each major has its docs (scripts/docs-version.cjs): this site has those
  // of one, the latest site those of every one, under /v<major>.
  const versionNote = (index) =>
    docsVersion.archived
      ? `These are the docs of an older major version. The latest docs are at ${docsVersion.latestOrigin}/${index}, and the release notes at ${docsVersion.latestOrigin}/docs/releases/index.md say what changed after ${VERSION}.`
      : `Each major version from ${docsVersion.config.firstMajor} on has its own docs, at ${docsVersion.latestOrigin}/v<major>/${index} (as in ${docsVersion.latestOrigin}/v${docsVersion.config.firstMajor}/${index}). Read the docs of the major version that is installed.`;

  // react/llms.md, vue/llms.md, angular/llms.md
  const indexDir = (framework) =>
    (prefixOf(framework) || `/${framework}`).slice(1);
  const indexPath = (framework) => `${indexDir(framework)}/llms.md`;
  const writePublic = (relativePath, content) => {
    const outFile = path.join(PUBLIC_DIR, relativePath);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, content);
  };
  const oneLiner = `Infinite Table is a DataGrid for React, Vue and Angular, with sorting, grouping, filtering, pivoting, aggregations, live pagination, lazy loading, tree data, master-detail, keyboard navigation, row and cell selection, editing, Excel and CSV export and theming.`;

  // one index per framework, so an agent that works on a Vue app reads only
  // the Vue pages
  const writeIndex = (framework, entries, extraLines = []) => {
    const label = labelOf(framework);
    const isReference = (e) => e.routePath.startsWith('/docs/reference');
    const others = frameworks.DOCS_FRAMEWORK_IDS.filter(
      (id) => id !== framework,
    );
    const lines = [
      `# Infinite Table for ${label}`,
      '',
      `> ${oneLiner} This is the index of its ${label} docs. The package is \`${packageOf(framework)}\`, with no dependencies besides ${label}.`,
      '',
      `The docs are for version ${VERSION}. The types of the version you have installed are in \`node_modules/${packageOf(framework)}/index.d.ts\`.`,
      '',
      versionNote(indexPath(framework)),
      '',
      LICENSE_LINE,
      '',
      ...others.map(
        (id) =>
          `- ${labelOf(id)} (\`${packageOf(id)}\`): ${BASE_URL}/${indexPath(id)}`,
      ),
      `- All frameworks: ${BASE_URL}/llms.md`,
      '',
      '## Docs',
      '',
      ...entries.filter((e) => !isReference(e)).map(entryLine),
      '',
      '## API Reference',
      '',
      ...entries.filter(isReference).map(entryLine),
      '',
      ...extraLines,
    ];
    const content = lines.join('\n');
    writePublic(indexPath(framework), content);
    // the address it had first: /llms.txt (React), /vue/llms.txt
    writePublic(`${prefixOf(framework)}/llms.txt`.slice(1), content);
  };

  otherDocsEntries.forEach(({ framework, entries }) =>
    writeIndex(framework, entries),
  );
  writeIndex(DEFAULT_FRAMEWORK, docsEntries, [
    '## Blog',
    '',
    `- [Blog index](${BLOG_URL}/blog/index.md): all blog posts, most recent first`,
    ...blogEntries.map(blogEntryLine),
    '',
    '## Optional',
    '',
    `- [All docs and blog posts in one file](${BASE_URL}/llms-full.md): the React docs, over 2 MB`,
    '',
  ]);

  // the index of the indexes: an agent picks the framework of its app
  const rootIndex = [
    '# Infinite Table',
    '',
    `> ${oneLiner} Its docs are written for each framework: read the index of the one your app uses.`,
    '',
    `The docs are for version ${VERSION}.`,
    '',
    versionNote('llms.md'),
    '',
    LICENSE_LINE,
    '',
    '## Docs',
    '',
    ...frameworks.DOCS_FRAMEWORK_IDS.map(
      (id) =>
        `- [${labelOf(id)}](${BASE_URL}/${indexPath(id)}): the index of the ${labelOf(id)} docs, for \`${packageOf(id)}\``,
    ),
    '',
    `Every docs page is also a Markdown file, with the code of its demos: add \`.md\` to its address, as in ${BASE_URL}/docs/learn/getting-started.md.`,
    '',
    '## Blog',
    '',
    `- [Blog index](${BLOG_URL}/blog/index.md): all blog posts, most recent first`,
    '',
    '## Optional',
    '',
    `- [All docs and blog posts in one file](${BASE_URL}/llms-full.md): the React docs, over 2 MB`,
    '',
  ].join('\n');
  writePublic('llms.md', rootIndex);

  const full = [...docsEntries, ...blogEntries]
    .map((e) => e.markdown)
    .join('\n\n---\n\n');
  writePublic('llms-full.md', full);
  // the address it had first
  writePublic('llms-full.txt', full);

  const otherDocsCounts = otherDocsEntries
    .map(({ framework, entries }) => ` + ${entries.length} ${labelOf(framework)} docs`)
    .join('');
  console.log(
    `generate-llms-docs: wrote ${docsEntries.length} docs${otherDocsCounts} + ${blogEntries.length} blog .md pages, blog/index.md, llms.md with an llms.md per framework (and their .txt copies) and llms-full.md`,
  );
}

Promise.all([
  import('./docs-kit-import.mjs').then(({ importDocsKit }) =>
    importDocsKit('code'),
  ),
  import('../src/utils/docsFrameworkPages.ts'),
  import('../src/utils/docsFrameworksRegistry.ts'),
  import('../src/utils/docsReferenceNames.ts'),
  import('../src/utils/agentPrompt.ts'),
  import('../src/utils/docsReferenceLinks.ts'),
  import('../src/utils/docsReleases.ts'),
])
  .then(([code, frameworkPages, registry, names, agent, links, releaseNotes]) => {
    docsReleases = releaseNotes;
    releases = releaseNotes.withReleasesIndex(siteContent, 'full');
    siteContent = releases.content;
    const { ReleaseLink: _releaseLink, ...referenceLinks } =
      links.DOCS_REFERENCE_LINKS;
    LINK_COMPONENTS = referenceLinks;
    referenceNames = names;
    agentPrompt = agent.agentPrompt;
    LICENSE_LINE = agent.LICENSE_LINE;
    docsKitCode = code;
    contentForFramework = frameworkPages.contentForFramework;
    frontmatterHasFramework = frameworkPages.frontmatterHasFramework;
    frameworks = registry;
    DEFAULT_FRAMEWORK = registry.DOCS_DEFAULT_FRAMEWORK;
    run();
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

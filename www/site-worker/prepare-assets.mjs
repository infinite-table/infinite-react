/*
 * Copies the static export (../out) to ./dist, the folder that wrangler
 * uploads, with the `_redirects` that Cloudflare reads (converted from
 * `../public/_redirects`, written for Netlify) and the `_headers` below.
 *
 *   node prepare-assets.mjs [--from <export folder>] [--to <folder>] [--archive]
 *
 * --archive: the site of an older major (v11.infinite-table.com, a build with
 * DOCS_ARCHIVED_MAJOR). It keeps only the docs: the Worker sends the other
 * pages to the latest site. Each mode refuses the build of the other.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));

const IMMUTABLE = 'public, max-age=31536000, immutable';

/** The files whose name has a hash of their content. */
const HASHED = ['/_next/static/*', '/*.js', '/*.css', '/*.wasm'];

/** The latest site and the sites of the older majors (../docsVersions.json). */
const docsVersions = JSON.parse(
  fs.readFileSync(path.join(here, '../docsVersions.json'), 'utf8'),
);

/** The docs of each framework: `docs`, `vue/docs`, `angular/docs`. */
const docsRoots = (frameworks) =>
  Object.values(frameworks).map(({ prefix }) => `${prefix}/docs`.slice(1));

// Cloudflare joins the values of a header that several rules set, so each rule
// first removes ("!") what the ones before it have set. Everything else keeps
// Cloudflare's default: the browser checks with the ETag before it reuses it.
//
// The version files are read by the sites of the other majors (the version
// picker), so any site may read them.
export function headers({ archived = false, frameworks = {} } = {}) {
  return `/*
  Strict-Transport-Security: max-age=31536000${
    // an older major's site: search engines show the latest docs
    archived ? '\n  X-Robots-Tag: noindex' : ''
  }
${HASHED.map(
  (pattern) => `${pattern}
  ! Cache-Control
  Cache-Control: ${IMMUTABLE}`,
).join('\n')}
/version.json
  Access-Control-Allow-Origin: *
${
  archived
    ? // each docs page links to the same page on the latest site (RFC 5829)
      docsRoots(frameworks)
        .map(
          (root) => `/${root}
  Link: <${docsVersions.latestOrigin}/${root}>; rel="latest-version"
/${root}/*
  Link: <${docsVersions.latestOrigin}/${root}/:splat>; rel="latest-version"`,
        )
        .join('\n')
    : `/versions.json
  Access-Control-Allow-Origin: *
https://next.infinite-table.com/*
  X-Robots-Tag: noindex
https://:preview.previews.infinite-table.com/*
  X-Robots-Tag: noindex`
}
`;
}

/** The headers of the latest site. */
export const HEADERS = headers();

/** The docs fallbacks that src/index.ts does: `/vue/docs/* /docs/:splat`. */
function isDocsFallback({ from, to }, frameworks) {
  return Object.values(frameworks).some(
    ({ prefix }) =>
      prefix && from === `${prefix}/docs/*` && to === '/docs/:splat',
  );
}

/**
 * Netlify's `_redirects` as Cloudflare reads it:
 * - the code of a rule without one is 301 on Netlify and 302 on Cloudflare;
 * - Netlify applies a rule to a URL that has a page only when its code ends
 *   in "!". Cloudflare always does, and doesn't know the "!". So a rule
 *   without it must not match a page: `hasPage` tells, and it is an error.
 */
export function convertRedirects(source, { hasPage, frameworks }) {
  const rules = source
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [from, to, code = '301', ...rest] = line.split(/\s+/);
      if (!to || rest.length || !/^30[12378]!?$/.test(code)) {
        throw new Error(`_redirects: can't convert "${line}"`);
      }
      return { from, to, code: parseInt(code, 10), forced: code.endsWith('!') };
    })
    .filter((rule) => !isDocsFallback(rule, frameworks));

  const hiding = rules.filter((rule) => !rule.forced && hasPage(rule.from));
  if (hiding.length) {
    throw new Error(
      `_redirects: on Cloudflare these rules would hide pages that exist:\n` +
        hiding.map((rule) => `  ${rule.from} ${rule.to}`).join('\n'),
    );
  }

  // Cloudflare wants the rules without a "*" first
  const isDynamic = (rule) => rule.from.includes('*');
  return [
    ...rules.filter((rule) => !isDynamic(rule)),
    ...rules.filter(isDynamic),
  ]
    .map((rule) => `${rule.from} ${rule.to} ${rule.code}\n`)
    .join('');
}

/** Whether a path of `_redirects` (`/a/b` or `/a/*`) has pages in `folder`. */
export function pagesIn(folder) {
  const isFile = (file) =>
    fs.statSync(path.join(folder, file), { throwIfNoEntry: false })?.isFile();

  return (from) => {
    if (from.endsWith('/*')) {
      const under = path.join(folder, from.slice(0, -2));
      return fs.existsSync(under) && fs.readdirSync(under).length > 0;
    }
    return [from, `${from}.html`, `${from}/index.html`].some(isFile);
  };
}

/**
 * Netlify sends every URL to its lowercase version, so that is the address
 * people have of a page with capitals in its name. Cloudflare minds the case:
 * the lowercase address goes to the page. (The other way around is up to
 * src/index.ts.)
 */
export function lowercaseRedirects(folder) {
  return fs
    .readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith('.html') && file !== file.toLowerCase())
    .map((file) => `/${file.split(path.sep).join('/')}`)
    .map((file) => file.replace(/(?<=\/)index\.html$|\.html$/, ''))
    .sort()
    .map((url) => `${url.toLowerCase()} ${url} 301\n`)
    .join('');
}

/**
 * The site of an older major keeps its docs. The other pages go, with their
 * RSC payloads (`pricing.html`, `pricing.txt`), and so do the Markdown of the
 * blog, the sitemap, the feed and the agent skill: the Worker sends their
 * addresses to the latest site. Images, scripts and styles stay.
 */
export function pruneForArchive(folder, frameworks) {
  // the docs, and what their pages load: the demos (gen/demos/<demo>/index.html
  // in an iframe) and Next's files
  const roots = [...docsRoots(frameworks), 'gen', '_next'];
  const inDocs = (file) =>
    roots.some(
      (root) =>
        file.startsWith(`${root}/`) ||
        ['html', 'txt', 'md'].some((ext) => file === `${root}.${ext}`),
    );
  // the 404 page, and the indexes for agents of each framework
  const kept = new Set([
    '404.html',
    '404.txt',
    '_not-found.html',
    '_not-found.txt',
    'llms.md',
    'llms.txt',
    'llms-full.md',
    'llms-full.txt',
    'robots.txt',
    ...Object.entries(frameworks).flatMap(([id, { prefix }]) => {
      const dir = (prefix || `/${id}`).slice(1);
      return [`${dir}/llms.md`, `${dir}/llms.txt`];
    }),
  ]);
  const isPage = (file) => /\.(html|md|xml)$/.test(file);
  const removed = [];

  for (const file of fs.readdirSync(folder, { recursive: true })) {
    const name = file.split(path.sep).join('/');
    const full = path.join(folder, file);
    // a payload removed with its page is gone
    const stat = fs.statSync(full, { throwIfNoEntry: false });
    if (!stat?.isFile() || inDocs(name) || kept.has(name)) {
      continue;
    }
    const payload = name.endsWith('.html')
      ? name.replace(/\.html$/, '.txt')
      : null;
    if (isPage(name) || name.startsWith('.well-known/skills/')) {
      fs.rmSync(full);
      removed.push(name);
      if (payload && !kept.has(payload)) {
        fs.rmSync(path.join(folder, payload), { force: true });
      }
    }
  }
  return removed;
}

/** `{ major, version, archived }`, written by ../scripts/generate-docs-versions.mjs */
function versionOf(from) {
  const file = path.join(from, 'version.json');
  if (!fs.existsSync(file)) {
    throw new Error(`${from} has no version.json: build the site first`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function prepareAssets({ from, to, archive = false }) {
  if (!fs.existsSync(path.join(from, 'index.html'))) {
    throw new Error(`${from} is not a static export: build the site first`);
  }
  const version = versionOf(from);
  if (archive !== version.archived) {
    throw new Error(
      archive
        ? `${from} is the latest site (${version.version}): build it with DOCS_ARCHIVED_MAJOR to make the site of an older major`
        : `${from} is the site of an older major (${version.version}): deploy it with deploy:archive`,
    );
  }
  const { frameworks } = JSON.parse(
    fs.readFileSync(path.join(here, '../frameworks.json'), 'utf8'),
  );
  const redirects = convertRedirects(
    fs.readFileSync(path.join(from, '_redirects'), 'utf8'),
    { hasPage: pagesIn(from), frameworks },
  );

  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, {
    recursive: true,
    // no second copy on disk, where the file system can do that
    mode: fs.constants.COPYFILE_FICLONE,
  });
  if (archive) pruneForArchive(to, frameworks);
  fs.writeFileSync(
    path.join(to, '_redirects'),
    lowercaseRedirects(from) + redirects,
  );
  fs.writeFileSync(
    path.join(to, '_headers'),
    headers({ archived: archive, frameworks }),
  );
  return version;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      archive: { type: 'boolean', default: false },
    },
  });
  const from = path.resolve(values.from ?? path.join(here, '../out'));
  const to = path.resolve(values.to ?? path.join(here, 'dist'));
  const { version } = prepareAssets({ from, to, archive: values.archive });
  console.log(
    `${from} -> ${to}: the ${values.archive ? 'site of an older major' : 'latest site'}, ${version}`,
  );
}

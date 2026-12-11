/*
 * The part of infinite-table.com that isn't a static file. Cloudflare serves
 * the files and the redirects of ./dist by itself, and runs this Worker only
 * for the URLs that have neither.
 *
 * It also serves the site of an older major, v11.infinite-table.com
 * (wrangler.archive.jsonc, with ARCHIVED_MAJOR set). That site has only the
 * docs of its major (prepare-assets.mjs --archive): every other page is on
 * the latest site.
 */

import registry from '../../frameworks.json';
import docsVersions from '../../docsVersions.json';
import sourcePackage from '../../../source/package.json';

interface Env {
  ASSETS: Fetcher;
  /** the data server, which runs json-server */
  DATA_ORIGIN: string;
  /** the Worker that makes licenses (../license-worker); not on an older major's site */
  LICENSE?: Fetcher;
  /** set on the site of an older major: that major */
  ARCHIVED_MAJOR?: string;
  /** the latest site; https://infinite-table.com unless set (the tests set it) */
  LATEST_ORIGIN?: string;
}

/** The major of the docs of this build. */
const MAJOR = Number(sourcePackage.version.split('.')[0]);

/** The paths the functions had on Netlify, which Paddle and the demos call. */
const FUNCTIONS_PATH = '/.netlify/functions/';
const LICENSE_FUNCTIONS = ['on-paddle-subscription', 'email-license'];

/** The URL prefixes of the frameworks with their own docs: `/vue`, ... */
const DOCS_PREFIXES = Object.values(registry.frameworks)
  .map((framework) => framework.prefix)
  .filter(Boolean);

/** The home page of each framework (`/`, `/vue`) and the root of its docs. */
const DOCS_HOMES = new Map(
  Object.values(registry.frameworks).map((framework) => [
    framework.home,
    `${framework.prefix}/docs`,
  ]),
);

/** The query parameters of a link from another version (src/utils/docsVersions.ts). */
const FROM_PARAM = 'from';
const MISSING_PARAM = 'missing';

/** Whether the path is in the docs of a framework: `/docs/x`, `/vue/docs/x`. */
function isDocsPath(pathname: string) {
  return [...DOCS_HOMES.values()].some(
    (root) => pathname === root || pathname.startsWith(`${root}/`),
  );
}

/**
 * A docs page that has no version for this framework (yet): the React one.
 * `_redirects` can't do it, as Cloudflare applies its rules to the pages that
 * exist too.
 */
function reactDocsPath(pathname: string) {
  const prefix = DOCS_PREFIXES.find((prefix) =>
    pathname.startsWith(`${prefix}/docs/`),
  );
  return prefix === undefined ? null : pathname.slice(prefix.length);
}

/** The function at the URL, or null when there's none. */
function callFunction(request: Request, url: URL, env: Env) {
  const name = url.pathname.slice(FUNCTIONS_PATH.length).split('/')[0];

  if (LICENSE_FUNCTIONS.includes(name) && env.LICENSE) {
    return env.LICENSE.fetch(request);
  }
  // the data server serves the same app, at the same paths
  if (name === 'json-server') {
    const target = new URL(url.pathname + url.search, env.DATA_ORIGIN);
    return fetch(new Request(target, request), { redirect: 'manual' });
  }
  return null;
}

/** Whether this site has a page (or a file) at the path. */
async function hasPage(path: string, url: URL, env: Env) {
  const page = await env.ASSETS.fetch(new URL(path, url), {
    method: 'HEAD',
    redirect: 'manual',
  });
  return page.status < 400;
}

/** `/Docs/Intro` goes to `/docs/intro`, if that is a page (as on Netlify). */
async function lowercasePath(url: URL, env: Env) {
  const lowercase = url.pathname.toLowerCase();
  if (lowercase === url.pathname) return null;
  return (await hasPage(lowercase, url, env)) ? lowercase : null;
}

function redirect(path: string, url: URL, status: 301 | 302) {
  return redirectTo(path + url.search, status);
}

function redirectTo(location: string, status: 301 | 302 = 302) {
  return new Response(null, { status, headers: { location } });
}

async function notFound(request: Request, url: URL, env: Env) {
  const page = await env.ASSETS.fetch(new URL('/404', url));
  const headers = new Headers(page.headers);
  headers.delete('etag');
  headers.set('cache-control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : page.body, {
    status: 404,
    headers,
  });
}

const latestOrigin = (env: Env) =>
  env.LATEST_ORIGIN || docsVersions.latestOrigin;

const originOfMajor = (major: number) =>
  `https://${docsVersions.archiveHost.replace('{major}', String(major))}`;

/**
 * `/v11/<path>`: the page in the docs of version 11, wherever they are. Its
 * address changes when a major comes out, so the redirect is a 302.
 */
function versionRedirect(url: URL, env: Env) {
  const match = /^\/v(\d+)(\/.*)?$/.exec(url.pathname);
  if (!match) return null;
  const major = Number(match[1]);
  const path = match[2] || '/';

  // the latest site knows where every major is
  if (env.ARCHIVED_MAJOR) {
    return redirectTo(latestOrigin(env) + url.pathname + url.search);
  }
  if (major === MAJOR) return redirectTo(path + url.search);
  if (major > MAJOR) return null;
  if (major >= docsVersions.firstMajor) {
    return redirectTo(originOfMajor(major) + path + url.search);
  }
  // no docs before the first one: the release notes say what changed
  return redirectTo(
    path.endsWith('.md') ? '/docs/releases/index.md' : '/docs/releases',
  );
}

/**
 * The nearest page above a docs path that this site has (`/docs/a/b` →
 * `/docs/a` → `/docs`), with the path that was asked for.
 */
async function nearestPage(url: URL, env: Env) {
  const parts = url.pathname.replace(/\/+$/, '').split('/');
  while (parts.length > 2) {
    parts.pop();
    const path = parts.join('/');
    if (!isDocsPath(path)) break;
    if (await hasPage(path, url, env)) {
      const target = new URL(path, url);
      target.search = url.search;
      target.searchParams.set(MISSING_PARAM, url.pathname);
      return redirectTo(target.pathname + target.search);
    }
  }
  return null;
}

/** The address of the page on the latest site, after its redirects; null when it has none. */
async function latestPage(url: URL, env: Env) {
  try {
    const page = await fetch(latestOrigin(env) + url.pathname, {
      method: 'HEAD',
      redirect: 'follow',
    });
    return page.ok ? page.url : null;
  } catch {
    return null;
  }
}

/**
 * A docs page that the site of an older major doesn't have, asked for
 * directly (not from another version): when the latest docs have it, it came
 * after this major. Markdown is for agents: they get a 404 that says so,
 * rather than the docs of a version they don't have.
 */
async function laterPage(url: URL, env: Env) {
  const latest = await latestPage(url, env);
  if (!latest) return null;
  if (url.pathname.endsWith('.md')) {
    return new Response(
      `# Not in the docs of version ${MAJOR}\n\n` +
        `Infinite Table ${MAJOR} has no page at ${url.pathname}. ` +
        `It came in a later version: ${latest}\n`,
      {
        status: 404,
        headers: {
          'content-type': 'text/markdown; charset=utf-8',
          'cache-control': 'no-store',
        },
      },
    );
  }
  const target = new URL(latest);
  target.searchParams.set(FROM_PARAM, `v${MAJOR}`);
  target.searchParams.set(MISSING_PARAM, target.pathname);
  return redirectTo(target.href);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const archived = Boolean(env.ARCHIVED_MAJOR);

    if (url.pathname.startsWith(FUNCTIONS_PATH)) {
      return callFunction(request, url, env) ?? notFound(request, url, env);
    }

    const version = versionRedirect(url, env);
    if (version) return version;

    const lowercase = await lowercasePath(url, env);
    if (lowercase) return redirect(lowercase, url, 301);

    if (archived && !isDocsPath(url.pathname)) {
      // A link of a docs page to one of the other pages: Next's client first
      // asks for that page's data (`/pricing.txt?_rsc=…`). An answer with no
      // body makes it open the page instead, quietly, and that redirects
      // below. Not a redirect here: it would be to another site, which the
      // browser refuses to a fetch. Not an empty 200 either: the client
      // reads that as the page's data and logs an error.
      if (url.searchParams.has('_rsc') || request.headers.get('rsc') === '1') {
        return new Response(null, {
          status: 204,
          headers: { 'cache-control': 'no-store' },
        });
      }
      // the docs are the home of an older major's site; the other pages
      // (pricing, the blog...) are on the latest site
      const docsHome = DOCS_HOMES.get(url.pathname);
      if (docsHome) return redirect(docsHome, url, 302);
      return redirectTo(latestOrigin(env) + url.pathname + url.search);
    }

    // a page of the docs of another framework: the React one, when this site
    // has it. When it doesn't, below: on an older major's site the page may
    // have come later, in this framework.
    const reactDocs = reactDocsPath(url.pathname);
    if (reactDocs && (await hasPage(reactDocs, url, env))) {
      return redirect(reactDocs, url, 302);
    }

    if (isDocsPath(url.pathname)) {
      // from another version (the version picker): the nearest page there is
      if (url.searchParams.has(FROM_PARAM)) {
        const nearest = await nearestPage(url, env);
        if (nearest) return nearest;
      } else if (archived) {
        const later = await laterPage(url, env);
        if (later) return later;
      }
    }

    return notFound(request, url, env);
  },
} satisfies ExportedHandler<Env>;

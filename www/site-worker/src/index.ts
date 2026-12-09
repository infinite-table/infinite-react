/*
 * The part of infinite-table.com that isn't a static file. Cloudflare serves
 * the files and the redirects of ./dist by itself, and runs this Worker only
 * for the URLs that have neither.
 */

import registry from '../../frameworks.json';

interface Env {
  ASSETS: Fetcher;
  /** the data server, which runs json-server */
  DATA_ORIGIN: string;
  /** the Worker that makes licenses (../license-worker) */
  LICENSE: Fetcher;
}

/** The paths the functions had on Netlify, which Paddle and the demos call. */
const FUNCTIONS_PATH = '/.netlify/functions/';
const LICENSE_FUNCTIONS = ['on-paddle-subscription', 'email-license'];

/** The URL prefixes of the frameworks with their own docs: `/vue`, ... */
const DOCS_PREFIXES = Object.values(registry.frameworks)
  .map((framework) => framework.prefix)
  .filter(Boolean);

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

  if (LICENSE_FUNCTIONS.includes(name)) {
    return env.LICENSE.fetch(request);
  }
  // the data server serves the same app, at the same paths
  if (name === 'json-server') {
    const target = new URL(url.pathname + url.search, env.DATA_ORIGIN);
    return fetch(new Request(target, request), { redirect: 'manual' });
  }
  return null;
}

/** `/Docs/Intro` goes to `/docs/intro`, if that is a page (as on Netlify). */
async function lowercasePath(url: URL, env: Env) {
  const lowercase = url.pathname.toLowerCase();
  if (lowercase === url.pathname) return null;
  const page = await env.ASSETS.fetch(new URL(lowercase, url), {
    method: 'HEAD',
    redirect: 'manual',
  });
  return page.status < 400 ? lowercase : null;
}

function redirect(path: string, url: URL, status: 301 | 302) {
  return new Response(null, {
    status,
    headers: { location: path + url.search },
  });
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith(FUNCTIONS_PATH)) {
      const response = callFunction(request, url, env);
      if (response) return response;
    }

    const lowercase = await lowercasePath(url, env);
    if (lowercase) return redirect(lowercase, url, 301);

    const reactDocs = reactDocsPath(url.pathname);
    if (reactDocs) return redirect(reactDocs, url, 302);

    return notFound(request, url, env);
  },
} satisfies ExportedHandler<Env>;

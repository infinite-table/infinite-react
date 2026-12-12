// Serves a small export with `wrangler dev --local`, next to a server that
// stands in for the data server, and a Worker for the license one.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  convertRedirects,
  prepareAssets,
  pruneForArchive,
} from '../prepare-assets.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) =>
  JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

/** The major of the docs, as the Worker reads it. */
const { version: VERSION } = readJson('../../source/package.json');
const MAJOR = Number(VERSION.split('.')[0]);
const { firstMajor: FIRST_MAJOR } = readJson('../docsVersions.json');
const { frameworks: FRAMEWORKS } = readJson('../frameworks.json');

const PAGES = {
  'index.html': 'home',
  '404.html': 'the 404 page',
  'version.json': JSON.stringify({ major: MAJOR, version: VERSION, archived: false }),
  'versions.json': '{}',
  'docs.html': 'react docs',
  'docs/intro.html': 'react intro',
  // a release has its page, with a version in its name
  'docs/releases/12.1.1.html': 'a release',
  'docs/only-react.html': 'only react',
  'docs/moved.html': 'the stub of a moved page',
  'vue/docs/intro.html': 'vue intro',
  'vue/docs/only-vue.html': 'a page of the Vue docs only',
  'angular/docs/intro.html': 'angular intro',
  '_next/static/chunks/abc123.js': 'js',
  'gen/demo-ABCDEFGH.js': 'demo js',
  'gen/demos/className-example/index.html': 'a demo',
  'picture.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  'llms.md': '# the index',
  'docs/intro.md': '# intro',
  'docs/releases/12.1.1.md': '# a release',
  'docs/new.md': '# a page of this major only',
  _redirects: `
# a comment
/docs/moved /docs/intro 301!
/start /docs/intro
/react/docs/* /docs/:splat 301
/vue/docs/* /docs/:splat 302
/angular/docs/* /docs/:splat 302
/devtools /docs/intro 302
/docs/agents /docs/intro#agents 301
/llms /llms.md 301`,
};

/**
 * The export of an older major (the same major, for the Worker: it reads it
 * from source/package.json). It has pages that only its docs keep.
 */
const ARCHIVE_PAGES = {
  'index.html': 'home of the old major',
  'vue.html': 'vue home of the old major',
  '404.html': 'the 404 page of the old major',
  'version.json': JSON.stringify({ major: MAJOR, version: VERSION, archived: true }),
  'docs.html': 'old react docs',
  'docs.txt': 'old react docs, rsc',
  'docs/intro.html': 'old react intro',
  'docs/intro.md': '# old intro',
  'docs/old-only.html': 'a page the old major had',
  'docs/releases.html': 'the old release notes',
  'vue/docs/intro.html': 'old vue intro',
  'vue/llms.md': '# old vue index',
  'llms.md': '# old index',
  'llms.txt': '# old index',
  'pricing.html': 'old pricing',
  'pricing.txt': 'old pricing, rsc',
  'blog.html': 'old blog',
  'blog/post.html': 'old post',
  'blog/post.md': '# old post',
  'sitemap.xml': '<urlset/>',
  '.well-known/skills/infinite-dev/SKILL.md': '# an old skill',
  '_next/static/chunks/abc123.js': 'js',
  'gen/demos/old-demo/index.html': 'a demo of the old major',
  'picture.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  _redirects: '/start /docs/intro\n',
};

let folder;
let dataServer;
let site;
/** The site of an older major, whose latest site is `site`. */
let archive;
let dataPort;
const workers = [];
/** Runs the Worker as the one of a hostname, and gives its local URL. */
let startSite;

const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server.address().port)),
  );

async function freePort() {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const get = (url, init) => fetch(site + url, { redirect: 'manual', ...init });

before(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'site-worker-'));
  const from = path.join(folder, 'out');
  writeFiles(from, PAGES);
  prepareAssets({ from, to: path.join(folder, 'dist') });
  const archiveFrom = path.join(folder, 'archive-out');
  writeFiles(archiveFrom, ARCHIVE_PAGES);
  prepareAssets({
    from: archiveFrom,
    to: path.join(folder, 'archive-dist'),
    archive: true,
  });

  dataServer = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    response.writeHead(request.url.includes('moved') ? 302 : 201, {
      'content-type': 'application/json',
      location: '/elsewhere',
    });
    response.end(
      JSON.stringify({
        method: request.method,
        url: request.url,
        signature: request.headers['x-signature'],
        body: Buffer.concat(chunks).toString(),
      }),
    );
  });
  dataPort = await listen(dataServer);

  startSite = async (host, options = {}) => {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const worker = spawn(
      path.join(root, 'node_modules/.bin/wrangler'),
      [
        ...['dev', '--local', '--ip', '127.0.0.1', '--port', String(port)],
        ...(options.args ?? [
          ...['-c', 'wrangler.jsonc', '-c', 'test/license-stub/wrangler.jsonc'],
          ...['--assets', path.join(folder, 'dist')],
        ]),
        ...['--host', host],
        ...['--persist-to', path.join(folder, `state-${host}`)],
        ...['--var', `DATA_ORIGIN:http://127.0.0.1:${dataPort}`],
      ],
      { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    workers.push(worker);
    let output = '';
    worker.stdout.on('data', (data) => (output += data));
    worker.stderr.on('data', (data) => (output += data));

    for (const end = Date.now() + 60_000; ;) {
      if (
        await fetch(url).then(
          (response) => response.ok,
          () => false,
        )
      ) {
        return url;
      }
      if (Date.now() > end) {
        throw new Error(`wrangler didn't start:\n${output}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  };
  site = await startSite('infinite-table.com');
  archive = await startSite(`v${MAJOR}.infinite-table.com`, {
    args: [
      ...['-c', 'wrangler.archive.jsonc', '--name', 'archive-test'],
      ...['--assets', path.join(folder, 'archive-dist')],
      ...['--var', `ARCHIVED_MAJOR:${MAJOR}`, '--var', `LATEST_ORIGIN:${site}`],
    ],
  });
});

function writeFiles(folder, files) {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), content);
  }
}

after(() => {
  for (const worker of workers) {
    try {
      process.kill(-worker.pid);
    } catch {
      // it has exited already
    }
  }
  dataServer?.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

test('pages are served without .html, and checked for changes', async () => {
  const page = await get('/docs/intro');
  assert.equal(page.status, 200);
  assert.equal(await page.text(), 'react intro');
  assert.match(page.headers.get('cache-control'), /must-revalidate/);
  assert.ok(page.headers.get('etag'));
  assert.ok(page.headers.get('strict-transport-security'));

  const slash = await get('/docs/intro/');
  assert.equal(slash.headers.get('location'), '/docs/intro');

  // a page whose name has dots in it, as a release's has
  const release = await get('/docs/releases/12.1.1');
  assert.equal(release.status, 200);
  assert.equal(await release.text(), 'a release');
  assert.equal(
    (await get('/docs/releases/12.1.1/')).headers.get('location'),
    '/docs/releases/12.1.1',
  );
});

test('the test address and the previews are kept out of search engines', async () => {
  const urls = ['/', '/docs/intro', '/no/such/page'];
  for (const url of urls) {
    assert.equal((await get(url)).headers.get('x-robots-tag'), null, url);
  }
  for (const host of [
    'next.infinite-table.com',
    'feat-x.previews.infinite-table.com',
  ]) {
    const other = await startSite(host);
    for (const url of urls) {
      const response = await fetch(other + url);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex', host + url);
    }
  }
});

test('files with a hash in their name are cached for good', async () => {
  for (const url of [
    '/_next/static/chunks/abc123.js',
    '/gen/demo-ABCDEFGH.js',
  ]) {
    const file = await get(url);
    assert.equal(file.status, 200);
    assert.equal(
      file.headers.get('cache-control'),
      'public, max-age=31536000, immutable',
    );
  }
  const picture = await get('/picture.svg');
  assert.match(picture.headers.get('cache-control'), /must-revalidate/);
});

test('the docs of a framework: its own page, else the React one', async () => {
  assert.equal(await (await get('/vue/docs/intro')).text(), 'vue intro');
  assert.equal(
    await (await get('/angular/docs/intro')).text(),
    'angular intro',
  );

  for (const prefix of ['/vue', '/angular']) {
    // as fetch() and as a browser that opens the page
    for (const headers of [{}, { 'sec-fetch-mode': 'navigate' }]) {
      const page = await get(`${prefix}/docs/only-react?a=1`, { headers });
      assert.equal(page.status, 302);
      assert.equal(page.headers.get('location'), '/docs/only-react?a=1');
    }
  }
  // no React page either: the 404 page, where it was asked for
  const none = await get('/angular/docs/only-vue');
  assert.equal(none.status, 404);
  assert.equal(await none.text(), 'the 404 page');
});

test('the redirects keep the codes they have on Netlify', async () => {
  for (const [url, status, location] of [
    ['/docs/moved', 301, '/docs/intro'],
    ['/start', 301, '/docs/intro'],
    ['/react/docs/intro', 301, '/docs/intro'],
    ['/devtools', 302, '/docs/intro'],
    // to a section of a page
    ['/docs/agents', 301, '/docs/intro#agents'],
    ['/llms', 301, '/llms.md'],
  ]) {
    const response = await get(url);
    assert.equal(response.status, status, url);
    assert.equal(response.headers.get('location'), location, url);
  }
});

test('the Markdown of a page is at its address + .md', async () => {
  for (const [url, text] of [
    ['/llms.md', '# the index'],
    ['/docs/intro.md', '# intro'],
    ['/docs/releases/12.1.1.md', '# a release'],
  ]) {
    const response = await get(url);
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type'), /^text\/markdown/, url);
    assert.equal(await response.text(), text);
  }
});

test('the case of a URL does not matter', async () => {
  const demo = '/gen/demos/className-example/';
  assert.equal(await (await get(demo)).text(), 'a demo');
  for (const [url, location] of [
    [demo.toLowerCase(), demo],
    ['/Docs/Intro?a=1', '/docs/intro?a=1'],
    ['/Vue/docs/intro', '/vue/docs/intro'],
  ]) {
    const response = await get(url);
    assert.equal(response.status, 301, url);
    assert.equal(response.headers.get('location'), location, url);
  }
  assert.equal((await get('/No/Such/Page')).status, 404);
});

test('an unknown URL gets the 404 page', async () => {
  for (const headers of [{}, { 'sec-fetch-mode': 'navigate' }]) {
    const page = await get('/no/such/page', { headers });
    assert.equal(page.status, 404);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.equal(await page.text(), 'the 404 page');
  }
  assert.equal((await get('/no/such/page', { method: 'HEAD' })).status, 404);
});

test('the license functions get the request as it was sent', async () => {
  const body = 'p_signature=a%2Bb&alert=subscription_created';
  for (const name of ['on-paddle-subscription', 'email-license']) {
    const response = await get(`/.netlify/functions/${name}?x=1`, {
      method: 'POST',
      headers: { 'x-signature': 'abc' },
      body,
    });
    assert.equal(response.status, 201, name);
    assert.deepEqual(await response.json(), {
      worker: 'license',
      method: 'POST',
      url: `http://infinite-table.com/.netlify/functions/${name}?x=1`,
      signature: 'abc',
      body,
    });
  }
});

test('the demo data comes from the data server', async () => {
  const response = await get('/.netlify/functions/json-server/developers1k?a=1', {
    method: 'POST',
    headers: { 'x-signature': 'abc' },
    body: '{}',
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    method: 'POST',
    url: '/.netlify/functions/json-server/developers1k?a=1',
    signature: 'abc',
    body: '{}',
  });

  // a redirect is for the browser, not for the Worker to follow
  const moved = await get('/.netlify/functions/json-server/moved');
  assert.equal(moved.status, 302);
  assert.equal(moved.headers.get('location'), '/elsewhere');
});

test('other functions are gone', async () => {
  for (const url of [
    '/.netlify/functions/payment-intent',
    '/.netlify/functions/',
    '/.netlify/functions/json-serverx',
  ]) {
    assert.equal((await get(url, { method: 'POST' })).status, 404, url);
  }
});

test('a redirect that would hide a page stops the build', () => {
  const options = { frameworks: {}, hasPage: (from) => from === '/a' };
  assert.throws(() => convertRedirects('/a /b', options), /would hide pages/);
  assert.equal(convertRedirects('/a /b 301!', options), '/a /b 301\n');
  assert.throws(() => convertRedirects('/c /d 200', options), /can't convert/);
});

// The docs of each major (../docsVersions.json)

test('/v<major>/ is the docs of that major, wherever they are', async () => {
  const cases = [
    [`/v${MAJOR}/docs/intro?a=1`, '/docs/intro?a=1'],
    [`/v${MAJOR}`, '/'],
    // the last major before this one: its own site (none before the first)
    ...(MAJOR - 1 >= FIRST_MAJOR
      ? [
          [
            `/v${MAJOR - 1}/vue/llms.md`,
            `https://v${MAJOR - 1}.infinite-table.com/vue/llms.md`,
          ],
        ]
      : []),
    // none before the first one: the release notes
    [`/v${FIRST_MAJOR - 1}/docs/intro`, '/docs/releases'],
    [`/v${FIRST_MAJOR - 1}/react/llms.md`, '/docs/releases/index.md'],
  ];
  for (const [url, location] of cases) {
    const response = await get(url);
    assert.equal(response.status, 302, url);
    assert.equal(response.headers.get('location'), location, url);
  }
  assert.equal((await get(`/v${MAJOR + 1}/docs/intro`)).status, 404);
});

test('a page that is not in this version, from another one: the nearest page', async () => {
  for (const [url, location] of [
    [
      '/docs/intro/gone?from=v11',
      '/docs/intro?from=v11&missing=%2Fdocs%2Fintro%2Fgone',
    ],
    ['/docs/gone/deeper?from=v11', '/docs?from=v11&missing=%2Fdocs%2Fgone%2Fdeeper'],
  ]) {
    const response = await get(url);
    assert.equal(response.status, 302, url);
    assert.equal(response.headers.get('location'), location, url);
  }
  // not from another version: the 404 page, as before
  assert.equal((await get('/docs/gone')).status, 404);
});

test('any site may read the version files', async () => {
  for (const url of ['/versions.json', '/version.json']) {
    const response = await get(url);
    assert.equal(response.status, 200, url);
    assert.equal(response.headers.get('access-control-allow-origin'), '*', url);
  }
  const version = await (await fetch(archive + '/version.json')).json();
  assert.equal(version.archived, true);
});

const getArchive = (url, init) =>
  fetch(archive + url, { redirect: 'manual', ...init });

test('an older major keeps its docs, out of search engines', async () => {
  for (const [url, text] of [
    ['/docs/intro', 'old react intro'],
    ['/docs/old-only', 'a page the old major had'],
    ['/docs/releases', 'the old release notes'],
    ['/vue/docs/intro', 'old vue intro'],
    ['/llms.md', '# old index'],
    ['/vue/llms.md', '# old vue index'],
    ['/gen/demos/old-demo/', 'a demo of the old major'],
  ]) {
    const response = await getArchive(url);
    assert.equal(response.status, 200, url);
    assert.equal(await response.text(), text, url);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex', url);
  }
  // each docs page links to its page on the latest site
  for (const [url, latest] of [
    ['/docs/intro', 'https://infinite-table.com/docs/intro'],
    ['/docs', 'https://infinite-table.com/docs'],
    ['/vue/docs/intro', 'https://infinite-table.com/vue/docs/intro'],
  ]) {
    assert.equal(
      (await getArchive(url)).headers.get('link'),
      `<${latest}>; rel="latest-version"`,
      url,
    );
  }
  const missing = await getArchive('/no/such/page.png');
  assert.equal(missing.status, 302);
  const notFound = await getArchive('/docs/no/such/page');
  assert.equal(notFound.status, 404);
  assert.equal(await notFound.text(), 'the 404 page of the old major');
  assert.equal(notFound.headers.get('x-robots-tag'), 'noindex');
});

test('an older major sends the rest of the site to the latest one', async () => {
  for (const [url, location] of [
    ['/pricing?a=1', `${site}/pricing?a=1`],
    ['/blog/post', `${site}/blog/post`],
    ['/blog/post.md', `${site}/blog/post.md`],
    ['/sitemap.xml', `${site}/sitemap.xml`],
    // one skill for every version: the latest
    [
      '/.well-known/skills/infinite-dev/SKILL.md',
      `${site}/.well-known/skills/infinite-dev/SKILL.md`,
    ],
    [`/v${MAJOR - 1}/docs/intro`, `${site}/v${MAJOR - 1}/docs/intro`],
    // its home pages are its docs
    ['/', '/docs'],
    ['/vue?a=1', '/vue/docs?a=1'],
  ]) {
    const response = await getArchive(url);
    assert.equal(response.status, 302, url);
    assert.equal(response.headers.get('location'), location, url);
  }
  // Next's client, for the data of a page it links to: no body, so it opens
  // the page (and gets the redirect above) instead
  for (const init of [{}, { headers: { rsc: '1' } }]) {
    const data = await getArchive(
      init.headers ? '/pricing.txt' : '/pricing.txt?_rsc=abc',
      init,
    );
    assert.equal(data.status, 204);
    assert.equal(await data.text(), '');
  }
  assert.equal(
    (await getArchive('/.netlify/functions/email-license', { method: 'POST' }))
      .status,
    404,
  );
  const data = await getArchive('/.netlify/functions/json-server/x');
  assert.equal(data.status, 201);
});

test('a page that came after an older major: the latest one, said so', async () => {
  const page = await getArchive('/docs/only-react?a=1');
  assert.equal(page.status, 302);
  assert.equal(
    page.headers.get('location'),
    `${site}/docs/only-react?from=v${MAJOR}&missing=%2Fdocs%2Fonly-react`,
  );
  // in the docs of its framework, though this site has no React page either
  const vue = await getArchive('/vue/docs/only-vue');
  assert.equal(vue.status, 302);
  assert.equal(
    vue.headers.get('location'),
    `${site}/vue/docs/only-vue?from=v${MAJOR}&missing=%2Fvue%2Fdocs%2Fonly-vue`,
  );
  // to an agent: the Markdown of a later version is not for this one
  const markdown = await getArchive('/docs/new.md');
  assert.equal(markdown.status, 404);
  assert.match(markdown.headers.get('content-type'), /^text\/markdown/);
  assert.match(await markdown.text(), new RegExp(`${site}/docs/new\\.md`));
  // from the version picker of another version: its nearest page
  const picked = await getArchive('/docs/only-react?from=v99');
  assert.equal(picked.status, 302);
  assert.equal(
    picked.headers.get('location'),
    '/docs?from=v99&missing=%2Fdocs%2Fonly-react',
  );
});

test('the site of an older major has only its docs and the files they use', () => {
  const dist = path.join(folder, 'archive-dist');
  const files = fs
    .readdirSync(dist, { recursive: true })
    .filter((file) => fs.statSync(path.join(dist, file)).isFile())
    .map((file) => file.split(path.sep).join('/'))
    .sort();
  assert.deepEqual(files, [
    '404.html',
    '_headers',
    '_next/static/chunks/abc123.js',
    '_redirects',
    'docs.html',
    'docs.txt',
    'docs/intro.html',
    'docs/intro.md',
    'docs/old-only.html',
    'docs/releases.html',
    'gen/demos/old-demo/index.html',
    'llms.md',
    'llms.txt',
    'picture.svg',
    'version.json',
    'vue/docs/intro.html',
    'vue/llms.md',
  ]);
  assert.deepEqual(pruneForArchive(dist, FRAMEWORKS), []);
});

test('each kind of site refuses the build of the other', () => {
  const to = path.join(folder, 'refused');
  assert.throws(
    () => prepareAssets({ from: path.join(folder, 'out'), to, archive: true }),
    /is the latest site/,
  );
  assert.throws(
    () => prepareAssets({ from: path.join(folder, 'archive-out'), to }),
    /site of an older major/,
  );
});

test('the Worker of an older major runs as the latest one does', () => {
  const date = (file) =>
    /"compatibility_date":\s*"([^"]+)"/.exec(
      fs.readFileSync(path.join(root, file), 'utf8'),
    )[1];
  assert.equal(date('wrangler.archive.jsonc'), date('wrangler.jsonc'));
});

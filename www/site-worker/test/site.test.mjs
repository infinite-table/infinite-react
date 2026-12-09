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

import { convertRedirects, prepareAssets } from '../prepare-assets.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const PAGES = {
  'index.html': 'home',
  '404.html': 'the 404 page',
  'docs/intro.html': 'react intro',
  'docs/only-react.html': 'only react',
  'docs/moved.html': 'the stub of a moved page',
  'vue/docs/intro.html': 'vue intro',
  'angular/docs/intro.html': 'angular intro',
  '_next/static/chunks/abc123.js': 'js',
  'gen/demo-ABCDEFGH.js': 'demo js',
  'gen/demos/className-example/index.html': 'a demo',
  'picture.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  'llms.md': '# the index',
  'docs/intro.md': '# intro',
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

let folder;
let dataServer;
let site;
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
  for (const [file, content] of Object.entries(PAGES)) {
    fs.mkdirSync(path.dirname(path.join(from, file)), { recursive: true });
    fs.writeFileSync(path.join(from, file), content);
  }
  prepareAssets({ from, to: path.join(folder, 'dist') });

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
  const dataPort = await listen(dataServer);

  startSite = async (host) => {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const worker = spawn(
      path.join(root, 'node_modules/.bin/wrangler'),
      [
        ...['dev', '--local', '--ip', '127.0.0.1', '--port', String(port)],
        ...['-c', 'wrangler.jsonc', '-c', 'test/license-stub/wrangler.jsonc'],
        ...['--host', host],
        ...['--assets', path.join(folder, 'dist')],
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
});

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

// The API against a real local Worker: `wrangler dev --local` with a fresh
// D1 in a temp folder. Session tokens are signed with a key made for the run
// (the Worker gets its public half as CLERK_JWT_KEY), so no Clerk instance is
// involved.
//
// The database first gets the first migration only and a grid saved then, so
// the later migrations run on a grid saved before them, as in production.
//
//   pnpm test        (from www/worker)

import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, createSign } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = path.dirname(import.meta.dirname);
const WRANGLER = path.join(ROOT, 'node_modules/.bin/wrangler');
const PAGE = 'http://localhost:3201';

// 3072 bits, like the key of a Clerk production instance: @clerk/backend's own
// PEM reader only fits 2048-bit keys, which made the API refuse every real
// sign-in. KEY_BITS=2048 and KEY_FORMAT=modulus run the same tests for the
// other key shapes the Worker accepts.
const KEY_BITS = Number(process.env.KEY_BITS || 3072);
const KEY_FORMAT = process.env.KEY_FORMAT || 'pem';
const keys = generateKeyPairSync('rsa', { modulusLength: KEY_BITS });
const otherKeys = generateKeyPairSync('rsa', { modulusLength: KEY_BITS });

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

/** a session token like Clerk's, signed with `key` */
function token(
  user,
  {
    key = keys.privateKey,
    azp = PAGE,
    expiresIn = 60,
    header: headerFields = {},
    ...claims
  } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  // cat: the category Clerk gives session tokens (the Worker checks it)
  const header = base64url(
    JSON.stringify({
      alg: 'RS256',
      typ: 'JWT',
      kid: 'test',
      cat: 'cl_B7d4PD111AAA',
      ...headerFields,
    }),
  );
  const payload = base64url(
    JSON.stringify({
      sub: user,
      sid: `sess_${user}`,
      azp,
      iss: 'https://test.clerk.accounts.dev',
      iat: now - 5,
      nbf: now - 5,
      exp: now + expiresIn,
      ...claims,
    }),
  );
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(key, 'base64url');
  return `${header}.${payload}.${signature}`;
}

function freePort() {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

let worker;
let base;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'infinite-api-test-'));

function wrangler(args) {
  const result = spawnSync(WRANGLER, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, CI: '1' },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

/** a grid saved before grids could be shared or kept private */
const LEGACY = { id: 'Legacy000001', user: 'user_legacy' };

/**
 * The database as it was before sharing: migrations/0001 only, through a
 * config like wrangler.jsonc whose migrations folder holds just that file
 * (same database, so the same local file and the same list of applied
 * migrations), and a grid saved in it.
 */
function seedBeforeSharing(persist) {
  const migrations = path.join(dir, 'migrations-before-sharing');
  fs.mkdirSync(migrations);
  fs.copyFileSync(
    path.join(ROOT, 'migrations/0001_grids.sql'),
    path.join(migrations, '0001_grids.sql'),
  );
  const config = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const field = (name) => new RegExp(`"${name}":\\s*"([^"]+)"`).exec(config)[1];
  const configFile = path.join(dir, 'wrangler.before-sharing.json');
  fs.writeFileSync(
    configFile,
    JSON.stringify({
      name: field('name'),
      main: path.join(ROOT, 'src/index.ts'),
      compatibility_date: field('compatibility_date'),
      d1_databases: [
        {
          binding: 'DB',
          database_name: field('database_name'),
          database_id: field('database_id'),
          migrations_dir: migrations,
        },
      ],
    }),
  );
  const local = ['--local', '--persist-to', persist, '--config', configFile];
  wrangler(['d1', 'migrations', 'apply', 'DB', ...local]);
  const json = JSON.stringify(spec('Old grid')).replace(/'/g, "''");
  wrangler([
    'd1',
    'execute',
    'DB',
    ...local,
    '--command',
    `INSERT INTO grids (id, user_id, name, framework, spec, created_at, updated_at)
     VALUES ('${LEGACY.id}', '${LEGACY.user}', 'Old grid', 'react', '${json}', 1, 1)`,
  ]);
}

before(async () => {
  const persist = path.join(dir, 'state');
  seedBeforeSharing(persist);
  // the migrations that came after, as `pnpm run migrate` applies them
  wrangler([
    'd1',
    'migrations',
    'apply',
    'DB',
    '--local',
    '--persist-to',
    persist,
  ]);

  const pem = keys.publicKey.export({ type: 'spki', format: 'pem' });
  const jwtKey =
    KEY_FORMAT === 'modulus'
      ? keys.publicKey.export({ format: 'jwk' }).n
      : pem.trim().replace(/\n/g, '\\n');
  const envFile = path.join(dir, '.env');
  fs.writeFileSync(
    envFile,
    `CLERK_JWT_KEY="${jwtKey}"\nMAX_GRIDS_PER_USER=3\n`,
  );

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  worker = spawn(
    WRANGLER,
    [
      'dev',
      '--local',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--persist-to',
      persist,
      '--env-file',
      envFile,
    ],
    { cwd: ROOT, env: { ...process.env, CI: '1' } },
  );
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`wrangler dev didn't start:\n${output}`)),
      60_000,
    );
    const onData = (chunk) => {
      output += chunk;
      if (/Ready on/.test(output)) {
        clearTimeout(timer);
        resolve();
      }
    };
    worker.stdout.on('data', onData);
    worker.stderr.on('data', onData);
    worker.on('exit', (code) =>
      reject(new Error(`wrangler dev exited (${code}):\n${output}`)),
    );
  });
});

after(() => {
  worker?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

function api(
  pathname,
  { user, auth, body, method = body ? 'POST' : 'GET', origin = PAGE } = {},
) {
  const headers = { origin };
  if (user) headers.authorization = `Bearer ${token(user)}`;
  if (auth) headers.authorization = auth;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${base}${pathname}`, {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
        ? body
        : JSON.stringify(body),
  });
}

function spec(title = 'Orders', framework = 'react') {
  return { v: 1, framework, title, columns: [{ field: 'id' }] };
}

/**
 * The grid can't be opened signed out or by another account, and the answer
 * is the one of a grid that doesn't exist: an id tells nothing.
 */
async function assertNoGrid(id) {
  const missing = await api('/grids/AAAAAAAAAAAA');
  assert.equal(missing.status, 404);
  const expected = await missing.json();
  for (const user of [undefined, 'user_someone_else']) {
    const response = await api(`/grids/${id}`, { user });
    assert.equal(response.status, 404, user ?? 'signed out');
    assert.deepEqual(await response.json(), expected, user ?? 'signed out');
  }
}

test('health', async () => {
  const response = await api('/health');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test('CORS: allowed pages get the headers, other pages none', async () => {
  const preflight = await api('/grids', { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), PAGE);
  assert.match(
    preflight.headers.get('access-control-allow-headers'),
    /authorization/,
  );

  const preview = await api('/health', {
    origin: 'https://feat-accounts.previews.infinite-table.com',
  });
  assert.equal(
    preview.headers.get('access-control-allow-origin'),
    'https://feat-accounts.previews.infinite-table.com',
  );

  for (const origin of [
    'https://evil.example',
    'https://a.b.previews.infinite-table.com',
    'https://infinite-table.com.evil.example',
  ]) {
    const response = await api('/health', { origin });
    assert.equal(
      response.headers.get('access-control-allow-origin'),
      null,
      origin,
    );
  }
});

test('the grids of an account: save, list, open, change, delete', async () => {
  const unauthenticated = await api('/grids');
  assert.equal(unauthenticated.status, 401);

  const created = await api('/grids', {
    user: 'user_ada',
    body: { name: '  Orders  ', spec: spec() },
  });
  assert.equal(created.status, 201);
  const { grid } = await created.json();
  assert.match(grid.id, /^[0-9A-Za-z]{12}$/);
  assert.equal(grid.name, 'Orders');
  assert.equal(grid.framework, 'react');
  assert.equal(grid.shared, false, 'a new grid is private');

  const list = await (await api('/grids', { user: 'user_ada' })).json();
  assert.deepEqual(
    list.grids.map((item) => [item.id, item.shared]),
    [[grid.id, false]],
  );
  assert.equal(list.grids[0].spec, undefined, 'the list has no specs');
  const others = await (await api('/grids', { user: 'user_linus' })).json();
  assert.deepEqual(others.grids, []);

  // private: its owner opens it, anyone else gets what a missing grid gets
  const own = await (
    await api(`/grids/${grid.id}`, { user: 'user_ada' })
  ).json();
  assert.deepEqual(own.grid.spec, spec());
  assert.equal(own.grid.owned, true);
  assert.equal(own.grid.shared, false);
  await assertNoGrid(grid.id);

  // another account can't change, share or delete it
  const foreignPut = await api(`/grids/${grid.id}`, {
    user: 'user_linus',
    method: 'PUT',
    body: { name: 'Mine' },
  });
  assert.equal(foreignPut.status, 404);
  const foreignShare = await api(`/grids/${grid.id}`, {
    user: 'user_linus',
    method: 'PUT',
    body: { shared: true },
  });
  assert.equal(foreignShare.status, 404);
  await assertNoGrid(grid.id);
  const foreignDelete = await api(`/grids/${grid.id}`, {
    user: 'user_linus',
    method: 'DELETE',
  });
  assert.equal(foreignDelete.status, 404);

  // shared: anyone with the link opens it; only the owner owns it. Sharing
  // changes neither its name nor its date
  const share = await api(`/grids/${grid.id}`, {
    user: 'user_ada',
    method: 'PUT',
    body: { shared: true },
  });
  assert.equal(share.status, 200);
  const sharedGrid = (await share.json()).grid;
  assert.equal(sharedGrid.shared, true);
  assert.equal(sharedGrid.name, 'Orders');
  assert.equal(sharedGrid.updatedAt, grid.updatedAt);
  for (const user of [undefined, 'user_linus']) {
    const opened = await api(`/grids/${grid.id}`, { user });
    assert.equal(opened.status, 200, user ?? 'signed out');
    const { grid: openedGrid } = await opened.json();
    assert.deepEqual(openedGrid.spec, spec());
    assert.equal(openedGrid.owned, false);
    assert.equal(openedGrid.shared, true);
  }
  assert.equal(
    (await (await api('/grids', { user: 'user_ada' })).json()).grids[0].shared,
    true,
  );
  // another account can't make it private either
  const foreignUnshare = await api(`/grids/${grid.id}`, {
    user: 'user_linus',
    method: 'PUT',
    body: { shared: false },
  });
  assert.equal(foreignUnshare.status, 404);
  assert.equal((await api(`/grids/${grid.id}`)).status, 200);

  for (const body of [{ shared: 'yes' }, { shared: 1 }, { shared: null }, {}]) {
    const response = await api(`/grids/${grid.id}`, {
      user: 'user_ada',
      method: 'PUT',
      body,
    });
    assert.equal(response.status, 400, JSON.stringify(body));
  }

  const renamed = await api(`/grids/${grid.id}`, {
    user: 'user_ada',
    method: 'PUT',
    body: { name: 'Orders by country' },
  });
  assert.equal(renamed.status, 200);
  assert.equal((await renamed.json()).grid.name, 'Orders by country');
  const respec = await api(`/grids/${grid.id}`, {
    user: 'user_ada',
    method: 'PUT',
    body: { spec: spec('Orders', 'vue') },
  });
  const respecced = (await respec.json()).grid;
  assert.equal(respecced.framework, 'vue');
  assert.equal(
    respecced.name,
    'Orders by country',
    'a spec change keeps the name',
  );
  assert.ok(respecced.updatedAt >= grid.updatedAt);
  assert.equal(respecced.shared, true, 'a change keeps the sharing');

  // private again: the link works for its owner only
  const unshare = await api(`/grids/${grid.id}`, {
    user: 'user_ada',
    method: 'PUT',
    body: { shared: false },
  });
  assert.equal(unshare.status, 200);
  assert.equal((await unshare.json()).grid.shared, false);
  await assertNoGrid(grid.id);
  assert.equal(
    (await api(`/grids/${grid.id}`, { user: 'user_ada' })).status,
    200,
  );

  const deleted = await api(`/grids/${grid.id}`, {
    user: 'user_ada',
    method: 'DELETE',
  });
  assert.equal(deleted.status, 204);
  assert.equal((await api(`/grids/${grid.id}`)).status, 404);
  assert.equal(
    (await api(`/grids/${grid.id}`, { user: 'user_ada' })).status,
    404,
  );
});

test('a new grid is private, whatever the request says', async () => {
  const created = await api('/grids', {
    user: 'user_new',
    body: { name: 'New', spec: spec(), shared: true },
  });
  assert.equal(created.status, 201);
  const { grid } = await created.json();
  assert.equal(grid.shared, false);
  await assertNoGrid(grid.id);
});

test('the grids saved before sharing existed are private', async () => {
  await assertNoGrid(LEGACY.id);
  const own = await api(`/grids/${LEGACY.id}`, { user: LEGACY.user });
  assert.equal(own.status, 200);
  const { grid } = await own.json();
  assert.equal(grid.owned, true);
  assert.equal(grid.shared, false);
  assert.equal(grid.name, 'Old grid');
  const list = await (await api('/grids', { user: LEGACY.user })).json();
  assert.deepEqual(
    list.grids.map((item) => [item.id, item.shared, item.updatedAt]),
    [[LEGACY.id, false, 1]],
  );

  // until its owner shares it again
  const share = await api(`/grids/${LEGACY.id}`, {
    user: LEGACY.user,
    method: 'PUT',
    body: { shared: true },
  });
  assert.equal(share.status, 200);
  assert.equal((await api(`/grids/${LEGACY.id}`)).status, 200);
});

test('the list has a preview of each grid, not its spec', async () => {
  const list = async () =>
    (await (await api('/grids', { user: 'user_grace' })).json()).grids;
  const column = (field, rest) => ({
    field,
    header: field.toUpperCase(),
    type: 'string',
    visible: true,
    ...rest,
  });
  const created = await api('/grids', {
    user: 'user_grace',
    body: {
      name: 'Trades',
      spec: {
        ...spec('Trades'),
        data: { kind: 'inline', name: 'x', rows: [{ secret: 'a row' }] },
        columns: [
          column('hidden', { visible: false }),
          column('side'),
          column('price', { type: 'number', align: 'end' }),
          ...['a', 'b', 'c', 'd', 'e'].map((field) => column(field)),
        ],
        features: {
          grouping: {
            groupBy: ['side'],
            hideGroupedColumns: true,
            collapsed: true,
          },
        },
        theme: {
          name: 'ocean',
          mode: 'light',
          vars: {
            '--infinite-accent-color': '#f00',
            '--infinite-background': ' ',
            '--infinite-color': 3,
            color: 'red',
          },
        },
      },
    },
  });
  assert.equal(created.status, 201);
  const { grid } = await created.json();
  const preview = {
    theme: {
      name: 'ocean',
      mode: 'light',
      vars: { '--infinite-accent-color': '#f00' },
    },
    columns: [
      { header: 'PRICE', type: 'number', align: 'end' },
      ...['A', 'B', 'C', 'D'].map((header) => ({
        header,
        type: 'string',
        align: 'start',
      })),
    ],
    grouped: true,
    collapsed: true,
  };
  assert.deepEqual(grid.preview, preview);
  const [listed] = await list();
  assert.deepEqual(listed.preview, preview);
  assert.ok(!JSON.stringify(listed).includes('a row'));

  // a spec is only checked roughly when it is saved: one with odd parts must
  // not break the list
  const odd = await api(`/grids/${grid.id}`, {
    user: 'user_grace',
    method: 'PUT',
    body: {
      spec: {
        v: 1,
        framework: 'vue',
        columns: [null, 'x', { header: 7 }],
        features: 'none',
        theme: { name: 1, vars: [] },
      },
    },
  });
  assert.equal(odd.status, 200);
  const [oddListed] = await list();
  assert.deepEqual(oddListed.preview.theme, {
    name: 'default',
    mode: 'dark',
    vars: {},
  });
  assert.equal(oddListed.preview.grouped, false);
  assert.equal(oddListed.preview.columns.length, 3);
});

test('what a saved grid must be', async () => {
  const cases = [
    [{ name: '', spec: spec() }, 400, /name/],
    [{ name: 'x'.repeat(121), spec: spec() }, 400, /120/],
    [{ name: 'Grid', spec: { ...spec(), v: 2 } }, 400, /version 1/],
    [
      { name: 'Grid', spec: { ...spec(), framework: 'svelte' } },
      400,
      /framework/,
    ],
    [{ name: 'Grid', spec: [] }, 400, /GridSpec/],
    [{ name: 'Grid', spec: { v: 1, framework: 'react' } }, 400, /columns/],
  ];
  for (const [body, status, message] of cases) {
    const response = await api('/grids', { user: 'user_check', body });
    assert.equal(response.status, status, JSON.stringify(body).slice(0, 80));
    assert.match((await response.json()).error, message);
  }
  const notJson = await api('/grids', { user: 'user_check', body: '{nope' });
  assert.equal(notJson.status, 400);

  const rows = Array.from({ length: 20_000 }, (_, index) => ({
    id: index,
    name: `row ${index}`,
    note: 'x'.repeat(40),
  }));
  const big = await api('/grids', {
    user: 'user_check',
    body: { name: 'Big', spec: { ...spec(), data: { kind: 'inline', rows } } },
  });
  assert.equal(big.status, 413);

  assert.equal((await api('/grids/not-an-id')).status, 404);
  assert.equal((await api('/grids/AAAAAAAAAAAA')).status, 404);
});

test('an account can save MAX_GRIDS_PER_USER grids', async () => {
  for (let index = 0; index < 3; index++) {
    const response = await api('/grids', {
      user: 'user_many',
      body: { name: `Grid ${index}`, spec: spec() },
    });
    assert.equal(response.status, 201);
  }
  const over = await api('/grids', {
    user: 'user_many',
    body: { name: 'One more', spec: spec() },
  });
  assert.equal(over.status, 409);
  assert.match((await over.json()).error, /3 grids/);
});

test('tokens: other keys, expired, other sites, pending sessions', async () => {
  const cases = {
    'signed with another key': token('user_ada', { key: otherKeys.privateKey }),
    expired: token('user_ada', { expiresIn: -60 }),
    'issued to another site': token('user_ada', {
      azp: 'https://evil.example',
    }),
    'a pending session': token('user_ada', { sts: 'pending' }),
    'not a JWT': 'abc.def.ghi',
    // other kinds of token, signed by the right key. An OIDC id_token has the
    // user's id as `sub` and no category
    'an id_token: no category, no azp': token('user_ada', {
      azp: undefined,
      aud: 'some-oauth-client',
      header: { cat: undefined },
    }),
    'another category': token('user_ada', {
      header: { cat: 'cl_B7d4PD333AAA' },
    }),
    'a machine token': token('mch_ada'),
    'an OAuth access token': token('user_ada', { header: { typ: 'at+jwt' } }),
    'unsigned (alg none)': token('user_ada', { header: { alg: 'none' } })
      .split('.')
      .slice(0, 2)
      .concat('')
      .join('.'),
  };
  for (const [name, value] of Object.entries(cases)) {
    const response = await api('/grids', { auth: `Bearer ${value}` });
    assert.equal(response.status, 401, name);
  }
  const notBearer = await api('/grids', { auth: 'Basic abc' });
  assert.equal(notBearer.status, 401);
  // a shared grid read with a bad token is refused too, not read anonymously
  const created = await (
    await api('/grids', {
      user: 'user_tokens',
      body: { name: 'T', spec: spec() },
    })
  ).json();
  await api(`/grids/${created.grid.id}`, {
    user: 'user_tokens',
    method: 'PUT',
    body: { shared: true },
  });
  assert.equal((await api(`/grids/${created.grid.id}`)).status, 200);
  const badRead = await api(`/grids/${created.grid.id}`, {
    auth: `Bearer ${cases.expired}`,
  });
  assert.equal(badRead.status, 401);
});

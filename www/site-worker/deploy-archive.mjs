/*
 * Publishes the site of an older major: the export of the branch v<major>,
 * built with DOCS_ARCHIVED_MAJOR=<major>, as the Worker
 * infinite-table-site-v<major> on v<major>.infinite-table.com.
 *
 *   DOCS_ARCHIVED_MAJOR=11 node deploy-archive.mjs [deploy|dev] [wrangler flags...]
 *
 * `pnpm run deploy:archive` and `pnpm run dev:archive` run it after
 * `prepare-assets.mjs --archive`. The first deploy of a major creates its
 * Worker and its custom domain (Cloudflare adds the DNS record and the
 * certificate).
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const major = process.env.DOCS_ARCHIVED_MAJOR;
if (!/^\d+$/.test(major ?? '')) {
  console.error('deploy-archive: set DOCS_ARCHIVED_MAJOR to the major, e.g. 11');
  process.exit(1);
}

const { archiveHost } = JSON.parse(
  fs.readFileSync(path.join(here, '../docsVersions.json'), 'utf8'),
);
const { version } = JSON.parse(
  fs.readFileSync(path.join(here, 'dist/version.json'), 'utf8'),
);
if (version.split('.')[0] !== major) {
  console.error(
    `deploy-archive: dist has the docs of ${version}, not of ${major}: run prepare-assets.mjs --archive on that build`,
  );
  process.exit(1);
}

const [command = 'deploy', ...rest] = process.argv.slice(2);
const args = [
  command,
  '-c',
  'wrangler.archive.jsonc',
  '--name',
  `infinite-table-site-v${major}`,
  '--var',
  `ARCHIVED_MAJOR:${major}`,
  ...(command === 'deploy'
    ? ['--domain', archiveHost.replace('{major}', major)]
    : []),
  ...rest,
];
console.log(`wrangler ${args.join(' ')}`);

const result = spawnSync(path.join(here, 'node_modules/.bin/wrangler'), args, {
  cwd: here,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);

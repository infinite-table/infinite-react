#!/usr/bin/env node
// The docs of an older major live on their own site, v<major>.infinite-table.com,
// built from the branch v<major> at the last release of that major (the
// "Rebuild website" workflow deploys such a branch there: see
// www/site-worker/README.md). This script finds that release and makes the
// branch.
//
//   node scripts/archive-docs-major.mjs <major> [--create] [--deploy]
//   node scripts/archive-docs-major.mjs --previous [--create] [--deploy]
//
// --previous  the major before the latest one (source/package.json of
//             origin/master): the release workflow runs it right after it
//             publishes a new major
// --create    makes the branch on GitHub (gh), unless it exists
// --deploy    then starts the website workflow on it
//
// Without --create it only says which commit it would be. A release is the
// commit that the release workflow pushes ("SHIP IT"), with the new version
// in source/package.json; canary versions don't count.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRANCH = 'origin/master';
const PACKAGE = 'source/package.json';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    previous: { type: 'boolean', default: false },
    create: { type: 'boolean', default: false },
    deploy: { type: 'boolean', default: false },
  },
});

const run = (command, args) =>
  execFileSync(command, args, { cwd: root, encoding: 'utf8' }).trim();
const git = (...args) => run('git', args);
const fail = (message) => {
  console.error(`archive-docs-major: ${message}`);
  process.exit(1);
};

const { firstMajor } = JSON.parse(
  fs.readFileSync(path.join(root, 'www/docsVersions.json'), 'utf8'),
);
const majorOf = (version) => Number(version.split('.')[0]);
const versionAt = (commit) =>
  JSON.parse(git('show', `${commit}:${PACKAGE}`)).version;

// the whole history of master: a release workflow checks out one commit
if (git('rev-parse', '--is-shallow-repository') === 'true') {
  git('fetch', '--quiet', '--unshallow', 'origin', 'master');
} else {
  git('fetch', '--quiet', 'origin', 'master');
}

const latest = majorOf(versionAt(BRANCH));
const major = values.previous ? latest - 1 : Number(positionals[0]);
if (!Number.isInteger(major)) {
  fail('give a major (e.g. 11), or --previous');
}
if (major >= latest) {
  fail(`${major} is the latest major: its docs are on the latest site`);
}
if (major < firstMajor) {
  fail(`the docs have versions from ${firstMajor} on (www/docsVersions.json)`);
}

/** The newest release of the major, on master. */
function lastRelease() {
  const commits = git(
    'log',
    BRANCH,
    '--author=SHIP IT',
    '--format=%H',
    '--',
    PACKAGE,
  ).split('\n');
  for (const commit of commits.filter(Boolean)) {
    const version = versionAt(commit);
    if (!version.includes('-') && majorOf(version) === major) {
      return { commit, version };
    }
  }
  return null;
}

const release = lastRelease();
if (!release) fail(`no release of ${major} on ${BRANCH}`);

const branch = `v${major}`;
console.log(
  `The last release of ${major} is ${release.version}: ${release.commit.slice(0, 10)} (${git('log', '-1', '--format=%cs %s', release.commit)})`,
);

if (!values.create) {
  console.log(`--create makes the branch ${branch} there.`);
  process.exit(0);
}

if (git('ls-remote', '--heads', 'origin', branch)) {
  console.log(`The branch ${branch} exists: nothing to create.`);
} else {
  run('gh', [
    'api',
    '--method',
    'POST',
    'repos/{owner}/{repo}/git/refs',
    '-f',
    `ref=refs/heads/${branch}`,
    '-f',
    `sha=${release.commit}`,
  ]);
  console.log(`Made the branch ${branch}.`);
}

if (values.deploy) {
  run('gh', ['workflow', 'run', 'rebuild-website.yml', '--ref', branch]);
  console.log(
    `Started the website workflow on ${branch}: it deploys https://${branch}.infinite-table.com`,
  );
}

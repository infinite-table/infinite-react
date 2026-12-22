#!/usr/bin/env node
// Used by .github/workflows/benchmark-check.yml: which commit to compare the
// checked out one with, and whether there is anything to compare.
//
// Env: BASE - a ref to compare with. Empty = the last release whose library
// source is not the one checked out: on master the release before the changes
// that are not released yet or, right after a release, the one before it.
//
// Outputs (GITHUB_OUTPUT): run, base (commit), base_name, tree (the id of
// the library source checked out)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8' }).trim();
const sourceOf = (ref) => git('rev-parse', `${ref}:source/src`);

const tree = sourceOf('HEAD');
let base;
let baseName;

if (process.env.BASE) {
  const ref = process.env.BASE;
  try {
    base = git('rev-parse', '--verify', `origin/${ref}^{commit}`);
  } catch {
    base = git('rev-parse', '--verify', `${ref}^{commit}`);
  }
  baseName = /^[0-9a-f]{40}$/.test(ref) ? ref.slice(0, 8) : ref;
} else {
  // a release is a push of a commit with "release version" in its message
  // (release.yml); the version is bumped in the commit after it
  const releases = git(
    'log',
    '--first-parent',
    '--grep=release version',
    '--format=%H %cs',
    '-n',
    '30',
  )
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(' '));
  const release = releases.find(([sha]) => sourceOf(sha) !== tree);
  if (!release) {
    throw new Error('No release with another source in the history');
  }
  base = release[0];
  baseName = `the release of ${release[1]} (${base.slice(0, 8)})`;
}

const output = {
  run: sourceOf(base) !== tree,
  base,
  base_name: baseName,
  tree,
};
const lines = Object.entries(output).map(([key, value]) => `${key}=${value}`);
console.log(lines.join('\n'));
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
}

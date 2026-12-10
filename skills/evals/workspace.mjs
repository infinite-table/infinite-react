// The project an agent works in: a copy of the fixtures, outside of this repo.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EVALS = import.meta.dirname;
const SKILLS = path.dirname(EVALS);

/** The version of the packages the docs and the skill are written for. */
export const VERSION = JSON.parse(
  fs.readFileSync(path.join(SKILLS, '../source/package.json'), 'utf8'),
).version;

const packageName = (framework) => `@infinite-table/infinite-${framework}`;

/**
 * The packages of `--package`, to install instead of the published ones:
 * tarballs made with `npm pack`, or folders with such tarballs. The framework
 * of a tarball is in the name of its package.
 *
 * Returns the tarball of each framework, e.g. `{ react: '/…/x.tgz' }`.
 */
export function localPackages(values = []) {
  const packages = {};
  for (const value of values.flatMap((value) => value.split(','))) {
    const given = path.resolve(value);
    const folder = fs.statSync(given).isDirectory();
    const tarballs = folder
      ? fs
          .readdirSync(given)
          .filter((name) => name.endsWith('.tgz'))
          .map((name) => path.join(given, name))
      : [given];
    for (const tarball of tarballs) {
      const { name } = JSON.parse(
        execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], {
          encoding: 'utf8',
        }),
      );
      const framework = name.match(
        /^@infinite-table\/infinite-(react|vue|angular)$/,
      )?.[1];
      if (!framework) {
        if (folder) continue;
        throw new Error(`${tarball} is ${name}, not an Infinite Table package`);
      }
      if (packages[framework]) {
        throw new Error(
          `Two packages for ${framework}: ${packages[framework]} and ${tarball}`,
        );
      }
      packages[framework] = tarball;
    }
  }
  if (values.length && !Object.keys(packages).length) {
    throw new Error(`No Infinite Table tarballs in ${values.join(', ')}`);
  }
  return packages;
}

/**
 * Throws when local packages are given, but none for one of `frameworks`: a
 * run would install that one from npm, and test the wrong code.
 */
export function checkPackages(packages, frameworks) {
  if (!Object.keys(packages).length) return;
  const missing = [...new Set(frameworks)].filter((name) => !packages[name]);
  if (missing.length) {
    throw new Error(
      `--package has no package for ${missing.join(', ')} (it has ${Object.keys(
        packages,
      ).join(', ')})`,
    );
  }
}

/** What the project's package.json installs for the task's framework. */
export function installedSpec(folder, framework) {
  const { dependencies = {} } = JSON.parse(
    fs.readFileSync(path.join(folder, 'package.json'), 'utf8'),
  );
  return dependencies[packageName(framework)];
}

/**
 * - `skill`: copies the skill into the project
 * - `packages`: the result of `localPackages`. The project gets the package
 *   of its framework in `vendor/`, installed, also when the task asks the
 *   agent to install Infinite Table (`installed: false`): without a registry
 *   that serves it, that is the only way the agent uses it.
 */
export function createWorkspace(
  task,
  folder,
  { skill, version = VERSION, packages = {} },
) {
  if (fs.existsSync(folder)) {
    throw new Error(`${folder} exists already`);
  }
  fs.mkdirSync(folder, { recursive: true });
  for (const layer of task.layers) {
    fs.cpSync(path.join(EVALS, 'fixtures', layer), folder, { recursive: true });
  }
  fs.copyFileSync(
    path.join(EVALS, 'fixtures/shared/src/orders.ts'),
    path.join(folder, task.orders),
  );

  const packageFile = path.join(folder, 'package.json');
  const packageJson = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  const tarball = packages[task.framework];
  if (tarball) {
    const file = path.join('vendor', path.basename(tarball));
    fs.mkdirSync(path.join(folder, 'vendor'));
    fs.copyFileSync(tarball, path.join(folder, file));
    packageJson.dependencies[packageName(task.framework)] = `file:${file}`;
  } else if (task.installed) {
    packageJson.dependencies[packageName(task.framework)] = `^${version}`;
  }
  if (task.layers.includes('react-api')) {
    packageJson.scripts.api = 'node server/api.mjs';
  }
  fs.writeFileSync(packageFile, `${JSON.stringify(packageJson, null, 2)}\n`);

  if (skill) {
    fs.cpSync(
      path.join(SKILLS, 'infinite-dev'),
      path.join(folder, '.claude/skills/infinite-dev'),
      { recursive: true },
    );
  }

  const run = (command, ...args) =>
    execFileSync(command, args, { cwd: folder, stdio: 'pipe' });
  run('npm', 'install', '--no-audit', '--no-fund');
  // the agent's changes are the diff to this commit
  run('git', 'init', '--quiet');
  run('git', 'add', '--all');
  run(
    'git',
    '-c',
    'user.name=evals',
    '-c',
    'user.email=evals@localhost',
    'commit',
    '--quiet',
    '--message=The app',
  );
}

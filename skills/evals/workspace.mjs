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

export function createWorkspace(task, folder, { skill, version = VERSION }) {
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
  if (task.installed) {
    packageJson.dependencies[
      `@infinite-table/infinite-${task.framework}`
    ] = `^${version}`;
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

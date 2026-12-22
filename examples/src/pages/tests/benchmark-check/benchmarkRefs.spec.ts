/**
 * Which commit the benchmark check compares with (scripts/benchmark-refs.mjs),
 * in a git repository made for each test.
 */
import { test, expect } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SCRIPT = path.resolve(
  __dirname,
  '../../../../../scripts/benchmark-refs.mjs',
);

function createRepo(dir: string) {
  // a hook, or a git command that runs the tests, must not send git elsewhere
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
  ) as NodeJS.ProcessEnv;
  // git log goes by date: each commit is a minute after the one before it
  let minutes = 0;
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=test',
        '-c',
        'user.email=test@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      {
        cwd: dir,
        env: {
          ...env,
          GIT_COMMITTER_DATE: `2026-01-01T10:${String(minutes).padStart(
            2,
            '0',
          )}:00Z`,
        },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ).trim();

  fs.mkdirSync(path.join(dir, 'source/src'), { recursive: true });
  git('init', '-q', '-b', 'master');

  return {
    git,
    /** commits, with other library code when `source` is given */
    commit(message: string, source?: string) {
      if (source != null) {
        fs.writeFileSync(path.join(dir, 'source/src/index.ts'), source);
      }
      fs.appendFileSync(path.join(dir, 'CHANGELOG.md'), `${message}\n`);
      git('add', '-A');
      minutes++;
      git('commit', '-q', '-m', message);
      return git('rev-parse', 'HEAD');
    },
    run(base = '') {
      const outputFile = path.join(dir, '.git/github-output');
      fs.rmSync(outputFile, { force: true });
      const { status, stderr } = spawnSync('node', [SCRIPT], {
        cwd: dir,
        env: { ...env, BASE: base, GITHUB_OUTPUT: outputFile },
        encoding: 'utf8',
      });
      const output = fs.existsSync(outputFile)
        ? Object.fromEntries(
            fs
              .readFileSync(outputFile, 'utf8')
              .trim()
              .split('\n')
              .map((line) => {
                const index = line.indexOf('=');
                return [line.slice(0, index), line.slice(index + 1)];
              }),
          )
        : {};
      return { status, stderr, output };
    },
  };
}

test.describe('Benchmark check: what it compares with', () => {
  let repo: ReturnType<typeof createRepo>;
  test.beforeEach(({}, testInfo) => {
    const dir = testInfo.outputPath('repo');
    fs.mkdirSync(dir, { recursive: true });
    repo = createRepo(dir);
  });

  test('the last release, when the library changed after it', () => {
    repo.commit('release version minor', 'v1');
    const release = repo.commit('Faster, and release version patch', 'v2');
    repo.commit('Docs only');
    repo.commit('Sorting', 'v3');

    const { status, output } = repo.run();
    expect(status).toBe(0);
    expect(output.run).toBe('true');
    expect(output.base).toBe(release);
    expect(output.base_name).toContain(output.base.slice(0, 8));
    expect(output.tree).toBe(repo.git('rev-parse', 'HEAD:source/src'));
  });

  test('the release before, right after a release', () => {
    const previous = repo.commit('release version minor', 'v1');
    repo.commit('Sorting', 'v2');
    repo.commit('release version minor');

    const { output } = repo.run();
    expect(output.run).toBe('true');
    expect(output.base).toBe(previous);
  });

  test('a commit of a branch that was merged is not a release', () => {
    const release = repo.commit('release version minor', 'v1');
    repo.git('checkout', '-q', '-b', 'feature');
    repo.commit('Prepare the release version script', 'v2');
    repo.git('checkout', '-q', 'master');
    repo.git('merge', '-q', '--no-ff', '-m', 'Merge the feature', 'feature');
    repo.commit('Sorting', 'v3');

    expect(repo.run().output.base).toBe(release);
  });

  test('fails when no release has another library', () => {
    repo.commit('release version minor', 'v1');
    repo.commit('Docs only');

    const { status, stderr, output } = repo.run();
    expect(status).not.toBe(0);
    expect(stderr).toContain('No release with another source in the history');
    expect(output).toEqual({});
  });

  test('a given commit or branch, and nothing to run when the library is the same', () => {
    const first = repo.commit('First', 'v1');
    const second = repo.commit('Second', 'v2');
    const docs = repo.commit('Docs only');

    expect(repo.run(first).output).toMatchObject({
      run: 'true',
      base: first,
      base_name: first.slice(0, 8),
    });
    expect(repo.run(second).output).toMatchObject({
      run: 'false',
      base: second,
    });
    expect(repo.run('master').output).toMatchObject({
      run: 'false',
      base: docs,
      base_name: 'master',
    });
    expect(repo.run('no-such-branch').status).not.toBe(0);
  });

  test('a branch is the one of the remote, not a local one that is behind', () => {
    const local = repo.commit('First', 'v1');
    const remote = repo.commit('Second', 'v2');
    repo.git('update-ref', 'refs/remotes/origin/main', remote);
    repo.git('branch', 'main', local);
    repo.commit('Third', 'v3');

    expect(repo.run('main').output.base).toBe(remote);
  });
});

#!/usr/bin/env node
/**
 * Downloads the latest results of the three benchmark repositories into
 * public/benchmarks/latest/<framework>/, which the benchmark pages and the
 * home pages read (src/benchmark/*Stats.ts):
 *
 *   results.json   every raw sample of the latest run
 *   report.md      the report of that run
 *   history.json   the medians of every set of versions measured so far
 *   source.json    where they come from, with a hash of each file
 *
 * The website workflow runs it before every build
 * (.github/workflows/rebuild-website.yml), so a deploy has the latest runs.
 * The copies in git are what local builds use, and what a deploy keeps when
 * GitHub can't be reached: refresh them with `npm run fetch-benchmarks`.
 *
 *   node scripts/fetch-benchmarks.mjs            download (on a failure: keep
 *                                                the files there are, and warn)
 *   node scripts/fetch-benchmarks.mjs --strict   fail instead
 *   node scripts/fetch-benchmarks.mjs --check https://infinite-table.com
 *       compare the repositories with what that site has deployed, and print
 *       changed=true|false (also to $GITHUB_OUTPUT): the scheduled workflow
 *       (.github/workflows/benchmark-results.yml) redeploys when it is true
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(
  import.meta.dirname,
  '..',
  'public',
  'benchmarks',
  'latest',
);

export const BENCHMARKS = [
  {
    framework: 'react',
    repo: 'infinite-table/react-datagrid-performance-comparison',
  },
  {
    framework: 'vue',
    repo: 'infinite-table/vue-datagrid-performance-comparison',
  },
  {
    framework: 'angular',
    repo: 'infinite-table/angular-datagrid-performance-comparison',
  },
];

const BRANCH = 'master';

const FILES = {
  results: 'results/latest/results.json',
  report: 'results/latest/report.md',
  history: 'results/history.json',
};

const rawUrl = (repo, file) =>
  `https://raw.githubusercontent.com/${repo}/${BRANCH}/${file}`;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

async function get(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30_000),
    headers: { 'user-agent': 'infinite-table-website-build' },
  });
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return response.text();
}

/** the three files of a benchmark, checked to be what the pages can read */
async function download({ framework, repo }) {
  const [results, report, history] = await Promise.all(
    Object.values(FILES).map((file) => get(rawUrl(repo, file))),
  );

  const parsed = JSON.parse(results);
  const versions = parsed?.environment?.versions;
  if (!versions?.infinite || !parsed?.sizes?.['1m']?.results?.mount) {
    throw new Error(
      `${repo}: results.json has no Infinite Table version or no 1M mount results`,
    );
  }
  if (!Array.isArray(JSON.parse(history))) {
    throw new Error(`${repo}: history.json is not a list`);
  }
  if (!report.trim()) {
    throw new Error(`${repo}: report.md is empty`);
  }

  const source = {
    repository: `https://github.com/${repo}`,
    branch: BRANCH,
    date: parsed.environment.date,
    versions,
    sha256: {
      results: sha256(results),
      report: sha256(report),
      history: sha256(history),
    },
  };
  return { framework, results, report, history, source };
}

function write({ framework, results, report, history, source }) {
  const dir = path.join(OUT_DIR, framework);
  fs.mkdirSync(dir, { recursive: true });
  // as they are in the repository, so the hashes match
  fs.writeFileSync(path.join(dir, 'results.json'), results);
  fs.writeFileSync(path.join(dir, 'report.md'), report);
  fs.writeFileSync(path.join(dir, 'history.json'), history);
  fs.writeFileSync(
    path.join(dir, 'source.json'),
    JSON.stringify(source, null, 2) + '\n',
  );
}

async function fetchAll(strict) {
  let failed = 0;
  for (const benchmark of BENCHMARKS) {
    try {
      const downloaded = await download(benchmark);
      write(downloaded);
      console.log(
        `[benchmarks] ${benchmark.framework}: run of ${downloaded.source.date}, Infinite Table ${downloaded.source.versions.infinite}`,
      );
    } catch (error) {
      failed++;
      console.warn(
        `[benchmarks] ${benchmark.framework}: ${
          error.message
        } - keeping the files in ${path.relative(
          process.cwd(),
          path.join(OUT_DIR, benchmark.framework),
        )}`,
      );
    }
  }
  if (failed && strict) {
    process.exit(1);
  }
}

async function check(site) {
  let changed = false;
  for (const { framework, repo } of BENCHMARKS) {
    let remote;
    try {
      const [results, history] = await Promise.all([
        get(rawUrl(repo, FILES.results)),
        get(rawUrl(repo, FILES.history)),
      ]);
      remote = { results: sha256(results), history: sha256(history) };
    } catch (error) {
      console.warn(
        `[benchmarks] ${framework}: ${error.message} - not compared`,
      );
      continue;
    }
    let deployed;
    try {
      deployed = JSON.parse(
        await get(`${site}/benchmarks/latest/${framework}/source.json`),
      ).sha256;
    } catch (error) {
      console.log(
        `[benchmarks] ${framework}: nothing deployed (${error.message})`,
      );
      changed = true;
      continue;
    }
    const same =
      deployed?.results === remote.results &&
      deployed?.history === remote.history;
    console.log(
      `[benchmarks] ${framework}: ${
        same ? 'the deployed results are the latest' : 'new results'
      }`,
    );
    changed ||= !same;
  }
  console.log(`changed=${changed}`);
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
  }
}

const args = process.argv.slice(2);
const checkIndex = args.indexOf('--check');
if (checkIndex !== -1) {
  const site = args[checkIndex + 1];
  if (!site) {
    console.error(
      '--check needs the URL of the site, e.g. https://infinite-table.com',
    );
    process.exit(2);
  }
  await check(site.replace(/\/$/, ''));
} else {
  await fetchAll(args.includes('--strict'));
}

// Sums up the runs of run.mjs in a folder (its --out, also over several
// calls): per task and condition, how many runs passed every check, and what
// the agents did and cost.
//
//   node skills/evals/summary.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';

const SKIP = new Set(['node_modules', 'npm-cache', 'orders-app', '.git']);

/** The result.json of every run in `folder` and the folders in it. */
export function readResults(folder) {
  const file = path.join(folder, 'result.json');
  if (fs.existsSync(file)) {
    return [JSON.parse(fs.readFileSync(file, 'utf8'))];
  }
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !SKIP.has(entry.name))
    .flatMap((entry) => readResults(path.join(folder, entry.name)));
}

const average = (values) => {
  const known = values.filter((value) => typeof value === 'number');
  return known.length
    ? known.reduce((sum, value) => sum + value, 0) / known.length
    : undefined;
};
const fixed = (value, digits) =>
  value === undefined ? '-' : value.toFixed(digits);

function row(task, runs) {
  const [{ skill, model, packages = 'npm' }] = runs;
  const passed = runs.filter(
    ({ checks }) => checks.length && checks.every((check) => check.passed),
  ).length;
  // a share: a run that doesn't build has fewer checks
  const checks = average(
    runs.map(
      ({ checks }) =>
        checks.filter((check) => check.passed).length / (checks.length || 1),
    ),
  );
  const cost = runs.reduce((sum, { cost = 0 }) => sum + cost, 0);
  return {
    task,
    skill: skill ? 'with' : 'without',
    model,
    packages,
    passed: `${passed}/${runs.length}`,
    checks: `${Math.round(checks * 100)}%`,
    'used skill': skill
      ? `${runs.filter((run) => run.usedSkill).length}/${runs.length}`
      : '-',
    turns: fixed(average(runs.map((run) => run.turns)), 1),
    minutes: fixed(average(runs.map((run) => run.minutes)), 1),
    cost: `$${cost.toFixed(2)}`,
  };
}

/**
 * One row per task and condition (with or without the skill, the model, the
 * packages: from npm, or local ones with the id of their tarballs), then one
 * per condition over its tasks.
 * - passed: the runs that passed every check
 * - checks: the share of the checks passed, on average
 * - turns, minutes: on average; cost: of all the runs
 */
export function summarize(results) {
  const condition = ({ skill, model, packages = 'npm' }) =>
    JSON.stringify([skill, model, packages]);
  const groups = Map.groupBy(
    results,
    (result) => `${result.task} ${condition(result)}`,
  );
  const rows = [...groups.values()]
    .map((runs) => row(runs[0].task, runs))
    .sort(
      (a, b) =>
        a.task.localeCompare(b.task) ||
        a.skill.localeCompare(b.skill) ||
        a.model.localeCompare(b.model) ||
        a.packages.localeCompare(b.packages),
    );
  for (const runs of Map.groupBy(results, condition).values()) {
    if (new Set(runs.map((run) => run.task)).size > 1) {
      rows.push(row('all tasks', runs));
    }
  }
  return rows;
}

export function printSummary(results) {
  if (!results.length) {
    console.log('No runs.');
    return;
  }
  const rows = summarize(results);
  const columns = Object.keys(rows[0]);
  const widths = columns.map((column) =>
    Math.max(column.length, ...rows.map((row) => row[column].length)),
  );
  const line = (cells) =>
    cells
      .map((cell, index) => cell.padEnd(widths[index]))
      .join('  ')
      .trimEnd();
  console.log(line(columns));
  console.log(line(widths.map((width) => '-'.repeat(width))));
  for (const row of rows) {
    console.log(line(columns.map((column) => row[column])));
  }
  // an agent can install the package from npm over the local one
  const replaced = results.filter(
    ({ packages = 'npm', installed }) =>
      packages !== 'npm' && !installed?.startsWith('file:'),
  );
  if (replaced.length) {
    console.log(
      `\n${
        replaced.length
      } of the runs with local packages ended without them: ${replaced
        .map(({ task, installed }) => `${task} (${installed})`)
        .join(', ')}`,
    );
  }
}

if (import.meta.main) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: summary.mjs <the --out folder of run.mjs>');
    process.exit(2);
  }
  printSummary(readResults(path.resolve(folder)));
}

// Gives a task to a coding agent in a fresh project, with or without the
// skill, and checks the result (see README.md).
//
//   node skills/evals/run.mjs --out <folder> [--tasks setup-vue,grouping]
//                             [--without-skill] [--model sonnet] [--reps 3]
//                             [--package <tarball or folder of tarballs>]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { grade, printResults, readEvents } from './grade.mjs';
import { printSummary, readResults } from './summary.mjs';
import { TASKS } from './tasks.mjs';
import {
  checkPackages,
  createWorkspace,
  installedSpec,
  localPackages,
  packagesId,
} from './workspace.mjs';

const { values: options } = parseArgs({
  options: {
    out: { type: 'string' },
    // all of them by default
    tasks: { type: 'string' },
    'without-skill': { type: 'boolean', default: false },
    model: { type: 'string', default: 'sonnet' },
    // each task this many times
    reps: { type: 'string', default: '1' },
    // packages made with npm pack, instead of the published ones
    package: { type: 'string', multiple: true, default: [] },
  },
});
const fail = (message) => {
  console.error(message);
  process.exit(2);
};
const local = options.package.length > 0;
// with --package, the tasks that start with Infinite Table installed (see
// below)
const taskIds = options.tasks
  ? options.tasks.split(',')
  : Object.keys(TASKS).filter((id) => !local || TASKS[id].installed);
const unknown = taskIds.filter((id) => !TASKS[id]);
if (unknown.length) {
  fail(
    `Unknown tasks: ${unknown.join(', ')}. Known: ${Object.keys(TASKS).join(
      ', ',
    )}`,
  );
}
if (!options.out) {
  fail(
    'Pass --out <folder>, outside of this repo: the agent would read our files.',
  );
}
const reps = Number(options.reps);
if (!Number.isInteger(reps) || reps < 1) {
  fail('--reps takes a whole number, 1 or more');
}
// A setup task asks the agent to install the latest Infinite Table: the one
// on npm, over the local one.
const setup = local ? taskIds.filter((id) => !TASKS[id].installed) : [];
if (setup.length) {
  fail(
    `--package doesn't work with ${setup.join(
      ', ',
    )}: the agent installs Infinite Table there, and the latest is the one on npm. To try the local packages of every framework, use examples.mjs.`,
  );
}
const frameworks = taskIds.map((id) => TASKS[id].framework);
let packages;
try {
  packages = localPackages(options.package);
  checkPackages(packages, frameworks);
} catch (error) {
  fail(error.message);
}
const out = path.resolve(options.out);
const skill = !options['without-skill'];
// npm, or local with the id of the tarballs: two builds get two rows in the
// summary
const packagesLabel = local
  ? `local ${packagesId(packages, frameworks)}`
  : 'npm';

// The agent runs its commands in a sandbox: it writes only in its project, and
// it can't stop the processes of other projects on this machine.
const settings = (npmCache) => ({
  sandbox: {
    enabled: true,
    autoAllowBashIfSandboxed: true,
    allowUnsandboxedCommands: false,
    filesystem: { allowWrite: [npmCache] },
    network: {
      allowLocalBinding: true,
      allowedDomains: [
        'registry.npmjs.org',
        'infinite-table.com',
        '*.infinite-table.com',
      ],
    },
  },
  permissions: {
    allow: [
      'Read',
      'Edit',
      'Write',
      'Glob',
      'Grep',
      'Skill',
      'WebFetch',
      'WebSearch',
    ],
  },
});

function runAgent(task, workspace, folder) {
  const npmCache = path.join(out, 'npm-cache');
  fs.mkdirSync(npmCache, { recursive: true });
  // without the variables of a Claude Code session this may run in
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => name === 'CLAUDE_CONFIG_DIR' || !/^CLAUDE/.test(name),
    ),
  );
  const child = spawn(
    'claude',
    [
      '--print',
      task.prompt,
      '--model',
      options.model,
      '--output-format',
      'stream-json',
      '--verbose',
      '--permission-mode',
      'acceptEdits',
      '--settings',
      JSON.stringify(settings(npmCache)),
      // not the skills, instructions and servers of the person who runs this
      '--setting-sources',
      'project',
      '--strict-mcp-config',
      // no files of these sessions in that person's Claude folder
      '--no-session-persistence',
    ],
    {
      cwd: workspace,
      env: { ...env, npm_config_cache: npmCache },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  child.stdout.pipe(
    fs.createWriteStream(path.join(folder, 'transcript.jsonl')),
  );
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });
}

/** What the agent did, from its transcript. */
function readTranscript(file) {
  const events = readEvents(file);
  const uses = events
    .flatMap((event) => event.message?.content ?? [])
    .filter((block) => block.type === 'tool_use');
  const result = events.findLast((event) => event.type === 'result');
  return {
    usedSkill: uses.some(
      ({ name, input }) => name === 'Skill' && input.skill === 'infinite-dev',
    ),
    turns: result?.num_turns,
    minutes: result && Math.round(result.duration_ms / 6000) / 10,
    cost: result && Math.round(result.total_cost_usd * 100) / 100,
    answer: result?.result,
  };
}

/** A new folder for a run, next to the earlier ones: <task>-with-skill-2 */
function runFolder(taskId) {
  fs.mkdirSync(out, { recursive: true });
  for (let n = 1; ; n++) {
    const folder = path.join(
      out,
      `${taskId}-${skill ? 'with' : 'without'}-skill-${n}`,
    );
    try {
      fs.mkdirSync(folder);
      return folder;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

async function runTask({ taskId, folder, workspace }) {
  const task = TASKS[taskId];
  await runAgent(task, workspace, folder);
  const agent = readTranscript(path.join(folder, 'transcript.jsonl'));
  const checks = await grade(taskId, workspace, {
    screenshot: path.join(folder, 'screenshot.png'),
    answer: agent.answer ?? '',
  });
  const result = {
    task: taskId,
    skill,
    model: options.model,
    packages: packagesLabel,
    // what the project installs at the end: the agent may have changed it
    installed: installedSpec(workspace, task.framework),
    ...agent,
    checks,
  };
  fs.writeFileSync(
    path.join(folder, 'result.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  return { ...result, folder };
}

// the projects first: npm install blocks, and would hold up running agents
const runs = taskIds.flatMap((taskId) =>
  Array.from({ length: reps }, () => {
    const folder = runFolder(taskId);
    const workspace = path.join(folder, 'orders-app');
    createWorkspace(TASKS[taskId], workspace, { skill, packages });
    return { taskId, folder, workspace };
  }),
);
// the agents work at the same time: they wait mostly for the model
const settled = await Promise.allSettled(runs.map(runTask));
// a run that failed doesn't stop the others, or lose their results
for (const [index, { reason }] of settled.entries()) {
  if (reason) {
    console.error(`\n${path.basename(runs[index].folder)} stopped:`, reason);
    process.exitCode = 1;
  }
}
const results = settled.flatMap(({ value }) => value ?? []);
for (const result of results) {
  const { usedSkill, turns, minutes, cost, checks, folder } = result;
  const passed = checks.filter((check) => check.passed).length;
  const how = !skill
    ? 'without the skill'
    : usedSkill
    ? 'with the skill'
    : "with the skill, which it didn't use";
  console.log(
    `\n${path.basename(folder)}, ${how}: ${passed} of ${
      checks.length
    } checks (${turns} turns, ${minutes} min, $${cost})`,
  );
  printResults(checks);
}
console.log(`\nAll the runs in ${out}:\n`);
printSummary(readResults(out));
